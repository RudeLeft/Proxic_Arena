package net.barnflix.proxic.match.live

import kotlinx.serialization.json.JsonObject
import net.barnflix.proxic.base.LogContext
import net.barnflix.proxic.base.errorCoded
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.match.launch.Match
import net.barnflix.proxic.match.launch.MatchAnnouncer
import net.barnflix.proxic.match.launch.MatchAssets
import net.barnflix.proxic.match.launch.MatchControl
import net.barnflix.proxic.match.launch.MatchStarter
import net.barnflix.proxic.match.launch.TestDeals
import net.barnflix.proxic.match.records.MatchRecords
import net.barnflix.proxic.match.socket.SpectatorsTold
import net.barnflix.proxic.match.socket.askingMessage
import net.barnflix.proxic.match.worker.DecisionRefusal
import net.barnflix.proxic.match.worker.DecisionRequest
import net.barnflix.proxic.match.worker.WorkerStart
import net.barnflix.proxic.start.ServerConfig
import org.slf4j.LoggerFactory
import java.time.Instant
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import javax.sql.DataSource

// Live matches
//
// MatchLauncher writes a match in LAUNCHING. This is what makes it
// RUNNING, or records why it never will be.
//
// The split matters. Claiming a setup is a database transaction measured in
// milliseconds; starting Forge is a JVM, 611 MB and the best part of a
// minute. Doing the second inside the first would hold a row lock across a
// process spawn, and two launches at once would be decided by whoever's
// Forge loaded faster.
//
// One match per process, so a crash takes one match with it. The map is the
// only thing that knows they exist, which is also why a restart ends every
// running match (MatchRecovery): after a restart there are no processes, and
// any match still claiming to be RUNNING is lying.

