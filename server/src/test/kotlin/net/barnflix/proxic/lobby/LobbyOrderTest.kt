package net.barnflix.proxic.lobby

import io.ktor.websocket.Frame
import io.ktor.websocket.readText
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.accounts.User
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.base.FailingDataSource
import net.barnflix.proxic.base.PlayerLimit
import net.barnflix.proxic.createUser
import net.barnflix.proxic.deck.DeckAuthorization
import net.barnflix.proxic.findByName
import net.barnflix.proxic.match.launch.Match
import net.barnflix.proxic.match.launch.MatchParticipant
import net.barnflix.proxic.match.launch.MatchStatus
import net.barnflix.proxic.room.RoomResult
import net.barnflix.proxic.room.RoomService
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.time.Duration
import java.time.Instant
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.CyclicBarrier
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import javax.sql.DataSource
import kotlin.concurrent.thread
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertTrue

/** Two things at once in the lobby: each comes out as if one had come first. */
class LobbyOrderTest {
    private var container: FreshDatabase? = null
    private var database: Database? = null
    private val json = Json { ignoreUnknownKeys = true }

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
                        dataRoot = "build/test-lobby",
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

    private fun source(): DataSource = database!!.dataSource()

    private fun user(name: String): User = Accounts(source()).findByName(name)!!

    private fun rooms(source: DataSource = source()) = RoomService(source, DeckAuthorization(source))

    private fun page() = Channel<Frame>(Channel.UNLIMITED)

    /** Everything [page] was sent so far. */
    private fun told(page: Channel<Frame>): List<JsonObject> =
        generateSequence { page.tryReceive().getOrNull() }
            .map { json.parseToJsonElement((it as Frame.Text).readText()).jsonObject }
            .toList()

    private fun List<JsonObject>.of(type: String) = filter { it["type"]?.jsonPrimitive?.content == type }

    /**
     * A lobby whose host's room closes just before the seat is held: at
     * [at]'s [time]th question about which room a player is in, the last look before it.
     */
    private fun closingLobby(
        host: User,
        time: Int,
    ): Pair<LobbyService, UUID> {
        val roomId = assertIs<RoomResult.Ok>(rooms().create(host.userId)).room.roomId
        val asked = AtomicInteger()
        var counting = false
        lateinit var lobby: LobbyService
        val closing =
            FailingDataSource(source(), "SELECT m.room_id FROM room_member m") {
                if (counting && asked.incrementAndGet() == time) {
                    counting = false
                    rooms().close(roomId, host.userId)
                    runBlocking { lobby.roomClosed(roomId, listOf(host.userId), "HOST_CLOSED") }
                }
            }
        lobby = LobbyService(LobbyHub(), rooms(closing))
        lobby.roomsMoved = {}
        counting = true
        asked.set(-2)
        return lobby to roomId
    }

    @Test
    fun `an invitation from a room that closes meanwhile is not sent`() =
        runBlocking {
            val (host, guest) = user("RudeLeft") to user("Pat")
            // Counted from after the two pages opened: the host's room, then the guest's.
            val (lobby, _) = closingLobby(host, time = 2)
            val (hostPage, guestPage) = page() to page()
            val session = lobby.open("h", host, hostPage)
            lobby.open("g", guest, guestPage)

            session.handle("INVITE", JsonObject(mapOf("userId" to JsonPrimitive("${guest.userId}"))))

            val heard = told(hostPage)
            assertEquals(1, heard.of("ROOM_CLOSED").size, "the room did close: $heard")
            assertEquals(emptyList(), told(guestPage).of("INVITED"), "invited into a room that is gone")
            assertEquals(emptyList(), heard.of("INVITATION_SENT"))
            assertEquals(
                "ROOM_HOST_REQUIRED",
                heard
                    .of("ERROR")
                    .single()["errorCode"]
                    ?.jsonPrimitive
                    ?.content,
            )
        }

