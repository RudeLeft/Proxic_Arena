package net.barnflix.proxic.auth.signin

import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.http.content.OutgoingContent
import io.ktor.http.isSuccess
import io.ktor.server.application.Application
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.ApplicationCallPipeline
import io.ktor.server.application.call
import io.ktor.server.application.log
import io.ktor.server.request.httpMethod
import io.ktor.server.response.ApplicationSendPipeline
import io.ktor.util.AttributeKey
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.auth.accounts.Principal
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.web.ErrorWords
import net.barnflix.proxic.web.respondError
import net.barnflix.proxic.web.routedPath
import java.io.File

// Signed in, or the sign-in screen and nothing else (the owner's choice).
//
// "The only thing people can see if they are not logged in is the login
// screen." One gate in front of every request, before any route:
//
//   - the app's page (any address that is not a file) -- it is the
//     sign-in screen for a stranger;
//   - the built files the sign-in screen needs, named by the build's own
//     manifest -- and no other built file;
//   - POST /api/auth/login; GET /api/auth/me, which tells a stranger
//     nothing (204); POST /api/auth/logout, behind CSRF with a session, a quiet 204 without;
//   - POST /api/auth/join and /join/peek, an invitation link's sign-up
//     page, and /reset and /reset/peek, a password reset
//     link's page, and /email/confirm, a new email's
//     confirmation link;
//   - the health checks, from inside the server's own box only (Docker's
//     check); from anywhere else they do not exist.
//
// Everything else answers a stranger the same "Sign in to continue"
// (401), whether or not it exists, so nobody can map what is behind the
// door. The lobby and game sockets are left to their own check, which
// closes with "authentication required" and sends nothing: a 401 at the
// door would read to a signed-out page as a dropped connection, and it
// would keep retrying instead of stopping.

/** Which built files the sign-in screen needs: the entry, its imports, their styles, fonts and images. */
internal fun signInFiles(staticRoot: File): Set<String>? {
    val manifest = File(staticRoot, ".vite/manifest.json")
    if (!manifest.isFile) return null
    val chunks = Json.parseToJsonElement(manifest.readText()).jsonObject
    val files = mutableSetOf<String>()
    val seen = mutableSetOf<String>()

    fun walk(key: String) {
        if (!seen.add(key)) return
        val chunk = chunks[key] as? JsonObject ?: return
        chunk["file"]?.jsonPrimitive?.content?.let { files += "/$it" }
        for (list in listOf("css", "assets")) {
            chunk[list]?.jsonArray?.forEach { files += "/${it.jsonPrimitive.content}" }
        }
        chunk["imports"]?.jsonArray?.forEach { walk(it.jsonPrimitive.content) }
    }
    chunks.entries
        .filter { (_, chunk) -> (chunk as? JsonObject)?.get("isEntry")?.jsonPrimitive?.content == "true" }
        .forEach { (key, _) -> walk(key) }
    return files
}

/**
 * POSTs a stranger may make: sign in, sign out, an invitation's sign-up
 * page, a password reset link's page and a new
 * email's confirmation link.
 */
private val OPEN_POSTS =
    setOf(
        "/api/auth/login",
        "/api/auth/logout",
        "/api/auth/join",
        "/api/auth/join/peek",
        "/api/auth/reset",
        "/api/auth/reset/peek",
        // The link that confirms a player's new email, opened
        // wherever they read their mail, signed in or not.
        "/api/auth/email/confirm",
    )

/** "Who am I" (which tells a stranger nothing), and the [OPEN_POSTS]. */
private fun ApplicationCall.isOpenAccountRoute(
    path: String,
    posts: Set<String>,
): Boolean = path == "/api/auth/me" || (path in posts && request.httpMethod == HttpMethod.Post)

/**
 * This machine's own addresses, as a socket writes them: IPv4, and IPv6
 * in both its short and Java's long form. "localhost" is not an address
 * any socket reports; it is what Ktor's test engine writes as its peer's
 * address, kept so the in-process tests stay inside.
 */
private val LOOPBACK = setOf("127.0.0.1", "::1", "0:0:0:0:0:0:0:1", "localhost")

/** Whether a peer's address, as written (never looked up), is this machine. */
internal fun isLoopbackAddress(address: String): Boolean = address in LOOPBACK

/**
 * From inside the box: the TCP peer, never a forwarded header a client
 * can write. (as `clientSource`) the address as written,
 * not `remoteHost`, which may look the address up in reverse DNS on the
 * request's thread before an outsider is told "not found".
 */
