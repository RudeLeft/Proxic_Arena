package net.barnflix.proxic.discord

import kotlinx.serialization.Serializable
import net.barnflix.proxic.base.warnCoded
import org.slf4j.Logger
import java.time.Clock
import java.time.Duration
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

// A Discord voice channel for each table
// (the owner's choice: anyone in the server may enter, voice only, deleted one minute
// after its room closes, everyone still in it moved to the permanent Lobby
// channel first; a rematch keeps the same channel).
//
// How it stays off every game's path: rooms and games never call Discord.
// The lobby only NUDGES this (a flag and a task on this class's own thread),
// and this reads the open rooms itself, on that thread, and makes Discord
// match them: a channel for each open room, a minute's grace for each closed
// one. A failure is logged once and remembered for the Admin page; Discord
// down only hides the buttons. Nothing waits for an answer from here.
//
// After a restart nothing is remembered: the first pass adopts each channel
// in Proxic Tables whose name is one open room's (so a table talking through
// an update keeps its channel), and clears away every other one (the spec's
// "leftover table channels": moved to Lobby, then deleted).

/** An open room, as its table channel needs it: its id and the name players see. */
data class TableRoom(
    val roomId: UUID,
    val name: String,
)

/** Somebody in the Lobby voice channel, for the box. Discord's name and picture: no Arena account. */
@Serializable
data class VoicePerson(
    val id: String,
    val name: String,
    /** This server's copy of their picture (VoiceFaces). */
    val face: String,
)

@Serializable
data class VoiceTable(
    val roomId: String,
    val url: String,
)

/** What every lobby page is told (VOICE). [available] false: no box, no buttons. */
@Serializable
data class VoiceView(
    val available: Boolean,
    val lobbyUrl: String? = null,
    val inviteUrl: String? = null,
    /** The live list is up; false shows "Voice list unavailable" (the button still works). */
    val live: Boolean = false,
    val people: List<VoicePerson> = emptyList(),
    val tables: List<VoiceTable> = emptyList(),
)

/** Admin → Server and Checks: the Discord line. */
@Serializable
data class DiscordStatusView(
    /** NOT_SET_UP, CONNECTING, CONNECTED or PROBLEM. */
    val state: String,
    /** The problem now, in words, when PROBLEM. */
    val detail: String? = null,
    /** The last error seen, and when, even once things work again. */
    val lastError: String? = null,
    val lastErrorAt: String? = null,
)

