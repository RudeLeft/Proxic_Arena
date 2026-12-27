package net.barnflix.proxic.web

import io.ktor.http.URLDecodeException
import io.ktor.http.decodeURLPart
import io.ktor.server.application.ApplicationCall
import io.ktor.server.request.path
import io.ktor.util.AttributeKey

// Spec 0241 -- the address a request asks for, read once, as the routes
// read it.
//
// Ktor's routing takes an address one part at a time: it decodes each
// part's codes (`%61` is "a") once, and skips empty parts (`//`). The
// sign-in gates compared the address as it was SENT, so `/%61pi/version` and
// `//api/version` matched a route and neither gate. A check on an address is
// only a check when both sides read the same address, so everything that
// decides by one (the two gates, what may be kept, the page's own files)
// asks [routedPath], never `request.path()`. `RoutedPathTest` holds the list
// of who may still read the address as sent.

/** The answer kept on the call, so an address is decided once. */
private val ROUTED_PATH = AttributeKey<RoutedPath>("proxic.routed-path")

private class RoutedPath(
    val path: String?,
)

/**
 * This request's address as the routes read it, or null when its codes
 * cannot be read at all (`%zz`), which is an address of nothing.
 */
fun ApplicationCall.routedPath(): String? =
    attributes.computeIfAbsent(ROUTED_PATH) { RoutedPath(routedPath(request.path())) }.path

/**
 * [sent] with each part decoded once and empty parts gone, as routing has
 * it. A `.` part goes too: no route has one, but a file lookup skips it. A
 * trailing slash stays (routing tells `/x` from `/x/`), and a slash or
 * backslash that was itself written as a code stays a code, so it can never
 * pass for a boundary between parts.
 */
internal fun routedPath(sent: String): String? {
    val parts =
        try {
            sent
                .split('/')
                .filter { it.isNotEmpty() }
                .map { it.decodeURLPart() }
                .filter { it != "." }
        } catch (_: URLDecodeException) {
            return null
        }
    val joined = parts.joinToString("/") { it.replace("/", "%2F").replace("\\", "%5C") }
    return if (parts.isNotEmpty() && sent.endsWith('/')) "/$joined/" else "/$joined"
}
