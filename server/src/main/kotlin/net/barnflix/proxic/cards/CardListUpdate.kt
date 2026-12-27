package net.barnflix.proxic.cards

import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.DecodeSequenceMode
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.decodeToSequence
import net.barnflix.proxic.base.warnCoded
import org.slf4j.LoggerFactory
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.sql.SQLException
import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.zip.GZIPInputStream

// Spec 0268 (P13-01) -- the daily card update.
//
// Every day at 04:00 in PROXIC_CARD_LIST_ZONE, America/Denver (Decision 145;
// PROXIC_CARD_LIST_HOURS, 24, counted from 04:00; 0 = never, the default for
// the Kotlin tests and the test stacks), a minute after the server starts,
// and when an administrator presses Check Now, the server asks Scryfall for
// the date of its `default_cards` file. The same date as the live list's:
// nothing is downloaded. A new date: the file is downloaded to
// <data>/temp/card-list/ (never /tmp, which is memory in the container), at
// most once a day; read a card at a time, never whole; loaded into the spare
// slot with Scryfall's catalogs and the Comprehensive Rules' supertypes;
// checked; and switched to in one step (CardListStore). A failure anywhere
// leaves the live list as it was and says why in plain words. The file is
// deleted whatever happens. The job runs on its own low-priority thread, so
// a game gets the processor first.

