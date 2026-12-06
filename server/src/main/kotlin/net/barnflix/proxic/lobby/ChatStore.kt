package net.barnflix.proxic.lobby

import net.barnflix.proxic.auth.Role
import net.barnflix.proxic.auth.User
import java.sql.Connection
import java.sql.ResultSet
import java.sql.Timestamp
import java.time.Instant
import java.util.UUID
import javax.sql.DataSource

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

/** The chat in the database (V048: chat_message, chat_reaction). */
class DatabaseChat(
    private val dataSource: DataSource,
) : ChatStore {
    private val read = ChatReader(dataSource)

    override fun add(line: StoredLine) {
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    "INSERT INTO chat_message (message_id, match_id, user_id, text, sent_at) VALUES (?, ?, ?, ?, ?)",
                ).use {
                    it.setObject(1, line.messageId)
                    it.setObject(2, line.matchId)
                    it.setObject(3, line.userId)
                    it.setString(4, line.text)
                    it.setTimestamp(5, Timestamp.from(line.sentAt))
                    it.executeUpdate()
                }
            // The owner's 100: everything older than the 100th newest lobby line goes.
            if (line.matchId == null) {
                connection
                    .prepareStatement(
                        """
                        DELETE FROM chat_message
                         WHERE match_id IS NULL
                           AND seq <= (SELECT seq FROM chat_message WHERE match_id IS NULL
                                        ORDER BY seq DESC OFFSET ? LIMIT 1)
                        """.trimIndent(),
                    ).use {
                        it.setInt(1, ChatStore.LOBBY_KEPT)
                        it.executeUpdate()
                    }
            }
        }
    }

    override fun lobby(): List<StoredLine> = read.lines("c.match_id IS NULL", ChatStore.LOBBY_KEPT) {}

    override fun game(matchId: UUID): List<StoredLine> =
        read.lines("c.match_id = ?", ChatStore.GAME_HISTORY_LINES) { it.setObject(1, matchId) }

    override fun line(messageId: UUID): StoredLine? {
        val found = read.lines("c.message_id = ?", 1) { it.setObject(1, messageId) }
        return found.firstOrNull()
    }

    override fun edit(
        messageId: UUID,
        text: String,
        at: Instant,
    ): Boolean =
        update("UPDATE chat_message SET text = ?, edited_at = ? WHERE message_id = ? AND deleted_at IS NULL") {
            it.setString(1, text)
            it.setTimestamp(2, Timestamp.from(at))
            it.setObject(3, messageId)
        } > 0

    override fun delete(
        messageId: UUID,
        at: Instant,
    ): Boolean =
        dataSource.connection.use { connection ->
            connection.autoCommit = false
            try {
                val gone =
                    connection
                        .prepareStatement(
                            "UPDATE chat_message SET text = NULL, edited_at = NULL, deleted_at = ? " +
                                "WHERE message_id = ? AND deleted_at IS NULL",
                        ).use {
                            it.setTimestamp(1, Timestamp.from(at))
                            it.setObject(2, messageId)
                            it.executeUpdate() == 1
                        }
                if (gone) {
                    connection.prepareStatement("DELETE FROM chat_reaction WHERE message_id = ?").use {
                        it.setObject(1, messageId)
                        it.executeUpdate()
                    }
                }
                connection.commit()
                gone
            } catch (e: java.sql.SQLException) {
                connection.rollback()
                throw e
            } finally {
                connection.autoCommit = true
            }
        }

    override fun react(
        messageId: UUID,
        userId: UUID,
        emoji: String,
        on: Boolean,
    ) {
        val sql =
            if (on) {
                // Only on a line that is still there and not deleted.
                "INSERT INTO chat_reaction (message_id, user_id, emoji) " +
                    "SELECT message_id, ?, ? FROM chat_message WHERE message_id = ? AND deleted_at IS NULL " +
                    "ON CONFLICT DO NOTHING"
            } else {
                "DELETE FROM chat_reaction WHERE user_id = ? AND emoji = ? AND message_id = ?"
            }
        update(sql) {
            it.setObject(1, userId)
            it.setString(2, emoji)
            it.setObject(3, messageId)
        }
    }

    override fun sweep(): Int =
        update(
            """
            DELETE FROM chat_message c
             USING match m
             WHERE c.match_id = m.match_id
               AND m.status NOT IN ('LAUNCHING', 'RUNNING')
               AND (m.ended_at IS NULL OR m.ended_at <= now() - make_interval(mins => ?))
            """.trimIndent(),
        ) { it.setInt(1, END_SCREEN_MINUTES) }

    /** Re-read, not trusted from the connection: an administrator made a player since stops deleting at once. */
    override fun isAdmin(user: User): Boolean =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement("SELECT 1 FROM app_user WHERE user_id = ? AND role = 'ADMIN' AND status = 'ACTIVE'")
                .use {
                    it.setObject(1, user.userId)
                    it.executeQuery().use { rows -> rows.next() }
                }
        }

    /** Rows changed. */
    private fun update(
        sql: String,
        bind: (java.sql.PreparedStatement) -> Unit,
    ): Int =
        dataSource.connection.use { connection ->
            connection.prepareStatement(sql).use {
                bind(it)
                it.executeUpdate()
            }
        }
}