class DiscordVoice(
    /** The settings it runs with (Link Discord reads the Client Secret here). */
    val config: DiscordConfig,
    /** The rooms open now (RoomList.active), read on this class's thread. */
    rooms: () -> List<TableRoom>,
    private val log: Logger,
    private val clock: Clock = Clock.systemUTC(),
    /** One minute (the owner's choice). */
    closeDelay: Duration = Duration.ofMinutes(1),
    private val rest: DiscordRest = DiscordRest(config),
    /** Linked players: Discord account -> Arena account. */
    private val links: () -> Map<String, UUID> = { emptyMap() },
) {
    private val thread: ScheduledExecutorService = singleThread("proxic-discord")
    private val gatewayThread: ScheduledExecutorService = singleThread("proxic-discord-live")

    val gateway: DiscordGateway =
        DiscordGateway(
            config,
            gatewayUrl = { DiscordRest(config).gatewayUrl() },
            scheduler = gatewayThread,
            log = log,
            changed = { post(::publish) },
            channelDeleted = { id ->
                post {
                    tables.forget(id)
                    nudge()
                }
            },
            guildAgain = {
                post {
                    tables.listAgain()
                    nudge()
                }
            },
        )

    /** Only touched on [thread]. */
    private val tables: TableChannels =
        TableChannels(
            rest,
            rooms,
            log,
            closeDelay,
            inChannel = { channel -> gateway.voice.inChannel(channel).takeIf { gateway.live } },
            passAfter = { wait ->
                runCatching { thread.schedule(::nudge, wait.toMillis() + SETTLE_MILLIS, TimeUnit.MILLISECONDS) }
            },
        )

    /** Told (on this class's thread) when [view] changes; the lobby sends it to every page. */
    @Volatile
    var changed: (VoiceView) -> Unit = {}

    @Volatile
    var view: VoiceView = VoiceView(available = false)
        private set

    /** Linked players: where each is in voice, a click's move, a leave's. */
    val players: VoicePlayers =
        VoicePlayers(
            tables,
            gateway,
            rest,
            links,
            log,
            thread,
            passSoon = { nudge() },
        )

    private val pending = AtomicBoolean(false)

    /** Both settings are there (DiscordSwitch asks). */
    val configured: Boolean get() = config.configured

    /** The settings are there: start the live connection and the passes. */
    fun start() {
        if (!config.configured) {
            config.problem()?.let { log.warnCoded("DISCORD_NOT_SET_UP", "Discord is not set up: {}", it) }
            return
        }
        startGateway()
        thread.scheduleWithFixedDelay(::step, 0, TICK_SECONDS, TimeUnit.SECONDS)
    }

    internal fun startGateway() = gateway.start()

    fun stop() {
        gateway.stop()
        thread.shutdownNow()
        gatewayThread.shutdownNow()
    }

    /**
     * A room opened, changed or closed: a pass soon, on this class's thread.
     * Never blocks and never throws: the lobby calls it on the room's path.
     */
    fun nudge() {
        if (!config.configured) return
        if (!pending.compareAndSet(false, true)) return
        val posted =
            post {
                pending.set(false)
                step()
            }
        if (!posted) pending.set(false)
    }

    /** Runs [task] on this class's thread; false once stopped. */
    private fun post(task: () -> Unit): Boolean = runCatching { thread.execute(task) }.isSuccess

    /** Tests: one pass on this class's thread, waited for. */
    internal fun stepNow() {
        thread.submit(::step).get()
    }

    /** The picture of somebody in the Lobby channel now, as the page shows; null for anybody else (VoiceFaces). */
    fun faceOf(userId: String): String? =
        gateway.voice.avatarOf(userId)?.takeIf { gateway.voice.channelOf(userId) == tables.lobbyId }

    fun status(): DiscordStatusView {
        val last = tables.lastError
        val problem = tables.problem
        val state =
            when {
                !config.attempted -> "NOT_SET_UP"
                config.problem() != null || problem != null -> "PROBLEM"
                tables.lobbyId == null || !gateway.live -> if (gateway.problem != null) "PROBLEM" else "CONNECTING"
                else -> "CONNECTED"
            }
        return DiscordStatusView(
            state = state,
            detail = config.problem() ?: problem ?: gateway.problem?.takeIf { state == "PROBLEM" },
            lastError = last?.first,
            lastErrorAt = last?.second?.toString(),
        )
    }

    private fun step() {
        tables.pass(clock.instant())
        publish()
    }

    /** Works out what the pages see, and tells them when it changed. */
    private fun publish() {
        val lobby = tables.lobbyId
        val next =
            if (!config.configured || lobby == null || tables.down) {
                VoiceView(available = false)
            } else {
                val live = gateway.live
                VoiceView(
                    available = true,
                    lobbyUrl = config.channelLink(lobby),
                    inviteUrl = config.inviteUrl,
                    live = live,
                    people = if (live) gateway.voice.inChannel(lobby).map(::person) else emptyList(),
                    tables =
                        tables.tables.map { (roomId, channelId) ->
                            VoiceTable(roomId.toString(), config.channelLink(channelId))
                        },
                )
            }
        if (next != view) {
            view = next
            runCatching {
                changed(
                    next,
                )
            }.onFailure { log.warnCoded("NOTICE_NOT_SENT", "Discord: telling the lobby failed", it) }
        }
        // And each linked player, where they are in voice.
        players.publish(next.available)
    }

    companion object {
        const val CATEGORY_NAME = TableChannels.CATEGORY_NAME
        const val LOBBY_NAME = TableChannels.LOBBY_NAME
        private const val TICK_SECONDS = 15L
        private const val SETTLE_MILLIS = 500L

        /** A room's name as its channel's. */
        fun channelName(roomName: String): String = TableChannels.channelName(roomName)

        /** For the box: the name, and this server's copy of the picture (its address changes with it). */
        private fun person(state: VoiceState): VoicePerson =
            VoicePerson(
                state.userId,
                state.name,
                "/api/voice/faces/${state.userId}?v=${Integer.toHexString(state.avatarUrl.hashCode())}",
            )

        private fun singleThread(name: String): ScheduledExecutorService =
            Executors.newSingleThreadScheduledExecutor { runnable ->
                Thread(runnable, name).apply { isDaemon = true }
            }
    }
}
