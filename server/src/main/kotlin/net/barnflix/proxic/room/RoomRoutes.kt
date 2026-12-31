package net.barnflix.proxic.room

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable
import net.barnflix.proxic.start.callerId
import net.barnflix.proxic.web.ErrorWords
import net.barnflix.proxic.web.respondError

// Room routes.
//
// Thin on purpose. Every rule about who may do what lives in RoomService,
// inside the transaction that does the writing, for one reason: a rule
// enforced in a route is a rule the next route forgets, and the forgetful
// one is never the tested one. These handlers parse, call, map the answer
// to a status code, and tell the other members.
//
// What a route DOES decide is privacy, because that differs per route. The
// rule: a room you may not see and a room that does not exist give the same
// 404. A signed-in stranger must not be able to learn which room ids are
// real by watching the shape of a refusal.
//
// Authentication is not here either. /api/rooms is gated by the same
// intercept as /api/decks: requireAuth, then csrfOk, then the principal is
// stashed. Every handler below may assume a caller, and none of them may
// assume anything else.

internal const val ROOM_ID = "roomId"
private const val EXPECTED_REVISION = "expectedRoomRevision"

@Serializable
data class RoomResponse(
    val room: RoomView,
)

/** Null is a real answer, not a missing one: no room. */
@Serializable
data class CurrentRoomResponse(
    val room: RoomView? = null,
)

@Serializable
data class SelectDeckRequest(
    /** Null clears the selection, and the player is then no longer ready. */
    val deckId: String? = null,
    val expectedRoomRevision: Long? = null,
)

@Serializable
data class ReadyRequest(
    val ready: Boolean = false,
    val expectedRoomRevision: Long? = null,
)

/** The body is optional, and so is the name. */
@Serializable
data class CreateRoomRequest(
    val name: String? = null,
)

@Serializable
data class PlayerCountRequest(
    val playerCount: Int = 0,
    val expectedRoomRevision: Long? = null,
)

/** The game type the room plays, by its preset id. */
@Serializable
data class RoomFormatRequest(
    val presetId: String = "",
    val expectedRoomRevision: Long? = null,
)

/** The computer's seat: how well it plays, and the deck the host chose for it. */
@Serializable
data class ComputerRequest(
    val level: String = "",
    val deckId: String? = null,
    val expectedRoomRevision: Long? = null,
    /** Which computer to change; null seats another. */
    val userId: String? = null,
)

fun Route.roomRoutes(
    rooms: RoomService,
    announcer: RoomAnnouncer = SilentAnnouncer,
    /** Keep it open; none without a database. */
    idle: RoomIdle? = null,
) {
    route("/rooms") {
        readRoutes(rooms)
        lifecycleRoutes(rooms, announcer)
        memberRoutes(rooms, announcer)
        computerRoute(rooms, announcer)
        idle?.let { keepOpenRoute(it, rooms, announcer) }
    }
}

private fun Route.computerRoute(
    rooms: RoomService,
    announcer: RoomAnnouncer,
) {
    // The host seats the computer, or changes what it plays and how well.
    put("/{$ROOM_ID}/computer") {
        val roomId = roomIdOrNull() ?: return@put respondBadRoomId()
        val body = bodyOrNull<ComputerRequest>()
        val level =
            ComputerLevel.entries.firstOrNull { it.name == body?.level }
                ?: return@put respondBadBody("Choose Easy or Hard.")
        val deckId = body?.deckId?.let(::uuidOrNull)
        if (body?.deckId != null && deckId == null) {
            return@put call.respondError(HttpStatusCode.BadRequest, "INVALID_DECK_ID", ErrorWords.NO_DECK)
        }
        val seated = body?.userId?.let(::uuidOrNull)
        if (body?.userId != null && seated == null) {
            return@put call.respondError(HttpStatusCode.BadRequest, "INVALID_USER_ID", ErrorWords.NO_PLAYER)
        }
        respondRoom(
            rooms,
            rooms.setComputer(roomId, callerId(), level, deckId, body?.expectedRoomRevision, seated),
            announcer,
        )
    }
}

// --- Keep it open ---------------------------------------------

