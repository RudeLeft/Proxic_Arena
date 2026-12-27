package net.barnflix.proxic.auth.signin

import kotlinx.serialization.Serializable
import net.barnflix.proxic.auth.accounts.LastSeen
import net.barnflix.proxic.auth.accounts.SignInNames
import net.barnflix.proxic.base.inTransaction
import net.barnflix.proxic.base.warnCoded
import org.slf4j.LoggerFactory
import java.sql.Timestamp
import java.time.Duration
import java.time.Instant
import javax.sql.DataSource

// Sign-in activity an administrator can read — PHASE_07 §7.67,
// Amendment 9 (with the address each attempt came from).
//
// A second copy of what AuthEvents already logs, for one reason: the
// log is readable by whoever can reach the container, and the Admin
// page is for the person who runs the server from a browser. The log
// line is still written; this never replaces it.
//
// Never stores a password in any form (§3.95). The email is the
// normalized one that was TRIED, which §3.96 permits on a failure (the
// username until spec 0154; the column keeps its old name, and V045
// rewrote its old rows to emails, decision 4). Only administrators read it.

enum class SignInKind { SIGNED_IN, FAILED, THROTTLED }

@Serializable
data class SignInView(
    val at: String,
    val kind: String,
    /** Spec 0154 — the email that was used or tried. */
    val email: String,
    /** False when the name matched no account ("No such account"). */
    val known: Boolean,
    val address: String? = null,
    /**
     * Spec 0139 (review #19) — the account's own display name when the name
     * matched one; null when it matched none (the page then shows what was typed).
     */
    val displayName: String? = null,
)

/** [SignInLog.countSince]: the names tried in 24 hours, and the attempts since the day began. */
data class SignInCounts(
    val names: Int,
    val signedIn: Int,
    val failed: Int,
)

class SignInLog(
    private val dataSource: DataSource,
) {
    private val log = LoggerFactory.getLogger(SignInLog::class.java)

    /**
     * Record one attempt. Never throws: a sign-in must not fail
     * because its audit row could not be written, and the log line
     * (AuthEvents) is already there.
     */
    fun record(
        kind: SignInKind,
        typed: String,
        address: String?,
        /** The account, when it is known (signed in); else looked up by the email. */
        userId: java.util.UUID? = null,
    ) {
        runCatching {
            dataSource.connection.use { connection ->
                connection
                    .prepareStatement(
                        """
                        INSERT INTO sign_in_event (kind, username, user_id, address)
                        VALUES (?, ?, coalesce(?::uuid, (SELECT user_id FROM app_user WHERE email = ?)), ?)
                        """.trimIndent(),
                    ).use {
                        val normalized = SignInNames.normalize(typed)
                        it.setString(1, kind.name)
                        it.setString(2, normalized)
                        it.setObject(3, userId)
                        it.setString(4, normalized)
                        it.setString(5, address?.take(MAX_ADDRESS))
                        it.executeUpdate()
                    }
            }
        }.onFailure { log.warnCoded("RECORD_NOT_WRITTEN", "a sign-in record was not written: {}", it.toString()) }
    }

    /** The last [window] of attempts, newest first, at most [limit]. */
    fun recent(
        window: Duration = Duration.ofHours(24),
        limit: Int = 200,
    ): List<SignInView> =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    SELECT e.at, e.kind, e.username, e.user_id IS NOT NULL, e.address, u.display_name
                      FROM sign_in_event e
                      LEFT JOIN app_user u ON u.user_id = e.user_id
                     WHERE e.at > now() - ?::interval
                     ORDER BY e.at DESC, e.event_id DESC
                     LIMIT ?
                    """.trimIndent(),
                ).use { statement ->
                    statement.setString(1, "${window.seconds} seconds")
                    statement.setInt(2, limit)
                    statement.executeQuery().use { rows ->
                        buildList {
                            while (rows.next()) {
                                add(
                                    SignInView(
                                        at = rows.getTimestamp(1).toInstant().toString(),
                                        kind = rows.getString(2),
                                        email = rows.getString(3),
                                        known = rows.getBoolean(4),
                                        address = rows.getString(5),
                                        displayName = rows.getString(6),
                                    ),
                                )
                            }
                        }
                    }
                }
        }

    /**
     * Spec 0241 -- the Admin page's sign-in numbers, counted over every
     * attempt of the last 24 hours, the same window [recent] lists.
     */
    fun countSince(since: Instant): SignInCounts =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    "SELECT count(DISTINCT lower(username)), " +
                        "count(*) FILTER (WHERE at >= ? AND kind = 'SIGNED_IN'), " +
                        "count(*) FILTER (WHERE at >= ? AND kind <> 'SIGNED_IN') " +
                        "FROM sign_in_event WHERE at > now() - interval '24 hours'",
                ).use { statement ->
                    statement.setTimestamp(1, Timestamp.from(since))
                    statement.setTimestamp(2, Timestamp.from(since))
                    statement.executeQuery().use { rows ->
                        rows.next()
                        SignInCounts(rows.getInt(1), rows.getInt(2), rows.getInt(3))
                    }
                }
        }

    /** Forget attempts older than [retention]; a diagnostics window, not an archive. */
    fun purge(retention: Duration = Duration.ofDays(30)): Int =
        dataSource.inTransaction { connection ->
            val older = "${retention.seconds} seconds"
            // Spec 0144 -- keep when they last signed in before the rows go.
            LastSeen.keepSignIns(connection, "e.at + ?::interval < now()") { it.setString(1, older) }
            connection
                .prepareStatement("DELETE FROM sign_in_event WHERE at < now() - ?::interval")
                .use {
                    it.setString(1, older)
                    it.executeUpdate()
                }
        }

    private companion object {
        /** An IPv6 address with a zone is under 64; anything longer is not an address. */
        const val MAX_ADDRESS = 64
    }
}
