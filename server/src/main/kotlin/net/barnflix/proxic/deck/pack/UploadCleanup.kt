package net.barnflix.proxic.deck.pack

import io.ktor.server.application.ApplicationStopped
import io.ktor.server.application.log
import io.ktor.server.routing.Route
import io.ktor.server.routing.application
import net.barnflix.proxic.base.SweptFolder
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.deck.print.ProxyPrints
import org.slf4j.Logger
import java.io.File
import java.nio.file.Path
import java.time.Clock
import java.time.Duration
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit

// The daily check for half-finished sends — spec 0246 (owner 2026-12-18:
// "Do a daily check for these and clean them out").
//
// A deck being sent is written to temp/uploads, unpacked in
// temp/deck-imports/<id>, and each of its pictures goes into the art folder
// through a `.part` file renamed when whole. All three are removed as the
// send ends, well or badly; only a server killed in the middle leaves them,
// and then nothing ever will. None of them belongs to a deck: a send that
// was cut off never became one.

/** What one check cleared. */
data class UploadCleanupReport(
    /** Things left in the two temporary folders: a deck file, or an unpacking folder. */
    val uploads: Int,
    /** Pictures half written. */
    val pictures: Int,
    /** Spec 0279 -- print proxies' fetched pictures and finished PDFs, a day old. */
    val prints: Int = 0,
)

/**
 * Deletes what is left in the two temporary folders, and `.part` pictures,
 * once nothing has been written to it for [idle].
 *
 * By age, and not at each start as a first thought had it: the check runs
 * beside sends, so it must never take one in progress. Every piece of a
 * send that arrives renews its file's time, and the server gives up on a
 * silent connection long before a day, so a day without a byte is no send.
 */
class UploadCleanup(
    private val dataRoot: File,
    private val clock: Clock = Clock.systemUTC(),
    private val idle: Duration = IDLE,
) {
    /**
     * One check. A folder that cannot be read ends neither the others nor
     * the check: [failed] is told, and tomorrow's tries again.
     */
    fun run(failed: (Throwable) -> Unit = {}): UploadCleanupReport {
        val before = clock.instant().minus(idle)

        fun old(
            vararg inside: String,
            which: (Path) -> Boolean = { true },
        ): Int =
            runCatching {
                SweptFolder(dataRoot, *inside)
                    .entries()
                    .filter(which)
                    .count { SweptFolder.lastWritten(it)?.isBefore(before) == true && SweptFolder.delete(it) }
            }.onFailure(failed).getOrDefault(0)

        val uploads = old("temp", "uploads") + old("temp", "deck-imports")
        val pictures =
            PICTURE_FOLDERS.sumOf { kind ->
                fans(kind, failed).sumOf { fan ->
                    old("art", kind, fan) { SweptFolder.isFile(it) && PART.matches("${it.fileName}") }
                }
            }
        // Spec 0279 (CARD-004) -- what Print proxies fetched and made: kept by its last write, deleted a day after.
        val prints = old("temp", ProxyPrints.PICTURES) + old("temp", ProxyPrints.PDFS)
        return UploadCleanupReport(uploads, pictures, prints)
    }

    /** The folders a kind's pictures are spread over: the first two letters of their hash. */
    private fun fans(
        kind: String,
        failed: (Throwable) -> Unit,
    ): List<String> =
        runCatching { SweptFolder(dataRoot, "art", kind).entries().map { "${it.fileName}" }.filter(FAN::matches) }
            .onFailure(failed)
            .getOrDefault(emptyList())

    companion object {
        /** Nothing written for this long: no send is still at it. */
        val IDLE: Duration = Duration.ofDays(1)

        private val PICTURE_FOLDERS = listOf("original", "display", "zoom")
        private val FAN = Regex("[0-9a-f]{2}")

        /** `<hash>.<kind>.<id>.part` ([partialOf]), and `<hash>.<kind>.part` as it was before spec 0241. */
        private val PART = Regex("[0-9a-f]{64}\\.[A-Za-z0-9.-]+\\.part|[0-9a-f]{64}\\.part")
    }
}

/**
 * Runs the check [firstMinutes] after every start and then daily. Counted
 * from the start, not at an hour of the day: a server that was off then
 * makes its check as it comes back, instead of missing it.
 */
class UploadCleanupSchedule(
    private val cleanup: UploadCleanup,
    private val log: Logger,
    private val firstMinutes: Long = FIRST_RUN_MINUTES,
    private val everyMinutes: Long = Duration.ofDays(1).toMinutes(),
) {
    private val executor: ScheduledExecutorService =
        Executors.newSingleThreadScheduledExecutor { runnable ->
            Thread(runnable, "proxic-upload-cleanup").apply { isDaemon = true }
        }

    fun start() {
        executor.scheduleWithFixedDelay(::runQuietly, firstMinutes, everyMinutes, TimeUnit.MINUTES)
    }

    fun stop() {
        executor.shutdownNow()
    }

    /** One check, logged in numbers only; a failure is logged and tomorrow tries again. */
    fun runQuietly() {
        runCatching { cleanup.run(::failed) }
            .onSuccess { found ->
                if (found.uploads + found.pictures + found.prints > 0) {
                    log.info(
                        "half-finished sends cleared: {} upload(s), {} half-written picture(s); {} print file(s)",
                        found.uploads,
                        found.pictures,
                        found.prints,
                    )
                }
            }.onFailure(::failed)
    }

    private fun failed(why: Throwable) = log.warnCoded("SWEEP_FAILED", "half-finished sends not cleared: {}", "$why")

    companion object {
        /** After the sessions' clean-up (5) and before the pictures' (10). */
        const val FIRST_RUN_MINUTES = 7L
    }
}

/** Start the daily check with the server and stop it with the server (TEST-010). */
fun Route.startUploadCleanup(dataRoot: File) {
    val schedule = UploadCleanupSchedule(UploadCleanup(dataRoot), application.log)
    schedule.start()
    application.monitor.subscribe(ApplicationStopped) { schedule.stop() }
}
