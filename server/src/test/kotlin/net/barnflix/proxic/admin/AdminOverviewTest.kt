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
import io.ktor.http.isSuccess
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.AccountStatus
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.signin.CSRF_COOKIE
import net.barnflix.proxic.auth.signin.CSRF_HEADER
import net.barnflix.proxic.auth.signin.SESSION_COOKIE
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.deck.DeckAuthorization
import net.barnflix.proxic.emailOf
import net.barnflix.proxic.module
import net.barnflix.proxic.room.RoomResult
import net.barnflix.proxic.room.RoomService
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.time.Instant
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * P11-E7 — the Admin page reads only the open tab's list, and its tiles and
 * tab counts from one small answer: the same numbers it counted itself from
 * all seven lists (`overview.ts`, `signIns.ts`). Who may read it
 * is in AdminApiTest's every-route test.
 */
class AdminOverviewTest {
    private var container: FreshDatabase? = null
    private val password = "a perfectly fine passphrase"

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh()
        database().use { db ->
            val accounts = Accounts(db.dataSource())
            accounts.createUser("RudeLeft", password, Role.ADMIN)
            val pat = accounts.createUser("Pat", password, Role.PLAYER)
            val sam = accounts.createUser("Sam", password, Role.PLAYER)
            accounts.setStatus(sam.userId, AccountStatus.DISABLED)
            val rooms = RoomService(db.dataSource(), DeckAuthorization(db.dataSource()))
            assertTrue(rooms.create(pat.userId, "Pat's table") is RoomResult.Ok)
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
            dataRoot = "build/test-admin-overview",
            secureCookies = false,
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
        )

    private fun database(): Database = Database.connect(config())!!.also { it.migrate() }

    private suspend fun ApplicationTestBuilder.signIn(
        username: String,
        secret: String = password,
    ): HttpResponse =
        client.post("/api/auth/login") {
            contentType(ContentType.Application.Json)
            setBody("""{"email":"${emailOf(username)}","password":"$secret"}""")
        }

    private suspend fun ApplicationTestBuilder.overview(
        cookies: String,
        csrf: String,
        query: String,
    ): HttpResponse =
        client.get("/api/admin/overview$query") {
            header(HttpHeaders.Cookie, cookies)
            header(CSRF_HEADER, csrf)
        }

    private fun numbers(body: String) = Json.parseToJsonElement(body) as JsonObject

    @Test
    fun `the overview counts what the lists hold, from the start of the viewer's day`() =
        testApplication {
            application { module(config()) }
            signIn("Pat", "a wrong password")
            signIn("nobody-here", "whatever it is")
            signIn("Pat")
            val admin = signIn("RudeLeft")

            fun cookie(name: String) =
                admin.headers
                    .getAll(HttpHeaders.SetCookie)!!
                    .first { it.startsWith("$name=") }
                    .substringAfter("=")
                    .substringBefore(";")
            val csrf = cookie(CSRF_COOKIE)
            val cookies = "$SESSION_COOKIE=${cookie(SESSION_COOKIE)}; $CSRF_COOKIE=$csrf"
            val hourAgo = Instant.now().minusSeconds(3600)

            val today = overview(cookies, csrf, "?since=$hourAgo")
            assertEquals(HttpStatusCode.OK, today.status, today.bodyAsText())
            val n = numbers(today.bodyAsText())
            val expected =
                mapOf(
                    "accounts" to "2",
                    "disabled" to "1",
                    "rooms" to "1",
                    "playing" to "0",
                    "games" to "0",
                    "gamesToday" to "0",
                    // pat, nobody-here, rudeleft: by the email tried, in any case.
                    "signInNames" to "3",
                    "signedInToday" to "2",
                    "failedToday" to "2",
                    "reports" to "0",
                    "newReports" to "0",
                    // Spec 0139.
                    "gamesStarted" to "0",
                    "invitesWaiting" to "0",
                )
            for ((key, value) in expected) assertEquals(value, n[key].toString(), key)
            assertTrue(n["server"].toString().contains("\"database\":\"PostgreSQL 18"), n.toString())

            // Spec 0139: an invitation not yet answered is counted for the Accounts section.
            val invited =
                client.post("/api/admin/invites") {
                    header(HttpHeaders.Cookie, cookies)
                    header(CSRF_HEADER, csrf)
                    contentType(ContentType.Application.Json)
                    setBody("""{"email":"finn@example.com","role":"PLAYER"}""")
                }
            assertTrue(invited.status.isSuccess(), invited.bodyAsText())
            val waiting = numbers(overview(cookies, csrf, "?since=$hourAgo").bodyAsText())
            assertEquals("1", waiting["invitesWaiting"].toString())

            // A day that began after every attempt counts none of them today;
            // the 24-hour list still names three.
            val tomorrow = Instant.now().plusSeconds(60)
            val later = numbers(overview(cookies, csrf, "?since=$tomorrow").bodyAsText())
            assertEquals("0", later["signedInToday"].toString())
            assertEquals("0", later["failedToday"].toString())
            assertEquals("3", later["signInNames"].toString())

            assertEquals(HttpStatusCode.BadRequest, overview(cookies, csrf, "").status)
            assertEquals(HttpStatusCode.BadRequest, overview(cookies, csrf, "?since=yesterday").status)
        }

