package net.barnflix.proxic.hall

import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.testApplication
import io.ktor.websocket.Frame
import io.ktor.websocket.readText
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.AccountChanges
import net.barnflix.proxic.auth.accounts.AccountStatus
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.AdminTool
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.accounts.User
import net.barnflix.proxic.auth.signin.CSRF_COOKIE
import net.barnflix.proxic.auth.signin.CSRF_HEADER
import net.barnflix.proxic.auth.signin.SESSION_COOKIE
import net.barnflix.proxic.auth.signin.Sessions
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.deck.DeckAuthorization
import net.barnflix.proxic.emailOf
import net.barnflix.proxic.lobby.LobbyConnection
import net.barnflix.proxic.lobby.LobbyHub
import net.barnflix.proxic.lobby.LobbyService
import net.barnflix.proxic.lobby.StandingsDesk
import net.barnflix.proxic.lobby.StandingsSource
import net.barnflix.proxic.lobby.playersMessage
import net.barnflix.proxic.match.launch.Match
import net.barnflix.proxic.match.launch.MatchAnnouncer
import net.barnflix.proxic.match.launch.MatchParticipant
import net.barnflix.proxic.match.launch.MatchStatus
import net.barnflix.proxic.match.live.LiveMatch
import net.barnflix.proxic.match.live.MatchEndings
import net.barnflix.proxic.match.records.MatchRecords
import net.barnflix.proxic.match.worker.GameOutcome
import net.barnflix.proxic.match.worker.MatchWorker
import net.barnflix.proxic.module
import net.barnflix.proxic.room.RoomService
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.time.Duration
import java.time.Instant
import java.util.UUID
import java.util.concurrent.atomic.AtomicInteger
import kotlin.concurrent.thread
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/**
 * When the kept Hall is read again, and when the lobby is told: after what
 * the trigger tests do not drive (HallTriggersTest has the others).
 */
