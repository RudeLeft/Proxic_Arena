package net.barnflix.proxic.discord

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.LoggerContext
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import io.ktor.client.HttpClient
import io.ktor.client.plugins.websocket.DefaultClientWebSocketSession
import io.ktor.client.plugins.websocket.webSocket
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.request
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import io.ktor.websocket.Frame
import io.ktor.websocket.readText
import kotlinx.coroutines.delay
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.boolean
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
import net.barnflix.proxic.base.FailingDataSource
import net.barnflix.proxic.createUser
import net.barnflix.proxic.emailOf
import net.barnflix.proxic.findByName
import net.barnflix.proxic.module
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.slf4j.LoggerFactory
import org.testcontainers.DockerClientFactory
import java.net.URI
import java.net.URLDecoder
import java.sql.Connection
import javax.sql.DataSource
import kotlin.concurrent.thread
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertSame
import kotlin.test.assertTrue
import io.ktor.client.plugins.websocket.WebSockets as ClientWebSockets

/**
 * Linking a Discord account, through the real server and a stand-in Discord:
 * Admin's box keeps the Client Secret sealed and shows the redirect address;
 * Link Discord asks only for `identify`, its state is single-use and tied to
 * the session, the code exchange sends the client ID and secret and keeps no
 * token; one Discord account per Arena account; nobody moves without their
 * own click, and a click moves only the clicker, only out of Lobby or a
 * table's channel; leaving a room moves a linked player in its channel to
 * Lobby at once; unlink deletes the link. The secret is in no answer, action
 * row or log line.
 */
class DiscordLinkTest {
    private var container: FreshDatabase? = null
    private val discord = StandInDiscord()
    private val password = "a perfectly fine passphrase"
    private val json = Json { ignoreUnknownKeys = true }
    private lateinit var appender: ListAppender<ILoggingEvent>
    private val answers = mutableListOf<String>()

    /** Redirects not followed: the test reads where Discord's return sends the player. */
    private lateinit var http: HttpClient

    private fun ApplicationTestBuilder.useClient() {
        http =
            createClient {
                followRedirects = false
                install(ClientWebSockets)
            }
    }

