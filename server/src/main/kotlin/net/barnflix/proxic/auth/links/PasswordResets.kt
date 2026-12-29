package net.barnflix.proxic.auth.links

import net.barnflix.proxic.auth.accounts.AccountStatus
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.EmailAddresses
import net.barnflix.proxic.auth.accounts.User
import net.barnflix.proxic.auth.accounts.passwordChanged
import net.barnflix.proxic.auth.accounts.savePassword
import net.barnflix.proxic.auth.signin.Device
import net.barnflix.proxic.auth.signin.PasswordHasher
import net.barnflix.proxic.auth.signin.SessionTokens
import net.barnflix.proxic.auth.signin.Sessions
import net.barnflix.proxic.base.inTransaction
import java.sql.Connection
import java.sql.Timestamp
import java.time.Duration
import java.time.Instant
import java.util.UUID
import javax.sql.DataSource

// Password reset by email.
//
// An administrator sends a reset; the player gets a link that works once,
// for an hour, and chooses their own password. The administrator never
// sees the link or a password. Only the SHA-256 of the link's code is
// stored, as for sessions and invitations, and it rides after "#", so no
// server or proxy log sees it.
//
// A link ends once, by whichever comes first: using it, a newer reset for
// the same account, or the password changing some other way
// ([Accounts.changePassword] cancels it).

/** What became of the link. */
sealed interface ResetResult {
    data class Done(
        val user: User,
        val sessionId: UUID,
        val token: String,
    ) : ResetResult

    /** Used, cancelled, expired, disabled or never real: all the same. */
    data object Invalid : ResetResult

    data class Refused(
        val code: String,
        val detail: String,
    ) : ResetResult
}

