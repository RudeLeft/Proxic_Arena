package net.barnflix.proxic.auth.signin

import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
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

/** Guessing a password: every guess counts, however it is sent, and an endless email fills nothing. */
class GuessingTest {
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
            dataRoot = "build/test-guessing",
            // The test engine is not HTTPS, so a Secure cookie would be
            // dropped and every test here would fail for the wrong
            // reason. Production keeps it on (§3.23).
            secureCookies = false,
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
        )

    private fun seedUser() =
        Database.connect(config())!!.use { database ->
            database.migrate()
            Accounts(database.dataSource()).createUser("RudeLeft", password, Role.ADMIN)
        }

    private suspend fun ApplicationTestBuilder.guess(saidToBeFrom: String? = null): HttpStatusCode =
        client
            .post("/api/auth/login") {
                saidToBeFrom?.let { header("X-Forwarded-For", it) }
                contentType(ContentType.Application.Json)
                setBody("""{"email":"${emailOf("RudeLeft")}","password":"not the password at all"}""")
            }.status

    @Test
    fun `guesses sent together are counted like guesses sent in turn`() =
        testApplication {
            seedUser()
            application { module(config()) }
            startApplication()
            val answers = coroutineScope { List(30) { async { guess() } }.awaitAll() }
            assertEquals(
                mapOf(HttpStatusCode.Unauthorized to 10, HttpStatusCode.TooManyRequests to 20),
                answers.groupingBy { it }.eachCount(),
            )
        }

    @Test
    fun `naming another address in a header does not start the count again`() =
        testApplication {
            seedUser()
            application { module(config()) }
            repeat(10) { assertEquals(HttpStatusCode.Unauthorized, guess("10.9.8.$it")) }
            assertEquals(HttpStatusCode.TooManyRequests, guess("10.9.8.99"))
        }

    @Test
    fun `an endless email is refused like any other, and only an address's length of it is kept`() =
        testApplication {
            seedUser()
            application { module(config()) }
            val response =
                client.post("/api/auth/login") {
                    contentType(ContentType.Application.Json)
                    setBody("""{"email":"${"a".repeat(200_000)}@example.com","password":"$password"}""")
                }
            assertEquals(HttpStatusCode.Unauthorized, response.status)
            val kept =
                Database.connect(config())!!.use { database ->
                    database.dataSource().connection.use { c ->
                        c.createStatement().use { s ->
                            s.executeQuery("SELECT max(length(username)) FROM sign_in_event").use { rows ->
                                rows.next()
                                rows.getInt(1)
                            }
                        }
                    }
                }
            assertEquals(254, kept)
        }
}
