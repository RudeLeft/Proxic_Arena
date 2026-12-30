package net.barnflix.proxic.setup

import com.sun.net.httpserver.HttpServer
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.json.Json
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
import net.barnflix.proxic.module
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assertions.assertTimeoutPreemptively
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.io.File
import java.net.InetSocketAddress
import java.time.Duration
import kotlin.io.path.createTempDirectory
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** A new install over HTTP: its first account, its address, and that no other server has any of it. */
class SetupTest {
    private var container: FreshDatabase? = null
    private val folder = createTempDirectory("setup").toFile()
    private val codeFile = File(folder, "setup-code")
    private val password = "a perfectly fine passphrase"

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh()
        database { it.migrate() }
        codeFile.writeText("K7QM-4XPD-92HT\n")
    }

    @AfterTest
    fun stop() {
        container?.stop()
        folder.deleteRecursively()
    }

    private fun <T> database(block: (Database) -> T): T = Database.connect(config())!!.use(block)

    private fun config(home: Boolean = true) =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = container!!.jdbcUrl,
            forgeWorkerJar = null,
            dataRoot = File(folder, "data").path,
            homeInstall = home,
            setupCodeFile = codeFile.path,
            sessionSecretValue = "test-only-session-secret-0123456789abcdef",
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
        )

    private suspend fun ApplicationTestBuilder.setUp(
        code: String = "K7QM-4XPD-92HT",
        email: String = "you@example.com",
        name: String = "RudeLeft",
        host: String = "192.168.1.20:8765",
        claims: String? = null,
    ): HttpResponse =
        client.post("/api/setup") {
            claims?.let { header("CF-Connecting-IP", it) }
            header(HttpHeaders.Host, host)
            header(HttpHeaders.Origin, "http://$host")
            contentType(ContentType.Application.Json)
            setBody("""{"code":"$code","email":"$email","displayName":"$name","password":"$password"}""")
        }

    private suspend fun ApplicationTestBuilder.goesTo(
        path: String,
        host: String = "192.168.1.20:8765",
    ): String? =
        createClient { followRedirects = false }
            .get(path) { header(HttpHeaders.Host, host) }
            .headers[HttpHeaders.Location]

    private fun HttpResponse.cookie(name: String): String =
        headers
            .getAll(HttpHeaders.SetCookie)!!
            .first { it.startsWith("$name=") }
            .substringAfter("=")
            .substringBefore(";")

    private suspend fun HttpResponse.word(key: String) =
        Json
            .parseToJsonElement(bodyAsText())
            .jsonObject[key]!!
            .jsonPrimitive.content

    @Test
    fun `every page leads to setup until the first account, and never after`() =
        testApplication {
            application { module(config()) }
            assertEquals("/setup", goesTo("/"))
            assertEquals("/setup", goesTo("/login"))
            assertNull(goesTo("/setup"))

            // However it is typed: small letters, spaces for dashes.
            val made = setUp(code = " k7qm 4xpd 92ht ")
            assertEquals(HttpStatusCode.Created, made.status, made.bodyAsText())
            assertEquals("ADMIN", database { Accounts(it.dataSource()).findByEmail("you@example.com")!!.role.name })
            assertFalse(codeFile.exists(), "the code is gone with its use")
            assertFalse(
                made.headers.getAll(HttpHeaders.SetCookie)!!.any { "Secure" in it },
                "a browser drops a Secure cookie sent over plain http",
            )

            assertEquals("/", goesTo("/setup"))
            assertNull(goesTo("/login"))
            assertEquals(HttpStatusCode.Gone, setUp(email = "sam@example.com", name = "Sam").status)
        }

    @Test
    fun `guessing is slowed, whatever address it claims, and never keeps the right code out`() =
        testApplication {
            application { module(config()) }
            val answers = (1..60).map { setUp(code = "AAAA-AAAA-%04d".format(it), claims = "203.0.113.$it") }
            assertEquals(HttpStatusCode.UnprocessableEntity, answers.first().status)
            assertEquals("WRONG_SETUP_CODE", answers.first().word("errorCode"))
            assertEquals(HttpStatusCode.TooManyRequests, answers.last().status)
            assertNull(database { Accounts(it.dataSource()).findByEmail("you@example.com") })
            assertEquals(HttpStatusCode.Created, setUp().status)
        }

    @Test
    fun `an empty or short code file is no code`() =
        testApplication {
            codeFile.writeText("")
            application { module(config()) }
            assertEquals(HttpStatusCode.Gone, setUp(code = "").status)
            assertNull(goesTo("/login"), "and there is no setup page to send anybody to")
        }

    @Test
    fun `two people pressing at once make one account`() =
        testApplication {
            application { module(config()) }
            val answers =
                coroutineScope {
                    listOf("Ann", "Bea", "Cat").map { async { setUp(email = "$it@example.com", name = it) } }.awaitAll()
                }
            assertEquals(1, answers.count { it.status == HttpStatusCode.Created }, answers.map { it.status }.toString())
        }

    @Test
    fun `another site's page cannot set it up`() =
        testApplication {
            application { module(config()) }
            val sent =
                client.post("/api/setup") {
                    header(HttpHeaders.Host, "192.168.1.20:8765")
                    header(HttpHeaders.Origin, "http://elsewhere.example")
                    contentType(ContentType.Application.Json)
                    setBody("""{"code":"K7QM-4XPD-92HT","email":"a@example.com","displayName":"A"}""")
                }
            assertEquals(HttpStatusCode.Forbidden, sent.status)
        }

    @Test
    fun `a server that was not started from install has no setup page, even with no account`() =
        testApplication {
            application { module(config(home = false)) }
            assertNull(goesTo("/login"))
            assertNull(goesTo("/setup"))
            // The same answer as any address a stranger asks for.
            for (path in listOf("/api/setup", "/api/setup/address-check", "/api/no-such-thing")) {
                assertEquals(HttpStatusCode.Unauthorized, client.post(path).status, path)
            }
        }

    @Test
    fun `invitations name the address at home, then the saved one`() =
        testApplication {
            application { module(config()) }
            val made = setUp()
            val cookies = "$SESSION_COOKIE=${made.cookie(SESSION_COOKIE)}; $CSRF_COOKIE=${made.cookie(CSRF_COOKIE)}"

            suspend fun invite(host: String) =
                client
                    .post("/api/admin/invites") {
                        header(HttpHeaders.Host, host)
                        header(HttpHeaders.Cookie, cookies)
                        header(CSRF_HEADER, made.cookie(CSRF_COOKIE))
                        contentType(ContentType.Application.Json)
                        setBody("""{"email":"sam@example.com","role":"PLAYER"}""")
                    }.word("link")

            assertTrue(invite("192.168.1.20:8765").startsWith("http://192.168.1.20:8765/join#"))
            // On the computer itself, the link still names the address Sam can open.
            assertTrue(invite("localhost:8765").startsWith("http://192.168.1.20:8765/join#"))

            // A web address that reaches nothing is not saved.
            val refused =
                client.put("/api/admin/web-address") {
                    header(HttpHeaders.Cookie, cookies)
                    header(CSRF_HEADER, made.cookie(CSRF_COOKIE))
                    contentType(ContentType.Application.Json)
                    setBody("""{"address":"arena.invalid"}""")
                }
            assertEquals(HttpStatusCode.UnprocessableEntity, refused.status)
            assertEquals("WEB_ADDRESS_NOT_REACHED", refused.word("errorCode"))
            assertNull(goesTo("/login"), "nothing changed")
        }

    @Test
    fun `once an https address is saved, sign-in works only there`() {
        database { database ->
            Accounts(database.dataSource()).createUser("you@example.com", password, Role.ADMIN, "RudeLeft")
            WebAddress("", configuredSecure = true, home = true).apply { load(database.dataSource()) }.save(SAVED)
        }
        testApplication {
            application { module(config()) }

            suspend fun signIn(
                origin: String,
                host: String,
            ) = client.post("/api/auth/login") {
                header(HttpHeaders.Host, host)
                header(HttpHeaders.Origin, origin)
                contentType(ContentType.Application.Json)
                setBody("""{"email":"you@example.com","password":"$password"}""")
            }

            // The old address leads to the new one, on the same page.
            assertEquals("$SAVED/login", goesTo("/login"))
            assertNull(goesTo("/login", host = "arena.example.com"))
            assertEquals(HttpStatusCode.Forbidden, signIn("http://192.168.1.20:8765", "192.168.1.20:8765").status)
            val there = signIn(SAVED, "arena.example.com")
            assertEquals(HttpStatusCode.OK, there.status)
            assertTrue(there.headers.getAll(HttpHeaders.SetCookie)!!.all { "Secure" in it })
        }
    }

    @Test
    fun `saving the address ends every sign-in made without https`() =
        testApplication {
            val config = config()
            application { module(config) }
            val made = setUp()

            suspend fun whoAmI(name: String) =
                client.get("/api/auth/me") { header(HttpHeaders.Cookie, "$name=${made.cookie(SESSION_COOKIE)}") }.status

            assertEquals(HttpStatusCode.OK, whoAmI(SESSION_COOKIE))
            config.address.save(SAVED)
            assertEquals(HttpStatusCode.NoContent, whoAmI(SESSION_COOKIE))
            assertEquals(HttpStatusCode.NoContent, whoAmI("__Host-$SESSION_COOKIE"), "nor under the new name")
        }

    private companion object {
        const val SAVED = "https://arena.example.com"
    }
}

