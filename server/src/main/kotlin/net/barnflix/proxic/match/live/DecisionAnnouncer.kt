package net.barnflix.proxic.match.live

import net.barnflix.proxic.match.board.SNAPSHOT_TYPE
import net.barnflix.proxic.match.worker.DecisionRefusal
import net.barnflix.proxic.match.worker.DecisionRequest
import net.barnflix.proxic.match.worker.WorkerEvent

// What the match tells whoever holds the players' connections.

/**
 * Where a decision reaches a human.
 *
 * Kept behind an interface for the reason every announcer in this
 * project is: the runtime is a thread and a pipe, the sockets are
 * coroutines and frames, and the thing that decides WHO is told
 * should not also know what a WebSocket is.
 */
interface DecisionAnnouncer {
    /**
     * To whoever is watching (the public view, a step):
     * never anything addressed to a player.
     */
    suspend fun spectate(
        matchId: java.util.UUID,
        message: kotlinx.serialization.json.JsonObject,
    ) = Unit

    /** The viewer's own state, to that viewer alone. */
    suspend fun snapshot(
        matchId: java.util.UUID,
        userId: java.util.UUID,
        state: kotlinx.serialization.json.JsonObject,
    )

    /** §6.99 - ask the one user authorised to answer. */
    suspend fun ask(
        matchId: java.util.UUID,
        userId: java.util.UUID,
        request: DecisionRequest,
    )

    /**
     * Nothing is being asked of you — §6.38's fourth line.
     *
     * Sent to every participant who is NOT the one being asked,
     * every time the pending decision changes. Without it a
     * player who has just been asked something keeps their
     * question on screen after priority has passed to the other
     * seat: only one player holds priority in Magic, but the
     * server was telling only the new holder and leaving the
     * previous one looking at a live-seeming prompt. Clicking it
     * is refused, which is safe but reads as the game being
     * broken.
     */
    suspend fun cleared(
        matchId: java.util.UUID,
        userId: java.util.UUID,
    )

    /**
     * The gate said no, after the server had said yes.
     *
     * Only reachable by the authorised user: anybody else was
     * stopped before the worker was troubled.
     */
    suspend fun refused(
        matchId: java.util.UUID,
        userId: java.util.UUID,
        decisionId: Long,
        reason: DecisionRefusal,
    )

    /**
     * Search results, to the user who searched.
     *
     * A default rather than abstract: most announcers in tests do
     * not care, and nothing is lost by a result that goes nowhere.
     */
    suspend fun options(
        matchId: java.util.UUID,
        userId: java.util.UUID,
        found: WorkerEvent.Options,
    ) = Unit

    /**
     * A board or step message already made (stamped
     * `sentAt`, kept for a resume: SeatReplay), to that viewer alone. A
     * default that sends it as [snapshot] or [step] would (the tests'
     * announcers); the hub sends the message itself, its id and time kept.
     * Also an AWAY_END_REFUSED, to the player who pressed End
     * the game (MatchDecisions): sent as it is, nothing kept.
     */
    suspend fun deliver(
        matchId: java.util.UUID,
        userId: java.util.UUID,
        message: kotlinx.serialization.json.JsonObject,
    ) {
        val state = message["state"] as? kotlinx.serialization.json.JsonObject ?: return
        when ((message["type"] as? kotlinx.serialization.json.JsonPrimitive)?.content) {
            SNAPSHOT_TYPE -> snapshot(matchId, userId, state)
            STEP_TYPE -> step(matchId, userId, state)
        }
    }

    /** A step change, to every participant. A default, like [options]. */
    suspend fun step(
        matchId: java.util.UUID,
        userId: java.util.UUID,
        state: kotlinx.serialization.json.JsonObject,
    ) = Unit

    /** Forge would not take this player's concession, and why. A default, like [options]. */
    suspend fun concedeRefused(
        matchId: java.util.UUID,
        userId: java.util.UUID,
        reason: String,
    ) = Unit

    /**
     * Which seat is being asked now, or null: nobody is, the
     * rules engine is working. Public, to every participant: who is
     * thinking is what a real table shows, and nothing about the question
     * travels. A default, like [options].
     */
    suspend fun asking(
        matchId: java.util.UUID,
        userId: java.util.UUID,
        seat: Int?,
        doing: String? = null,
        subject: String? = null,
    ) = Unit

    companion object {
        val NONE =
            object : DecisionAnnouncer {
                override suspend fun ask(
                    matchId: java.util.UUID,
                    userId: java.util.UUID,
                    request: DecisionRequest,
                ) = Unit

                override suspend fun snapshot(
                    matchId: java.util.UUID,
                    userId: java.util.UUID,
                    state: kotlinx.serialization.json.JsonObject,
                ) = Unit

                override suspend fun cleared(
                    matchId: java.util.UUID,
                    userId: java.util.UUID,
                ) = Unit

                override suspend fun refused(
                    matchId: java.util.UUID,
                    userId: java.util.UUID,
                    decisionId: Long,
                    reason: DecisionRefusal,
                ) = Unit
            }
    }
}
