package net.barnflix.proxic.cards

import kotlinx.coroutines.future.asDeferred
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import net.barnflix.proxic.deck.ArtStore
import net.barnflix.proxic.deck.placed
import net.barnflix.proxic.slowWork
import net.barnflix.proxic.warnCoded
import org.slf4j.LoggerFactory
import java.io.File
import java.time.Duration
import java.time.Instant
import java.util.UUID
import java.util.concurrent.CompletableFuture
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.Semaphore
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

// Spec 0270 (P13-02; Decisions 140 Q3/Q4, 141 and 147) -- the picture copy.
//
// One background job copies every printing of the live card list that has a
// picture and none in the copy, or whose Scryfall picture address (with its
// date) has changed: Scryfall's PNG and art crop are fetched, made into
// Arena's three WebP pictures (PictureMaker, at the lowest priority), placed
// in the picture store, recorded, and the downloads deleted. The first run
// copies everything (the first fill); later runs copy what each new card list
// brings (a top-up). A run starts when the server starts, after a new card
// list, and on Resume. [downloads] printings are fetched at once and
// [conversions] converted at once (measured on this PC, the spec's As built).
//
// Stop is kept in the database and takes effect after the printings in hand;
// Resume carries on at the next printing (a copied one is never fetched
// again). Free space under [floorBytes] stops the job by itself. A failed
// printing is skipped and tried again an hour later; ten in a row pause the
// run for ten minutes, and so does a failure of the run itself (the database
// not answering). Scryfall's 429 pauses every request (ScryfallGate).
//
// A printing someone opens before the job reaches it is copied there and then
// ([opened]); two looks at once copy it once.

/** What the copy is made with. */
class PictureParts(
    val store: PictureCopyStore,
    val scryfall: Scryfall,
    val maker: PictureMaker,
    val artStore: ArtStore,
    /** Where downloads wait while their pictures are made: <data>/temp/picture-copy. */
    val temp: File,
)

