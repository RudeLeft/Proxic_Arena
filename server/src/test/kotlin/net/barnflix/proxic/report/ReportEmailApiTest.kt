package net.barnflix.proxic.report

import io.ktor.client.request.delete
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
import net.barnflix.proxic.Database
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.ServerConfig
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.Accounts
import net.barnflix.proxic.auth.CSRF_COOKIE
import net.barnflix.proxic.auth.CSRF_HEADER
import net.barnflix.proxic.auth.Role
import net.barnflix.proxic.auth.SESSION_COOKIE
import net.barnflix.proxic.module
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * Spec 0148 — the report emails against a real database and the real
 * routes: the switch, and a report sent while the email cannot go.
 */
class ReportEmailApiTest {
    private var container: FreshDatabase? = null
    private val password = "a perfectly fine passphrase"

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        java.io.File("build/test-report-emails/bug-reports").deleteRecursively()
        container =
            TestPostgres.fresh()
        database().use { db ->
            val accounts = Accounts(db.dataSource())
            accounts.createUser("RudeLeft", password, Role.ADMIN)
            accounts.createUser("Pat", password, Role.PLAYER)
        }
    }

    @AfterTest
    fun stop() = container!!.stop()

    private fun config() =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = container!!.jdbcUrl,
            forgeWorkerJar = null,
            dataRoot = "build/test-report-emails",
            secureCookies = false,
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
        )

    private fun database(): Database = Database.connect(config())!!.also { it.migrate() }

    private fun <T> sql(
        query: String,
        read: (java.sql.ResultSet) -> T,
    ): T =
        database().use { db ->
            db.dataSource().connection.use { c -> c.createStatement().executeQuery(query).use(read) }
        }

    private class Session(
        val token: String,
        val csrf: String,
    )

    private suspend fun ApplicationTestBuilder.signIn(
        username: String,
        secret: String = password,
        from: String? = null,
    ): HttpResponse =
        client.post("/api/auth/login") {
            contentType(ContentType.Application.Json)
            from?.let { header("X-Forwarded-For", it) }
            setBody("""{"username":"$username","password":"$secret"}""")
        }

    private suspend fun ApplicationTestBuilder.session(username: String): Session {
        val response = signIn(username)

        fun cookie(name: String) =
            response.headers
                .getAll(HttpHeaders.SetCookie)!!
                .first { it.startsWith("$name=") }
                .substringAfter("=")
                .substringBefore(";")
        return Session(cookie(SESSION_COOKIE), cookie(CSRF_COOKIE))
    }

    private suspend fun ApplicationTestBuilder.call(
        session: Session?,
        method: String,
        path: String,
        json: String? = null,
        csrf: Boolean = true,
    ): HttpResponse {
        val build: io.ktor.client.request.HttpRequestBuilder.() -> Unit = {
            session?.let {
                header(HttpHeaders.Cookie, "$SESSION_COOKIE=${it.token}; $CSRF_COOKIE=${it.csrf}")
                if (csrf) header(CSRF_HEADER, it.csrf)
            }
            json?.let {
                contentType(ContentType.Application.Json)
                setBody(it)
            }
        }
        return when (method) {
            "GET" -> client.get(path, build)
            "PUT" -> client.put(path, build)
            "DELETE" -> client.delete(path, build)
            else -> client.post(path, build)
        }
    }

    /**
     * Spec 0148 — Admin → Reports, "Email new reports": on by default, kept
     * on the server across a restart, recorded when switched; and a report
     * sent while the email account cannot be reached is still saved, with
     * the player's answer unchanged.
     */
    @Test
    fun `the report email switch survives a restart, and a failing email never touches the report`() {
        testApplication {
            application { module(config()) }
            val admin = session("RudeLeft")
            val pat = session("Pat")
            assertTrue(call(admin, "GET", "/api/admin/reports").bodyAsText().contains("\"emailNew\":true"))
            val bad = call(admin, "PUT", "/api/admin/report-emails", """{"on":"maybe"}""")
            assertEquals(HttpStatusCode.BadRequest, bad.status)

            // An email account nobody can reach, and an administrator with an address.
            val saved =
                call(
                    admin,
                    "PUT",
                    "/api/admin/email",
                    """{"host":"127.0.0.1","port":1,"security":"starttls","from":"Proxic Arena <arena@example.com>"}""",
                )
            assertEquals(HttpStatusCode.OK, saved.status, saved.bodyAsText())
            database().use { db ->
                db.dataSource().connection.use { c ->
                    c.createStatement().executeUpdate(
                        "UPDATE app_user SET email = 'owner@example.com' WHERE username = 'RudeLeft'",
                    )
                }
            }
            val sent =
                call(
                    pat,
                    "POST",
                    "/api/reports",
                    """{"kind":"PROBLEM","answers":{"happened":"The chime plays twice."}}""",
                )
            assertEquals(HttpStatusCode.Created, sent.status, sent.bodyAsText())
            assertTrue(Regex("""^\{"number":\d+}$""").matches(sent.bodyAsText()), sent.bodyAsText())
            assertTrue(call(admin, "GET", "/api/admin/reports").bodyAsText().contains("The chime plays twice."))

            val off = call(admin, "PUT", "/api/admin/report-emails", """{"on":false}""")
            assertEquals(HttpStatusCode.OK, off.status)
            assertEquals("""{"on":false}""", off.bodyAsText())
        }
        // A restart: still off.
        testApplication {
            application { module(config()) }
            val admin = session("RudeLeft")
            assertTrue(call(admin, "GET", "/api/admin/reports").bodyAsText().contains("\"emailNew\":false"))
        }
        assertEquals(
            1,
            sql("SELECT count(*) FROM admin_action WHERE action = 'REPORT_EMAILS_OFF'") {
                it.next()
                it.getInt(1)
            },
        )
    }
}
