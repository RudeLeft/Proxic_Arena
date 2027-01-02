package net.barnflix.proxic.room

import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.admin.AdminAccounts
import net.barnflix.proxic.auth.accounts.AccountStatus
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.AdminTool
import net.barnflix.proxic.auth.accounts.LoginResult
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.signin.Sessions
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.deck.DeckAuthorization
import net.barnflix.proxic.deck.depot.DeckLibrary
import net.barnflix.proxic.deck.depot.DeckSummary
import net.barnflix.proxic.deck.depot.withRecords
import net.barnflix.proxic.hall.HallCache
import net.barnflix.proxic.hall.HallGameSource
import net.barnflix.proxic.hall.HallSeed
import net.barnflix.proxic.lobby.AccountNames
import net.barnflix.proxic.match.launch.LaunchResult
import net.barnflix.proxic.match.launch.Match
import net.barnflix.proxic.match.launch.MatchLauncher
import net.barnflix.proxic.match.records.MatchRecords
import net.barnflix.proxic.match.records.MatchStore
import net.barnflix.proxic.match.worker.GameOutcome
import java.time.Duration
import java.time.Instant
import java.time.ZoneOffset
import java.util.UUID
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** A room against the computer, from its seat to the finished game. */
class ComputerSeatTest {
    private var container: FreshDatabase? = null
    private var database: Database? = null
    private lateinit var pat: UUID
    private lateinit var ash: UUID
    private lateinit var room: UUID
    private lateinit var decks: List<UUID>
    private lateinit var ashDeck: UUID
    private val rooms by lazy {
        RoomService(source(), DeckAuthorization(source()), computerAvoids = { listOf("Doomsday") })
    }

    @BeforeTest
    fun start() {
        val fresh = TestPostgres.fresh().also { container = it }
        database = Database.connect(fresh.config("build/test-computer-seat"))!!.also { it.migrate() }
        val accounts = Accounts(source())
        pat = accounts.createUser("Pat", PASSWORD, Role.ADMIN).userId
        ash = accounts.createUser("Ash", PASSWORD, Role.PLAYER).userId
        decks = HallSeed.decks(source(), listOf(pat), 2)
        ashDeck = HallSeed.decks(source(), listOf(ash), 1).single()
        room = room(pat)
    }

    @AfterTest
    fun stop() {
        database?.close()
        container?.stop()
    }

    private fun source() = database!!.dataSource()

    private fun room(host: UUID) = (rooms.create(host) as RoomResult.Ok).room.roomId

    private fun seated(
        level: ComputerLevel = ComputerLevel.EASY,
        deck: UUID? = decks[1],
        changing: UUID? = null,
    ): Room = assertIs<RoomResult.Ok>(rooms.setComputer(room, pat, level, deck, seated = changing)).room

    private fun refusal(result: RoomResult) = assertIs<RoomResult.Refused>(result).error

    private fun prepare(): PrepareResult =
        MatchSetupService(
            source(),
            DeckAuthorization(source()),
            { DeckCheck(DeckVerdict.VALID, "") },
            // Only the players are there: the computer never connects.
            object : Presence {
                override fun isOnline(userId: UUID) = userId == pat || userId == ash
            },
        ).prepare(room, pat)

    private fun launched(): Match {
        check(rooms.selectDeck(room, pat, decks[0]) is RoomResult.Ok)
        check(rooms.setReady(room, pat, true) is RoomResult.Ok)
        val setup = assertIs<PrepareResult.Prepared>(prepare()).setup.setupId
        val launch = MatchLauncher(source(), DeckAuthorization(source())).launch(UUID.fromString(setup), pat)
        return assertIs<LaunchResult.Launched>(launch).match
    }

    @Test
    fun `it sits in the free seat, ready with a deck the host chose, and the host sees that deck`() {
        val empty = seated(deck = null).members.single { it.computer != null }
        assertFalse(empty.ready, "no deck yet")

        val computer = seated(ComputerLevel.HARD, changing = empty.userId).members.single { it.computer != null }
        assertEquals(2 to true, computer.seatNumber to computer.ready)
        assertEquals("The Computer" to ComputerLevel.HARD, computer.displayName to computer.computer)

        val now = rooms.find(room)!!
        val hosts = rooms.views.of(now, pat).members[1]
        assertEquals(decks[1].toString() to listOf("Doomsday"), hosts.selectedDeckId to hosts.computerAvoids)
        val others = rooms.views.of(now, ash).members[1]
        assertEquals(null to emptyList(), others.selectedDeckId to others.computerAvoids)
    }

