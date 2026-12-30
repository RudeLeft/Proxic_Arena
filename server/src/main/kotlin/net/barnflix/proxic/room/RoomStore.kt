package net.barnflix.proxic.room

import net.barnflix.proxic.auth.accounts.UNIQUE_VIOLATION
import net.barnflix.proxic.base.inTransaction
import java.sql.Connection
import java.util.UUID
import javax.sql.DataSource

// Room persistence.
//
// Split from RoomService when detekt found that class past its
// function limit. The seam is deliberate rather than arbitrary:
// RoomService holds the RULES and this holds the SQL, so a rule can
// be read without stepping over a prepared statement.
//
// Everything here takes a Connection rather than opening one. The
// caller owns the transaction, because a rule that reads a room,
// decides, and writes must do all three inside the same one -- which
// is the entire reason two people cannot take the last seat.

internal class RoomStore(
    private val dataSource: DataSource,
) {
    fun <T> inTransaction(body: (Connection) -> T): T = dataSource.inTransaction(body)

    fun <T> withConnection(body: (Connection) -> T): T = dataSource.connection.use(body)

    /**
     * The room, locked for update.
     *
     * `FOR UPDATE` is the whole concurrency story: two people
     * joining the last seat at the same moment serialise here, so
     * the second one sees a full room rather than a free seat that
     * was free a millisecond ago.
     */
    fun lockedRoom(
        connection: Connection,
        roomId: UUID,
    ): Room? {
        connection
            .prepareStatement("SELECT room_id FROM room WHERE room_id = ? FOR UPDATE")
            .use { statement ->
                statement.setObject(1, roomId)
                statement.executeQuery().use { rows ->
                    if (!rows.next()) return null
                }
            }
        return load(connection, roomId)
    }

    /**
     * The room a user is in: open, or ready for a match -- and, with
     * [includeInMatch], one whose match is being played.
     *
     * "One room at a time" and a refresh need the match case: without it a
     * player in a running match could host or join another room, and a
     * refreshed page would be told it had none. The deck-access watch
     * leaves it out on purpose: a share revoked mid-match must not touch
     * the room the match was launched from.
     */
    fun activeRoomOf(
        connection: Connection,
        userId: UUID,
        includeInMatch: Boolean = false,
    ): UUID? =
        connection
            .prepareStatement(
                """
                SELECT m.room_id FROM room_member m
                  JOIN room r ON r.room_id = m.room_id
                 WHERE m.user_id = ?
                   AND (r.status IN ('OPEN', 'READY_FOR_MATCH') OR (? AND r.status = 'IN_MATCH'))
                """.trimIndent(),
            ).use { statement ->
                statement.setObject(1, userId)
                statement.setBoolean(2, includeInMatch)
                statement.executeQuery().use { rows ->
                    if (rows.next()) rows.getObject(1, UUID::class.java) else null
                }
            }

    fun seat(
        connection: Connection,
        roomId: UUID,
        userId: UUID,
        seatNumber: Int,
    ) {
        try {
            connection
                .prepareStatement(
                    "INSERT INTO room_member (room_id, user_id, seat_number) VALUES (?, ?, ?)",
                ).use {
                    it.setObject(1, roomId)
                    it.setObject(2, userId)
                    it.setInt(3, seatNumber)
                    it.executeUpdate()
                }
        } catch (e: java.sql.SQLException) {
            // Two tabs raced past activeRoomOf: the
            // database's one-room index is the guard.
            if (e.sqlState == UNIQUE_VIOLATION && e.message.orEmpty().contains("room_member_one_room")) {
                throw AlreadySeated()
            }
            throw e
        }
    }

    /** The user already holds a seat in another live room (V036). */
    class AlreadySeated : RuntimeException("already seated in another room")

    fun removeMember(
        connection: Connection,
        roomId: UUID,
        userId: UUID,
    ) {
        connection
            .prepareStatement(
                "DELETE FROM room_member WHERE room_id = ? AND user_id = ?",
            ).use {
                it.setObject(1, roomId)
                it.setObject(2, userId)
                it.executeUpdate()
            }
    }

    fun close(
        connection: Connection,
        roomId: UUID,
    ) {
        connection
            .prepareStatement(
                "UPDATE room SET status = 'CLOSED', revision = revision + 1, " +
                    "last_activity_at = now() WHERE room_id = ?",
            ).use {
                it.setObject(1, roomId)
                it.executeUpdate()
            }
        // An unconsumed setup does not survive its room: a closed room
        // would leave a READY snapshot behind, and a match could be
        // launched for a room nobody is in.
        invalidateReadySetups(connection, roomId)

        // Everyone is removed from the active room. The room
        // row survives as a CLOSED record until the sweep.
        connection.prepareStatement("DELETE FROM room_member WHERE room_id = ?").use {
            it.setObject(1, roomId)
            it.executeUpdate()
        }
    }

    fun clearReadiness(
        connection: Connection,
        roomId: UUID,
    ) {
        connection
            .prepareStatement(
                "UPDATE room_member SET ready = FALSE WHERE room_id = ?",
            ).use {
                it.setObject(1, roomId)
                it.executeUpdate()
            }
    }

    /** A member's deck let go, and so their ready tick. */
    fun clearDeck(
        connection: Connection,
        roomId: UUID,
        userId: UUID,
    ) {
        connection
            .prepareStatement(
                "UPDATE room_member SET selected_deck_id = NULL, ready = FALSE WHERE room_id = ? AND user_id = ?",
            ).use {
                it.setObject(1, roomId)
                it.setObject(2, userId)
                it.executeUpdate()
            }
    }

    /**
     * Record activity and bump the revision.
     *
     * One statement for both, because a mutation that moved the room
     * without moving its revision is how a stale client's write gets
     * accepted.
     */
    fun touch(
        connection: Connection,
        roomId: UUID,
    ) {
        connection
            .prepareStatement(
                "UPDATE room SET revision = revision + 1, last_activity_at = now() WHERE room_id = ?",
            ).use {
                it.setObject(1, roomId)
                it.executeUpdate()
            }
    }

    fun load(
        connection: Connection,
        roomId: UUID,
    ): Room? {
        val room =
            connection
                .prepareStatement(
                    """
                    SELECT host_user_id, preset_id, desired_player_count, status, revision,
                           name, last_activity_at
                      FROM room WHERE room_id = ?
                    """.trimIndent(),
                ).use { statement ->
                    statement.setObject(1, roomId)
                    statement.executeQuery().use { rows ->
                        if (!rows.next()) {
                            null
                        } else {
                            Room(
                                roomId = roomId,
                                hostUserId = rows.getObject(1, UUID::class.java),
                                presetId = rows.getString(2),
                                desiredPlayerCount = rows.getInt(3),
                                status = RoomStatus.valueOf(rows.getString(4)),
                                revision = rows.getLong(5),
                                members = emptyList(),
                                name = rows.getString(6),
                                lastActivityAt = rows.getTimestamp(7).toInstant(),
                            )
                        }
                    }
                } ?: return null

        val members =
            connection
                .prepareStatement(
                    """
                    SELECT m.user_id, u.display_name, m.seat_number,
                           m.selected_deck_id, d.display_name, m.ready
                      FROM room_member m
                      JOIN app_user u ON u.user_id = m.user_id
                      LEFT JOIN imported_deck d ON d.deck_id = m.selected_deck_id
                     WHERE m.room_id = ?
                     ORDER BY m.seat_number
                    """.trimIndent(),
                ).use { statement ->
                    statement.setObject(1, roomId)
                    statement.executeQuery().use { rows ->
                        buildList {
                            while (rows.next()) {
                                val userId = rows.getObject(1, UUID::class.java)
                                add(
                                    RoomMember(
                                        userId = userId,
                                        displayName = rows.getString(2),
                                        seatNumber = rows.getInt(3),
                                        selectedDeckId = rows.getObject(4, UUID::class.java),
                                        selectedDeckName = rows.getString(5),
                                        ready = rows.getBoolean(6),
                                        isHost = userId == room.hostUserId,
                                    ),
                                )
                            }
                        }
                    }
                }

        return room.copy(members = members)
    }
}

/** The rooms in the lobby where somebody has [deckId] selected, each with who has. */
internal fun seatsHolding(
    connection: Connection,
    deckId: UUID,
): Map<UUID, List<UUID>> =
    connection
        .prepareStatement(
            """
            SELECT m.room_id, m.user_id
              FROM room_member m
              JOIN room r ON r.room_id = m.room_id
             WHERE m.selected_deck_id = ?
               AND r.status IN ('OPEN', 'READY_FOR_MATCH')
            """.trimIndent(),
        ).use { statement ->
            statement.setObject(1, deckId)
            statement.executeQuery().use { rows ->
                buildList {
                    while (rows.next()) {
                        add(rows.getObject(1, UUID::class.java) to rows.getObject(2, UUID::class.java))
                    }
                }.groupBy({ it.first }, { it.second })
            }
        }
