package net.barnflix.proxic.lobby

import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.AccountStatus
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.deck.DeckAuthorization
import net.barnflix.proxic.deck.depot.DeckSharing
import net.barnflix.proxic.findByName
import net.barnflix.proxic.hall.HallGameSource
import net.barnflix.proxic.match.launch.LaunchResult
import net.barnflix.proxic.match.launch.MatchLauncher
import net.barnflix.proxic.match.records.MatchRecords
import net.barnflix.proxic.match.worker.GameOutcome
import net.barnflix.proxic.room.DeckCheck
import net.barnflix.proxic.room.DeckPreflight
import net.barnflix.proxic.room.DeckVerdict
import net.barnflix.proxic.room.MatchSetupService
import net.barnflix.proxic.room.PrepareResult
import net.barnflix.proxic.room.RoomResult
import net.barnflix.proxic.room.RoomService
import net.barnflix.proxic.room.selectDeck
import net.barnflix.proxic.room.setReady
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.time.Instant
import java.util.UUID
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs

/**
 * Spec 0011, F-0011-A — wins are Forge's results, and only finished
 * games count.
 *
 * Real games through the real launch path, in one room: Pat wins twice,
 * RudeLeft once when Pat concedes, one draw, and one the worker crashed
 * in. The draw is a game for both and a win for neither; the crash is
 * nothing at all.
 */
