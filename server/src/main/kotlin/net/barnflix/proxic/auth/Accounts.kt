package net.barnflix.proxic.auth

import net.barnflix.proxic.ErrorWords
import net.barnflix.proxic.inTransaction
import java.security.MessageDigest
import java.security.SecureRandom
import java.sql.Connection
import java.sql.Timestamp
import java.time.Duration
import java.time.Instant
import java.util.Base64
import java.util.Locale
import java.util.UUID
import javax.sql.DataSource

// Accounts and sessions — PHASE_03 §3.2–§3.37.
//
// Everything that touches a password hash or a session token lives
// here, so there is one place to read when asking "can this leak?".

enum class Role { PLAYER, ADMIN }

enum class AccountStatus { ACTIVE, DISABLED }

data class User(
    val userId: UUID,
    /**
     * Spec 0154 — what the account signs in with. Null only for an account
     * with no email before the switch (V045), which Admin lists to fix.
     */
    val email: String?,
    val displayName: String,
    val role: Role,
    val status: AccountStatus,
)

/** The authenticated caller (§3.38). */
data class Principal(
    val user: User,
    val sessionId: UUID,
)

/**
 * Spec 0154 — how a typed sign-in email is compared: trimmed, and in
 * lower case. `Locale.ROOT` deliberately: Turkish locales lower-case `I`
 * to a dotless `ı`, so a server configured with a Turkish locale would
 * normalise "PAT@EXAMPLE.COM" differently from this one. (Usernames,
 * which this replaced, had the same rule, §3.5.)
 */
object SignInNames {
    fun normalize(typed: String): String = typed.trim().lowercase(Locale.ROOT)
}

/** For the Admin records and the log: the account's email, or its display name before it has one. */
val User.label: String get() = email ?: displayName

/**
 * Spec 0041 (owner 2026-10-30) — what other players see: required, and at
 * most 12 characters, the longest every place a name shows can show in full.
 */
object DisplayNames {
    const val MAX = 12

    fun rejectionReason(displayName: String): String? {
        val trimmed = displayName.trim()
        return when {
            trimmed.isEmpty() -> "Choose a display name: it is what other players see."
            trimmed.length > MAX -> "A display name can be at most $MAX characters."
            else -> null
        }
    }

    /** Spec 0154 decision 1 — the words when another account has the name. */
    const val TAKEN = "Someone already uses that name. Try another."

    /**
     * Spec 0154 decision 1 — whether another account than [except] already
     * has [displayName], capitals and the spaces round it ignored (as the
     * unique index V045 adds compares them). Checked before every new name,
     * so the refusal has words; the index is what makes it true.
     */
    fun taken(
        connection: Connection,
        displayName: String,
        except: UUID? = null,
    ): Boolean =
        connection
            .prepareStatement(
                "SELECT 1 FROM app_user WHERE lower(trim(display_name)) = lower(trim(?)) " +
                    "AND (?::uuid IS NULL OR user_id <> ?::uuid) LIMIT 1",
            ).use {
                it.setString(1, displayName)
                it.setObject(2, except)
                it.setObject(3, except)
                it.executeQuery().use { rows -> rows.next() }
            }
}

/** Spec 0154 — why an account could not be made or changed, in words the person can act on. */
class AccountRefused(
    val code: String,
    message: String,
) : IllegalArgumentException(message)

object SessionPolicy {
    /** §3.27 — idle and absolute, both enforced. */
    val IDLE = Duration.ofDays(7)
    val ABSOLUTE = Duration.ofDays(30)

    /** §3.20 — 256 bits from a CSPRNG. */
    const val TOKEN_BYTES = 32
}

