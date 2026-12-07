package net.barnflix.proxic.discord

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.LoggerContext
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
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
import net.barnflix.proxic.Database
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.ServerConfig
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.Accounts
import net.barnflix.proxic.auth.CSRF_COOKIE
import net.barnflix.proxic.auth.CSRF_HEADER
import net.barnflix.proxic.auth.Role
import net.barnflix.proxic.auth.SESSION_COOKIE
import net.barnflix.proxic.createUser
import net.barnflix.proxic.emailOf
import net.barnflix.proxic.module
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.slf4j.LoggerFactory
import org.testcontainers.DockerClientFactory
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import io.ktor.client.plugins.websocket.WebSockets as ClientWebSockets

/**
 * Spec 0155 Amendment 1 — Admin's Discord box, through the real server and
 * a stand-in Discord: Save connects with no restart, a new server ID
 * switches, a blank key keeps the saved one, Turn Discord off stops it and
 * hides voice; the key is never in an answer, an admin-action row or the
 * log; the settings file counts only until the box is saved; administrators
 * only; and a Save never waits on Discord.
 */
class DiscordSettingsApiTest {
    private var container: FreshDatabase? = null
    private val discord = StandInDiscord()
    private val password = "a perfectly fine passphrase"
    private val json = Json { ignoreUnknownKeys = true }
    private lateinit var appender: ListAppender<ILoggingEvent>

    /** Test keys only: what the stand-in lets in, and one it refuses. */
    private val keyOne = "test-only-bot-key-ONE.abc123"
    private val keyTwo = "test-only-bot-key-TWO.def456"
    private val otherServer = "100000000000000002"

    /** Every answer the admin was given, to look for a key in. */
    private val answers = mutableListOf<String>()

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh()
        Database.connect(config(discord.unset()))!!.use { database ->
            database.migrate()
            val accounts = Accounts(database.dataSource())
            accounts.createUser("RudeLeft", password, Role.ADMIN)
            accounts.createUser("Pat", password, Role.PLAYER)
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

    private fun config(settingsFile: DiscordConfig) =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = container!!.jdbcUrl,
            forgeWorkerJar = null,
            dataRoot = "build/test-discord-settings",
            secureCookies = false,
            sessionSecretValue = "test-only-session-secret-0123456789abcdef",
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
            discord = settingsFile,
        )

    private class Signed(
        val session: String,
        val csrf: String,
    ) {
        val cookie get() = "$SESSION_COOKIE=$session; $CSRF_COOKIE=$csrf"
    }

    private suspend fun ApplicationTestBuilder.signIn(name: String): Signed {
        val cookies =
            client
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
        body: String? = null,
        csrf: Boolean = true,
    ): HttpResponse =
        client
            .request("/api/admin/discord") {
                this.method = method
                header(HttpHeaders.Cookie, who.cookie)
                if (csrf) header(CSRF_HEADER, who.csrf)
                if (body != null) {
                    contentType(ContentType.Application.Json)
                    setBody(body)
                }
            }.also { answers += it.bodyAsText() }

    private suspend fun ApplicationTestBuilder.save(
        who: Signed,
        key: String?,
        serverId: String,
        invite: String = "",
    ): HttpResponse =
        call(
            who,
            HttpMethod.Put,
            """{"key":${key?.let { "\"$it\"" } ?: "null"},"serverId":"$serverId","inviteUrl":"$invite"}""",
        )

    /** The answer just read (each call keeps its body in [answers]). */
    private fun HttpResponse.read(): JsonObject = json.parseToJsonElement(answers.last()).jsonObject

    private fun JsonObject.state(): String =
        this["status"]!!
            .jsonObject["state"]!!
            .jsonPrimitive.content

    private suspend fun ApplicationTestBuilder.stateBecomes(
        admin: Signed,
        state: String,
    ): JsonObject {
        val until = System.nanoTime() + 10_000_000_000
        while (true) {
            val view = call(admin, HttpMethod.Get).read()
            if (view.state() == state) return view
            check(System.nanoTime() < until) { "never $state: $view" }
            delay(100)
        }
    }