private fun ApplicationCall.fromInside(): Boolean = isLoopbackAddress(request.local.remoteAddress)

/**
 * Who the gate let in, for a route outside the database
 * routes that answers an administrator differently (`/api/version`).
 */
val SIGNED_IN: AttributeKey<Principal> = AttributeKey("proxic.signed-in")

fun Application.installSignedInGate(
    sessions: Sessions,
    staticRoot: File,
    /** More POSTs a stranger may make here: a new install's setup page. */
    alsoOpen: Set<String> = emptySet(),
) {
    val openPosts = OPEN_POSTS + alsoOpen
    val publicFiles = signInFiles(staticRoot)
    if (publicFiles == null) {
        log.warnCoded(
            "NO_BUILD_MANIFEST",
            "no build manifest under {}: built files are served to signed-in visitors only",
            staticRoot,
        )
    }

    intercept(ApplicationCallPipeline.Plugins) {
        // As the routes read it, never as it was sent.
        val path = call.routedPath()
        when {
            // Codes nobody can read: an address of nothing.
            path == null -> {
                call.respondError(HttpStatusCode.NotFound, "NOT_FOUND", ErrorWords.NO_PAGE)
                finish()
            }

            // The build's manifest and anything else hidden: never served.
            path.split('/').any { it.startsWith(".") && it.length > 1 } -> {
                call.respondError(HttpStatusCode.NotFound, "NOT_FOUND", ErrorWords.NO_PAGE)
                finish()
            }

            // Docker's own check runs inside the box; from outside there is none.
            path.startsWith("/api/health/") -> {
                if (!call.fromInside()) {
                    call.respondError(HttpStatusCode.NotFound, "NOT_FOUND", ErrorWords.NO_PAGE)
                    finish()
                }
            }

            call.isOpenAccountRoute(path, openPosts) -> {
                Unit
            }

            path == "/api" || path.startsWith("/api/") -> {
                val principal = call.principal(sessions)
                if (principal == null) {
                    call.respondError(HttpStatusCode.Unauthorized, "UNAUTHENTICATED", ErrorWords.SIGN_IN)
                    finish()
                } else {
                    call.attributes.put(SIGNED_IN, principal)
                }
            }

            path.startsWith("/assets/") -> {
                val public = publicFiles?.contains(path) == true
                if (!public) {
                    if (call.principal(sessions) == null) {
                        call.respondError(HttpStatusCode.NotFound, "NOT_FOUND", ErrorWords.NO_PAGE)
                        finish()
                    } else {
                        call.attributes.put(SIGNED_IN_ASSET, true)
                    }
                }
            }

            else -> {
                Unit
            }
        }
    }

    keepOnlySuccesses()
}

/**
 * How long an answer under /assets may be kept, decided by
 * the answer itself, once. A signed-in file: by the browser, for ever,
 * never by Cloudflare (a shared copy would hand a signed-in page to a
 * stranger). A sign-in file (the same for everyone): by anyone,
 * for ever. Anything that is not a success -- a refusal, a missing file,
 * an error -- by nobody: an update's restart made one picture fail, and a
 * kept failure would outlive the restart. A 404 sent to a signed-in page
 * used to say "immutable" for a year.
 */
private fun Application.keepOnlySuccesses() {
    sendPipeline.intercept(ApplicationSendPipeline.After) { subject ->
        if (call.routedPath()?.startsWith("/assets/") != true) return@intercept
        if (call.response.headers.contains(HttpHeaders.CacheControl)) return@intercept
        val status = (subject as? OutgoingContent)?.status ?: call.response.status() ?: HttpStatusCode.OK
        when {
            !status.isSuccess() -> {
                call.response.headers.append(HttpHeaders.CacheControl, "no-store")
            }

            call.attributes.getOrNull(SIGNED_IN_ASSET) == true -> {
                call.response.headers.append(HttpHeaders.CacheControl, "private, max-age=31536000, immutable")
            }

            // The sign-in screen's own files, the same for everyone
            // and named by their hash, kept by anyone for ever.
            else -> {
                call.response.headers.append(HttpHeaders.CacheControl, "public, max-age=31536000, immutable")
            }
        }
    }
}

/** A built file the gate let through because the caller is signed in. */
private val SIGNED_IN_ASSET = AttributeKey<Boolean>("proxic.signedInAsset")
