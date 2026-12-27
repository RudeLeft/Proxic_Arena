package net.barnflix.proxic.room

import net.barnflix.proxic.base.inTransaction
import net.barnflix.proxic.base.warnCoded
import org.slf4j.Logger
import java.util.UUID
import javax.sql.DataSource

// What a room must react to when the server restarts. PHASE_05 §5.120, §5.122, §5.198, §5.213.

/**
 * What a restart has to put right — §5.120, §5.122, §5.198, §5.213.
 *
 * Rooms are persistent on purpose (§5.119): a restart must not
 * destroy a lobby people were standing in. But some of what was
 * true before the restart is not true after it, and the §5.228
 * audit found that NOTHING was putting those things right.
 *
 * Presence takes care of itself, because it never left memory
 * (§5.120): after a restart there are no connections, so everybody
 * is correctly disconnected. The other two do not:
 *
 * - **Readiness.** §5.198 says reset it conservatively. "Ready" is
 *   a statement about a person who is watching, and after a restart
 *   nobody is: every socket died with the old process. Leaving the
 *   ticks set would show a table ready to start, in front of two
 *   people who have gone to bed.
 *
 * - **A prepared setup.** §5.122 and §5.213: a setup that was not
 *   consumed before the restart is INVALIDATED, never "probably
 *   still fine". It froze a room whose players are all gone, and
 *   the room goes back to OPEN so they can prepare again when they
 *   return.
 *
 * Deck selections are deliberately KEPT. §5.120 lists them among
 * the things that remain, and re-picking a deck you already picked
 * is a cost with no safety benefit — the preflight revalidates
 * everything at preparation anyway (§5.93).
 */
class RoomRecovery(
    private val dataSource: DataSource,
    private val log: Logger,
) {
    fun recover() {
        try {
            val (setups, ready) =
                dataSource.inTransaction { connection ->
                    invalidatePreparedRooms(connection) to clearReadiness(connection)
                }
            if (setups > 0 || ready > 0) {
                log.info("room recovery: $setups prepared setup(s) invalidated, $ready seat(s) un-readied")
            }
        } catch (e: Exception) {
            // A restart must not be stopped by this. The rooms
            // are still there and the worst case is a lobby
            // showing stale ticks, which is better than a
            // server that refuses to come up.
            log.warnCoded("RECOVERY_FAILED", "room recovery failed; continuing", e)
        }
    }

    /** §5.213 — the setup goes, and the room returns to OPEN. */
    private fun invalidatePreparedRooms(connection: java.sql.Connection): Int {
        val roomIds =
            connection
                .prepareStatement(
                    "SELECT room_id FROM room WHERE status = 'READY_FOR_MATCH'",
                ).use { statement ->
                    statement.executeQuery().use { rows ->
                        buildList { while (rows.next()) add(rows.getObject(1, UUID::class.java)) }
                    }
                }

        for (roomId in roomIds) {
            invalidateReadySetups(connection, roomId)
            connection
                .prepareStatement(
                    "UPDATE room SET status = 'OPEN', revision = revision + 1 WHERE room_id = ?",
                ).use {
                    it.setObject(1, roomId)
                    it.executeUpdate()
                }
        }
        return roomIds.size
    }

    /**
     * §5.198 — readiness is reset conservatively.
     *
     * Not `last_activity_at`: a restart is not activity in a room
     * (§5.124, owner D4). A server bounced every night would
     * otherwise keep abandoned rooms alive forever.
     */
    private fun clearReadiness(connection: java.sql.Connection): Int =
        connection
            .prepareStatement(
                """
                UPDATE room_member SET ready = FALSE
                 WHERE ready
                   AND room_id IN (SELECT room_id FROM room WHERE status IN ('OPEN', 'READY_FOR_MATCH'))
                """.trimIndent(),
            ).use { it.executeUpdate() }
}
