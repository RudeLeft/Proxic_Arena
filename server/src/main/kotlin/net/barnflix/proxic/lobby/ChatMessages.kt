package net.barnflix.proxic.lobby

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject
import java.util.UUID

// What the socket says about the kept chat — spec 0158. Next to CHAT and
// REACTION (LobbyMessages.kt), which a kept line still goes out as.

/**
 * The kept lines, sent to one page when it connects: the lobby's (`scope`
 * absent) or its player's game's (`scope: "game"`, with `matchId`; no lines
 * when they are in no game). [moderator]: the page may offer Delete on
 * everybody's lines (an administrator); the server checks again on every
 * delete.
 */
fun chatHistoryMessage(
    lines: List<StoredLine>,
    game: Boolean = false,
    matchId: UUID? = null,
    moderator: Boolean = false,
): JsonObject {
    val message =
        envelope("CHAT_HISTORY") {
            matchId?.let { put("matchId", it.toString()) }
            if (moderator) put("moderator", true)
            putJsonArray("lines") { lines.forEach { add(it.json()) } }
        }
    return if (game) message.inGame() else message
}

/** One kept line as CHAT_HISTORY lists it: CHAT's fields, and what happened to it since. */
private fun StoredLine.json(): JsonObject =
    buildJsonObject {
        put("messageId", messageId.toString())
        putJsonObject("from") {
            put("userId", userId.toString())
            put("displayName", displayName)
        }
        text?.let { put("text", it) }
        put("sentAt", sentAt.toString())
        editedAt?.let { put("editedAt", it.toString()) }
        if (deleted) put("deleted", true)
        if (reactions.isNotEmpty()) {
            putJsonObject("reactions") {
                reactions.forEach { (emoji, who) ->
                    putJsonArray(emoji) { who.forEach { add(it.toString()) } }
                }
            }
        }
    }

/** Somebody changed the words of their line: everybody who can see it gets the new ones. */
fun chatEditedMessage(
    lineId: UUID,
    text: String,
    editedAt: String,
): JsonObject =
    envelope("CHAT_EDITED") {
        put("lineId", lineId.toString())
        put("text", text)
        put("editedAt", editedAt)
    }

/** A line was deleted (its words and reactions are gone): "Message deleted" in its place. */
fun chatDeletedMessage(lineId: UUID): JsonObject =
    envelope("CHAT_DELETED") {
        put("lineId", lineId.toString())
    }
