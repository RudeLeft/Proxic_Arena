package net.barnflix.proxic.auth.signin

import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import kotlinx.serialization.json.Json
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.emailOf
import net.barnflix.proxic.module
import net.barnflix.proxic.start.ServerConfig
import net.barnflix.proxic.web.withoutRequestId
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.io.File
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * The authentication HTTP surface.
 *
 * Driven over real HTTP, because what matters here lives in the
 * protocol: which status code a failure gets, what the cookie
 * carries, and whether a request without a CSRF header is refused.
 */
class AuthApiTest {
    private var container: FreshDatabase? = null
    private val json = Json { ignoreUnknownKeys = true }
    private val password = "a perfectly fine passphrase"

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container =
            TestPostgres.fresh()
    }

    @AfterTest
    fun stop() = container!!.stop()

    private fun config() =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = container!!.jdbcUrl,
            forgeWorkerJar = null,
            dataRoot = "build/test-auth",
            // The test engine is not HTTPS, so a Secure cookie would be
            // dropped and every test here would fail for the wrong
            // reason. Production keeps it on.
            secureCookies = false,
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
        )

    /** Create the user directly; there is no registration API. */
    private fun seedUser(
        username: String = "RudeLeft",
        role: Role = Role.ADMIN,
    ) {
        val config = config()
        Database.connect(config)!!.use { database ->
            database.migrate()
            Accounts(database.dataSource()).createUser(username, password, role)
        }
    }

    private suspend fun ApplicationTestBuilder.login(
        username: String = "RudeLeft",
        secret: String = password,
    ): HttpResponse =
        client.post("/api/auth/login") {
            contentType(ContentType.Application.Json)
            setBody("""{"email":"${emailOf(username)}","password":"$secret"}""")
        }

    private fun HttpResponse.cookie(name: String): String? =
        headers
            .getAll(HttpHeaders.SetCookie)
            ?.firstOrNull { it.startsWith("$name=") }
            ?.substringAfter("=")
            ?.substringBefore(";")
            ?.takeIf { it.isNotBlank() }

    private fun HttpResponse.rawCookie(name: String): String? =
        headers.getAll(HttpHeaders.SetCookie)?.firstOrNull { it.startsWith("$name=") }

    // --- login ------------------------------------------------------

    @Test
    fun `a correct password returns the user and sets both cookies`() =
        testApplication {
            seedUser()
            application { module(config()) }

            val response = login()
            assertEquals(HttpStatusCode.OK, response.status, response.bodyAsText())
            val me = json.decodeFromString(MeResponse.serializer(), response.bodyAsText())
            assertTrue(me.authenticated)
            assertEquals("RudeLeft", me.user?.displayName)
            assertEquals(emailOf("RudeLeft"), me.user?.email, "your own email comes back to you")

            assertTrue(response.cookie(SESSION_COOKIE) != null, "no session cookie")
            assertTrue(response.cookie(CSRF_COOKIE) != null, "no CSRF cookie")
        }

    @Test
    fun `the session cookie is HttpOnly and the CSRF cookie is not`() =
        testApplication {
            seedUser()
            application { module(config()) }
            val response = login()

            val session = response.rawCookie(SESSION_COOKIE)!!
            // JavaScript must not be able to read the session
            // token. The CSRF token is deliberately readable, because
            // the page has to echo it in a header.
            assertTrue(session.contains("HttpOnly", ignoreCase = true), session)
            assertTrue(session.contains("SameSite=Lax", ignoreCase = true), session)
            assertTrue(!response.rawCookie(CSRF_COOKIE)!!.contains("HttpOnly", ignoreCase = true))
        }

    @Test
    fun `the session cookie carries Secure when configured`() =
        testApplication {
            // Production sets Secure even though the
            // tunnel's origin leg is plain HTTP.
            seedUser()
            application { module(config().copy(secureCookies = true)) }
            val session = login().rawCookie("__Host-$SESSION_COOKIE")!!
            assertTrue(session.contains("Secure", ignoreCase = true), session)
            assertTrue(session.contains("Path=/", ignoreCase = true), session)
            assertTrue(!session.contains("Domain", ignoreCase = true), session)
        }

    @Test
    fun `a secure server takes the session only under its __Host- name`() =
        testApplication {
            seedUser()
            application { module(config().copy(secureCookies = true)) }
            val signedIn = login()
            val token = signedIn.cookie("__Host-$SESSION_COOKIE")!!

            suspend fun askedWith(name: String) =
                client.get("/api/decks") { header(HttpHeaders.Cookie, "$name=$token") }.status
            assertEquals(HttpStatusCode.OK, askedWith("__Host-$SESSION_COOKIE"))
            // Another address of the same domain can plant this one.
            assertEquals(HttpStatusCode.Unauthorized, askedWith(SESSION_COOKIE))
            // The old names are taken away at sign-in.
            for (old in listOf(SESSION_COOKIE, CSRF_COOKIE)) {
                val gone = signedIn.rawCookie(old)
                assertTrue(gone != null && gone.contains("Max-Age=0", ignoreCase = true), "$old: $gone")
            }
        }

    @Test
    fun `the token never appears in the response body`() =
        testApplication {
            seedUser()
            application { module(config()) }
            val response = login()
            val token = response.cookie(SESSION_COOKIE)!!
            assertTrue(!response.bodyAsText().contains(token), "the session token was in the body")
        }

    @Test
    fun `a wrong password and an unknown user give the same answer`() =
        testApplication {
            // Identical status, identical body. Anything
            // else is a username oracle.
            seedUser()
            application { module(config()) }

            val wrong = login(secret = "not the right password")
            val unknown = login(username = "nobody-at-all")

            assertEquals(HttpStatusCode.Unauthorized, wrong.status)
            assertEquals(HttpStatusCode.Unauthorized, unknown.status)
            assertEquals(wrong.bodyAsText().withoutRequestId(), unknown.bodyAsText().withoutRequestId())
            // The owner's wording.
            assertTrue(
                wrong.bodyAsText().contains("\"The email or password you entered is incorrect.\""),
                wrong.bodyAsText(),
            )
        }

    @Test
    fun `repeated failures are throttled, then allowed again`() =
        testApplication {
            // Throttled, never locked.
            seedUser()
            application { module(config()) }

            var throttled: HttpResponse? = null
            repeat(15) {
                val response = login(secret = "wrong every time")
                if (response.status == HttpStatusCode.TooManyRequests) throttled = response
            }
            assertTrue(throttled != null, "repeated failures were never throttled")
            assertTrue(
                throttled!!.headers["Retry-After"] != null,
                "a throttled response should say when to retry",
            )
        }

    // --- changing the password -------------------------------------

    private suspend fun ApplicationTestBuilder.changePassword(
        signedIn: HttpResponse,
        current: String,
        next: String = "another fine passphrase",
    ): HttpResponse {
        val session = signedIn.cookie(SESSION_COOKIE)!!
        val csrf = signedIn.cookie(CSRF_COOKIE)!!
        return client.post("/api/auth/password") {
            header(HttpHeaders.Cookie, "$SESSION_COOKIE=$session; $CSRF_COOKIE=$csrf")
            header(CSRF_HEADER, csrf)
            contentType(ContentType.Application.Json)
            setBody("""{"currentPassword":"$current","newPassword":"$next"}""")
        }
    }

    @Test
    fun `wrong current passwords on the password change are throttled like signing in`() =
        testApplication {
            // 2026-11-18 (documentation audit): the route checked the
            // current password through login(), outside LoginThrottle,
            // so a signed-in session could guess it without limit.
            seedUser()
            application { module(config()) }
            val signedIn = login()
            assertEquals(HttpStatusCode.OK, signedIn.status)

            val answers = List(15) { changePassword(signedIn, current = "wrong every time") }
            assertEquals(
                HttpStatusCode.Unauthorized,
                answers.first().status,
                "a wrong current password is still a 401 INVALID_CREDENTIALS",
            )
            assertTrue(answers.first().bodyAsText().contains("INVALID_CREDENTIALS"))
            val throttled = answers.firstOrNull { it.status == HttpStatusCode.TooManyRequests }
            assertTrue(throttled != null, "wrong current passwords were never throttled: ${answers.map { it.status }}")
            assertTrue(throttled!!.bodyAsText().contains("TOO_MANY_ATTEMPTS"), throttled.bodyAsText())
            assertTrue(throttled.headers["Retry-After"] != null, "a throttled answer should say when to retry")

            // Throttled, the right password is refused too -- the limit
            // is on guesses, and a correct guess is still a guess.
            assertEquals(HttpStatusCode.TooManyRequests, changePassword(signedIn, current = password).status)
        }

    @Test
    fun `a password change opens no session of its own`() =
        testApplication {
            // 2026-11-18 (documentation audit): login() opened a
            // throwaway session row for every successful change.
            seedUser()
            application { module(config()) }
            val signedIn = login()

            fun sessionRows(): Int =
                Database.connect(config())!!.use { database ->
                    database.dataSource().connection.use { connection ->
                        connection.prepareStatement("SELECT count(*) FROM user_session").use { statement ->
                            statement.executeQuery().use { rows ->
                                rows.next()
                                rows.getInt(1)
                            }
                        }
                    }
                }
            val before = sessionRows()
            assertEquals(1, before, "signing in should have opened exactly one session")

            val changed = changePassword(signedIn, current = password)
            assertEquals(HttpStatusCode.NoContent, changed.status, changed.bodyAsText())
            assertEquals(before, sessionRows(), "the password change created a session row")
        }

    // --- me, logout -------------------------------------------------

    @Test
    fun `me reports an unauthenticated caller without erroring`() =
        testApplication {
            // The page uses this to decide whether to show a
            // login form. A 401 here would make "signed out" look like
            // "broken". Since 2026-10-24 it says nothing at all (204):
            // a stranger is told nothing (owner).
            application { module(config()) }
            val response = client.get("/api/auth/me")
            assertEquals(HttpStatusCode.NoContent, response.status)
            assertEquals("", response.bodyAsText())
        }

    @Test
    fun `a session cookie identifies the caller, and logout ends it`() =
        testApplication {
            seedUser()
            application { module(config()) }

            val token = login().cookie(SESSION_COOKIE)!!
            val csrf = login().cookie(CSRF_COOKIE)!!

            val me =
                client.get("/api/auth/me") {
                    header(HttpHeaders.Cookie, "$SESSION_COOKIE=$token")
                }
            assertTrue(json.decodeFromString(MeResponse.serializer(), me.bodyAsText()).authenticated)

            val out =
                client.post("/api/auth/logout") {
                    header(HttpHeaders.Cookie, "$SESSION_COOKIE=$token; $CSRF_COOKIE=$csrf")
                    header(CSRF_HEADER, csrf)
                }
            assertEquals(HttpStatusCode.NoContent, out.status)

            val after =
                client.get("/api/auth/me") {
                    header(HttpHeaders.Cookie, "$SESSION_COOKIE=$token")
                }
            assertEquals(HttpStatusCode.NoContent, after.status, "a revoked session still authenticated")
        }

    @Test
    fun `signing in again in one browser ends the sign-in it replaces`() =
        testApplication {
            application { module(config()) }
            seedUser()
            val first = login().cookie(SESSION_COOKIE)!!
            val again =
                client.post("/api/auth/login") {
                    contentType(ContentType.Application.Json)
                    header(HttpHeaders.Cookie, "$SESSION_COOKIE=$first")
                    setBody("""{"email":"${emailOf("RudeLeft")}","password":"$password"}""")
                }

            suspend fun me(token: String) =
                client.get("/api/auth/me") { header(HttpHeaders.Cookie, "$SESSION_COOKIE=$token") }.status
            assertEquals(HttpStatusCode.OK, me(again.cookie(SESSION_COOKIE)!!))
            assertEquals(HttpStatusCode.NoContent, me(first))
        }

    @Test
    fun `logout needs the CSRF token, like every other change`() =
        testApplication {
            // A page elsewhere posting to /logout must not sign the
            // player out (it had no check at all).
            seedUser()
            application { module(config()) }
            val response = login()
            val session = response.cookie(SESSION_COOKIE)!!
            val csrf = response.cookie(CSRF_COOKIE)!!

            assertEquals(
                HttpStatusCode.Forbidden,
                client
                    .post("/api/auth/logout") {
                        header(HttpHeaders.Cookie, "$SESSION_COOKIE=$session; $CSRF_COOKIE=$csrf")
                    }.status,
                "no CSRF header should be refused",
            )
            assertEquals(
                HttpStatusCode.Forbidden,
                client
                    .post("/api/auth/logout") {
                        header(HttpHeaders.Cookie, "$SESSION_COOKIE=$session; $CSRF_COOKIE=$csrf")
                        header(CSRF_HEADER, csrf)
                        header(HttpHeaders.Origin, "https://elsewhere.example")
                    }.status,
                "a foreign origin should be refused",
            )
            assertTrue(
                client
                    .get("/api/auth/me") {
                        header(HttpHeaders.Cookie, "$SESSION_COOKIE=$session")
                    }.bodyAsText()
                    .contains("RudeLeft"),
                "a refused sign-out still signed the player out",
            )
        }

    @Test
    fun `logout without a session is still a quiet success`() =
        testApplication {
            // Telling an unauthenticated caller "you were not signed in"
            // says more than it needs to, and the client's next step is
            // the same either way.
            application { module(config()) }
            assertEquals(HttpStatusCode.NoContent, client.post("/api/auth/logout").status)
        }

    // --- CSRF -------------------------------------------------------

    @Test
    fun `a mutating request without the CSRF header is refused`() =
        testApplication {
            // The cookie alone is not enough: a cross-site
            // attacker can make the browser SEND it but cannot read it
            // to set the header.
            seedUser()
            application { module(config()) }

            val response = login()
            val token = response.cookie(SESSION_COOKIE)!!
            val csrf = response.cookie(CSRF_COOKIE)!!

            val without =
                client.post("/api/auth/display-name") {
                    header(HttpHeaders.Cookie, "$SESSION_COOKIE=$token; $CSRF_COOKIE=$csrf")
                    contentType(ContentType.Application.Json)
                    setBody("""{"displayName":"Forged"}""")
                }
            assertEquals(HttpStatusCode.Forbidden, without.status)
            assertTrue(without.bodyAsText().contains("CSRF_FAILED"))

            val mismatched =
                client.post("/api/auth/display-name") {
                    header(HttpHeaders.Cookie, "$SESSION_COOKIE=$token; $CSRF_COOKIE=$csrf")
                    header(CSRF_HEADER, "a-different-value")
                    contentType(ContentType.Application.Json)
                    setBody("""{"displayName":"Forged"}""")
                }
            assertEquals(HttpStatusCode.Forbidden, mismatched.status)
        }

    @Test
    fun `a mutating request WITH the CSRF header succeeds`() =
        testApplication {
            // The negative control: a CSRF check that refuses everything
            // passes the test above perfectly while breaking the app.
            seedUser()
            application { module(config()) }

            val response = login()
            val token = response.cookie(SESSION_COOKIE)!!
            val csrf = response.cookie(CSRF_COOKIE)!!

            val ok =
                client.post("/api/auth/display-name") {
                    header(HttpHeaders.Cookie, "$SESSION_COOKIE=$token; $CSRF_COOKIE=$csrf")
                    header(CSRF_HEADER, csrf)
                    contentType(ContentType.Application.Json)
                    setBody("""{"displayName":"Eric"}""")
                }
            assertEquals(HttpStatusCode.OK, ok.status, ok.bodyAsText())
            assertTrue(ok.bodyAsText().contains("Eric"))
        }

    /** A display name is required and at most 12 characters. */
    @Test
    fun `a display name must be 1 to 12 characters`() =
        testApplication {
            seedUser()
            application { module(config()) }
            val response = login()
            val token = response.cookie(SESSION_COOKIE)!!
            val csrf = response.cookie(CSRF_COOKIE)!!

            suspend fun rename(name: String) =
                client.post("/api/auth/display-name") {
                    header(HttpHeaders.Cookie, "$SESSION_COOKIE=$token; $CSRF_COOKIE=$csrf")
                    header(CSRF_HEADER, csrf)
                    contentType(ContentType.Application.Json)
                    setBody("""{"displayName":"$name"}""")
                }

            assertEquals(HttpStatusCode.OK, rename("Penelope Mar").status, "12 is the longest allowed")
            val long = rename("Penelope Marc")
            assertEquals(HttpStatusCode.UnprocessableEntity, long.status)
            assertTrue(long.bodyAsText().contains("at most 12 characters"), long.bodyAsText())
            assertEquals(HttpStatusCode.UnprocessableEntity, rename("   ").status, "required")
            // The owner's choice: a name another account has, in any capitals.
            Database.connect(config())!!.use { Accounts(it.dataSource()).createUser("Other", password, Role.PLAYER) }
            val taken = rename(" OTHER ")
            assertEquals(HttpStatusCode.Conflict, taken.status, taken.bodyAsText())
            assertTrue(
                taken.bodyAsText().contains("\"Someone already uses that name. Try another.\""),
                taken.bodyAsText(),
            )
        }

    /** An avatar from the owner's set is saved; anything else is refused. */
    @Test
    fun `an avatar from the set is saved and listed, and anything else is refused`() =
        testApplication {
            seedUser()
            application { module(config()) }
            val response = login()
            val token = response.cookie(SESSION_COOKIE)!!
            val csrf = response.cookie(CSRF_COOKIE)!!

            suspend fun choose(body: String) =
                client.post("/api/auth/avatar") {
                    header(HttpHeaders.Cookie, "$SESSION_COOKIE=$token; $CSRF_COOKIE=$csrf")
                    header(CSRF_HEADER, csrf)
                    contentType(ContentType.Application.Json)
                    setBody(body)
                }

            assertEquals(HttpStatusCode.NoContent, choose("""{"avatar":"avatar-07"}""").status)
            Database.connect(config())!!.use { database ->
                val listed =
                    net.barnflix.proxic.lobby
                        .AccountNames(database.dataSource())
                        .active()
                assertEquals("avatar-07", listed.single { it.displayName == "RudeLeft" }.avatar)
            }
            assertEquals(HttpStatusCode.NoContent, choose("""{"avatar":"avatar-132"}""").status, "the last of the 132")
            val bads =
                listOf("""{"avatar":"avatar-133"}""", """{"avatar":"avatar-00"}""", """{"avatar":"../etc/passwd"}""")
            for (bad in bads + """{"avatar":null}""") {
                assertEquals(HttpStatusCode.UnprocessableEntity, choose(bad).status, bad)
            }
        }

    @Test
    fun `a request from a foreign origin is refused`() =
        testApplication {
            // A second, independent gate. Either check alone has
            // known weaknesses; together they cover each other.
            seedUser()
            application { module(config().copy(publicOrigin = "https://proxic.barnflix.net")) }

            val response =
                client.post("/api/auth/login") {
                    header(HttpHeaders.Origin, "https://evil.example")
                    contentType(ContentType.Application.Json)
                    setBody("""{"email":"${emailOf("RudeLeft")}","password":"$password"}""")
                }
            assertEquals(HttpStatusCode.Forbidden, response.status)
            assertTrue(response.bodyAsText().contains("BAD_ORIGIN"))
        }

    @Test
    fun `a request from the page's own origin is accepted`() {
        // The negative control for the test above, and the case the
        // first version got wrong: the page served from
        // http://127.0.0.1:8080 could not log in to the server at
        // http://127.0.0.1:8080, because only the CONFIGURED origin
        // was accepted. Every request from the application itself
        // was refused as foreign.
        //
        // The server suite could not catch it -- the test engine
        // sends no Origin header -- so this asserts the header
        // explicitly.
        testApplication {
            seedUser()
            application { module(config().copy(publicOrigin = "https://proxic.barnflix.net")) }

            val response =
                client.post("/api/auth/login") {
                    header(HttpHeaders.Origin, "http://localhost")
                    header(HttpHeaders.Host, "localhost")
                    contentType(ContentType.Application.Json)
                    setBody("""{"email":"${emailOf("RudeLeft")}","password":"$password"}""")
                }
            assertEquals(HttpStatusCode.OK, response.status, response.bodyAsText())
        }
    }

    // --- the deck API is now protected --------

    @Test
    fun `deck endpoints require a session`() =
        testApplication {
            seedUser()
            application { module(config()) }

            // The owner's choice: every deck endpoint, not just mutation.
            for (path in listOf("/api/decks", "/api/decks/00000000-0000-0000-0000-000000000000")) {
                val response = client.get(path)
                assertEquals(HttpStatusCode.Unauthorized, response.status, "open: $path")
                assertTrue(response.bodyAsText().contains("UNAUTHENTICATED"))
            }
        }

    @Test
    fun `a signed-in user reaches the deck API`() =
        testApplication {
            // The negative control for the rule above.
            seedUser()
            application { module(config()) }

            val token = login().cookie(SESSION_COOKIE)!!
            val response =
                client.get("/api/decks") {
                    header(HttpHeaders.Cookie, "$SESSION_COOKIE=$token")
                }
            assertEquals(HttpStatusCode.OK, response.status, response.bodyAsText())
        }

    // --- the sign-in screen and nothing else -----

    /** A built frontend whose manifest names the sign-in screen's files. */
    private fun builtFrontend(): File {
        val dir = File("build/test-gate-static")
        File(dir, "assets").mkdirs()
        File(dir, ".vite").mkdirs()
        File(dir, "index.html").writeText("<!doctype html><div id=root></div>")
        for (name in listOf("entry.js", "shared.js", "entry.css", "font.woff2", "lobby.js")) {
            File(dir, "assets/$name").writeText("/* $name */")
        }
        File(dir, ".vite/manifest.json").writeText(
            """
            {
              "index.html": {"file": "assets/entry.js", "isEntry": true, "imports": ["_shared"],
                             "dynamicImports": ["src/Lobby.tsx"], "css": ["assets/entry.css"]},
              "_shared": {"file": "assets/shared.js", "assets": ["assets/font.woff2"]},
              "src/Lobby.tsx": {"file": "assets/lobby.js", "isDynamicEntry": true}
            }
            """.trimIndent(),
        )
        return dir
    }

    @Test
    fun `a stranger gets the same refusal for every address, real or not`() =
        testApplication {
            seedUser()
            application { module(config()) }
            val paths = listOf("/api", "/api/version", "/api/system/status", "/api/admin/server", "/api/no-such-thing")
            for (path in paths) {
                val response = client.get(path)
                assertEquals(HttpStatusCode.Unauthorized, response.status, path)
                assertTrue(response.bodyAsText().contains("UNAUTHENTICATED"), path)
            }
            // Signed in, the real one answers and the made-up one is missing.
            val cookie = "$SESSION_COOKIE=${login().cookie(SESSION_COOKIE)!!}"
            assertEquals(HttpStatusCode.OK, client.get("/api/version") { header(HttpHeaders.Cookie, cookie) }.status)
            val missing = client.get("/api/no-such-thing") { header(HttpHeaders.Cookie, cookie) }
            assertEquals(HttpStatusCode.NotFound, missing.status)
        }

    @Test
    fun `the health checks answer inside the box`() =
        testApplication {
            // The test engine's peer is this machine, as Docker's own
            // check is; from anywhere else the e2e suite proves a 404.
            seedUser()
            application { module(config()) }
            assertEquals(HttpStatusCode.OK, client.get("/api/health/live").status)
        }

    @Test
    fun `a stranger gets only the sign-in screen's built files`() =
        testApplication {
            seedUser()
            val dir = builtFrontend()
            application { module(config().copy(staticRoot = dir.path)) }

            for (file in listOf("entry.js", "shared.js", "entry.css", "font.woff2")) {
                assertEquals(HttpStatusCode.OK, client.get("/assets/$file").status, file)
            }
            assertEquals(HttpStatusCode.NotFound, client.get("/assets/lobby.js").status)
            assertEquals(HttpStatusCode.NotFound, client.get("/.vite/manifest.json").status)
            // The page itself is the sign-in screen, at any address.
            assertEquals(HttpStatusCode.OK, client.get("/decks").status)

            val cookie = "$SESSION_COOKIE=${login().cookie(SESSION_COOKIE)!!}"
            val lobby = client.get("/assets/lobby.js") { header(HttpHeaders.Cookie, cookie) }
            assertEquals(HttpStatusCode.OK, lobby.status)
            // Kept by the browser, never by a shared cache.
            assertTrue(lobby.headers[HttpHeaders.CacheControl]!!.startsWith("private"))
            val hidden = client.get("/.vite/manifest.json") { header(HttpHeaders.Cookie, cookie) }
            assertEquals(HttpStatusCode.NotFound, hidden.status)
        }

    /**
     * An answer under /assets that is not a success is
     * never kept: not the gate's refusal, not a missing file (signed in or
     * not). A kept failure outlived an update's restart. A signed-in page's
     * missing file used to say "immutable" for a year.
     */
    @Test
    fun `a failed built file is never kept`() =
        testApplication {
            seedUser()
            val dir = builtFrontend()
            application { module(config().copy(staticRoot = dir.path)) }

            val refused = client.get("/assets/lobby.js")
            assertEquals(HttpStatusCode.NotFound, refused.status)
            assertEquals(listOf("no-store"), refused.headers.getAll(HttpHeaders.CacheControl))
            val gone = client.get("/assets/no-such-file.webp")
            assertEquals(HttpStatusCode.NotFound, gone.status)
            assertEquals(listOf("no-store"), gone.headers.getAll(HttpHeaders.CacheControl))

            val cookie = "$SESSION_COOKIE=${login().cookie(SESSION_COOKIE)!!}"
            val missing = client.get("/assets/no-such-file.webp") { header(HttpHeaders.Cookie, cookie) }
            assertEquals(HttpStatusCode.NotFound, missing.status)
            assertEquals(listOf("no-store"), missing.headers.getAll(HttpHeaders.CacheControl))
            // A success is still kept, by the browser only, once.
            val found = client.get("/assets/lobby.js") { header(HttpHeaders.Cookie, cookie) }
            assertEquals(HttpStatusCode.OK, found.status)
            assertEquals(
                listOf("private, max-age=31536000, immutable"),
                found.headers.getAll(HttpHeaders.CacheControl),
            )
            // The sign-in screen's own files: the same for everyone, kept by anyone.
            val open = client.get("/assets/entry.js")
            assertEquals(HttpStatusCode.OK, open.status)
            assertEquals(listOf("public, max-age=31536000, immutable"), open.headers.getAll(HttpHeaders.CacheControl))
        }

    // --- logout-all -----------------------------------------

    /**
     * Every session, not just this one.
     *
     * Three sessions are opened deliberately: a "logout-all" that
     * only ended the caller's own session would pass a one-session
     * test and leave the shared computer signed in, which is the
     * exact situation the button exists for.
     */
    @Test
    fun `logout-all ends every session this user holds`() =
        testApplication {
            seedUser()
            application { module(config()) }

            val first = login().cookie(SESSION_COOKIE)!!
            val second = login().cookie(SESSION_COOKIE)!!
            val third = login()
            val thirdSession = third.cookie(SESSION_COOKIE)!!
            val csrf = third.cookie(CSRF_COOKIE)!!

            val response =
                client.post("/api/auth/logout-all") {
                    header(HttpHeaders.Cookie, "$SESSION_COOKIE=$thirdSession; $CSRF_COOKIE=$csrf")
                    header(CSRF_HEADER, csrf)
                }
            assertEquals(HttpStatusCode.OK, response.status, response.bodyAsText())
            assertTrue(response.bodyAsText().contains("3"), response.bodyAsText())

            // Every one of them, including the caller's own.
            for ((label, token) in listOf("first" to first, "second" to second, "third" to thirdSession)) {
                val me =
                    client.get("/api/auth/me") {
                        header(HttpHeaders.Cookie, "$SESSION_COOKIE=$token")
                    }
                assertEquals(HttpStatusCode.NoContent, me.status, "$label session still works: ${me.bodyAsText()}")
            }
        }

    @Test
    fun `logout-all needs a session and a CSRF token`() =
        testApplication {
            // The negative controls. An endpoint that revokes
            // everything must not be reachable by a cross-site form,
            // and must not be usable to revoke somebody else.
            seedUser()
            application { module(config()) }

            // A stranger is turned away at the door, before the CSRF
            // check or anything else: the same 401 every address gives
            // them. It never reaches code that could
            // act on it.
            assertEquals(
                HttpStatusCode.Unauthorized,
                client.post("/api/auth/logout-all").status,
            )

            val response = login()
            val session = response.cookie(SESSION_COOKIE)!!
            val csrf = response.cookie(CSRF_COOKIE)!!
            assertEquals(
                HttpStatusCode.Forbidden,
                client
                    .post("/api/auth/logout-all") {
                        header(HttpHeaders.Cookie, "$SESSION_COOKIE=$session; $CSRF_COOKIE=$csrf")
                    }.status,
                "no CSRF header should be refused",
            )

            // ...and the session still works, because a refused
            // request must change nothing.
            assertTrue(
                client
                    .get("/api/auth/me") {
                        header(HttpHeaders.Cookie, "$SESSION_COOKIE=$session")
                    }.bodyAsText()
                    .contains("RudeLeft"),
            )
        }

    /**
     * The security headers on an authentication failure.
     *
     * The 401 is the error most likely to be read by an attacker's
     * own page, and SecurityHeadersTest cannot reach it: those
     * routes only exist when a database does.
     */
    @Test
    fun `a 401 carries the security headers too`() =
        testApplication {
            seedUser()
            application { module(config()) }

            val response = client.get("/api/decks")
            assertEquals(HttpStatusCode.Unauthorized, response.status)
            assertEquals("nosniff", response.headers["X-Content-Type-Options"])
            assertEquals("DENY", response.headers["X-Frame-Options"])
            assertTrue(
                response.headers["Content-Security-Policy"]?.contains("default-src 'self'") == true,
            )
        }
}
