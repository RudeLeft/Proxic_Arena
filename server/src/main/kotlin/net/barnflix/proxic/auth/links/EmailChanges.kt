package net.barnflix.proxic.auth.links

import kotlinx.serialization.Serializable
import net.barnflix.proxic.auth.accounts.AccountStatus
import net.barnflix.proxic.auth.accounts.EmailAddresses
import net.barnflix.proxic.auth.accounts.User
import net.barnflix.proxic.auth.accounts.stillSignedIn
import net.barnflix.proxic.auth.signin.SessionTokens
import net.barnflix.proxic.base.inTransaction
import java.sql.Connection
import java.sql.Timestamp
import java.time.Duration
import java.time.Instant
import java.util.UUID
import javax.sql.DataSource

// A player changes their own email (the owner's choice) ("A: As today +
// confirm"). The email is what an account signs in with, so a typo must
// not lock anybody out: the new address gets a link (one use, one hour),
// and nothing changes until it is clicked. Only the SHA-256 of the link's
// code is kept (V044's email_change), and it rides after "#", as reset and
// invitation links do, so no server or proxy log sees it. A link ends once:
// used, replaced by a newer one, or ended by any other change of the
// address (an administrator's: EmailAddresses.set).

/** What became of a request to change your email. */
sealed interface EmailChangeSend {
    /** The confirmation went to [to]. */
    data class Sent(
        val to: String,
    ) : EmailChangeSend

    data class Refused(
        val code: String,
        val detail: String,
    ) : EmailChangeSend
}

/** What became of the link. */
sealed interface EmailConfirm {
    /** The address changed from [old] (null when there was none) to [now]. */
    data class Done(
        val user: User,
        val old: String?,
        val now: String,
    ) : EmailConfirm

    /** Used, replaced, expired or never real: all the same. */
    data object Invalid : EmailConfirm

    data class Refused(
        val code: String,
        val detail: String,
    ) : EmailConfirm
}

/** A change that waits: the new address, and when its link runs out. */
@Serializable
data class EmailWaiting(
    val email: String,
    val expiresAt: String,
)

