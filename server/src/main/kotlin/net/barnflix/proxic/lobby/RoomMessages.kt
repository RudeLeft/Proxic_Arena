package net.barnflix.proxic.lobby

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import net.barnflix.proxic.match.worker.GameOutcome
import net.barnflix.proxic.room.RoomView
import java.util.UUID

// What the socket says about a ROOM
//
// Split from LobbyMessages, which speaks about the lobby: who is here, who
// invited whom, who said what. These are about one room, its membership and
// its match (UPDATE_WAITING sits here too).

/**
 * Serializing the room view. `encodeDefaults` matches the socket's own
 * serializer, because the default Json drops a property that equals its
 * default, and a client parser is entitled to insist the field is there.
 */
private val viewJson = Json { encodeDefaults = true }

/**
 * The room, as the server holds it.
 *
 * Sent to every member on every change, carrying the revision so a
 * client can tell a stale view from a current one.
 *
 * The SAME [RoomView] the HTTP routes return, deliberately. A lobby
 * learns the room two ways — it asks after a refresh and it
 * is told when something changes — and two hand-built copies
 * of one shape disagree eventually, in a way that surfaces as a
 * client bug long after the cause.
 *
 * Built PER RECIPIENT, which is why this takes a viewer. Another
 * participant does not need your deck's display name, so there is never one
 * broad payload for everybody. The table learns that a seat has chosen;
 * what it chose is the chooser's business. The view is made by
 * `RoomService.views`, as the HTTP answers are (with each seat's avatar).
 */
fun roomMessage(view: RoomView): JsonObject =
    envelope("ROOM") {
        put("room", viewJson.encodeToJsonElement(RoomView.serializer(), view))
    }

/** The host's Start is checking both decks (or stopped checking). */
fun roomCheckingMessage(
    roomId: UUID,
    checking: Boolean,
): JsonObject =
    envelope("ROOM_CHECKING") {
        put("roomId", roomId.toString())
        put("checking", checking)
    }

/**
 * You are out of that room, and it carries on without you.
 *
 * Distinct from ROOM_CLOSED: the room is fine, you are not in it.
 * Telling a removed client "closed" would be a lie it could
 * disprove by being invited back a moment later.
 */
fun removedFromRoomMessage(
    roomId: UUID,
    reason: String,
): JsonObject =
    envelope("ROOM_REMOVED") {
        put("roomId", roomId.toString())
        put("reason", reason)
    }

/** The room you were in is gone (the host left, or it expired). */
fun roomClosedMessage(
    roomId: UUID,
    reason: String,
): JsonObject =
    envelope("ROOM_CLOSED") {
        put("roomId", roomId.toString())
        put("reason", reason)
    }

/**
 * Your deck, your problem
 *
 * Addressed to one player. The detail is written for them and is never
 * broadcast: the rest of the table needs to know that somebody requires
 * attention and nothing more.
 */
fun setupProblemMessage(
    roomId: UUID,
    code: String,
    detail: String,
    computers: Boolean = false,
): JsonObject =
    envelope("SETUP_PROBLEM") {
        put("roomId", roomId.toString())
        put("errorCode", code)
        put("detail", detail)
        if (computers) put("computer", true)
    }

/**
 * Your match moved
 *
 * Built per recipient, like ROOM: a participant sees their own
 * deck by name and everybody else's as a fact. A match is
 * not a reason to relax that — it is the moment somebody would
 * most like to know what they are facing.
 */
fun matchMessage(
    matchId: String,
    status: String,
    failureCode: String?,
    seats: List<Triple<String, Int, String?>>,
    outcome: GameOutcome? = null,
): JsonObject =
    envelope("MATCH") {
        put("matchId", matchId)
        put("status", status)
        failureCode?.let { put("failureCode", it) }
        // FORGE's result, by seat. The browser turns a
        // seat into a name using the participant list it already
        // has; the server does not send "Pat won", because a
        // display name is not an identity.
        outcome?.let {
            put("outcome", it.kind)
            it.winningSeat?.let { seat -> put("winningSeat", seat) }
            put("endedOnTurn", it.turn)
            it.reason?.let { reason -> put("reason", reason) }
            // Who conceded, by seat, as Forge recorded it.
            it.concededSeat?.let { seat -> put("concededSeat", seat) }
            // Why the loser lost, Forge's reason by name.
            it.lossReason?.let { why -> put("lossReason", why) }
            // With 3 or 4, whose loss that is: the last to go out.
            it.losses.lastOrNull()?.let { loss -> put("losingSeat", loss.seat) }
        }
        putJsonArray("participants") {
            seats.forEach { (userId, seat, deckName) ->
                add(
                    buildJsonObject {
                        put("userId", userId)
                        put("seatNumber", seat)
                        put("deckName", deckName)
                    },
                )
            }
        }
    }

/**
 * "Update waiting" is on (or off again), to everybody: a room
 * cannot start a game while it is on and says why, and a player in a game
 * sees a notice that stays until it is off. Sent on every connect, on or off.
 * The words are the page's; this carries only the state.
 */
fun updateWaitingMessage(on: Boolean): JsonObject =
    envelope("UPDATE_WAITING") {
        put("on", on)
    }
