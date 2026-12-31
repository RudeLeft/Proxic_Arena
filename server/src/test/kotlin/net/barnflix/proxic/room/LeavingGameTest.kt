package net.barnflix.proxic.room

import io.ktor.client.request.post
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpStatusCode
import io.ktor.serialization.kotlinx.json.json
import io.ktor.server.application.ApplicationCallPipeline
import io.ktor.server.application.call
import io.ktor.server.application.install
import io.ktor.server.plugins.contentnegotiation.ContentNegotiation
import io.ktor.server.routing.routing
import io.ktor.server.testing.testApplication
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Principal
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.deck.DeckAuthorization
import net.barnflix.proxic.findByName
import net.barnflix.proxic.hall.HallSeed
import net.barnflix.proxic.match.launch.Match
import net.barnflix.proxic.match.launch.MatchControl
import net.barnflix.proxic.match.launch.MatchLauncher
import net.barnflix.proxic.match.launch.matchRoutes
import net.barnflix.proxic.match.records.MatchStore
import net.barnflix.proxic.start.PRINCIPAL_KEY
import java.util.UUID
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** A player who is out of a game for 3 or 4 goes back to the lobby while the others play on. */
class LeavingGameTest {
    private var container: FreshDatabase? = null
    private var database: Database? = null
    private lateinit var pat: UUID
    private lateinit var ash: UUID
    private lateinit var room: UUID
    private lateinit var deck: UUID
    private val match = UUID.randomUUID()
    private val rooms by lazy { RoomService(source(), DeckAuthorization(source())) }

    /** Pat's room: Pat, Ash and the computer, playing. */
    @BeforeTest
    fun start() {
        val fresh = TestPostgres.fresh().also { container = it }
        database = Database.connect(fresh.config("build/test-leaving-game"))!!.also { it.migrate() }
        pat = Accounts(source()).createUser("Pat", PASSWORD, Role.PLAYER).userId
        ash = Accounts(source()).createUser("Ash", PASSWORD, Role.PLAYER).userId
        deck = HallSeed.decks(source(), listOf(pat), 1).single()
        room = assertIs<RoomResult.Ok>(rooms.create(pat)).room.roomId
        assertIs<RoomResult.Ok>(rooms.setFormat(room, pat, RoomFormat.COMMANDER))
        assertIs<RoomResult.Ok>(rooms.setPlayerCount(room, pat, 3))
        assertIs<RoomResult.Ok>(rooms.join(room, ash))
        assertIs<RoomResult.Ok>(rooms.setComputer(room, pat, ComputerLevel.EASY, null))
        run("UPDATE room_member SET selected_deck_id = ? WHERE computer IS NOT NULL", deck)
        run("UPDATE room SET status = 'IN_MATCH' WHERE room_id = ?", room)
        run(
            "INSERT INTO match (match_id, setup_id, room_id, status, preset_id, forge_commit, forge_release, " +
                "worker_protocol_version, public_protocol_version) " +
                "VALUES (?, ?, ?, 'RUNNING', 'COMMANDER_FFA', 'seed', 'seed', 1, 1)",
            match,
            UUID.randomUUID(),
            room,
        )
        for ((user, seat) in listOf(pat to 1, ash to 2)) {
            run(
                "INSERT INTO match_participant (match_id, user_id, seat_number, deck_id, deck_name_snapshot, " +
                    "display_name_snapshot) VALUES (?, ?, $seat, ?, 'Deck', 'Seeded')",
                match,
                user,
                deck,
            )
        }
    }

    @AfterTest
    fun stop() {
        database?.close()
        container?.stop()
    }

    @Test
    fun `a guest who leaves may join another room, and the others keep theirs`() {
        val left = assertIs<RoomResult.Ok>(rooms.leaveGame(room, ash)).room
        assertEquals(RoomStatus.IN_MATCH to pat, left.status to left.hostUserId)
        assertEquals(listOf(pat, TheComputer.userIds.first()), left.members.map { it.userId })
        assertNull(MatchStore(source()).activeMatchOf(ash), "a page that loads now is in the lobby")
        assertEquals(match, MatchStore(source()).activeMatchOf(pat)?.matchId)
        assertIs<RoomResult.Ok>(rooms.create(ash))
    }

    @Test
    fun `a host who leaves hands the room on, without their own decks`() {
        val left = assertIs<RoomResult.Ok>(rooms.leaveGame(room, pat)).room
        assertEquals(RoomStatus.IN_MATCH to ash, left.status to left.hostUserId)
        assertEquals(listOf(true, false), left.members.map { it.isHost })
        assertNull(left.members.single { it.computer != null }.selectedDeckId)
        assertEquals(match, MatchStore(source()).activeMatchOf(left.hostUserId)?.matchId, "still watched by its host")

        val last = assertIs<RoomResult.Ok>(rooms.leaveGame(room, ash)).room
        assertEquals(RoomStatus.CLOSED, last.status, "nobody is left but the computer")
    }

    @Test
    fun `a game that ended meanwhile leaves an ordinary room to leave`() {
        run("UPDATE room SET status = 'OPEN' WHERE room_id = ?", room)
        assertEquals(RoomStatus.CLOSED, assertIs<RoomResult.Ok>(rooms.leaveGame(room, pat)).room.status)
        assertEquals(RoomError.NotFound, assertIs<RoomResult.Refused>(rooms.leaveGame(room, ash)).error)
    }

    @Test
    fun `only somebody who is out may go, and the others hear of it`() {
        val out = mutableSetOf<UUID>()
        val told = mutableListOf<List<UUID>>()
        val control =
            object : MatchControl {
                override fun abandon(match: Match) = Unit

                override fun isOut(
                    match: Match,
                    userId: UUID,
                ) = userId in out
            }
        val announcer =
            object : RoomAnnouncer by SilentAnnouncer {
                override suspend fun roomChanged(room: Room) {
                    told += room.members.map { it.userId }
                }
            }
        testApplication {
            application {
                install(ContentNegotiation) { json() }
                intercept(ApplicationCallPipeline.Plugins) {
                    val user = Accounts(source()).findByName("Ash")!!
                    call.attributes.put(PRINCIPAL_KEY, Principal(user, UUID.randomUUID()))
                }
                routing {
                    matchRoutes(
                        MatchLauncher(source(), DeckAuthorization(source())),
                        MatchStore(source()),
                        rooms = rooms,
                        roomAnnouncer = announcer,
                        control = control,
                    )
                }
            }
            val refused = client.post("/matches/$match/leave")
            assertEquals(HttpStatusCode.Conflict, refused.status)
            assertTrue("Concede to leave it" in refused.bodyAsText())
            assertEquals(3, rooms.find(room)!!.members.size)

            out += ash
            assertEquals(HttpStatusCode.NoContent, client.post("/matches/$match/leave").status)
            assertEquals(listOf(listOf(pat, TheComputer.userIds.first())), told)
        }
    }

    private fun source() = database!!.dataSource()

    private fun run(
        sql: String,
        vararg values: UUID,
    ) {
        source().connection.use { connection ->
            connection.prepareStatement(sql).use {
                values.forEachIndexed { index, value -> it.setObject(index + 1, value) }
                it.executeUpdate()
            }
        }
    }

    private companion object {
        const val PASSWORD = "a long enough passphrase"
    }
}
