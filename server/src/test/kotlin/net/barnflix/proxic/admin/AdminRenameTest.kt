package net.barnflix.proxic.admin

import io.ktor.client.plugins.websocket.webSocket
import io.ktor.client.request.header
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
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.Session
import net.barnflix.proxic.TEST_PASSWORD
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Renames
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.signin.CSRF_HEADER
import net.barnflix.proxic.auth.signin.SESSION_COOKIE
import net.barnflix.proxic.await
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.base.LogLines
import net.barnflix.proxic.createUser
import net.barnflix.proxic.emailOf
import net.barnflix.proxic.findByName
import net.barnflix.proxic.module
import net.barnflix.proxic.session
import java.util.UUID
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue
import io.ktor.client.plugins.websocket.WebSockets as ClientWebSockets

/**
 * An administrator renames a player: the display name only, the sign-up
 * rule, logged, and the player told once -- at once, or next time.
 */
class AdminRenameTest {
    private var container: FreshDatabase? = null
    private val password = TEST_PASSWORD
    private val log = LogLines()

    @BeforeTest
    fun start() {
        container = TestPostgres.fresh()
        database().use { db ->
            val accounts = Accounts(db.dataSource())
            accounts.createUser("RudeLeft", password, Role.ADMIN)
            accounts.createUser("Pat", password, Role.PLAYER)
        }
    }

    @AfterTest
    fun stop() {
        log.close()
        container?.stop()
    }

    private fun config() = container!!.config("build/test-admin-rename")

    private fun database(): Database = Database.connect(config())!!.also { it.migrate() }

    private fun user(username: String) = database().use { Accounts(it.dataSource()).findByName(username)!! }

    private fun pending(userId: UUID): String? =
        database().use { db ->
            db.dataSource().connection.use { c ->
                c.prepareStatement("SELECT renamed_notice FROM app_user WHERE user_id = ?").use {
                    it.setObject(1, userId)
                    it.executeQuery().use { rows -> rows.next().let { rows.getString(1) } }
                }
            }
        }

    private suspend fun ApplicationTestBuilder.rename(
        session: Session,
        userId: Any,
        name: String,
    ): HttpResponse =
        client.put("/api/admin/accounts/$userId/display-name") {
            header(HttpHeaders.Cookie, session.cookie)
            header(CSRF_HEADER, session.csrf)
            contentType(ContentType.Application.Json)
            setBody("""{"displayName":"$name"}""")
        }

    @Test
    fun `an administrator renames a player, by the sign-up rule, and it is logged`() =
        testApplication {
            application { module(config()) }
            val admin = session("RudeLeft")
            val pat = user("Pat")

            assertEquals(HttpStatusCode.Forbidden, rename(session("Pat"), pat.userId, "Patty").status)
            val tooLong = rename(admin, pat.userId, "Thirteen chrs")
            assertEquals(HttpStatusCode.UnprocessableEntity, tooLong.status)
            assertTrue(tooLong.bodyAsText().contains("INVALID_DISPLAY_NAME"), tooLong.bodyAsText())
            assertEquals(HttpStatusCode.NotFound, rename(admin, UUID.randomUUID(), "Patty").status)

            val done = rename(admin, pat.userId, "  Patty ")
            assertEquals(HttpStatusCode.OK, done.status, done.bodyAsText())
            assertTrue(done.bodyAsText().contains("Pat is now Patty."), done.bodyAsText())
            val after = user("Pat")
            assertEquals("Patty", after.displayName)
            assertEquals(emailOf("Pat"), after.email, "the email they sign in with must never change")

            val events = log.lines.filter { it.startsWith("auth event=") }
            assertTrue(
                events.any { it.contains("DISPLAY_NAME_CHANGED") && it.contains("by=${emailOf("RudeLeft")}") },
                "no DISPLAY_NAME_CHANGED by the administrator: $events",
            )
            assertEquals("Patty", pending(pat.userId), "the player's notice should wait")
        }

    @Test
    fun `a player renamed while away is told once when they connect`() =
        testApplication {
            application { module(config()) }
            val pat = user("Pat")
            assertEquals(HttpStatusCode.OK, rename(session("RudeLeft"), pat.userId, "Patty").status)
            val client = createClient { install(ClientWebSockets) }
            val patToken = session("Pat").token

            client.webSocket("/ws/user", { header(HttpHeaders.Cookie, "$SESSION_COOKIE=$patToken") }) {
                val told = await("RENAMED")
                assertEquals("Patty", told["displayName"]!!.jsonPrimitive.content)
            }
            assertNull(pending(pat.userId), "told, so the notice must be gone")
            assertNull(database().use { Renames(it.dataSource()).takeNotice(pat.userId) })
        }

    @Test
    fun `a player renamed while here is told at once`() =
        testApplication {
            application { module(config()) }
            val pat = user("Pat")
            val admin = session("RudeLeft")
            val client = createClient { install(ClientWebSockets) }
            val patToken = session("Pat").token

            client.webSocket("/ws/user", { header(HttpHeaders.Cookie, "$SESSION_COOKIE=$patToken") }) {
                await("PRESENCE")
                assertEquals(HttpStatusCode.OK, rename(admin, pat.userId, "Patty").status)
                val told = await("RENAMED")
                assertEquals("Patty", told["displayName"]!!.jsonPrimitive.content)
            }
            assertNull(pending(pat.userId), "told, so the notice must be gone")
        }

    @Test
    fun `an administrator renaming themselves is not told`() =
        testApplication {
            application { module(config()) }
            val me = user("RudeLeft")
            assertEquals(HttpStatusCode.OK, rename(session("RudeLeft"), me.userId, "Rude").status)
            assertEquals("Rude", user("RudeLeft").displayName)
            assertNull(pending(me.userId))
        }
}
