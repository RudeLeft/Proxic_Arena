package net.barnflix.proxic.base

import ch.qos.logback.classic.LoggerContext
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.AppenderBase
import ch.qos.logback.core.ConsoleAppender
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.request
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.http.isSuccess
import io.ktor.server.routing.get
import io.ktor.server.routing.routing
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import io.ktor.utils.io.ClosedWriteChannelException
import kotlinx.serialization.json.Json
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.AdminTool
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.mail.Delivery
import net.barnflix.proxic.auth.mail.MailConfig
import net.barnflix.proxic.auth.mail.SmtpMailer
import net.barnflix.proxic.auth.signin.CSRF_COOKIE
import net.barnflix.proxic.auth.signin.CSRF_HEADER
import net.barnflix.proxic.auth.signin.SESSION_COOKIE
import net.barnflix.proxic.auth.signin.Sessions
import net.barnflix.proxic.module
import net.barnflix.proxic.report.RecentLogLines
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.slf4j.LoggerFactory
import org.testcontainers.DockerClientFactory
import java.io.File
import java.net.ServerSocket
import java.nio.file.Files
import java.util.concurrent.CopyOnWriteArrayList
import kotlin.concurrent.thread
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertTrue

/**
 * No whole email address in the server's log. The lines are
 * read as the server writes them: through logback.xml's own STDOUT encoder,
 * exceptions and all, and as a player's report would carry them.
 */
class LogAddressesTest {
    private val root get() = (LoggerFactory.getILoggerFactory() as LoggerContext).getLogger("ROOT")
    private val log = LoggerFactory.getLogger(LogAddressesTest::class.java)
    private val lines = CopyOnWriteArrayList<String>()

    /** Each event, in the bytes STDOUT writes for it. */
    private val written =
        object : AppenderBase<ILoggingEvent>() {
            override fun append(event: ILoggingEvent) {
                val stdout = root.getAppender("STDOUT") as ConsoleAppender<ILoggingEvent>
                lines += stdout.encoder.encode(event).toString(Charsets.UTF_8)
            }
        }
    private var container: FreshDatabase? = null

    @BeforeTest
    fun watch() {
        written.start()
        root.addAppender(written)
    }

    @AfterTest
    fun unwatch() {
        root.detachAppender(written)
        container?.stop()
    }

    private fun assertHidden(vararg addresses: String) {
        for (address in addresses) {
            val encoded = address.replace("@", "%40")
            val found = lines.filter { it.contains(address, ignoreCase = true) || it.contains(encoded, true) }
            assertEquals(emptyList(), found, "a whole address in the log")
        }
    }

    @Test
    fun `an address is hidden wherever it stands, and nothing else is touched`() {
        val shown =
            mapOf(
                "account=pat@example.com role=PLAYER" to "account=p***@example.com role=PLAYER",
                "to=<Pat.Smith+mtg@mail.example.co.uk>," to "to=<P***@mail.example.co.uk>,",
                "Key (email)=(pat@example.com) already exists." to "Key (email)=(p***@example.com) already exists.",
                "{\"email\":\"o'brien@example.com\"}" to "{\"email\":\"o***@example.com\"}",
                "/confirm?email=pat%40example.com&x=1" to "/confirm?email=p***@example.com&x=1",
                "mailto:pat@example.com;sam@example.com" to "mailto:p***@example.com;s***@example.com",
                "zoë@exämple.com and user%tag@example.com" to "z***@exämple.com and u***@example.com",
                "p***@example.com" to "p***@example.com",
                // Not addresses.
                "Session@1f2e3d, @Serializable, 5 @ 3.2" to "Session@1f2e3d, @Serializable, 5 @ 3.2",
                "jdbc:postgresql://postgres:5432/proxic" to "jdbc:postgresql://postgres:5432/proxic",
                "100%40 done" to "100%40 done",
            )
        for ((text, hidden) in shown) assertEquals(hidden, hideAddresses(text))
        // One long line costs one pass, and no stack (a million letters overflowed it).
        for (part in listOf("a", "%", "a.", "a-", "@", "%40", "a@")) {
            val long = part.repeat(300_000) + "@"
            assertEquals(long, hideAddresses(long))
            assertEquals("x***@example.com", hideAddresses("x" + "a".repeat(300_000) + "@example.com"))
        }
        assertEquals("a***@a" + ".a".repeat(300_000), hideAddresses("a@a" + ".a".repeat(300_000)))
    }

