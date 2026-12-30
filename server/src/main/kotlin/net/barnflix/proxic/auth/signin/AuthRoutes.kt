package net.barnflix.proxic.auth.signin

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.call
import io.ktor.server.application.log
import io.ktor.server.request.header
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable
import net.barnflix.proxic.auth.accounts.AccountChanges
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.LoginResult
import net.barnflix.proxic.auth.accounts.PasswordCheck
import net.barnflix.proxic.auth.accounts.SignInNames
import net.barnflix.proxic.auth.accounts.User
import net.barnflix.proxic.auth.accounts.accountRoutes
import net.barnflix.proxic.auth.links.Emails
import net.barnflix.proxic.auth.links.ResetDesk
import net.barnflix.proxic.auth.links.joinRoutes
import net.barnflix.proxic.auth.links.resetRoutes
import net.barnflix.proxic.start.ServerConfig
import net.barnflix.proxic.web.ErrorWords
import net.barnflix.proxic.web.respondError

// Authentication HTTP surface.
//
// The browser holds exactly one credential: an HttpOnly cookie it
// cannot read. Nothing here puts a token, a role or an
// authorisation claim anywhere JavaScript can reach is
// explicit that the browser is told WHO it is for display, never
// WHAT it may do.

const val CSRF_HEADER = "X-CSRF-Token"

@Serializable
data class LoginRequest(
    /** The account's email: what it signs in with. */
    val email: String = "",
    val password: String = "",
)

@Serializable
data class UserView(
    val userId: String,
    /**
     * The account's own email. Only ever sent to the account itself: "who am I",
     * signing in, joining, a reset link and its own display-name change.
     * Never to another player.
     */
    val email: String? = null,
    val displayName: String,
    val role: String,
    /**
     * Your avatar's name ("avatar-07"), or null for the default, on
     * "who am I" and signing in, so your own face is right before the lobby
     * connection's list arrives. Null elsewhere (nothing else reads it).
     */
    val avatar: String? = null,
)

@Serializable
data class MeResponse(
    val authenticated: Boolean,
    val user: UserView? = null,
)

@Serializable
data class LogoutAllResponse(
    val revokedSessions: Int,
)

@Serializable
data class DisplayNameRequest(
    val displayName: String = "",
)

/** "avatar-01".."avatar-132", or null for the default picture. */
@Serializable
data class AvatarRequest(
    val avatar: String? = null,
)

@Serializable
data class PasswordChangeRequest(
    val currentPassword: String = "",
    val newPassword: String = "",
)

