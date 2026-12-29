package net.barnflix.proxic.admin

import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.serialization.kotlinx.json.json
import io.ktor.server.application.createApplicationPlugin
import io.ktor.server.application.install
import io.ktor.server.plugins.contentnegotiation.ContentNegotiation
import io.ktor.server.routing.routing
import io.ktor.server.testing.testApplication
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Renames
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.accounts.User
import net.barnflix.proxic.auth.signin.CSRF_COOKIE
import net.barnflix.proxic.auth.signin.CSRF_HEADER
import net.barnflix.proxic.auth.signin.SESSION_COOKIE
import net.barnflix.proxic.auth.signin.Sessions
import net.barnflix.proxic.auth.signin.SignInLog
import net.barnflix.proxic.auth.signin.useCookies
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.deck.DeckAuthorization
import net.barnflix.proxic.match.launch.MatchControl
import net.barnflix.proxic.match.records.GameRecords
import net.barnflix.proxic.match.records.MatchStore
import net.barnflix.proxic.match.records.stillPlayed
import net.barnflix.proxic.room.RoomService
import net.barnflix.proxic.room.SilentAnnouncer
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.util.UUID
import java.util.concurrent.CopyOnWriteArrayList
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** The Admin page's changes and its Games list, against a real database. */
class AdminServicesTest {
    private var container: FreshDatabase? = null
    private var database: Database? = null
    private val password = "a perfectly fine passphrase"
    private lateinit var admin: User
    private lateinit var pat: User

    private fun config() =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = container!!.jdbcUrl,
            forgeWorkerJar = null,
            dataRoot = "build/test-admin-services",
            secureCookies = false,
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
        )

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh()
        database = Database.connect(config())!!.also { it.migrate() }
        val accounts = Accounts(source())
        admin = accounts.createUser("RudeLeft", password, Role.ADMIN)
        pat = accounts.createUser("Pat", password, Role.PLAYER)
    }

    @AfterTest
    fun stop() {
        database?.close()
        container?.stop()
    }

    private fun source() = database!!.dataSource()

    @Test
    fun `the lobby is told of a change before the administrator is answered`() {
        val order = CopyOnWriteArrayList<String>()
        val sessions = Sessions(source())
        val services =
            AdminServices(
                config = config(),
                sessions = sessions,
                adminAccounts = AdminAccounts(source(), Accounts(source(), sessions), sessions),
                rooms =
                    AdminRooms(
                        RoomService(source(), DeckAuthorization(source())),
                        MatchStore(source()),
                        MatchControl.NONE,
                        SilentAnnouncer,
                    ),
                records =
                    AdminRecords(
                        AdminActions(source()),
                        SignInLog(source()),
                        AdminMatches(source(), GameRecords(config().dataRoot)),
                    ),
                serverState = { error("not asked") },
                accountsChanged = { order += "told" },
                renames = Renames(source()),
                renamed = { order += "renamed" },
            )
        val answers = createApplicationPlugin("Answers") { onCallRespond { _, _ -> order += "answered" } }
        testApplication {
            application {
                useCookies(secure = false)
                install(ContentNegotiation) { json() }
                install(answers)
                routing { adminRoutes(services) }
            }
            val token = sessions.open(admin.userId).second

            fun io.ktor.client.request.HttpRequestBuilder.asAdmin(body: String) {
                header(HttpHeaders.Cookie, "$SESSION_COOKIE=$token; $CSRF_COOKIE=csrf")
                header(CSRF_HEADER, "csrf")
                contentType(ContentType.Application.Json)
                setBody(body)
            }

            val disabled = client.put("/admin/accounts/${pat.userId}/status") { asAdmin("""{"status":"DISABLED"}""") }
            assertEquals(HttpStatusCode.OK, disabled.status)
            assertEquals(listOf("told", "answered"), order.toList())

            order.clear()
            val made =
                client.post("/admin/accounts") {
                    asAdmin(
                        """{"email":"sam@example.test","displayName":"Sam","password":"$password","role":"PLAYER"}""",
                    )
                }
            assertEquals(HttpStatusCode.Created, made.status)
            assertEquals(listOf("told", "answered"), order.toList())

            order.clear()
            val renamed =
                client.put("/admin/accounts/${pat.userId}/display-name") { asAdmin("""{"displayName":"Patsy"}""") }
            assertEquals(HttpStatusCode.OK, renamed.status)
            assertEquals(listOf("told", "renamed", "answered"), order.toList())
        }
    }

    @Test
    fun `the games list names the winner whatever is in their name, the newest games only`() {
        games(3)
        val list = AdminMatches(source(), GameRecords(config().dataRoot)).list(limit = 2)
        assertEquals(listOf("A|2=B vs Pat", "A|2=B vs Pat"), list.map { it.players })
        assertEquals(listOf("A|2=B won on turn 1", "A|2=B won on turn 2"), list.map { it.ending })
    }

    @Test
    fun `a running game offers no record, and one that is over does`() {
        games(1)
        val records = GameRecords(config().dataRoot)
        val matches = AdminMatches(source(), records)
        val id = UUID.fromString(matches.list().single().matchId)
        records.fileFor(id).apply { parentFile.mkdirs() }.writeText("both hands")
        assertEquals(10L, matches.list().single().recordBytes)
        for (status in listOf("LAUNCHING", "RUNNING")) {
            source().connection.use {
                it.createStatement().execute(
                    "UPDATE match SET status = '$status', ended_at = NULL",
                )
            }
            assertEquals(null, matches.list().single().recordBytes, status)
            assertTrue(source().stillPlayed(id), status)
        }
    }

    /** [count] finished games, each a minute older than the last: game n lasted n turns. */
    private fun games(count: Int) =
        source().connection.use { connection ->
            connection.createStatement().use {
                it.execute(
                    """
                    INSERT INTO room (room_id, host_user_id, preset_id, desired_player_count, status)
                    VALUES (gen_random_uuid(), '${pat.userId}', 'OPEN_FORMAT_1V1', 2, 'OPEN');
                    INSERT INTO match_setup (setup_id, room_id, status, preset_id, source_room_revision)
                    SELECT gen_random_uuid(), room_id, 'CONSUMED', 'OPEN_FORMAT_1V1', 1
                      FROM room, generate_series(1, $count);
                    INSERT INTO match (match_id, setup_id, room_id, status, preset_id, created_at, ended_at,
                                       result_summary, forge_commit, forge_release, worker_protocol_version,
                                       public_protocol_version)
                    SELECT gen_random_uuid(), setup_id, room_id, 'ENDED', 'OPEN_FORMAT_1V1',
                           now() - n * interval '1 minute', now(), 'winner:seat 1 on turn ' || n, 'x', 'x', 1, 1
                      FROM (SELECT *, row_number() OVER () AS n FROM match_setup) s;
                    INSERT INTO match_participant (match_id, user_id, seat_number, deck_name_snapshot,
                                                   display_name_snapshot)
                    SELECT match_id, '${admin.userId}'::uuid, 1, 'Deck', 'A|2=B' FROM match
                    UNION ALL SELECT match_id, '${pat.userId}'::uuid, 2, 'Deck', 'Pat' FROM match
                    """.trimIndent(),
                )
            }
        }
}
