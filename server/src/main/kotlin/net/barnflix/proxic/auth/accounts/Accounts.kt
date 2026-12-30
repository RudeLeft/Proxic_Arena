package net.barnflix.proxic.auth.accounts

import net.barnflix.proxic.auth.links.Emails
import net.barnflix.proxic.auth.links.Invites
import net.barnflix.proxic.auth.links.endInvitesTo
import net.barnflix.proxic.auth.signin.AuthEvent
import net.barnflix.proxic.auth.signin.AuthResult
import net.barnflix.proxic.auth.signin.Device
import net.barnflix.proxic.auth.signin.PasswordHasher
import net.barnflix.proxic.auth.signin.Sessions
import net.barnflix.proxic.auth.signin.authEvent
import net.barnflix.proxic.auth.signin.revokeAllFor
import net.barnflix.proxic.base.inTransaction
import net.barnflix.proxic.web.ErrorWords
import java.sql.Connection
import java.sql.Timestamp
import java.util.UUID
import javax.sql.DataSource

// Accounts. Passwords are in Passwords.kt, sessions in Sessions.kt.

enum class Role { PLAYER, ADMIN }

enum class AccountStatus {
    ACTIVE,
    DISABLED,

    /** The computer opponent's own account: nobody's, never signed in to (room/ComputerSeat.kt). */
    COMPUTER,
}

data class User(
    val userId: UUID,
    /** What the account signs in with; also its name in Admin's records and the log. */
    val email: String,
    val displayName: String,
    val role: Role,
    val status: AccountStatus,
)

/** The authenticated caller. */
data class Principal(
    val user: User,
    val sessionId: UUID,
)

sealed interface LoginResult {
    data class Success(
        val principal: Principal,
        val token: String,
    ) : LoginResult

    /**
     * ONE failure for every reason.
     *
     * Unknown email, wrong password and disabled account are
     * indistinguishable to the caller. Distinguishing them is a
     * username-enumeration oracle, and "that account is disabled"
     * tells an attacker the name is real.
     */
    data object Failed : LoginResult
}

