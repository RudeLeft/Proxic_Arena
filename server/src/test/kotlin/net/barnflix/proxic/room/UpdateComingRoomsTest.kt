package net.barnflix.proxic.room

import kotlinx.coroutines.runBlocking
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.admin.update.UpdateWaiting
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.EmailAddresses
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.deck.DeckAuthorization
import net.barnflix.proxic.findByName
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.slf4j.LoggerFactory
import org.testcontainers.DockerClientFactory
import java.time.Instant
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.Future
import java.util.concurrent.TimeUnit
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertTrue

/**
 * Spec 0146 — "Update coming", against a real database: no room opens while
 * the hold is on (and none slips in while it switches on), a room with no
 * game closes 10 minutes into the hold with its players told why, a room
 * with a game is left alone, and the administrators' addresses for the
 * "safe to update" email.
 */
class UpdateComingRoomsTest {
    private var container: FreshDatabase? = null
    private var database: Database? = null
    private val log = LoggerFactory.getLogger(UpdateComingRoomsTest::class.java)
    private val players = (1..8).map { "Player$it" }

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh()
        database = Database.connect(config())!!.also { it.migrate() }
        val accounts = Accounts(database!!.dataSource())
        accounts.createUser("RudeLeft", "a perfectly fine passphrase", Role.ADMIN)
        accounts.createUser("Second", "a perfectly fine passphrase", Role.ADMIN)
        for (name in players) accounts.createUser(name, "a perfectly fine passphrase", Role.PLAYER)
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
            dataRoot = "build/test-update-coming",
            secureCookies = false,
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
        )

    private fun source() = database!!.dataSource()

    private fun userId(username: String) = Accounts(source()).findByName(username)!!.userId

    private fun roomCount(): Int =
        source().connection.use { connection ->
            connection.prepareStatement("SELECT count(*) FROM room WHERE status <> 'CLOSED'").use {
                it.executeQuery().use { rows ->
                    rows.next()
                    rows.getInt(1)
                }
            }
        }

    @Test
    fun `no room opens while an update is coming, and rooms open again once it is off`() =
        runBlocking {
            val hold = UpdateWaiting()
            val rooms = RoomService(source(), DeckAuthorization(source()), hold)
            hold.releaseFound("1.83.0")

            val refused = assertIs<RoomResult.Refused>(rooms.create(userId("Player1")))
            assertEquals("UPDATE_WAITING", refused.error.code)
            assertEquals("An update is coming. New games start again in a few minutes.", refused.error.detail)
            assertEquals(409, refused.error.httpStatus().value)
            assertEquals(0, roomCount(), "a refused room was written")

            hold.set(false) // cancelled for 1.83.0
            assertIs<RoomResult.Ok>(rooms.create(userId("Player1")))
            assertEquals(1, roomCount())
        }

    @Test
    fun `no room slips in while the hold switches on`() {
        val hold = UpdateWaiting()
        val rooms = RoomService(source(), DeckAuthorization(source()), hold)
        val pool = Executors.newFixedThreadPool(players.size)
        try {
            val ids = players.map(::userId)
            val made: List<Future<RoomResult>> =
                ids.map { id ->
                    pool.submit<RoomResult> {
                        Thread.sleep((0L..40L).random())
                        rooms.create(id)
                    }
                }
            Thread.sleep(20)
            runBlocking { hold.set(true) }
            // The moment the switch returns: every room that will ever be
            // made in this race is already in the database.
            val atSwitch = roomCount()
            val results = made.map { it.get(30, TimeUnit.SECONDS) }
            val ok = results.count { it is RoomResult.Ok }
            assertEquals(ok, atSwitch, "a room was written after the hold switched on")
            assertEquals(ok, roomCount())
            assertTrue(
                results.all { it is RoomResult.Ok || (it as RoomResult.Refused).error == RoomError.UpdateComing },
                "$results",
            )
            log.info("race: {} room(s) made before the hold, {} refused", ok, results.size - ok)
        } finally {
            pool.shutdownNow()
        }
    }

    private class Recorder : RoomAnnouncer {
        val closed = mutableListOf<Pair<UUID, String>>()

        override suspend fun roomChanged(room: Room) = Unit

        override suspend fun setupProblem(
            userId: UUID,
            roomId: UUID,
            code: String,
            detail: String,
        ) = Unit

        override suspend fun roomClosed(
            roomId: UUID,
            formerMembers: Collection<UUID>,
            reason: String,
        ) {
            closed += roomId to reason
        }

        override suspend fun removedFromRoom(
            roomId: UUID,
            userId: UUID,
            reason: String,
        ) = Unit
    }

    @Test
    fun `a room with no game closes 10 minutes into the hold, and its players are told why`() =
        runBlocking {
            var now = Instant.now()
            val hold = UpdateWaiting(clock = { now })
            val rooms = RoomService(source(), DeckAuthorization(source()), hold)
            val waiting = assertIs<RoomResult.Ok>(rooms.create(userId("Player1"))).room
            val playing = assertIs<RoomResult.Ok>(rooms.create(userId("Player2"))).room
            source().connection.use { connection ->
                connection.prepareStatement("UPDATE room SET status = 'IN_MATCH' WHERE room_id = ?").use {
                    it.setObject(1, playing.roomId)
                    it.executeUpdate()
                }
            }
            val recorder = Recorder()
            val sweep =
                RoomMaintenance(
                    source(),
                    recorder,
                    log,
                    clock = { now },
                    updateCloses = { roomId, at -> hold.roomClosesAt(roomId, at) },
                )

            hold.set(true)
            // The lobby draws its list as the hold switches on: the 10 minutes start.
            assertEquals(now.plusSeconds(600), hold.roomClosesAt(waiting.roomId))
            now = now.plusSeconds(9 * 60 + 30)
            assertEquals(0, sweep.sweep(), "closed before its 10 minutes")
            now = now.plusSeconds(31)
            assertEquals(1, sweep.sweep())
            assertEquals(listOf(waiting.roomId to "UPDATE_COMING"), recorder.closed)
            assertEquals(RoomStatus.CLOSED, rooms.find(waiting.roomId)!!.status)
            assertEquals(RoomStatus.IN_MATCH, rooms.find(playing.roomId)!!.status, "a game's room was closed")

            // No hold, no update close (only the owner's idle rules).
            val calm = UpdateWaiting(clock = { now })
            val other =
                assertIs<RoomResult.Ok>(
                    RoomService(source(), DeckAuthorization(source())).create(userId("Player3")),
                ).room
            val quiet =
                RoomMaintenance(source(), recorder, log, clock = { now }, updateCloses = {
                    id,
                    at,
                    ->
                    calm.roomClosesAt(id, at)
                })
            assertEquals(0, quiet.sweep())
            assertEquals(RoomStatus.OPEN, rooms.find(other.roomId)!!.status)
        }

    @Test
    fun `the safe-to-update email goes to active administrators with an address`() {
        val addresses = EmailAddresses(source())
        addresses.set(userId("RudeLeft"), "owner@example.com")
        addresses.set(userId("Player1"), "player@example.com")
        // Players are left out. (An administrator with no address was too;
        // since spec 0154 every account has one, Second's from the fixture.)
        assertEquals(listOf("owner@example.com", net.barnflix.proxic.emailOf("Second")), addresses.administrators())
    }
}
