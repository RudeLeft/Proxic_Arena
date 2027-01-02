package net.barnflix.proxic.match.live

import net.barnflix.proxic.base.LogContext
import net.barnflix.proxic.base.errorCoded
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.match.board.MatchArt
import net.barnflix.proxic.match.launch.Match
import net.barnflix.proxic.match.launch.TestDeals
import net.barnflix.proxic.match.launch.dealTo
import net.barnflix.proxic.match.records.MatchRecords
import net.barnflix.proxic.match.records.artFor
import net.barnflix.proxic.match.records.commonPictures
import net.barnflix.proxic.match.records.realPictures
import net.barnflix.proxic.match.records.seatsFor
import net.barnflix.proxic.match.worker.GameOutcome
import net.barnflix.proxic.match.worker.MatchWorker
import net.barnflix.proxic.match.worker.WorkerEvent
import net.barnflix.proxic.match.worker.WorkerStart
import net.barnflix.proxic.start.ServerConfig
import org.slf4j.LoggerFactory
import java.util.UUID
import java.util.concurrent.CompletableFuture
import java.util.concurrent.ConcurrentHashMap

/**
 * How a claimed match becomes a running game, or a failed start.
 * Whatever goes wrong, it ends as one or the other: never a room left
 * locked behind "Starting".
 */
internal class MatchStarting(
    private val config: ServerConfig,
    private val records: MatchRecords,
    private val endings: MatchEndings,
    private val routing: MatchDecisions,
    /** Every match this process is running: [MatchRuntime]'s own map. */
    private val live: ConcurrentHashMap<UUID, LiveMatch>,
    private val testDeals: TestDeals?,
) {
    private val log = LoggerFactory.getLogger(MatchRuntime::class.java)

    /** [MatchRuntime.beginBlocking]. */
    fun beginBlocking(match: Match): WorkerStart {
        // Whether a game really began. The worker's end waits for this answer:
        // of a start that failed, the start alone tells the players; and a game
        // over at once is written down only after it was written as running.
        val begun = CompletableFuture<Boolean>()
        var running: LiveMatch? = null
        return try {
            val seats = records.seatsFor(match)?.let { testDeals.dealTo(match, it, log) }
            if (seats == null) {
                failed(match, null, WorkerStart.Failed("DECK_UNAVAILABLE", "A deck could not be read."))
            } else {
                running = liveMatch(match, begun)
                live[match.matchId] = running
                // Ended before it was on the list, so nobody stopped it: it must not start now.
                if (!records.starting(match.matchId)) running.worker.stop()
                when (val result = running.worker.start(seats)) {
                    is WorkerStart.Running -> began(running, result, begun)
                    is WorkerStart.Failed -> failed(match, running, result)
                }
            }
        } catch (e: Exception) {
            log.errorCoded("FAILED_STARTUP", "match ${match.matchId}: start threw", e, match = match.matchId)
            failed(match, running, WorkerStart.Failed("WORKER_UNREACHABLE", e.javaClass.simpleName))
        } finally {
            begun.complete(false)
        }
    }

    /** The match with its worker, not started yet. */
    private fun liveMatch(
        match: Match,
        begun: CompletableFuture<Boolean>,
    ): LiveMatch {
        // The art each seat brought, read once. A deck cannot change
        // mid-match (the printing was frozen at setup), so there is nothing
        // to re-read.
        val art = records.artFor(match)
        val common = records.commonPictures()
        // Worth a line: artwork silently not appearing looks like a
        // rendering problem and is usually a deck that carried none.
        log.info("match ${match.matchId}: art for ${art.map { it.key to it.value.size }}")

        // The worker is built with its event sink already
        // attached, because a DECISION_REQUEST can arrive before
        // `start` returns: Forge publishes the first one the
        // moment a priority window opens, which is the same
        // instant that makes the game RUNNING.
        lateinit var running: LiveMatch

        // The match lifecycle is the runtime's: the database
        // row, the room and the process. Decisions are routing's.
        fun over(outcome: GameOutcome) {
            if (begun.get()) endings.finish(running, outcome, alreadyGone = live.remove(match.matchId) == null)
        }
        val worker =
            MatchWorker(config, match.matchId) { event ->
                when (event) {
                    is WorkerEvent.Ended -> over(event.outcome)

                    // A pipe that closed is not a result.
                    // A RUNNING match whose process is gone is
                    // FAILED_RUNTIME, and never a win for whoever
                    // happened to still be connected.
                    WorkerEvent.Stopped -> over(GameOutcome(GameOutcome.FAILED, null, 0))

                    else -> routing.handle(running, event)
                }
            }
        running = LiveMatch(match, worker, MatchArt(art, common, records.realPictures()))
        return running
    }

    private fun began(
        running: LiveMatch,
        result: WorkerStart.Running,
        begun: CompletableFuture<Boolean>,
    ): WorkerStart {
        val match = running.match
        if (!endings.running(running)) {
            // Ended while it started, perhaps before there was a worker to stop. Off the
            // list first: a listed game's worker that stops is a second ending.
            live.remove(match.matchId)
            running.worker.stop()
            log.info("match ${match.matchId}: the worker started; the match had already ended")
            return WorkerStart.Failed("MATCH_ENDED", "The match ended while it started.")
        }
        log.info("match ${match.matchId}: RUNNING at turn ${result.turn}")
        begun.complete(true)
        return result
    }

    /**
     * A failed start is recorded and the process cleaned up. A
     * worker left running for a match nobody can join is 611 MB of nothing.
     */
    private fun failed(
        match: Match,
        running: LiveMatch?,
        result: WorkerStart.Failed,
    ): WorkerStart {
        live.remove(match.matchId)
        running?.worker?.stop()
        if (!endings.failedStart(match, result.code)) {
            // Ended while it started (its worker was
            // stopped for that): already told, and not a failure.
            log.info("match ${match.matchId}: the start stopped; the match had already ended")
            return result
        }
        log.warnCoded(
            "FAILED_STARTUP",
            "match ${match.matchId}: FAILED_STARTUP ${result.code} ${result.detail}",
            match = match.matchId,
        )
        return result
    }

    /**
     * [MatchStarter] — start Forge without making the caller wait.
     *
     * One thread per launch, named so a thread dump says which match. Not a
     * pool: a pool sized for the few matches expected at once would queue
     * the fourth launch behind a game rather than refusing it honestly.
     */
    fun begin(match: Match) {
        val start =
            Runnable {
                LogContext.withFields(LogContext.MATCH_ID to match.matchId.toString()) { beginBlocking(match) }
            }
        Thread(start, "proxic-match-start-${match.matchId}").apply { isDaemon = true }.start()
    }
}
