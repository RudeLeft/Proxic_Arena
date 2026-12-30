package net.barnflix.proxic.discord

import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.Application
import io.ktor.server.application.install
import io.ktor.server.engine.EmbeddedServer
import io.ktor.server.engine.embeddedServer
import io.ktor.server.netty.Netty
import io.ktor.server.netty.NettyApplicationEngine
import io.ktor.server.request.httpMethod
import io.ktor.server.request.path
import io.ktor.server.request.receiveText
import io.ktor.server.response.respondBytes
import io.ktor.server.response.respondText
import io.ktor.server.routing.get
import io.ktor.server.routing.route
import io.ktor.server.routing.routing
import io.ktor.server.websocket.webSocket
import io.ktor.websocket.CloseReason
import io.ktor.websocket.DefaultWebSocketSession
import io.ktor.websocket.Frame
import io.ktor.websocket.close
import io.ktor.websocket.readText
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.atomic.AtomicLong
import io.ktor.server.websocket.WebSockets as ServerWebSockets

/**
 * A stand-in Discord on a real port: the REST calls the tables
 * make, the live connection (Hello, Identify, Ready, Guild Create, voice
 * updates, heartbeats) and the picture server. The real Discord is never
 * called by a test. It keeps the server's channels and who is in voice, and
 * every call it was given, and can be told to fail.
 */
class StandInDiscord : AutoCloseable {
    data class Channel(
        val id: String,
        val type: Int,
        val name: String,
        val parentId: String?,
    )

    data class Call(
        val method: String,
        val path: String,
        val body: String,
        /** The Authorization header it came with (a test key, never a real one). */
        val auth: String? = null,
    )

    /** The one server this Discord has; another ID's channels are a 404 (a test of a changed server ID sets it). */
    @Volatile var guildId = "100000000000000001"

    /** Only this bot key is let in while set (401 and gateway close 4004 otherwise); any key when null. */
    @Volatile var acceptKey: String? = null
    private val ids = AtomicLong(200000000000000000)
    val channels = ConcurrentHashMap<String, Channel>()

    /** user id -> channel id, for everybody in voice. */
    val voice = ConcurrentHashMap<String, String>()
    private val names = ConcurrentHashMap<String, String>()
    val calls: MutableList<Call> = CopyOnWriteArrayList()
    private val sockets = CopyOnWriteArrayList<DefaultWebSocketSession>()

    /**
     * One order for every connection, as Discord's gateway is one ordered
     * stream: a change and its event, and a connection's READY and GUILD_CREATE
     * (with the snapshot it is built from), happen under this lock. Before, a
     * join on the test's thread could slip its VOICE_STATE_UPDATE in between
     * the GUILD_CREATE snapshot being taken and sent; the bot then read the
     * update, then a GUILD_CREATE without that user, which replaces its list,
     * and never saw them (the DiscordVoiceTest flake, CI 50321711551 and
     * 51641672111).
     */
    private val order = Any()
    val identifies = AtomicLong()

    /** Every REST call answers this status (500, 401...) while set. */
    @Volatile var failWith: Int? = null

    /** POST channels answers this status while set (the category limit, say). */
    @Volatile var failCreatesWith: Int? = null

    /** Every REST call is rate limited for this many seconds while set. */
    @Volatile var rateLimitSeconds: Double? = null

    /** Every REST call takes this long to answer. */
    @Volatile var hangMillis: Long = 0

    /** The live connection refuses everybody while set. */
    @Volatile var gatewayDown = false

    /** The live connection opens, and then nothing is said on it, while set. */
    @Volatile var gatewaySilent = false

    /** Somebody who authorized the app on Discord's page. */
    data class OAuthUser(
        val id: String,
        val name: String,
        val avatar: String? = null,
    )

    /** The bot's application; its ID is the OAuth2 client ID. */
    val applicationId = "400000000000000001"

    /** The Client Secret the token exchange takes (a test value). */
    @Volatile var clientSecret = "test-only-client-secret"

    /** Each code Discord's authorize page gave out, and who it was for. */
    val codes = ConcurrentHashMap<String, OAuthUser>()
    private val tokens = ConcurrentHashMap<String, OAuthUser>()

