package net.barnflix.proxic.room

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import net.barnflix.proxic.deck.check.CheckTurns
import net.barnflix.proxic.start.callerId
import net.barnflix.proxic.web.respondError

// Preparing a match
//
// Two host-only endpoints and one read. Everything they decide is decided
// in MatchSetupService; what lives here is who is told what, because
// privacy is a property of WHERE an answer is sent and the service cannot
// see the sockets.
//
// The division: the host is told WHICH seats need attention, each
// affected player is told WHAT is wrong with their own deck, and
// nobody is told about anybody else's. A host who could read the
// other player's validation error would be reading something about
// a deck that was shared with that player, not with the table.

@Serializable
data class SeatAttentionView(
    val userId: String,
    /**
     * Deliberately a boolean and not a code.
     *
     * The table needs "ready" or "requires attention". A
     * code would leak the shape of the problem (a missing deck and
     * a revoked share are different facts about another person),
     * and a UI that renders a checklist needs no more than this.
     */
    val needsAttention: Boolean,
)

@Serializable
data class NotReadyResponse(
    val errorCode: String = "SETUP_NOT_READY",
    val detail: String,
    val seats: List<SeatAttentionView>,
    // Every error reply carries its request id.
    val requestId: String? = null,
)

@Serializable
data class MatchSetupResponse(
    val setup: MatchSetupView,
    val room: RoomView,
)

@Serializable
data class CurrentSetupResponse(
    val setup: MatchSetupView? = null,
)

fun Route.matchSetupRoutes(
    setups: MatchSetupService,
    rooms: RoomService,
    announcer: RoomAnnouncer = SilentAnnouncer,
) {
    // Validate and freeze. This does not start Forge.
    post("/rooms/{$ROOM_ID}/prepare-match") {
        val roomId = roomIdOrNull() ?: return@post respondBadRoomId()
        val expected = call.request.queryParameters["expectedRoomRevision"]?.toLongOrNull()
        // Both players hear the check begin; a check that ends
        // without a match says so too (a match arrives as its own news).
        val checking = rooms.find(roomId)?.takeIf { it.isHost(callerId()) }
        checking?.let { announcer.roomChecking(it, true) }

        val answer =
            try {
                CheckTurns.inTurn(callerId()) { setups.prepare(roomId, callerId(), expected) }
            } catch (failed: Exception) {
                // A check that broke ends too: both pages kept "Checking decks" up.
                withContext(NonCancellable) { checking?.let { announcer.roomChecking(it, false) } }
                throw failed
            }
        when (val result = answer) {
            is PrepareResult.Refused -> {
                checking?.let { announcer.roomChecking(it, false) }
                respondRefusal(result.error)
            }

            is PrepareResult.NotReady -> {
                checking?.let { announcer.roomChecking(it, false) }
                // The failed check may have un-readied seats, so both pages
                // get the room first: one holding the old revision has its
                // next choice refused.
                val room = rooms.find(roomId)
                room?.let { announcer.roomChanged(it) }
                // Each player's own detail goes to that
                // player, over the socket they already hold.
                // The computer's deck is the host's to change; their own comes last, so it is the one shown.
                for (problem in result.problems.sortedBy { it.userId !in TheComputer.userIds }) {
                    val computers = problem.userId in TheComputer.userIds
                    val to = if (computers) callerId() else problem.userId
                    announcer.setupProblem(to, roomId, problem.code, problem.detail, computers)
                }

                // And the host gets a checklist, not a
                // transcript. Every member appears, so the answer
                // does not reveal the roster by omission.
                val needingAttention = result.problems.map { it.userId }.toSet()
                val seats =
                    room?.members.orEmpty().map { member ->
                        SeatAttentionView(
                            member.userId.toString(),
                            member.userId in needingAttention,
                        )
                    }

                call.respondError(HttpStatusCode.Conflict) {
                    NotReadyResponse(
                        detail = "A seat needs attention before the game can start.",
                        seats = seats,
                        requestId = it,
                    )
                }
            }

            is PrepareResult.Prepared -> {
                announcer.roomChanged(result.room)
                call.respond(MatchSetupResponse(result.setup, rooms.views.of(result.room, callerId())))
            }
        }
    }

    // Back to OPEN, readiness reset, deck choices kept.
    post("/rooms/{$ROOM_ID}/cancel-preparation") {
        val roomId = roomIdOrNull() ?: return@post respondBadRoomId()

        when (val result = setups.cancel(roomId, callerId())) {
            is RoomResult.Refused -> {
                respondRefusal(result.error)
            }

            is RoomResult.Ok -> {
                announcer.roomChanged(result.room)
                call.respond(RoomResponse(rooms.views.of(result.room, callerId())))
            }
        }
    }

    // What the lobby shows once a match is prepared. Members only: a
    // non-member asking gets the same 404 as somebody naming a room that
    // does not exist.
    get("/rooms/{$ROOM_ID}/match-setup") {
        val roomId = roomIdOrNull() ?: return@get respondBadRoomId()
        val room = rooms.find(roomId)
        if (room == null || !room.isMember(callerId())) return@get respondNoSuchRoom()
        call.respond(CurrentSetupResponse(setups.readySetup(roomId)))
    }
}

/** What this server supports, server-authoritative. */
@Serializable
data class MatchPresetView(
    val presetId: String,
    val displayName: String,
    val allowedPlayerCounts: List<Int>,
)

@Serializable
data class MatchPresetsResponse(
    val presets: List<MatchPresetView>,
)

/**
 * The preset list the browser may offer.
 *
 * The server, not the browser, says what is supported (FMT-001). No page
 * reads it yet.
 */
fun Route.matchPresetRoutes() {
    get("/match-presets") {
        call.respond(
            MatchPresetsResponse(
                RoomFormat.entries.map {
                    MatchPresetView(
                        it.presetId,
                        it.displayName,
                        allowedPlayerCounts = listOf(2),
                    )
                },
            ),
        )
    }
}