    /** F-0241-F (C30) -- a busy day: more than the lists hold (50 games, 200 sign-ins, 50 invitations). */
    @Test
    fun `a busy day is counted whole, not only as far as the lists go`() =
        testApplication {
            application { module(config()) }
            val admin = signIn("RudeLeft")

            fun cookie(name: String) =
                admin.headers
                    .getAll(HttpHeaders.SetCookie)!!
                    .first { it.startsWith("$name=") }
                    .substringAfter("=")
                    .substringBefore(";")
            val csrf = cookie(CSRF_COOKIE)
            val cookies = "$SESSION_COOKIE=${cookie(SESSION_COOKIE)}; $CSRF_COOKIE=$csrf"
            fill()

            val n = numbers(overview(cookies, csrf, "?since=${Instant.now().minusSeconds(3600)}").bodyAsText())
            val expected =
                mapOf(
                    "gamesToday" to "60",
                    "didNotStart" to "20",
                    // 240 made up and RudeLeft's own.
                    "signInNames" to "241",
                    "signedInToday" to "121",
                    "failedToday" to "120",
                    "invitesWaiting" to "55",
                    // The tab's own count is the list it opens.
                    "games" to "50",
                )
            for ((key, value) in expected) assertEquals(value, n[key].toString(), key)
        }

    /** 60 games (20 never started), 240 sign-in attempts by 240 names (half refused), 55 invitations. */
    private fun fill() =
        database().use { db ->
            db.dataSource().connection.use { connection ->
                connection.createStatement().use { statement ->
                    val room = "(SELECT room_id FROM room LIMIT 1)"
                    val host = "(SELECT host_user_id FROM room LIMIT 1)"
                    statement.executeUpdate(
                        """
                        WITH made AS (
                            INSERT INTO match_setup (setup_id, room_id, status, preset_id, source_room_revision)
                            SELECT gen_random_uuid(), $room, 'CONSUMED', 'OPEN_FORMAT_1V1', 1
                              FROM generate_series(1, 60) RETURNING setup_id)
                        INSERT INTO match (match_id, setup_id, room_id, status, preset_id, ended_at,
                                           forge_commit, forge_release, worker_protocol_version,
                                           public_protocol_version)
                        SELECT gen_random_uuid(), setup_id, $room,
                               CASE WHEN row_number() OVER () <= 20 THEN 'FAILED_STARTUP' ELSE 'ENDED' END,
                               'OPEN_FORMAT_1V1', now(), 'x', 'x', 1, 1
                          FROM made
                        """.trimIndent(),
                    )
                    statement.executeUpdate(
                        "INSERT INTO sign_in_event (kind, username) " +
                            "SELECT CASE WHEN i % 2 = 0 THEN 'SIGNED_IN' ELSE 'FAILED' END, " +
                            "'name' || i || '@example.test' FROM generate_series(1, 240) i",
                    )
                    statement.executeUpdate(
                        "INSERT INTO account_invite (invite_id, token_hash, email, role, invited_by, expires_at) " +
                            "SELECT gen_random_uuid(), 'hash' || i, 'guest' || i || '@example.test', 'PLAYER', " +
                            "$host, now() + interval '1 day' FROM generate_series(1, 55) i",
                    )
                }
            }
        }
}