class EmailChanges(
    private val dataSource: DataSource,
    private val clock: () -> Instant = Instant::now,
) {
    /** How many links this account was sent since [since]. */
    fun sentSince(
        userId: UUID,
        since: Instant,
    ): Int = dataSource.connection.use { sentSince(it, userId, since) }

    private fun sentSince(
        connection: Connection,
        userId: UUID,
        since: Instant,
    ): Int =
        connection.prepareStatement("SELECT count(*) FROM email_change WHERE user_id = ? AND created_at > ?").use {
            it.setObject(1, userId)
            it.setTimestamp(2, Timestamp.from(since))
            it.executeQuery().use { rows -> if (rows.next()) rows.getInt(1) else 0 }
        }

    /** The account's row held, so two requests are answered one after the other. */
    private fun held(
        connection: Connection,
        userId: UUID,
    ): Boolean =
        connection.prepareStatement("SELECT 1 FROM app_user WHERE user_id = ? FOR UPDATE").use {
            it.setObject(1, userId)
            it.executeQuery().use { rows -> rows.next() }
        }

    /**
     * The owner's choice: the change still waiting for its link to be opened, for the
     * account's own page; null when there is none. Never logged.
     */
    fun waiting(userId: UUID): EmailWaiting? =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    "SELECT new_email, expires_at FROM email_change " +
                        "WHERE user_id = ? AND used_at IS NULL AND cancelled_at IS NULL AND expires_at > ? " +
                        "ORDER BY created_at DESC LIMIT 1",
                ).use {
                    it.setObject(1, userId)
                    it.setTimestamp(2, Timestamp.from(clock()))
                    it.executeQuery().use { rows ->
                        if (rows.next()) {
                            EmailWaiting(rows.getString(1), rows.getTimestamp(2).toInstant().toString())
                        } else {
                            null
                        }
                    }
                }
        }

    /**
     * A new link for [userId] to start using [newEmail]; any earlier one dies.
     * Null when another was made in the last [SPACING] (asked for twice at once),
     * or [session], which it was asked on, has ended meanwhile.
     */
    fun create(
        userId: UUID,
        newEmail: String,
        session: UUID? = null,
    ): String? {
        val token = SessionTokens.generate()
        val now = clock()
        // The old link dies and the new one lives together, or neither.
        return dataSource.inTransaction { connection ->
            val standing = held(connection, userId) && (session == null || stillSignedIn(connection, userId, session))
            if (!standing || sentSince(connection, userId, now.minus(SPACING)) > 0) return@inTransaction null
            cancelWaiting(connection, userId, now)
            connection
                .prepareStatement(
                    "INSERT INTO email_change (change_id, user_id, new_email, token_hash, created_at, expires_at) " +
                        "VALUES (?, ?, ?, ?, ?, ?)",
                ).use {
                    it.setObject(1, UUID.randomUUID())
                    it.setObject(2, userId)
                    it.setString(3, newEmail)
                    it.setString(4, SessionTokens.hash(token))
                    it.setTimestamp(5, Timestamp.from(now))
                    it.setTimestamp(6, Timestamp.from(now.plus(LIFETIME)))
                    it.executeUpdate()
                }
            token
        }
    }

    /** Forgets a link that was never delivered, so it does not count against the limit; the one before it works on. */
    fun discard(token: String) = dataSource.inTransaction { forgetUndelivered(it, "email_change", token) }

    /**
     * Spends the link and changes the address. Claimed in one statement, so
     * two tabs cannot both win. Refused, with the link spent, when another
     * account took the address meanwhile. The claim and the address are one
     * job, so a failure part way leaves the link good.
     */
    fun confirm(token: String): EmailConfirm {
        if (token.isBlank()) return EmailConfirm.Invalid
        return dataSource.inTransaction { connection ->
            lockAccount(connection, token)
            val (userId, newEmail) = claim(connection, token) ?: return@inTransaction EmailConfirm.Invalid
            val user =
                EmailAddresses.user(connection, userId)?.takeIf { it.status == AccountStatus.ACTIVE }
                    ?: return@inTransaction EmailConfirm.Invalid
            if (EmailAddresses.set(connection, userId, newEmail)) {
                EmailConfirm.Done(user.copy(email = newEmail), user.email, newEmail)
            } else {
                EmailConfirm.Refused("EMAIL_TAKEN", EmailAddresses.TAKEN)
            }
        }
    }

    /** The link's account held first, as every other change of an address takes them: two never wait on each other. */
    private fun lockAccount(
        connection: Connection,
        token: String,
    ) = connection
        .prepareStatement(
            "SELECT 1 FROM app_user WHERE user_id = (SELECT user_id FROM email_change WHERE token_hash = ?) FOR UPDATE",
        ).use {
            it.setString(1, SessionTokens.hash(token))
            it.execute()
        }

    private fun claim(
        connection: Connection,
        token: String,
    ): Pair<UUID, String>? =
        connection
            .prepareStatement(
                "UPDATE email_change SET used_at = ? " +
                    "WHERE token_hash = ? AND used_at IS NULL AND cancelled_at IS NULL AND expires_at > ? " +
                    "RETURNING user_id, new_email",
            ).use {
                it.setTimestamp(1, Timestamp.from(clock()))
                it.setString(2, SessionTokens.hash(token))
                it.setTimestamp(3, Timestamp.from(clock()))
                it.executeQuery().use { rows ->
                    if (rows.next()) rows.getObject(1, UUID::class.java) to rows.getString(2) else null
                }
            }

    companion object {
        /** How long a link works (the owner's choice: one hour). */
        val LIFETIME: Duration = Duration.ofHours(1)

        /** At most one link a minute… */
        val SPACING: Duration = Duration.ofMinutes(1)

        /** …and this many a day, so the page cannot be used to send mail to strangers. */
        const val PER_DAY = 5

        /** Ends every link still waiting for [userId]: its address just changed some other way. */
        fun cancelWaiting(
            connection: Connection,
            userId: UUID,
            at: Instant = Instant.now(),
        ) {
            connection
                .prepareStatement(
                    "UPDATE email_change SET cancelled_at = ? " +
                        "WHERE user_id = ? AND used_at IS NULL AND cancelled_at IS NULL",
                ).use {
                    it.setTimestamp(1, Timestamp.from(at))
                    it.setObject(2, userId)
                    it.executeUpdate()
                }
        }
    }
}