/** What an administrator may type, and whether an address is this server. */
class WebAddressTest {
    @Test
    fun `an https name is an address, with or without https`() {
        for (typed in listOf("arena.example.com", " https://Arena.Example.com/ ", "https://arena.example.com:443")) {
            assertEquals("https://arena.example.com", WebAddress.parse(typed), typed)
        }
        assertEquals("https://arena.example.com:8443", WebAddress.parse("arena.example.com:8443"))
    }

    @Test
    fun `anything else is not`() {
        for (typed in listOf(
            "",
            "http://arena.example.com",
            "localhost",
            "https://localhost:8765",
            "https://192.168.1.20",
            "https://[::1]",
            "https://arena.example.com/play",
            "https://arena.example.com?x=1",
            "https://me@arena.example.com",
            "https://-bad.example.com",
            "file:///data",
            "arena example.com",
        )) {
            assertNull(WebAddress.parse(typed), typed)
        }
    }

    @Test
    fun `the address must reach this very server`() {
        val ours = AddressCheck()
        val another = AddressCheck()
        val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        val here = "http://127.0.0.1:${server.address.port}"
        var status = 200
        var answers = ours
        var host: String? = null
        server.createContext(AddressCheck.ADDRESS_CHECK_PATH) { exchange ->
            val answer =
                answers
                    .answer(
                        String(exchange.requestBody.readAllBytes()),
                        host ?: exchange.requestHeaders.getFirst("Host"),
                    ).toByteArray()
            exchange.responseHeaders.add("Location", "$here/elsewhere")
            exchange.sendResponseHeaders(status, answer.size.toLong())
            exchange.responseBody.use { it.write(answer) }
        }
        server.start()
        try {
            assertTrue(ours.reaches(here))
            answers = another
            assertFalse(ours.reaches(here), "another Arena")
            answers = ours
            host = "arena-server:8080"
            assertFalse(ours.reaches(here), "a tunnel that gives another name")
            host = null
            status = 302
            assertFalse(ours.reaches(here), "a redirect is not followed")
        } finally {
            server.stop(0)
        }
        assertFalse(ours.reaches(here), "nobody there")
    }

