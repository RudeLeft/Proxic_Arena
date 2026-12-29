package net.barnflix.proxic.match.live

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
import net.barnflix.proxic.match.launch.Match
import net.barnflix.proxic.match.launch.MatchAnnouncer
import net.barnflix.proxic.match.launch.MatchLauncher
import net.barnflix.proxic.match.records.MatchRecords
import net.barnflix.proxic.match.worker.GameOutcome
import net.barnflix.proxic.room.DeckCheck
import net.barnflix.proxic.room.DeckVerdict
import net.barnflix.proxic.room.MatchSetupService
import net.barnflix.proxic.room.PrepareResult
import net.barnflix.proxic.room.Room
import net.barnflix.proxic.room.RoomResult
import net.barnflix.proxic.room.RoomService
import net.barnflix.proxic.room.RoomStatus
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
 * The owner's choice: "End the game" before the first
 * turn ends the match as Abandon match does: TERMINATED, no result (nobody won), not a failure, the room back. The
 * lobby is told it as an ending before the start, for the away seat, not as a plain TERMINATED.
 * The room set-up is MatchLauncherTest's (that class is at detekt's size).
 */
class AwayEndBeforeStartTest {
    private var container: FreshDatabase? = null
    private var database: Database? = null

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh()
        database =
            Database
                .connect(
                    ServerConfig(
                        host = "0.0.0.0",
                        port = 0,
                        databaseUrl = container!!.jdbcUrl,
                        forgeWorkerJar = null,
                        dataRoot = "build/test-match-launch",
                        secureCookies = false,
                        databasePasswordValue = container!!.password,
                        databaseUserValue = container!!.username,
                    ),
                )!!
                .also { it.migrate() }
        val accounts = Accounts(source())
        for (name in listOf("RudeLeft", "Pat")) accounts.createUser(name, "a perfectly fine passphrase", Role.PLAYER)
    }

    @AfterTest
    fun stop() {
        database?.close()
        container?.stop()
    }

    private fun source() = database!!.dataSource()

    private fun rooms() = RoomService(source(), DeckAuthorization(source()))

    private fun userId(username: String) = Accounts(source()).findByName(username)!!.userId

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

    /** A room prepared through the real services, ready to launch. */
    private fun preparedRoom(): Pair<Room, UUID> {
        val rooms = rooms()
        val host = userId("RudeLeft")
        val guest = userId("Pat")
        val deckId = insertDeck(host)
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
        val setups = MatchSetupService(source(), DeckAuthorization(source()), { DeckCheck(DeckVerdict.VALID, "") })
        val setup = assertIs<PrepareResult.Prepared>(setups.prepare(room.roomId, host))
        return rooms.find(room.roomId)!! to UUID.fromString(setup.setup.setupId)
    }

    private fun matchRow(matchId: UUID): Triple<String, String?, String?> =
        source().connection.use { connection ->
            connection
                .prepareStatement(
                    "SELECT status, result_summary, failure_code FROM match WHERE match_id = ?",
                ).use {
                    it.setObject(1, matchId)
                    it.executeQuery().use { rows ->
                        rows.next()
                        Triple(rows.getString(1), rows.getString(2), rows.getString(3))
                    }
                }
        }

    @Test
    fun `ending the game before the first turn is an abandon with no winner`() {
        val (room, setupId) = preparedRoom()
        // Still LAUNCHING: the opening hands come before the match row says RUNNING.
        val launched =
            assertIs<LaunchResult.Launched>(
                MatchLauncher(source(), DeckAuthorization(source())).launch(setupId, room.hostUserId),
            )
        val heard = mutableListOf<String>()
        val announcer =
            object : MatchAnnouncer {
                override suspend fun matchChanged(
                    match: Match,
                    failureCode: String?,
                    outcome: GameOutcome?,
                    awaySeat: Int?,
                ) {
                    heard += "${match.status}:$failureCode:$outcome:$awaySeat"
                }
            }
        val endings = MatchEndings(MatchRecords(source()), announcer, rooms())

        endings.abandoned(launched.match, awaySeat = 2)

        val (status, summary, failure) = matchRow(launched.match.matchId)
        assertEquals("TERMINATED", status)
        assertEquals(null, summary, "a game ended before its first turn recorded a winner")
        assertEquals(null, failure)
        assertEquals(listOf("TERMINATED:null:null:2"), heard)
        val after = rooms().find(room.roomId)!!
        assertEquals(RoomStatus.OPEN, after.status)
        assertEquals(2, after.members.size)

        // A second ending (the worker's pipe closing) changes nothing and says nothing.
        endings.abandoned(launched.match, awaySeat = 2)
        assertEquals(1, heard.size)

        // The start then fails (its worker was stopped): not written over (RUN, stack B: it was).
        val records = MatchRecords(source())
        val failed = records.recordFailure(launched.match.matchId, "WORKER_EXITED", java.time.Instant.now())
        assertEquals(false, failed)
        assertEquals("TERMINATED", matchRow(launched.match.matchId).first)
    }

    /**
     * A game ended twice at once (its result and Abandon Game) gives its
     * room back twice. By the second time both players may be in the next
     * game: that one keeps its room.
     */
    @Test
    fun `a room given back late stays locked for the next game`() {
        val (room, setupId) = preparedRoom()
        val records = MatchRecords(source())
        val launcher = MatchLauncher(source(), DeckAuthorization(source()))
        val first = assertIs<LaunchResult.Launched>(launcher.launch(setupId, room.hostUserId)).match
        records.recordTerminated(first.matchId, java.time.Instant.now())
        records.releaseRoom(room.roomId, first.matchId)

        for (member in room.members) check(rooms().setReady(room.roomId, member.userId, true) is RoomResult.Ok)
        val setups = MatchSetupService(source(), DeckAuthorization(source()), { DeckCheck(DeckVerdict.VALID, "") })
        val again = assertIs<PrepareResult.Prepared>(setups.prepare(room.roomId, room.hostUserId)).setup.setupId
        val next = assertIs<LaunchResult.Launched>(launcher.launch(UUID.fromString(again), room.hostUserId)).match
        records.releaseRoom(room.roomId, first.matchId)
        assertEquals(RoomStatus.IN_MATCH, rooms().find(room.roomId)!!.status)

        // Its own ending still gives the room back.
        records.recordTerminated(next.matchId, java.time.Instant.now())
        records.releaseRoom(room.roomId, next.matchId)
        assertEquals(RoomStatus.OPEN, rooms().find(room.roomId)!!.status)
    }
}