class PasswordResets(
    internal val dataSource: DataSource,
    private val accounts: Accounts,
    private val sessions: Sessions,
    internal val clock: () -> Instant = Instant::now,
) {
    private val addresses = EmailAddresses(dataSource)

    /** How many resets this account was sent since [since]. */
    fun sentSince(
        userId: UUID,
        since: Instant,
    ): Int =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    "SELECT count(*) FROM password_reset WHERE user_id = ? AND created_at > ?",
                ).use {
                    it.setObject(1, userId)
                    it.setTimestamp(2, Timestamp.from(since))
                    it.executeQuery().use { rows -> if (rows.next()) rows.getInt(1) else 0 }
                }
        }

    /**
     * A new link for [userId], to be sent to [email]; any earlier one dies.
     * Returns the code and when it expires, or null when [email] is no longer
     * the account's address.
     */
    fun create(
        userId: UUID,
        requestedBy: UUID?,
        email: String,
    ): Pair<String, Instant>? {
        val token = SessionTokens.generate()
        val now = clock()
        val expiresAt = now.plus(LIFETIME)
        // The old link dies and the new one lives together, or neither.
        return dataSource.inTransaction { connection ->
            if (!stillAt(connection, userId, email)) return@inTransaction null
            cancelWaiting(connection, userId, now)
            connection
                .prepareStatement(
                    "INSERT INTO password_reset " +
                        "(reset_id, user_id, token_hash, requested_by, created_at, expires_at) " +
                        "VALUES (?, ?, ?, ?, ?, ?)",
                ).use {
                    it.setObject(1, UUID.randomUUID())
                    it.setObject(2, userId)
                    it.setString(3, SessionTokens.hash(token))
                    it.setObject(4, requestedBy)
                    it.setTimestamp(5, Timestamp.from(now))
                    it.setTimestamp(6, Timestamp.from(expiresAt))
                    it.executeUpdate()
                }
            token to expiresAt
        }
    }

    /** Whether the account still has [email]; its row stays locked, so the address can't change meanwhile. */
    private fun stillAt(
        connection: Connection,
        userId: UUID,
        email: String,
    ): Boolean =
        connection.prepareStatement("SELECT email FROM app_user WHERE user_id = ? FOR UPDATE").use {
            it.setObject(1, userId)
            it.executeQuery().use { rows -> rows.next() && rows.getString(1) == email }
        }

    /** Forgets a link that was never delivered; the one before it works on. */
    fun discard(token: String) = dataSource.inTransaction { forgetUndelivered(it, "password_reset", token) }

    /**
     * Whether a link works: the account's email, which the page shows above
     * the boxes so they know whose password it is; null
     * for any link that won't work.
     */
    fun peek(token: String): String? {
        if (token.isBlank()) return null
        val userId = live(token) ?: return null
        return addresses.user(userId)?.takeIf { it.status == AccountStatus.ACTIVE }?.email
    }

    /**
     * Sets the password and spends the link. The link is claimed in one
     * statement, so two tabs racing for it cannot both win. A weak password
     * is refused before the claim, so the player can try again.
     *
     * The claim, the password and the new session are one job, so
     * a failure part way leaves the link good and the old password working.
     */
    fun redeem(
        token: String,
        password: String,
        from: Device? = null,
    ): ResetResult {
        if (token.isBlank()) return ResetResult.Invalid
        // A dead link is turned away before the slow part: the password is
        // worked out with no connection held, so ahead of the claim.
        val user =
            live(token)?.let { addresses.user(it) }
                ?: return ResetResult.Invalid
        PasswordHasher.rejectionReason(password, user.displayName, user.email)?.let {
            return ResetResult.Refused("WEAK_PASSWORD", it)
        }
        val hash = PasswordHasher.hash(password)
        var revoked = 0
        val done =
            dataSource.inTransaction { connection ->
                // Read here and held, account first as a password change takes
                // them: it may have been disabled since the look above.
                val active = lockedStatus(connection, user.userId) == AccountStatus.ACTIVE.name
                val userId = claim(connection, token) ?: return@inTransaction ResetResult.Invalid
                // Spent either way; a disabled account gets nothing for it.
                if (!active) return@inTransaction ResetResult.Invalid
                // Ends every session and any other reset link.
                revoked = savePassword(connection, userId, hash)
                val (sessionId, sessionToken) = sessions.open(connection, userId, from)
                ResetResult.Done(user, sessionId, sessionToken)
            }
        if (done is ResetResult.Done) accounts.passwordChanged(user.userId, user.email, revoked)
        return done
    }

    private fun live(token: String): UUID? =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    "SELECT user_id FROM password_reset " +
                        "WHERE token_hash = ? AND used_at IS NULL AND cancelled_at IS NULL AND expires_at > ?",
                ).use {
                    it.setString(1, SessionTokens.hash(token))
                    it.setTimestamp(2, Timestamp.from(clock()))
                    it.executeQuery().use { rows -> if (rows.next()) rows.getObject(1, UUID::class.java) else null }
                }
        }

    private fun lockedStatus(
        connection: Connection,
        userId: UUID,
    ): String? =
        connection.prepareStatement("SELECT status FROM app_user WHERE user_id = ? FOR UPDATE").use {
            it.setObject(1, userId)
            it.executeQuery().use { rows -> if (rows.next()) rows.getString(1) else null }
        }

    private fun claim(
        connection: Connection,
        token: String,
    ): UUID? =
        connection
            .prepareStatement(
                "UPDATE password_reset SET used_at = ? " +
                    "WHERE token_hash = ? AND used_at IS NULL AND cancelled_at IS NULL AND expires_at > ? " +
                    "RETURNING user_id",
            ).use {
                it.setTimestamp(1, Timestamp.from(clock()))
                it.setString(2, SessionTokens.hash(token))
                it.setTimestamp(3, Timestamp.from(clock()))
                it.executeQuery().use { rows -> if (rows.next()) rows.getObject(1, UUID::class.java) else null }
            }

    companion object {
        /** Ends every link of [userId] nobody has used yet. */
        fun cancelWaiting(
            connection: Connection,
            userId: UUID,
            now: Instant = Instant.now(),
        ) {
            connection
                .prepareStatement(
                    "UPDATE password_reset SET cancelled_at = ? " +
                        "WHERE user_id = ? AND used_at IS NULL AND cancelled_at IS NULL",
                ).use {
                    it.setTimestamp(1, Timestamp.from(now))
                    it.setObject(2, userId)
                    it.executeUpdate()
                }
        }

        /** How long a link works. */
        val LIFETIME: Duration = Duration.ofHours(1)

        /** At most one reset per account in this long… */
        val SPACING: Duration = Duration.ofMinutes(5)

        /** …and this many a day. */
        const val PER_DAY = 5

        /** "pat@gmail.com" -> "p•••@gmail.com": enough to recognise, not enough to collect. */
        fun mask(email: String): String {
            val local = email.substringBefore('@')
            return "${local.take(1)}•••@${email.substringAfter('@')}"
        }
    }
}

/**
 * [table]'s link [token], which was never delivered, is deleted, and the link
 * it replaced is waiting again: that one ended at the moment this one was
 * made. Not when this one was used (the email had arrived after all) or
 * has ended too, by a change made meanwhile: the account is held first, so
 * such a change is either seen here or sees what this left.
 */
internal fun forgetUndelivered(
    connection: Connection,
    table: String,
    token: String,
) {
    val hash = SessionTokens.hash(token)
    connection
        .prepareStatement(
            "SELECT 1 FROM app_user WHERE user_id = (SELECT user_id FROM $table WHERE token_hash = ?) FOR UPDATE",
        ).use {
            it.setString(1, hash)
            it.execute()
        }
    connection
        .prepareStatement(
            """
            WITH gone AS (DELETE FROM $table WHERE token_hash = ? AND used_at IS NULL
                          RETURNING user_id, created_at, cancelled_at)
            UPDATE $table earlier SET cancelled_at = NULL FROM gone
             WHERE earlier.user_id = gone.user_id AND earlier.cancelled_at = gone.created_at
               AND earlier.used_at IS NULL AND gone.cancelled_at IS NULL
            """.trimIndent(),
        ).use {
            it.setString(1, hash)
            it.executeUpdate()
        }
}