/**
 * Session tokens.
 *
 * The browser holds the token; the database holds only its SHA-256
 * (§3.21). A database dump must not hand over live sessions.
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

sealed interface LoginResult {
    data class Success(
        val principal: Principal,
        val token: String,
    ) : LoginResult

    /**
     * §3.42, §3.43, §3.44 — ONE failure for every reason.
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
    // §3.94 — the account-changing events live HERE rather than at
    // each caller. These operations have one implementation and
    // several callers (the admin CLI, the account page, and
    // whatever Phase 6 adds), and an event attached to callers is
    // an event some caller forgets. Seven defects this phase were
    // that exact shape.
    private val log: org.slf4j.Logger = org.slf4j.LoggerFactory.getLogger(Accounts::class.java)

    /**
     * A hash to verify against when no account has the email.
     *
     * §3.44: a login for an unknown user must take comparable time
     * to one for a known user. Without this, "wrong password" takes
     * ~100 ms and "no such user" returns instantly, and the
     * difference is measurable over a few hundred attempts — which
     * turns a generic error message into a username oracle anyway.
     */
    internal val dummyHash: String by lazy {
        PasswordHasher.hash("a password nobody has, for timing only")
    }

    /**
     * Spec 0154 — an account is its email address (what it signs in with)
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
        // Empty when it is not an address: refused first, below.
        val address = Emails.normalize(email).orEmpty()
        val name = displayName.trim()
        val refused =
            when {
                address.isEmpty() -> AccountRefused("INVALID_EMAIL", ErrorWords.NOT_AN_EMAIL)
                else -> newAccountRefusal(name, password) ?: dataSource.connection.use { taken(it, address, name) }
            }
        if (refused != null) throw refused

        val user =
            User(
                userId = UUID.randomUUID(),
                email = address,
                displayName = name,
                role = role,
                status = AccountStatus.ACTIVE,
            )
        val hash = PasswordHasher.hash(password)
        try {
            dataSource.connection.use { connection ->
                connection
                    .prepareStatement(
                        "INSERT INTO app_user (user_id, email, display_name, password_hash, role, status) " +
                            "VALUES (?, ?, ?, ?, ?, ?)",
                    ).use { statement ->
                        statement.setObject(1, user.userId)
                        statement.setString(2, address)
                        statement.setString(3, name)
                        statement.setString(4, hash)
                        statement.setString(5, user.role.name)
                        statement.setString(6, user.status.name)
                        statement.executeUpdate()
                    }
            }
        } catch (e: java.sql.SQLException) {
            // The unique email or name (V045), taken between the check and the insert.
            throw uniqueRefusal(e)
        }
        log.authEvent(
            AuthEvent.USER_CREATED,
            AuthResult.SUCCESS,
            account = user.email,
            userId = user.userId,
            detail = "role=${user.role}",
        )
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
    ): LoginResult {
        val user = verifiedUser(email, password) ?: return LoginResult.Failed
        val (sessionId, token) = sessions.open(user.userId)
        return LoginResult.Success(Principal(user, sessionId), token)
    }

    /**
     * Check a password WITHOUT opening a session: the user whose
     * password it is, or null. [login] opens the session; the Account
     * page's "current password" (§3.35) only checks. Until 2026-11-18
     * that route called [login], which opened a session row only for
     * [changePassword] to revoke it.
     */
    fun verifiedUser(
        email: String,
        password: String,
    ): User? =
        // Spec 0241: the connection goes back before the password is
        // checked. The check is slow on purpose, and held one of the
        // server's ten connections for as long as it took.
        dataSource.connection.use { findForLogin(it, SignInNames.normalize(email)) }.let { row ->
            // §3.44 — do the same work either way. The result is
            // discarded; the TIME is the point.
            val storedHash = row?.passwordHash ?: dummyHash
            val passwordMatches = PasswordHasher.verify(password, storedHash)

            // §3.108 — a disabled account fails exactly like a wrong
            // password. Saying "disabled" confirms the name exists.
            if (row == null || !passwordMatches || row.user.status != AccountStatus.ACTIVE) return null

            // §3.105 — the only moment the plaintext is available.
            if (PasswordHasher.needsRehash(storedHash)) rehash(row.user.userId, storedHash, password)
            row.user
        }

    /**
     * §3.35, §3.36 — change a password and revoke every session.
     *
     * Revoking is the point: a password change is what someone does
     * when they think a session is compromised, and leaving the old
     * sessions alive would make the change cosmetic.
     *
     * Spec 0241: one job. The password, the reset links, the computers and
     * the sessions were four saves, so a failure between them could set the
     * new password and leave the old sessions signed in.
     */
    fun changePassword(
        userId: UUID,
        newPassword: String,
        email: String? = null,
    ) {
        PasswordHasher.rejectionReason(newPassword)?.let { throw IllegalArgumentException(it) }
        val hash = PasswordHasher.hash(newPassword)
        val revoked = dataSource.inTransaction { savePassword(it, userId, hash) }
        passwordChanged(userId, email, revoked)
    }

    /**
     * The one PASSWORD_CHANGED for every path (the Account page, a reset
     * link, arena-admin), once it is saved; the Account page logged a
     * second until 2026-11-04.
     */
    internal fun passwordChanged(
        userId: UUID,
        email: String?,
        sessionsRevoked: Int,
    ) = log.authEvent(
        AuthEvent.PASSWORD_CHANGED,
        AuthResult.SUCCESS,
        account = email,
        userId = userId,
        detail = "sessionsRevoked=$sessionsRevoked",
    )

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
                // §3.37 — a disabled account's sessions end immediately,
                // not whenever they happen to expire.
                if (status == AccountStatus.DISABLED) revokeAllFor(connection, userId) else 0
            }
        log.authEvent(
            if (status == AccountStatus.DISABLED) AuthEvent.USER_DISABLED else AuthEvent.USER_ENABLED,
            AuthResult.SUCCESS,
            userId = userId,
            detail = "sessionsRevoked=$revoked",
        )
    }

    /** Spec 0014 — invitations make accounts here, and open their first session. */
    fun invites(): Invites = Invites(dataSource, this, sessions)

    /**
     * The account that signs in with [email] (any capitals, spaces round it
     * ignored). Before the switch (V045) an account with no email is also
     * found by the name it signed in with before, so nobody is locked out
     * while Admin's list is worked through ([EmailSwitch]).
     */
    fun findByEmail(email: String): User? =
        dataSource.connection.use { connection ->
            findForLogin(connection, SignInNames.normalize(email))?.user
        }

    /**
     * Your own display name (the Account page). False, and nothing changed,
     * when another account has it (spec 0154 decision 1).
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

    /** P11-E2 — the avatar [userId] wears ("avatar-07"), or null for the default. */
    fun avatarOf(userId: UUID): String? =
        dataSource.connection.use { connection ->
            connection.prepareStatement("SELECT avatar FROM app_user WHERE user_id = ?").use {
                it.setObject(1, userId)
                it.executeQuery().use { rows -> if (rows.next()) rows.getString(1) else null }
            }
        }

    /** Spec 0006 — one of the owner's 132 avatars ("avatar-07"), or null for the default. */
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

