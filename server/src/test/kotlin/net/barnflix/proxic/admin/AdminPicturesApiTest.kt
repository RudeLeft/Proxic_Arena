package net.barnflix.proxic.admin

import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.testing.testApplication
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TEST_PASSWORD
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.call
import net.barnflix.proxic.cards.CardFixtures
import net.barnflix.proxic.cards.CardListStore
import net.barnflix.proxic.cards.CardRow
import net.barnflix.proxic.createUser
import net.barnflix.proxic.module
import net.barnflix.proxic.session
import java.util.UUID
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * The Admin page's Card pictures panel (state, Stop, Resume)
 * and a printing's picture by its id, through the real server. Every admin
 * route refusing players and strangers is AdminApiTest's (its route list
 * names these three).
 */
class AdminPicturesApiTest {
    private var container: FreshDatabase? = null
    private val password = TEST_PASSWORD

    @BeforeTest
    fun start() {
        container = TestPostgres.fresh()
        database().use { Accounts(it.dataSource()).createUser("RudeLeft", password, Role.ADMIN) }
    }

    @AfterTest
    fun stop() {
        container?.stop()
    }

    private fun config(pictureCopy: Boolean = false) =
        container!!.config("build/test-admin-pictures").copy(
            pictureCopy = pictureCopy,
        )

    private fun database(): Database = Database.connect(config())!!.also { it.migrate() }

    private fun <T> sql(
        query: String,
        read: (java.sql.ResultSet) -> T,
    ): T =
        database().use { db ->
            db.dataSource().connection.use { c -> c.createStatement().executeQuery(query).use(read) }
        }

    /** The Card pictures panel with the copy off (as in tests): off, and Stop says so. */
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
     * With the copy on: the panel, Stop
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
                CardListStore(db.dataSource()).load(1, sequenceOf(row))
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
                    header(HttpHeaders.Cookie, admin.cookie)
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