class PictureCopy(
    val parts: PictureParts,
    private val floorBytes: Long,
    private val freeBytes: () -> Long,
    private val clock: () -> Instant = Instant::now,
    private val downloads: Int = DOWNLOADS,
    conversions: Int = CONVERSIONS,
) {
    private val log = LoggerFactory.getLogger(PictureCopy::class.java)
    private val store = parts.store
    private val copier = PictureCopier(parts, Semaphore(conversions), clock)
    private val running = AtomicBoolean(false)
    private val again = AtomicBoolean(false)
    private val halt = AtomicBoolean(false)
    private val scheduler = Executors.newSingleThreadScheduledExecutor { thread(it, "proxic-picture-copy") }
    private val workers: ExecutorService =
        Executors.newFixedThreadPool(
            downloads,
        ) { thread(it, "proxic-picture-fetch") }

    val firstLooks = FirstLooks(store, copier, downloads)

    @Volatile private var cached: Pair<Instant, PictureCounts>? = null

    @Volatile internal var progress: PictureRun? = null
        private set

    /** What the last finished run left behind (problem, failures, the next try). */
    @Volatile internal var lastRun: PictureRunEnd? = null
        private set

    /**
     * A run in [delaySeconds] (unless one is running: it runs again after):
     * a little after the server starts, and at once after a new card list
     * (a top-up), on Resume, and when a paused or partly failed run retries.
     */
    fun start(delaySeconds: Long = FIRST_RUN_SECONDS) {
        runCatching {
            scheduler.schedule({ runOnce() }, delaySeconds.coerceAtLeast(0), TimeUnit.SECONDS)
        }
    }

    fun stop() {
        halt.set(true)
        store.record.stopped(ADMIN, clock(), null)
    }

    fun resume() {
        store.record.resumed()
        halt.set(false)
        start(0)
    }

    fun close() {
        halt.set(true)
        scheduler.shutdownNow()
        workers.shutdownNow()
        firstLooks.close()
    }

    /**
     * One run, here and now: every printing still to copy, until done,
     * stopped, under the floor or paused. One that breaks off is said and
     * tried again as a paused one is. Null when one is already running.
     */
    fun runOnce(): PictureRunEnd? {
        if (!running.compareAndSet(false, true)) {
            again.set(true)
            return null
        }
        try {
            return run().also { lastRun = it }
        } catch (e: Exception) {
            log.warnCoded("PICTURE_COPY_FAILED", "picture copy run failed", e)
            val retry = if (halt.get()) null else clock().plus(PAUSE).also { start(PAUSE.seconds) }
            return brokenOff(progress, retry).also { lastRun = it }
        } finally {
            progress = null
            running.set(false)
        }
    }

    /** [FirstLooks.opened], for a caller that has a thread of its own to wait on. */
    fun look(
        printingId: UUID,
        face: Int,
    ): LookResult = runBlocking { firstLooks.opened(printingId, face) }

    /** The Admin page's panel (Canvas 73 q3 A, Canvas 75 q4 A); first looks counted since [since]. */
    fun view(since: Instant): PictureCopyView {
        val now = clock()
        val counts =
            cached?.takeIf { Duration.between(it.first, now) < COUNTS_FOR }?.second
                ?: store.counts().also { cached = now to it }
        val record = store.record.read()
        val run = progress
        val end = lastRun
        return PictureCopyView(
            on = true,
            listReady = counts.total > 0,
            running = run != null,
            stoppedBy = record.stoppedBy,
            stoppedAt = record.stoppedAt?.toString(),
            freeAtStop = record.freeAtStop,
            topUp = run?.topUp ?: (record.fillDoneAt != null),
            done = counts.done,
            total = counts.total,
            runDone = run?.done,
            runTotal = run?.total,
            runListDate = run?.listDate,
            secondsLeft = run?.secondsLeft((counts.total - counts.done).coerceAtLeast(0), now),
            usedBytes = counts.usedBytes,
            freeBytes = freeBytes(),
            floorBytes = floorBytes,
            fillDone = record.fillDoneAt != null,
            topUpListDate = record.topUpListDate,
            topUpNew = record.topUpNew,
            topUpReplaced = record.topUpReplaced,
            copiedOnLook = store.copiedOnLook(since),
            noPicture = counts.noPicture,
            noPictureArtSeries = counts.noPictureArtSeries,
            failed = end?.failed ?: 0,
            problem = end?.problem,
            paused = end?.paused == true,
            retryAt = end?.retryAt?.toString(),
        )
    }

    sealed interface LookResult {
        data class Copied(
            val face: CopiedFace,
        ) : LookResult

        data object NotInList : LookResult

        data object NoPicture : LookResult

        data object Failed : LookResult
    }

    private fun run(): PictureRunEnd {
        val record = store.record.read()
        if (record.stoppedBy != null) return PictureRunEnd(stopped = true)
        val topUp = record.fillDoneAt != null
        val listDate = store.listDate() ?: return PictureRunEnd()
        val run = PictureRun(topUp = topUp, total = store.remaining(), startedAt = clock(), listDate = listDate)
        progress = run
        var cursor: UUID? = null
        while (true) {
            // Two rounds of downloads at a time, so Stop, the floor and a burst of failures are seen soon.
            val batch = store.work(cursor, downloads * 2)
            if (batch.isEmpty()) break
            cursor = batch.last().printingId
            val results = workers.invokeAll(batch.map { work -> java.util.concurrent.Callable { attempt(work, run) } })
            var burst = false
            for (result in results.map { it.get() }) {
                if (result == Outcome.FAILED) {
                    run.failedInRow++
                } else if (result != Outcome.SKIPPED) {
                    run.failedInRow = 0
                }
                burst = burst || run.failedInRow >= BURST
            }
            if (halt.get() || run.floorHit) break
            if (burst) return end(run, listDate, record, pausedFor = PAUSE)
        }
        return end(run, listDate, record, pausedFor = null)
    }

    private fun attempt(
        work: PictureWork,
        run: PictureRun,
    ): Outcome {
        if (halt.get()) return Outcome.SKIPPED
        val free = freeBytes()
        if (free < floorBytes) {
            if (!run.floorHit) {
                run.floorHit = true
                halt.set(true)
                store.record.stopped(DISK_FLOOR, clock(), free)
                log.warnCoded("PICTURE_COPY_FLOOR", "picture copy stopped: {} bytes free, under the floor", free)
            }
            return Outcome.SKIPPED
        }
        return try {
            copier.copy(work, FILL)
            run.copied(work.replacing, clock())
            if (work.replacing) Outcome.REPLACED else Outcome.NEW
        } catch (e: Exception) {
            val why = e.message ?: e.javaClass.simpleName
            log.warnCoded("PICTURE_COPY_PRINTING", "picture copy: printing {} not copied: {}", work.printingId, why)
            run.failed(why)
            Outcome.FAILED
        }
    }

    private fun end(
        run: PictureRun,
        listDate: String,
        record: PictureCopyRecord,
        pausedFor: Duration?,
    ): PictureRunEnd {
        val now = clock()
        val stopped = halt.get() || run.floorHit
        val looked = !stopped && pausedFor == null
        val allCopied = run.failures == 0 && store.remaining() == 0
        if (looked && !run.topUp && allCopied) store.record.fillDone(now)
        if (run.recordsTopUp(listDate, record.topUpListDate, looked)) {
            store.record.toppedUp(listDate, now, run.copiedNew, run.replaced)
        }
        val retry =
            when {
                stopped -> null
                pausedFor != null -> now.plus(pausedFor)
                run.failures > 0 -> now.plus(RETRY)
                else -> null
            }
        retry?.let { start(Duration.between(now, it).seconds) }
        if (again.getAndSet(false) && !stopped) start(0)
        log.info(
            "picture copy: {} new, {} replaced, {} failed{}",
            run.copiedNew,
            run.replaced,
            run.failures,
            if (pausedFor != null) " (paused: too many failures in a row)" else "",
        )
        return PictureRunEnd(
            stopped = stopped,
            failed = run.failures,
            problem = run.lastProblem,
            retryAt = retry,
            paused = pausedFor != null,
            copiedNew = run.copiedNew,
            replaced = run.replaced,
        )
    }

    private enum class Outcome { NEW, REPLACED, FAILED, SKIPPED }

    companion object {
        const val FILL = "FILL"
        const val LOOK = "LOOK"
        const val ADMIN = "ADMIN"
        const val DISK_FLOOR = "DISK_FLOOR"

        /** Measured on this PC (spec 0270 As built): 8 downloads at once kept up with 2 conversions. */
        const val DOWNLOADS = 8
        const val CONVERSIONS = 2

        /** Decision 140 Q3: the copy stops itself below 50 GB free. */
        const val FLOOR_GB = 50L

        /** The counts are read again at most this often (a read joins the whole list). */
        private val COUNTS_FOR: Duration = Duration.ofSeconds(5)
        private const val BURST = 10
        private const val FIRST_RUN_SECONDS = 30L
        val PAUSE: Duration = Duration.ofMinutes(10)
        val RETRY: Duration = Duration.ofHours(1)

        internal fun thread(
            runnable: Runnable,
            name: String,
        ) = Thread(runnable, name).apply {
            isDaemon = true
            priority = Thread.MIN_PRIORITY
        }
    }
}

