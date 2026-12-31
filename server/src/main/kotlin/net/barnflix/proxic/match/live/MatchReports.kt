package net.barnflix.proxic.match.live

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import net.barnflix.proxic.match.socket.envelope
import net.barnflix.proxic.start.BuildInfo
import java.util.UUID

// A player closing their report window: the gathered
// reports up to a stamp are gone for their seat. Routed like a concession:
// [LiveMatch.reportsClosed] decides whose seat it is.

/**
 * [userId] closed their report window, which showed
 * reports up to [upTo]: routed to the worker for their own seat
 * ([LiveMatch.reportsClosed]). Null when it went, or why not.
 */
fun MatchRuntime.reportsClosed(
    matchId: UUID,
    userId: UUID,
    upTo: Long,
): String? {
    val running = liveMatch(matchId) ?: return "UNREACHABLE"
    return running.reportsClosed(userId, upTo)
}

/**
 * [userId] clicked on while the top of the stack rested ([LiveMatch.restOver]). Whether that ends the rest is
 * the worker's: only the one person at a table with computers may.
 */
fun MatchRuntime.restOver(
    matchId: UUID,
    userId: UUID,
    entry: Int,
): String? {
    val running = liveMatch(matchId) ?: return "UNREACHABLE"
    return running.restOver(userId, entry)
}

/** Going on, for the seat the SERVER resolved. */
fun restOverFrame(
    seat: Int,
    entry: Int,
): JsonObject =
    envelope("REST_OVER") {
        put("seat", seat)
        put("entry", entry)
    }

/** A closed report window, for the seat the SERVER resolved. */
fun reportsClosedFrame(
    seat: Int,
    upTo: Long,
): JsonObject =
    envelope("REPORTS_CLOSED") {
        put("seat", seat)
        put("upTo", upTo)
    }