class MatchRuntime(
    private val dataSource: DataSource,
    private val config: ServerConfig,
    private val clock: () -> Instant = Instant::now,
    private val announcer: MatchAnnouncer = MatchAnnouncer.NONE,
    private val rooms: net.barnflix.proxic.room.RoomService? = null,
    private val roomAnnouncer: net.barnflix.proxic.room.RoomAnnouncer =
        net.barnflix.proxic.room.SilentAnnouncer,
    private val decisions: DecisionAnnouncer = DecisionAnnouncer.NONE,
    /** A game ended: its spectators are told the result, then closed. */
    private val spectatorsTold: SpectatorsTold = SpectatorsTold.NONE,
    /** TEST ONLY: null (always, in production) unless PROXIC_TEST_DEALS is on. */
    private val testDeals: TestDeals? = null,
) : MatchStarter,
    MatchControl,
    MatchAssets {
    private val log = LoggerFactory.getLogger(MatchRuntime::class.java)

    private val records = MatchRecords(dataSource)

    /** What is written down, and who is told, when a match stops. */
    private val endings = MatchEndings(records, announcer, rooms, roomAnnouncer, clock, spectatorsTold)

    /** Every match this process is running: a handful at once, one worker each. */
    private val live = ConcurrentHashMap<UUID, LiveMatch>()

    /**
     * Who gets told what the worker says. "End the game" before
     * the first turn ends the match as [abandon] does (no winner, the room
     * back), for the away seat; on its own thread, because the refusal
     * arrives on the pump thread and stopping the worker waits on it.
     */
    private val routing =
        MatchDecisions(decisions, endBeforeStart = { game, awaySeat ->
            val id = game.match.matchId
            Thread(
                {
                    LogContext.withFields(LogContext.MATCH_ID to id.toString()) {
                        runCatching {
                            endings.endedOnPurpose(game.match, live.remove(id), awaySeat)
                        }.onFailure {
                            log.errorCoded(
                                "GAME_NOT_ENDED",
                                "match $id: ending it before the first turn threw",
                                it,
                                match = id,
                            )
                        }
                    }
                },
                "proxic-match-away-end-$id",
            ).apply { isDaemon = true }.start()
        })

    private val starts = MatchStarting(config, records, endings, routing, live, testDeals)

    /** The pictures the games this process is running may show. */
    val picturesInPlay: Set<String>
        get() = live.values.flatMapTo(mutableSetOf()) { it.art.pictures() }

    /**
     * Only what this viewer has been shown.
     *
     * A match this process is not running answers false rather than looking
     * anything up: a finished match grants nothing, and `live` is exactly
     * the set of matches that still exist.
     */
    override fun mayFetch(
        matchId: java.util.UUID,
        userId: java.util.UUID,
        assetId: String,
    ): Boolean {
        val running = live[matchId] ?: return false
        val seat =
            running.match.participants
                .firstOrNull { it.userId == userId }
                ?.seatNumber
                // A spectator, what the public view showed.
                ?: PUBLIC_SEAT.takeIf { userId in running.spectators }
                ?: return false
        return running.art.mayFetch(seat, assetId)
    }

    /**
     * Start Forge for a match that has been claimed.
     *
     * Blocking, and the caller chooses the thread. A route must not
     * call this directly: an HTTP request that waits a minute for a
     * JVM is a request that times out at Cloudflare's 100 seconds.
     */
    fun beginBlocking(match: Match): WorkerStart = starts.beginBlocking(match)

    /** [MatchStarter] — start Forge without making the caller wait. */
    override fun begin(match: Match) = starts.begin(match)

    /**
     * Answer a decision on a user's behalf
     *
     * The authorisation is [LiveMatch]'s; this only finds the
     * match. A match this process is not running is UNREACHABLE
     * rather than NOT_PENDING: the difference matters to whoever
     * reads the log after a restart.
     */
    fun answer(
        matchId: UUID,
        userId: UUID,
        decisionId: Long,
        actionId: String?,
    ): DecisionRefusal? {
        val running = live[matchId]
        if (running == null) {
            // Worth a line, because the player is shown "the game
            // did not receive that" and the two causes look
            // identical from the browser: a match this process
            // never started (a restart threw its workers away)
            // or one that has already ended.
            log.warnCoded(
                "MATCH_NOT_HERE",
                "match $matchId: an answer arrived for a match this process is not running",
                match = matchId,
            )
            return DecisionRefusal.UNREACHABLE
        }
        return running.answer(userId, decisionId, actionId)?.also { refusal ->
            // Refused here, so the worker never saw it: the record says so.
            running.worker.record.refused(refusal.name, userId, decisionId, actionId)
        }
    }

    /**
     * The match this process is running, for the requests that only
     * route to it (a search, a concession: MatchRequests.kt).
     */
    internal fun liveMatch(matchId: UUID): LiveMatch? = live[matchId]

    /**
     * The board, before any decision.
     *
     * The whole board is sent on connect, before the question, and the
     * order matters: a decision names objects by id, and a client that has
     * not been told what those ids are can only guess by name.
     */
    fun snapshotFor(
        matchId: UUID,
        userId: UUID,
    ): kotlinx.serialization.json.JsonObject? = live[matchId]?.snapshotFor(userId)

    /** What to re-send to a connection that just arrived. */
    fun pendingFor(
        matchId: UUID,
        userId: UUID,
    ): DecisionRequest? {
        val running = live[matchId] ?: return null
        val question = running.unanswered ?: return null
        // Only to the user who may answer it. A pending decision sent to
        // the other seat is private information about what their opponent
        // is being asked.
        return question.takeIf { running.authorisedUser() == userId }
    }

    /**
     * End ONE match, touching no other.
     *
     * Works whether or not this process is running it, and that
     * is the case it exists for: after a restart the row says
     * RUNNING and no worker exists, so a version that required a
     * live match would refuse exactly when the players are most
     * stuck. The worker is stopped if there is one; the record
     * and the room are put right either way.
     */
    override fun abandon(match: Match) {
        endings.endedOnPurpose(match, live.remove(match.matchId))
    }

    /** Abandon Game as a player presses it: a game being played asks the other player first. */
    val abandoning: MatchControl = Abandoning({ live[it] }, decisions, this)

    /** Its worker is alive: being played on this server now (may be watched). */
    override fun isLive(matchId: UUID): Boolean = live[matchId]?.worker?.isAlive() == true

    /** How many games this server is playing right now. */
    val runningCount: Int get() = live.values.count { it.worker?.isAlive() == true }

    /**
     * The games being played on this server now (a game still
     * starting counts: an update would end it too), for the Admin page.
     */
    val games: List<LiveMatch> get() = live.values.sortedBy { it.match.matchId }

    /**
     * Stop everything. Called when the application stops.
     *
     * A game still being played is not simply cut off. Its
     * players are told first ([tell]: their pages say the server is being
     * updated), then it ends as FAILED_RUNTIME / SERVER_RESTARTED with no
     * result and its room is given back -- what MatchRecovery would write at
     * the next start, but now, while the players can still hear it. Taken
     * out of [live] before its worker stops, so the worker's own "stopped"
     * is a second ending and changes nothing. Returns how many there were.
     */
    fun stopAll(tell: suspend (Match) -> Unit = {}): Int {
        val stopping = live.keys.toList().mapNotNull { live.remove(it) }
        stopping.forEach { running ->
            runCatching { kotlinx.coroutines.runBlocking { tell(running.match) } }
                .onFailure {
                    log.warnCoded(
                        "NOTICE_NOT_SENT",
                        "match ${running.match.matchId}: its players were not told of the stop",
                        it,
                        match = running.match.matchId,
                    )
                }
            endings.serverStopped(running.match)
            running.worker.stop()
        }
        return stopping.size
    }
}

/**
 * Who is being asked, for a connection that just arrived:
 * public, so every participant gets it, its subject by the number the card
 * goes by on [reader]'s board (none: a spectator's). Null when no match is
 * live here.
 */
fun askingFor(
    runtime: MatchRuntime,
    matchId: UUID,
    reader: UUID? = null,
): JsonObject? {
    val running = runtime.liveMatch(matchId) ?: return null
    val pending = running.pending()
    val seat = reader?.let(running::seatOf) ?: PUBLIC_SEAT
    return askingMessage(pending?.authorisedSeat, pending?.let(::doingWord), pending?.let { subjectWord(it, seat) })
}