/** A run in progress: its counts and pace, for the Admin page. */
class PictureRun(
    val topUp: Boolean,
    /** What it found to copy when it began. */
    val total: Int,
    val startedAt: Instant,
    /** Scryfall's date for the card list it copies from. */
    val listDate: String,
) {
    @Volatile var copiedNew = 0
        private set

    @Volatile var replaced = 0
        private set

    @Volatile var failures = 0
        private set

    @Volatile var lastProblem: String? = null
        private set

    @Volatile var failedInRow = 0

    @Volatile var floorHit = false

    private val finished = java.util.concurrent.ConcurrentLinkedDeque<Instant>()

    val done: Int get() = copiedNew + replaced

    @Synchronized
    fun copied(
        replacing: Boolean,
        at: Instant,
    ) {
        if (replacing) replaced++ else copiedNew++
        finished.addLast(at)
        while (finished.size > 1 && Duration.between(finished.first, at) > WINDOW) finished.removeFirst()
    }

    /**
     * A top-up is recorded for each new card list, even one that brought
     * nothing to copy, once the run [looked] at everything (not when it was
     * stopped or paused first); what it copied is recorded whatever happened.
     */
    @Synchronized
    fun recordsTopUp(
        listDate: String,
        known: String?,
        looked: Boolean,
    ) = topUp && (copiedNew + replaced > 0 || (looked && listDate != known))

    @Synchronized
    fun failed(problem: String) {
        failures++
        lastProblem = problem
    }

    /** Seconds for [left] more at the last ten minutes' pace; null in the first two minutes or with no pace. */
    fun secondsLeft(
        left: Int,
        now: Instant,
    ): Long? {
        if (Duration.between(startedAt, now) < SETTLE || finished.size < 2) return null
        val span = Duration.between(finished.first, now).toMillis().coerceAtLeast(1)
        val rate = finished.size * 1000.0 / span
        return (left / rate).toLong()
    }

    companion object {
        private val WINDOW: Duration = Duration.ofMinutes(10)
        private val SETTLE: Duration = Duration.ofMinutes(2)
    }
}

