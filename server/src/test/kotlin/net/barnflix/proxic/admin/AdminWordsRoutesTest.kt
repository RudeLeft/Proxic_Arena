package net.barnflix.proxic.admin

import io.ktor.client.request.get
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpStatusCode
import io.ktor.server.testing.testApplication
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TEST_PASSWORD
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.base.LogLines
import net.barnflix.proxic.call
import net.barnflix.proxic.createUser
import net.barnflix.proxic.findByName
import net.barnflix.proxic.match.launch.Match
import net.barnflix.proxic.match.launch.MatchAnnouncer
import net.barnflix.proxic.match.launch.MatchStatus
import net.barnflix.proxic.match.live.LiveMatch
import net.barnflix.proxic.match.live.MatchEndings
import net.barnflix.proxic.match.records.MatchRecords
import net.barnflix.proxic.match.worker.GameOutcome
import net.barnflix.proxic.match.worker.MatchWorker
import net.barnflix.proxic.module
import net.barnflix.proxic.room.RoomService
import net.barnflix.proxic.session
import java.util.UUID
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/**
 * The Admin API's sentences, exact, on a
 * real server and database.
 */
class AdminWordsRoutesTest {
    private var container: FreshDatabase? = null
    private val password = TEST_PASSWORD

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
        container?.stop()
    }

    private fun config() = container!!.config("build/test-admin-words")

    private fun database(): Database = Database.connect(config())!!.also { it.migrate() }

    private fun userId(username: String): UUID {
        database().use { return Accounts(it.dataSource()).findByName(username)!!.userId }
    }

    private fun detail(body: String) = Regex(""""detail":"([^"]*)"""").find(body)?.groupValues?.get(1)

    @Test
    fun `the Admin API answers in sentences`() =
        testApplication {
            application { module(config()) }
            val admin = session("RudeLeft")
            val pat = userId("Pat")

            // Sentences, never the audit text or the enum's name.
            val disabled = call(admin, "PUT", "/api/admin/accounts/$pat/status", """{"status":"DISABLED"}""")
            assertEquals("Pat is now disabled.", detail(disabled.bodyAsText()), disabled.bodyAsText())
            val enabled = call(admin, "PUT", "/api/admin/accounts/$pat/status", """{"status":"ACTIVE"}""")
            assertEquals("Pat is now active.", detail(enabled.bodyAsText()))
            val made = call(admin, "PUT", "/api/admin/accounts/$pat/role", """{"role":"ADMIN"}""")
            assertEquals("Pat is now an administrator.", detail(made.bodyAsText()))
            val back = call(admin, "PUT", "/api/admin/accounts/$pat/role", """{"role":"PLAYER"}""")
            assertEquals("Pat is now a player.", detail(back.bodyAsText()))
            val out = call(admin, "POST", "/api/admin/accounts/$pat/sign-out")
            assertEquals("Pat was not signed in anywhere.", detail(out.bodyAsText()))
            for (body in listOf(disabled, enabled, made, back, out).map { it.bodyAsText() }) {
                assertFalse(Regex("[A-Z]{2,}_[A-Z]+|=").containsMatchIn(detail(body)!!), body)
            }

            // What to choose, not the enum or the JSON.
            val badStatus = call(admin, "PUT", "/api/admin/accounts/$pat/status", """{"status":"maybe"}""")
            assertEquals("Choose Active or Disabled.", detail(badStatus.bodyAsText()))
            assertTrue(badStatus.bodyAsText().contains("INVALID_REQUEST"))
            val badRole = call(admin, "PUT", "/api/admin/accounts/$pat/role", """{"role":"KING"}""")
            assertEquals("Choose Admin or Player.", detail(badRole.bodyAsText()))
            val badSwitch = call(admin, "POST", "/api/admin/update-waiting", """{"on":"yes please"}""")
            assertEquals("Choose on or off.", detail(badSwitch.bodyAsText()), badSwitch.bodyAsText())
            val badInvite = call(admin, "POST", "/api/admin/invites", """{"email":"x@example.com","role":"KING"}""")
            assertEquals("Enter an email address and choose Player or Admin.", detail(badInvite.bodyAsText()))

            // A sentence, not "closed; the match ended with no winner".
            val roomId =
                database().use { db ->
                    val source = db.dataSource()
                    val rooms =
                        RoomService(
                            source,
                            net.barnflix.proxic.deck
                                .DeckAuthorization(source),
                        )
                    val created = rooms.create(pat, "Pat's table")
                    (created as net.barnflix.proxic.room.RoomResult.Ok).room.roomId
                }
            val closed = call(admin, "POST", "/api/admin/rooms/$roomId/close")
            assertEquals(HttpStatusCode.OK, closed.status, closed.bodyAsText())
            assertEquals("Closed.", detail(closed.bodyAsText()))

            // A fresh start waits for a game being played, and says what to do.
            database().use { seedRunningMatch(it) }
            val waits =
                call(admin, "POST", "/api/admin/purge", """{"scope":"everything","confirm":"PURGE"}""").bodyAsText()
            assertTrue(waits.contains("GAME_RUNNING"), waits)
            assertEquals("A game is being played. Wait for it to end.", detail(waits))
        }

    /**
     * A match the worker stopped, with the worker's
     * detail (a class name), reaches the Admin API's `ending` as its code
     * only; the detail is in the server log, from the moment it stopped.
     * The owner's choice: the detail also goes to the Admin
     * page as `failureDetail`, beside the ending, so the admins see what
     * failed without the server log (Admin only).
     */
    @Test
    fun `a stopped game's worker detail is its own field for the Admin page, and is in the log`() =
        testApplication {
            application { module(config()) }
            val detail = "UnsupportedOperationException: choosePermanentsToSacrifice"
            val log = LogLines(MatchEndings::class.java)
            val matchId =
                database().use { db ->
                    val (id, setup, room) = seedRunningMatch(db)
                    // The real ending path: the row, then the log line (MatchEndings.finish).
                    val match = Match(id, setup, room, MatchStatus.RUNNING, "open-format", emptyList())
                    MatchEndings(MatchRecords(db.dataSource()), MatchAnnouncer.NONE, null).finish(
                        LiveMatch(match, MatchWorker(config(), id)),
                        GameOutcome(GameOutcome.FAILED, null, 10, detail = detail),
                        alreadyGone = false,
                    )
                    id
                }
            log.close()

            val body = call(session("RudeLeft"), "GET", "/api/admin/matches").bodyAsText()
            assertTrue(body.contains(matchId.toString()), body)
            assertTrue(body.contains("\"ending\":\"Stopped: WORKER_STOPPED\""), body)
            assertFalse(body.contains("\"ending\":\"Stopped: UnsupportedOperationException"), body)
            assertTrue(body.contains("\"failureDetail\":\"$detail\""), body)
            assertTrue(
                log.lines.any { it.contains(matchId.toString()) && it.contains(detail) },
                "the worker's detail was not logged: ${log.lines}",
            )
        }

    /** A RUNNING match between RudeLeft and Pat, with its room and setup. */
    private fun seedRunningMatch(db: Database): Triple<UUID, UUID, UUID> {
        val room = UUID.randomUUID()
        val setup = UUID.randomUUID()
        val match = UUID.randomUUID()
        db.dataSource().connection.use { c ->
            fun exec(
                sql: String,
                vararg values: Any?,
            ) = c.prepareStatement(sql).use { s ->
                values.forEachIndexed { i, v -> s.setObject(i + 1, v) }
                s.executeUpdate()
            }
            exec(
                "INSERT INTO room (room_id, host_user_id, status, preset_id, desired_player_count, name) " +
                    "VALUES (?, ?, 'CLOSED', 'open-format', 2, 'Seeded')",
                room,
                userId("RudeLeft"),
            )
            exec(
                "INSERT INTO match_setup (setup_id, room_id, status, preset_id, source_room_revision) " +
                    "VALUES (?, ?, 'CONSUMED', 'open-format', 1)",
                setup,
                room,
            )
            exec(
                "INSERT INTO match (match_id, setup_id, room_id, status, preset_id, started_at, forge_commit, " +
                    "forge_release, worker_protocol_version, public_protocol_version) " +
                    "VALUES (?, ?, ?, 'RUNNING', 'open-format', now(), 'c', 'r', 1, 1)",
                match,
                setup,
                room,
            )
            for ((seat, name) in listOf(1 to "RudeLeft", 2 to "Pat")) {
                exec(
                    "INSERT INTO match_participant (match_id, user_id, seat_number, display_name_snapshot, " +
                        "deck_name_snapshot) VALUES (?, ?, ?, ?, 'Burn')",
                    match,
                    userId(name),
                    seat,
                    name,
                )
            }
        }
        return Triple(match, setup, room)
    }
}