    @Test
    fun `whatever was typed as an email shows its first letter at most`() {
        assertEquals("p***@example.com", hiddenAccount(" pat@example.com "))
        assertEquals("p***", hiddenAccount("pat@example"))
        assertEquals("p***", hiddenAccount("pat"))
        assertEquals("m***", hiddenAccount("my real passphrase, typed in the wrong box"))
        assertEquals("a***@example.com", hiddenAccount("a b\nauth event=LOGIN_SUCCESS c@example.com"))
        assertEquals("***", hiddenAccount(""))
    }

    /** The mail library names the address a mail server refused; PostgreSQL the one two accounts would share. */
    @Test
    fun `an exception that names an address is written with it hidden, stack trace included`() {
        val refusal = "550 5.1.1 <pat@example.com>: no such user here"
        val why = IllegalStateException("outer sam@example.com", jakarta.mail.SendFailedException(refusal))
        log.errorCoded("INTERNAL_ERROR", "unhandled error", why)
        log.warnCoded("EMAIL_NOT_SENT", "not sent: {}", why.cause.toString())
        assertHidden("pat@example.com", "sam@example.com")
        assertTrue(lines.any { "550 5.1.1 <p***@example.com>: no such user here" in it && "at " in it }, "$lines")
    }

    /** A visitor who closes the page in the middle of a download is no fault of the server's. */
    @Test
    fun `only the server's own faults are logged as errors`() =
        testApplication {
            application {
                module(ServerConfig("0.0.0.0", 0, null, null, "build/test-data"))
                routing {
                    get("/api/left") { throw ClosedWriteChannelException(null) }
                    get("/api/broken") { error("a real fault") }
                }
            }
            client.get("/api/left")
            assertTrue(lines.any { "the visitor left" in it }, "$lines")
            assertEquals(emptyList(), lines.filter { " ERROR " in it })
            assertEquals(HttpStatusCode.InternalServerError, client.get("/api/broken").status)
            assertTrue(lines.any { " ERROR " in it && "a real fault" in it }, "$lines")
        }

    @Test
    fun `an error nothing caught goes through the log too`() {
        val before = Thread.getDefaultUncaughtExceptionHandler()
        logStrayFailures()
        try {
            thread(name = "stray") { error("for pat@example.com") }.join()
        } finally {
            Thread.setDefaultUncaughtExceptionHandler(before)
        }
        assertTrue(lines.any { "thread stray ended" in it && "for p***@example.com" in it }, "$lines")
        assertHidden("pat@example.com")
        assertTrue(File("src/main/kotlin/net/barnflix/proxic/Application.kt").readText().contains("logStrayFailures()"))
    }

    @Test
    fun `a mail server that refuses the address puts nothing whole in the log`() {
        ServerSocket(0, 1, java.net.InetAddress.getByName("127.0.0.1")).use { listening ->
            thread(isDaemon = true) {
                listening.accept().use { socket ->
                    val out = socket.getOutputStream()
                    val say = { text: String -> out.write("$text\r\n".toByteArray()).also { out.flush() } }
                    say("220 ready")
                    socket.getInputStream().bufferedReader().forEachLine { line ->
                        when {
                            line.startsWith("EHLO") -> say("502 no")
                            line.startsWith("RCPT") -> say("550 5.1.1 ${line.substringAfter(':')} no such user")
                            line.startsWith("QUIT") -> say("221 bye")
                            else -> say("250 ok")
                        }
                    }
                }
            }
            // This stand-in has no TLS, which Arena insists on: a failure either way.
            val config = MailConfig("127.0.0.1", listening.localPort, null, null, "arena@example.com", "starttls")
            val sent = SmtpMailer({ config }, log).send("pat@example.com", "s", "t", "<p>h</p>", emptyList())
            assertIs<Delivery.Failed>(sent)
        }
        assertTrue(lines.any { "email to example.com not sent" in it }, "$lines")
        assertHidden("pat@example.com", "arena@example.com")
    }

    // --- every flow that handles an address, through the real server ---

    private val password = "a perfectly fine passphrase"
    private val mailDir = Files.createTempDirectory("log-mail").toFile()