fun Route.authRoutes(
    config: ServerConfig,
    accounts: Accounts,
    sessions: Sessions,
    throttle: LoginThrottle,
    // The copy of each attempt the Admin page reads.
    signIns: SignInLog? = null,
    // Told when a name or an avatar others see changes.
    changes: AccountChanges = AccountChanges(),
    // Password resets and account emails; absent where no
    // database backs them.
    resets: ResetDesk? = null,
) {
    signedInRoutes(config, sessions)
    // The sign-up page behind an invitation link.
    joinRoutes(config, accounts.invites(), throttle, signIns)
    // The page behind a password reset link.
    resets?.let { resetRoutes(config, it, throttle, signIns) }
    route("/auth") {
        post("/login") {
            // The login endpoint itself is NOT CSRF-protected: there
            // is no session yet, and the cookie the check relies on
            // is issued BY this endpoint. The origin check still
            // applies, and the throttle below is what makes forged
            // logins pointless.
            if (!call.originAcceptable(config)) {
                call.respondError(HttpStatusCode.Forbidden, "BAD_ORIGIN", ErrorWords.NOT_VERIFIED)
                return@post
            }

            val body =
                runCatching { call.receive<LoginRequest>() }.getOrNull()
                    ?: return@post call.respondError(
                        HttpStatusCode.BadRequest,
                        "INVALID_REQUEST",
                        "Enter your email and password.",
                    )

            // No address is longer: anything past it only fills the log and the counts.
            val email = SignInNames.normalize(body.email).take(Emails.MAX)
            // Something else typed there may be their password: it is written down nowhere.
            val named = email.takeIf { Emails.normalize(it) != null } ?: "(not an email)"
            val source = call.clientSource()
            throttle.begin(source, email)?.let { seconds ->
                // A throttled attempt is its own event: it says somebody is
                // TRYING. Once per limit, or the flood would fill the list.
                if (throttle.firstRefusal(source, email)) {
                    call.application.log.authEvent(
                        AuthEvent.LOGIN_THROTTLED,
                        AuthResult.REFUSED,
                        account = named,
                    )
                    signIns?.record(SignInKind.THROTTLED, named, source)
                }
                return@post call.respondThrottled(seconds)
            }

            when (val result = throttle.guess(source, email) { accounts.login(email, body.password, call.device()) }) {
                is LoginResult.Success -> {
                    throttle.recordSuccess(source, email)
                    call.application.log.authEvent(
                        AuthEvent.LOGIN_SUCCESS,
                        AuthResult.SUCCESS,
                        account = result.principal.user.email,
                        userId = result.principal.user.userId,
                        sessionId = result.principal.sessionId,
                    )
                    signIns?.record(SignInKind.SIGNED_IN, email, source, result.principal.user.userId)
                    // This browser's sign-in from before is replaced, so it ends.
                    call.principal(sessions)?.let { sessions.revokeSession(it.sessionId) }
                    call.issueSession(config, result)
                    val user = result.principal.user
                    call.respond(
                        HttpStatusCode.OK,
                        MeResponse(true, user.view().copy(avatar = accounts.avatarOf(user.userId))),
                    )
                }

                else -> {
                    // The ATTEMPTED email is recorded, which
                    // is what makes a brute-force attempt legible.
                    // The password is not, not even its length.
                    call.application.log.authEvent(
                        AuthEvent.LOGIN_FAILURE,
                        AuthResult.FAILURE,
                        account = named,
                    )
                    signIns?.record(SignInKind.FAILED, named, source)
                    // One message, one status, every
                    // time. 401 and nothing that distinguishes an
                    // unknown user from a wrong password.
                    call.respondError(
                        HttpStatusCode.Unauthorized,
                        "INVALID_CREDENTIALS",
                        // The owner's wording; it never says which of the two was wrong.
                        "The email or password you entered is incorrect.",
                    )
                }
            }
        }

        post("/logout") {
            // Deliberately idempotent and always 204: telling
            // an unauthenticated caller "you were not signed in"
            // says more than it needs to, and the client's job is
            // the same either way.
            //
            // With a session it is behind CSRF like every other change:
            // a page elsewhere could otherwise sign
            // the player out. Without one there is nothing to protect.
            val principal = call.principal(sessions)
            if (principal != null && !call.csrfOk(config)) return@post
            principal?.let {
                sessions.revokeSession(it.sessionId)
                call.application.log.authEvent(
                    AuthEvent.LOGOUT,
                    AuthResult.SUCCESS,
                    account = it.user.email,
                    userId = it.user.userId,
                    sessionId = it.sessionId,
                )
            }
            call.clearSession(config)
            call.respond(HttpStatusCode.NoContent)
        }

        post("/logout-all") {
            // End every session this user holds, on every
            // device, including this one.
            //
            // Distinct from /logout, which ends only the session
            // that made the request. This is what someone reaches
            // for after using a shared computer, and the whole point
            // is that it reaches the sessions they can no longer
            // get at.
            //
            // It mutates, so it is behind CSRF; and it needs a
            // session, because "revoke everything" must name WHOSE
            // everything, and the only trustworthy answer is the
            // caller's own session (never an account named in the body).
            if (!call.csrfOk(config)) return@post
            val principal = call.requireAuth(sessions) ?: return@post
            val revoked = sessions.revokeAllForUser(principal.user.userId)
            call.application.log.authEvent(
                AuthEvent.LOGOUT_EVERYWHERE,
                AuthResult.SUCCESS,
                account = principal.user.email,
                userId = principal.user.userId,
                sessionId = principal.sessionId,
                detail = "sessions=$revoked",
            )
            call.clearSession(config)
            call.respond(LogoutAllResponse(revoked))
        }

        get("/me") {
            // An unauthenticated caller gets a documented
            // answer, not a 401: the page uses this to decide whether
            // to show a login form, and an error would make "logged
            // out" look like "broken" (and redden the browser's
            // console on the sign-in screen). Since 2026-10-24 that
            // answer is empty -- 204 -- so it tells a stranger nothing.
            val principal = call.principal(sessions)
            if (principal == null) {
                call.respond(io.ktor.http.HttpStatusCode.NoContent)
            } else {
                val user = principal.user
                call.respond(MeResponse(true, user.view().copy(avatar = accounts.avatarOf(user.userId))))
            }
        }

        // The routes that change an account live
        // in AccountRoutes.kt. Split out when detekt found this
        // function past its complexity threshold: the answer to a
        // route table that has outgrown one function is a second
        // function, not a higher threshold.
        accountRoutes(config, accounts, sessions, PasswordCheck(accounts, throttle, signIns), changes, resets)
    }
}

