package net.barnflix.proxic.auth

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
import net.barnflix.proxic.ErrorResponse
import net.barnflix.proxic.PlayerWords
import net.barnflix.proxic.ServerConfig

// Authentication HTTP surface — PHASE_03 §3.19–§3.24, §3.41–§3.55.
//
// The browser holds exactly one credential: an HttpOnly cookie it
// cannot read (§3.24). Nothing here puts a token, a role or an
// authorisation claim anywhere JavaScript can reach — §3.19 is
// explicit that the browser is told WHO it is for display, never
// WHAT it may do.

const val SESSION_COOKIE = "proxicarena_session"
const val CSRF_COOKIE = "proxicarena_csrf"
const val CSRF_HEADER = "X-CSRF-Token"

@Serializable
data class LoginRequest(
    /** Spec 0154 — the account's email: what it signs in with. */
    val email: String = "",
    val password: String = "",
)

@Serializable
data class UserView(
    val userId: String,
    /**
     * Spec 0154 — the account's own email (null for one with none yet,
     * before the switch). Only ever sent to the account itself: "who am I",
     * signing in, joining, a reset link and its own display-name change
     * (a linked computer gets [DeviceUserView], which has none). Never to
     * another player.
     */
    val email: String? = null,
    val displayName: String,
    val role: String,
    /**
     * P11-E2 — your avatar's name ("avatar-07"), or null for the default, on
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

/** Spec 0006 — "avatar-01".."avatar-132", or null for the default picture. */
@Serializable
data class AvatarRequest(
    val avatar: String? = null,
)

/** Spec 0021's linked computers and spec 0026's password resets: an account's reach beyond the browser. */
class AccountLinks(
    val devices: DeviceLinks? = null,
    val resets: ResetDesk? = null,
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
    // PHASE_07 §7.67 — the copy of each attempt the Admin page reads.
    signIns: SignInLog? = null,
    // Spec 0006 — told when a name or an avatar others see changes.
    changes: AccountChanges = AccountChanges(),
    // Specs 0021 and 0026 — linked computers, password resets and account
    // emails; absent where no database backs them.
    links: AccountLinks = AccountLinks(),
) {
    val devices = links.devices
    val resets = links.resets
    // Spec 0014 — the sign-up page behind an invitation link.
    joinRoutes(config, accounts.invites(), throttle, signIns)
    // Spec 0026 — the page behind a password reset link.
    resets?.let { resetRoutes(config, it, throttle, signIns) }
    route("/auth") {
        post("/login") {
            // The login endpoint itself is NOT CSRF-protected: there
            // is no session yet, and the cookie the check relies on
            // is issued BY this endpoint. The origin check still
            // applies, and the throttle below is what makes forged
            // logins pointless.
            if (!call.originAcceptable(config)) {
                call.respond(
                    HttpStatusCode.Forbidden,
                    ErrorResponse("BAD_ORIGIN", "That request came from an unexpected origin.", null),
                )
                return@post
            }

            val body =
                runCatching { call.receive<LoginRequest>() }.getOrNull()
                    ?: return@post call.respond(
                        HttpStatusCode.BadRequest,
                        ErrorResponse("INVALID_REQUEST", "Expected an email and password.", null),
                    )

            val source = call.clientSource()
            throttle.retryAfter(source, body.email)?.let { seconds ->
                // §3.94 — a throttled attempt is its own event. It
                // is the one that says somebody is TRYING.
                call.application.log.authEvent(
                    AuthEvent.LOGIN_THROTTLED,
                    AuthResult.REFUSED,
                    account = SignInNames.normalize(body.email),
                )
                signIns?.record(SignInKind.THROTTLED, body.email, source)
                return@post call.respondThrottled(seconds)
            }

            when (val result = accounts.login(body.email, body.password)) {
                is LoginResult.Success -> {
                    throttle.recordSuccess(source, body.email)
                    call.application.log.authEvent(
                        AuthEvent.LOGIN_SUCCESS,
                        AuthResult.SUCCESS,
                        account = result.principal.user.email,
                        userId = result.principal.user.userId,
                        sessionId = result.principal.sessionId,
                    )
                    signIns?.record(SignInKind.SIGNED_IN, body.email, source, result.principal.user.userId)
                    call.issueSession(config, result)
                    val user = result.principal.user
                    call.respond(
                        HttpStatusCode.OK,
                        MeResponse(true, user.view().copy(avatar = accounts.avatarOf(user.userId))),
                    )
                }

                else -> {
                    throttle.recordFailure(source, body.email)
                    // §3.96 — the ATTEMPTED email is recorded (spec 0154), which
                    // is what makes a brute-force attempt legible.
                    // The password is not, not even its length.
                    call.application.log.authEvent(
                        AuthEvent.LOGIN_FAILURE,
                        AuthResult.FAILURE,
                        account = SignInNames.normalize(body.email),
                    )
                    signIns?.record(SignInKind.FAILED, body.email, source)
                    // §3.42, §3.43 — one message, one status, every
                    // time. 401 and nothing that distinguishes an
                    // unknown user from a wrong password.
                    call.respond(
                        HttpStatusCode.Unauthorized,
                        ErrorResponse(
                            "INVALID_CREDENTIALS",
                            // Spec 0154 (owner's wording).
                            "The email or password you entered is incorrect.",
                            null,
                        ),
                    )
                }
            }
        }

        post("/logout") {
            // §3.33. Deliberately idempotent and always 204: telling
            // an unauthenticated caller "you were not signed in"
            // says more than it needs to, and the client's job is
            // the same either way.
            //
            // With a session it is behind CSRF like every other change
            // (owner 2026-11-04): a page elsewhere could otherwise sign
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
            // §3.34 -- end every session this user holds, on every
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
            // §3.49 — an unauthenticated caller gets a documented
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

        // §3.35-§3.38 -- the routes that change an account live
        // in AccountRoutes.kt. Split out when detekt found this
        // function past its complexity threshold: the answer to a
        // route table that has outgrown one function is a second
        // function, not a higher threshold.
        accountRoutes(config, accounts, sessions, throttle, changes, resets)
        // Spec 0021 -- linking a computer (the Deck Builder).
        devices?.let { deviceRoutes(config, sessions, it, throttle) }
    }
}

internal fun User.view() =
    UserView(
        userId = userId.toString(),
        email = email,
        displayName = displayName,
        // §3.19 — the role is sent for DISPLAY, and the server never
        // trusts it coming back. Authorisation is decided from the
        // session, every time.
        role = role.name,
    )

/**
 * §3.46 — the one answer to a throttled password guess, wherever it is
 * made: signing in, and the Account page's current password (2026-11-18).
 */
internal suspend fun ApplicationCall.respondThrottled(seconds: Long) {
    response.headers.append("Retry-After", seconds.toString())
    respond(
        HttpStatusCode.TooManyRequests,
        ErrorResponse(
            "TOO_MANY_ATTEMPTS",
            "Too many sign-in attempts. Try again in ${PlayerWords.waitWords(seconds)}.",
            null,
        ),
    )
}

/**
 * The client's address, for throttling.
 *
 * §3.97: behind Cloudflare every request arrives from the tunnel,
 * so the socket address is the same for everybody. `CF-Connecting-IP`
 * is the real client — but it is a HEADER, and a header is only
 * trustworthy when nothing but the proxy can set it.
 *
 * Here that holds: the server is not reachable except through the
 * tunnel or the LAN port, and a LAN caller forging the header can
 * only throttle themselves differently.
 *
 * PHASE_11 P11-E9 -- the peer's address as written, never its name.
 * `remoteHost` looks the address up in reverse DNS on the request's
 * thread; in Docker that lookup of the bridge's address took about
 * 1.1 s, and it was most of a local sign-in's 1.2 s.
 */
internal fun ApplicationCall.clientSource(): String =
    request.header("CF-Connecting-IP")
        ?: request.header("X-Forwarded-For")?.substringBefore(',')?.trim()
        ?: request.local.remoteAddress

internal fun ApplicationCall.issueSession(
    config: ServerConfig,
    result: LoginResult.Success,
) {
    setSessionCookie(config, SESSION_COOKIE, result.token, httpOnly = true)
    // The CSRF token is deliberately READABLE by JavaScript: the
    // page must echo it in a header, which is the half a
    // cross-origin attacker cannot do.
    setSessionCookie(config, CSRF_COOKIE, SessionTokens.generate(), httpOnly = false)
}

internal fun ApplicationCall.clearSession(config: ServerConfig) {
    for (name in listOf(SESSION_COOKIE, CSRF_COOKIE)) {
        response.cookies.append(
            name = name,
            value = "",
            maxAge = 0L,
            path = "/",
            secure = config.secureCookies,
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
        name = name,
        value = value,
        maxAge = SessionPolicy.ABSOLUTE.seconds,
        path = "/",
        // §3.23 — Secure stays on even though the tunnel origin is
        // HTTP. Dropping it because the ORIGIN is plain would send
        // the cookie in clear text on any future deployment that
        // is not behind a tunnel.
        secure = config.secureCookies,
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
