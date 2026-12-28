package net.barnflix.proxic.admin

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
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.NoEmailYet
import net.barnflix.proxic.auth.signin.CSRF_COOKIE
import net.barnflix.proxic.auth.signin.CSRF_HEADER
import net.barnflix.proxic.auth.signin.PasswordHasher
import net.barnflix.proxic.auth.signin.SESSION_COOKIE
import net.barnflix.proxic.module
import net.barnflix.proxic.start.ServerConfig
import org.flywaydb.core.Flyway
import org.flywaydb.core.api.MigrationVersion
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.postgresql.ds.PGSimpleDataSource
import org.testcontainers.DockerClientFactory
import java.util.UUID
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/**
 * Signing in by email, on the Admin page, through the real server, started
 * from a database as a live server held it before V045: an account without
 * an email; an administrator's email change, and the uniqueness of emails
 * and display names (the owner's choice).
 */
class AdminEmailSignInTest {
    private var container: FreshDatabase? = null
    private val password = "a perfectly fine passphrase"
    private val owner = UUID.randomUUID()
    private val pat = UUID.randomUUID()
    private val sam = UUID.randomUUID()

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh(migrated = false)
        // Up to V044, with the accounts a live server had before V045:
        // the owner has an email; Pat has none; Sam has one, and a name.
        val source = source()
        Flyway
            .configure()
            .dataSource(source)
            .locations("classpath:db/migration")
            .target(MigrationVersion.fromVersion("44"))
            .load()
            .migrate()
        val hash = PasswordHasher.hash(password)
        source.connection.use { c ->
            for (account in listOf(
                Quad(owner, "RudeLeft", "owner@example.com", "ADMIN"),
                Quad(pat, "Pat", null, "PLAYER"),
                Quad(sam, "Sam", "sam@example.com", "PLAYER"),
            )) {
                c
                    .prepareStatement(
                        "INSERT INTO app_user (user_id, username, username_normalized, display_name, " +
                            "password_hash, role, status, email) VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', ?)",
                    ).use {
                        it.setObject(1, account.id)
                        it.setString(2, account.name)
                        it.setString(3, account.name.lowercase())
                        it.setString(4, account.name)
                        it.setString(5, hash)
                        it.setString(6, account.role)
                        it.setString(7, account.email)
                        it.executeUpdate()
                    }
            }
        }
    }

    private data class Quad(
        val id: UUID,
        val name: String,
        val email: String?,
        val role: String,
    )

    @AfterTest
    fun stop() {
        container?.stop()
    }

    private fun source() =
        PGSimpleDataSource().apply {
            setURL(container!!.jdbcUrl)
            user = container!!.username
            password = container!!.password
        }

    private fun config() =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = container!!.jdbcUrl,
            forgeWorkerJar = null,
            dataRoot = "build/test-admin-email",
            secureCookies = false,
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
        )

    private suspend fun ApplicationTestBuilder.signIn(name: String): HttpResponse =
        client.post("/api/auth/login") {
            contentType(ContentType.Application.Json)
            setBody("""{"email":"$name","password":"$password"}""")
        }

    private class Session(
        val token: String,
        val csrf: String,
    )

    private suspend fun ApplicationTestBuilder.session(name: String): Session {
        val response = signIn(name)

        fun cookie(cookie: String) =
            response.headers
                .getAll(HttpHeaders.SetCookie)!!
                .first { it.startsWith("$cookie=") }
                .substringAfter("=")
                .substringBefore(";")
        return Session(cookie(SESSION_COOKIE), cookie(CSRF_COOKIE))
    }

    private suspend fun ApplicationTestBuilder.call(
        session: Session,
        method: String,
        path: String,
        json: String? = null,
    ): HttpResponse {
        val build: io.ktor.client.request.HttpRequestBuilder.() -> Unit = {
            header(HttpHeaders.Cookie, "$SESSION_COOKIE=${session.token}; $CSRF_COOKIE=${session.csrf}")
            header(CSRF_HEADER, session.csrf)
            json?.let {
                contentType(ContentType.Application.Json)
                setBody(it)
            }
        }
        return when (method) {
            "GET" -> client.get(path, build)
            "PUT" -> client.put(path, build)
            else -> client.post(path, build)
        }
    }

    @Test
    fun `an account without an email stops nobody, the server starts, and Admin gives it one`() =
        testApplication {
            application { module(config()) }
            startApplication()
            val admin = session("Owner@Example.com")
            assertEquals(HttpStatusCode.OK, signIn("sam@example.com").status, "everyone else signs in")
            val refused = signIn("pat")
            val stranger = signIn("nobody@example.com")
            assertEquals(HttpStatusCode.Unauthorized, refused.status)
            val words = "The email or password you entered is incorrect."
            assertTrue(refused.bodyAsText().contains(words), refused.bodyAsText())
            assertTrue(stranger.bodyAsText().contains(words), "the same as for no account at all")

            val list = call(admin, "GET", "/api/admin/accounts").bodyAsText()
            assertTrue(list.contains("\"email\":\"${NoEmailYet.addressFor(pat)}\""), list)
            assertFalse(list.contains("beforeEmailSignIn") || list.contains("username"), list)
            // Nowhere to send a reset until it has an address.
            val reset = call(admin, "POST", "/api/admin/accounts/$pat/password-reset")
            assertTrue(reset.bodyAsText().contains("NO_EMAIL"), reset.bodyAsText())

            val fixed = call(admin, "PUT", "/api/admin/accounts/$pat/email", """{"email":" Pat@Example.com "}""")
            assertEquals(HttpStatusCode.OK, fixed.status, fixed.bodyAsText())
            assertEquals(HttpStatusCode.OK, signIn("PAT@example.com").status)
        }

    @Test
    fun `an administrator's email change is at once, refused when in use, and names and emails are one account's`() =
        testApplication {
            source().connection.use { c ->
                c.createStatement().use {
                    it.executeUpdate("UPDATE app_user SET email = 'pat@example.com' WHERE user_id = '$pat'")
                }
            }
            application { module(config()) }
            startApplication()
            val admin = session("owner@example.com")

            val taken = call(admin, "PUT", "/api/admin/accounts/$pat/email", """{"email":"OWNER@example.com"}""")
            assertEquals(HttpStatusCode.Conflict, taken.status, taken.bodyAsText())
            assertTrue(taken.bodyAsText().contains("EMAIL_TAKEN"), taken.bodyAsText())
            val moved = call(admin, "PUT", "/api/admin/accounts/$pat/email", """{"email":"pat.new@example.com"}""")
            assertEquals(HttpStatusCode.OK, moved.status, moved.bodyAsText())
            assertEquals(HttpStatusCode.OK, signIn("pat.new@example.com").status, "the new address, at once")
            assertEquals(HttpStatusCode.Unauthorized, signIn("pat@example.com").status, "the old one is done")

            // One name, one player: on Admin's create and rename alike.
            val accounts = "/api/admin/accounts"
            val sameName = """{"email":"kim@example.com","displayName":" sam ","password":"$password"}"""
            val named = call(admin, "POST", accounts, sameName)
            assertEquals(HttpStatusCode.Conflict, named.status, named.bodyAsText())
            assertTrue(named.bodyAsText().contains("Someone already uses that name. Try another."), named.bodyAsText())
            val rename = call(admin, "PUT", "/api/admin/accounts/$pat/display-name", """{"displayName":"SAM"}""")
            assertEquals(HttpStatusCode.Conflict, rename.status, rename.bodyAsText())
            assertTrue(rename.bodyAsText().contains("DISPLAY_NAME_TAKEN"), rename.bodyAsText())
        }
}