    /** Access tokens given out and not yet revoked. */
    val liveTokens: Int get() = tokens.size

    /** The form fields of every token exchange (to check what was sent). */
    val exchanges: MutableList<Map<String, String>> = CopyOnWriteArrayList()

    private val server: EmbeddedServer<NettyApplicationEngine, NettyApplicationEngine.Configuration> =
        embeddedServer(Netty, port = 0, host = "127.0.0.1", module = { module() }).start(wait = false)

    val port: Int =
        runBlocking {
            server.engine
                .resolvedConnectors()
                .first()
                .port
        }
    val base = "http://127.0.0.1:$port"

    fun config(invite: String? = null) =
        DiscordConfig(
            tokenValue = "stand-in-bot",
            serverId = guildId,
            inviteUrl = invite,
            apiBase = "$base/api/v10",
            cdnBase = "$base/cdn",
            standIn = true,
            authorizeUrl = "$base/oauth2/authorize",
        )

    /** No Discord settings in the settings file; the box, once saved, reaches here. */
    fun unset() =
        DiscordConfig(
            tokenValue = null,
            serverId = null,
            inviteUrl = null,
            apiBase = "$base/api/v10",
            cdnBase = "$base/cdn",
            standIn = true,
            authorizeUrl = "$base/oauth2/authorize",
        )

    fun channel(
        name: String,
        type: Int,
        parentId: String? = null,
    ): Channel = Channel(ids.incrementAndGet().toString(), type, name, parentId).also { channels[it.id] = it }

    /** Live connections now (each running Discord holds one). */
    val liveConnections: Int get() = sockets.size

    fun named(name: String): List<Channel> = channels.values.filter { it.name == name }

    /** Somebody joins (or moves to) a voice channel, as their Discord client would. */
    fun join(
        userId: String,
        name: String,
        channelId: String?,
    ) {
        synchronized(order) {
            names[userId] = name
            if (channelId == null) voice.remove(userId) else voice[userId] = channelId
            broadcast("VOICE_STATE_UPDATE", voiceState(userId, channelId))
        }
    }

    /** Ends every live connection (a network blip, Discord restarting). */
    fun dropGateway() {
        runBlocking {
            for (socket in sockets) {
                runCatching { socket.close(CloseReason(4000, "stand-in dropped it")) }
            }
        }
    }

    override fun close() {
        server.stop(0, 1_000)
    }

    private fun voiceState(
        userId: String,
        channelId: String?,
    ) = buildJsonObject {
        put("guild_id", guildId)
        put("channel_id", channelId)
        put("user_id", userId)
        put("session_id", "s-$userId")
        putJsonObject("member") {
            putJsonObject("user") {
                put("id", userId)
                put("username", names[userId] ?: "someone")
                put("global_name", names[userId])
                put("avatar", "a1b2c3")
            }
        }
    }

    private fun broadcast(
        type: String,
        d: JsonObject,
    ) {
        val text =
            buildJsonObject {
                put("op", 0)
                put("t", type)
                put("s", 1)
                put("d", d)
            }.toString()
        for (socket in sockets) socket.outgoing.trySend(Frame.Text(text))
    }

    private fun Application.module() {
        install(ServerWebSockets)
        routing {
            get("/cdn/{...}") { call.respondBytes(PNG, ContentType.Image.PNG) }
            route("/api/v10/{...}") { handle { rest() } }
            webSocket("/gateway") { gateway() }
        }
    }

    private suspend fun io.ktor.server.routing.RoutingContext.rest() {
        val method = call.request.httpMethod.value
        val path = call.request.path().removePrefix("/api/v10")
        val body = call.receiveText()
        val auth = call.request.headers["Authorization"]
        calls += Call(method, path, body, auth)
        if (hangMillis > 0) delay(hangMillis)
        if (failing()) return
        if (oauth(method, path, body, auth)) return
        acceptKey?.let { key ->
            if (auth != "Bot $key") {
                error(401, """{"message":"401: Unauthorized","code":0}""")
                return
            }
        }
        val json =
            body.takeIf { it.isNotBlank() }?.let {
                runCatching {
                    Json.parseToJsonElement(
                        it,
                    ) as? JsonObject
                }.getOrNull()
            }
        val parts = path.trim('/').split('/')
        val channelsPath = parts == listOf("guilds", guildId, "channels")
        when {
            path == "/gateway/bot" -> ok("""{"url":"ws://127.0.0.1:$port/gateway","shards":1}""")
            method == "GET" && channelsPath -> ok(channelList())
            method == "POST" && channelsPath -> create(json)
            method == "DELETE" && parts.size == 2 && parts[0] == "channels" -> delete(parts[1])
            method == "PATCH" && parts.size == 4 && parts[2] == "members" -> move(parts[3], json)
            else -> notFound()
        }
    }

