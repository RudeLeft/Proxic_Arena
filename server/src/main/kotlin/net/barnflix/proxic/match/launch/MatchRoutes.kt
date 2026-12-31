package net.barnflix.proxic.match.launch

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.RoutingContext
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import net.barnflix.proxic.base.LogContext
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.deck.pictures.ArtStore
import net.barnflix.proxic.match.records.MatchStore
import net.barnflix.proxic.match.socket.mayWatch
import net.barnflix.proxic.room.RoomResult
import net.barnflix.proxic.room.RoomStatus
import net.barnflix.proxic.room.leaveGame
import net.barnflix.proxic.start.callerId
import net.barnflix.proxic.web.ErrorWords
import net.barnflix.proxic.web.respondError
import org.slf4j.LoggerFactory
import java.util.UUID

// Match routes
//
// Starting a match and finding the one you are in; also abandoning one,
// watching a room's game, one match by id, and its pictures.
//
// One rule shapes the request body: the browser supplies ONLY the setup
// reference. Not participants, not seats, not deck ids, not the player
// count, not the preset, not Forge options. All of those come from the
// immutable setup, because a client that can name its own seat can name
// somebody else's — and because the whole value of freezing a setup is lost
// if the launch can contradict it.
//
// Everything about WHO MAY lives in MatchLauncher, inside the
// transaction that claims. These handlers parse, call, and map the
// answer to a status code.

private const val MATCH_ID = "matchId"

fun Route.matchRoutes(
    launcher: MatchLauncher,
    matches: MatchStore,
    starter: MatchStarter = MatchStarter.NONE,
    rooms: net.barnflix.proxic.room.RoomService? = null,
    roomAnnouncer: net.barnflix.proxic.room.RoomAnnouncer =
        net.barnflix.proxic.room.SilentAnnouncer,
    matchAnnouncer: MatchAnnouncer = MatchAnnouncer.NONE,
    control: MatchControl = MatchControl.NONE,
    assets: MatchAssets = MatchAssets.NONE,
    artStore: ArtStore? = null,
) {
    route("/matches") {
        matchAssetRoute(assets, artStore)

        // The host starts it.
        post {
            val body =
                runCatching { call.receive<LaunchRequest>() }.getOrNull()
                    ?: return@post respondBadRequest("That game could not be started. Press Start Game again.")
            val setupId =
                runCatching { UUID.fromString(body.setupId) }.getOrNull()
                    ?: return@post respondBadRequest("That game could not be started. Press Start Game again.")

            when (val result = launcher.launch(setupId, callerId())) {
                is LaunchResult.Refused -> {
                    respondRefusal(result.error)
                }

                is LaunchResult.Launched -> {
                    // TELL THE OTHER PLAYER. The room just became
                    // IN_MATCH and a match exists; without this
                    // their lobby still shows a prepared room and
                    // they would have to refresh to find out a
                    // match had started. Found by the audit that
                    // followed the "leave room" bug.
                    // The match is launched already: news that cannot be
                    // sent must not keep its game from starting.
                    tellOrLog(result.match) {
                        rooms?.find(result.match.roomId)?.let { roomAnnouncer.roomChanged(it) }
                    }
                    tellOrLog(result.match) { matchAnnouncer.matchChanged(result.match, null, null) }

                    // The answer is LAUNCHING. Forge starts
                    // behind it, and the match becomes RUNNING when
                    // it does. Waiting here would hold the request
                    // open across a JVM spawn.
                    starter.begin(result.match)
                    call.respond(
                        HttpStatusCode.Created,
                        MatchResponse(result.match.viewFor(callerId())),
                    )
                }
            }
        }

        // What a page asks on load, so a refresh puts you
        // back into the match rather than outside it.
        get("/current") {
            val match = matches.activeMatchOf(callerId())
            call.respond(CurrentMatchResponse(match?.viewFor(callerId())))
        }

        /*
         * The escape hatch (TERMINATED).
         *
         * A match that has stopped responding leaves its room locked
         * IN_MATCH, and no lobby action can end it: without this the
         * players could not leave, close, or prepare again until the
         * 24-hour sweep.
         *
         * ANY PARTICIPANT may ask, not just the host: the trapped case is
         * precisely the one where somebody's browser or connection is gone.
         * An abandoned match records no winner, so a game being played ends
         * this way only when everyone in it agrees (the owner's choice), or when
         * somebody has not answered for 2 minutes: the server decides
         * ([MatchControl.abandonPressed]). A losing player concedes.
         */
        post("/{$MATCH_ID}/abandon") {
            val match = playedByCaller(matches) ?: return@post
            val press =
                LogContext.withFields(LogContext.MATCH_ID to match.matchId.toString()) {
                    control.abandonPressed(match, callerId())
                }
            when (press) {
                AbandonPress.ENDED -> {
                    call.respond(MatchResponse(match.copy(status = MatchStatus.TERMINATED).viewFor(callerId())))
                }

                AbandonPress.ASKED -> {
                    call.respond(HttpStatusCode.Accepted, MatchResponse(match.viewFor(callerId())))
                }

                AbandonPress.REFUSED -> {
                    call.respondError(
                        HttpStatusCode.Conflict,
                        "ABANDON_REFUSED",
                        if (match.participants.size > 2) {
                            "Another player wants to keep playing. You can ask again next turn."
                        } else {
                            "The other player wants to keep playing. You can ask again next turn."
                        },
                    )
                }
            }
        }

        // The other player's question to end the game, answered: play on.
        post("/{$MATCH_ID}/play-on") {
            val match = playedByCaller(matches) ?: return@post
            control.playOn(match, callerId())
            call.respond(HttpStatusCode.NoContent)
        }

        leaveRoute(matches, rooms, roomAnnouncer, control)

        watchRoute(matches, rooms, assets)

        // Participants only. Knowing a match id is not
        // sufficient; spectators come in by room (above).
        get("/{$MATCH_ID}") {
            val matchId =
                call.parameters[MATCH_ID]?.let { runCatching { UUID.fromString(it) }.getOrNull() }
                    ?: return@get respondBadRequest(ErrorWords.NO_GAME)

            val match = matches.find(matchId)
            // A match you are not in and a match that does not exist are
            // the same answer.
            if (match == null || match.participants.none { it.userId == callerId() }) {
                return@get call.respondError(HttpStatusCode.NotFound, "MATCH_NOT_FOUND", ErrorWords.NO_GAME)
            }
            call.respond(MatchResponse(match.viewFor(callerId())))
        }
    }
}