    @Test
    fun `an answer that begins and never ends is given up on`() {
        val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        server.createContext(AddressCheck.ADDRESS_CHECK_PATH) { exchange ->
            exchange.sendResponseHeaders(200, 0)
            exchange.responseBody.write('A'.code)
            exchange.responseBody.flush()
        }
        server.start()
        try {
            assertTimeoutPreemptively(Duration.ofSeconds(20)) {
                assertFalse(AddressCheck(Duration.ofMillis(300)).reaches("http://127.0.0.1:${server.address.port}"))
            }
        } finally {
            server.stop(0)
        }
    }

    @Test
    fun `a secret may come from a file, and a value set directly wins`() {
        val file =
            kotlin.io.path
                .createTempFile()
                .toFile()
        file.writeText("from-the-file\n")
        val settings = mutableMapOf("PROXIC_SESSION_SECRET_FILE" to file.path)
        assertEquals("from-the-file", ServerConfig.fromEnvironment(settings::get).sessionSecret())
        settings["PROXIC_SESSION_SECRET"] = "set"
        assertEquals("set", ServerConfig.fromEnvironment(settings::get).sessionSecret())
        file.delete()
        settings.remove("PROXIC_SESSION_SECRET")
        assertNull(ServerConfig.fromEnvironment(settings::get).sessionSecret())
    }
}
