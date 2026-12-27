package net.barnflix.proxic.match.records

import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.deck.DeckAuthorization
import net.barnflix.proxic.deck.depot.DeckSharing
import net.barnflix.proxic.findByName
import net.barnflix.proxic.match.launch.LaunchResult
import net.barnflix.proxic.match.launch.MatchAnnouncer
import net.barnflix.proxic.match.launch.MatchLauncher
import net.barnflix.proxic.match.live.DecisionAnnouncer
import net.barnflix.proxic.match.live.LiveMatch
import net.barnflix.proxic.match.live.MatchDecisions
import net.barnflix.proxic.match.live.MatchEndings
import net.barnflix.proxic.match.worker.GameOutcome
import net.barnflix.proxic.match.worker.MatchWorker
import net.barnflix.proxic.room.DeckCheck
import net.barnflix.proxic.room.DeckVerdict
import net.barnflix.proxic.room.MatchSetupService
import net.barnflix.proxic.room.PrepareResult
import net.barnflix.proxic.room.Room
import net.barnflix.proxic.room.RoomResult
import net.barnflix.proxic.room.RoomService
import net.barnflix.proxic.room.selectDeck
import net.barnflix.proxic.room.setReady
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.util.UUID
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs

/**
 * Spec 0136 -- each game's numbers are saved with its result, and only then
 * (F-0136-B's unit half; TEST-010: the real ending path, MatchEndings.finish,
 * after the real routing counted a recorded Lab game's boards). Split from
 * MatchLauncherTest, whose set-up it shares.
 */
class GameNumbersSavedTest {
    private var container: FreshDatabase? = null
    private var database: Database? = null
    private val password = "a perfectly fine passphrase"

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container =
            TestPostgres.fresh()
        database = Database.connect(config())!!.also { it.migrate() }

