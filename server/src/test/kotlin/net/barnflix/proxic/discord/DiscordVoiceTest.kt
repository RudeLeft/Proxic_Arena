package net.barnflix.proxic.discord

import org.slf4j.LoggerFactory
import java.net.InetAddress
import java.net.ServerSocket
import java.sql.SQLException
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset
import java.util.UUID
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger
import kotlin.concurrent.thread
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * The tables' channels against a stand-in Discord: made when a
 * room opens, kept for a rematch, everyone moved to Lobby and the channel
 * deleted a minute after the room closes, leftovers cleared after a restart,
 * and Discord failing (errors, a rate limit, no answer) never reaching
 * anybody who called in.
 */
class DiscordVoiceTest {
    private val discord = StandInDiscord()
    private val rooms = CopyOnWriteArrayList<TableRoom>()
    private val clock = TestClock(Instant.parse("2026-12-05T20:00:00Z"))
    private val voices = mutableListOf<DiscordVoice>()
    private val log = LoggerFactory.getLogger(DiscordVoiceTest::class.java)

    private class TestClock(
        var now: Instant,
    ) : Clock() {
        override fun getZone(): ZoneId = ZoneOffset.UTC

        override fun withZone(zone: ZoneId?): Clock = this

        override fun instant(): Instant = now

        fun pass(duration: Duration) {
            now = now.plus(duration)
        }
    }

    /** Asked before the rooms are given; a test makes the database fail here. */
    @Volatile private var askingRooms: () -> Unit = {}

    private fun voice(invite: String? = null): DiscordVoice =
        DiscordVoice(
            discord.config(invite),
            {
                askingRooms()
                rooms.toList()
            },
            log,
            clock,
        ).also { voices += it }

    @AfterTest
    fun stop() {
        voices.forEach { it.stop() }
        discord.close()
    }

    private fun tableChannels(): List<StandInDiscord.Channel> {
        val category = discord.named(DiscordVoice.CATEGORY_NAME).single()
        return discord.channels.values.filter { it.parentId == category.id }
    }

    private fun lobbyId(): String = discord.named(DiscordVoice.LOBBY_NAME).single().id

    private fun eventually(
        what: String,
        seen: () -> String = { "" },
        test: () -> Boolean,
    ) {
        val until = System.nanoTime() + Duration.ofSeconds(10).toNanos()
        while (!test()) {
            check(System.nanoTime() < until) { "never: $what${seen()}" }
            Thread.sleep(25)
        }
    }

    @Test
    fun `a room opening gets its own voice channel under Proxic Tables, and a Lobby channel is made`() {
        val voice = voice()
        val friday = TableRoom(UUID.randomUUID(), "Friday Night")
        rooms += friday
        voice.stepNow()

        val category = discord.named(DiscordVoice.CATEGORY_NAME).single()
        assertEquals(DiscordRest.CATEGORY, category.type)
        val lobby = discord.named(DiscordVoice.LOBBY_NAME).single()
        assertEquals(DiscordRest.VOICE, lobby.type)
        assertNull(lobby.parentId, "Lobby is not a table: outside Proxic Tables")
        val table = tableChannels().single()
        assertEquals("Friday Night", table.name)
        assertEquals(DiscordRest.VOICE, table.type)

        val view = voice.view
        assertTrue(view.available)
        assertEquals("https://discord.com/channels/${discord.guildId}/${lobby.id}", view.lobbyUrl)
        assertEquals(
            listOf(VoiceTable(friday.roomId.toString(), "https://discord.com/channels/${discord.guildId}/${table.id}")),
            view.tables,
        )
    }

    @Test
    fun `a rematch in the same room keeps the same channel`() {
        val voice = voice()
        val room = TableRoom(UUID.randomUUID(), "Twandle's room")
        rooms += room
        voice.stepNow()
        val first = tableChannels().single().id
        // Game 1 ends, game 2 starts: the room never closed, so nothing changes.
        repeat(3) { voice.stepNow() }
        assertEquals(first, tableChannels().single().id)
        assertEquals(1, discord.calls.count { it.method == "POST" && it.body.contains("Twandle") })
    }