    @Test
    fun `alone with it, a player starts without saying ready`() {
        check(rooms.selectDeck(room, pat, decks[0]) is RoomResult.Ok)
        assertFalse(rooms.find(room)!!.everyoneReady(), "nobody across the table")
        assertFalse(seated(deck = null).everyoneReady(), "the computer has no deck")
        assertTrue(seated(changing = TheComputer.userIds.first()).everyoneReady())
        assertIs<PrepareResult.Prepared>(prepare())
    }

    @Test
    fun `only the host seats it, in a free seat, with a deck the host may use`() {
        assertEquals(RoomError.NotFound, refusal(rooms.setComputer(room, ash, ComputerLevel.EASY, null)))
        assertEquals(RoomError.DeckNotUsable, refusal(rooms.setComputer(room, pat, ComputerLevel.EASY, ashDeck)))
        check(rooms.join(room, ash) is RoomResult.Ok)
        assertEquals(RoomError.HostRequired, refusal(rooms.setComputer(room, ash, ComputerLevel.EASY, ashDeck)))
        assertEquals(RoomError.Full, refusal(rooms.setComputer(room, pat, ComputerLevel.EASY, decks[0])))
        check(rooms.leave(room, ash) is RoomResult.Ok)

        seated()
        assertEquals(RoomError.Full, refusal(rooms.join(room, ash)))
        check(rooms.remove(room, pat, TheComputer.userIds.first()) is RoomResult.Ok)
        assertIs<RoomResult.Ok>(rooms.join(room, ash))
    }

    @Test
    fun `it takes every open seat of a Commander room, each with its own deck and level`() {
        check(rooms.setFormat(room, pat, RoomFormat.COMMANDER) is RoomResult.Ok)
        check(rooms.setPlayerCount(room, pat, 4) is RoomResult.Ok)
        repeat(3) { seated(deck = null) }
        assertEquals(RoomError.Full, refusal(rooms.setComputer(room, pat, ComputerLevel.EASY, null)))

        val second = TheComputer.userIds[1]
        val now = rooms.setComputer(room, pat, ComputerLevel.HARD, null, seated = second)
        val computers = assertIs<RoomResult.Ok>(now).room.members.filter { it.computer != null }
        assertEquals(listOf("The Computer", "The Computer 2", "The Computer 3"), computers.map { it.displayName })
        assertEquals(listOf(ComputerLevel.EASY, ComputerLevel.HARD, ComputerLevel.EASY), computers.map { it.computer })
        assertEquals(listOf(2, 3, 4), computers.map { it.seatNumber })
        assertEquals(RoomError.NotFound, refusal(rooms.setComputer(room, pat, ComputerLevel.EASY, null, seated = pat)))

        // The seat it leaves is taken by the one that is not there.
        check(rooms.remove(room, pat, second) is RoomResult.Ok)
        assertEquals(second, seated(deck = null).members.single { it.seatNumber == 3 }.userId)
    }

    @Test
    fun `it sits in two rooms at once, and is never away`() {
        val first = seated()
        val second = room(ash)
        assertIs<RoomResult.Ok>(rooms.setComputer(second, ash, ComputerLevel.HARD, ashDeck))
        assertEquals(2, rooms.find(room)!!.members.size)

        val long = Instant.now().minus(Duration.ofDays(1))
        val steps =
            idleSteps(first, first.lastActivityAt, {
                if (it ==
                    TheComputer.userIds.first()
                ) {
                    long
                } else {
                    null
                }
            }, RoomTimeouts())
        assertEquals(emptyList(), steps)

        // The computer is no company: the room closes as one with only its host in it.
        val times = RoomTimeouts()
        assertEquals(first.lastActivityAt.plus(times.alone), first.closesAt(times))
        val idle = idleSteps(first, first.lastActivityAt.plus(times.alone), { null }, times)
        assertEquals(listOf(IdleStep.Idle(times.alone)), idle)
    }

    @Test
    fun `it finds a name of its own when a player already has it`() {
        Accounts(source()).createUser("p@example.test", PASSWORD, Role.PLAYER, "the computer")
        assertEquals("Arena's Computer", seated().members.single { it.computer != null }.displayName)
    }

    @Test
    fun `the host's tool does not say it disabled it`() {
        seated()
        val answer = AdminTool(Accounts(source()), Sessions(source()), source()).run(listOf("disable", "the-computer"))
        assertEquals(1 to "The Computer isn't a player's account.", answer.exitCode to answer.message)
    }

