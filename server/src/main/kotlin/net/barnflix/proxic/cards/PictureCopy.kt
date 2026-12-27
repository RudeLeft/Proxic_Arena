package net.barnflix.proxic.cards

import kotlinx.coroutines.runBlocking
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.deck.pictures.ArtStore
import org.slf4j.LoggerFactory
import java.io.File
import java.time.Duration
import java.time.Instant
import java.util.UUID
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