    @Test
    fun `a minute after the room closes, everyone in its channel goes to Lobby, then the channel is deleted`() {
        val voice = voice()
        voice.startGateway()
        val room = TableRoom(UUID.randomUUID(), "Friday Night")
        rooms += room
        voice.stepNow()
        val table = tableChannels().single()
        discord.join("300000000000000001", "cory_mtg", table.id)
        discord.join("300000000000000002", "Aerri", table.id)
        // Seen once on CI (50321711551), not reproduced; the failure says what the
        // bot saw, so the next sighting names its cause.
        eventually("the bot sees both in the table", {
            "; the bot sees ${voice.gateway.voice.inChannel(table.id)}, live ${voice.gateway.live}, " +
                "connections ${discord.liveConnections}, identifies ${discord.identifies.get()}, " +
                "Discord has ${discord.voice}"
        }) {
            voice.gateway.voice
                .inChannel(table.id)
                .size == 2
        }

        rooms.clear()
        voice.stepNow()
        assertTrue(discord.channels.containsKey(table.id), "still there: the minute has not passed")
        assertTrue(voice.view.tables.isEmpty(), "the closed room's button goes with the room")

        clock.pass(Duration.ofSeconds(59))
        voice.stepNow()
        assertTrue(discord.channels.containsKey(table.id), "59 seconds: still there")

        clock.pass(Duration.ofSeconds(2))
        voice.stepNow()
        assertFalse(discord.channels.containsKey(table.id), "past the minute: deleted")
        assertEquals(lobbyId(), discord.voice["300000000000000001"])
        assertEquals(lobbyId(), discord.voice["300000000000000002"])
        // Moved first, deleted after: nobody was cut off.
        val order = discord.calls.map { "${it.method} ${it.path}" }
        val lastMove = order.indexOfLast { it.startsWith("PATCH") }
        val delete = order.indexOf("DELETE /channels/${table.id}")
        assertTrue(lastMove in 0 until delete, order.toString())
    }

    @Test
    fun `after a restart, leftover table channels are cleared and an open room keeps its own`() {
        val category = discord.channel(DiscordVoice.CATEGORY_NAME, DiscordRest.CATEGORY)
        val lobby = discord.channel(DiscordVoice.LOBBY_NAME, DiscordRest.VOICE)
        val kept = discord.channel("Friday Night", DiscordRest.VOICE, category.id)
        val leftover = discord.channel("Old Table", DiscordRest.VOICE, category.id)
        discord.join("300000000000000003", "pomgy", leftover.id)
        rooms += TableRoom(UUID.randomUUID(), "Friday Night")

        val voice = voice()
        voice.startGateway()
        // The live connection's first Guild Create starts a pass by itself.
        eventually("the live connection is up") { voice.gateway.live }
        voice.stepNow()
        eventually("the leftover is gone") { !discord.channels.containsKey(leftover.id) }

        assertFalse(discord.channels.containsKey(leftover.id), "a channel with no open room is cleared")
        assertEquals(lobby.id, discord.voice["300000000000000003"], "moved to Lobby first")
        assertTrue(discord.channels.containsKey(kept.id), "the open room's channel is adopted, not remade")
        assertEquals(0, discord.calls.count { it.method == "POST" }, "nothing made: category, Lobby and table existed")
        assertEquals(listOf(kept.id), voice.view.tables.map { it.url.substringAfterLast('/') })
    }

    @Test
    fun `after a restart, a channel two open rooms could own is left alone until neither is open`() {
        val category = discord.channel(DiscordVoice.CATEGORY_NAME, DiscordRest.CATEGORY)
        discord.channel(DiscordVoice.LOBBY_NAME, DiscordRest.VOICE)
        val shared = discord.channel("Friday Night", DiscordRest.VOICE, category.id)
        discord.join("300000000000000003", "pomgy", shared.id)
        repeat(2) { rooms += TableRoom(UUID.randomUUID(), "Friday Night") }

        val voice = voice()
        voice.startGateway()
        eventually("the live connection is up") { voice.gateway.live }
        voice.stepNow()
        assertTrue(discord.channels.containsKey(shared.id), "people may be talking in it")
        assertEquals(shared.id, discord.voice["300000000000000003"])
    }

    @Test
    fun `a channel deleted while the bot was disconnected is made again when it reconnects`() {
        val voice = voice()
        voice.startGateway()
        val room = TableRoom(UUID.randomUUID(), "Friday Night")
        rooms += room
        voice.stepNow()
        eventually("the live connection is up") { voice.gateway.live }
        val oldLobby = lobbyId()
        val oldTable = tableChannels().single().id
        // Somebody deletes Lobby and the table's channel in Discord while the bot is away.
        discord.gatewayDown = true
        discord.dropGateway()
        eventually("the list is not live") { !voice.gateway.live }
        discord.channels.remove(oldLobby)
        discord.channels.remove(oldTable)
        discord.gatewayDown = false
        eventually("live again") { voice.gateway.live }
        eventually("Lobby made again") { discord.named(DiscordVoice.LOBBY_NAME).isNotEmpty() }
        eventually("the table's channel made again") { tableChannels().size == 1 }
        val newLobby = lobbyId()
        assertTrue(newLobby != oldLobby)
        // Read with care: while the bot reconnects the view can be empty for a moment
        // (CI run 47689147208 caught `lobbyUrl!!` there), and that is "not yet", not a failure.
        eventually("the pages are told the new links") {
            val table = tableChannels().singleOrNull()?.id
            voice.view.lobbyUrl?.endsWith("/$newLobby") == true &&
                table != null &&
                voice.view.tables
                    .singleOrNull()
                    ?.url
                    ?.endsWith("/$table") == true
        }
    }

