package net.barnflix.proxic.auth.signin

import net.barnflix.proxic.auth.accounts.AccountStatus
import net.barnflix.proxic.auth.accounts.LastSeen
import net.barnflix.proxic.auth.accounts.Principal
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.accounts.User
import net.barnflix.proxic.base.inTransaction
import java.security.MessageDigest
import java.security.SecureRandom
import java.sql.Connection
import java.sql.Timestamp
import java.time.Duration
import java.time.Instant
import java.util.Base64
import java.util.UUID
import javax.sql.DataSource

// Sessions: how long one lasts, its token, opening, checking and ending it.

object SessionPolicy {
    /** Idle and absolute, both enforced. */
    val IDLE = Duration.ofDays(7)
    val ABSOLUTE = Duration.ofDays(30)

    /** 256 bits from a CSPRNG. */
    const val TOKEN_BYTES = 32

    /** Devices one account may be signed in on at once: far more than anybody owns. */
    const val MOST = 50
}

/**
 * Session tokens.
 *
 * The browser holds the token; the database holds only its SHA-256
 * . A database dump must not hand over live sessions.
 *
 * SHA-256 and not Argon2: this is a 256-bit random value, not a
 * password. There is nothing to brute-force, and a session lookup
 * happens on every request — a 100 ms KDF per request would be a
 * self-inflicted denial of service.
 */
object SessionTokens {
    private val random = SecureRandom()
    private val encoder = Base64.getUrlEncoder().withoutPadding()

    fun generate(): String = encoder.encodeToString(ByteArray(SessionPolicy.TOKEN_BYTES).also(random::nextBytes))

    fun hash(token: String): String =
        MessageDigest
            .getInstance("SHA-256")
            .digest(token.toByteArray(Charsets.UTF_8))
            .joinToString("") { "%02x".format(it) }
}

/** [Sessions.revokeAllForUser] on the caller's transaction. */
internal fun revokeAllFor(
    connection: Connection,
    userId: UUID,
): Int =
    connection
        .prepareStatement(
            "UPDATE user_session SET revoked_at = now() " +
                "WHERE user_id = ? AND revoked_at IS NULL",
        ).use {
            it.setObject(1, userId)
            it.executeUpdate()
        }

/** Sessions that can never be used again: expired over 30 days ago (on `s`). */
private const val PURGEABLE = "s.expires_at + interval '30 days' < now()"

/**
 * Session lifecycle.
 *
 * Separated from [Accounts] because detekt was right that one class
 * was doing two jobs: who someone IS, and whether a particular
 * browser is still allowed to act as them. They change for
 * different reasons.
 */

class Sessions(
    private val dataSource: DataSource,
) {
    /**
     * Resolve a token to its principal, or null.
     *
     * Enforces revocation, absolute expiry and idle expiry, and
     * refreshes `last_active_at`. Every check is in SQL so
     * an expired session cannot be used by a caller that forgot to
     * look.
     */
    fun authenticate(token: String): Principal? {
        val tokenHash = SessionTokens.hash(token)
        dataSource.connection.use { connection ->
            val sql =
                """
                SELECT s.session_id, u.user_id, u.email, u.display_name, u.role, u.status
                FROM user_session s
                JOIN app_user u ON u.user_id = s.user_id
                WHERE s.token_sha256 = ?
                  AND s.revoked_at IS NULL
                  AND s.expires_at > now()
                  AND s.last_active_at > now() - ?::interval
                  AND u.status = 'ACTIVE'
                """.trimIndent()
            val principal =
                connection.prepareStatement(sql).use { statement ->
                    statement.setString(1, tokenHash)
                    statement.setString(2, "${SessionPolicy.IDLE.toDays()} days")
                    statement.executeQuery().use { rows ->
                        if (!rows.next()) return null
                        Principal(
                            user =
                                User(
                                    userId = rows.getObject(2, UUID::class.java),
                                    email = rows.getString(3),
                                    displayName = rows.getString(4),
                                    role = Role.valueOf(rows.getString(5)),
                                    status = AccountStatus.valueOf(rows.getString(6)),
                                ),
                            sessionId = rows.getObject(1, UUID::class.java),
                        )
                    }
                }

            connection
                .prepareStatement(
                    "UPDATE user_session SET last_active_at = now() WHERE session_id = ?",
                ).use {
                    it.setObject(1, principal.sessionId)
                    it.executeUpdate()
                }

            return principal
        }
    }

    /** A player's own sign-ins, for their Account page. */
    internal fun signedIn(): SignedInList = SignedInList(dataSource)

    /** This session only. */
    fun revokeSession(sessionId: UUID) {
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    "UPDATE user_session SET revoked_at = now() " +
                        "WHERE session_id = ? AND revoked_at IS NULL",
                ).use {
                    it.setObject(1, sessionId)
                    it.executeUpdate()
                }
        }
    }

    /**
     * Every session this user holds.
     *
     * Signing out everywhere, an administrator's sign-out, a disabled
     * account and a new password all come through here. Returns the
     * sessions ended.
     */
    fun revokeAllForUser(userId: UUID): Int = dataSource.inTransaction { revokeAllFor(it, userId) }

    /** Sessions that can never be used again. */
    fun purgeExpiredSessions(): Int =
        dataSource.inTransaction { connection ->
            // Keep when they were last here before the rows go.
            LastSeen.keepSessions(connection, PURGEABLE)
            connection
                .prepareStatement("DELETE FROM user_session s WHERE $PURGEABLE")
                .use { it.executeUpdate() }
        }

    /**
     * Open a session and return the token. Called only by [Accounts.login]
     * and [Invites.join]; a reset link opens one on its own transaction.
     */
    internal fun open(userId: UUID): Pair<UUID, String> =
        dataSource.connection.use { connection -> open(connection, userId) }

    /**
     * Past [SessionPolicy.MOST] devices the ones longest unused are signed
     * out: signing in over and over fills the table.
     */
    private fun endOldest(
        connection: Connection,
        userId: UUID,
    ) {
        connection
            .prepareStatement(
                """
                UPDATE user_session SET revoked_at = now() WHERE session_id IN (
                    SELECT session_id FROM user_session
                     WHERE user_id = ? AND revoked_at IS NULL AND expires_at > now()
                     ORDER BY last_active_at DESC, created_at DESC OFFSET ${SessionPolicy.MOST})
                """.trimIndent(),
            ).use { statement ->
                statement.setObject(1, userId)
                statement.executeUpdate()
            }
    }

    /** [open] on the caller's transaction. */
    internal fun open(
        connection: Connection,
        userId: UUID,
        from: Device? = null,
    ): Pair<UUID, String> {
        val token = SessionTokens.generate()
        val sessionId = UUID.randomUUID()
        connection
            .prepareStatement(
                "INSERT INTO user_session (session_id, user_id, token_sha256, expires_at, device, browser) " +
                    "VALUES (?, ?, ?, ?, ?, ?)",
            ).use { statement ->
                statement.setObject(1, sessionId)
                statement.setObject(2, userId)
                statement.setString(3, SessionTokens.hash(token))
                statement.setTimestamp(
                    4,
                    Timestamp.from(Instant.now().plus(SessionPolicy.ABSOLUTE)),
                )
                statement.setString(5, from?.kind)
                statement.setString(6, from?.browser)
                statement.executeUpdate()
            }
        endOldest(connection, userId)
        return sessionId to token
    }
}
