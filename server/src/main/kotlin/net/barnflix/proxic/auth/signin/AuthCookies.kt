package net.barnflix.proxic.auth.signin

import io.ktor.server.application.Application
import io.ktor.server.application.ApplicationCall
import io.ktor.util.AttributeKey

// What the sign-in cookies are called, and reading them.

const val SESSION_COOKIE = "proxicarena_session"
const val CSRF_COOKIE = "proxicarena_csrf"

private val SECURE_COOKIES = AttributeKey<() -> Boolean>("proxic.secure-cookies")

private val BEHIND_TUNNEL = AttributeKey<() -> Boolean>("proxic.behind-tunnel")

/**
 * Called once, at startup: whether visitors come through Cloudflare, asked
 * each time. A new install has no tunnel until its web address is saved.
 */
internal fun Application.useTunnel(there: () -> Boolean) = attributes.put(BEHIND_TUNNEL, there)

internal fun ApplicationCall.behindTunnel() = application.attributes.getOrNull(BEHIND_TUNNEL)?.invoke() ?: true

/** Called once, at startup: whether this server's cookies are Secure, asked each time (WebAddress). */
internal fun Application.useCookies(secure: () -> Boolean) = attributes.put(SECURE_COOKIES, secure)

/**
 * The name a browser holds the cookie under. `__Host-` is the browser's own
 * promise: it keeps such a cookie only when it is Secure, for this host alone
 * and for the whole site, so no other address under the same domain can set
 * one. A local stack is plain HTTP, where a browser would refuse it.
 */
internal fun cookieName(
    name: String,
    secure: Boolean,
): String = if (secure) "__Host-$name" else name

/** The cookie's value. A secure server reads only the `__Host-` name, never the plain one. */
internal fun ApplicationCall.authCookie(name: String): String? =
    request.cookies[cookieName(name, application.attributes.getOrNull(SECURE_COOKIES)?.invoke() ?: true)]