    private fun config() =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = container!!.jdbcUrl,
            forgeWorkerJar = null,
            dataRoot = Files.createTempDirectory("log-data").toString(),
            secureCookies = false,
            sessionSecretValue = "test-only-session-secret-0123456789abcdef",
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
            testMailDir = mailDir.path,
        )

    private class Signed(
        val token: String,
        val csrf: String,
    )

    private fun HttpResponse.cookie(name: String) =
        headers
            .getAll(HttpHeaders.SetCookie)!!
            .first { it.startsWith("$name=") }
            .substringAfter("=")
            .substringBefore(";")

    private suspend fun ApplicationTestBuilder.call(
        who: Signed?,
        method: String,
        path: String,
        body: String? = null,
        /** Null: any success. */
        expect: HttpStatusCode? = null,
    ): HttpResponse {
        val answer =
            client.request(path) {
                this.method = HttpMethod.parse(method)
                if (who != null) {
                    header(HttpHeaders.Cookie, "$SESSION_COOKIE=${who.token}; $CSRF_COOKIE=${who.csrf}")
                    header(CSRF_HEADER, who.csrf)
                }
                if (body != null) {
                    contentType(ContentType.Application.Json)
                    setBody(body)
                }
            }
        val right = if (expect == null) answer.status.isSuccess() else answer.status == expect
        assertTrue(right, "$method $path: ${answer.status} ${answer.bodyAsText()}")
        return answer
    }

    private suspend fun ApplicationTestBuilder.signIn(
        email: String,
        with: String = password,
    ): Signed {
        val answer = call(null, "POST", "/api/auth/login", """{"email":"$email","password":"$with"}""")
        return Signed(answer.cookie(SESSION_COOKIE), answer.cookie(CSRF_COOKIE))
    }

    /** The code after "#" in the newest email to [to] with a [page] link. */
    private fun mailedCode(
        to: String,
        page: String,
    ): String {
        val mail =
            mailDir
                .listFiles()
                .orEmpty()
                .sortedBy(File::getName)
                .map { it.readText() }
                .last { it.startsWith("To: $to") && "/$page#" in it }
        return Regex("/$page#([A-Za-z0-9_-]+)").find(mail)!!.groupValues[1]
    }

    /** The accounts, the host's own tool, and an address the database itself names. */
    private fun byTheCommandLine(config: ServerConfig) {
        Database.connect(config)!!.use { database ->
            val accounts = Accounts(database.dataSource())
            accounts.createUser("owner@example.com", password, Role.ADMIN, "RudeLeft")
            val pat = accounts.createUser("pat@example.com", password, Role.PLAYER, "Pat")
            // The command-line tool.
            val tool = AdminTool(accounts, Sessions(database.dataSource()), database.dataSource(), { null })
            for (run in listOf(
                listOf("list"),
                listOf("set-email", "pat@example.com", "pat.two@example.com"),
                listOf("disable", "pat.two@example.com"),
                listOf("enable", "pat.two@example.com"),
                listOf("revoke-sessions", "pat.two@example.com"),
                listOf("revoke-sessions", "nobody@example.com"),
            )) {
                tool.runSafely(run)
            }
            // An address taken by somebody between the check and the save.
            val twice =
                runCatching {
                    database.dataSource().connection.use { c ->
                        c.createStatement().use {
                            it.executeUpdate(
                                "UPDATE app_user SET email = 'owner@example.com' WHERE user_id = '${pat.userId}'",
                            )
                        }
                    }
                }.exceptionOrNull()
            assertTrue(twice?.message.orEmpty().contains("owner@example.com"), "the database does name it: $twice")
            log.errorCoded("INTERNAL_ERROR", "unhandled error", twice!!)
        }
    }

    @Test
    fun `every flow that handles an address leaves no whole one in the log, and Admin still shows it`() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh()
        val config = config()
        byTheCommandLine(config)
        testApplication {
            application { module(config) }
            val api = "/api/auth"
            // Signing in: right, wrong, unknown, half an address, and too often.
            val owner = signIn("Owner@Example.com")
            // The Email tab: settings saved.
            val settings =
                """{"host":"mail.example.com","port":587,"security":"starttls","username":"arena@example.com",""" +
                    """"password":"x","from":"Proxic Arena <arena@example.com>"}"""
            call(owner, "PUT", "/api/admin/email", settings)
            val no = HttpStatusCode.Unauthorized
            for (typed in listOf("pat.two@example.com", "stranger@example.com", "half@example")) {
                call(null, "POST", "$api/login", """{"email":"$typed","password":"wrong"}""", no)
            }
            repeat(THROTTLED_AFTER) {
                client.request("$api/login") {
                    method = HttpMethod.Post
                    contentType(ContentType.Application.Json)
                    setBody("""{"email":"target@example.com","password":"wrong"}""")
                }
            }
            // An invitation: made, sent again, joined; and one cancelled.
            val made = HttpStatusCode.Created
            val invites = "/api/admin/invites"
            call(owner, "POST", invites, """{"email":"sam@example.com","role":"PLAYER"}""", made)
            val code = mailedCode("sam@example.com", "join")
            call(null, "POST", "$api/join/peek", """{"token":"$code"}""")
            val joining = """{"token":"$code","displayName":"Sam","password":"$password"}"""
            call(null, "POST", "$api/join", joining, made)
            call(owner, "POST", invites, """{"email":"kim@example.com","role":"PLAYER"}""", made)
            val list = call(owner, "GET", invites).bodyAsText()
            val kim = Regex("\"inviteId\":\"([^\"]+)\",\"email\":\"kim@example.com\"").find(list)!!.groupValues[1]
            call(owner, "POST", "$invites/$kim/resend")
            val again = call(owner, "GET", invites).bodyAsText()
            val kim2 = Regex("\"inviteId\":\"([^\"]+)\",\"email\":\"kim@example.com\"").find(again)!!.groupValues[1]
            call(owner, "POST", "$invites/$kim2/cancel")
            // A player's own change of address, confirmed from the new one; a password changed.
            val sam = signIn("sam@example.com")
            val moving = """{"email":"sam.new@example.com","currentPassword":"$password"}"""
            call(sam, "POST", "$api/email", moving)
            val confirm = mailedCode("sam.new@example.com", "confirm-email")
            call(null, "POST", "$api/email/confirm", """{"token":"$confirm"}""")
            val newPassword = """{"currentPassword":"$password","newPassword":"another fine passphrase"}"""
            call(sam, "POST", "$api/password", newPassword)
            // Admin: an account made, renamed, moved, made an administrator, disabled; a reset sent and used.
            val accounts = "/api/admin/accounts"
            val lee = """{"email":"lee@example.com","displayName":"Lee","password":"$password","role":"PLAYER"}"""
            call(owner, "POST", accounts, lee, made)
            val id =
                Database.connect(config)!!.use {
                    Accounts(it.dataSource()).findByEmail("lee@example.com")!!.userId
                }
            call(owner, "PUT", "$accounts/$id/display-name", """{"displayName":"Leigh"}""")
            call(owner, "PUT", "$accounts/$id/email", """{"email":"leigh@example.com"}""")
            call(owner, "PUT", "$accounts/$id/role", """{"role":"ADMIN"}""")
            call(owner, "POST", "$accounts/$id/password-reset")
            val reset = mailedCode("leigh@example.com", "reset")
            call(null, "POST", "$api/reset/peek", """{"token":"$reset"}""")
            call(null, "POST", "$api/reset", """{"token":"$reset","password":"a third fine passphrase"}""")
            call(owner, "POST", "$accounts/$id/sign-out")
            call(owner, "PUT", "$accounts/$id/status", """{"status":"DISABLED"}""")
            // The Email tab: a test sent.
            call(owner, "POST", "/api/admin/email/test", """{"to":"try@example.com"}""")
            // An address in a web address, as a wrong client may send it.
            client.request("/api/nothing?email=url%40example.com") { method = HttpMethod.Get }

            // Admin keeps the whole address: Sign-ins, with the ones that failed, and the accounts.
            val signIns = call(owner, "GET", "/api/admin/sign-ins").bodyAsText()
            for (whole in listOf("owner@example.com", "stranger@example.com", "(not an email)")) {
                assertTrue(whole in signIns, "Admin, Sign-ins shows $whole: $signIns")
            }
            assertTrue("leigh@example.com" in call(owner, "GET", accounts).bodyAsText())
        }

        val text = lines.joinToString("")
        for (event in listOf(
            "LOGIN_SUCCESS",
            "LOGIN_FAILURE",
            "LOGIN_THROTTLED",
            "USER_CREATED",
            "USER_DISABLED",
            "EMAIL_CHANGED",
            "PASSWORD_CHANGED",
            "ROLE_CHANGED",
            "admin action=INVITE_SENT",
            "admin action=INVITE_RESENT",
            "admin action=PASSWORD_RESET_SENT",
            "admin action=EMAIL_CHANGED",
        )) {
            assertTrue(event in text, "the flow was run: $event")
        }
        assertEquals(emptyList(), WHOLE.findAll(text).map { it.value }.toList(), "whole addresses in the log")
        assertTrue("account=o***@example.com" in text, "still one person's lines")
        assertTrue("half@example" !in text, "half an address is not shown either")
    }

    @Test
    fun `a player's report carries its lines with addresses hidden`() {
        val player = "player-of-log-addresses-test"
        LogContext.withFields(LogContext.PLAYER_ID to player) {
            log.warn("to pat@example.com", IllegalStateException("sam@example.com"))
        }
        val kept = RecentLogLines.about(null, player, 0)
        assertEquals(1, kept.size)
        assertTrue("to p***@example.com" in kept[0] && "s***@example.com" in kept[0], kept[0])
    }

    private companion object {
        const val THROTTLED_AFTER = 12

        /** Anything that still reads as an address, less the hidden form (its name ends "***"). */
        val WHOLE = Regex("[A-Za-z0-9._+-]+(?:@|%40)[A-Za-z0-9-]+\\.[A-Za-z0-9.-]+")
    }
}
