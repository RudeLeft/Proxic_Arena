package net.barnflix.proxic.match.socket

import io.ktor.server.routing.Route
import io.ktor.server.websocket.webSocket
import io.ktor.websocket.CloseReason
import io.ktor.websocket.close
import net.barnflix.proxic.auth.signin.Sessions
import net.barnflix.proxic.auth.signin.socketPrincipal
import net.barnflix.proxic.match.live.MatchRuntime
import net.barnflix.proxic.match.records.MatchStore
import net.barnflix.proxic.start.ServerConfig
import net.barnflix.proxic.web.slowWork
import java.util.UUID
import java.util.concurrent.atomic.AtomicLong
import kotlin.time.Duration

// The match socket — PHASE_06 §6.107-§6.113.
//
// A SEPARATE endpoint from /ws/user, which Phase 5 deliberately
// was not. §6.107 names this one, and the reason to take it at its
// word rather than reuse the lobby socket is §6.108: the
// participation check is per MATCH, and a socket that is already
// open for the lobby would have to acquire and drop that
// authorisation as the user moves in and out of games. A
// connection whose permissions change under it is the kind of
// thing that is correct on the day it is written.
//
// §6.113 is the other half: refreshing must not launch another
// worker, create another match or lose the pending decision.
// Nothing here creates anything — it attaches to a match that
// already exists and asks the runtime what is outstanding.

internal val connectionSequence = AtomicLong()

private const val MATCH_ID = "matchId"

fun Route.matchSocket(
    sessions: Sessions,
    matches: MatchStore,
    runtime: MatchRuntime,
    hub: MatchHub,
    config: ServerConfig,
    /** Spec 0122 -- the rooms, for the watch address (a room's game); null where there are none. */
    rooms: net.barnflix.proxic.room.RoomService? = null,
    /** How often an open connection's sign-in is asked for again. */
    recheck: Duration = STILL_SIGNED_IN,
) {
    // Spec 0122 (P11-E12) -- the two addresses a page opens early, before it
    // knows its game (EarlyMatchSockets.kt). Constant segments: Ktor matches
    // them ahead of `{matchId}` below.
    earlyMatchSockets(sessions, matches, runtime, hub, config, rooms, recheck)
    // Spec 0120 (D8) -- "End the game" for an away player now counts from the
    // game connection (LiveMatch.links), no longer from the lobby's presence.
    webSocket("/ws/matches/{$MATCH_ID}") {
        // §3.78 — the cookie, and our own page (socketPrincipal).
        val principal = socketPrincipal(sessions, config) ?: return@webSocket

        val matchId =
            call.parameters[MATCH_ID]?.let { runCatching { UUID.fromString(it) }.getOrNull() }
        val match = matchId?.let { id -> slowWork { matches.find(id) } }
        val userId = principal.user.userId
        val seat = match?.participants?.firstOrNull { it.userId == userId }?.seatNumber

        // Knowing a match id is not enough. A player gets their own seat's
        // view; anyone else signed in gets the public view while the game is
        // on. A match that doesn't exist and one you may not see close the
        // same way.
        // P11-D4 -- the page takes deltas (`?deltas=1`): a format choice, nothing else.
        val asks = hub.deltas.asked(call.request.queryParameters["deltas"])
        if (match != null && seat == null && mayWatch(match, runtime)) {
            // P11-D6 -- a spectator coming back resumes too, only while the switch is on (decision 2).
            val back =
                ResumePoint
                    .parse(call.request.queryParameters["resume"])
                    .takeIf { hub.deltas.spectatorCatchup }
            whileSignedIn(sessions, recheck) {
                spectate(matchId!!, principal.user, runtime, hub, asks.spectators, back)
            }
            return@webSocket
        }
        // Spec 0067 — a spectator back after the game ended here.
        if (seat == null && toldTheEnd(match, hub)) return@webSocket
        if (match == null || seat == null) {
            close(CloseReason(CloseReason.Codes.VIOLATED_POLICY, "not a participant"))
            return@webSocket
        }

        // P11-D6 (spec 0119) -- the board this page holds, when it came back
        // (`?resume=<gameEpoch>.<stateRevision>`): only ever used to choose
        // among this seat's OWN kept boards (§6.100).
        val resumeFrom = ResumePoint.parse(call.request.queryParameters["resume"])
        whileSignedIn(sessions, recheck) {
            player(PlayerOpen(match.matchId, userId, seat, asks.players, resumeFrom), runtime, hub)
        }
    }
}

internal val socketLog = org.slf4j.LoggerFactory.getLogger("net.barnflix.proxic.match.MatchSocket")

// §6.162's stopMatchesWithServer lives in ServerStopping.kt (spec 0056).