internal fun User.view() =
    UserView(
        userId = userId.toString(),
        email = email,
        displayName = displayName,
        // The role is sent for DISPLAY, and the server never
        // trusts it coming back. Authorisation is decided from the
        // session, every time.
        role = role.name,
    )

/**
 * The one answer to a throttled password guess, wherever it is
 * made: signing in, and the Account page's current password.
 */
internal suspend fun ApplicationCall.respondThrottled(seconds: Long) {
    response.headers.append("Retry-After", seconds.toString())
    respondError(HttpStatusCode.TooManyRequests, "TOO_MANY_ATTEMPTS", ErrorWords.tooManySignIns(seconds))
}

/**
 * The client's address, for throttling.
 *
 * Behind Cloudflare every request arrives from the tunnel,
 * so the socket address is the same for everybody. `CF-Connecting-IP`
 * is the real client — but it is a HEADER, and a header is only
 * trustworthy when nothing but the proxy can set it.
 *
 * The server is reachable only through the tunnel, which sets the
 * header itself, and the LAN port. No other header is believed, and not
 * this one while a new install has no tunnel: anybody could send it.
 *
 * The peer's address as written, never its name.
 * `remoteHost` looks the address up in reverse DNS on the request's
 * thread; in Docker that lookup of the bridge's address took about
 * 1.1 s, and it was most of a local sign-in's 1.2 s.
 */
internal fun ApplicationCall.clientSource(): String =
    request.header("CF-Connecting-IP")?.takeIf { behindTunnel() }?.take(MAX_ADDRESS) ?: request.local.remoteAddress

/** An IPv6 address with a zone is under 64; anything longer is not an address. */
private const val MAX_ADDRESS = 64

internal fun ApplicationCall.issueSession(
    config: ServerConfig,
    result: LoginResult.Success,
) {
    dropOldCookies(config)
    setSessionCookie(config, SESSION_COOKIE, result.token, httpOnly = true)
    // The CSRF token is deliberately READABLE by JavaScript: the
    // page must echo it in a header, which is the half a
    // cross-origin attacker cannot do.
    setSessionCookie(config, CSRF_COOKIE, SessionTokens.generate(), httpOnly = false)
}

/** The plain names a secure server used before `__Host-`: nothing reads them, so they are taken away. */
private fun ApplicationCall.dropOldCookies(config: ServerConfig) {
    if (!config.address.secure) return
    for (name in listOf(SESSION_COOKIE, CSRF_COOKIE)) {
        response.cookies.append(name = name, value = "", maxAge = 0L, path = "/", secure = true)
    }
}

internal fun ApplicationCall.clearSession(config: ServerConfig) {
    dropOldCookies(config)
    for (name in listOf(SESSION_COOKIE, CSRF_COOKIE)) {
        response.cookies.append(
            name = cookieName(name, config.address.secure),
            value = "",
            maxAge = 0L,
            path = "/",
            secure = config.address.secure,
            httpOnly = name == SESSION_COOKIE,
        )
    }
}

private fun ApplicationCall.setSessionCookie(
    config: ServerConfig,
    name: String,
    value: String,
    httpOnly: Boolean,
) {
    response.cookies.append(
        name = cookieName(name, config.address.secure),
        value = value,
        maxAge = SessionPolicy.ABSOLUTE.seconds,
        path = "/",
        // Secure stays on even though the tunnel origin is
        // HTTP. Dropping it because the ORIGIN is plain would send
        // the cookie in clear text on any future deployment that
        // is not behind a tunnel.
        secure = config.address.secure,
        httpOnly = httpOnly,
        extensions = mapOf("SameSite" to "Lax"),
        // The DEFAULT encoding, not RAW.
        //
        // Ktor appends an `$x-enc=` marker so it can decode the value
        // later, and it does so for the default encoding too -- the
        // real header reads `...; SameSite=Lax; $x-enc=URI_ENCODING`.
        // An earlier version of this comment claimed the default
        // avoided the marker; the acceptance pass read the live
        // header and found otherwise.
        //
        // It is harmless: an unknown cookie attribute is ignored by
        // every browser, and the VALUE is untouched -- session and
        // CSRF tokens are base64url, which URI encoding leaves
        // alone, which is why the cookie the browser sends back
        // still matches the hash in the database.
        //
        // RAW is still the wrong choice: it would stop Ktor
        // normalising anything, for no gain on values that need no
        // encoding.
    )
}