class StandingsSourceTest {
    private var container: FreshDatabase? = null
    private var database: Database? = null

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container =
            TestPostgres.fresh()
        database =
            Database
                .connect(
                    ServerConfig(
                        host = "0.0.0.0",
                        port = 0,
                        databaseUrl = container!!.jdbcUrl,
                        forgeWorkerJar = null,
                        dataRoot = "build/test-standings",
                        secureCookies = false,
                        databasePasswordValue = container!!.password,
                        databaseUserValue = container!!.username,
                    ),
                )!!
                .also { it.migrate() }
        val accounts = Accounts(source())
        for (name in listOf("RudeLeft", "Pat")) {
            accounts.createUser(name, "a perfectly fine passphrase", Role.PLAYER)
        }
    }

    @AfterTest
    fun stop() {
        database?.close()
        container!!.stop()
    }

    private fun source() = database!!.dataSource()

    private fun userId(username: String) = Accounts(source()).findByName(username)!!.userId

    private fun setups(): MatchSetupService {
        val anyDeckIsLegal = DeckPreflight { DeckCheck(DeckVerdict.VALID, "") }
        return MatchSetupService(source(), DeckAuthorization(source()), anyDeckIsLegal)
    }

    private fun insertDeck(ownerId: UUID): UUID {
        val deckId = UUID.randomUUID()
        source().connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    INSERT INTO imported_deck
                        (deck_id, display_name, source_filename, package_sha256,
                         total_cards, distinct_cards, import_schema_version, owner_user_id)
                    VALUES (?, 'Mono Red', 'test.zip', ?, 60, 15, 1, ?)
                    """.trimIndent(),
                ).use {
                    it.setObject(1, deckId)
                    it.setString(
                        2,
                        deckId
                            .toString()
                            .replace("-", "")
                            .repeat(2)
                            .take(64),
                    )
                    it.setObject(3, ownerId)
                    it.executeUpdate()
                }
        }
        return deckId
    }

    /** Every game's recorded end, oldest first (for a failure's message). */
    private fun endedAt(): List<Instant> =
        source().connection.use { connection ->
            connection
                .createStatement()
                .executeQuery("SELECT ended_at FROM match WHERE ended_at IS NOT NULL ORDER BY ended_at")
                .use { buildList { while (it.next()) add(it.getTimestamp(1).toInstant()) } }
        }

    /** A fixed clock: 1 s after the last recorded game ended (P11-B3), not the wall clock. */
    private fun afterTheGames(): () -> Instant {
        val at = (endedAt().lastOrNull() ?: Instant.now()).plusSeconds(1)
        return { at }
    }

    /** A room with both players seated on a shared deck. */
    private class Table(
        val rooms: RoomService,
        val roomId: UUID,
        val host: UUID,
        val guest: UUID,
    )

    private fun table(): Table {
        val rooms = RoomService(source(), DeckAuthorization(source()))
        val host = userId("RudeLeft")
        val guest = userId("Pat")
        val deckId = insertDeck(host)
        DeckSharing(
            source(),
            DeckAuthorization(source()),
        ).share(deckId, host, Accounts(source()).findByName("Pat")!!.userId)
        val room = (rooms.create(host) as RoomResult.Ok).room
        check(rooms.join(room.roomId, guest) is RoomResult.Ok)
        for (user in listOf(host, guest)) check(rooms.selectDeck(room.roomId, user, deckId) is RoomResult.Ok)
        return Table(rooms, room.roomId, host, guest)
    }

    /** One game, prepared and launched as the app does, ended with [outcome] (by seat). */
    private fun Table.play(outcome: (patSeat: Int, hostSeat: Int) -> GameOutcome) {
        for (user in listOf(host, guest)) check(rooms.setReady(roomId, user, true) is RoomResult.Ok)
        val prepared = assertIs<PrepareResult.Prepared>(setups().prepare(roomId, host))
        val launcher = MatchLauncher(source(), DeckAuthorization(source()))
        val launched =
            assertIs<LaunchResult.Launched>(launcher.launch(UUID.fromString(prepared.setup.setupId), host))
        val seatOf = launched.match.participants.associate { it.userId to it.seatNumber }
        val records = MatchRecords(source())
        records.recordRunning(launched.match.matchId, Instant.now())
        val result = outcome(seatOf.getValue(guest), seatOf.getValue(host))
        records.recordEnded(launched.match.matchId, result, Instant.now())
        records.releaseRoom(launched.match.roomId)
    }

    @Test
    fun `wins are Forge's results, and only finished games count`() {
        val table = table()
        table.play { pat, _ -> GameOutcome(GameOutcome.WINNER, pat, 7) }
        table.play { pat, _ -> GameOutcome(GameOutcome.WINNER, pat, 9) }
        table.play { pat, mine -> GameOutcome(GameOutcome.WINNER, mine, 4, concededSeat = pat) }
        table.play { _, _ -> GameOutcome(GameOutcome.DRAW, null, 12) }
        table.play { _, _ -> GameOutcome(GameOutcome.FAILED, null, 3) }

        val counted = finishedRecords(source())
        assertEquals(2 to 4, counted.getValue(table.guest).let { it.wins to it.games }, "Pat's wins and games")
        assertEquals(1 to 4, counted.getValue(table.host).let { it.wins to it.games }, "the host's wins and games")
        // Spec 0018 — the places are the season's, and need five games.
        assertEquals(
            emptyList(),
            StandingsSource(source(), clock = afterTheGames()).standings().podium,
            "four games: nobody ranked",
        )
        table.play { pat, _ -> GameOutcome(GameOutcome.WINNER, pat, 6) }
        // P11-B3: this check failed once under load (expected [guest, host], was []; the line
        // was lost), never reproduced. The places are read at a fixed moment just after the
        // last game ended, by the recorded ended_at, rather than the wall clock, and each
        // check names itself.
        val now = afterTheGames()()
        assertEquals(
            listOf(table.guest, table.host),
            StandingsSource(source(), clock = { now }).standings().podium.map { it.userId },
            "five games: the podium, Pat first (at $now; games ${endedAt()})",
        )

        // Spec 0018, F-0018-B — the Hall page from the same recorded games: the
        // board, the deck by name (H8), the concession, the draw, no failed game.
        val hall = HallGameSource(source()).hall().view(now, table.host)
        assertEquals(
            listOf(table.guest, table.host).map { it.toString() },
            hall.board.map { it.userId },
            "the Hall's board, Pat first (at $now; games ${endedAt()})",
        )
        val pat = hall.board.first()
        assertEquals(Triple(3, 1, 1), Triple(pat.wins, pat.losses, pat.draws), "Pat's wins, losses and draws")
        assertEquals("Mono Red", pat.deck?.name, "Pat's deck by name")
        assertEquals(table.guest.toString(), hall.rival?.b, "the host's rival is Pat")

        // A disabled account leaves the Hall.
        Accounts(source()).setStatus(table.guest, AccountStatus.DISABLED)
        assertEquals(
            listOf(table.host),
            StandingsSource(source(), clock = { now }).standings().podium.map { it.userId },
            "a disabled account leaves the podium",
        )
    }

    /** Spec 0013, F-0013-A — the game chat reaches the game's players, on the end screen too. */
    @Test
    fun `a game's chat goes to its players while it runs and just after, and to nobody else`() {
        Accounts(source()).createUser("Casey", "a perfectly fine passphrase", Role.PLAYER)
        val seats = GameSeats(source())
        val table = table()
        assertEquals(null, seats.tableOf(table.guest)?.seats, "no game yet")

        table.play { pat, _ -> GameOutcome(GameOutcome.WINNER, pat, 7) }
        // Just ended: the end screen still talks.
        assertEquals(setOf(table.host, table.guest), seats.tableOf(table.guest)!!.seats.toSet())
        assertEquals(setOf(table.host, table.guest), seats.tableOf(table.host)!!.seats.toSet())
        assertEquals(null, seats.tableOf(userId("Casey"))?.seats, "somebody in no game")

        // Half an hour later the game is over for its chat too.
        source().connection.use {
            it.createStatement().executeUpdate(
                "UPDATE match SET started_at = now() - interval '50 minutes', " +
                    "ended_at = now() - interval '31 minutes'",
            )
        }
        assertEquals(null, seats.tableOf(table.guest)?.seats)
    }
}

/**
 * Each player's wins and finished games, counted from the finished games
 * production reads (HallGameSource.games, behind the Hall and the lobby's
 * places). StandingsSource.records, a separate query only tests called,
 * was removed 2026-12-06 (owner: "Clean them all up").
 */
internal fun finishedRecords(source: javax.sql.DataSource): Map<UUID, PlayerRecord> {
    val games = HallGameSource(source).games()
    return games.flatMap { game -> game.seats.map { it.userId } }.distinct().associateWith { user ->
        PlayerRecord(
            userId = user,
            wins = games.count { it.winner?.userId == user },
            games = games.count { game -> game.seats.any { it.userId == user } },
        )
    }
}