/** What GET /api/admin/pictures answers: the Card pictures panel (Canvas 73 q3 A, Canvas 75 q4 A). */
@kotlinx.serialization.Serializable
data class PictureCopyView(
    /** The server copies pictures at all (PROXIC_PICTURE_COPY). */
    val on: Boolean = false,
    /** The live card list has printings with pictures. */
    val listReady: Boolean = false,
    val running: Boolean = false,
    /** ADMIN (Stop) or DISK_FLOOR; null when not stopped. */
    val stoppedBy: String? = null,
    val stoppedAt: String? = null,
    /** Free bytes when it stopped on the floor. */
    val freeAtStop: Long? = null,
    /** The run (or the next) is a top-up: the first fill is done. */
    val topUp: Boolean = false,
    /** Printings with a picture copied with their current picture, of [total]. */
    val done: Int = 0,
    val total: Int = 0,
    /** A running top-up's progress: copied, of what it found to copy. */
    val runDone: Int? = null,
    val runTotal: Int? = null,
    /** A running copy's card list (Scryfall's date): the one a top-up follows. */
    val runListDate: String? = null,
    /** At the last ten minutes' pace; null in a run's first two minutes. */
    val secondsLeft: Long? = null,
    val usedBytes: Long = 0,
    val freeBytes: Long = 0,
    val floorBytes: Long = 0,
    val fillDone: Boolean = false,
    /** The last top-up: Scryfall's date for the card list it followed, and what it copied. */
    val topUpListDate: String? = null,
    val topUpNew: Int? = null,
    val topUpReplaced: Int? = null,
    /** Printings copied because someone opened them first, since the asked moment. */
    val copiedOnLook: Int = 0,
    val noPicture: Int = 0,
    val noPictureArtSeries: Int = 0,
    /** The last run's printings that could not be copied, and why (plain words). */
    val failed: Int = 0,
    val problem: String? = null,
    /** The last run paused on failures in a row. */
    val paused: Boolean = false,
    /** When the copy tries again. */
    val retryAt: String? = null,
)

/** How a run ended. */
data class PictureRunEnd(
    val stopped: Boolean = false,
    val failed: Int = 0,
    val problem: String? = null,
    val retryAt: Instant? = null,
    val paused: Boolean = false,
    val copiedNew: Int = 0,
    val replaced: Int = 0,
)

/** The end of a [run] that threw at a printing it could not copy; stopped when there is no [retry]. */
private fun brokenOff(
    run: PictureRun?,
    retry: Instant?,
) = PictureRunEnd(
    stopped = retry == null,
    failed = (run?.failures ?: 0) + 1,
    problem = "the copy broke off",
    retryAt = retry,
    copiedNew = run?.copiedNew ?: 0,
    replaced = run?.replaced ?: 0,
)

