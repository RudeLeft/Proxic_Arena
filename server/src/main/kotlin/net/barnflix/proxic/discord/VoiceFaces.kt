package net.barnflix.proxic.discord

import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.response.header
import io.ktor.server.response.respond
import io.ktor.server.response.respondBytes
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import net.barnflix.proxic.ErrorWords
import net.barnflix.proxic.respondError
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.time.Duration
import java.util.Collections

// Spec 0155 — the Voice Chat box's pictures, through this server.
//
// The page's pictures all come from this server (the security policy's
// img-src is 'self'), and a player's browser asks nothing of Discord until
// the player chooses to open it. So each face is fetched here, once, from
// Discord's picture server and kept in memory: only for somebody in voice in
// the owner's server now, or (spec 0156, DiscordLinkRoutes) the signed-in
// player's own linked account (never a picture address a page names), at
// most [MAX_KEPT] of them.

class VoiceFaces(
    /** The picture address for this id (somebody in voice now, or a linked player); null otherwise. */
    private val faceOf: (String) -> String?,
    private val client: HttpClient = DiscordRest.defaultClient(),
) {
    constructor(voice: DiscordVoice) : this(voice::faceOf)

    private val kept: MutableMap<String, ByteArray> =
        Collections.synchronizedMap(
            object : LinkedHashMap<String, ByteArray>(MAX_KEPT, LOAD, true) {
                override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, ByteArray>?) = size > MAX_KEPT
            },
        )

    /** Their picture's bytes; null when they are not in voice or Discord did not give it. */
    fun of(userId: String): ByteArray? {
        val url = faceOf(userId) ?: return null
        kept[url]?.let { return it }
        val request =
            HttpRequest
                .newBuilder(URI.create(url))
                .timeout(TIMEOUT)
                .GET()
                .build()
        val response =
            runCatching { client.send(request, HttpResponse.BodyHandlers.ofByteArray()) }.getOrNull()
                ?: return null
        if (response.statusCode() != OK || response.body().size > MAX_BYTES) return null
        return response.body().also { kept[url] = it }
    }

    private companion object {
        const val MAX_KEPT = 200
        const val LOAD = 0.75f
        const val OK = 200
        const val MAX_BYTES = 512 * 1024
        val TIMEOUT: Duration = Duration.ofSeconds(5)
    }
}

/** GET /api/voice/faces/{id} — signed in (the gate), a day in the browser's cache (the address names the picture). */
fun Route.voiceFaceRoutes(faces: VoiceFaces) {
    get("/voice/faces/{id}") {
        val id = call.parameters["id"]?.takeIf { it.matches(Regex("[0-9]{15,22}")) }
        val bytes = id?.let { withContext(Dispatchers.IO) { faces.of(it) } }
        if (bytes == null) {
            call.respondError(HttpStatusCode.NotFound, "NOT_FOUND", ErrorWords.NO_PICTURE)
            return@get
        }
        call.response.header(HttpHeaders.CacheControl, "private, max-age=86400")
        call.respondBytes(bytes, ContentType.Image.PNG)
    }
}