private fun Route.keepOpenRoute(
    idle: RoomIdle,
    rooms: RoomService,
    announcer: RoomAnnouncer,
) {
    // A member presses Keep it open: something happened, and the room's
    // clock starts again for everybody in it.
    post("/{$ROOM_ID}/keep-open") {
        val roomId = roomIdOrNull() ?: return@post respondBadRoomId()
        val room = idle.keepOpen(roomId, callerId()) ?: return@post respondNoSuchRoom()
        announcer.roomChanged(room)
        call.respond(RoomResponse(rooms.views.of(room, callerId())))
    }
}

// --- reads ---------------------------------------------------------------

private fun Route.readRoutes(rooms: RoomService) {
    // What the lobby asks on load, so a refresh puts you
    // back where you were rather than outside it.
    get("/current") {
        call.respond(CurrentRoomResponse(rooms.roomOf(callerId())?.let { rooms.views.of(it, callerId()) }))
    }

    // Members only. A non-member gets exactly the answer
    // somebody naming a room id that was never issued gets.
    get("/{$ROOM_ID}") {
        val roomId = roomIdOrNull() ?: return@get respondBadRoomId()
        val room = rooms.find(roomId)
        if (room == null || !room.isMember(callerId())) return@get respondNoSuchRoom()
        call.respond(RoomResponse(rooms.views.of(room, callerId())))
    }
}

// --- lifecycle -----------------------------------------------------------

private fun Route.lifecycleRoutes(
    rooms: RoomService,
    announcer: RoomAnnouncer,
) {
    // Create a room and sit down in it. The host is a player, so there is
    // no separate "take a seat" step.
    post {
        val request = runCatching { call.receive<CreateRoomRequest>() }.getOrNull()
        val name = RoomNames.typed(request?.name)
        if (name != null && !RoomNames.valid(name)) {
            return@post call.respondError(
                HttpStatusCode.UnprocessableEntity,
                "INVALID_ROOM_NAME",
                "A room name is up to ${RoomNames.MAX_LENGTH} characters on one line.",
            )
        }
        when (val result = rooms.create(callerId(), name)) {
            is RoomResult.Refused -> {
                respondRefusal(result.error)
            }

            is RoomResult.Ok -> {
                announcer.roomChanged(result.room)
                call.respond(HttpStatusCode.Created, RoomResponse(rooms.views.of(result.room, callerId())))
            }
        }
    }

    // A member leaves. If that member is the host,
    // the room goes with them.
    post("/{$ROOM_ID}/leave") {
        val roomId = roomIdOrNull() ?: return@post respondBadRoomId()

        // Read the membership BEFORE the mutation. Afterwards there
        // is nobody left to tell: leaving removes the leaver, and a
        // host leaving removes everybody.
        val before =
            rooms
                .find(roomId)
                ?.members
                ?.map { it.userId }
                .orEmpty()

        when (val result = rooms.leave(roomId, callerId())) {
            is RoomResult.Refused -> {
                respondRefusal(result.error)
            }

            is RoomResult.Ok -> {
                if (result.room.status == RoomStatus.CLOSED) {
                    announcer.roomClosed(roomId, before, "HOST_LEFT")
                } else {
                    announcer.roomChanged(result.room)
                }
                // After the room's own news, so its Discord channel is known as closed.
                // The host leaving closed it, so everyone in its voice goes to Lobby too.
                announcer.leftRoom(callerId(), roomId, result.room.status == RoomStatus.CLOSED)
                call.respond(RoomResponse(rooms.views.of(result.room, callerId())))
            }
        }
    }

    // The host closes it.
    post("/{$ROOM_ID}/close") {
        val roomId = roomIdOrNull() ?: return@post respondBadRoomId()
        val before =
            rooms
                .find(roomId)
                ?.members
                ?.map { it.userId }
                .orEmpty()

        when (val result = rooms.close(roomId, callerId())) {
            is RoomResult.Refused -> {
                respondRefusal(result.error)
            }

            is RoomResult.Ok -> {
                announcer.roomClosed(roomId, before, "CLOSED_BY_HOST")
                // The host chose to leave by closing it: they go to Lobby at once, and so does everybody else
                // in it (the owner's choice).
                announcer.leftRoom(callerId(), roomId, true)
                call.respond(RoomResponse(rooms.views.of(result.room, callerId())))
            }
        }
    }

    // The host chooses what the room plays: Open Format or Commander.
    put("/{$ROOM_ID}/format") {
        val roomId = roomIdOrNull() ?: return@put respondBadRoomId()
        val body = bodyOrNull<RoomFormatRequest>()
        val format =
            body?.let { RoomFormat.of(it.presetId) }
                ?: return@put respondBadBody("Choose Open Format or Commander.")
        respondRoom(rooms, rooms.setFormat(roomId, callerId(), format, body.expectedRoomRevision), announcer)
    }

    // The host chooses how many play, within what the room's game type allows.
    put("/{$ROOM_ID}/player-count") {
        val roomId = roomIdOrNull() ?: return@put respondBadRoomId()
        val body =
            bodyOrNull<PlayerCountRequest>()
                ?: return@put respondBadBody("Choose how many players.")

        respondRoom(
            rooms,
            rooms.setPlayerCount(roomId, callerId(), body.playerCount, body.expectedRoomRevision),
            announcer,
        )
    }
}

