package net.barnflix.proxic.cards

import java.time.Duration
import java.time.Instant

// A run of the picture copy: its counts and pace, how it ended, and what the Admin page is told.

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
internal fun brokenOff(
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