    @Test
    fun `asking for a seat in a room that closes meanwhile holds none`() =
        runBlocking {
            val (host, guest) = user("RudeLeft") to user("Pat")
            val (lobby, roomId) = closingLobby(host, time = 1)
            val (hostPage, guestPage) = page() to page()
            lobby.open("h", host, hostPage)
            val session = lobby.open("g", guest, guestPage)

            session.handle("JOIN_ASK", JsonObject(mapOf("roomId" to JsonPrimitive("$roomId"))))

            assertEquals(emptyList(), told(hostPage).of("JOIN_ASKED"), "asked for a seat in a room that is gone")
            assertEquals(
                "ROOM_NOT_OPEN",
                told(guestPage)
                    .of("ERROR")
                    .single()["errorCode"]
                    ?.jsonPrimitive
                    ?.content,
            )
        }

    @Test
    fun `a page cut off while another of the player's opens still leaves`() =
        runBlocking {
            val pat = user("Pat")
            val hub = LobbyHub()
            val lobby = LobbyService(hub, rooms())
            lobby.open("first", pat, page())
            val opening = CountDownLatch(1)
            val go = CountDownLatch(1)
            lobby.voice = {
                opening.countDown()
                go.await(20, TimeUnit.SECONDS)
                null
            }
            val second = launch(Dispatchers.IO) { lobby.open("second", pat, page()) }
            assertTrue(opening.await(20, TimeUnit.SECONDS))
            // Its turn is behind the opening page's; its socket is cancelled while it waits.
            val leaving = launch(Dispatchers.Unconfined, CoroutineStart.UNDISPATCHED) { lobby.close("first", pat) }
            leaving.cancel()
            go.countDown()
            second.join()
            leaving.join()
            lobby.close("second", pat)
            assertFalse(hub.isOnline(pat.userId), "both pages are gone")
        }

    @Test
    fun `an ending before the first turn is told once to a player connecting at that moment`() =
        runBlocking {
            val (waiting, away) = user("RudeLeft") to user("Pat")
            val lobby = LobbyService(LobbyHub(), rooms())
            repeat(ROUNDS) { round ->
                val ended = match(waiting, away)
                val back = page()
                val barrier = CyclicBarrier(2)
                val coming =
                    thread {
                        barrier.await()
                        runBlocking { lobby.open("a$round", away, back) }
                    }
                val ending =
                    thread {
                        barrier.await()
                        runBlocking { lobby.matchChanged(ended, null, null, awaySeat = 2) }
                    }
                coming.join()
                ending.join()
                assertEquals(1, told(back).of("MATCH").size, "round $round")
                lobby.close("a$round", away)
            }
        }

    @Test
    fun `a lobby line is kept with the old ones dropped, or not at all`() {
        val pat = user("Pat")

        fun line() = StoredLine(UUID.randomUUID(), null, pat.userId, pat.displayName, "hello", Instant.now())
        val broken = FailingDataSource(source(), "DELETE FROM chat_message")
        assertFailsWith<FailingDataSource.Broke> { DatabaseChat(broken).add(line()) }
        assertEquals(emptyList(), DatabaseChat(source()).lobby(), "said to have failed, and kept")
        DatabaseChat(source()).add(line())
        assertEquals(1, DatabaseChat(source()).lobby().size)
    }

    @Test
    fun `two of a player's tabs never spend the same turn to speak`() {
        val now = Instant.now()
        val limiter = PlayerLimit(burst = 1, refillEvery = Duration.ofHours(1), clock = { now })
        val barrier = CyclicBarrier(2)
        val players = List(SPOKEN) { UUID.randomUUID() }
        val allowed = List(SPOKEN) { AtomicInteger() }
        List(2) {
            thread {
                players.forEachIndexed { i, player ->
                    barrier.await()
                    if (limiter.allow(player)) allowed[i].incrementAndGet()
                }
            }
        }.forEach { it.join() }
        assertEquals(setOf(1), allowed.map { it.get() }.toSet())
    }

    private fun match(
        waiting: User,
        away: User,
    ) = Match(
        matchId = UUID.randomUUID(),
        setupId = UUID.randomUUID(),
        roomId = UUID.randomUUID(),
        status = MatchStatus.TERMINATED,
        presetId = "OPEN_FORMAT_1V1",
        participants =
            listOf(
                MatchParticipant(waiting.userId, 1, UUID.randomUUID(), "Mono Red", waiting.displayName),
                MatchParticipant(away.userId, 2, UUID.randomUUID(), "Mono Blue", away.displayName),
            ),
    )

    private companion object {
        const val ROUNDS = 1_000
        const val SPOKEN = 20_000
    }
}