class Accounts(
    internal val dataSource: DataSource,
    private val sessions: Sessions = Sessions(dataSource),
) {
    // The account-changing events live HERE rather than at each caller.
    // These operations have one implementation and several callers (the
    // admin CLI, the account page, the Admin page), and an event attached
    // to callers is an event some caller forgets.
    internal val log: org.slf4j.Logger = org.slf4j.LoggerFactory.getLogger(Accounts::class.java)

    /**
     * A hash to verify against when no account has the email.
     *
     * A login for an unknown user must take comparable time
     * to one for a known user. Without this, "wrong password" takes
     * ~100 ms and "no such user" returns instantly, and the
     * difference is measurable over a few hundred attempts — which
     * turns a generic error message into a username oracle anyway.
     */
    internal val dummyHash: String by lazy {
        PasswordHasher.hash("a password nobody has, for timing only")
    }

    /**
     * An account is its email address (what it signs in with)
     * and a display name nobody else has. Refused with [AccountRefused]
     * when the email is not one or is already an account's, the display
     * name is empty, too long or taken, or the password too weak.
     */
    fun createUser(
        email: String,
        password: String,
        role: Role,
        displayName: String,
    ): User {
        val address = Emails.normalize(email) ?: throw AccountRefused("INVALID_EMAIL", ErrorWords.NOT_AN_EMAIL)
        newAccountRefusal(displayName.trim(), address, password)?.let { throw it }
        val hash = PasswordHasher.hash(password)
        val user = dataSource.connection.use { saveNewUser(it, address, displayName, role, hash) }
        userCreated(user)
        return user
    }

    /**
     * Verify a password and open a session.
     *
     * The returned token is the ONLY time it exists outside the
     * browser; the database stores its hash.
     */
    fun login(
        email: String,
        password: String,
        from: Device? = null,
    ): LoginResult {
        val row = verified(email, password) ?: return LoginResult.Failed
        // The check is slow: a password changed or an account disabled meanwhile
        // ended every session, and this one must not open after it.
        return dataSource.inTransaction { connection ->
            if (!stillStands(connection, row)) return@inTransaction LoginResult.Failed
            val (sessionId, token) = sessions.open(connection, row.user.userId, from)
            LoginResult.Success(Principal(row.user, sessionId), token)
        }
    }

    /**
     * Change a password and revoke every session.
     *
     * Revoking is the point: a password change is what someone does
     * when they think a session is compromised, and leaving the old
     * sessions alive would make the change cosmetic.
     *
     * One job. The password, the reset links and
     * the sessions were separate saves, so a failure between them could set the
     * new password and leave the old sessions signed in.
     */
    fun changePassword(
        userId: UUID,
        newPassword: String,
        email: String? = null,
        /** The session it was asked on: false, and nothing is changed, when that has ended meanwhile. */
        session: UUID? = null,
    ): Boolean {
        PasswordHasher.rejectionReason(newPassword, email)?.let { throw IllegalArgumentException(it) }
        val hash = PasswordHasher.hash(newPassword)
        val revoked =
            dataSource.inTransaction { connection ->
                if (session != null && !stillSignedIn(connection, userId, session)) return@inTransaction null
                savePassword(connection, userId, hash)
            } ?: return false
        passwordChanged(userId, email, revoked)
        return true
    }

    fun setStatus(
        userId: UUID,
        status: AccountStatus,
    ) {
        val revoked =
            dataSource.inTransaction { connection ->
                connection
                    .prepareStatement("UPDATE app_user SET status = ? WHERE user_id = ?")
                    .use {
                        it.setString(1, status.name)
                        it.setObject(2, userId)
                        it.executeUpdate()
                    }
                // A disabled account's sessions end immediately,
                // not whenever they happen to expire.
                if (status == AccountStatus.DISABLED) endedWith(connection, userId) else 0
            }
        log.authEvent(
            if (status == AccountStatus.DISABLED) AuthEvent.USER_DISABLED else AuthEvent.USER_ENABLED,
            AuthResult.SUCCESS,
            userId = userId,
            detail = "sessionsRevoked=$revoked",
        )
    }

    /** Invitations make accounts here, and open their first session. */
    fun invites(): Invites = Invites(dataSource, this, sessions)

    /**
     * The account that signs in with [email] (any capitals, spaces round it
     * ignored).
     */
    fun findByEmail(email: String): User? =
        dataSource.connection.use { connection ->
            findForLogin(connection, SignInNames.normalize(email))?.user
        }

    /**
     * Your own display name (the Account page). False, and nothing changed,
     * when another account has it (the owner's choice).
     */
    fun updateDisplayName(
        userId: UUID,
        displayName: String,
    ): Boolean =
        dataSource.connection.use { connection ->
            if (DisplayNames.taken(connection, displayName, except = userId)) return false
            try {
                connection
                    .prepareStatement("UPDATE app_user SET display_name = ? WHERE user_id = ?")
                    .use {
                        it.setString(1, displayName.trim())
                        it.setObject(2, userId)
                        it.executeUpdate()
                    }
                true
            } catch (e: java.sql.SQLException) {
                // Taken between the check and the update (V045's unique index).
                if (e.sqlState == UNIQUE_VIOLATION) false else throw e
            }
        }

    /** The avatar [userId] wears ("avatar-07"), or null for the default. */
    fun avatarOf(userId: UUID): String? =
        dataSource.connection.use { connection ->
            connection.prepareStatement("SELECT avatar FROM app_user WHERE user_id = ?").use {
                it.setObject(1, userId)
                it.executeQuery().use { rows -> if (rows.next()) rows.getString(1) else null }
            }
        }

    /** One of the owner's 132 avatars ("avatar-07"), or null for the default. */
    fun updateAvatar(
        userId: UUID,
        avatar: String?,
    ) {
        dataSource.connection.use { connection ->
            connection.prepareStatement("UPDATE app_user SET avatar = ? WHERE user_id = ?").use {
                it.setString(1, avatar)
                it.setObject(2, userId)
                it.executeUpdate()
            }
        }
    }
}

/** The one USER_CREATED for every way an account is made, once it is saved. */
internal fun Accounts.userCreated(user: User) =
    log.authEvent(
        AuthEvent.USER_CREATED,
        AuthResult.SUCCESS,
        account = user.email,
        userId = user.userId,
        detail = "role=${user.role}",
    )

private data class LoginRow(
    val user: User,
    val passwordHash: String,
    val passwordChangedAt: Timestamp,
)

/** PostgreSQL's "unique_violation". */
internal const val UNIQUE_VIOLATION = "23505"

/** A new account's display name or password, refused in words; null when both are fine. */
internal fun newAccountRefusal(
    name: String,
    address: String,
    password: String,
): AccountRefused? =
    DisplayNames.rejectionReason(name)?.let { AccountRefused("INVALID_DISPLAY_NAME", it) }
        ?: PasswordHasher.rejectionReason(password, name, address)?.let { AccountRefused("WEAK_PASSWORD", it) }

