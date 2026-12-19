package net.barnflix.proxic.auth

import net.barnflix.proxic.inTransaction
import java.sql.Timestamp
import java.time.Duration
import java.time.Instant
import javax.sql.DataSource

/**
 * One-time links that ended long ago -- spec 0246 (owner 2026-12-18, "After
 * 30 days"). Password resets, address changes, invitations and computer
 * codes each left a row for ever, two kinds with an email address in it.
 *
 * A link ends by the first of: used, cancelled (or replaced), expired. Its
 * row goes [KEEP] after that moment, not after it was made. So:
 * - a working link never goes: it has not ended;
 * - the limits on how many may be asked for look back a day at most, and a
 *   row that ended 30 days ago was made before that;
 * - a spent link stays dead: every link is looked up by its code's hash, and
 *   no row is the same answer as a used one ("no longer valid").
 *
 * No other table points at these four. The accounts they name, the
 * computers the codes linked (`device_link`) and Admin's record of who did
 * what (`admin_action`, kept for good) are other rows, and stay.
 */
class OldLinks(
    private val dataSource: DataSource,
    private val clock: () -> Instant = Instant::now,
) {
    /** Delete them; how many of each kind went, the kinds with none left out. */
    fun purge(): Map<String, Int> {
        val before = Timestamp.from(clock().minus(KEEP))
        return dataSource.inTransaction { connection ->
            TABLES
                .mapValues { (_, sql) ->
                    connection.prepareStatement(sql).use {
                        it.setTimestamp(1, before)
                        it.executeUpdate()
                    }
                }.filterValues { it > 0 }
        }
    }

    companion object {
        /** As long as an ended session or a sign-in is kept. */
        val KEEP: Duration = Duration.ofDays(30)

        /** PostgreSQL's LEAST passes over the empty ones; `expires_at` never is. */
        private val TABLES =
            mapOf(
                "password reset" to "DELETE FROM password_reset WHERE LEAST(used_at, cancelled_at, expires_at) < ?",
                "email change" to "DELETE FROM email_change WHERE LEAST(used_at, cancelled_at, expires_at) < ?",
                "invitation" to "DELETE FROM account_invite WHERE LEAST(used_at, cancelled_at, expires_at) < ?",
                "computer code" to "DELETE FROM device_code WHERE LEAST(used_at, expires_at) < ?",
            )
    }
}
