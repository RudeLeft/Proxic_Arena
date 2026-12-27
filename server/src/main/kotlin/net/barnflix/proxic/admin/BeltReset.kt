package net.barnflix.proxic.admin

import java.time.Instant
import java.util.UUID
import javax.sql.DataSource

// Starting the Belt again.

/** Spec 0048 — Reset the Belt: from now nobody holds it; the next game's winner takes it. */
class BeltReset(
    private val dataSource: DataSource,
) {
    fun reset(by: UUID): Instant =
        dataSource.connection.use { connection ->
            connection.prepareStatement("INSERT INTO belt_reset (reset_by) VALUES (?) RETURNING reset_at").use { s ->
                s.setObject(1, by)
                s.executeQuery().use { rows ->
                    rows.next()
                    rows.getTimestamp(1).toInstant()
                }
            }
        }
}