/** A new account, on the caller's connection: [address] normalised, [hash] worked out before. Refused when taken. */
internal fun saveNewUser(
    connection: Connection,
    address: String,
    displayName: String,
    role: Role,
    hash: String,
): User {
    val user = User(UUID.randomUUID(), address, displayName.trim(), role, AccountStatus.ACTIVE)
    val refused = taken(connection, address, user.displayName)
    if (refused != null) throw refused
    // An invitation still waiting for this address can make no account, now or once the address is free again.
    endInvitesTo(connection, address)
    try {
        connection
            .prepareStatement(
                "INSERT INTO app_user (user_id, email, display_name, password_hash, role, status) " +
                    "VALUES (?, ?, ?, ?, ?, ?)",
            ).use { statement ->
                statement.setObject(1, user.userId)
                statement.setString(2, user.email)
                statement.setString(3, user.displayName)
                statement.setString(4, hash)
                statement.setString(5, user.role.name)
                statement.setString(6, user.status.name)
                statement.executeUpdate()
            }
    } catch (e: java.sql.SQLException) {
        // The unique email or name (V045), taken between the check and the insert.
        throw when {
            e.sqlState != UNIQUE_VIOLATION -> e
            e.message.orEmpty().contains("app_user_email_key") -> AccountRefused("EMAIL_TAKEN", EmailAddresses.TAKEN)
            else -> AccountRefused("DISPLAY_NAME_TAKEN", DisplayNames.TAKEN)
        }
    }
    return user
}

/** The email or the display name another account already has; null when neither. */
internal fun taken(
    connection: Connection,
    address: String,
    name: String,
): AccountRefused? =
    when {
        EmailAddresses.taken(connection, address) -> AccountRefused("EMAIL_TAKEN", EmailAddresses.TAKEN)
        DisplayNames.taken(connection, name) -> AccountRefused("DISPLAY_NAME_TAKEN", DisplayNames.TAKEN)
        else -> null
    }

// Plain queries on a connection the caller holds; outside [Accounts]
// because they use nothing of it (and detekt counts its functions).

/** The account [normalized] signs in as, or null: by its email, and nothing else. */
private fun findForLogin(
    connection: Connection,
    normalized: String,
): LoginRow? =
    connection.prepareStatement(FOR_LOGIN).use { statement ->
        statement.setString(1, normalized)
        statement.executeQuery().use { rows ->
            if (!rows.next()) return null
            LoginRow(
                user =
                    User(
                        userId = rows.getObject(1, UUID::class.java),
                        email = rows.getString(2),
                        displayName = rows.getString(3),
                        role = Role.valueOf(rows.getString(4)),
                        status = AccountStatus.valueOf(rows.getString(5)),
                    ),
                passwordHash = rows.getString(6),
                passwordChangedAt = rows.getTimestamp(7),
            )
        }
    }

private const val FOR_LOGIN =
    "SELECT user_id, email, display_name, role, status, password_hash, password_changed_at " +
        "FROM app_user WHERE email = ?"

/**
 * Check a password WITHOUT opening a session: the account whose password it
 * is, as read, or null. [Accounts.login] opens the session. The Account page's
 * "current password" is [passwordMatches].
 */
private fun Accounts.verified(
    email: String,
    password: String,
): LoginRow? =
    // The connection goes back before the password is
    // checked. The check is slow on purpose, and held one of the
    // server's ten connections for as long as it took.
    dataSource.connection.use { findForLogin(it, SignInNames.normalize(email)) }.let { row ->
        // Do the same work either way. The result is
        // discarded; the TIME is the point.
        val storedHash = row?.passwordHash ?: dummyHash
        val passwordMatches = PasswordHasher.verify(password, storedHash)

        // A disabled account fails exactly like a wrong
        // password. Saying "disabled" confirms the name exists.
        if (row == null || !passwordMatches || row.user.status != AccountStatus.ACTIVE) return null

        // The only moment the plaintext is available.
        if (PasswordHasher.needsRehash(storedHash)) rehash(row.user.userId, storedHash, password)
        row
    }

/** The account as [row] was read: still active, its password not changed since; held so until the caller is done. */
private fun stillStands(
    connection: Connection,
    row: LoginRow,
): Boolean =
    connection
        .prepareStatement(
            "SELECT 1 FROM app_user WHERE user_id = ? AND password_changed_at = ? AND status = 'ACTIVE' FOR SHARE",
        ).use {
            it.setObject(1, row.user.userId)
            it.setTimestamp(2, row.passwordChangedAt)
            it.executeQuery().use { rows -> rows.next() }
        }