/** DatabaseChat's reading: lines with their names and reactions. */
internal class ChatReader(
    private val dataSource: DataSource,
) {
    /** The newest [limit] lines matching [where], oldest first, each with its reactions. */
    fun lines(
        where: String,
        limit: Int,
        bind: (java.sql.PreparedStatement) -> Unit,
    ): List<StoredLine> =
        dataSource.connection.use { connection ->
            val lines =
                connection
                    .prepareStatement(
                        """
                        SELECT * FROM (
                            SELECT c.message_id, c.match_id, c.user_id, u.display_name, c.text,
                                   c.sent_at, c.edited_at, c.seq
                              FROM chat_message c JOIN app_user u ON u.user_id = c.user_id
                             WHERE $where
                             ORDER BY c.seq DESC
                             LIMIT $limit) newest
                         ORDER BY seq
                        """.trimIndent(),
                    ).use {
                        bind(it)
                        it.executeQuery().use { rows -> buildList { while (rows.next()) add(rows.line()) } }
                    }
            val reactions = reactionsOf(connection, lines.map { it.messageId })
            lines.map { it.copy(reactions = reactions[it.messageId].orEmpty()) }
        }

    private fun ResultSet.line() =
        StoredLine(
            messageId = getObject("message_id", UUID::class.java),
            matchId = getObject("match_id", UUID::class.java),
            userId = getObject("user_id", UUID::class.java),
            displayName = getString("display_name"),
            text = getString("text"),
            sentAt = getTimestamp("sent_at").toInstant(),
            editedAt = getTimestamp("edited_at")?.toInstant(),
        )

    private fun reactionsOf(
        connection: Connection,
        ids: List<UUID>,
    ): Map<UUID, Map<String, List<UUID>>> {
        if (ids.isEmpty()) return emptyMap()
        val found = mutableMapOf<UUID, MutableMap<String, MutableList<UUID>>>()
        connection
            .prepareStatement(
                "SELECT message_id, emoji, user_id FROM chat_reaction WHERE message_id = ANY (?) " +
                    "ORDER BY reacted_at, user_id",
            ).use {
                it.setArray(1, connection.createArrayOf("uuid", ids.toTypedArray()))
                it.executeQuery().use { rows ->
                    while (rows.next()) {
                        found
                            .getOrPut(rows.getObject(1, UUID::class.java)) { linkedMapOf() }
                            .getOrPut(rows.getString(2)) { mutableListOf() }
                            .add(rows.getObject(3, UUID::class.java))
                    }
                }
            }
        return found
    }
}