    @Test
    fun `nothing that calls in waits for Discord, however slow it is`() {
        val voice = voice()
        discord.hangMillis = 8_000
        rooms += TableRoom(UUID.randomUUID(), "Slow Table")
        val started = System.nanoTime()
        repeat(20) { voice.nudge() }
        val took = Duration.ofNanos(System.nanoTime() - started)
        assertTrue(took < Duration.ofMillis(200), "the nudges took $took")
        assertFalse(voice.view.available)
    }

    @Test
    fun `Discord erroring or rate limiting hides the buttons and is said on the Admin line, and never throws`() {
        val voice = voice()
        rooms += TableRoom(UUID.randomUUID(), "Friday Night")
        voice.stepNow()
        assertTrue(voice.view.available)

        discord.failWith = 503
        // The channel list is cached; a new room's channel is the call that fails.
        rooms += TableRoom(UUID.randomUUID(), "Second Table")
        voice.stepNow()
        assertFalse(voice.view.available, "Discord down: no box, no buttons")
        assertEquals("PROBLEM", voice.status().state)
        assertTrue(voice.status().detail!!.contains("503"), voice.status().toString())

        discord.failWith = null
        discord.rateLimitSeconds = 120.0
        clock.pass(Duration.ofSeconds(31))
        voice.stepNow()
        assertFalse(voice.view.available)
        val calls = discord.calls.size
        clock.pass(Duration.ofSeconds(60))
        voice.stepNow()
        assertEquals(calls, discord.calls.size, "inside Discord's 120 seconds: no call at all")

        discord.rateLimitSeconds = null
        clock.pass(Duration.ofSeconds(61))
        voice.stepNow()
        assertTrue(voice.view.available, "back once Discord is")
        assertEquals(2, voice.view.tables.size)
        assertNotNull(voice.status().lastError, "the last error stays on the Admin line")
    }

    @Test
    fun `a table that cannot get a channel goes without, and the others carry on`() {
        val voice = voice()
        voice.stepNow()
        discord.failCreatesWith = 400
        rooms += TableRoom(UUID.randomUUID(), "Fifty-first Table")
        voice.stepNow()
        assertTrue(voice.view.available, "one refused channel is not Discord down")
        assertTrue(voice.view.tables.isEmpty())
        assertTrue(voice.status().detail!!.contains("50035"), voice.status().toString())
    }

    @Test
    fun `a refused key says so on the Admin line, never the key itself`() {
        val voice = voice()
        discord.failWith = 401
        voice.stepNow()
        val status = voice.status()
        assertEquals("PROBLEM", status.state)
        assertTrue(status.detail!!.contains("refused the bot's key"), status.toString())
        assertFalse(status.toString().contains("stand-in-bot"), status.toString())
        assertFalse(voice.view.available)
    }

    @Test
    fun `the Lobby list is live, in arrival order, and says when the live connection is gone`() {
        val voice = voice()
        voice.startGateway()
        voice.stepNow()
        eventually("the live connection is up") { voice.gateway.live }
        val lobby = lobbyId()
        discord.join("300000000000000011", "cory_mtg", lobby)
        discord.join("300000000000000012", "Aerri", lobby)
        discord.join("300000000000000013", "pomgy", "999")
        eventually("two in Lobby") { voice.view.people.size == 2 }
        assertTrue(voice.view.live)
        assertEquals(listOf("cory_mtg", "Aerri"), voice.view.people.map { it.name })
        assertTrue(
            voice.view.people[0]
                .face
                .startsWith("/api/voice/faces/300000000000000011?v="),
        )

        discord.join("300000000000000011", "cory_mtg", null)
        eventually("cory left") { voice.view.people.map { it.name } == listOf("Aerri") }

        discord.gatewayDown = true
        discord.dropGateway()
        eventually("the list is not live") { !voice.view.live }
        assertTrue(voice.view.available, "the box and the Join button stay")
        assertTrue(voice.view.people.isEmpty())

        discord.gatewayDown = false
        eventually("live again") { voice.view.live }
        assertEquals(listOf("Aerri"), voice.view.people.map { it.name })
    }

