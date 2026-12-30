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
import net.barnflix.proxic.TEST_PASSWORD
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.module
import net.barnflix.proxic.signInBody
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals

/** Guessing a password: every guess counts, however it is sent, and an endless email fills nothing. */
class GuessingTest {
    private var container: FreshDatabase? = null
    private val password = TEST_PASSWORD

    @BeforeTest
    fun start() {
        container =
            TestPostgres.fresh()
    }

    @AfterTest
    fun stop() {
        container?.stop()
    }

    private fun config() = container!!.config("build/test-guessing")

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
                setBody(signInBody("RudeLeft", "not the password at all"))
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
    fun `an endless email is refused like any other, and is not kept`() =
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
                            s.executeQuery("SELECT username FROM sign_in_event").use { rows ->
                                rows.next()
                                rows.getString(1)
                            }
                        }
                    }
                }
            assertEquals("(not an email)", kept)
        }
}
