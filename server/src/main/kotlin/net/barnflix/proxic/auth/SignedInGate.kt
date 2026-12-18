package net.barnflix.proxic.auth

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
import io.ktor.server.response.respond
import io.ktor.util.AttributeKey
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.ErrorWords
import net.barnflix.proxic.respondError
import net.barnflix.proxic.routedPath
import net.barnflix.proxic.warnCoded
import java.io.File

// Signed in, or the sign-in screen and nothing else — owner 2026-10-24.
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
//     page (spec 0014), and /reset and /reset/peek, a password reset
//     link's page (spec 0026), and /email/confirm, a new email's
//     confirmation link (spec 0154);
//   - for the Deck Builder, which has no session: POST /api/auth/device-link
//     (a one-time code for a device token, spec 0021), GET
//     /api/deck-rules and every /api/deck-builder/... route, which check the device
//     token themselves (specs 0021, 0022);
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
 * page (spec 0014), a password reset link's page (spec 0026), a new
 * email's confirmation link (spec 0154), and trading a one-time code for a
 * device token (spec 0021) -- the Deck Builder has no session to show.
 */
private val OPEN_POSTS =
    setOf(
        "/api/auth/login",
        "/api/auth/logout",
        "/api/auth/join",
        "/api/auth/join/peek",
        "/api/auth/reset",
        "/api/auth/reset/peek",
        // Spec 0154 — the link that confirms a player's new email, opened
        // wherever they read their mail, signed in or not.
        "/api/auth/email/confirm",
        "/api/auth/device-link",
    )

/**
 * Spec 0021: the deck rules answer a session OR a device token, and the
 * Deck Builder has only the token. The route checks both itself and gives
 * a stranger the gate's own "Sign in to continue".
 */
private fun ApplicationCall.isDeckRules(path: String): Boolean {
    val get = request.httpMethod == HttpMethod.Get
    return get && path == "/api/deck-rules"
}

/**
 * Spec 0022: the Deck Builder's own routes answer a device token only, and
 * check it themselves, with the gate's own "Sign in to continue".
 */
private fun isDeckBuilder(path: String): Boolean = path.startsWith("/api/deck-builder/")

/** "Who am I" (which tells a stranger nothing), and the [OPEN_POSTS]. */
private fun ApplicationCall.isOpenAccountRoute(path: String): Boolean =
    path == "/api/auth/me" || (path in OPEN_POSTS && request.httpMethod == HttpMethod.Post)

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
 * can write. PHASE_11 P11-E9 (as `clientSource`): the address as written,
 * not `remoteHost`, which may look the address up in reverse DNS on the
 * request's thread before an outsider is told "not found".
 */
private fun ApplicationCall.fromInside(): Boolean = isLoopbackAddress(request.local.remoteAddress)

/**
 * Spec 0114 -- who the gate let in, for a route outside the database
 * routes that answers an administrator differently (`/api/version`).
 */
val SIGNED_IN: AttributeKey<Principal> = AttributeKey("proxic.signed-in")

fun Application.installSignedInGate(
    sessions: Sessions,
    staticRoot: File,
) {
    val publicFiles = signInFiles(staticRoot)
    if (publicFiles == null) {
        log.warnCoded(
            "NO_BUILD_MANIFEST",
            "no build manifest under {}: built files are served to signed-in visitors only",
            staticRoot,
        )
    }

    intercept(ApplicationCallPipeline.Plugins) {
        // Spec 0241: as the routes read it, never as it was sent.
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

            call.isOpenAccountRoute(path) -> {
                Unit
            }

            call.isDeckRules(path) -> {
                Unit
            }

            isDeckBuilder(path) -> {
                Unit
            }

            path == "/api" || path.startsWith("/api/") || path == "/ws/system" -> {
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
 * Spec 0060 -- how long an answer under /assets may be kept, decided by
 * the answer itself, once. A signed-in file: by the browser, for ever,
 * never by Cloudflare (a shared copy would hand a signed-in page to a
 * stranger). A sign-in file (the same for everyone, P11-E3): by anyone,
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

            // P11-E3: the sign-in screen's own files, the same for everyone
            // and named by their hash, kept by anyone for ever.
            else -> {
                call.response.headers.append(HttpHeaders.CacheControl, "public, max-age=31536000, immutable")
            }
        }
    }
}

/** A built file the gate let through because the caller is signed in. */
private val SIGNED_IN_ASSET = AttributeKey<Boolean>("proxic.signedInAsset")
