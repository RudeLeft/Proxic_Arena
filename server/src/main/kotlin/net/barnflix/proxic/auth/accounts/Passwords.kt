package net.barnflix.proxic.auth.accounts

import net.barnflix.proxic.auth.links.EmailChanges
import net.barnflix.proxic.auth.links.PasswordResets
import net.barnflix.proxic.auth.signin.AuthEvent
import net.barnflix.proxic.auth.signin.AuthResult
import net.barnflix.proxic.auth.signin.PasswordHasher
import net.barnflix.proxic.auth.signin.authEvent
import net.barnflix.proxic.auth.signin.revokeAllFor
import java.sql.Connection
import java.util.UUID

// Checking and saving an account's password.

// Outside [Accounts] because detekt counts its functions; it needs nothing private.

/**
 * The Account page's "current password": whether [password] is
 * [userId]'s, for an active account. Takes the same time whether or not the account exists.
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
    // Checked with no connection held, as [Accounts.login] does.
    val storedHash = row?.first ?: dummyHash
    val matches = PasswordHasher.verify(password, storedHash)
    if (row == null || !matches || row.second != AccountStatus.ACTIVE.name) return false
    if (PasswordHasher.needsRehash(storedHash)) rehash(userId, storedHash, password)
    return true
}

/**
 * The one PASSWORD_CHANGED for every path (the Account page, a reset link,
 * arena-admin), once it is saved; the Account page logged a second until
 * 2026-11-04.
 */
internal fun Accounts.passwordChanged(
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

/**
 * The same password stored again at today's cost, only while
 * [old] is still what is stored: changed meanwhile, the new one stands.
 */
internal fun Accounts.rehash(
    userId: UUID,
    old: String,
    password: String,
) {
    val hash = PasswordHasher.hash(password)
    dataSource.connection.use { connection ->
        connection
            .prepareStatement(
                "UPDATE app_user SET password_hash = ? WHERE user_id = ? AND password_hash = ?",
            ).use {
                it.setString(1, hash)
                it.setObject(2, userId)
                it.setString(3, old)
                it.executeUpdate()
            }
    }
}

/** What a disabled account loses at once: every session, and every link to a new one. Returns the sessions. */
internal fun endedWith(
    connection: Connection,
    userId: UUID,
): Int {
    PasswordResets.cancelWaiting(connection, userId)
    EmailChanges.cancelWaiting(connection, userId)
    return revokeAllFor(connection, userId)
}

/**
 * A new password and everything that ends with it, on the caller's
 * transaction: any reset link still out, any change of email
 * still waiting (whoever asked for it may be who the change is against)
 * and every session. Returns the sessions ended.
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
    return endedWith(connection, userId)
}