private val log = LoggerFactory.getLogger("net.barnflix.proxic.match.MatchRoutes")

private suspend fun tellOrLog(
    match: Match,
    tell: suspend () -> Unit,
) {
    runCatching { tell() }.onFailure {
        val id = match.matchId
        log.warnCoded("MESSAGE_NOT_DELIVERED", "match $id: its launch was not told", it, match = id)
    }
}

/** Out of a game the others play on: back to the lobby, and free to join another room. */
private fun Route.leaveRoute(
    matches: MatchStore,
    rooms: net.barnflix.proxic.room.RoomService?,
    roomAnnouncer: net.barnflix.proxic.room.RoomAnnouncer,
    control: MatchControl,
) {
    post("/{$MATCH_ID}/leave") {
        val match = playedByCaller(matches) ?: return@post
        val left = if (control.isOut(match, callerId())) rooms?.leaveGame(match.roomId, callerId()) else null
        if (left !is RoomResult.Ok) {
            return@post call.respondError(
                HttpStatusCode.Conflict,
                "STILL_PLAYING",
                "You're still in this game. Concede to leave it.",
            )
        }
        val closed = left.room.status == RoomStatus.CLOSED
        tellOrLog(match) {
            if (closed) {
                roomAnnouncer.roomClosed(match.roomId, listOf(callerId()), "HOST_LEFT")
            } else {
                roomAnnouncer.roomChanged(left.room)
            }
            roomAnnouncer.leftRoom(callerId(), match.roomId, closed)
        }
        call.respond(HttpStatusCode.NoContent)
    }
}

/**
 * Watch a room's game: the game it is playing, if it is on here. A player
 * of that game is sent to their own page instead (409).
 */
private fun Route.watchRoute(
    matches: MatchStore,
    rooms: net.barnflix.proxic.room.RoomService?,
    assets: MatchAssets,
) {
    get("/watch/{roomId}") {
        val roomId =
            call.parameters["roomId"]?.let { runCatching { UUID.fromString(it) }.getOrNull() }
                ?: return@get respondBadRequest(ErrorWords.NO_ROOM)
        val room = rooms?.find(roomId)
        val match = room?.let { matches.activeMatchOf(it.hostUserId) }?.takeIf { it.roomId == roomId }
        if (match == null || !mayWatch(match, assets)) {
            return@get call.respondError(HttpStatusCode.NotFound, "NOT_WATCHABLE", "That game can't be watched.")
        }
        if (match.participants.any { it.userId == callerId() }) {
            return@get call.respondError(HttpStatusCode.Conflict, "YOUR_GAME", "This is your own game.")
        }
        call.respond(MatchResponse(match.viewFor(callerId())))
    }
}

// --- plumbing ---------------------------------------------------------------

private typealias Handler = RoutingContext

private suspend fun Handler.respondBadRequest(detail: String) {
    call.respondError(HttpStatusCode.BadRequest, "INVALID_REQUEST", detail)
}

private suspend fun Handler.respondRefusal(error: LaunchError) {
    val status =
        when (error) {
            // A setup you may not launch and one that was never
            // issued are the same answer.
            LaunchError.SetupNotFound -> HttpStatusCode.NotFound

            // You are allowed to ask; you are not the host.
            LaunchError.HostRequired -> HttpStatusCode.Forbidden

            // The request was well formed and the world disagrees.
            LaunchError.AlreadyLaunched,
            LaunchError.SetupNotReady,
            // Not now; once the update is done.
            LaunchError.UpdateWaiting,
            -> HttpStatusCode.Conflict

            // Understood, and cannot be carried out as asked.
            is LaunchError.RevalidationFailed -> HttpStatusCode.UnprocessableEntity
        }
    call.respondError(status, error.code, error.detail)
}

/** The running game the caller plays in, or null once it has answered why not. */
private suspend fun RoutingContext.playedByCaller(matches: MatchStore): Match? {
    val matchId = call.parameters[MATCH_ID]?.let { runCatching { UUID.fromString(it) }.getOrNull() }
    if (matchId == null) {
        respondBadRequest(ErrorWords.NO_GAME)
        return null
    }
    val match = matches.find(matchId)
    // A match you are not in and one that does not exist are the same answer.
    if (match == null || match.participants.none { it.userId == callerId() }) {
        call.respondError(HttpStatusCode.NotFound, "MATCH_NOT_FOUND", ErrorWords.NO_GAME)
        return null
    }
    if (match.status != MatchStatus.LAUNCHING && match.status != MatchStatus.RUNNING) {
        call.respondError(HttpStatusCode.Conflict, "MATCH_NOT_RUNNING", "That game is already over.")
        return null
    }
    return match
}