/** Pictures somebody opens before the fill has reached them (for [PictureCopy]). */
class FirstLooks internal constructor(
    private val store: PictureCopyStore,
    private val copier: PictureCopier,
    downloads: Int,
) {
    private val log = LoggerFactory.getLogger(PictureCopy::class.java)
    private val inFlight = ConcurrentHashMap<UUID, CompletableFuture<Unit>>()

    // The fill's download count: a page of uncopied cards queues, never a thread per card.
    private val looks: ExecutorService =
        Executors.newFixedThreadPool(downloads) { PictureCopy.thread(it, "proxic-picture-look") }

    fun close() {
        looks.shutdownNow()
    }

    /**
     * First look (Decision 140 Q4): the face's copied pictures, fetched and
     * made now when the copy has none yet; or that the list does not know the
     * printing, Scryfall has no picture for it (or for that face), or it could
     * not be copied. Holds no thread while it waits for the pictures.
     */
    suspend fun opened(
        printingId: UUID,
        face: Int,
    ): PictureCopy.LookResult {
        slowWork { store.copied(printingId, face) }?.let { return PictureCopy.LookResult.Copied(it) }
        val work =
            when (val found = slowWork { store.printing(printingId) }) {
                PictureCopyStore.NotInList -> return PictureCopy.LookResult.NotInList
                PictureCopyStore.NoPicture -> return PictureCopy.LookResult.NoPicture
                is PictureCopyStore.ToCopy -> found.work
            }
        if (work.faces.none { it.face == face }) return PictureCopy.LookResult.NoPicture
        val future =
            inFlight.computeIfAbsent(printingId) {
                CompletableFuture.supplyAsync({ copier.copy(work, PictureCopy.LOOK) }, looks).whenComplete { _, _ ->
                    inFlight.remove(printingId)
                }
            }
        // Through a Deferred: a page that leaves stops waiting, and the copy goes on for the others.
        val failure =
            runCatching { withTimeout(LOOK_MILLIS) { future.asDeferred().await() } }.exceptionOrNull()
        failure?.let {
            log.warnCoded(
                "PICTURE_COPY_FAILED",
                "first look at {} not copied: {}",
                printingId,
                it.toString(),
            )
        }
        return slowWork { store.copied(printingId, face) }?.let { PictureCopy.LookResult.Copied(it) }
            ?: PictureCopy.LookResult.Failed
    }

    private companion object {
        const val LOOK_MILLIS = 60_000L
    }
}

/** Fetches, makes, places and records one printing's pictures (for [PictureCopy]). */
internal class PictureCopier(
    parts: PictureParts,
    /** [PictureCopy.CONVERSIONS] at once, for the fill and first looks together. */
    private val converting: Semaphore,
    private val clock: () -> Instant,
) {
    private val store = parts.store
    private val scryfall = parts.scryfall
    private val maker = parts.maker
    private val artStore = parts.artStore
    private val temp = parts.temp

    /** Fetch, make, place and record one printing's pictures; the downloads go whatever happens. */
    fun copy(
        work: PictureWork,
        by: String,
    ) {
        val folder = File(temp, work.printingId.toString() + "-" + by.lowercase())
        folder.deleteRecursively()
        try {
            val fetched =
                work.faces.map { face ->
                    val png = File(folder, "${face.face}.png").also { scryfall.download(face.png, it) }
                    val crop =
                        face.crop?.let { url ->
                            File(folder, "${face.face}-crop.jpg").also { scryfall.download(url, it) }
                        }
                    Triple(face.face, png, crop)
                }
            val made =
                converting.acquire().let {
                    try {
                        fetched.map { (face, png, crop) -> face to maker.make(png, crop, File(folder, "made")) }
                    } finally {
                        converting.release()
                    }
                }
            store.save(work, made.map { (face, pictures) -> place(face, pictures) }, by, clock())
        } finally {
            folder.deleteRecursively()
        }
    }

    /** The pictures into the store: the close-up an original, its table copy, the crop an original. */
    private fun place(
        face: Int,
        pictures: FacePictures,
    ): StoredFace {
        val fullSha = ArtStore.sha256Of(pictures.closeUp)
        val sizes = Triple(pictures.closeUp.length(), pictures.table.length(), pictures.crop?.length() ?: 0L)
        placed(pictures.closeUp, artStore.originalPath(fullSha))
        placed(pictures.table, artStore.displayPath(fullSha))
        val cropSha =
            pictures.crop?.let { crop -> ArtStore.sha256Of(crop).also { placed(crop, artStore.originalPath(it)) } }
        return StoredFace(face, fullSha, cropSha, sizes.first, sizes.second, sizes.third)
    }
}
