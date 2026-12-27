package net.barnflix.proxic.match.socket

import kotlinx.serialization.json.JsonObject
import net.barnflix.proxic.match.board.DeltaSettings
import net.barnflix.proxic.match.board.DiffMemo
import net.barnflix.proxic.match.live.DecisionAnnouncer
import net.barnflix.proxic.match.live.MatchPauses
import net.barnflix.proxic.match.live.concedeRefusedMessage
import net.barnflix.proxic.match.worker.DecisionRefusal
import net.barnflix.proxic.match.worker.DecisionRequest
import net.barnflix.proxic.match.worker.MatchTiming
import net.barnflix.proxic.match.worker.WorkerEvent
import org.slf4j.LoggerFactory
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

// Who is watching which match — PHASE_06 §6.107-§6.109.
//
// §6.109 is the rule that shapes this: one participant may have
// several connections, and they remain ONE logical participant.
// So the map is keyed by match and then by user, and a user holds
// a SET of connections. Every one of them is told; the first valid
// answer from any of them wins, which the gate enforces rather
// than this.

class MatchHub(
    /** P11-D4 -- who may be sent deltas (ServerConfig: PROXIC_MATCH_DELTAS, PROXIC_SPECTATOR_DELTAS). */
    val deltas: DeltaSettings = DeltaSettings(),
) : DecisionAnnouncer {
    private val log = LoggerFactory.getLogger(MatchHub::class.java)

    val watchers = MatchWatchers()

    /**
     * Spec 0047 — the people WATCHING a match, apart from its players.
     * Kept apart so nothing addressed to a player can reach one: they
     * are sent the public view and the steps, and nothing else.
     */
    val spectators = MatchWatchers()

    /** Spec 0067 — each spectator's display name, for the players' "2 watching" list. */
    val spectatorNames = ConcurrentHashMap<UUID, String>()

    /** Spec 0067 — the endings told to spectators, kept for one who comes back late. */
    val endings = SpectatorEndings(spectators)

    /**
     * Spec 0120 -- the hard pause: players' connections opening and closing,
     * told to every page of the match and to the worker (MatchPauses.kt).
     */
    val pauses = MatchPauses({ matchId -> watchers.all(matchId) + spectators.all(matchId) })

    override suspend fun spectate(
        matchId: UUID,
        message: JsonObject,
    ) {
        val start = MatchTiming.now()
        val text = lazy { message.toString() }
        val connections = spectators.all(matchId)
        val memo = DiffMemo()
        connections.forEach { connection ->
            // P11-D3 -- a board through the connection's history (BoardStream).
            // P11-D4 -- or as a delta from the board this connection was last sent.
            // P11-D6 -- into the connection's own queue: never waits on its socket.
            if (!connection.offer(Outgoing.Message(message, text, memo))) {
                log.debug("match $matchId: a spectator connection is closing: not queued")
            }
        }
        MatchTiming.out(matchId, null, message, start, connections.size)
    }

    /** Everything leaves the building through here. */
    suspend fun sendTo(
        matchId: UUID,
        userId: UUID,
        message: JsonObject,
    ) {
        // P11-D0 (test only): 0 while timing is off.
        val start = MatchTiming.now()
        val text = lazy { message.toString() }
        val connections = watchers.of(matchId, userId)
        // P11-D4 -- one diff per distinct base: two tabs usually share theirs.
        val memo = DiffMemo()
        connections.forEach { connection ->
            // A NEW Frame per connection. A Frame carries a
            // ByteBuffer whose position is consumed on write, so
            // one frame handed to several connections arrives
            // empty at every connection after the first. That is
            // not hypothetical: it shipped in the lobby hub and
            // presented as "the second player sees nothing".
            // P11-D3 -- and a board goes through the connection's
            // history: each page is sent only the entries it lacks.
            // P11-D4 -- and only what changed since its own last board.
            // P11-D6 -- and into the connection's own queue, so neither the
            // worker's pump nor the next connection waits on this one's socket.
            if (!connection.offer(Outgoing.Message(message, text, memo))) {
                log.debug("match $matchId: a connection is closing: not queued")
            }
        }
        MatchTiming.out(matchId, userId, message, start, connections.size)
    }

    override suspend fun ask(
        matchId: UUID,
        userId: UUID,
        request: DecisionRequest,
    ) {
        sendTo(matchId, userId, decisionMessage(request))
    }

    override suspend fun snapshot(
        matchId: UUID,
        userId: UUID,
        state: JsonObject,
    ) {
        sendTo(matchId, userId, snapshotMessage(state))
    }

    override suspend fun cleared(
        matchId: UUID,
        userId: UUID,
    ) {
        sendTo(matchId, userId, clearedMessage())
    }

    override suspend fun refused(
        matchId: UUID,
        userId: UUID,
        decisionId: Long,
        reason: DecisionRefusal,
    ) {
        sendTo(matchId, userId, refusalMessage(decisionId, reason))
    }

    // P11-D6 -- the message as made (and kept for a resume): its id and time kept.
    override suspend fun deliver(
        matchId: UUID,
        userId: UUID,
        message: JsonObject,
    ) {
        sendTo(matchId, userId, message)
    }

    override suspend fun concedeRefused(
        matchId: UUID,
        userId: UUID,
        reason: String,
    ) {
        sendTo(matchId, userId, concedeRefusedMessage(reason))
    }

    override suspend fun options(
        matchId: UUID,
        userId: UUID,
        found: WorkerEvent.Options,
    ) {
        sendTo(matchId, userId, decisionOptionsMessage(found))
    }

    override suspend fun asking(
        matchId: UUID,
        userId: UUID,
        seat: Int?,
        doing: String?,
        subject: String?,
    ) {
        sendTo(matchId, userId, askingMessage(seat, doing, subject))
    }
}
