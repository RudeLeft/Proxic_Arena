package net.barnflix.proxic.discord

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import net.barnflix.proxic.start.BuildInfo
import java.io.IOException
import java.net.URI
import java.net.URLEncoder
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.time.Duration

// Spec 0155 — the few Discord API calls the tables need, over the JDK's own
// HTTP client (no library). Checked against Discord's documentation on
// 2026-12-05 (the spec's As built lists the pages):
//
// - GET    /guilds/{guild}/channels          the server's channels (VIEW_CHANNEL)
// - POST   /guilds/{guild}/channels          a voice channel or category (MANAGE_CHANNELS)
// - DELETE /channels/{channel}               delete one (MANAGE_CHANNELS); 404 = already gone
// - PATCH  /guilds/{guild}/members/{user}    channel_id moves someone in voice
//                                            (MOVE_MEMBERS, and CONNECT to the target)
// - GET    /gateway/bot                      where the live connection is
//
// Rate limits are never hard-coded (Discord says not to): a 429's
// retry_after is waited out when short and otherwise handed back, and a
// bucket the headers say is empty is waited for before its next call
// (DiscordAnswers.kt). Every call runs on the Discord threads (DiscordVoice),
// never on a room's or a game's: waiting here holds up nothing a player does.

/** A channel as the tables need it. */
data class DiscordChannel(
    val id: String,
    /** 2 voice, 4 category. */
    val type: Int,
    val name: String,
    val parentId: String?,
)

/** What a call came to when it did not work. */
class DiscordFailure(
    message: String,
    /** No answer, a server error, a refused key or a long rate limit: Discord counts as down. */
    val down: Boolean,
    /** How long Discord asked us to wait, when it said. */
    val retryAfter: Duration? = null,
) : Exception(message)

class DiscordRest(
    private val config: DiscordConfig,
    private val client: HttpClient = defaultClient(),
    /** Sleeps on the Discord thread; a test replaces it. */
    private val sleep: (Duration) -> Unit = { Thread.sleep(it.toMillis()) },
) {
    private val buckets = Buckets(sleep)

    fun gatewayUrl(): String =
        call("GET", "/gateway/bot", null).jsonObject["url"]?.jsonPrimitive?.contentOrNull
            ?: throw DiscordFailure("Discord gave no live-connection address.", down = true)

    fun channels(): List<DiscordChannel> =
        (call("GET", "/guilds/${config.guildId}/channels", null) as? JsonArray)
            .orEmpty()
            .mapNotNull { (it as? JsonObject)?.asChannel() }

    fun createVoice(
        name: String,
        parentId: String?,
    ): DiscordChannel = create(name, VOICE, parentId)

    fun createCategory(name: String): DiscordChannel = create(name, CATEGORY, null)

    /** Deleted, or already gone. */
    fun delete(channelId: String) {
        call("DELETE", "/channels/$channelId", null, gone = true)
    }

    /** Moves someone in voice into [channelId]; nothing when they have left voice since. */
    fun move(
        userId: String,
        channelId: String,
    ) {
        call(
            "PATCH",
            "/guilds/${config.guildId}/members/$userId",
            buildJsonObject { put("channel_id", channelId) },
            gone = true,
        )
    }

    private fun create(
        name: String,
        type: Int,
        parentId: String?,
    ): DiscordChannel =
        call(
            "POST",
            "/guilds/${config.guildId}/channels",
            buildJsonObject {
                put("name", name)
                put("type", type)
                parentId?.let { put("parent_id", it) }
            },
        ).jsonObject.asChannel()
            ?: throw DiscordFailure("Discord did not say which channel it made.", down = false)

    /**
     * One call. [gone] true: a 404 (or the 400 Discord gives a move of
     * somebody no longer in voice) is a success, the thing being already
     * done. A short rate limit is waited out and tried once more.
     */
    private fun call(
        method: String,
        path: String,
        body: JsonObject?,
        gone: Boolean = false,
    ): JsonElement {
        val route = "$method ${path.substringBeforeLast('/')}"
        var attempt = 0
        while (true) {
            buckets.waitFor(route)
            val response = send(method, path, body)
            buckets.remember(route, response)
            val status = response.statusCode()
            if (status in OK) return parseJson(response.body()) ?: JsonObject(emptyMap())
            if (gone && alreadyDone(method, status)) return JsonObject(emptyMap())
            val after = if (status == TOO_MANY) retryAfter(response) else null
            attempt += 1
            if (after == null || attempt >= ATTEMPTS || after > SHORT_WAIT) {
                throw failure(method, path.replace(config.guildId, "{server}"), response, after)
            }
            sleep(after)
        }
    }

    /** A delete of a channel already gone, or a move of somebody no longer in voice. */
    private fun alreadyDone(
        method: String,
        status: Int,
    ): Boolean = status == NOT_FOUND || (method == "PATCH" && status == BAD_REQUEST)

    private fun send(
        method: String,
        path: String,
        body: JsonObject?,
    ): HttpResponse<String> {
        val request =
            HttpRequest
                .newBuilder(URI.create(config.apiBase + path))
                .timeout(TIMEOUT)
                .header("Authorization", "Bot ${config.token()}")
                .header("User-Agent", USER_AGENT)
                .header("X-Audit-Log-Reason", URLEncoder.encode("Proxic Arena tables", Charsets.UTF_8))
                .apply {
                    if (body == null) {
                        method(method, HttpRequest.BodyPublishers.noBody())
                    } else {
                        header("Content-Type", "application/json")
                        method(method, HttpRequest.BodyPublishers.ofString(body.toString()))
                    }
                }.build()
        return try {
            client.send(request, HttpResponse.BodyHandlers.ofString())
        } catch (failure: IOException) {
            throw DiscordFailure("Discord did not answer. The Arena tries again by itself.", down = true)
                .apply { initCause(failure) }
        } catch (failure: InterruptedException) {
            Thread.currentThread().interrupt()
            throw DiscordFailure("Stopped while calling Discord.", down = true).apply { initCause(failure) }
        }
    }

    companion object {
        const val VOICE = 2
        const val CATEGORY = 4
        private const val ATTEMPTS = 2
        private val OK = 200..299
        private const val BAD_REQUEST = 400
        private const val NOT_FOUND = 404
        private const val TOO_MANY = 429
        private val SHORT_WAIT: Duration = Duration.ofSeconds(5)
        private val TIMEOUT: Duration = Duration.ofSeconds(10)

        /** Discord asks for `DiscordBot ($url, $version)`. */
        val USER_AGENT = "DiscordBot (https://github.com/rudeleft/proxic_arena, ${BuildInfo.PROXIC_VERSION})"

        /**
         * HTTP/1.1: the JDK client otherwise offers an "Upgrade: h2c" on a
         * plain-http address, which a stand-in Discord took for a WebSocket.
         * Discord's own API answers HTTP/1.1 as well as HTTP/2.
         */
        fun defaultClient(): HttpClient =
            HttpClient
                .newBuilder()
                .version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(TIMEOUT)
                .build()
    }
}
