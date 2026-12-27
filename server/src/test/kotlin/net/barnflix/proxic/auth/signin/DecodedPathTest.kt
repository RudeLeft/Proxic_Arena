package net.barnflix.proxic.auth.signin

import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.emailOf
import net.barnflix.proxic.module
import net.barnflix.proxic.signInBody
import net.barnflix.proxic.start.ServerConfig
import net.barnflix.proxic.web.RawServer
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.io.File
import java.nio.file.Files
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/**
 * Spec 0241 item 1 (F-0241-A) -- an address means the same thing to the two
 * sign-in gates as to the routes, however it is written.
 *
 * The routes read an address one part at a time, its codes decoded and its
 * empty parts skipped; the gates compared it as it was sent. So
 * `/%61pi/version` and `//api/version` reached their route past both gates.
 * The whole server runs here, on this machine only, and each address goes
 * down a plain socket, so nothing tidies it on the way.
 */
class DecodedPathTest {
    private var container: FreshDatabase? = null
    private lateinit var server: RawServer
    private lateinit var site: File
    private val password = "a perfectly fine passphrase"

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh()
        site = Files.createTempDirectory("site-0241").toFile()
        File(site, ".vite").mkdirs()
        File(site, "assets").mkdirs()
        File(site, "index.html").writeText("<html><head></head><body>the page</body></html>")
        File(site, "assets/entry.js").writeText("entry")
        File(site, "assets/inside.js").writeText("signed-in only")
        File(site, ".vite/manifest.json").writeText("""{"index.html":{"file":"assets/entry.js","isEntry":true}}""")
        val config =
            ServerConfig(
                host = "127.0.0.1",
                port = 0,
                databaseUrl = container!!.jdbcUrl,
                forgeWorkerJar = null,
                dataRoot = File(site, "data").path,
                staticRoot = site.path,
                secureCookies = false,
                databasePasswordValue = container!!.password,
                databaseUserValue = container!!.username,
            )
        Database.connect(config)!!.use { database ->
            database.migrate()
            Accounts(database.dataSource()).createUser("Pat", password, Role.PLAYER)
        }
        server = RawServer { module(config) }
    }

    @AfterTest
    fun stop() {
        if (::server.isInitialized) server.close()
        container?.stop()
        if (::site.isInitialized) site.deleteRecursively()
    }

    /** Ways of writing [path] that the routes read as [path]. */
    private fun spellings(path: String): List<String> {
        val parts = path.trim('/').split('/')
        val coded = { part: String -> part.map { "%%%02x".format(it.code) }.joinToString("") }
        return listOf(
            "/" + parts.joinToString("/", transform = coded),
            "/" + parts.joinToString("/") { it.replaceFirst("a", "%61").replaceFirst("e", "%65") },
            "/" + parts.joinToString("/", transform = coded).uppercase(),
            "/$path",
            "/" + parts.joinToString("//"),
        ).filter { it != path }
    }

    @Test
    fun `a stranger is refused at every spelling of a signed-in address`() {
        val signedInOnly =
            listOf("/api/version", "/api/system/status", "/api/match-presets") +
                listOf("/api/hall", "/api/decks", "/api/rooms") +
                listOf("/api/admin/overview", "/api/matches/current", "/api/working-decks", "/ws/system")
        for (path in signedInOnly) {
            for (written in listOf(path) + spellings(path)) {
                val answer = server.ask(written)
                assertEquals(401, answer.status, "GET $written: ${answer.body}")
                assertTrue("UNAUTHENTICATED" in answer.body, "GET $written: ${answer.body}")
            }
        }
    }

    @Test
    fun `dot parts, doubled codes and other capitals never reach a route`() {
        // Not one of these is an address the routes know: the page (which is
        // the sign-in screen), "not found", or "sign in" -- never the data.
        val written =
            listOf(
                "/./api/version",
                "/%2e/api/version",
                "/x/../api/version",
                "/x/%2e%2e/api/version",
                "/x/%2E%2E/api/version",
                "/api/./version",
                "/api/auth/../version",
                "/api/auth/login/../../version",
                "/api/cards/../version",
                "/api/cards/%2e%2e/version",
                "/%2561pi/version",
                "/%252561pi/version",
                "/API/version",
                "/Api/Version",
                "/%41PI/version",
                "/api%2Fversion",
                "/api%2fversion",
                "/api/version/",
                "/%61pi/version/",
                "/api/version%00",
                "/api/%zz",
                "/%zz/version",
                "/.vite/manifest.json",
                "/%2evite/manifest.json",
                "/%2Evite/manifest.json",
            )
        for (path in written) {
            val answer = server.ask(path)
            assertFalse("protocolVersion" in answer.body, "GET $path: ${answer.body}")
            assertFalse("isEntry" in answer.body, "GET $path: ${answer.body}")
            assertTrue(answer.status in setOf(200, 400, 401, 404), "GET $path: ${answer.status} ${answer.body}")
            if (answer.status == 200) assertTrue("the page" in answer.body, "GET $path: ${answer.body}")
        }
    }

    @Test
    fun `a stranger gets no signed-in file, however it is written`() {
        for (path in listOf("/assets/inside.js") + spellings("/assets/inside.js") + "/./assets/inside.js") {
            val answer = server.ask(path)
            assertFalse("signed-in only" in answer.body, "GET $path: ${answer.body}")
        }
    }

    @Test
    fun `the form check holds at every spelling`() {
        val cookies = signIn()
        for (path in listOf("/api/rooms") + spellings("/api/rooms")) {
            // Signed in, but with no form token: refused, whatever the spelling.
            val session = cookies.split("; ").first { it.startsWith(SESSION_COOKIE) }
            val answer =
                server.ask(
                    path,
                    method = "POST",
                    headers = mapOf("Cookie" to session, "Content-Type" to "application/json"),
                    body = "{}",
                )
            assertEquals(403, answer.status, "POST $path: ${answer.body}")
            assertTrue("CSRF_FAILED" in answer.body, "POST $path: ${answer.body}")
        }
    }

    @Test
    fun `every ordinary address still works`() {
        assertEquals(204, server.ask("/api/auth/me").status)
        assertEquals(200, server.ask("/api/health/live").status)
        assertEquals("entry", server.ask("/assets/entry.js").body)
        for (page in listOf("/", "/play", "/play/", "/hall-of-legends", "/room/a%20b", "/caf%C3%A9", "/a%2Fb")) {
            val answer = server.ask(page)
            assertEquals(200, answer.status, "GET $page")
            assertTrue("the page" in answer.body, "GET $page")
        }
        val cookies = mapOf("Cookie" to signIn())
        for (path in listOf("/api/version", "/api/decks", "/api/hall", "/api/match-presets")) {
            assertEquals(200, server.ask(path, headers = cookies).status, "GET $path, signed in")
            assertEquals("private, no-store", server.ask(path, headers = cookies).header("Cache-Control"), path)
        }
        assertEquals("signed-in only", server.ask("/assets/inside.js", headers = cookies).body)
        // Signed in, another spelling is the same address: the player, not an error.
        assertEquals(200, server.ask("/%61pi/decks", headers = cookies).status)
        assertEquals("private, no-store", server.ask("/%61pi/decks", headers = cookies).header("Cache-Control"))
    }

    /** F-0291-D: the Windows app's addresses are gone, for a player and for a computer's old token. */
    @Test
    fun `no address is left for a linked computer`() {
        val cookies = mapOf("Cookie" to signIn())
        val token = mapOf("Authorization" to "Bearer ${"a".repeat(43)}")
        for (path in listOf("/api/auth/devices", "/api/deck-rules", "/api/deck-builder/deck-names")) {
            assertEquals(404, server.ask(path, headers = cookies).status, "GET $path, signed in")
            assertEquals(401, server.ask(path, headers = token).status, "GET $path, a computer")
        }
    }

    /** Signs Pat in: the cookies, as one header. */
    private fun signIn(): String {
        val answer =
            server.ask(
                "/api/auth/login",
                method = "POST",
                headers = mapOf("Content-Type" to "application/json"),
                body = signInBody("Pat", password),
            )
        assertEquals(200, answer.status, "${emailOf("Pat")}: ${answer.body}")
        return answer.headers
            .filter { it.startsWith("Set-Cookie:", ignoreCase = true) }
            .joinToString("; ") { it.substringAfter(':').trim().substringBefore(';') }
    }
}
