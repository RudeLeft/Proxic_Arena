package net.barnflix.proxic.lobby

import java.time.Instant
import java.util.UUID

// The chat of a server without a database, kept in memory.

/** No database (some tests): kept in memory, the same rules, never swept. */
class MemoryChat : ChatStore {
    private val lines = mutableListOf<StoredLine>()

    @Synchronized
    override fun add(line: StoredLine) {
        lines += line
        val lobby = lines.filter { it.matchId == null }
        if (lobby.size > ChatStore.LOBBY_KEPT) lines.removeAll(lobby.take(lobby.size - ChatStore.LOBBY_KEPT).toSet())
    }

    @Synchronized
    override fun lobby(): List<StoredLine> = lines.filter { it.matchId == null }

    @Synchronized
    override fun game(matchId: UUID): List<StoredLine> =
        lines.filter { it.matchId == matchId }.takeLast(ChatStore.GAME_HISTORY_LINES)

    @Synchronized
    override fun line(messageId: UUID): StoredLine? = lines.firstOrNull { it.messageId == messageId }

    @Synchronized
    override fun edit(
        messageId: UUID,
        text: String,
        at: Instant,
    ): Boolean = replace(messageId) { if (it.deleted) null else it.copy(text = text, editedAt = at) }

    @Synchronized
    override fun delete(
        messageId: UUID,
        at: Instant,
    ): Boolean = replace(messageId) { if (it.deleted) null else it.copy(text = null, reactions = emptyMap()) }

    @Synchronized
    override fun react(
        messageId: UUID,
        userId: UUID,
        emoji: String,
        on: Boolean,
    ) {
        replace(messageId) { line ->
            if (line.deleted) return@replace null
            val who = line.reactions[emoji].orEmpty().filter { it != userId } + listOfNotNull(userId.takeIf { on })
            line.copy(reactions = (line.reactions + (emoji to who)).filterValues { it.isNotEmpty() })
        }
    }

    override fun sweep(): Int = 0

    private fun replace(
        messageId: UUID,
        change: (StoredLine) -> StoredLine?,
    ): Boolean {
        val at = lines.indexOfFirst { it.messageId == messageId }
        if (at < 0) return false
        lines[at] = change(lines[at]) ?: return false
        return true
    }
}