    /**
     * OAuth2: the token exchange and revoke (form-urlencoded, the
     * client's ID and secret in the form) and /users/@me with the access
     * token. Answered: true.
     */
    private suspend fun io.ktor.server.routing.RoutingContext.oauth(
        method: String,
        path: String,
        body: String,
        auth: String?,
    ): Boolean {
        val form =
            body
                .split('&')
                .filter { '=' in it }
                .associate {
                    java.net.URLDecoder.decode(it.substringBefore('='), Charsets.UTF_8) to
                        java.net.URLDecoder.decode(it.substringAfter('='), Charsets.UTF_8)
                }
        val clientOk = form["client_id"] == applicationId && form["client_secret"] == clientSecret
        when {
            method == "POST" && path == "/oauth2/token" -> {
                exchange(form, clientOk)
            }

            method == "POST" && path == "/oauth2/token/revoke" -> {
                form["token"]?.let { tokens.remove(it) }
                ok("{}")
            }

            method == "GET" && path == "/applications/@me" -> {
                ok("""{"id":"$applicationId","name":"Proxic Arena"}""")
            }

            method == "GET" && path == "/users/@me" -> {
                val who = auth?.removePrefix("Bearer ")?.let { tokens[it] }
                if (who == null) {
                    error(401, """{"message":"401: Unauthorized","code":0}""")
                } else {
                    val avatar = who.avatar?.let { "\"$it\"" } ?: "null"
                    ok("""{"id":"${who.id}","username":"${who.name}","global_name":"${who.name}","avatar":$avatar}""")
                }
            }

            else -> {
                return false
            }
        }
        return true
    }

    /** A code for an access token, when the client's ID and secret are right. */
    private suspend fun io.ktor.server.routing.RoutingContext.exchange(
        form: Map<String, String>,
        clientOk: Boolean,
    ) {
        exchanges += form
        val who = form["code"]?.let { codes.remove(it) }
        if (!clientOk || form["grant_type"] != "authorization_code" || who == null) {
            error(400, """{"error":"invalid_grant"}""")
        } else {
            val token = "at-${ids.incrementAndGet()}"
            tokens[token] = who
            ok("""{"access_token":"$token","token_type":"Bearer","expires_in":604800,"scope":"identify"}""")
        }
    }

    private fun channelList(): String =
        buildJsonArray { channels.values.sortedBy { it.id }.forEach { add(it.json()) } }.toString()

    /** Rate limited or failing everything: answered, true. */
    private suspend fun io.ktor.server.routing.RoutingContext.failing(): Boolean {
        val limited = rateLimitSeconds
        val status = failWith
        when {
            limited != null -> {
                error(429, """{"message":"You are being rate limited.","retry_after":$limited,"global":false}""")
            }

            status != null -> {
                error(status, """{"message":"stand-in failure","code":0}""")
            }

            else -> {
                return false
            }
        }
        return true
    }

    private suspend fun io.ktor.server.routing.RoutingContext.error(
        status: Int,
        text: String,
    ) = call.respondText(text, ContentType.Application.Json, HttpStatusCode.fromValue(status))

    private suspend fun io.ktor.server.routing.RoutingContext.create(json: JsonObject?) {
        failCreatesWith?.let {
            error(it, """{"message":"Maximum number of channels in category reached (50)","code":50035}""")
            return
        }
        val made =
            synchronized(order) {
                channel(
                    json?.str("name").orEmpty(),
                    (json?.get("type") as? JsonPrimitive)?.intOrNull ?: 0,
                    json?.str("parent_id"),
                ).also { broadcast("CHANNEL_CREATE", it.json()) }
            }
        ok(made.json().toString(), HttpStatusCode.Created)
    }

