package net.barnflix.proxic.auth.signin

import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.request.header
import io.ktor.server.request.httpMethod
import io.ktor.server.websocket.DefaultWebSocketServerSession
import io.ktor.websocket.CloseReason
import io.ktor.websocket.close
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import net.barnflix.proxic.auth.accounts.Principal
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.start.ServerConfig
import net.barnflix.proxic.web.ErrorWords
import net.barnflix.proxic.web.respondError
import net.barnflix.proxic.web.routedPath
import org.slf4j.LoggerFactory

// The gates.
//
// Who is this, may they do it, and did this request really come from
// our own page. Every protected route in the application goes through
// these four functions, which is why they are worth having in one
// place rather than scattered among the handlers they guard.
//
// Split from AuthRoutes.kt when detekt found that file past its
// function limit.

/**
 * The principal behind a WebSocket upgrade, or null with the socket closed.
 *
 * Our own page first (2026-10-22 review). The session cookie is
 * SameSite=Lax, and every barnflix.net subdomain is the SAME SITE as this
 * one, so a page on any of them -- another app on the host, one day
 * compromised -- could open the lobby or a game as the signed-in player
 * and chat, join rooms or answer their questions. Pages' requests were
 * already refused by [csrfOk]; the sockets checked only the cookie.
 */
suspend fun DefaultWebSocketServerSession.socketPrincipal(
    sessions: Sessions,
    config: ServerConfig,
): Principal? {
    if (!call.originAcceptable(config)) {
        close(CloseReason(CloseReason.Codes.VIOLATED_POLICY, "unexpected origin"))
        return null
    }
    // The cookie that authenticates every other request
    // authenticates the upgrade too.
    val principal = call.authCookie(SESSION_COOKIE)?.let { sessions.authenticateOffLoop(it) }
    if (principal == null) {
        // Refused, and told why in a way that does not
        // distinguish "no cookie" from "bad cookie".
        close(CloseReason(CloseReason.Codes.VIOLATED_POLICY, "authentication required"))
    }
    return principal
}

/** The principal for this call, or null. */
suspend fun ApplicationCall.principal(sessions: Sessions): Principal? {
    val token = authCookie(SESSION_COOKIE) ?: return null
    return sessions.authenticateOffLoop(token)
}

/**
 * [Sessions.authenticate] (a query and an UPDATE of `last_active_at`, so a
 * commit), off the thread that called it: on the IO dispatcher, as
 * every database call is.
 *
 * A WebSocket's handler runs on its connection's Netty event loop, which
 * every other connection on that loop shares -- live games' sockets among
 * them. With the query on that thread, a slow database stopped those
 * games' messages and beats for as long as it waited (RUN 2026-11-27,
 * stack B: commits 1-5 s in WALSync, 10 s waits for a pool connection;
 * a page opening its sockets froze another player's game until the page
 * gave up on the silence, 4001, and came back). Every session check goes
 * through here; `SessionsOffLoopTest` holds the line.
 */
internal suspend fun Sessions.authenticateOffLoop(token: String): Principal? =
    withContext(Dispatchers.IO) { authenticate(token) }

/**
 * Require a session, or answer 401 and return null.
 *
 * Unauthenticated is 401. Not 403, which means "I know who
 * you are and you still may not", and not a redirect, which an API
 * client cannot follow usefully.
 */
suspend fun ApplicationCall.requireAuth(sessions: Sessions): Principal? {
    val principal = principal(sessions)
    if (principal == null) {
        respondError(HttpStatusCode.Unauthorized, "UNAUTHENTICATED", ErrorWords.SIGN_IN)
    }
    return principal
}

/**
 * Require an ADMIN session, or answer and return null.
 *
 * The role is read from the SESSION, re-resolved
 * from the database on this request. Never from a request body, a
 * header or a WebSocket frame: a client that can state its own role
 * has no role at all.
 *
 * 403 and not 401 for a signed-in non-admin, because the caller is
 * known and signing in again will not help. 401 for nobody, because
 * signing in might.
 *
 * The Admin API is built on this: every /api/admin route calls it (see
 * docs/architecture/AUTHORIZATION.md).
 */
suspend fun ApplicationCall.requireAdmin(sessions: Sessions): Principal? {
    val principal = requireAuth(sessions) ?: return null
    if (principal.user.role != Role.ADMIN) {
        // An access-control denial worth a trace: a signed-in non-admin
        // reaching an Admin route. The user id is an id, not a secret, and
        // no email is written (the encoder would hide one anyway).
        gateLog.warnCoded(
            "FORBIDDEN",
            "admin action refused for {} at {} {}",
            principal.user.userId,
            request.httpMethod.value,
            routedPath().orEmpty(),
        )
        respondError(HttpStatusCode.Forbidden, "FORBIDDEN", "That action needs an administrator account.")
        return null
    }
    return principal
}

private val gateLog = LoggerFactory.getLogger("net.barnflix.proxic.auth.AuthGates")

/**
 * CSRF, plus an origin check.
 *
 * Double-submit: the token is in a readable cookie AND must be
 * echoed in a header. A cross-site attacker can cause the cookie to
 * be SENT but cannot read it to set the header, because the browser
 * refuses cross-origin reads.
 *
 * The origin check is a second, independent gate. Either alone has
 * known weaknesses; together they cover each other.
 *
 * Returns true when the request may proceed; otherwise it has
 * already been answered.
 */
suspend fun ApplicationCall.csrfOk(config: ServerConfig): Boolean {
    if (request.local.method !in MUTATING_METHODS) return true

    // The configured origin, or this request's own.
    if (!originAcceptable(config)) {
        respondError(HttpStatusCode.Forbidden, "BAD_ORIGIN", ErrorWords.NOT_VERIFIED)
        return false
    }

    val cookie = authCookie(CSRF_COOKIE)
    val header = request.header(CSRF_HEADER)
    // Header only. A token accepted from a query string
    // ends up in logs, referrers and browser history.
    if (cookie.isNullOrBlank() || header.isNullOrBlank() || cookie != header) {
        respondError(HttpStatusCode.Forbidden, "CSRF_FAILED", ErrorWords.NOT_VERIFIED)
        return false
    }
    return true
}

private val MUTATING_METHODS =
    setOf(
        HttpMethod.Post,
        HttpMethod.Put,
        HttpMethod.Patch,
        HttpMethod.Delete,
    )

/**
 * Is this request's `Origin` acceptable?
 *
 * Accepted when there is no Origin at all (a non-browser client,
 * which CSRF does not apply to), when it matches the configured
 * public origin, or when it matches THE ORIGIN THIS REQUEST WAS
 * SENT TO — which is the definition of same-origin.
 *
 * The last case is not a loosening. The first version compared only
 * against the configured origin, so the page served from
 * http://127.0.0.1:8080 could not log in to the server at
 * http://127.0.0.1:8080: every request from the application itself
 * was refused as foreign. It failed identically on the LAN port and
 * would fail on any future host.
 *
 * Found by a browser test, after the server suite passed: the test
 * engine sends no Origin header, so nothing below the browser could
 * have caught it.
 */
internal fun ApplicationCall.originAcceptable(config: ServerConfig): Boolean {
    val origin = request.header(HttpHeaders.Origin) ?: return true
    if (origin == config.address.origin) return true

    val host = request.header(HttpHeaders.Host) ?: return false
    // A browser's Origin carries no port when it is the default for
    // the scheme, so both forms are compared.
    // Where cookies need https, a page read over http is somebody else's.
    return origin == "https://$host" || (!config.address.secure && origin == "http://$host")
}