// --- membership and seats -------------------------------------------------

private fun Route.memberRoutes(
    rooms: RoomService,
    announcer: RoomAnnouncer,
) {
    // The host removes somebody who is not the host.
    delete("/{$ROOM_ID}/members/{memberUserId}") {
        val roomId = roomIdOrNull() ?: return@delete respondBadRoomId()
        val targetId =
            call.parameters["memberUserId"]?.let(::uuidOrNull)
                ?: return@delete call.respondError(HttpStatusCode.BadRequest, "INVALID_USER_ID", ErrorWords.NO_PLAYER)

        // A DELETE carries no body, so the revision rides in the
        // query string rather than being dropped on the floor.
        val expected = call.request.queryParameters[EXPECTED_REVISION]?.toLongOrNull()

        when (val result = rooms.remove(roomId, callerId(), targetId, expected)) {
            is RoomResult.Refused -> {
                respondRefusal(result.error)
            }

            is RoomResult.Ok -> {
                // The removed user is told separately,
                // because they are no longer in the list that gets
                // the room.
                announcer.removedFromRoom(roomId, targetId, "REMOVED_BY_HOST")
                announcer.roomChanged(result.room)
                call.respond(RoomResponse(rooms.views.of(result.room, callerId())))
            }
        }
    }

    // Each member chooses their OWN deck. There is no parameter for whose,
    // so the host cannot assign a deck because the endpoint cannot say it.
    put("/{$ROOM_ID}/my-deck") {
        val roomId = roomIdOrNull() ?: return@put respondBadRoomId()
        val body =
            bodyOrNull<SelectDeckRequest>()
                ?: return@put respondBadBody("Choose a deck.")

        val raw = body.deckId
        val deckId = raw?.let(::uuidOrNull)
        if (raw != null && deckId == null) {
            return@put call.respondError(HttpStatusCode.BadRequest, "INVALID_DECK_ID", ErrorWords.NO_DECK)
        }

        // Whether they may use the deck is deliberately NOT checked here.
        // canUseDeck runs inside the service's transaction, where the
        // answer cannot go stale between the check and the write.
        respondRoom(
            rooms,
            rooms.selectDeck(roomId, callerId(), deckId, body.expectedRoomRevision),
            announcer,
        )
    }

    // Ready, or not.
    put("/{$ROOM_ID}/ready") {
        val roomId = roomIdOrNull() ?: return@put respondBadRoomId()
        val body =
            bodyOrNull<ReadyRequest>()
                ?: return@put respondBadBody("That couldn't be changed. Try again.")

        val result = rooms.setReady(roomId, callerId(), body.ready, body.expectedRoomRevision)
        // Refused, and the deck they may no longer use is unchosen: the room changed.
        if (result is RoomResult.Refused && result.error == RoomError.DeckNotUsable) {
            rooms.find(roomId)?.let { announcer.roomChanged(it) }
        }
        respondRoom(rooms, result, announcer)
    }
}