    @Test
    fun `a face is served for somebody in the Lobby channel, and nobody else`() {
        val voice = voice()
        voice.startGateway()
        voice.stepNow()
        discord.join("300000000000000021", "Aerri", lobbyId())
        eventually("Aerri in") { voice.view.people.size == 1 }
        val faces = VoiceFaces(voice)
        assertTrue(faces.of("300000000000000021")!!.contentEquals(StandInDiscord.PNG))
        assertNull(faces.of("300000000000000099"))
        discord.join("300000000000000022", "Bix", discord.channel("Somewhere Else", DiscordRest.VOICE).id)
        discord.join("300000000000000023", "Cam", lobbyId())
        eventually("Cam in, after Bix") { voice.view.people.size == 2 }
        assertNull(faces.of("300000000000000022"))
    }

    @Test
    fun `not set up, nothing runs and nothing is offered`() {
        val voice = DiscordVoice(DiscordConfig(null, null, null), { rooms.toList() }, log, clock).also { voices += it }
        voice.start()
        voice.nudge()
        assertFalse(voice.view.available)
        assertEquals("NOT_SET_UP", voice.status().state)
        assertTrue(discord.calls.isEmpty())
    }

    @Test
    fun `the settings never print the key, and a room name makes a tidy channel name`() {
        val config = DiscordConfig("a-real-looking-key", "100000000000000001", "https://discord.gg/abc")
        assertFalse(config.toString().contains("a-real-looking-key"))
        assertTrue(config.configured)
        assertEquals(
            "PROXIC_DISCORD_SERVER_ID should be the server's ID, a long number (Copy Server ID in Discord).",
            DiscordConfig("k", "my server", null).problem(),
        )
        assertEquals("Friday Night", DiscordVoice.channelName("  Friday \n Night "))
        assertEquals(100, DiscordVoice.channelName("x".repeat(140)).length)
        val standIn =
            DiscordConfig.fromEnvironment {
                if (it ==
                    "PROXIC_TEST_DISCORD_URL"
                ) {
                    "http://host:9081/"
                } else {
                    null
                }
            }
        assertEquals("http://host:9081/api/v10", standIn.apiBase)
        assertTrue(standIn.configured && standIn.standIn)
        assertFalse(DiscordConfig.fromEnvironment { null }.attempted)
    }

    @Test
    fun `the database failing during a pass costs that pass only`() {
        val voice = voice()
        rooms += TableRoom(UUID.randomUUID(), "Friday Night")
        askingRooms = { throw SQLException("the database is away") }
        voice.stepNow()
        askingRooms = {}
        voice.stepNow()
        assertEquals("Friday Night", tableChannels().single().name)
    }

    @Test
    fun `an open room's channel is not cleared when the rooms cannot be read after a restart`() {
        val category = discord.channel(DiscordVoice.CATEGORY_NAME, DiscordRest.CATEGORY)
        discord.channel(DiscordVoice.LOBBY_NAME, DiscordRest.VOICE)
        val inUse = discord.channel("Friday Night", DiscordRest.VOICE, category.id)
        rooms += TableRoom(UUID.randomUUID(), "Friday Night")
        val voice = voice()
        askingRooms = { error("the database is away") }
        voice.stepNow()
        askingRooms = {}
        voice.stepNow()
        assertEquals(listOf(inUse), tableChannels())
        assertEquals(listOf(inUse.id), voice.view.tables.map { it.url.substringAfterLast('/') })
    }

    /** Runs [test] with a live connection to [url] that waits a short time for its hello. */
    private fun impatient(
        url: String,
        test: (DiscordGateway) -> Unit,
    ) {
        val scheduler = Executors.newSingleThreadScheduledExecutor()
        val gateway =
            DiscordGateway(discord.config(), { url }, scheduler, log, {}, helloWait = Duration.ofMillis(300))
        try {
            gateway.start()
            test(gateway)
        } finally {
            gateway.stop()
            scheduler.shutdownNow()
        }
    }

    @Test
    fun `a live connection that never opens is given up and tried again`() {
        val tries = AtomicInteger()
        ServerSocket(0, 5, InetAddress.getLoopbackAddress()).use { silent ->
            val held = mutableListOf<java.net.Socket>()
            thread(isDaemon = true) {
                runCatching {
                    while (true) {
                        held += silent.accept()
                        tries.incrementAndGet()
                    }
                }
            }
            impatient("ws://127.0.0.1:${silent.localPort}") { gateway ->
                eventually("a second try") { tries.get() >= 2 }
                assertEquals("The live connection to Discord did not open.", gateway.problem)
            }
        }
    }

    @Test
    fun `a live connection that opens and says nothing is given up and tried again`() {
        discord.gatewaySilent = true
        impatient("ws://127.0.0.1:${discord.port}/gateway") { gateway ->
            eventually("it is given up") { gateway.problem != null }
            discord.gatewaySilent = false
            eventually("live on the next try") { gateway.live }
        }
    }
}