// Outside [Accounts] because detekt counts its functions; it needs nothing private.

/**
 * The Account page's "current password" (§3.35): whether [password] is
 * [userId]'s, for an active account. By id rather than by email, so an
 * account with no email yet (before the switch) can still change its
 * password. Takes the same time whether or not the account exists.
 */
fun Accounts.passwordMatches(
    userId: UUID,
    password: String,
): Boolean {
    val row =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement("SELECT password_hash, status FROM app_user WHERE user_id = ?")
                .use {
                    it.setObject(1, userId)
                    it.executeQuery().use { rows ->
                        if (rows.next()) rows.getString(1) to rows.getString(2) else null
                    }
                }
        }
    // Spec 0241: checked with no connection held, as [Accounts.verifiedUser] does.
    val storedHash = row?.first ?: dummyHash
    val matches = PasswordHasher.verify(password, storedHash)
    if (row == null || !matches || row.second != AccountStatus.ACTIVE.name) return false
    if (PasswordHasher.needsRehash(storedHash)) rehash(userId, storedHash, password)
    return true
}

/**
 * §3.105 -- the same password stored again at today's cost, only while
 * [old] is still what is stored: changed meanwhile, the new one stands.
 */
private fun Accounts.rehash(
    userId: UUID,
    old: String,
    password: String,
) {
    val hash = PasswordHasher.hash(password)
    dataSource.connection.use { connection ->
        connection
            .prepareStatement(
                "UPDATE app_user SET password_hash = ?, password_changed_at = now() " +
                    "WHERE user_id = ? AND password_hash = ?",
            ).use {
                it.setString(1, hash)
                it.setObject(2, userId)
                it.setString(3, old)
                it.executeUpdate()
            }
    }
}

private data class LoginRow(
    val user: User,
    val passwordHash: String,
)

/** PostgreSQL's "unique_violation". */
internal const val UNIQUE_VIOLATION = "23505"

/** Spec 0154 — a new account's display name or password, refused in words; null when both are fine. */
private fun newAccountRefusal(
    name: String,
    password: String,
): AccountRefused? =
    DisplayNames.rejectionReason(name)?.let { AccountRefused("INVALID_DISPLAY_NAME", it) }
        ?: PasswordHasher.rejectionReason(password)?.let { AccountRefused("WEAK_PASSWORD", it) }

/** Spec 0154 — the email or the display name another account already has; null when neither. */
private fun taken(
    connection: Connection,
    address: String,
    name: String,
): AccountRefused? =
    when {
        EmailAddresses.taken(connection, address) -> AccountRefused("EMAIL_TAKEN", EmailAddresses.TAKEN)
        DisplayNames.taken(connection, name) -> AccountRefused("DISPLAY_NAME_TAKEN", DisplayNames.TAKEN)
        else -> null
    }

/** A unique index's refusal (V045), in words; any other failure as it was. */
private fun uniqueRefusal(e: java.sql.SQLException): Exception =
    when {
        e.sqlState != UNIQUE_VIOLATION -> e
        e.message.orEmpty().contains("app_user_email_key") -> AccountRefused("EMAIL_TAKEN", EmailAddresses.TAKEN)
        else -> AccountRefused("DISPLAY_NAME_TAKEN", DisplayNames.TAKEN)
    }

