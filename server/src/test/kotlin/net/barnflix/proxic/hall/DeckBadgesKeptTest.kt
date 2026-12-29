package net.barnflix.proxic.hall

import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.deck.DeckAuthorization
import net.barnflix.proxic.match.launch.LaunchResult
import net.barnflix.proxic.match.launch.MatchLauncher
import net.barnflix.proxic.match.records.MatchRecords
import net.barnflix.proxic.match.worker.GameOutcome
import net.barnflix.proxic.room.DeckCheck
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
import java.time.ZoneOffset
import java.util.UUID
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs

/**
 * A badge earned with a deck stays when the deck is renamed, updated or
 * deleted. Real games, launched and ended as the app does.
 */
class DeckBadgesKeptTest {
    private var container: FreshDatabase? = null
    private var database: Database? = null
    private lateinit var pat: UUID
    private lateinit var ash: UUID
    private lateinit var roomId: UUID
    private val rooms by lazy { RoomService(source(), DeckAuthorization(source())) }

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        val fresh = TestPostgres.fresh().also { container = it }
        val config =
            ServerConfig(
                host = "0.0.0.0",
                port = 0,
                databaseUrl = fresh.jdbcUrl,
                forgeWorkerJar = null,
                dataRoot = "build/test-deck-badges",
                secureCookies = false,
                databasePasswordValue = fresh.password,
                databaseUserValue = fresh.username,
            )
        database = Database.connect(config)!!.also { it.migrate() }
        val accounts = Accounts(source())
        pat = accounts.createUser("Pat", "a perfectly fine passphrase", Role.PLAYER).userId
        ash = accounts.createUser("Ash", "a perfectly fine passphrase", Role.PLAYER).userId
        roomId = (rooms.create(pat) as RoomResult.Ok).room.roomId
        check(rooms.join(roomId, ash) is RoomResult.Ok)
        check(rooms.selectDeck(roomId, ash, HallSeed.decks(source(), listOf(ash), 1).single()) is RoomResult.Ok)
    }

    @AfterTest
    fun stop() {
        database?.close()
        container?.stop()
    }

    private fun source() = database!!.dataSource()

    private fun sql(statement: String) {
        source().connection.use { connection -> connection.createStatement().use { it.executeUpdate(statement) } }
    }

    /** Pat's new deck. */
    private fun deck(
        name: String,
        colors: String,
    ): UUID {
        val id = HallSeed.decks(source(), listOf(pat), 1).single()
        sql("UPDATE imported_deck SET display_name = '$name', colors = '$colors' WHERE deck_id = '$id'")
        return id
    }

    /** Pat beats Ash with [deck], [times] times. */
    private fun win(
        deck: UUID,
        times: Int = 1,
    ) {
        check(rooms.selectDeck(roomId, pat, deck) is RoomResult.Ok)
        val decks = DeckAuthorization(source())
        repeat(times) {
            for (player in listOf(pat, ash)) check(rooms.setReady(roomId, player, true) is RoomResult.Ok)
            val setups = MatchSetupService(source(), decks, { DeckCheck(DeckVerdict.VALID, "") })
            val setup = assertIs<PrepareResult.Prepared>(setups.prepare(roomId, pat)).setup.setupId
            val launched = MatchLauncher(source(), decks).launch(UUID.fromString(setup), pat)
            val match = assertIs<LaunchResult.Launched>(launched).match
            val seat = match.participants.first { it.userId == pat }.seatNumber
            val records = MatchRecords(source())
            records.recordRunning(match.matchId, Instant.now())
            records.recordEnded(match.matchId, GameOutcome(GameOutcome.WINNER, seat, 9), Instant.now())
            records.releaseRoom(roomId, match.matchId)
        }
    }

    /** When Pat earned each of the badges that rest on decks, and the most decks won with. */
    private fun fromDecks(): Pair<Map<String, String>, Int?> {
        val view = HallGameSource(source()).hall(ZoneOffset.UTC).view(Instant.now(), pat)
        val earned =
            listOf("loyal", "deck-master", "mono-mage").mapNotNull { key ->
                view.badges
                    .firstOrNull { it.key == key }
                    ?.holders
                    ?.firstOrNull { it.userId == pat.toString() }
                    ?.let { key to it.at }
            }
        return earned.toMap() to view.records.firstOrNull { it.key == "deck-count" }?.value
    }

    @Test
    fun `Loyal, Deck Master and Mono Mage stay when their decks are renamed, updated and deleted`() {
        val red = deck("Red Rush", "R")
        win(red, 6)
        sql("UPDATE imported_deck SET display_name = 'Red Rush Two' WHERE deck_id = '$red'")
        win(red, 4)
        // Four more decks, all of the first one's name.
        repeat(4) { win(deck("Red Rush", "RG")) }
        val earned = fromDecks()
        assertEquals(setOf("loyal", "deck-master", "mono-mage") to 5, earned.first.keys to earned.second)

        sql("UPDATE imported_deck SET colors = 'RG', version = version + 1 WHERE deck_id = '$red'")
        assertEquals(earned, fromDecks(), "after an update to two colors")
        sql("DELETE FROM imported_deck WHERE owner_user_id = '$pat'")
        assertEquals(earned, fromDecks(), "after every deck was deleted")
    }

    @Test
    fun `a game from before decks were kept with it follows its deck as it is now`() {
        val red = deck("Red Rush", "R")
        win(red)
        sql("UPDATE match_participant SET played_deck_id = NULL, played_colors = NULL")
        assertEquals(setOf("mono-mage") to 1, fromDecks().let { it.first.keys to it.second })
        sql("UPDATE imported_deck SET colors = 'RG' WHERE deck_id = '$red'")
        assertEquals(emptySet<String>() to 1, fromDecks().let { it.first.keys to it.second })
    }
}
