package net.barnflix.proxic.discord

import io.ktor.client.plugins.websocket.DefaultClientWebSocketSession
import io.ktor.client.plugins.websocket.webSocket
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.client.statement.readRawBytes
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import io.ktor.websocket.Frame
import io.ktor.websocket.readText
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.signin.CSRF_COOKIE
import net.barnflix.proxic.auth.signin.CSRF_HEADER
import net.barnflix.proxic.auth.signin.SESSION_COOKIE
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.emailOf
import net.barnflix.proxic.module
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import io.ktor.client.plugins.websocket.WebSockets as ClientWebSockets

/**
 * Spec 0155 through the real server (TEST-010): opening a room through the
 * room route makes its channel and every lobby page is told (VOICE), closing
 * it takes the table off every page; and with Discord not answering at all, opening and
 * closing rooms takes no longer than without it.
 */
class DiscordLobbyTest {
    private var container: FreshDatabase? = null
    private val discord = StandInDiscord()
    private val password = "a perfectly fine passphrase"
    private val json = Json { ignoreUnknownKeys = true }

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh()
        Database.connect(config())!!.use { database ->
            database.migrate()
            Accounts(database.dataSource()).createUser("RudeLeft", password, Role.PLAYER)
        }
    }

    @AfterTest
    fun stop() {
        discord.close()
        container?.stop()
    }

    private fun config() =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = container!!.jdbcUrl,
            forgeWorkerJar = null,
            dataRoot = "build/test-discord",
            secureCookies = false,
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
            discord = discord.config(invite = "https://discord.gg/proxic"),
        )

    private class Signed(
        val session: String,
        val csrf: String,
    ) {
        val cookie get() = "$SESSION_COOKIE=$session; $CSRF_COOKIE=$csrf"
    }

    private suspend fun ApplicationTestBuilder.signIn(): Signed {
        val cookies =
            client
                .post("/api/auth/login") {
                    contentType(ContentType.Application.Json)
                    setBody("""{"email":"${emailOf("RudeLeft")}","password":"$password"}""")
                }.headers
                .getAll(HttpHeaders.SetCookie)!!

        fun cookie(name: String) = cookies.first { it.startsWith("$name=") }.substringAfter("=").substringBefore(";")
        return Signed(cookie(SESSION_COOKIE), cookie(CSRF_COOKIE))
    }

    private suspend fun ApplicationTestBuilder.openRoom(
        who: Signed,
        name: String,
    ): Pair<String, Long> {
        val started = System.nanoTime()
        val response =
            client.post("/api/rooms") {
                header(HttpHeaders.Cookie, who.cookie)
                header(CSRF_HEADER, who.csrf)
                contentType(ContentType.Application.Json)
                setBody("""{"name":"$name"}""")
            }
        val took = (System.nanoTime() - started) / 1_000_000
        assertEquals(201, response.status.value, response.bodyAsText())
        val roomId =
            json
                .parseToJsonElement(response.bodyAsText())
                .jsonObject["room"]!!
                .jsonObject["roomId"]!!
                .jsonPrimitive.content
        return roomId to took
    }

    private suspend fun ApplicationTestBuilder.closeRoom(
        who: Signed,
        roomId: String,
    ): Long {
        val started = System.nanoTime()
        val response =
            client.post("/api/rooms/$roomId/close") {
                header(HttpHeaders.Cookie, who.cookie)
                header(CSRF_HEADER, who.csrf)
            }
        assertEquals(200, response.status.value, response.bodyAsText())
        return (System.nanoTime() - started) / 1_000_000
    }

    /** VOICE messages until one passes [test]. */
    private suspend fun DefaultClientWebSocketSession.voiceWhere(
        within: Long = 15_000,
        test: (JsonObject) -> Boolean,
    ): JsonObject? =
        withTimeoutOrNull(within) {
            while (true) {
                val frame = incoming.receive() as? Frame.Text ?: continue
                val message =
                    runCatching { json.parseToJsonElement(frame.readText()).jsonObject }.getOrNull() ?: continue
                if (message["type"]?.jsonPrimitive?.content != "VOICE") continue
                val voice = message["voice"]!!.jsonObject
                if (test(voice)) return@withTimeoutOrNull voice
            }
            @Suppress("UNREACHABLE_CODE")
            null
        }

    @Test
    fun `opening a room through the room route makes its channel, and every lobby page is told`() =
        testApplication {
            application { module(config()) }
            val client = createClient { install(ClientWebSockets) }
            val me = signIn()
            client.webSocket("/ws/user", { header(HttpHeaders.Cookie, me.cookie) }) {
                val ready = voiceWhere { it["available"]!!.jsonPrimitive.boolean }!!
                assertEquals("https://discord.gg/proxic", ready["inviteUrl"]!!.jsonPrimitive.content)
                val lobby = discord.named(DiscordVoice.LOBBY_NAME).single()
                assertEquals(
                    "https://discord.com/channels/${discord.guildId}/${lobby.id}",
                    ready["lobbyUrl"]!!.jsonPrimitive.content,
                )

                val (roomId, _) = openRoom(me, "Kitchen Table")
                // Within 5 seconds: the room route's nudge, not the 15-second sweep.
                val told =
                    voiceWhere(within = 5_000) { voice ->
                        voice["tables"]!!.jsonArray.any {
                            it.jsonObject["roomId"]!!.jsonPrimitive.content ==
                                roomId
                        }
                    }
                assertTrue(told != null, "the room's channel reached the page")
                val channel = discord.named("Kitchen Table").single()
                val url =
                    told!!["tables"]!!
                        .jsonArray
                        .single()
                        .jsonObject["url"]!!
                        .jsonPrimitive.content
                assertEquals("https://discord.com/channels/${discord.guildId}/${channel.id}", url)

                // Somebody in Lobby voice: on the list, with a picture this server serves.
                discord.join("300000000000000031", "cory_mtg", lobby.id)
                val listed = voiceWhere { it["people"]!!.jsonArray.isNotEmpty() }!!
                val face =
                    listed["people"]!!
                        .jsonArray
                        .single()
                        .jsonObject["face"]!!
                        .jsonPrimitive.content
                val picture = client.get(face) { header(HttpHeaders.Cookie, me.cookie) }
                assertEquals(200, picture.status.value)
                assertTrue(picture.readRawBytes().contentEquals(StandInDiscord.PNG))
                // ...and only signed in.
                assertEquals(401, client.get(face).status.value)

                // Ten more at once: the last list a page is told is the newest
                // (two sends racing once left a page on "9 in voice" of 11).
                for (i in 32..41) discord.join("3000000000000000$i", "player$i", lobby.id)
                var last: JsonObject? = null
                withTimeoutOrNull(3_000) {
                    while (true) {
                        val frame = incoming.receive() as? Frame.Text ?: continue
                        val message = runCatching { json.parseToJsonElement(frame.readText()).jsonObject }.getOrNull()
                        if (message?.get("type")?.jsonPrimitive?.content ==
                            "VOICE"
                        ) {
                            last = message["voice"]!!.jsonObject
                        }
                    }
                }
                assertEquals(11, last!!["people"]!!.jsonArray.size, last.toString())
                for (i in 32..41) discord.join("3000000000000000$i", "player$i", null)

                closeRoom(me, roomId)
                voiceWhere { it["tables"]!!.jsonArray.isEmpty() }!!
                // Spec 0156 Amendment 1: the host's Close room deletes the
                // channel at once (the pass it asks for), not after the minute
                // other closes keep. Ten seconds is well inside that minute.
                val until = System.nanoTime() + 10_000_000_000
                while (discord.channels.containsKey(channel.id)) {
                    check(System.nanoTime() < until) { "the closed room's channel was kept" }
                    kotlinx.coroutines.delay(50)
                }
            }
        }

    @Test
    fun `with Discord not answering, rooms open and close as fast as ever`() =
        testApplication {
            application { module(config()) }
            val me = signIn()
            // Warm the routes up once, then let Discord stop answering.
            val (first, _) = openRoom(me, "Warm Up")
            closeRoom(me, first)
            discord.hangMillis = 30_000
            discord.failWith = 500
            val (roomId, opened) = openRoom(me, "Friday Night")
            val closed = closeRoom(me, roomId)
            assertTrue(opened < 2_000, "opening took $opened ms")
            assertTrue(closed < 2_000, "closing took $closed ms")
            assertFalse(discord.channels.values.any { it.name == "Friday Night" })
        }
}
