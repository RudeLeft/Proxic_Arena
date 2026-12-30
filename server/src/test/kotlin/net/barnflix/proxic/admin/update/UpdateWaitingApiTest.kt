package net.barnflix.proxic.admin.update

import io.ktor.client.plugins.websocket.webSocket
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
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.Session
import net.barnflix.proxic.TEST_PASSWORD
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.signin.CSRF_HEADER
import net.barnflix.proxic.auth.signin.SESSION_COOKIE
import net.barnflix.proxic.await
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.module
import net.barnflix.proxic.session
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import io.ktor.client.plugins.websocket.WebSockets as ClientWebSockets

/**
 * "Update waiting", through the real server: the switch is an
 * administrator's, every open page hears it change at once and
 * a page opened while it is on hears it on connect, and the
 * Admin page is told which games are still running -- none, here, which
 * is the page's "safe to update now".
 */
class UpdateWaitingApiTest {
    private var container: FreshDatabase? = null
    private val password = TEST_PASSWORD

    @BeforeTest
    fun start() {
        container = TestPostgres.fresh()
        Database.connect(config())!!.use { db ->
            db.migrate()
            val accounts = Accounts(db.dataSource())
            accounts.createUser("RudeLeft", password, Role.ADMIN)
            accounts.createUser("Pat", password, Role.PLAYER)
            accounts.createUser("Sam", password, Role.PLAYER)
        }
    }

    @AfterTest
    fun stop() {
        container?.stop()
    }

    private fun config() = container!!.config("build/test-update-waiting")

    private suspend fun ApplicationTestBuilder.switch(
        session: Session,
        on: Boolean,
        csrf: Boolean = true,
    ): HttpResponse =
        client.post("/api/admin/update-waiting") {
            header(HttpHeaders.Cookie, session.cookie)
            if (csrf) header(CSRF_HEADER, session.csrf)
            contentType(ContentType.Application.Json)
            setBody("""{"on":$on}""")
        }

    private suspend fun ApplicationTestBuilder.state(session: Session): HttpResponse =
        client.get("/api/admin/update-waiting") {
            header(HttpHeaders.Cookie, session.cookie)
        }

    private val json = Json { ignoreUnknownKeys = true }

    @Test
    fun `only an administrator can switch it, and only with the CSRF token`() =
        testApplication {
            application { module(config()) }
            val pat = session("Pat")
            assertEquals(HttpStatusCode.Forbidden, switch(pat, on = true).status)
            assertEquals(HttpStatusCode.Forbidden, state(pat).status)
            val admin = session("RudeLeft")
            assertEquals(HttpStatusCode.Forbidden, switch(admin, on = true, csrf = false).status)
            // Nothing moved.
            assertTrue(state(admin).bodyAsText().contains("\"on\":false"))
        }

    @Test
    fun `every open page hears it switched on and off, and a new page hears it is on`() =
        testApplication {
            application { module(config()) }
            val wsClient = createClient { install(ClientWebSockets) }
            val admin = session("RudeLeft")
            val pat = session("Pat")
            val sam = session("Sam")

            // No game is running: the page's "safe to update now".
            // And no room is open either: "safe".
            val idle = state(admin).bodyAsText()
            assertTrue(idle.contains("\"on\":false") && idle.contains("\"games\":[]"), idle)
            assertTrue(idle.contains("\"safe\":true"), idle)

            wsClient.webSocket("/ws/user", { header(HttpHeaders.Cookie, "$SESSION_COOKIE=${pat.token}") }) {
                // Sent on arrival after the welcome's UPDATE_WAITING: that one is past.
                await("STANDINGS")

                assertEquals(HttpStatusCode.OK, switch(admin, on = true).status)
                val switchedOn = await("UPDATE_WAITING")
                assertEquals(true, switchedOn["on"]!!.jsonPrimitive.boolean)

                // A page opened while it waits is told on connect (another
                // player's, so Pat's page hears only the switch itself).
                wsClient.webSocket("/ws/user", { header(HttpHeaders.Cookie, "$SESSION_COOKIE=${sam.token}") }) {
                    val told = await("UPDATE_WAITING")
                    assertEquals(true, told["on"]!!.jsonPrimitive.boolean)
                }

                assertEquals(HttpStatusCode.OK, switch(admin, on = false).status)
                val switchedOff = await("UPDATE_WAITING")
                assertEquals(false, switchedOff["on"]!!.jsonPrimitive.boolean)
            }
            assertTrue(state(admin).bodyAsText().contains("\"on\":false"))
        }

    private suspend fun ApplicationTestBuilder.openRoom(session: Session): HttpResponse =
        client.post("/api/rooms") {
            header(HttpHeaders.Cookie, session.cookie)
            header(CSRF_HEADER, session.csrf)
            contentType(ContentType.Application.Json)
            setBody("{}")
        }

    /**
     * Through the real route: no room opens while the hold is
     * on, and the Admin page counts an open room as not safe and lists it
     * with the time the hold closes it.
     */
    @Test
    fun `no room opens while an update is coming, and an open room is not safe`() =
        testApplication {
            application { module(config()) }
            val admin = session("RudeLeft")
            val pat = session("Pat")
            val sam = session("Sam")

            assertEquals(HttpStatusCode.Created, openRoom(pat).status)
            assertEquals(HttpStatusCode.OK, switch(admin, on = true).status)
            val refused = openRoom(sam)
            assertEquals(HttpStatusCode.Conflict, refused.status)
            val body = refused.bodyAsText()
            assertTrue(
                body.contains("UPDATE_WAITING") && body.contains("New games start again in a few minutes."),
                body,
            )

            val view = json.parseToJsonElement(state(admin).bodyAsText()).jsonObject
            assertEquals(false, view["safe"]!!.jsonPrimitive.boolean)
            val rooms = view["rooms"]!!.toString()
            assertTrue(rooms.contains("Pat") && rooms.contains("closesAt"), rooms)

            assertEquals(HttpStatusCode.OK, switch(admin, on = false).status)
            assertEquals(HttpStatusCode.Created, openRoom(sam).status)
        }
}
