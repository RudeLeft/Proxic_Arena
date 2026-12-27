package net.barnflix.proxic.report

import java.util.UUID
import javax.sql.DataSource

// Admin's "Email new reports" switch.

/** Admin → Reports, "Email new reports": kept in the database, on when never switched. */
class ReportEmailSwitch(
    private val dataSource: DataSource,
) {
    fun on(): Boolean =
        dataSource.connection.use { connection ->
            connection.createStatement().use { statement ->
                statement.executeQuery("SELECT email_on FROM report_email_switch WHERE id = 1").use { rows ->
                    if (rows.next()) rows.getBoolean(1) else true
                }
            }
        }

    /** True when it changed. */
    fun set(
        on: Boolean,
        by: UUID,
    ): Boolean {
        val was = on()
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    INSERT INTO report_email_switch (id, email_on, updated_at, updated_by) VALUES (1, ?, now(), ?)
                    ON CONFLICT (id) DO UPDATE SET email_on = EXCLUDED.email_on, updated_at = now(),
                        updated_by = EXCLUDED.updated_by
                    """.trimIndent(),
                ).use {
                    it.setBoolean(1, on)
                    it.setObject(2, by)
                    it.executeUpdate()
                }
        }
        return was != on
    }
}
