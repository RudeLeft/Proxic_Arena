package net.barnflix.proxic.match.live

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import net.barnflix.proxic.match.socket.envelope
import net.barnflix.proxic.match.socket.namesOf
import net.barnflix.proxic.match.worker.DecisionRefusal
import net.barnflix.proxic.start.BuildInfo
import java.util.UUID

// Requests a player makes of a running match that are not answers:
// a search of a question's options and a concession
// . Each only routes to the match this process is
// running; [LiveMatch] decides whether the player may.

/** A search, authorised by [LiveMatch] like an answer. */
fun MatchRuntime.search(
    matchId: UUID,
    userId: UUID,
    decisionId: Long,
    query: String,
): DecisionRefusal? {
    val running = liveMatch(matchId) ?: return DecisionRefusal.UNREACHABLE
    return running.search(userId, decisionId, query)
}

/**
 * A concession, authorised by [LiveMatch.concede]. Null when it
 * went to Forge; the game's end then arrives like any other (MATCH).
 */
fun MatchRuntime.concede(
    matchId: UUID,
    userId: UUID,
): String? {
    val running = liveMatch(matchId) ?: return "UNREACHABLE"
    return running.concede(userId)
}

/**
 * A concession the SERVER authorised. The seat is the server's,
 * resolved from the session, never the browser's.
 */
fun concedeFrame(seat: Int): JsonObject =
    envelope("CONCEDE") {
        put("seat", seat)
    }

/** The seat the worker sends the public view as: nobody's. */
const val PUBLIC_SEAT = 0

/** Build the public view (spectators are watching), or stop. */
fun watchedFrame(on: Boolean): JsonObject =
    envelope("WATCHED") {
        put("on", on)
    }

/**
 * How many people are watching, for the players.
 * And who: their display names, one per person, to the players only (the
 * "2 watching" pill lists them on point).
 */
fun watchingMessage(
    count: Int,
    names: List<String> = emptyList(),
): JsonObject =
    envelope("WATCHING") {
        put("count", count)
        put("names", namesOf(names))
    }

/** The concession is on its way to Forge; the game's end follows as MATCH. */
fun concedeAcceptedMessage(): JsonObject = concedeMessage("CONCEDE_ACCEPTED", null)

/** Not taken, and why (NOT_A_PLAYER, UNREACHABLE; the worker's NOT_STARTED, GAME_OVER, NO_GAME, NO_SEAT). */
fun concedeRefusedMessage(reason: String): JsonObject = concedeMessage("CONCEDE_REFUSED", reason)

/**
 * "End the game" for an away player: taken (null) or not, and
 * why (NOT_AWAY, NOT_A_PLAYER, UNREACHABLE). Its own type, so the page
 * never says "You conceded" to the player who stayed. Also
 * sent later, after AWAY_END_ACCEPTED, when the game refused that
 * concession (the worker's reason: GAME_OVER, NO_GAME, NO_SEAT; NOT_STARTED ends the game with no winner instead,
 * MatchDecisions).
 */
fun awayEndMessage(refusal: String?): JsonObject {
    val type = if (refusal == null) "AWAY_END_ACCEPTED" else "AWAY_END_REFUSED"
    return concedeMessage(type, refusal)
}

private fun concedeMessage(
    type: String,
    reason: String?,
): JsonObject =
    envelope(type) {
        reason?.let { put("reason", it) }
    }

/**
 * A step nobody is asked at, for the step bar (public).
 * [sentAt]: when it was first sent (ms, the server's clock), kept
 * with it for a resume (protocol/README.md).
 */
fun stepMessage(
    state: JsonObject,
    sentAt: Long? = null,
): JsonObject =
    envelope(STEP_TYPE) {
        sentAt?.let { put("sentAt", it) }
        put("state", state)
    }

/** The step message's type. */
const val STEP_TYPE = "MATCH_STEP"