// Plain queries on a connection the caller holds; outside [Accounts]
// because they use nothing of it (and detekt counts its functions).

/**
 * The account [normalized] signs in as, or null.
 *
 * Spec 0154: by its email. Before the switch (V045, [EmailSwitch]) an
 * email two accounts share matches neither (which one would it be?), and
 * a name with no "@" is looked up as the username it was, so an account
 * Admin has not given an email yet still signs in. After the switch the
 * username column is gone and only the email is asked.
 */
private fun findForLogin(
    connection: Connection,
    normalized: String,
): LoginRow? {
    val switched = EmailSwitch.switched(connection)
    val sql =
        when {
            switched -> "$LOGIN_COLUMNS WHERE email = ?"
            '@' in normalized -> "$LOGIN_COLUMNS WHERE lower(trim(email)) = ? AND $ONLY_ONE"
            else -> "$LOGIN_COLUMNS WHERE username_normalized = ?"
        }
    return connection.prepareStatement(sql).use { statement ->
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
            )
        }
    }
}

private const val LOGIN_COLUMNS = "SELECT user_id, email, display_name, role, status, password_hash FROM app_user"

/** Before the switch: the typed email is on this account and no other. */
private const val ONLY_ONE =
    "(SELECT count(*) FROM app_user o WHERE lower(trim(o.email)) = lower(trim(app_user.email))) = 1"

/**
 * A new password and everything that ends with it, on the caller's
 * transaction: any reset link still out (spec 0026), every linked computer
 * and every session (§3.36). Returns the sessions ended.
 */
internal fun savePassword(
    connection: Connection,
    userId: UUID,
    hash: String,
): Int {
    connection
        .prepareStatement(
            "UPDATE app_user SET password_hash = ?, password_changed_at = now() WHERE user_id = ?",
        ).use {
            it.setString(1, hash)
            it.setObject(2, userId)
            it.executeUpdate()
        }
    connection
        .prepareStatement(
            "UPDATE password_reset SET cancelled_at = now() " +
                "WHERE user_id = ? AND used_at IS NULL AND cancelled_at IS NULL",
        ).use {
            it.setObject(1, userId)
            it.executeUpdate()
        }
    return revokeAllFor(connection, userId)
}

/** [Sessions.revokeAllForUser] on the caller's transaction. */
internal fun revokeAllFor(
    connection: Connection,
    userId: UUID,
): Int {
    connection
        .prepareStatement(
            "UPDATE device_link SET revoked_at = now() " +
                "WHERE user_id = ? AND revoked_at IS NULL",
        ).use {
            it.setObject(1, userId)
            it.executeUpdate()
        }
    return connection
        .prepareStatement(
            "UPDATE user_session SET revoked_at = now() " +
                "WHERE user_id = ? AND revoked_at IS NULL",
        ).use {
            it.setObject(1, userId)
            it.executeUpdate()
        }
}

/** §3.90 — sessions that can never be used again: expired over 30 days ago (on `s`). */
private const val PURGEABLE = "s.expires_at + interval '30 days' < now()"

/**
 * Session lifecycle — PHASE_03 §3.25–§3.37.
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
     * refreshes `last_active_at` (§3.30). Every check is in SQL so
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

    /** §3.33 — this session only. */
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
     * §3.34, §3.36, §3.37 — every session this user holds.
     *
     * Spec 0021: and every computer they linked. Signing out everywhere,
     * an administrator's sign-out, a disabled account and a new password
     * all come through here, and each must end a device token as surely
     * as a session. Returns the sessions ended, as before.
     */
    fun revokeAllForUser(userId: UUID): Int = dataSource.inTransaction { revokeAllFor(it, userId) }

    /** §3.90 — sessions that can never be used again. */
    fun purgeExpiredSessions(): Int =
        dataSource.inTransaction { connection ->
            // Spec 0144 -- keep when they were last here before the rows go.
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

    /** [open] on the caller's transaction. */
    internal fun open(
        connection: Connection,
        userId: UUID,
    ): Pair<UUID, String> {
        val token = SessionTokens.generate()
        val sessionId = UUID.randomUUID()
        connection
            .prepareStatement(
                "INSERT INTO user_session (session_id, user_id, token_sha256, expires_at) " +
                    "VALUES (?, ?, ?, ?)",
            ).use { statement ->
                statement.setObject(1, sessionId)
                statement.setObject(2, userId)
                statement.setString(3, SessionTokens.hash(token))
                statement.setTimestamp(
                    4,
                    Timestamp.from(Instant.now().plus(SessionPolicy.ABSOLUTE)),
                )
                statement.executeUpdate()
            }
        return sessionId to token
    }
}
