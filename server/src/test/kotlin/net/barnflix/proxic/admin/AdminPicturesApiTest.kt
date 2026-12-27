package net.barnflix.proxic.admin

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
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.signin.CSRF_COOKIE
import net.barnflix.proxic.auth.signin.CSRF_HEADER
import net.barnflix.proxic.auth.signin.SESSION_COOKIE
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.cards.CardFixtures
import net.barnflix.proxic.cards.CardListStore
import net.barnflix.proxic.cards.CardRow
import net.barnflix.proxic.createUser
import net.barnflix.proxic.emailOf
import net.barnflix.proxic.module
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.util.UUID
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * Spec 0270 -- the Admin page's Card pictures panel (state, Stop, Resume)
 * and a printing's picture by its id, through the real server. Every admin
 * route refusing players and strangers is AdminApiTest's (its route list
 * names these three).
 */
class AdminPicturesApiTest {
    private var container: FreshDatabase? = null
    private val password = "a perfectly fine passphrase"

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh()
        database().use { Accounts(it.dataSource()).createUser("RudeLeft", password, Role.ADMIN) }
    }

    @AfterTest
    fun stop() = container!!.stop()

    private fun config(pictureCopy: Boolean = false) =
        ServerConfig(
            pictureCopy = pictureCopy,
            host = "0.0.0.0",
            port = 0,
            databaseUrl = container!!.jdbcUrl,
            forgeWorkerJar = null,
            dataRoot = "build/test-admin-pictures",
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

    private suspend fun ApplicationTestBuilder.session(username: String): Session {
        val response =
            client.post("/api/auth/login") {
                contentType(ContentType.Application.Json)
                setBody("""{"email":"${emailOf(username)}","password":"$password"}""")
            }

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
    ): HttpResponse {
        val build: io.ktor.client.request.HttpRequestBuilder.() -> Unit = {
            session?.let {
                header(HttpHeaders.Cookie, "$SESSION_COOKIE=${it.token}; $CSRF_COOKIE=${it.csrf}")
                header(CSRF_HEADER, it.csrf)
            }
        }
        return if (method == "GET") client.get(path, build) else client.post(path, build)
    }

    /** Spec 0270, F-0270-J -- the Card pictures panel with the copy off (as in tests): off, and Stop says so. */
    @Test
    fun `the picture copy's state says it is off, and Stop says why not`() =
        testApplication {
            application { module(config()) }
            val got = call(session("RudeLeft"), "GET", "/api/admin/pictures")
            assertEquals(HttpStatusCode.OK, got.status)
            assertTrue(got.bodyAsText().contains("\"on\":false"), got.bodyAsText())
            val stop = call(session("RudeLeft"), "POST", "/api/admin/pictures/stop")
            assertEquals(HttpStatusCode.Conflict, stop.status)
            assertTrue(stop.bodyAsText().contains("doesn't copy Scryfall's pictures"), stop.bodyAsText())
        }

    /**
     * Spec 0270, F-0270-J and F-0270-G -- with the copy on: the panel, Stop
     * and Resume (kept in the database); a copied printing's picture by its
     * id redirects to the picture's own address, one the list does not know
     * is 404, and nobody signed out may ask.
     */
    @Test
    fun `with the picture copy on, Stop and Resume work and a printing's picture redirects`() =
        testApplication {
            application { module(config(pictureCopy = true)) }
            val admin = session("RudeLeft")
            val got = call(admin, "GET", "/api/admin/pictures?since=2026-12-23T07:00:00Z").bodyAsText()
            assertTrue(got.contains("\"on\":true") && got.contains("\"stoppedBy\":null"), got)
            val stop = call(admin, "POST", "/api/admin/pictures/stop")
            assertEquals(HttpStatusCode.Accepted, stop.status)
            assertTrue(stop.bodyAsText().contains("\"stoppedBy\":\"ADMIN\""), stop.bodyAsText())
            assertEquals(
                "ADMIN",
                sql("SELECT stopped_by FROM picture_copy_state") {
                    it.next()
                    it.getString(1)
                },
            )
            val resume = call(admin, "POST", "/api/admin/pictures/resume")
            assertEquals(HttpStatusCode.Accepted, resume.status)
            assertTrue(resume.bodyAsText().contains("\"stoppedBy\":null"), resume.bodyAsText())

            // A printing of the live list, copied: its picture by id is a redirect to the picture's address.
            val row =
                CardRow.from(
                    CardFixtures.cards.first {
                        it["image_uris"] !=
                            null
                    },
                )
            val sha = "b".repeat(64)
            database().use { db ->
                net.barnflix.proxic.cards
                    .CardListStore(db.dataSource())
                    .load(1, sequenceOf(row))
                db.dataSource().connection.use { c ->
                    c.createStatement().use { s ->
                        s.execute(
                            """
                            UPDATE card_list_state SET live_slot = 1;
                            INSERT INTO art_asset (content_sha256, byte_size) VALUES ('$sha', 10);
                            INSERT INTO card_picture (printing_id, face, full_sha256, source, byte_size, copied_at, copied_by)
                            VALUES ('${row.id}', 0, '$sha', '${row.imagePng}', 10, now(), 'FILL')
                            """.trimIndent(),
                        )
                    }
                }
            }
            val noFollow = createClient { followRedirects = false }
            val picture =
                noFollow.get("/api/card-pictures/${row.id}?size=full") {
                    header(HttpHeaders.Cookie, "$SESSION_COOKIE=${admin.token}; $CSRF_COOKIE=${admin.csrf}")
                }
            assertEquals(HttpStatusCode.Found, picture.status)
            assertEquals("/api/pictures/$sha?size=full", picture.headers[HttpHeaders.Location])
            assertEquals(
                HttpStatusCode.NotFound,
                call(admin, "GET", "/api/card-pictures/${UUID.randomUUID()}").status,
                "a printing the list does not know",
            )
            assertEquals(HttpStatusCode.Unauthorized, call(null, "GET", "/api/card-pictures/${row.id}").status)
        }
}