class HallRefreshTest {
    private var container: FreshDatabase? = null
    private var database: Database? = null
    private val password = "a perfectly fine passphrase"
    private lateinit var ann: UUID
    private lateinit var bea: UUID
    private val reads = AtomicInteger()

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh()
        database = Database.connect(config())!!.also { it.migrate() }
        val accounts = Accounts(source())
        ann = accounts.createUser("Ann", password, Role.PLAYER).userId
        bea = accounts.createUser("Bea", password, Role.PLAYER).userId
    }

    @AfterTest
    fun stop() {
        database?.close()
        container?.stop()
    }

    private fun config() =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = container!!.jdbcUrl,
            forgeWorkerJar = null,
            dataRoot = "build/test-hall-refresh",
            secureCookies = false,
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
        )

    private fun source() = database!!.dataSource()

    /** The server's kept Hall, counting its readings of the database. */
    private fun cache() =
        HallGameSource(source()).let { games ->
            HallCache(accounts = games::activeUsers) { games.hall().also { reads.incrementAndGet() } }
        }

    private fun seed(
        until: Instant,
        count: Int = 6,
    ) = HallSeed.games(
        source(),
        listOf(ann, bea),
        HallSeed.decks(source(), listOf(ann, bea), 2),
        count,
        until = until,
        span = Duration.ofHours(count.toLong()),
    )

    /** What a player in the lobby was sent since last asked: each message's type, with the message. */
    private fun Channel<Frame>.heard(): List<Pair<String, JsonObject>> =
        generateSequence { tryReceive().getOrNull() }
            .filterIsInstance<Frame.Text>()
            .map { Json.parseToJsonElement(it.readText()).jsonObject }
            .map { it["type"]!!.jsonPrimitive.content to it }
            .toList()

    private fun LobbyHub.listener() =
        Channel<Frame>(Channel.UNLIMITED).also {
            register(LobbyConnection("c1", User(bea, "Bea", "Bea", Role.PLAYER, AccountStatus.ACTIVE), it))
        }

    private fun JsonObject.podium() = this["podium"]!!.jsonArray.map { it.jsonObject["userId"]!!.jsonPrimitive.content }

    @Test
    fun `a finished game is in the next reading even when telling the lobby fails`() {
        val hall = cache()
        val lobby = LobbyService(LobbyHub(), RoomService(source(), DeckAuthorization(source())), hall = hall)
        val failing =
            object : MatchAnnouncer by lobby {
                override suspend fun matchChanged(
                    match: Match,
                    failureCode: String?,
                    outcome: GameOutcome?,
                    awaySeat: Int?,
                ): Unit = error("the lobby could not be told")
            }
        seed(Instant.now().minusSeconds(60), count = 1)
        assertEquals(1, hall.hall().games.size)

        // The game just seeded, played once more: running, then won by seat 1.
        val again = UUID.randomUUID()
        sql(
            "INSERT INTO match (match_id, setup_id, room_id, status, preset_id, forge_commit, forge_release, " +
                "worker_protocol_version, public_protocol_version, started_at) " +
                "SELECT '$again', gen_random_uuid(), room_id, 'RUNNING', preset_id, forge_commit, forge_release, " +
                "1, 1, now() FROM match",
        )
        sql(
            "INSERT INTO match_participant (match_id, user_id, seat_number, deck_name_snapshot, " +
                "display_name_snapshot) SELECT '$again', user_id, seat_number, 'A deck', 'x' FROM match_participant",
        )
        val seats = listOf(ann, bea).mapIndexed { i, who -> MatchParticipant(who, i + 1, null, "A deck", "x") }
        val match = Match(again, UUID.randomUUID(), UUID.randomUUID(), MatchStatus.RUNNING, "open-format", seats)
        MatchEndings(MatchRecords(source()), failing, null).finish(
            LiveMatch(match, MatchWorker(config(), again)),
            GameOutcome(GameOutcome.WINNER, 1, 7),
            alreadyGone = false,
        )
        assertEquals(2, hall.hall().games.size, "the Hall has the game")
        lobby.timers.cancel()
    }

    private fun sql(statement: String) {
        source().connection.use { connection -> connection.createStatement().use { it.executeUpdate(statement) } }
    }

    @Test
    fun `a new name or picture tells the lobby without reading the games again`() {
        seed(Instant.now().minusSeconds(60))
        val hall = cache()
        val hub = LobbyHub()
        val changes = AccountChanges()
        val lobby =
            LobbyService(
                hub,
                RoomService(source(), DeckAuthorization(source())),
                accountChanges = changes,
                standings = StandingsSource(source(), hall)::standings,
                hall = hall,
            )
        val ears = hub.listener()
        hall.hall()
        runBlocking { changes.changed() }
        assertEquals(listOf("PLAYERS", "STANDINGS"), ears.heard().map { it.first })
        assertEquals(1, reads.get(), "read once, before the change")
        // An account switched off is counted from, so that one reads again.
        Accounts(source()).setStatus(ann, AccountStatus.DISABLED)
        runBlocking { changes.changed() }
        assertEquals(2, reads.get())
        lobby.timers.cancel()
    }

    @Test
    fun `an account disabled by arena-admin leaves the board at the next look`() {
        seed(Instant.now().minusSeconds(60))
        val hall = cache()
        val hub = LobbyHub()
        val desk =
            StandingsDesk(hub, hall, StandingsSource(source(), hall)::standings) { playersMessage(emptyList()) }
        val ears = hub.listener()
        runBlocking { desk.look() }
        assertTrue(
            ann.toString() in
                ears
                    .heard()
                    .single()
                    .second
                    .podium(),
        )
        runBlocking { desk.look() }
        assertEquals(emptyList(), ears.heard(), "nothing changed: nobody is told")

        val done = AdminTool(Accounts(source()), Sessions(source()), source()).run(listOf("disable", emailOf("Ann")))
        assertEquals(0, done.exitCode, done.toString())
        runBlocking { desk.look() }
        val told = ears.heard()
        assertEquals(listOf("PLAYERS", "STANDINGS"), told.map { it.first })
        assertEquals(listOf(bea.toString()), told.last().second.podium())
    }

    @Test
    fun `an open lobby is told when the season ends and when the Belt falls due`() {
        // Six games on 5 January: one of the two holds the Belt from then.
        seed(Instant.parse("2027-01-05T12:00:00Z"))
        val hall = cache()
        var now = Instant.parse("2027-01-06T12:00:00Z")
        val hub = LobbyHub()
        val standings = StandingsSource(source(), hall) { now }
        val desk = StandingsDesk(hub, hall, standings::standings) { playersMessage(emptyList()) }
        val ears = hub.listener()
        runBlocking { desk.look() }
        val before = ears.heard().single().second
        assertEquals(2, before.podium().size)

        // Nobody else played, so the holder keeps it, but the lobby hears the date has passed.
        now = Instant.parse(before["beltDefendBy"]!!.jsonPrimitive.content).plusSeconds(1)
        runBlocking { desk.look() }
        assertEquals(listOf("STANDINGS"), ears.heard().map { it.first }, "the Belt fell due")

        now = Instant.parse("2027-02-02T12:00:00Z")
        runBlocking { desk.look() }
        assertEquals(
            emptyList(),
            ears
                .heard()
                .single()
                .second
                .podium(),
            "a new season: no places yet",
        )
        assertEquals(1, reads.get(), "no game was read again for it")
    }

    @Test
    fun `the lobby's look goes on after one that failed`() {
        val seen = CompletableDeferred<Unit>()
        var looks = 0
        val desk =
            StandingsDesk(
                LobbyHub(),
                null,
                {
                    looks++
                    if (looks == 1) error("the database is away")
                    seen.complete(Unit)
                    null
                },
            ) { playersMessage(emptyList()) }
        runBlocking {
            val watching = launch { desk.watch(Duration.ofMillis(5)) }
            withTimeout(10_000) { seen.await() }
            watching.cancel()
        }
    }

    @Test
    fun `players asking together after a change share one reading of the games`() {
        seed(Instant.now().minusSeconds(60))
        val games = HallGameSource(source())
        val hall =
            HallCache(accounts = games::activeUsers) {
                reads.incrementAndGet()
                Thread.sleep(200)
                games.hall()
            }
        val got = java.util.concurrent.ConcurrentLinkedQueue<Hall>()
        List(8) { thread { got += hall.hall() } }.forEach { it.join() }
        assertEquals(1, reads.get())
        assertEquals(8 to 1, got.size to got.distinct().size, "all eight have it")
    }

    @Test
    fun `Generous goes as soon as the only share is taken back`() {
        val deck = HallSeed.decks(source(), listOf(ann), 1).single()
        testApplication {
            application { module(config()) }
            val cookies =
                client
                    .post("/api/auth/login") {
                        contentType(ContentType.Application.Json)
                        setBody("""{"email":"${emailOf("Ann")}","password":"$password"}""")
                    }.headers
                    .getAll(HttpHeaders.SetCookie)!!

            fun cookie(name: String) =
                cookies.first { it.startsWith("$name=") }.substringAfter("=").substringBefore(";")
            val signedIn = "$SESSION_COOKIE=${cookie(SESSION_COOKIE)}; $CSRF_COOKIE=${cookie(CSRF_COOKIE)}"

            suspend fun generous() =
                client.get("/api/hall") { header(HttpHeaders.Cookie, signedIn) }.bodyAsText().contains("\"generous\"")
            assertFalse(generous())
            val shared =
                client.post("/api/decks/$deck/shares") {
                    header(HttpHeaders.Cookie, signedIn)
                    header(CSRF_HEADER, cookie(CSRF_COOKIE))
                    contentType(ContentType.Application.Json)
                    setBody("""{"userId":"$bea"}""")
                }
            assertEquals(HttpStatusCode.Created, shared.status, shared.bodyAsText())
            assertTrue(generous())
            val revoked =
                client.delete("/api/decks/$deck/shares/$bea") {
                    header(HttpHeaders.Cookie, signedIn)
                    header(CSRF_HEADER, cookie(CSRF_COOKIE))
                }
            assertEquals(HttpStatusCode.NoContent, revoked.status)
            assertFalse(generous(), "taken back: read again at once")
        }
    }
}
