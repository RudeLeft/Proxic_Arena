package net.barnflix.proxic.auth.signin

import io.ktor.client.request.delete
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
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals

/** The Account page's list of a player's own sign-ins. */
class SignedInListTest {
    private var container: FreshDatabase? = null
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

    private fun HttpResponse.cookie(name: String): String? =
        headers
            .getAll(HttpHeaders.SetCookie)
            ?.firstOrNull { it.startsWith("$name=") }
            ?.substringAfter("=")
            ?.substringBefore(";")
            ?.takeIf { it.isNotBlank() }

    @Test
    fun `a player sees their own sign-ins, ends one, and never touches anybody else's`() =
        testApplication {
            seedUser()
            seedUser("Pat")
            application { module(config()) }

            suspend fun signIn(
                name: String,
                agent: String,
            ): String {
                val answer =
                    client.post("/api/auth/login") {
                        contentType(ContentType.Application.Json)
                        header(HttpHeaders.UserAgent, agent)
                        setBody("""{"email":"${emailOf(name)}","password":"$password"}""")
                    }
                return "$SESSION_COOKIE=${answer.cookie(SESSION_COOKIE)}; $CSRF_COOKIE=t"
            }

            suspend fun list(cookie: String): List<SignedIn> =
                Json
                    .decodeFromString<SignedInResponse>(
                        client.get("/api/auth/sessions") { header(HttpHeaders.Cookie, cookie) }.bodyAsText(),
                    ).signedIn

            suspend fun end(
                cookie: String,
                id: String,
                token: String? = "t",
            ) = client
                .delete("/api/auth/sessions/$id") {
                    header(HttpHeaders.Cookie, cookie)
                    token?.let { header(CSRF_HEADER, it) }
                }.status

            val laptop = signIn("RudeLeft", "Mozilla/5.0 (Windows NT 10.0) Chrome/143.0 Safari/537.36")
            val phone = signIn("RudeLeft", "Mozilla/5.0 (iPhone; CPU like Mac OS X) Version/18 Safari/604.1")
            val pat = signIn("Pat", "curl/8")

            val mine = list(laptop)
            assertEquals(
                listOf(Triple("WINDOWS", "Chrome", true), Triple("IPHONE", "Safari", false)),
                mine.map { Triple(it.device, it.browser, it.here) },
            )
            assertEquals(listOf<String?>(null), list(pat).map { it.device })

            val phoneId = mine[1].sessionId
            assertEquals(HttpStatusCode.NotFound, end(pat, phoneId), "Pat ended RudeLeft's sign-in")
            assertEquals(HttpStatusCode.NotFound, end(laptop, "nonsense"))
            assertEquals(HttpStatusCode.Forbidden, end(laptop, phoneId, token = null))
            assertEquals(2, list(laptop).size)

            assertEquals(HttpStatusCode.NoContent, end(laptop, phoneId))
            assertEquals(1, list(laptop).size)
            val gone = client.get("/api/auth/sessions") { header(HttpHeaders.Cookie, phone) }
            assertEquals(HttpStatusCode.Unauthorized, gone.status)
            assertEquals(HttpStatusCode.NotFound, end(laptop, phoneId))
        }
}
