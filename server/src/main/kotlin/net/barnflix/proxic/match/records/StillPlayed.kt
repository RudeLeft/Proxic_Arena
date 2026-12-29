package net.barnflix.proxic.match.records

import java.util.UUID
import javax.sql.DataSource

/** The statuses of a game that isn't over. */
internal val STILL_PLAYED = setOf("LAUNCHING", "RUNNING")

/**
 * Whether this game is still being played. Its record holds both hands, and an
 * administrator may be one of its players: nobody reads it until it is over
 * (the owner's choice).
 */
internal fun DataSource.stillPlayed(matchId: UUID): Boolean =
    connection.use { connection ->
        connection.prepareStatement("SELECT status FROM match WHERE match_id = ?").use { statement ->
            statement.setObject(1, matchId)
            statement.executeQuery().use { rows -> rows.next() && rows.getString(1) in STILL_PLAYED }
        }
    }
