package net.barnflix.proxic.lobby

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.util.UUID
import javax.sql.DataSource

// The game chat — spec 0013 (owner 2026-10-25).
//
// A chat line or a reaction marked `scope: "game"` goes to the players
// seated in the sender's game and to nobody else: one that is starting
// or running, or that ended within the last half hour, so the two can
// still talk on the end screen. Spec 0158: its lines are kept for exactly
// that long (ChatStore), and sent again to its players when a page
// connects; then the room sweep deletes them.

/** How long after a game ends its players can still talk in it; its chat is kept as long. */
internal const val END_SCREEN_MINUTES = 30

/** A player's game, for its chat: which game, and who is seated in it. */
data class GameTable(
    val matchId: UUID,
    val seats: List<UUID>,
)

/** Where the game chat's lines may go. */
interface GameTables {
    /** [userId]'s game (starting, running, or on its end screen); null when they have none. */
    fun tableOf(userId: UUID): GameTable?

    /** The players of game [matchId] while its chat lives; null once it is over for good. */
    fun seatsOf(matchId: UUID): List<UUID>?

    /** No database: nobody is in a game. */
    object None : GameTables {
        override fun tableOf(userId: UUID): GameTable? = null

        override fun seatsOf(matchId: UUID): List<UUID>? = null
    }
}

/** Who is seated in a player's game, for its chat. */
class GameSeats(
    private val dataSource: DataSource,
) : GameTables {
    /** The players of [userId]'s game, them included; null when they have none. */
    fun of(userId: UUID): List<UUID>? = tableOf(userId)?.seats

    override fun tableOf(userId: UUID): GameTable? {
        val matchId =
            dataSource.connection.use { connection ->
                connection
                    .prepareStatement(
                        """
                        SELECT m.match_id
                          FROM match m
                          JOIN match_participant p ON p.match_id = m.match_id
                         WHERE p.user_id = ?
                           AND (m.status IN ('LAUNCHING', 'RUNNING')
                                OR m.ended_at > now() - make_interval(mins => ?))
                         ORDER BY m.created_at DESC
                         LIMIT 1
                        """.trimIndent(),
                    ).use { statement ->
                        statement.setObject(1, userId)
                        statement.setInt(2, END_SCREEN_MINUTES)
                        statement.executeQuery().use { rows ->
                            if (rows.next()) rows.getObject(1, UUID::class.java) else null
                        }
                    }
            } ?: return null
        return seatsOf(matchId)?.let { GameTable(matchId, it) }
    }

    override fun seatsOf(matchId: UUID): List<UUID>? =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    SELECT p.user_id
                      FROM match_participant p
                      JOIN match m ON m.match_id = p.match_id
                     WHERE p.match_id = ?
                       AND (m.status IN ('LAUNCHING', 'RUNNING')
                            OR m.ended_at > now() - make_interval(mins => ?))
                    """.trimIndent(),
                ).use { statement ->
                    statement.setObject(1, matchId)
                    statement.setInt(2, END_SCREEN_MINUTES)
                    statement.executeQuery().use { rows ->
                        buildList { while (rows.next()) add(rows.getObject(1, UUID::class.java)) }
                            .takeIf { it.isNotEmpty() }
                    }
                }
        }
}

/** The same message, marked as the game's rather than the lobby's. */
fun JsonObject.inGame(): JsonObject = JsonObject(this + ("scope" to JsonPrimitive("game")))
