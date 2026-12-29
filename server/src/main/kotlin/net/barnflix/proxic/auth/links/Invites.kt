package net.barnflix.proxic.auth.links

import kotlinx.serialization.Serializable
import net.barnflix.proxic.auth.accounts.AccountRefused
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.DisplayNames
import net.barnflix.proxic.auth.accounts.EmailAddresses
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.accounts.User
import net.barnflix.proxic.auth.accounts.saveNewUser
import net.barnflix.proxic.auth.accounts.taken
import net.barnflix.proxic.auth.accounts.userCreated
import net.barnflix.proxic.auth.signin.Device
import net.barnflix.proxic.auth.signin.PasswordHasher
import net.barnflix.proxic.auth.signin.SessionTokens
import net.barnflix.proxic.auth.signin.Sessions
import net.barnflix.proxic.base.inTransaction
import java.sql.Connection
import java.sql.Timestamp
import java.time.Duration
import java.time.Instant
import java.util.Locale
import java.util.UUID
import javax.sql.DataSource

// Accounts by invitation (the owner's choice).
//
// There is no self-registration: an administrator invites an email address,
// and the person behind it chooses a display name and password; the invited
// address is what they sign in with. The link's code is 256 random bits;
// only its SHA-256 is kept (as with session tokens). A link works once, for
// 48 hours, and is dead the moment it is used, cancelled or replaced. Every
// way a link can fail answers the same "no longer valid", so a guesser
// learns nothing.

/** One invitation, as the Admin page lists it. */
@Serializable
data class InviteView(
    val inviteId: String,
    val email: String,
    val role: String,
    val invitedBy: String,
    val createdAt: String,
    val expiresAt: String,
    /** WAITING, JOINED, CANCELLED or EXPIRED. */
    val state: String,
    /** The account it made, when JOINED. */
    val joinedAs: String? = null,
)

/** What the sign-up page may show about a live link. */
data class InvitePeek(
    val email: String,
    val invitedBy: String,
)

/** A new invitation, and the one-time link code only its creator is ever shown. */
data class NewInvite(
    val inviteId: UUID,
    val email: String,
    val token: String,
    val expiresAt: Instant,
)

sealed interface JoinResult {
    data class Joined(
        val user: User,
        val sessionId: UUID,
        val token: String,
    ) : JoinResult

    /** Used, cancelled, replaced, expired or never real: all the same. */
    data object Invalid : JoinResult

    data class Refused(
        val code: String,
        val detail: String,
    ) : JoinResult
}