        val accounts = Accounts(source())
        for (name in listOf("RudeLeft", "Pat")) accounts.createUser(name, password, Role.PLAYER)
    }

    @AfterTest
    fun stop() {
        database?.close()
        container!!.stop()
    }

    private fun config() =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = container!!.jdbcUrl,
            forgeWorkerJar = null,
            dataRoot = "build/test-match-launch",
            secureCookies = false,
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
        )

    private fun source() = database!!.dataSource()

    private fun userId(username: String) = Accounts(source()).findByName(username)!!.userId

    private fun launcher() = MatchLauncher(source(), DeckAuthorization(source()))

    private fun setups() =
        MatchSetupService(
            source(),
            DeckAuthorization(source()),
            { DeckCheck(DeckVerdict.VALID, "") },
        )

    private fun insertDeck(
        ownerId: UUID,
        name: String = "A deck",
    ): UUID {
        val deckId = UUID.randomUUID()
        source().connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    INSERT INTO imported_deck
                        (deck_id, display_name, source_filename, package_sha256,
                         total_cards, distinct_cards, import_schema_version, owner_user_id)
                    VALUES (?, ?, 'test.zip', ?, 60, 15, 1, ?)
                    """.trimIndent(),
                ).use {
                    it.setObject(1, deckId)
                    it.setString(2, name)
                    it.setString(
                        3,
                        deckId
                            .toString()
                            .replace("-", "")
                            .repeat(2)
                            .take(64),
                    )
                    it.setObject(4, ownerId)
                    it.executeUpdate()
                }
        }
        return deckId
    }

    /** A room prepared through the real Phase 5 path, ready to launch. */
    private fun preparedRoom(): Pair<Room, UUID> {
        val rooms = RoomService(source(), DeckAuthorization(source()))
        val host = userId("RudeLeft")
        val guest = userId("Pat")
        val deckId = insertDeck(host, "Mono Red")
        DeckSharing(
            source(),
            DeckAuthorization(source()),
        ).share(deckId, host, Accounts(source()).findByName("Pat")!!.userId)

        val room = (rooms.create(host) as RoomResult.Ok).room
        check(rooms.join(room.roomId, guest) is RoomResult.Ok)
        for (user in listOf(host, guest)) {
            check(rooms.selectDeck(room.roomId, user, deckId) is RoomResult.Ok)
            check(rooms.setReady(room.roomId, user, true) is RoomResult.Ok)
        }
        val prepared = setups().prepare(room.roomId, host)
        val setup = assertIs<PrepareResult.Prepared>(prepared, "could not prepare: $prepared")
        return rooms.find(room.roomId)!! to UUID.fromString(setup.setup.setupId)
    }

    private fun endings() =
        MatchEndings(
            MatchRecords(source()),
            MatchAnnouncer.NONE,
            RoomService(source(), DeckAuthorization(source())),
        )

    // --- each game's numbers -- spec 0136 ------------------------------------

    /** Every match_player_numbers row of [matchId]: seat -> (poison given, damage dealt, life lost). */
    private fun numbersRows(matchId: UUID): Map<Int, List<Int>> =
        source().connection.use { connection ->
            connection
                .prepareStatement(
                    "SELECT seat_number, poison_given, damage_dealt, life_lost " +
                        "FROM match_player_numbers WHERE match_id = ?",
                ).use {
                    it.setObject(1, matchId)
                    it.executeQuery().use { rows ->
                        buildMap {
                            while (rows.next()) {
                                put(
                                    rows.getInt(1),
                                    listOf(rows.getInt(2), rows.getInt(3), rows.getInt(4)),
                                )
                            }
                        }
                    }
                }
        }

    private fun lossReason(matchId: UUID): String? =
        source().connection.use { connection ->
            connection.prepareStatement("SELECT loss_reason FROM match WHERE match_id = ?").use {
                it.setObject(1, matchId)
                it.executeQuery().use { rows -> rows.next().let { rows.getString(1) } }
            }
        }

    /** A launched, running match that has played the recorded [game]'s boards through the real routing. */
    private fun playedMatch(game: String): LiveMatch {
        val (room, setupId) = preparedRoom()
        val launched = assertIs<LaunchResult.Launched>(launcher().launch(setupId, room.hostUserId))
        MatchRecords(source()).recordRunning(launched.match.matchId, java.time.Instant.now())
        val live = LiveMatch(launched.match, MatchWorker(config(), launched.match.matchId))
        val routing = MatchDecisions(DecisionAnnouncer.NONE)
        NumbersFixtures.boards(game).forEach { routing.handle(live, it) }
        return live
    }

    /**
     * F-0136-B's unit half (and TEST-010: the real ending path saves them) --
     * a game ended by poison writes one row per player with its numbers, and
     * the end reason on the game; a second ending writes nothing more.
     */
    @Test
    fun `F-0136-B a finished game saves one row of numbers per player, and how it ended`() {
        val live = playedMatch("life-infect")
        val outcome = NumbersFixtures.ended("life-infect")!!
        endings().finish(live, outcome, alreadyGone = false)
        endings().finish(live, outcome, alreadyGone = false)

        val matchId = live.match.matchId
        assertEquals(mapOf(1 to listOf(10, 0, 0), 2 to listOf(0, 0, 0)), numbersRows(matchId))
        assertEquals("Poisoned", lossReason(matchId))
        val seats = live.match.participants.associate { it.seatNumber to it.userId }
        val game =
            net.barnflix.proxic.hall
                .HallGameSource(source())
                .games()
                .single()
        assertEquals("Poisoned", game.lossReason)
        // The Hall reads them back in its one query: Alice's game, as the tally counted it.
        // Spec 0141's board counts are saved too: zero here (this cut of the
        // game keeps no card's types and no combat; F-0141-B uses fuller cuts).
        assertEquals(
            net.barnflix.proxic.hall
                .HallNumbers(
                    mostSpellsInTurn = 3,
                    board =
                        net.barnflix.proxic.hall
                            .HallBoard(),
                ),
            game.seatOf(seats.getValue(1))!!.numbers,
        )
        assertEquals(
            null,
            net.barnflix.proxic.hall.HallNumbers
                .parse(""),
            "a game with no numbers",
        )
    }

    /** Spec 0136 -- a game with no result saves no numbers: a failure (one player each test: one room each). */
    @Test
    fun `a failed game saves no numbers`() {
        val failed = playedMatch("life-bolt")
        endings().finish(
            failed,
            GameOutcome(GameOutcome.FAILED, null, 3, lossReason = "LifeReachedZero"),
            alreadyGone = false,
        )
        assertEquals(emptyMap(), numbersRows(failed.match.matchId))
        assertEquals(null, lossReason(failed.match.matchId))
    }

    @Test
    fun `an abandoned game saves no numbers`() {
        val abandoned = playedMatch("life-bolt")
        endings().abandoned(abandoned.match)
        assertEquals(emptyMap(), numbersRows(abandoned.match.matchId))
    }
}
