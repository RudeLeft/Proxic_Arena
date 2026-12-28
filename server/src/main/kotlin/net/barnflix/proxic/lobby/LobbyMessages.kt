package net.barnflix.proxic.lobby

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject
import net.barnflix.proxic.room.RoomError
import net.barnflix.proxic.start.BuildInfo
import java.util.UUID

// What the lobby socket says.
//
// Built as JSON objects rather than serialized classes because the
// socket already speaks in envelopes (protocolVersion, type,
// messageId) and the Phase 1 foundation established that shape.
//
// Everything here is SERVER to client. The client's vocabulary is
// small and handled in the socket itself: PING, INVITE,
// INVITE_ACCEPT, INVITE_DECLINE, INVITE_WITHDRAW, JOIN_ASK,
// JOIN_CANCEL, JOIN_ACCEPT, JOIN_DECLINE, CHAT, REACT, ACTIVITY,
// CHAT_EDIT, CHAT_DELETE.
//
// Nothing in a message tells the client what it may DO. §5.67 is
// explicit that identity is never a client claim, and the inverse
// holds too: a client learning it is the host is being told what to
// render, not what it is allowed to ask for. Every rule is
// re-checked server-side when it asks.

internal fun envelope(
    type: String,
    /** A chat line's is the id it is kept under. */
    messageId: UUID = UUID.randomUUID(),
    body: JsonObjectBuilder.() -> Unit = {},
): JsonObject =
    buildJsonObject {
        put("protocolVersion", BuildInfo.PROTOCOL_VERSION)
        put("type", type)
        put("messageId", messageId.toString())
        body()
    }

/** The full list, sent on connect. */
fun presenceMessage(entries: List<PresenceEntry>): JsonObject =
    envelope("PRESENCE") {
        putJsonArray("users") {
            entries.forEach { entry ->
                add(
                    buildJsonObject {
                        put("userId", entry.userId.toString())
                        put("displayName", entry.displayName)
                        // Absent while they are active.
                        entry.awaySince?.let { put("awaySince", it) }
                    },
                )
            }
        }
    }

/**
 * A player went idle, or came back. Only on a change of the
 * player's state (every tab idle, or one back), never per tab.
 */
fun awayMessage(
    userId: UUID,
    awaySince: String?,
): JsonObject =
    envelope("PRESENCE_AWAY") {
        put("userId", userId.toString())
        awaySince?.let { put("awaySince", it) }
    }

/**
 * One person arrived or left.
 *
 * Sent only when a user's FIRST connection opens or LAST one closes
 * : opening a second tab is not an arrival.
 */
fun presenceChange(
    entry: PresenceEntry,
    online: Boolean,
): JsonObject =
    envelope(if (online) "PRESENCE_JOINED" else "PRESENCE_LEFT") {
        put("userId", entry.userId.toString())
        put("displayName", entry.displayName)
        // "last seen just now" from the moment they left.
        if (!online) {
            put(
                "lastSeenAt",
                java.time.Instant
                    .now()
                    .toString(),
            )
        }
    }

/** You have been invited. One of the two ways into a room; Ask to join is the other. */
fun inviteMessage(
    roomId: UUID,
    from: PresenceEntry,
    roomName: String,
): JsonObject =
    envelope("INVITED") {
        put("roomId", roomId.toString())
        put("roomName", roomName)
        putJsonObject("from") {
            put("userId", from.userId.toString())
            put("displayName", from.displayName)
        }
    }

/**
 * A chat line. Kept (ChatStore) under its
 * [messageId], the id reactions, edits and deletes name it by.
 */
fun chatMessage(
    from: PresenceEntry,
    text: String,
    sentAt: String,
    messageId: UUID = UUID.randomUUID(),
): JsonObject =
    envelope("CHAT", messageId) {
        putJsonObject("from") {
            put("userId", from.userId.toString())
            put("displayName", from.displayName)
        }
        put("text", text)
        put("sentAt", sentAt)
    }

/**
 * Somebody put a reaction on a chat line, or took theirs
 * back. Kept with its line; a page that never saw the line
 * simply has nothing to put it on.
 */
fun reactionMessage(
    from: PresenceEntry,
    lineId: String,
    emoji: String,
    on: Boolean,
): JsonObject =
    envelope("REACTION") {
        putJsonObject("from") {
            put("userId", from.userId.toString())
            put("displayName", from.displayName)
        }
        put("lineId", lineId)
        put("emoji", emoji)
        put("on", on)
    }

/**
 * Something was refused.
 *
 * Same shape as the HTTP error model, so the client has one
 * way of showing a refusal regardless of which door it came through.
 */
fun errorMessage(
    code: String,
    detail: String,
): JsonObject =
    envelope("ERROR") {
        put("errorCode", code)
        put("detail", detail)
    }

fun errorMessage(error: RoomError): JsonObject = errorMessage(error.code, error.detail)

/** The inviter's confirmation that it reached somebody. */
fun invitationSentMessage(
    to: PresenceEntry,
    roomId: UUID,
): JsonObject =
    envelope("INVITATION_SENT") {
        put("roomId", roomId.toString())
        putJsonObject("to") {
            put("userId", to.userId.toString())
            put("displayName", to.displayName)
        }
    }