class Invites(
    internal val dataSource: DataSource,
    private val accounts: Accounts,
    private val sessions: Sessions,
    internal val clock: () -> Instant = Instant::now,
) {
    /** A new invitation for [email], or null when the address is not one (or [invitedBy] has just lost the right). */
    fun create(
        email: String,
        role: Role,
        invitedBy: UUID,
    ): NewInvite? {
        val address = Emails.normalize(email) ?: return null
        return dataSource.inTransaction { insert(it, address, role, invitedBy, clock()) }
    }

    /** Ends a waiting invitation. False when it had already ended. */
    fun cancel(inviteId: UUID): Boolean = dataSource.connection.use { cancel(it, inviteId, clock()) }

    /** A fresh link for the same address and role; the old one dies. Null when there is none to resend. */
    fun resend(
        inviteId: UUID,
        by: UUID,
    ): NewInvite? {
        val old = find(inviteId) ?: return null
        if (old.state == "JOINED") return null
        val address = Emails.normalize(old.email) ?: return null
        // The old link dies and the new one lives together, or neither.
        return dataSource.inTransaction { connection ->
            if (!mayInvite(connection, by)) return@inTransaction null
            cancel(connection, inviteId, clock())
            insert(connection, address, Role.valueOf(old.role), by, clock())
        }
    }

    /** Whether this invitation's address is an account's by now: sent again, it could never make one. */
    fun answered(inviteId: UUID): Boolean =
        find(inviteId)?.let { it.state != "JOINED" && hasAccount(it.email) } ?: false

    /** The latest invitations, newest first (the Admin page). */
    fun recent(): List<InviteView> = views("ORDER BY i.created_at DESC LIMIT $RECENT") {}

    private fun find(inviteId: UUID): InviteView? {
        val found = views("WHERE i.invite_id = ?") { it.setObject(1, inviteId) }
        return found.firstOrNull()
    }

    private fun views(
        tail: String,
        bind: (java.sql.PreparedStatement) -> Unit,
    ): List<InviteView> =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    SELECT i.invite_id, i.email, i.role, b.display_name, i.created_at, i.expires_at,
                           i.used_at, i.cancelled_at, u.display_name
                      FROM account_invite i
                      JOIN app_user b ON b.user_id = i.invited_by
                      LEFT JOIN app_user u ON u.user_id = i.used_by
                     $tail
                    """.trimIndent(),
                ).use { statement ->
                    bind(statement)
                    statement.executeQuery().use { rows ->
                        buildList {
                            while (rows.next()) {
                                val expires = rows.getTimestamp(6).toInstant()
                                val state =
                                    when {
                                        rows.getTimestamp(7) != null -> "JOINED"
                                        rows.getTimestamp(8) != null -> "CANCELLED"
                                        !expires.isAfter(clock()) -> "EXPIRED"
                                        else -> "WAITING"
                                    }
                                add(
                                    InviteView(
                                        inviteId = rows.getString(1),
                                        email = rows.getString(2),
                                        role = rows.getString(3),
                                        invitedBy = rows.getString(4),
                                        createdAt = rows.getTimestamp(5).toInstant().toString(),
                                        expiresAt = expires.toString(),
                                        state = state,
                                        joinedAs = rows.getString(9),
                                    ),
                                )
                            }
                        }
                    }
                }
        }

    /** What the sign-up page shows for a live link; null for every other link. */
    fun peek(token: String): InvitePeek? =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    SELECT i.email, b.display_name
                      FROM account_invite i
                      JOIN app_user b ON b.user_id = i.invited_by
                     WHERE i.token_hash = ? AND i.used_at IS NULL AND i.cancelled_at IS NULL AND i.expires_at > ?
                    """.trimIndent(),
                ).use {
                    it.setString(1, SessionTokens.hash(token))
                    it.setTimestamp(2, Timestamp.from(clock()))
                    it.executeQuery().use { rows ->
                        if (!rows.next()) return null
                        val email = rows.getString(1)
                        InvitePeek(email, rows.getString(2))
                    }
                }
        }

    /**
     * Makes the account and spends the link, or refuses with the reason
     * the person can fix (a taken display name, a short password).
     * The account signs in with the invited address; there is no
     * username. The link is claimed in one statement, so two tabs racing
     * for it cannot both win. The claim, the account and its first session
     * are one job: a refusal or a failure after the claim gives the link back.
     */
    fun join(
        token: String,
        displayName: String,
        password: String,
        from: Device? = null,
    ): JoinResult {
        DisplayNames.rejectionReason(displayName)?.let { return JoinResult.Refused("INVALID_DISPLAY_NAME", it) }
        // A dead link is turned away before the slow part: the password is worked out with no connection held.
        val invited = peek(token) ?: return JoinResult.Invalid
        PasswordHasher.rejectionReason(password, displayName, invited.email)?.let {
            return JoinResult.Refused("WEAK_PASSWORD", it)
        }
        // So is a name somebody has; it is asked again as the account is made.
        dataSource.connection.use { taken(it, invited.email, displayName) }?.let {
            return JoinResult.Refused(it.code, it.message.orEmpty())
        }
        val hash = PasswordHasher.hash(password)
        val joined =
            try {
                dataSource.inTransaction { connection ->
                    val claimed = claim(connection, token) ?: return@inTransaction null
                    val user = saveNewUser(connection, claimed.email, displayName, claimed.role, hash)
                    spent(connection, claimed, user.userId)
                    val (sessionId, sessionToken) = sessions.open(connection, user.userId, from)
                    JoinResult.Joined(user, sessionId, sessionToken)
                }
            } catch (e: AccountRefused) {
                // An address that became an account after the invitation was
                // sent: this link can never make one, so it says so plainly.
                return JoinResult.Refused(e.code, e.message ?: "That account can't be created.")
            } ?: return JoinResult.Invalid
        accounts.userCreated(joined.user)
        return joined
    }

    private fun claim(
        connection: Connection,
        token: String,
    ): Claimed? =
        connection
            .prepareStatement(
                "UPDATE account_invite SET used_at = ? " +
                    "WHERE token_hash = ? AND used_at IS NULL AND cancelled_at IS NULL AND expires_at > ? " +
                    "RETURNING invite_id, role, email",
            ).use {
                it.setTimestamp(1, Timestamp.from(clock()))
                it.setString(2, SessionTokens.hash(token))
                it.setTimestamp(3, Timestamp.from(clock()))
                it.executeQuery().use { rows ->
                    if (rows.next()) {
                        Claimed(
                            rows.getObject(1, UUID::class.java),
                            Role.valueOf(rows.getString(2)),
                            rows.getString(3),
                        )
                    } else {
                        null
                    }
                }
            }

    companion object {
        /** How long a link works. */
        val LIFETIME: Duration = Duration.ofHours(48)
        private const val RECENT = 50
    }
}

/**
 * Whether [email] (normalised) is already an account's: an
 * invitation to it is refused, as the account could never be made.
 * Outside [Invites] because detekt counts its functions.
 */