    @Test
    fun `its deck goes when the host may no longer use it`() {
        val shared = ashDeck
        source().connection.use { connection ->
            connection.createStatement().use {
                it.executeUpdate(
                    "INSERT INTO deck_share (share_id, deck_id, shared_with_user_id, created_by_user_id) " +
                        "VALUES ('${UUID.randomUUID()}', '$shared', '$pat', '$ash')",
                )
            }
        }
        seated(deck = shared)
        source().connection.use { it.createStatement().use { s -> s.executeUpdate("DELETE FROM deck_share") } }

        val watch = RoomDeckWatch(source(), DeckAuthorization(source()))
        assertEquals(listOf(pat), DeckRecipients(source()).possibleHolders(shared), "the host is who chose it")
        val computer = watch.revalidateUser(pat)!!.members.single { it.computer != null }
        assertNull(computer.selectedDeckId)
        assertFalse(computer.ready)
    }

    @Test
    fun `with 3 at the table each computer has a name of its own for that game, and its account keeps its own`() {
        source().connection.use {
            it.createStatement().use { s ->
                s.execute(
                    "INSERT INTO deck_entry (deck_id, line_number, quantity, card_name, source_text, " +
                        "resolution_status, section) SELECT deck_id, 99, 1, 'Krenko, Mob Boss', '', 'EXACT', " +
                        "'COMMANDER' FROM imported_deck",
                )
            }
        }
        check(rooms.setFormat(room, pat, RoomFormat.COMMANDER) is RoomResult.Ok)
        check(rooms.setPlayerCount(room, pat, 3) is RoomResult.Ok)
        repeat(2) { seated() }
        val match = launched()
        val (one, two) = match.participants.filter { it.computer != null }.map { it.displayName }
        assertTrue(listOf(one, two, match.participants.first().displayName).distinct().size == 3, "$one and $two")
        assertFalse("Computer" in one + two)
        assertEquals(match.participants, MatchStore(source()).find(match.matchId)!!.participants)
        assertEquals(
            listOf("The Computer", "The Computer 2"),
            rooms
                .find(room)!!
                .members
                .filter {
                    it.computer != null
                }.map { it.displayName },
        )
    }

    @Test
    fun `a computer never has the name of somebody at the table`() {
        repeat(50) {
            val names = TheComputer.namesFor(3, listOf("rook ", "Wren"))
            assertEquals(3, names.distinct().size)
            assertTrue(names.none { it == "Rook" || it == "Wren" })
        }
    }

    @Test
    fun `a game against it starts, and counts on the deck's own line and nowhere in the Hall`() {
        seated(ComputerLevel.HARD)
        val match = launched()
        assertEquals(
            listOf(null, ComputerLevel.HARD),
            MatchStore(source()).find(match.matchId)!!.participants.map { it.computer },
        )
        val records = MatchRecords(source())
        records.recordRunning(match.matchId, Instant.now())
        records.recordEnded(match.matchId, GameOutcome(GameOutcome.WINNER, 1, 9), Instant.now())
        records.releaseRoom(room, match.matchId)

        val games = HallGameSource(source())
        assertEquals(0, games.games().size)
        val hall = games.hall(ZoneOffset.UTC).view(Instant.now(), pat)
        assertTrue(hall.badges.none { badge -> badge.holders.any { it.userId == pat.toString() } }, "no badge")
        assertTrue(hall.records.isEmpty(), "no record")

        val mine = decks.map { DeckSummary(it.toString(), "A deck", 60, 10, "2026-12-30T00:00:00Z", "Pat") }
        val lines = withRecords(DeckLibrary(mine, emptyList()), HallCache.uncached(games), pat).mine
        assertEquals(listOf(0, 0, 1, 0), lines[0].run { listOf(wins, losses, computerWins, computerLosses) })
        assertEquals(listOf(0, 0, 0, 0), lines[1].run { listOf(wins, losses, computerWins, computerLosses) })

        val again = rooms.find(room)!!
        assertTrue(again.members.single { it.computer != null }.ready, "ready for another game")
        assertFalse(again.member(pat)!!.ready)
    }

    @Test
    fun `nobody signs in as it, changes it or finds it in a list`() {
        seated()
        val accounts = Accounts(source())
        assertIs<LoginResult.Failed>(accounts.login("the-computer", ""))
        assertIs<LoginResult.Failed>(accounts.login("the-computer", PASSWORD))
        val admin = AdminAccounts(source(), Accounts(source()), Sessions(source()))
        assertEquals(listOf("Ash", "Pat"), admin.list().map { it.displayName }.sorted())
        assertIs<net.barnflix.proxic.admin.AdminChange.NotFound>(
            admin.setStatus(TheComputer.userIds.first(), AccountStatus.ACTIVE),
        )
        assertEquals(listOf("Ash", "Pat"), AccountNames(source()).active().map { it.displayName })
        assertFalse(TheComputer.userIds.first() in HallGameSource(source()).activeUsers())
    }

    private companion object {
        const val PASSWORD = "a perfectly fine passphrase"
    }
}