    private suspend fun io.ktor.server.routing.RoutingContext.delete(id: String) {
        val gone =
            synchronized(order) {
                channels.remove(id)?.also { gone ->
                    for ((user, channel) in voice.entries.toList()) {
                        if (channel == gone.id) join(user, names[user] ?: "", null)
                    }
                    broadcast("CHANNEL_DELETE", gone.json())
                }
            } ?: return notFound()
        ok(gone.json().toString())
    }

    private suspend fun io.ktor.server.routing.RoutingContext.move(
        user: String,
        json: JsonObject?,
    ) {
        if (!voice.containsKey(user)) {
            error(400, """{"message":"Target user is not connected to voice.","code":40032}""")
            return
        }
        join(user, names[user] ?: "", json?.str("channel_id"))
        ok("{}")
    }

    private suspend fun io.ktor.server.routing.RoutingContext.ok(
        text: String,
        status: HttpStatusCode = HttpStatusCode.OK,
    ) = call.respondText(text, ContentType.Application.Json, status)

    private suspend fun io.ktor.server.routing.RoutingContext.notFound() =
        call.respondText(
            """{"message":"Unknown Channel","code":10003}""",
            ContentType.Application.Json,
            HttpStatusCode.NotFound,
        )

    private suspend fun DefaultWebSocketSession.gateway() {
        if (gatewayDown) {
            close(CloseReason(4000, "down"))
            return
        }
        if (gatewaySilent) awaitCancellation()
        send(Frame.Text("""{"op":10,"d":{"heartbeat_interval":1000}}"""))
        try {
            for (frame in incoming) {
                val message =
                    (frame as? Frame.Text)?.readText()?.let { Json.parseToJsonElement(it) as? JsonObject } ?: continue
                when ((message["op"] as? JsonPrimitive)?.intOrNull) {
                    1 -> {
                        send(Frame.Text("""{"op":11}"""))
                    }

                    2, 6 -> {
                        val key = acceptKey
                        val token = ((message["d"] as? JsonObject)?.get("token") as? JsonPrimitive)?.contentOrNull
                        if (key != null && token != key && token != "Bot $key") {
                            close(CloseReason(4004, "Authentication failed."))
                            return
                        }
                        identifies.incrementAndGet()
                        synchronized(order) {
                            sockets += this
                            outgoing.trySend(
                                Frame.Text(
                                    """{"op":0,"t":"READY","s":1,"d":{"session_id":"stand-in",""" +
                                        """"resume_gateway_url":"ws://127.0.0.1:$port/gateway"}}""",
                                ),
                            )
                            outgoing.trySend(Frame.Text(guildCreate()))
                        }
                    }
                }
            }
        } finally {
            // Also when it closes while an answer is on its way: that answer throws.
            sockets -= this
        }
    }

    private fun guildCreate(): String =
        buildJsonObject {
            put("op", 0)
            put("t", "GUILD_CREATE")
            put("s", 2)
            putJsonObject("d") {
                put("id", guildId)
                put("channels", buildJsonArray { channels.values.forEach { add(it.json()) } })
                put(
                    "voice_states",
                    buildJsonArray {
                        voice.forEach { (user, channel) ->
                            add(
                                buildJsonObject {
                                    put("user_id", user)
                                    put("channel_id", channel)
                                    put("session_id", "s-$user")
                                },
                            )
                        }
                    },
                )
                put(
                    "members",
                    buildJsonArray {
                        voice.keys.forEach { user ->
                            add(
                                buildJsonObject {
                                    putJsonObject("user") {
                                        put("id", user)
                                        put("username", names[user] ?: "someone")
                                        put("avatar", JsonPrimitive(null as String?))
                                    }
                                },
                            )
                        }
                    },
                )
            }
        }.toString()

    private fun Channel.json() =
        buildJsonObject {
            put("id", id)
            put("type", type)
            put("name", name)
            put("guild_id", guildId)
            put("parent_id", parentId)
        }

    private fun JsonObject.str(key: String) = (this[key] as? JsonPrimitive)?.contentOrNull

    companion object {
        /** A 1x1 PNG. */
        val PNG: ByteArray =
            java.util.Base64.getDecoder().decode(
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
            )
    }
}
