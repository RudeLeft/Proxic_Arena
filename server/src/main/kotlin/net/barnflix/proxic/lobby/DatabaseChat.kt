package net.barnflix.proxic.lobby

import net.barnflix.proxic.auth.accounts.User
import net.barnflix.proxic.base.inTransaction
import java.sql.Connection
import java.sql.ResultSet
import java.sql.Timestamp
import java.time.Instant
import java.util.UUID
import javax.sql.DataSource

// The chat kept in the database.

/** The chat in the database (V048: chat_message, chat_reaction). */
class DatabaseChat(
    private val dataSource: DataSource,
) : ChatStore {
    private val read = ChatReader(dataSource)

    override fun add(line: StoredLine) =
        dataSource.inTransaction { connection ->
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
        dataSource.inTransaction { connection ->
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
            gone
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
