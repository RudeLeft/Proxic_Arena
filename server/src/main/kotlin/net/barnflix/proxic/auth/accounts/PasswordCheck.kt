package net.barnflix.proxic.auth.accounts

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.log
import net.barnflix.proxic.auth.signin.AuthEvent
import net.barnflix.proxic.auth.signin.AuthResult
import net.barnflix.proxic.auth.signin.LoginThrottle
import net.barnflix.proxic.auth.signin.SignInKind
import net.barnflix.proxic.auth.signin.SignInLog
import net.barnflix.proxic.auth.signin.authEvent
import net.barnflix.proxic.auth.signin.clientSource
import net.barnflix.proxic.auth.signin.guess
import net.barnflix.proxic.auth.signin.respondThrottled
import net.barnflix.proxic.web.respondError
import java.sql.Connection
import java.util.UUID

/**
 * The current password, asked for again even though the caller is
 * authenticated: a borrowed session must not be enough to take the account,
 * by a new password or a new email. It is checked without
 * opening a session, and every wrong guess counts against the same (address,
 * email) limit as signing in, and is written down as one.
 */
class PasswordCheck(
    private val accounts: Accounts,
    internal val throttle: LoginThrottle,
    private val signIns: SignInLog? = null,
) {
    /** False when the refusal is answered. */
    suspend fun proves(
        call: ApplicationCall,
        principal: Principal,
        currentPassword: String,
        route: String,
    ): Boolean {
        val source = call.clientSource()
        val key = principal.user.email

        fun note(
            event: AuthEvent,
            result: AuthResult,
            kind: SignInKind,
        ) {
            call.application.log.authEvent(
                event,
                result,
                account = key,
                userId = principal.user.userId,
                sessionId = principal.sessionId,
                detail = "route=$route",
            )
            signIns?.record(kind, key, source, principal.user.userId)
        }
        throttle.begin(source, key)?.let { seconds ->
            if (throttle.firstRefusal(source, key)) {
                note(AuthEvent.LOGIN_THROTTLED, AuthResult.REFUSED, SignInKind.THROTTLED)
            }
            call.respondThrottled(seconds)
            return false
        }
        if (!throttle.guess(source, key) { accounts.passwordMatches(principal.user.userId, currentPassword) }) {
            note(AuthEvent.LOGIN_FAILURE, AuthResult.FAILURE, SignInKind.FAILED)
            call.respondError(HttpStatusCode.Unauthorized, "INVALID_CREDENTIALS", "That password is not correct.")
            return false
        }
        throttle.recordSuccess(source, key)
        return true
    }
}

/**
 * Whether [session] still stands, with its account held: the password was
 * checked a moment ago, and a change or a disabling since ended every session.
 */
internal fun stillSignedIn(
    connection: Connection,
    userId: UUID,
    session: UUID,
): Boolean {
    holdAccount(connection, userId)
    return connection
        .prepareStatement("SELECT 1 FROM user_session WHERE session_id = ? AND user_id = ? AND revoked_at IS NULL")
        .use {
            it.setObject(1, session)
            it.setObject(2, userId)
            it.executeQuery().use { rows -> rows.next() }
        }
}

/** The account's row held, so two requests are answered one after the other; false: no such account. */
internal fun holdAccount(
    connection: Connection,
    userId: UUID,
): Boolean =
    connection.prepareStatement("SELECT 1 FROM app_user WHERE user_id = ? FOR UPDATE").use {
        it.setObject(1, userId)
        it.executeQuery().use { rows -> rows.next() }
    }
