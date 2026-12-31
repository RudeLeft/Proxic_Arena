package net.barnflix.proxic.match.records

import net.barnflix.proxic.match.launch.Match
import net.barnflix.proxic.match.launch.MatchParticipant
import net.barnflix.proxic.match.launch.MatchStatus
import net.barnflix.proxic.room.ComputerLevel
import java.sql.Connection
import java.util.UUID
import javax.sql.DataSource

// Reading matches
//
// SQL only, the same seam RoomStore has. MatchLauncher owns the one
// write that matters; this owns the reads.

class MatchStore(
    private val dataSource: DataSource,
) {
    fun find(matchId: UUID): Match? = dataSource.connection.use { connection -> load(connection, matchId) }

    /**
     * The match this user is currently in, if any.
     *
     * "Currently" means LAUNCHING or RUNNING. A match that ended, failed or
     * was terminated is history: returning it would put a refreshing
     * browser back into a game that is over, which is the opposite of what
     * a refresh is for.
     *
     * Nor one they are out of and left (a game for 3 or 4): they have no seat in its room any more.
     *
     * At most one, because a setup makes one match and a user is in one
     * room. The LIMIT is a belt rather than a rule — if two ever appeared,
     * answering with one of them arbitrarily would hide the fault.
     */
    fun activeMatchOf(userId: UUID): Match? =
        dataSource.connection.use { connection ->
            val matchId =
                connection
                    .prepareStatement(
                        """
                        SELECT m.match_id
                          FROM match m
                          JOIN match_participant p ON p.match_id = m.match_id
                          JOIN room_member r ON r.room_id = m.room_id AND r.user_id = p.user_id
                         WHERE p.user_id = ?
                           AND m.status IN ('LAUNCHING', 'RUNNING')
                         ORDER BY m.created_at DESC
                         LIMIT 1
                        """.trimIndent(),
                    ).use { statement ->
                        statement.setObject(1, userId)
                        statement.executeQuery().use { rows ->
                            if (rows.next()) rows.getObject(1, UUID::class.java) else null
                        }
                    }
            matchId?.let { load(connection, it) }
        }

    private fun load(
        connection: Connection,
        matchId: UUID,
    ): Match? {
        val header =
            connection
                .prepareStatement(
                    "SELECT setup_id, room_id, status, preset_id, failure_code FROM match WHERE match_id = ?",
                ).use { statement ->
                    statement.setObject(1, matchId)
                    statement.executeQuery().use { rows ->
                        if (!rows.next()) {
                            null
                        } else {
                            Header(
                                setupId = rows.getObject(1, UUID::class.java),
                                roomId = rows.getObject(2, UUID::class.java),
                                status = MatchStatus.valueOf(rows.getString(3)),
                                presetId = rows.getString(4),
                                failureCode = rows.getString(5),
                            )
                        }
                    }
                } ?: return null

        return Match(
            matchId = matchId,
            setupId = header.setupId,
            roomId = header.roomId,
            status = header.status,
            presetId = header.presetId,
            participants = participantsOf(connection, matchId),
            failureCode = header.failureCode,
        )
    }

    private data class Header(
        val setupId: UUID,
        val roomId: UUID,
        val status: MatchStatus,
        val presetId: String,
        val failureCode: String?,
    )

    private fun participantsOf(
        connection: Connection,
        matchId: UUID,
    ): List<MatchParticipant> =
        connection
            .prepareStatement(
                """
                SELECT user_id, seat_number, deck_id, deck_name_snapshot,
                       display_name_snapshot, team_id, computer
                  FROM match_participant
                 WHERE match_id = ?
                 ORDER BY seat_number
                """.trimIndent(),
            ).use { statement ->
                statement.setObject(1, matchId)
                statement.executeQuery().use { rows ->
                    buildList {
                        while (rows.next()) {
                            add(
                                MatchParticipant(
                                    userId = rows.getObject(1, UUID::class.java),
                                    seatNumber = rows.getInt(2),
                                    deckId = rows.getObject(3, UUID::class.java),
                                    deckName = rows.getString(4),
                                    displayName = rows.getString(5),
                                    teamId = rows.getObject(6) as? Int,
                                    computer = rows.getString(7)?.let(ComputerLevel::valueOf),
                                ),
                            )
                        }
                    }
                }
            }
}
