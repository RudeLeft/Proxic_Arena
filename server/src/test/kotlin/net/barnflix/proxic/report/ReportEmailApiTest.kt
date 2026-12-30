package net.barnflix.proxic.report

import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpStatusCode
import io.ktor.server.testing.testApplication
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TEST_PASSWORD
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.call
import net.barnflix.proxic.createUser
import net.barnflix.proxic.module
import net.barnflix.proxic.session
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * The report emails against a real database and the real
 * routes: the switch, and a report sent while the email cannot go.
 */
class ReportEmailApiTest {
    private var container: FreshDatabase? = null
    private val password = TEST_PASSWORD

    @BeforeTest
    fun start() {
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
    fun stop() {
        container?.stop()
    }

    private fun config() = container!!.config("build/test-report-emails")

    private fun database(): Database = Database.connect(config())!!.also { it.migrate() }

    private fun <T> sql(
        query: String,
        read: (java.sql.ResultSet) -> T,
    ): T =
        database().use { db ->
            db.dataSource().connection.use { c -> c.createStatement().executeQuery(query).use(read) }
        }

    /**
     * Admin → Reports, "Email new reports": on by default, kept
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
            // (RudeLeft's address is the one it signs in with.)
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
