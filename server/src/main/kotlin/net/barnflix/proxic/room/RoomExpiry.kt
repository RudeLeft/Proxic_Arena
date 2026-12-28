package net.barnflix.proxic.room

import java.time.Duration
import javax.sql.DataSource

// Finished room records
//
// Closing an idle room is not done here (RoomIdle, RoomMaintenance); this
// removes the records of rooms that closed, after a diagnostics window.

internal class RoomExpiry(
    private val dataSource: DataSource,
) {
    /**
     * Finished rooms are kept briefly, then removed.
     *
     * "Briefly" is the operative word: no permanent match history is built
     * out of lobby records, so this is a diagnostics window and not an
     * archive. CASCADE takes the setups and their seats with it.
     *
     * A room that played a game goes too (the owner's choice; V037): its
     * matches keep the room and setup ids as history, and nothing about a
     * finished game reads the room. A room whose match is still starting or
     * running is never touched -- deleting it out from under a live game is
     * the kind of tidy-up that only shows up in production.
     */
    fun purgeFinished(retention: Duration): Int =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    DELETE FROM room
                     WHERE status IN ('CLOSED', 'EXPIRED')
                       AND last_activity_at < now() - ?::interval
                       AND NOT EXISTS (
                             SELECT 1 FROM match m
                              WHERE m.room_id = room.room_id AND m.status IN ('LAUNCHING', 'RUNNING')
                           )
                    """.trimIndent(),
                ).use {
                    it.setString(1, "${retention.toSeconds()} seconds")
                    it.executeUpdate()
                }
        }
}