class CardListUpdate(
    private val store: CardListStore,
    private val scryfall: Scryfall,
    /** Where downloads go: <data>/temp/card-list. */
    private val folder: File,
    private val rulesPage: String = WIZARDS_RULES_PAGE,
    /** A new list with fewer printings is refused (Scryfall's file holds about 118,000). */
    private val minimumPrintings: Int = MINIMUM_PRINTINGS,
    private val clock: () -> Instant = Instant::now,
    private val zone: ZoneId = ZoneId.systemDefault(),
    /** Spec 0270 -- told after a new list is switched in (the picture copy's top-up). */
    private val onNewList: () -> Unit = {},
) {
    private val log = LoggerFactory.getLogger(CardListUpdate::class.java)
    private val running = AtomicBoolean(false)
    private val executor =
        Executors.newSingleThreadScheduledExecutor { runnable ->
            Thread(runnable, "proxic-card-list").apply {
                isDaemon = true
                priority = Thread.MIN_PRIORITY
            }
        }

    @Volatile private var progress: Progress? = null

    @Volatile private var nextCheck: Instant? = null

    /** A check or load is running now. */
    val updating: Boolean get() = running.get()

    /** The record's view, with the running check's step and the next check's time. */
    fun view(): CardListView {
        val now = progress
        return store.record.view().copy(
            on = true,
            nextCheckAt = nextCheck?.toString(),
            downloadAgainAt =
                store.record
                    .lastDownload()
                    ?.plus(DOWNLOAD_GAP)
                    ?.toString(),
            updating = updating,
            step = now?.step?.takeIf { updating },
            percent = now?.percent?.takeIf { updating },
            newDate = now?.newDate?.takeIf { updating },
        )
    }

    /** The first check a minute from now, then at 04:00 every day (every [everyHours] from 04:00). */
    fun start(everyHours: Long) {
        log.info("card list: checking Scryfall at 04:00 {}, every {} hour(s)", zone, everyHours)
        executor.schedule(::checkQuietly, FIRST_CHECK_SECONDS, TimeUnit.SECONDS)

        fun planNext() {
            val next = nextCheckAt(clock(), zone, everyHours)
            nextCheck = next
            executor.schedule(
                {
                    checkQuietly()
                    planNext()
                },
                Duration.between(clock(), next).toMillis().coerceAtLeast(0),
                TimeUnit.MILLISECONDS,
            )
        }
        planNext()
    }

    /** Check Now (the Admin page's button), on the job's thread; false when a check is already running. */
    fun checkSoon(): Boolean {
        if (!running.compareAndSet(false, true)) return false
        progress = Progress(ASKING)
        executor.execute {
            runCatching { runClaimed() }
                .onFailure { log.warnCoded("CARD_LIST_FAILED", "card list check failed; will try again", it) }
        }
        return true
    }

    fun stop() {
        executor.shutdownNow()
    }

    /** One check; what it came to (NEW_LIST, UNCHANGED, NOT_YET, FAILED), or null when one was already running. */
    fun checkOnce(): String? {
        if (!running.compareAndSet(false, true)) return null
        return runClaimed()
    }

    private fun runClaimed(): String =
        try {
            progress = Progress(ASKING)
            check()
        } finally {
            progress = null
            running.set(false)
        }

    private fun check(): String {
        val now = clock()
        val bulk =
            try {
                scryfall.bulkFile()
            } catch (e: SourceFailed) {
                return failed(now, e.message ?: "Scryfall didn't answer")
            }
        if (bulk.date == store.record.liveDate()) {
            store.record.recordCheck(now, UNCHANGED, null)
            return UNCHANGED
        }
        val last = store.record.lastDownload()
        if (last != null && Duration.between(last, now) < DOWNLOAD_GAP) {
            store.record.recordCheck(now, NOT_YET, null, keepProblem = true)
            return NOT_YET
        }
        val file = File(folder, "default-cards.json")
        return try {
            load(bulk, file, now)
        } catch (e: SourceFailed) {
            failed(now, e.message ?: "Scryfall didn't answer")
        } catch (e: ListRefused) {
            failed(now, e.message ?: "the new list was refused")
        } catch (e: BadCardRecord) {
            // A printing with no id, name, set, number or language.
            failed(now, "the card file could not be read: ${e.message}", e)
        } catch (e: IllegalArgumentException) {
            failed(now, "the card file could not be read (it is broken or cut off)", e)
        } catch (e: IOException) {
            failed(now, "the card file could not be read", e)
        } catch (e: SQLException) {
            failed(now, "the new list could not be saved (database state ${e.sqlState})", e)
        } finally {
            file.delete()
        }
    }

    private fun load(
        bulk: BulkFile,
        file: File,
        now: Instant,
    ): String {
        folder.listFiles()?.forEach { it.delete() }
        store.record.recordDownload(now)
        progress = Progress(DOWNLOADING, 0, bulk.date)
        scryfall.download(bulk.downloadUri, file) { progress = Progress(DOWNLOADING, it, bulk.date) }
        progress = Progress(LOADING, newDate = bulk.date)
        val catalogs = SCRYFALL_CATALOGS.associateWith { scryfall.catalog(it) }
        val supertypes =
            runCatching {
                val page = scryfall.text(rulesPage)
                ComprehensiveRules.supertypes(scryfall.text(ComprehensiveRules.txtLink(page, rulesPage)))
            }
        val slot = store.emptySpare()
        val printings = openCards(file).use { input -> store.load(slot, cards(input)) }
        store.saveCatalogs(
            slot,
            catalogs + supertypes.getOrNull()?.let { mapOf(CardListStore.SUPERTYPES to it.values) }.orEmpty(),
        )
        val problem =
            supertypes.exceptionOrNull()?.let { e ->
                val kept = store.keepSupertypes(slot)
                "the supertypes could not be read from the Comprehensive Rules (${e.message})" +
                    if (kept) "; the last list's were kept" else "; the list has none yet"
            }
        store.switchTo(
            slot,
            bulk.date,
            supertypes.getOrNull()?.rulesDate ?: store.record.view().rulesDate,
            minimumPrintings,
            clock(),
        )
        store.record.recordCheck(clock(), NEW_LIST, problem)
        log.info("card list: switched to Scryfall's file of {} ({} printings)", bulk.date, printings)
        onNewList()
        return NEW_LIST
    }

    /** A failed check: [problem] is the Admin line's words ("Today's check failed: [problem]."). */
    private fun failed(
        at: Instant,
        problem: String,
        detail: Exception? = null,
    ): String {
        store.record.recordCheck(at, FAILED, problem)
        log.warnCoded("CARD_LIST_FAILED", "card list check failed: {} {}", problem, detail?.toString().orEmpty())
        return FAILED
    }

    /** What a running check is doing, for the Admin line. */
    private data class Progress(
        val step: String,
        val percent: Int? = null,
        val newDate: String? = null,
    )

    private fun checkQuietly() {
        // A check that throws must not stop the next one from being planned.
        runCatching { checkOnce() }
            .onFailure { log.warnCoded("CARD_LIST_FAILED", "card list check failed; will try again", it) }
    }

    companion object {
        const val NEW_LIST = "NEW_LIST"
        const val UNCHANGED = "UNCHANGED"
        const val NOT_YET = "NOT_YET"
        const val FAILED = "FAILED"
        const val ASKING = "ASKING"
        const val DOWNLOADING = "DOWNLOADING"
        const val LOADING = "LOADING"
        const val MINIMUM_PRINTINGS = 100_000
        const val CHECK_HOUR = 4
        const val DEFAULT_HOURS = 24L

        /**
         * At most one download a day (CARD-002): none within 23 hours of the
         * last, so the next day's 04:00 check, a few seconds short of 24 hours
         * after the last download, still downloads.
         */
        val DOWNLOAD_GAP: Duration = Duration.ofHours(23)
        private const val FIRST_CHECK_SECONDS = 60L
        private const val GZIP_MAGIC = 0x8b1f

        /**
         * The first check time after [after]: 04:00 in [zone], then every
         * [everyHours] after it until the next day's 04:00 (24: once a day).
         */
        fun nextCheckAt(
            after: Instant,
            zone: ZoneId,
            everyHours: Long,
        ): Instant {
            require(everyHours > 0)
            var day = after.atZone(zone).toLocalDate().minusDays(1)
            while (true) {
                val end = day.plusDays(1).atTime(CHECK_HOUR, 0)
                var at = day.atTime(CHECK_HOUR, 0)
                while (at < end) {
                    val instant = at.atZone(zone).toInstant()
                    if (instant > after) return instant
                    at = at.plusHours(everyHours)
                }
                day = day.plusDays(1)
            }
        }

        /** The file as sent: gzip read as gzip, plain JSON as it is. */
        internal fun openCards(file: File): InputStream {
            val head = file.inputStream().use { (it.read() or (it.read() shl Byte.SIZE_BITS)) }
            val raw = file.inputStream().buffered()
            return if (head == GZIP_MAGIC) GZIPInputStream(raw) else raw
        }

        /** Scryfall's card objects (one a line, or the old array), one at a time; a broken or cut-off file throws. */
        @OptIn(ExperimentalSerializationApi::class)
        internal fun cards(input: InputStream): Sequence<CardRow> =
            Json
                .decodeToSequence(input, JsonObject.serializer(), DecodeSequenceMode.AUTO_DETECT)
                .map { card ->
                    try {
                        CardRow.from(card)
                    } catch (e: SerializationException) {
                        throw BadCardRecord(e.message ?: "a card could not be read")
                    }
                }
    }
}
