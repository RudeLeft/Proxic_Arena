package net.barnflix.proxic.discord

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonPrimitive
import java.net.http.HttpResponse
import java.time.Duration
import java.util.concurrent.ConcurrentHashMap

// Reading Discord's answers (DiscordRest): its rate-limit
// headers, a 429's wait, and an error in words for the Admin page.

private const val MILLIS = 1000
private const val MAX_MESSAGE = 200
private const val UNAUTHORIZED = 401
private const val FORBIDDEN = 403
private const val TOO_MANY = 429
private const val SERVER_ERROR = 500

/** Per route: an empty bucket (X-RateLimit-Remaining 0) is waited for before its next call. */
internal class Buckets(
    private val sleep: (Duration) -> Unit,
) {
    private val notBefore = ConcurrentHashMap<String, Long>()

    fun waitFor(route: String) {
        val wait = (notBefore[route] ?: return) - System.currentTimeMillis()
        // A long one is not slept out: Discord counts as down until then.
        if (wait > MOST_MILLIS) {
            throw DiscordFailure("Discord asked us to slow down.", down = true, retryAfter = Duration.ofMillis(wait))
        }
        if (wait > 0) sleep(Duration.ofMillis(wait))
    }

    fun remember(
        route: String,
        response: HttpResponse<String>,
    ) {
        val remaining = response.headers().firstValue("X-RateLimit-Remaining").orElse(null)
        val resetAfter =
            response
                .headers()
                .firstValue("X-RateLimit-Reset-After")
                .orElse(null)
                ?.toDoubleOrNull()
        if (remaining == "0" && resetAfter != null) {
            notBefore[route] = System.currentTimeMillis() + (resetAfter * MILLIS).toLong()
        } else {
            notBefore.remove(route)
        }
    }

    private companion object {
        const val MOST_MILLIS = 30_000L
    }
}

internal fun parseJson(text: String?): JsonElement? =
    text?.takeIf { it.isNotBlank() }?.let { runCatching { Json.parseToJsonElement(it) }.getOrNull() }

/** A 429's wait: its retry_after (seconds), else the Retry-After header, else a second. */
internal fun retryAfter(response: HttpResponse<String>): Duration {
    val seconds =
        (parseJson(response.body()) as? JsonObject)
            ?.get("retry_after")
            ?.jsonPrimitive
            ?.doubleOrNull
            ?: response
                .headers()
                .firstValue("Retry-After")
                .orElse(null)
                ?.toDoubleOrNull()
            ?: 1.0
    return Duration.ofMillis((seconds * MILLIS).toLong().coerceAtLeast(1))
}

/** In words for the Admin page: what was asked, and Discord's own message and code. Never the key. */
internal fun failure(
    method: String,
    path: String,
    response: HttpResponse<String>,
    retryAfter: Duration?,
): DiscordFailure {
    val status = response.statusCode()
    if (status == TOO_MANY) {
        return DiscordFailure("Discord is limiting how fast we call it.", down = true, retryAfter = retryAfter)
    }
    val said = parseJson(response.body()) as? JsonObject
    val message =
        said
            ?.get("message")
            ?.jsonPrimitive
            ?.contentOrNull
            ?.take(MAX_MESSAGE)
    val code = said?.get("code")?.jsonPrimitive?.intOrNull
    val what =
        when (status) {
            UNAUTHORIZED -> "Discord refused the bot's key"
            FORBIDDEN -> "The bot is missing a permission in the Discord server"
            else -> "Discord answered $status"
        }
    val detail = listOfNotNull(message, code?.let { "code $it" }).joinToString(", ")
    return DiscordFailure(
        "$what to $method $path" + (if (detail.isEmpty()) "." else ": $detail.") +
            // The key is pasted in Admin's Discord box now.
            if (status == UNAUTHORIZED) " Paste a new one." else "",
        down = status == UNAUTHORIZED || status >= SERVER_ERROR,
    )
}

internal fun JsonObject.asChannel(): DiscordChannel? {
    val id = (this["id"] as? JsonPrimitive)?.contentOrNull ?: return null
    return DiscordChannel(
        id = id,
        type = (this["type"] as? JsonPrimitive)?.intOrNull ?: return null,
        name = (this["name"] as? JsonPrimitive)?.contentOrNull.orEmpty(),
        parentId = (this["parent_id"] as? JsonPrimitive)?.contentOrNull,
    )
}
