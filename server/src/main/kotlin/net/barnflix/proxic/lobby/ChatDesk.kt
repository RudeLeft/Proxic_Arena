package net.barnflix.proxic.lobby

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.auth.accounts.User
import net.barnflix.proxic.base.warnCoded
import org.slf4j.LoggerFactory
import java.time.Instant
import java.time.temporal.ChronoUnit
import java.util.UUID

// The chat's half of the lobby socket: CHAT and REACT (Phase 5 Amendment
// 3, specs 0007 and 0013), and since spec 0158 kept lines, CHAT_EDIT and
// CHAT_DELETE, and the history a page is sent when it connects.
//
// Every rule is the server's, whatever the page drew:
// - the words: 1 to 500 characters, through the rate limit (edits,
//   deletes and reactions too);
// - a game line only from, and only to, the players seated in that game,
//   while its chat lives (the 30-minute end screen); nobody else learns
//   such a line exists ("That message is gone.", as for a wrong id);
// - only the author edits; the author or an administrator deletes
//   (administrators see the game chats they are seated in, no others).
//   An administrator deleting somebody else's line is recorded in
//   admin_action, without its words.

/** How the desk answers the one who asked. */
typealias Reply = suspend (JsonObject) -> Unit

class ChatDesk(
    private val hub: LobbyHub,
    private val store: ChatStore,
    private val tables: GameTables,
    private val limiter: ChatLimiter,
    /** Spec 0054 — a lobby line from a room's member keeps the room open: true when its clock moved. */
    private val chatted: (UUID) -> Boolean = { false },
    /** ...and then the room list goes out again. */
    private val roomsMoved: suspend () -> Unit = {},
    /** An administrator deleted somebody else's line (for the Admin records). */
    private val adminDeleted: (User, StoredLine) -> Unit = { _, _ -> },
) {
    private val log = LoggerFactory.getLogger(ChatDesk::class.java)

    /** One of [TYPES] from [user]. A database failure is said, not a dropped socket. */
    suspend fun handle(
        type: String,
        user: User,
        message: JsonObject,
        reply: Reply,
    ) {
        try {
            when (type) {
                "CHAT" -> say(user, message, reply)
                "REACT" -> react(user, message, reply)
                "CHAT_EDIT" -> edit(user, message, reply)
                "CHAT_DELETE" -> delete(user, message, reply)
            }
        } catch (e: java.sql.SQLException) {
            log.warnCoded("CHAT_FAILED", "chat {} failed: {}", type, e.toString())
            reply(errorMessage("CHAT_UNAVAILABLE", "The chat isn't working right now. Try again in a moment."))
        }
    }

    /**
     * What a page is sent when it connects: the lobby's kept lines, and the
     * lines of its player's game (none when they are in no game, which also
     * empties a game chat the page still had).
     */
    suspend fun history(user: User): List<JsonObject> =
        io {
            val table = tables.tableOf(user.userId)
            listOf(
                chatHistoryMessage(store.lobby(), moderator = store.isAdmin(user)),
                chatHistoryMessage(
                    table?.let { store.game(it.matchId) }.orEmpty(),
                    game = true,
                    matchId = table?.matchId,
                ),
            )
        }

    /** Games whose chat is over: deleted for good. On the room sweep's tick. */
    fun sweep(): Int = store.sweep()

    private suspend fun say(
        user: User,
        message: JsonObject,
        reply: Reply,
    ) {
        val text = words(user.userId, message, reply) ?: return
        val table =
            if (message.text("scope") == "game") {
                io { tables.tableOf(user.userId) }
                    ?: return reply(errorMessage("NOT_IN_GAME", "You are not in a game."))
            } else {
                null
            }
        val line = StoredLine(UUID.randomUUID(), table?.matchId, user.userId, user.displayName, text, now())
        io { store.add(line) }
        val out =
            chatMessage(PresenceEntry(user.userId, user.displayName), text, line.sentAt.toString(), line.messageId)
        if (table != null) return hub.sendToAll(table.seats, out.inGame())
        hub.broadcast(out)
        if (runCatching { chatted(user.userId) }.getOrDefault(false)) roomsMoved()
    }

    /**
     * Spec 0007 — one of the six on a line, or taken back. A line that is
     * gone, deleted or not the asker's to see: nothing happens (spec 0007's
     * "an id nobody has is harmless").
     */
    private suspend fun react(
        user: User,
        message: JsonObject,
        reply: Reply,
    ) {
        val lineId = message.uuid("lineId") ?: return reply(errorMessage("INVALID_REQUEST", "That message is gone."))
        val emoji = message.text("emoji")
        if (emoji == null || emoji !in REACTIONS) {
            return reply(errorMessage("INVALID_REQUEST", "That reaction isn't available."))
        }
        if (!limiter.allow(user.userId)) return reply(errorMessage("TOO_FAST", "Slow down a moment."))
        val on = runCatching { message["on"]?.jsonPrimitive?.booleanOrNull }.getOrNull() ?: true
        val (_, audience) = io { visible(lineId, user.userId) } ?: return
        io { store.react(lineId, user.userId, emoji, on) }
        audience.send(reactionMessage(PresenceEntry(user.userId, user.displayName), lineId.toString(), emoji, on))
    }

    /** Spec 0158 — new words for your own line; everybody who sees it gets them, marked edited. */
    private suspend fun edit(
        user: User,
        message: JsonObject,
        reply: Reply,
    ) {
        val lineId = message.uuid("lineId") ?: return reply(GONE)
        val text = words(user.userId, message, reply) ?: return
        val (line, audience) = io { visible(lineId, user.userId) } ?: return reply(GONE)
        if (line.userId != user.userId) {
            return reply(errorMessage("NOT_YOURS", "You can only edit your own messages."))
        }
        val at = now()
        if (!io { store.edit(lineId, text, at) }) return reply(GONE)
        audience.send(chatEditedMessage(lineId, text, at.toString()))
    }

    /**
     * Spec 0158 — your own line, or (an administrator) anybody's: its words
     * and reactions are deleted, and everybody who sees it gets "Message
     * deleted" under the sender's name.
     */
    private suspend fun delete(
        user: User,
        message: JsonObject,
        reply: Reply,
    ) {
        val lineId = message.uuid("lineId") ?: return reply(GONE)
        if (!limiter.allow(user.userId)) return reply(errorMessage("TOO_FAST", "Slow down a moment."))
        val (line, audience) = io { visible(lineId, user.userId) } ?: return reply(GONE)
        val theirs = line.userId != user.userId
        if (theirs && !io { store.isAdmin(user) }) {
            return reply(errorMessage("NOT_YOURS", "You can only delete your own messages."))
        }
        // The delete and its record in one step, then the message: nobody hears of a delete that is not
        // recorded yet, and a page that closes meanwhile cannot come between the two.
        val deleted = io { store.delete(lineId, now()).also { if (it && theirs) record(user, line) } }
        if (!deleted) return reply(GONE)
        audience.send(chatDeletedMessage(lineId))
    }

    /** An administrator's delete, for the Admin records; the delete stands when it cannot be written. */
    private fun record(
        admin: User,
        line: StoredLine,
    ) {
        runCatching { adminDeleted(admin, line) }
            .onFailure { log.warnCoded("RECORD_NOT_WRITTEN", "a chat deletion was not recorded", it) }
    }

    /**
     * The trimmed words of a CHAT or CHAT_EDIT, within the limits and the
     * rate; null (having said why, unless there were none) otherwise.
     */
    private suspend fun words(
        userId: UUID,
        message: JsonObject,
        reply: Reply,
    ): String? {
        val text = message.text("text")?.trim().orEmpty()
        if (text.isEmpty()) return null
        if (text.length > MAX_CHAT_LENGTH) {
            reply(errorMessage("MESSAGE_TOO_LONG", "Keep it to $MAX_CHAT_LENGTH characters or fewer."))
            return null
        }
        if (!limiter.allow(userId)) {
            reply(errorMessage("TOO_FAST", "Slow down a moment."))
            return null
        }
        return text
    }

    /**
     * Line [lineId], not deleted, and who sees it, when [me] may: the
     * lobby's (everybody) or a game's whose chat lives and where [me] is
     * seated. Null otherwise, the same for "no such line" and "not yours to
     * see", so a game's lines stay unknown outside it.
     */
    private fun visible(
        lineId: UUID,
        me: UUID,
    ): Pair<StoredLine, Audience>? {
        val line = store.line(lineId)?.takeUnless { it.deleted } ?: return null
        val matchId = line.matchId ?: return line to Audience(null)
        val seats = tables.seatsOf(matchId)?.takeIf { me in it } ?: return null
        return line to Audience(seats)
    }

    /** Everybody (the lobby's lines, [seats] null) or a game's players. */
    private inner class Audience(
        val seats: List<UUID>?,
    ) {
        suspend fun send(message: JsonObject) {
            if (seats == null) hub.broadcast(message) else hub.sendToAll(seats, message.inGame())
        }
    }

    companion object {
        /** What the desk answers; LobbyService hands these over. */
        val TYPES = setOf("CHAT", "REACT", "CHAT_EDIT", "CHAT_DELETE")

        /** Spec 0007 — the six; the frontend's row (chatEmoji.ts) is the same list. */
        val REACTIONS = setOf("👍", "❤️", "😂", "😮", "😢", "🔥")

        /** Long enough for a sentence, short enough not to be a wall. */
        const val MAX_CHAT_LENGTH = 500

        private val GONE = errorMessage("MESSAGE_GONE", "That message is gone.")
    }
}

/** Blocking database work off the socket's thread. */
private suspend fun <T> io(block: () -> T): T = withContext(Dispatchers.IO) { block() }

/** Stored to the microsecond, as the database keeps it, so a line reads the same live and kept. */
private fun now(): Instant = Instant.now().truncatedTo(ChronoUnit.MICROS)