    private val pat = StandInDiscord.OAuthUser("300000000000000001", "pat_plays", "a1b2c3")
    private val sam = StandInDiscord.OAuthUser("300000000000000002", "sam_d")
    private val origin = "https://arena.example.test"

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh()
        Database.connect(config())!!.use { database ->
            database.migrate()
            val accounts = Accounts(database.dataSource())
            accounts.createUser("RudeLeft", password, Role.ADMIN)
            accounts.createUser("Pat", password, Role.PLAYER)
            accounts.createUser("Sam", password, Role.PLAYER)
        }
        appender = ListAppender<ILoggingEvent>().also { it.start() }
        (LoggerFactory.getILoggerFactory() as LoggerContext).getLogger("ROOT").apply {
            level = Level.INFO
            addAppender(appender)
        }
    }

    @AfterTest
    fun stop() {
        if (::appender.isInitialized) {
            (LoggerFactory.getILoggerFactory() as LoggerContext).getLogger("ROOT").detachAppender(appender)
        }
        discord.close()
        container?.stop()
    }

    private fun config() =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = container!!.jdbcUrl,
            forgeWorkerJar = null,
            dataRoot = "build/test-discord-link",
            secureCookies = false,
            publicOrigin = origin,
            sessionSecretValue = "test-only-session-secret-0123456789abcdef",
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
            discord = discord.unset(),
        )

    private class Signed(
        val session: String,
        val csrf: String,
    ) {
        val cookie get() = "$SESSION_COOKIE=$session; $CSRF_COOKIE=$csrf"
    }

    private suspend fun ApplicationTestBuilder.signIn(name: String): Signed {
        val cookies =
            http
                .post("/api/auth/login") {
                    contentType(ContentType.Application.Json)
                    setBody("""{"email":"${emailOf(name)}","password":"$password"}""")
                }.headers
                .getAll(HttpHeaders.SetCookie)!!

        fun cookie(n: String) = cookies.first { it.startsWith("$n=") }.substringAfter("=").substringBefore(";")
        return Signed(cookie(SESSION_COOKIE), cookie(CSRF_COOKIE))
    }

    private suspend fun ApplicationTestBuilder.call(
        who: Signed,
        method: HttpMethod,
        path: String,
        body: String? = null,
    ): HttpResponse =
        http
            .request(path) {
                this.method = method
                header(HttpHeaders.Cookie, who.cookie)
                header(CSRF_HEADER, who.csrf)
                if (body != null) {
                    contentType(ContentType.Application.Json)
                    setBody(body)
                }
            }.also { answers += it.bodyAsText() }

    private fun settingsWithSecret() =
        """{"key":"test-only-bot-key","serverId":"${discord.guildId}","clientSecret":"${discord.clientSecret}"}"""

    private fun read(): JsonObject = json.parseToJsonElement(answers.last()).jsonObject

    private fun JsonObject.text(key: String) = this[key]!!.jsonPrimitive.content

    /** Discord's authorize page, as the player's browser would go through it: the redirect's query. */
    private suspend fun ApplicationTestBuilder.linkAs(
        who: Signed,
        user: StandInDiscord.OAuthUser,
    ): String {
        assertEquals(HttpStatusCode.OK, call(who, HttpMethod.Post, "/api/voice/link").status, answers.last())
        val url = URI(read().text("url"))
        val query =
            url.rawQuery.split('&').associate {
                it.substringBefore('=') to
                    URLDecoder.decode(it.substringAfter('='), Charsets.UTF_8)
            }
        val code = "code-${user.id}-${System.nanoTime()}"
        discord.codes[code] = user
        val back = call(who, HttpMethod.Get, "$LINK_BACK_PATH?code=$code&state=${query["state"]}")
        assertEquals(HttpStatusCode.Found, back.status)
        return back.headers[HttpHeaders.Location]!!
    }

    private suspend fun ApplicationTestBuilder.openRoom(
        who: Signed,
        name: String,
    ): String {
        val response = call(who, HttpMethod.Post, "/api/rooms", """{"name":"$name"}""")
        assertEquals(201, response.status.value, answers.last())
        return read()["room"]!!.jsonObject.text("roomId")
    }

    private suspend fun ApplicationTestBuilder.move(who: Signed): String {
        assertEquals(HttpStatusCode.OK, call(who, HttpMethod.Post, "/api/voice/move").status, answers.last())
        return read().text("result")
    }

    /** The next VOICE_YOU on this page that passes [test]. */
    private suspend fun DefaultClientWebSocketSession.youWhere(test: (JsonObject) -> Boolean): JsonObject? =
        withTimeoutOrNull(10_000) {
            var found: JsonObject? = null
            while (found == null) {
                val frame = incoming.receive() as? Frame.Text ?: continue
                val message =
                    runCatching { json.parseToJsonElement(frame.readText()).jsonObject }.getOrNull() ?: continue
                if (message["type"]?.jsonPrimitive?.content != "VOICE_YOU") continue
                val you = message["you"]!!.jsonObject
                if (test(you)) found = you
            }
            found
        }

    private fun patches(user: String) =
        discord.calls.filter {
            it.method == "PATCH" &&
                it.path.endsWith("/members/$user")
        }

    private fun eventually(
        what: String,
        test: () -> Boolean,
    ) {
        val until = System.nanoTime() + 10_000_000_000
        while (!test()) {
            check(System.nanoTime() < until) { "never: $what" }
            Thread.sleep(50)
        }
    }

    private suspend fun ApplicationTestBuilder.connected(admin: Signed) {
        val until = System.nanoTime() + 10_000_000_000
        while (true) {
            call(admin, HttpMethod.Get, "/api/admin/discord")
            if (read()["status"]!!.jsonObject.text("state") == "CONNECTED") return
            check(System.nanoTime() < until) { "never connected: ${answers.last()}" }
            delay(100)
        }
    }

    @Test
    fun `the Client Secret is sealed, the redirect address shown, and Link Discord only with it`() =
        testApplication {
            application { module(config()) }
            useClient()
            val admin = signIn("RudeLeft")
            val player = signIn("Pat")

            // Discord on, no secret: no Link Discord.
            val bot = """"key":"test-only-bot-key","serverId":"${discord.guildId}""""
            assertEquals(HttpStatusCode.OK, call(admin, HttpMethod.Put, "/api/admin/discord", "{$bot}").status)
            connected(admin)
            assertFalse(read()["secretSaved"]!!.jsonPrimitive.boolean)
            assertEquals("$origin/api/voice/link/back", read().text("redirectUrl"))
            call(player, HttpMethod.Get, "/api/voice/link")
            assertFalse(read()["available"]!!.jsonPrimitive.boolean, "no secret: no button")
            assertEquals(HttpStatusCode.Conflict, call(player, HttpMethod.Post, "/api/voice/link").status)

            // A secret with a space is refused in words; a good one is kept, and a blank keeps it.
            val bad = call(admin, HttpMethod.Put, "/api/admin/discord", """{$bot,"clientSecret":"two words"}""")
            assertEquals(HttpStatusCode.UnprocessableEntity, bad.status)
            assertTrue(read().text("detail").contains("Client Secret"))
            val secret = discord.clientSecret
            call(admin, HttpMethod.Put, "/api/admin/discord", """{$bot,"clientSecret":"$secret"}""")
            assertTrue(read()["secretSaved"]!!.jsonPrimitive.boolean)
            call(admin, HttpMethod.Put, "/api/admin/discord", """{"key":null,"serverId":"${discord.guildId}"}""")
            assertTrue(read()["secretSaved"]!!.jsonPrimitive.boolean, "a blank secret keeps the saved one")
            connected(admin)
            call(player, HttpMethod.Get, "/api/voice/link")
            assertTrue(read()["available"]!!.jsonPrimitive.boolean)
            assertFalse(read()["linked"]!!.jsonPrimitive.boolean)

            // The authorize address: identify only, the bot's app as the client, the redirect address.
            call(player, HttpMethod.Post, "/api/voice/link")
            val url = URI(read().text("url"))
            assertEquals("${discord.base}/oauth2/authorize", "${url.scheme}://${url.authority}${url.path}")
            val query =
                url.rawQuery.split('&').associate {
                    it.substringBefore('=') to
                        URLDecoder.decode(it.substringAfter('='), Charsets.UTF_8)
                }
            assertEquals("identify", query["scope"], "never email")
            assertEquals("code", query["response_type"])
            assertEquals(discord.applicationId, query["client_id"])
            assertEquals("$origin/api/voice/link/back", query["redirect_uri"])
            assertTrue(query["state"]!!.length >= 40)

            // Turn off empties the secret too.
            call(admin, HttpMethod.Delete, "/api/admin/discord")
            assertFalse(read()["secretSaved"]!!.jsonPrimitive.boolean)

            // The secret is in no answer, no action row and no log line.
            assertTrue(answers.none { it.contains(secret) }, "an answer carried the secret")
            assertTrue(appender.list.none { it.formattedMessage.contains(secret) }, "the log carried the secret")
            Database.connect(config())!!.use { database ->
                database.dataSource().connection.use { c ->
                    c.createStatement().executeQuery("SELECT coalesce(detail,'') FROM admin_action").use { rows ->
                        val details = buildList { while (rows.next()) add(rows.getString(1)) }
                        assertTrue(details.none { it.contains(secret) }, details.toString())
                        assertTrue(details.contains("key replaced, client secret replaced"), details.toString())
                    }
                }
            }
        }

    @Test
    fun `linking keeps only the Discord account, once, for the session that asked, one account each`() =
        testApplication {
            application { module(config()) }
            useClient()
            val admin = signIn("RudeLeft")
            val player = signIn("Pat")
            val otherTab = signIn("Pat")
            val sam = signIn("Sam")
            call(
                admin,
                HttpMethod.Put,
                "/api/admin/discord",
                settingsWithSecret(),
            )
            connected(admin)

            // Cancelled on Discord's page: nothing linked.
            call(player, HttpMethod.Post, "/api/voice/link")
            val cancelState = URI(read().text("url")).rawQuery.substringAfter("state=").substringBefore('&')
            val cancelled = call(player, HttpMethod.Get, "$LINK_BACK_PATH?error=access_denied&state=$cancelState")
            assertEquals("/account?discord=cancelled", cancelled.headers[HttpHeaders.Location])

            // A state started in one session does not finish in another, and works once.
            call(player, HttpMethod.Post, "/api/voice/link")
            val state = URI(read().text("url")).rawQuery.substringAfter("state=").substringBefore('&')
            discord.codes["c-other"] = pat
            val elsewhere = call(otherTab, HttpMethod.Get, "$LINK_BACK_PATH?code=c-other&state=$state")
            assertEquals("/account?discord=expired", elsewhere.headers[HttpHeaders.Location])
            val again = call(player, HttpMethod.Get, "$LINK_BACK_PATH?code=c-other&state=$state")
            assertEquals("/account?discord=expired", again.headers[HttpHeaders.Location], "single use")
            call(player, HttpMethod.Get, "/api/voice/link")
            assertFalse(read()["linked"]!!.jsonPrimitive.boolean)

            // Linked: the code exchanged with the client's ID and secret; the token revoked, not kept.
            assertEquals("/account?discord=linked", linkAs(player, pat))
            val exchange = discord.exchanges.last()
            assertEquals("authorization_code", exchange["grant_type"])
            assertEquals(discord.applicationId, exchange["client_id"])
            assertEquals("$origin/api/voice/link/back", exchange["redirect_uri"])
            assertEquals(0, discord.liveTokens, "the access token was revoked")
            call(player, HttpMethod.Get, "/api/voice/link")
            assertTrue(read()["linked"]!!.jsonPrimitive.boolean)
            assertEquals("pat_plays", read().text("name"))
            val face = read().text("face")
            assertTrue(face.startsWith("/api/voice/link/face"), face)
            assertEquals(HttpStatusCode.OK, call(player, HttpMethod.Get, "/api/voice/link/face").status)
            Database.connect(config())!!.use { database ->
                database.dataSource().connection.use { c ->
                    c.createStatement().executeQuery("SELECT * FROM discord_link").use { rows ->
                        val columns = (1..rows.metaData.columnCount).map { rows.metaData.getColumnName(it) }
                        assertEquals(
                            listOf("user_id", "discord_user_id", "discord_name", "discord_avatar", "linked_at"),
                            columns,
                            "no token column",
                        )
                        assertTrue(rows.next())
                        assertEquals(pat.id, rows.getString("discord_user_id"))
                    }
                }
            }

            // Sam's page knows nothing of Pat's link; Sam cannot link the same Discord account.
            call(sam, HttpMethod.Get, "/api/voice/link")
            assertFalse(read()["linked"]!!.jsonPrimitive.boolean)
            assertNull(read()["name"]?.takeIf { it.toString() != "null" })
            assertEquals("/account?discord=taken", linkAs(sam, pat))

            // Unlink: the row is gone.
            call(player, HttpMethod.Delete, "/api/voice/link")
            assertFalse(read()["linked"]!!.jsonPrimitive.boolean)
            assertEquals("/account?discord=linked", linkAs(sam, pat), "free again once unlinked")
        }

    @Test
    fun `a link made while the links are being read is not lost, and a failed read is not taken for none`() {
        Database.connect(config())!!.use { database ->
            val source = database.dataSource()
            val userId = Accounts(source).findByName("Pat")!!.userId
            var linking: Thread? = null
            lateinit var links: DiscordLinks
            // The first list is read, and before it is kept the link comes: all the way in, or up to its wait.
            val between =
                object : DataSource by source {
                    override fun getConnection(): Connection {
                        val real = source.connection
                        return object : Connection by real {
                            override fun close() {
                                real.close()
                                if (linking != null) return
                                linking = thread(start = false) { links.link(DiscordLink(userId, pat.id, "pat", null)) }
                                linking.start()
                                while (linking.isAlive && linking.state != Thread.State.BLOCKED) Thread.onSpinWait()
                            }
                        }
                    }
                }
            links = DiscordLinks(between)
            links.all()
            linking!!.join()
            assertEquals(mapOf(pat.id to userId), links.all())

            assertFailsWith<FailingDataSource.Broke> {
                DiscordLinks(FailingDataSource(source, "FROM discord_link")).all()
            }
        }
    }

    @Test
    fun `settings that cannot be read leave the running Discord on`() {
        Database.connect(config())!!.use { database ->
            val away = FailingDataSource(database.dataSource(), "FROM discord_settings")
            away.failing = false
            val log = LoggerFactory.getLogger(DiscordLinkTest::class.java)
            val settings = DiscordSettings(away, "test-only-session-secret-0123456789abcdef", discord.config())
            val switch = DiscordSwitch(settings, { DiscordVoice(it, { emptyList() }, log) }, log, {})
            switch.start()
            try {
                val running = switch.current!!
                eventually("up") { running.gateway.live }
                away.failing = true
                assertFailsWith<FailingDataSource.Broke> { switch.start() }
                assertSame(running, switch.current)
                assertTrue(running.gateway.live)
            } finally {
                switch.stop()
            }
        }
    }

    @Test
    fun `nobody moves unclicked, a click moves only the clicker and only from Lobby or a table, leaving is Lobby`() =
        testApplication {
            application { module(config()) }
            useClient()
            val admin = signIn("RudeLeft")
            val player = signIn("Pat")
            val sam = signIn("Sam")
            call(
                admin,
                HttpMethod.Put,
                "/api/admin/discord",
                settingsWithSecret(),
            )
            connected(admin)
            linkAs(player, pat)
            linkAs(sam, this@DiscordLinkTest.sam)
            val lobby = discord.named(DiscordVoice.LOBBY_NAME).single()
            val music = discord.channel("Music", DiscordRest.VOICE)

            http.webSocket("/ws/user", { header(HttpHeaders.Cookie, player.cookie) }) {
                // Linked, not in voice: told so, and a click moves nobody.
                assertTrue(youWhere { it.text("where") == "NONE" && it["linked"]!!.jsonPrimitive.boolean } != null)
                assertEquals("FAILED", move(player), "not in a room")
                val roomId = openRoom(player, "Pat's Table")
                eventually("the room's channel") { discord.named("Pat's Table").isNotEmpty() }
                val table = discord.named("Pat's Table").single()
                delay(500)
                assertEquals("NOT_IN_VOICE", move(player))

                // In a music channel: told OTHER, and a click never pulls them out.
                discord.join(pat.id, pat.name, music.id)
                assertTrue(youWhere { it.text("where") == "OTHER" } != null)
                assertEquals("ELSEWHERE", move(player))
                assertTrue(patches(pat.id).isEmpty(), "never moved from another channel")

                // In Lobby, with Sam (linked) there too: nothing moves until Pat clicks.
                discord.join(pat.id, pat.name, lobby.id)
                discord.join(this@DiscordLinkTest.sam.id, this@DiscordLinkTest.sam.name, lobby.id)
                assertTrue(youWhere { it.text("where") == "LOBBY" } != null)
                delay(1_500)
                assertTrue(patches(pat.id).isEmpty(), "no move without the click")
                assertEquals(lobby.id, discord.voice[pat.id])

                // Pat clicks: Pat (only) is moved into the table, and told so.
                assertEquals("MOVED", move(player))
                assertEquals(table.id, discord.voice[pat.id])
                val inTable = youWhere { it.text("where") == "TABLE" }!!
                assertEquals(roomId, inTable.text("roomId"))
                assertEquals(lobby.id, discord.voice[this@DiscordLinkTest.sam.id], "Sam was not moved")
                assertTrue(patches(this@DiscordLinkTest.sam.id).isEmpty())
                assertEquals("ALREADY", move(player))

                // Sam (in no room) clicking moves nobody.
                assertEquals("FAILED", move(sam))
                assertTrue(patches(this@DiscordLinkTest.sam.id).isEmpty())

                // Pat, the host, closes the room (their way out): to Lobby at once, not after the minute.
                // ("Everyone at once") Sam, in the table's voice too, goes with them,
                // and the channel is deleted then, not a minute later.
                discord.join(this@DiscordLinkTest.sam.id, this@DiscordLinkTest.sam.name, table.id)
                eventually("Sam in the table") { discord.voice[this@DiscordLinkTest.sam.id] == table.id }
                val left = System.nanoTime()
                assertEquals(HttpStatusCode.OK, call(player, HttpMethod.Post, "/api/rooms/$roomId/close").status)
                eventually("Pat back in Lobby") { discord.voice[pat.id] == lobby.id }
                eventually("Sam back in Lobby") { discord.voice[this@DiscordLinkTest.sam.id] == lobby.id }
                eventually("the table's channel deleted") { discord.named("Pat's Table").isEmpty() }
                assertTrue((System.nanoTime() - left) / 1_000_000 < 10_000)

                // Somebody in another channel leaving their room stays where they are.
                val second = openRoom(player, "Pat's Second")
                eventually("the second channel") { discord.named("Pat's Second").isNotEmpty() }
                discord.join(pat.id, pat.name, music.id)
                assertTrue(youWhere { it.text("where") == "OTHER" } != null)
                val before = patches(pat.id).size
                call(player, HttpMethod.Post, "/api/rooms/$second/leave")
                delay(1_500)
                assertEquals(before, patches(pat.id).size)
                assertEquals(music.id, discord.voice[pat.id])

                // Unlinked: told, and a click moves nobody.
                call(player, HttpMethod.Delete, "/api/voice/link")
                assertTrue(youWhere { !it["linked"]!!.jsonPrimitive.boolean } != null)
            }
        }
}