fun Invites.hasAccount(email: String): Boolean = EmailAddresses(dataSource).usedByAnother(email)

/** Email addresses: checked for shape, compared in lower case. */
object Emails {
    // None of the marks that give an address a name or a second address beside it.
    private const val MARKS = "@\\s<>(),:;\"\\[\\]\\\\"
    private val SHAPE = Regex("^[^$MARKS]{1,64}@[^$MARKS.]+(\\.[^$MARKS.]+)+$")
    const val MAX = 254

    fun normalize(email: String): String? {
        val trimmed = email.trim().lowercase(Locale.ROOT)
        return trimmed.takeIf { it.length <= MAX && SHAPE.matches(it) }
    }
}

/** An invitation somebody is joining by. */
private data class Claimed(
    val inviteId: UUID,
    val role: Role,
    val email: String,
)

// Outside [Invites] because detekt counts its functions; each runs on a connection the caller holds.

/** [claimed] made [userId]'s account. */
private fun spent(
    connection: Connection,
    claimed: Claimed,
    userId: UUID,
) {
    connection.prepareStatement("UPDATE account_invite SET used_by = ? WHERE invite_id = ?").use {
        it.setObject(1, userId)
        it.setObject(2, claimed.inviteId)
        it.executeUpdate()
    }
}

/**
 * Whether [userId] is an administrator now. Their row stays held: losing the
 * right ends every invitation they made, so none may be made behind it.
 */
private fun mayInvite(
    connection: Connection,
    userId: UUID,
): Boolean =
    connection
        .prepareStatement(
            "SELECT 1 FROM app_user WHERE user_id = ? AND role = 'ADMIN' AND status = 'ACTIVE' FOR SHARE",
        ).use {
            it.setObject(1, userId)
            it.executeQuery().use { rows -> rows.next() }
        }

private fun insert(
    connection: Connection,
    address: String,
    role: Role,
    invitedBy: UUID,
    now: Instant,
): NewInvite? {
    if (!mayInvite(connection, invitedBy)) return null
    // One link an address: an earlier one may have been for another role.
    endInvitesTo(connection, address)
    val token = SessionTokens.generate()
    val inviteId = UUID.randomUUID()
    val expiresAt = now.plus(Invites.LIFETIME)
    connection
        .prepareStatement(
            "INSERT INTO account_invite " +
                "(invite_id, token_hash, email, role, invited_by, created_at, expires_at) " +
                "VALUES (?, ?, ?, ?, ?, ?, ?)",
        ).use {
            it.setObject(1, inviteId)
            it.setString(2, SessionTokens.hash(token))
            it.setString(3, address)
            it.setString(4, role.name)
            it.setObject(5, invitedBy)
            it.setTimestamp(6, Timestamp.from(now))
            it.setTimestamp(7, Timestamp.from(expiresAt))
            it.executeUpdate()
        }
    return NewInvite(inviteId, address, token, expiresAt)
}

private fun cancel(
    connection: Connection,
    inviteId: UUID,
    now: Instant,
): Boolean =
    connection
        .prepareStatement(
            "UPDATE account_invite SET cancelled_at = ? " +
                "WHERE invite_id = ? AND used_at IS NULL AND cancelled_at IS NULL",
        ).use {
            it.setTimestamp(1, Timestamp.from(now))
            it.setObject(2, inviteId)
            it.executeUpdate() == 1
        }

/** Ends every invitation to [email] (normalised) that nobody has used yet. */
internal fun endInvitesTo(
    connection: Connection,
    email: String,
) {
    connection
        .prepareStatement(
            "UPDATE account_invite SET cancelled_at = now() " +
                "WHERE email = ? AND used_at IS NULL AND cancelled_at IS NULL",
        ).use {
            it.setString(1, email)
            it.executeUpdate()
        }
}

/** [userId] is an administrator no more: the invitations they sent and nobody has used yet end with it. */
internal fun endInvitesFrom(
    connection: Connection,
    userId: UUID,
) {
    connection
        .prepareStatement(
            "UPDATE account_invite SET cancelled_at = now() " +
                "WHERE invited_by = ? AND used_at IS NULL AND cancelled_at IS NULL",
        ).use {
            it.setObject(1, userId)
            it.executeUpdate()
        }
}

/** Every invitation still waiting, as [InviteView.state] has it; [Invites.recent] stops at 50. */
fun Invites.waiting(): Int =
    dataSource.connection.use { connection ->
        connection
            .prepareStatement(
                "SELECT count(*) FROM account_invite " +
                    "WHERE used_at IS NULL AND cancelled_at IS NULL AND expires_at > ?",
            ).use {
                it.setTimestamp(1, Timestamp.from(clock()))
                it.executeQuery().use { rows ->
                    rows.next()
                    rows.getInt(1)
                }
            }
    }
