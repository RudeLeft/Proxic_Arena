package net.barnflix.proxic.lobby

import io.ktor.websocket.Frame
import io.ktor.websocket.readText
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.accounts.User
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.deck.DeckAuthorization
import net.barnflix.proxic.findByName
import net.barnflix.proxic.room.RoomService
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.time.Duration
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

/**
 * PHASE_07 Amendment 11 — an invitation lasts "until either of you
 * signs out", and a reload is not signing out.
 *
 * Against the service directly, with a short grace in place of the
 * real minute: the subject is timing, and a socket test would spend
 * that minute waiting.
 */
class InvitationGraceTest {
    private var container: FreshDatabase? = null
    private var database: Database? = null
    private val json = Json { ignoreUnknownKeys = true }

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

    private fun service(): Pair<LobbyService, RoomService> {
        val source = database!!.dataSource()
        val rooms = RoomService(source, DeckAuthorization(source))
        return LobbyService(LobbyHub(), rooms, offlineGrace = Duration.ofMillis(400)) to rooms
    }

    @Test
    fun `a reload inside the grace keeps the invitation, staying gone ends it for the host`() =
        runBlocking {
            val (lobby, rooms) = service()
            val host = user("RudeLeft")
            val guest = user("Pat")
            rooms.create(host.userId)
            val hostOut = Channel<Frame>(Channel.UNLIMITED)
            val hostSession = lobby.open("h", host, hostOut)
            lobby.open("g1", guest, Channel(Channel.UNLIMITED))
            hostSession.handle(
                "INVITE",
                buildJsonObject {
                    put("type", "INVITE")
                    put("userId", guest.userId.toString())
                },
            )
            hostOut.next("INVITATION_SENT")!!

            // A reload: gone, and back before the grace runs out.
            lobby.close("g1", guest)
            delay(100)
            val reloaded = Channel<Frame>(Channel.UNLIMITED)
            lobby.open("g2", guest, reloaded)
            reloaded.next("INVITED")!!
            delay(600)
            assertNull(hostOut.next("INVITATION_ENDED"), "a reload ended the invitation")

            // Gone for good: the host hears it, and why.
            lobby.close("g2", guest)
            val ended = hostOut.next("INVITATION_ENDED")!!
            assertEquals("OFFLINE", ended["reason"]!!.jsonPrimitive.content)
        }

    /**
     * Maintenance fix 2026-12-06 (owner, by prompt) -- a player who has
     * gone offline is still named by their display name: in the "Invited"
     * the host's reload re-sends (InvitationDesk.resend) and in the ending
     * when the grace runs out (InvitationDesk.end). Spec 0154 dropped the
     * username from PresenceEntry and InvitationDesk.entry still passed
     * "" first, so the name arrived empty (and sat in the avatar field).
     */
    @Test
    fun `an invitation to a player gone offline names them by display name`() =
        runBlocking {
            val source = database!!.dataSource()
            val rooms = RoomService(source, DeckAuthorization(source))
            val names = AccountNames(source)
            val lobby =
                LobbyService(LobbyHub(), rooms, accounts = { names.active() }, offlineGrace = Duration.ofMillis(400))
            val host = user("RudeLeft")
            val guest = user("Pat")
            rooms.create(host.userId)
            val hostSession = lobby.open("h1", host, Channel(Channel.UNLIMITED))
            lobby.open("g", guest, Channel(Channel.UNLIMITED))
            hostSession.handle(
                "INVITE",
                buildJsonObject {
                    put("type", "INVITE")
                    put("userId", guest.userId.toString())
                },
            )

            // Pat leaves; the host reloads inside the grace and is re-sent the invitation.
            lobby.close("g", guest)
            lobby.close("h1", host)
            val reloaded = Channel<Frame>(Channel.UNLIMITED)
            lobby.open("h2", host, reloaded)
            val sent = reloaded.next("INVITATION_SENT")!!
            assertEquals(
                guest.displayName,
                sent["to"]!!.jsonObject["displayName"]?.jsonPrimitive?.content,
                "the re-sent invitation names the offline player: $sent",
            )

            // The grace runs out: the ending names Pat too.
            val ended = reloaded.next("INVITATION_ENDED")!!
            assertEquals("OFFLINE", ended["reason"]!!.jsonPrimitive.content)
            assertEquals(
                guest.displayName,
                ended["other"]!!.jsonObject["displayName"]?.jsonPrimitive?.content,
                "the ending names the offline player: $ended",
            )
        }

    /**
     * Spec 0054 -- inviting is something happening in the host's room: the
     * room's idle clock starts again (the same hook a chat line uses).
     */
    @Test
    fun `an invitation sent moves the host's room clock`() =
        runBlocking {
            val source = database!!.dataSource()
            val rooms = RoomService(source, DeckAuthorization(source))
            val touched = mutableListOf<java.util.UUID>()
            val lobby =
                LobbyService(LobbyHub(), rooms, chatted = { userId -> touched.add(userId) })
            val host = user("RudeLeft")
            val guest = user("Pat")
            rooms.create(host.userId)
            val hostOut = Channel<Frame>(Channel.UNLIMITED)
            val hostSession = lobby.open("h", host, hostOut)
            lobby.open("g", guest, Channel(Channel.UNLIMITED))
            hostSession.handle(
                "INVITE",
                buildJsonObject {
                    put("type", "INVITE")
                    put("userId", guest.userId.toString())
                },
            )
            hostOut.next("INVITATION_SENT")!!
            assertEquals(listOf(host.userId), touched, "the invitation moved the host's room clock")
        }
}
