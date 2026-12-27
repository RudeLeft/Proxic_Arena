package net.barnflix.proxic.discord

import net.barnflix.proxic.auth.accounts.UNIQUE_VIOLATION
import java.sql.SQLException
import java.util.UUID
import javax.sql.DataSource

// Spec 0156 (owner, by prompt, 2026-12-06) — which Discord account each
// player linked from their Account page: the Discord account's number, to
// know whom the bot may move when that player clicks Join voice, and its
// name and picture hash for the player's own Account page (shown to nobody
// else). No OAuth token is kept. One Discord account belongs to at most one
// Arena account (the UNIQUE in V047). Unlink deletes the row.

/** A player's linked Discord account. */
data class DiscordLink(
    val userId: UUID,
    val discordId: String,
    val name: String,
    /** Discord's picture hash; null for their default picture. */
    val avatar: String?,
)

class DiscordLinks(
    private val dataSource: DataSource,
) {
    /** Discord account -> Arena account, read once and kept until a link changes. */
    @Volatile private var byDiscord: Map<String, UUID>? = null

    /** Held while the list is read and kept, and while it is dropped: a read before a change is not kept after it. */
    private val lock = Any()

    private fun changed() = synchronized(lock) { byDiscord = null }

    /** Linked: true. False when that Discord account is already another player's. */
    fun link(link: DiscordLink): Boolean {
        val saved =
            try {
                dataSource.connection.use { connection ->
                    connection
                        .prepareStatement(
                            """
                            INSERT INTO discord_link (user_id, discord_user_id, discord_name, discord_avatar)
                            VALUES (?, ?, ?, ?)
                            ON CONFLICT (user_id) DO UPDATE SET discord_user_id = EXCLUDED.discord_user_id,
                                discord_name = EXCLUDED.discord_name, discord_avatar = EXCLUDED.discord_avatar,
                                linked_at = now()
                            """.trimIndent(),
                        ).use {
                            it.setObject(1, link.userId)
                            it.setString(2, link.discordId)
                            it.setString(3, link.name.take(MAX_NAME))
                            it.setString(4, link.avatar)
                            it.executeUpdate()
                        }
                }
                true
            } catch (failure: SQLException) {
                // 23505: the Discord account is another player's.
                if (failure.sqlState != UNIQUE_VIOLATION) throw failure
                false
            }
        changed()
        return saved
    }

    /** Unlinked; true when there was a link. */
    fun unlink(userId: UUID): Boolean {
        val gone =
            dataSource.connection.use { connection ->
                connection.prepareStatement("DELETE FROM discord_link WHERE user_id = ?").use {
                    it.setObject(1, userId)
                    it.executeUpdate() > 0
                }
            }
        changed()
        return gone
    }

    fun of(userId: UUID): DiscordLink? =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    "SELECT discord_user_id, discord_name, discord_avatar FROM discord_link WHERE user_id = ?",
                ).use { statement ->
                    statement.setObject(1, userId)
                    statement.executeQuery().use { rows ->
                        if (rows.next()) {
                            DiscordLink(
                                userId,
                                rows.getString(1),
                                rows.getString(2),
                                rows.getString(3),
                            )
                        } else {
                            null
                        }
                    }
                }
        }

    /** Every link, by Discord account (read on the Discord thread). Throws when the database does not answer. */
    fun all(): Map<String, UUID> = byDiscord ?: synchronized(lock) { read().also { byDiscord = it } }

    private fun read(): Map<String, UUID> =
        dataSource.connection.use { connection ->
            connection.createStatement().use { statement ->
                statement.executeQuery("SELECT discord_user_id, user_id FROM discord_link").use { rows ->
                    buildMap {
                        while (rows.next()) put(rows.getString(1), rows.getObject(2, UUID::class.java))
                    }
                }
            }
        }

    private companion object {
        const val MAX_NAME = 100
    }
}