    private suspend fun DefaultClientWebSocketSession.voiceWhere(test: (JsonObject) -> Boolean): JsonObject? =
        withTimeoutOrNull(10_000) {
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

    /** Reads VOICE messages until none comes for a second; the last one read, if any. */
    private suspend fun DefaultClientWebSocketSession.drain(): JsonObject? {
        var last: JsonObject? = null
        while (true) {
            val frame = withTimeoutOrNull(1_000) { incoming.receive() } ?: return last
            val message =
                (frame as? Frame.Text)?.let {
                    runCatching {
                        json
                            .parseToJsonElement(
                                it.readText(),
                            ).jsonObject
                    }.getOrNull()
                }
                    ?: continue
            if (message["type"]?.jsonPrimitive?.content == "VOICE") last = message["voice"]!!.jsonObject
        }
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

    private fun actionRows(): List<String> =
        Database.connect(config(discord.unset()))!!.use { database ->
            database.dataSource().connection.use { connection ->
                connection.createStatement().use { statement ->
                    statement
                        .executeQuery(
                            "SELECT action, target, coalesce(detail, '') FROM admin_action " +
                                "WHERE target = 'discord' ORDER BY at, action",
                        ).use { rows ->
                            buildList {
                                while (rows.next()) {
                                    add(
                                        "${rows.getString(1)} ${rows.getString(2)} ${rows.getString(3)}",
                                    )
                                }
                            }
                        }
                }
            }
        }

    @Test
    fun `Save connects without a restart, a new server ID switches, a blank key keeps, and Turn off hides voice`() =
        testApplication {
            application { module(config(discord.unset())) }
            val client = createClient { install(ClientWebSockets) }
            val admin = signIn("RudeLeft")
            discord.acceptKey = keyOne

            val before = call(admin, HttpMethod.Get).read()
            assertEquals("NONE", before["source"]!!.jsonPrimitive.content)
            assertEquals("NOT_SET_UP", before.state())
            assertFalse(before["keySaved"]!!.jsonPrimitive.boolean)
            assertTrue(discord.calls.isEmpty(), "nothing runs before the box is saved")

            client.webSocket("/ws/user", { header(HttpHeaders.Cookie, admin.cookie) }) {
                // Save: on within seconds, no restart.
                val saved = save(admin, keyOne, discord.guildId, "https://discord.gg/proxic")
                assertEquals(HttpStatusCode.OK, saved.status, answers.last())
                assertTrue(saved.read()["keySaved"]!!.jsonPrimitive.boolean)
                assertEquals("ADMIN", saved.read()["source"]!!.jsonPrimitive.content)
                val on = voiceWhere { it["available"]!!.jsonPrimitive.boolean }
                assertTrue(on != null, "the Voice Chat box came without a restart")
                assertEquals("https://discord.gg/proxic", on!!["inviteUrl"]!!.jsonPrimitive.content)
                stateBecomes(admin, "CONNECTED")
                assertTrue(discord.calls.all { it.auth == "Bot $keyOne" }, "the saved key is the one used")

                // A new server ID, key left blank: the old one stops, the new one runs with the kept key.
                discord.guildId = otherServer
                discord.channels.clear()
                val firstCalls = discord.calls.size
                assertEquals(HttpStatusCode.OK, save(admin, null, otherServer).status, answers.last())
                stateBecomes(admin, "CONNECTED")
                val later = discord.calls.drop(firstCalls)
                assertTrue(later.any { it.path == "/guilds/$otherServer/channels" }, later.toString())
                assertTrue(later.all { it.auth == "Bot $keyOne" }, "a blank key keeps the saved one: $later")
                assertTrue(discord.named(DiscordVoice.LOBBY_NAME).isNotEmpty(), "Lobby made in the new server")
                eventually("only one live connection (the old one stopped)") { discord.liveConnections == 1 }

                // A new key replaces it: this one Discord refuses, and the box says so in words.
                assertEquals(HttpStatusCode.OK, save(admin, keyTwo, otherServer).status, answers.last())
                val problem = stateBecomes(admin, "PROBLEM")
                val detail =
                    problem["status"]!!
                        .jsonObject["detail"]!!
                        .jsonPrimitive.content
                assertTrue(detail.contains("refused the bot's key"), detail)
                assertTrue(discord.calls.last().auth == "Bot $keyTwo", "the new key replaced the old")

                // Turn off: voice hides on every page, nothing runs.
                discord.acceptKey = keyTwo
                assertEquals(HttpStatusCode.OK, save(admin, null, otherServer).status)
                voiceWhere { it["available"]!!.jsonPrimitive.boolean }!!
                // Everything sent so far read first, so the "gone" below is the Turn off's own.
                val settled = drain()
                assertTrue(settled == null || settled["available"]!!.jsonPrimitive.boolean, "still on: $settled")
                val off = call(admin, HttpMethod.Delete)
                assertEquals(HttpStatusCode.OK, off.status, answers.last())
                assertEquals("NOT_SET_UP", off.read().state())
                assertFalse(off.read()["keySaved"]!!.jsonPrimitive.boolean)
                assertEquals("", off.read()["serverId"]!!.jsonPrimitive.content)
                assertTrue(voiceWhere { !it["available"]!!.jsonPrimitive.boolean } != null, "the box went")
                eventually("the live connection closed") { discord.liveConnections == 0 }
                // Leftover channels stay in Discord.
                assertTrue(discord.named(DiscordVoice.LOBBY_NAME).isNotEmpty())
                val quiet = discord.calls.size
                client.post("/api/rooms") {
                    header(HttpHeaders.Cookie, admin.cookie)
                    header(CSRF_HEADER, admin.csrf)
                    contentType(ContentType.Application.Json)
                    setBody("""{"name":"After Off"}""")
                }
                delay(1_500)
                assertEquals(quiet, discord.calls.size, "turned off: no call to Discord")
            }

            // The key never left the server: not in an answer, an action row, or the log.
            for (key in listOf(keyOne, keyTwo)) {
                assertTrue(answers.none { it.contains(key) }, "an answer carried the key")
                assertTrue(actionRows().none { it.contains(key) }, "an action row carried the key")
                assertTrue(appender.list.none { it.formattedMessage.contains(key) }, "the log carried the key")
                assertTrue(
                    appender.list.none { e -> e.throwableProxy?.message?.contains(key) == true },
                    "a logged error carried the key",
                )
            }
            assertEquals(
                listOf(
                    "DISCORD_SETTINGS_SAVED discord key replaced",
                    "DISCORD_SETTINGS_SAVED discord key kept",
                    "DISCORD_SETTINGS_SAVED discord key replaced",
                    "DISCORD_SETTINGS_SAVED discord key kept",
                    "DISCORD_TURNED_OFF discord ",
                ),
                actionRows(),
            )
        }

    @Test
    fun `wrong settings are refused in plain words, and only an administrator may see or change them`() =
        testApplication {
            application { module(config(discord.unset())) }
            val admin = signIn("RudeLeft")
            val player = signIn("Pat")

            for (method in listOf(HttpMethod.Get, HttpMethod.Put, HttpMethod.Delete)) {
                val refused = call(player, method, """{"key":"$keyOne","serverId":"${discord.guildId}"}""")
                assertEquals(HttpStatusCode.Forbidden, refused.status, "$method by a player")
            }
            val noCsrf =
                call(admin, HttpMethod.Put, """{"key":"$keyOne","serverId":"${discord.guildId}"}""", csrf = false)
            assertFalse(noCsrf.status.value in 200..299, "a change needs the CSRF header")

            fun HttpResponse.detail() =
                json
                    .parseToJsonElement(answers.last())
                    .jsonObject["detail"]!!
                    .jsonPrimitive.content

            val cases =
                listOf(
                    Triple(keyOne, "12345", "17 to 20 digits"),
                    Triple(keyOne, "my server", "17 to 20 digits"),
                    Triple(keyOne, "123456789012345678901", "17 to 20 digits"),
                    Triple(keyOne, "", "Fill in the server ID"),
                    Triple("two words", discord.guildId, "doesn't look like a bot key"),
                    Triple(null, discord.guildId, "Paste the bot's key"),
                )
            for ((key, server, words) in cases) {
                val answer = save(admin, key, server)
                assertEquals(HttpStatusCode.UnprocessableEntity, answer.status, "$key / $server")
                assertTrue(answer.detail().contains(words), answer.detail())
                assertFalse(answer.detail().contains(keyOne), "the key is never in an error")
            }
            for (invite in listOf("https://example.com/x", "http://discord.gg/abc", "discord.gg/abc")) {
                val answer = save(admin, keyOne, discord.guildId, invite)
                assertEquals(HttpStatusCode.UnprocessableEntity, answer.status, invite)
                assertTrue(answer.detail().contains("https://discord.gg/"), answer.detail())
            }
            for (invite in listOf("https://discord.gg/AbCdEf", "https://discord.com/invite/AbCdEf")) {
                assertEquals(HttpStatusCode.OK, save(admin, keyOne, discord.guildId, invite).status, invite)
            }
        }

    @Test
    fun `the settings file works until the box is saved, and once saved, even off, the box wins`() {
        // A settings file with the stand-in's key and server ID.
        testApplication {
            application { module(config(discord.config())) }
            val admin = signIn("RudeLeft")
            val view = stateBecomes(admin, "CONNECTED")
            assertEquals("SERVER", view["source"]!!.jsonPrimitive.content)
            assertTrue(view["keySaved"]!!.jsonPrimitive.boolean, "the settings file's key counts as saved")
            assertEquals(discord.guildId, view["serverId"]!!.jsonPrimitive.content)
            assertTrue(answers.none { it.contains("stand-in-bot") })

            // Saved with the key left blank: the settings file's key is kept, now the box's.
            assertEquals(HttpStatusCode.OK, save(admin, null, discord.guildId, "https://discord.gg/kept").status)
            assertEquals("ADMIN", stateBecomes(admin, "CONNECTED")["source"]!!.jsonPrimitive.content)
            assertEquals(HttpStatusCode.OK, call(admin, HttpMethod.Delete).status)
        }
        // A restart: the settings file still has its key, but the box was turned off, and it wins.
        val callsBefore = discord.calls.size
        testApplication {
            application { module(config(discord.config())) }
            val admin = signIn("RudeLeft")
            val view = call(admin, HttpMethod.Get).read()
            assertEquals("NOT_SET_UP", view.state())
            assertEquals("NONE", view["source"]!!.jsonPrimitive.content)
            delay(1_000)
            assertEquals(callsBefore, discord.calls.size, "off after a restart: no call to Discord")
        }
    }

    @Test
    fun `while the email switch holds back V045 and every later one, the settings file counts and the box refuses`() {
        val held = TestPostgres.fresh(migrated = false)
        try {
            val source =
                org.postgresql.ds.PGSimpleDataSource().apply {
                    setURL(held.jdbcUrl)
                    user = held.username
                    password = held.password
                }
            org.flywaydb.core.Flyway
                .configure()
                .dataSource(source)
                .locations("classpath:db/migration")
                .target(
                    org.flywaydb.core.api.MigrationVersion
                        .fromVersion(net.barnflix.proxic.auth.EmailSwitch.PREPARE),
                ).load()
                .migrate()
            val settings = DiscordSettings(source, "test-only-session-secret-0123456789abcdef", discord.config())
            assertEquals(discord.guildId, settings.current().serverId, "the settings file's")
            assertFalse(settings.current().inBox)
            val refused = settings.save(DiscordSettingsInput(keyOne, discord.guildId), java.util.UUID.randomUUID())
            assertTrue(refused is DiscordSave.Refused && refused.detail.contains("email sign-in"), refused.toString())
            assertTrue(settings.turnOff(java.util.UUID.randomUUID()) is DiscordSave.Refused)
            assertEquals("SERVER", settings.view(DiscordStatusView("CONNECTED")).source)
        } finally {
            held.stop()
        }
    }

    @Test
    fun `a Save and Turn off answer at once while Discord hangs`() =
        testApplication {
            application { module(config(discord.unset())) }
            val admin = signIn("RudeLeft")
            assertEquals(HttpStatusCode.OK, save(admin, keyOne, discord.guildId).status)
            stateBecomes(admin, "CONNECTED")
            discord.hangMillis = 30_000
            for (step in 1..3) {
                val started = System.nanoTime()
                val answer = if (step == 3) call(admin, HttpMethod.Delete) else save(admin, null, discord.guildId)
                val took = (System.nanoTime() - started) / 1_000_000
                assertEquals(HttpStatusCode.OK, answer.status)
                assertTrue(took < 2_000, "step $step took $took ms")
            }
            discord.hangMillis = 0
        }
}
