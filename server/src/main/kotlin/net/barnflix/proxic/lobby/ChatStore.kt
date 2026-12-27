package net.barnflix.proxic.lobby

import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.accounts.User
import java.time.Instant
import java.util.UUID

// Spec 0158 (owner, by prompt, 2026-12-06) — the chat is kept.
//
// The lobby keeps its last 100 messages; a game's chat is kept while the
// game is played and through its 30-minute end screen, then the room sweep
// deletes it for good. A deleted message keeps its place (everybody sees
// "Message deleted" under the sender's name) but its words are removed
// from the database, not hidden, and its reactions go with them.
//
// Who may see, edit or delete a line is ChatDesk's to decide; this only
// keeps what it is told. Never a line's words in a log.

/** One kept line. [text] is null once it is deleted. */
data class StoredLine(
    val messageId: UUID,
    /** The line's game; null for the lobby's. */
    val matchId: UUID?,
    val userId: UUID,
    val displayName: String,
    val text: String?,
    val sentAt: Instant,
    val editedAt: Instant? = null,
    /** Emoji to who put it there, in the order they did. */
    val reactions: Map<String, List<UUID>> = emptyMap(),
) {
    val deleted: Boolean get() = text == null
}

/** Where the chat is kept. */
interface ChatStore {
    fun add(line: StoredLine)

    /** The lobby's kept lines, oldest first. */
    fun lobby(): List<StoredLine>

    /** Game [matchId]'s lines, oldest first (the last [GAME_HISTORY_LINES]). */
    fun game(matchId: UUID): List<StoredLine>

    /** One line, deleted or not; null when there is no such line (or it was swept). */
    fun line(messageId: UUID): StoredLine?

    /** New words for a line that is not deleted; false when there is none. */
    fun edit(
        messageId: UUID,
        text: String,
        at: Instant,
    ): Boolean

    /** The words and reactions removed for good; false when it was already gone. */
    fun delete(
        messageId: UUID,
        at: Instant,
    ): Boolean

    /** A reaction put on, or taken back. */
    fun react(
        messageId: UUID,
        userId: UUID,
        emoji: String,
        on: Boolean,
    )

    /** Games whose chat is over (ended more than the end screen ago): their lines deleted. */
    fun sweep(): Int

    /** Whether [user] is an administrator now (they may delete anybody's line). */
    fun isAdmin(user: User): Boolean = user.role == Role.ADMIN

    companion object {
        /** The owner's number: the lobby keeps this many messages. */
        const val LOBBY_KEPT = 100

        /** A game's chat sent on connect: its last this many lines (the page keeps as many). */
        const val GAME_HISTORY_LINES = 200
    }
}
