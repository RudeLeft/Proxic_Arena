package net.barnflix.proxic.lobby

import io.ktor.websocket.Frame
import io.ktor.websocket.readText
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.accounts.User
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.deck.DeckAuthorization
import net.barnflix.proxic.findByName
import net.barnflix.proxic.match.launch.Match
import net.barnflix.proxic.match.launch.MatchParticipant
import net.barnflix.proxic.match.launch.MatchStatus
import net.barnflix.proxic.room.RoomService
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.util.UUID
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

/**
 * Spec 0128 (owner 2026-11-29, Option B) -- "End the game" before the first
 * turn ends the game with no winner. Each player's lobby hears their own
 * side of it: the one left waiting AWAY_BEFORE_START, the away player
 * ENDED_WHILE_AWAY, both with the away seat; and the away player, whose page
 * is closed, hears it on their next connect, once.
 */
class AwayBeforeStart0128Test {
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
        val accounts = Accounts(database!!.dataSource())
        for (name in listOf("RudeLeft", "Pat")) accounts.createUser(name, "a perfectly fine passphrase", Role.PLAYER)
    }

    @AfterTest
    fun stop() {
        database?.close()
        container?.stop()
    }

    private fun user(name: String): User = Accounts(database!!.dataSource()).findByName(name)!!

    private suspend fun Channel<Frame>.next(type: String): JsonObject? =
        withTimeoutOrNull(2_000) {
            while (true) {
                val frame = receive() as? Frame.Text ?: continue
                val message = json.parseToJsonElement(frame.readText()).jsonObject
                if (message["type"]?.jsonPrimitive?.content == type) return@withTimeoutOrNull message
            }
            @Suppress("UNREACHABLE_CODE")
            null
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

    @Test
    fun `each player hears their own side, and the away player hears it when they come back`() =
        runBlocking {
            val source = database!!.dataSource()
            val lobby = LobbyService(LobbyHub(), RoomService(source, DeckAuthorization(source)))
            val waiting = user("RudeLeft")
            val away = user("Pat")
            val waitingOut = Channel<Frame>(Channel.UNLIMITED)
            lobby.open("w", waiting, waitingOut)
            // Pat's page is closed: no lobby connection.
            val ended = match(waiting, away)

            lobby.matchChanged(ended, null, null, awaySeat = 2)

            val told = waitingOut.next("MATCH")!!
            assertEquals("TERMINATED", told["status"]?.jsonPrimitive?.content)
            assertEquals("AWAY_BEFORE_START", told["failureCode"]?.jsonPrimitive?.content)
            assertEquals(2, told["awaySeat"]?.jsonPrimitive?.int)
            assertNull(told["outcome"], "a game ended before its first turn carried a result")

            // Pat comes back: told once, on this connect.
            val back = Channel<Frame>(Channel.UNLIMITED)
            lobby.open("a1", away, back)
            val his = back.next("MATCH")!!
            assertEquals(ended.matchId.toString(), his["matchId"]?.jsonPrimitive?.content)
            assertEquals("ENDED_WHILE_AWAY", his["failureCode"]?.jsonPrimitive?.content)
            assertEquals(2, his["awaySeat"]?.jsonPrimitive?.int)

            // ...and only once.
            lobby.close("a1", away)
            val again = Channel<Frame>(Channel.UNLIMITED)
            lobby.open("a2", away, again)
            assertNull(again.next("MATCH"), "the ending was told twice")
        }
}
