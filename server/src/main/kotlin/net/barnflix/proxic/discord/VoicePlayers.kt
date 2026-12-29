package net.barnflix.proxic.discord

import kotlinx.serialization.Serializable
import net.barnflix.proxic.base.warnCoded
import org.slf4j.Logger
import java.util.UUID
import java.util.concurrent.Callable
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.TimeUnit

// The owner's choice: the bot moving LINKED players,
// and only after their own click.
//
// Discord never lets a link put anybody into voice. What it allows is a bot
// with Move Members moving somebody who is ALREADY connected to voice (Modify
// Guild Member, channel_id: "id of channel to move user to (if they are
// connected to voice)"). So, owner's rule: "the player has to click on join
// voice in the table box first". Nothing here moves anybody on its own:
//
// - [moveToTable] runs only for the signed-in player's own click on Join
//   voice in their own room (POST /api/voice/move), and moves only them, only
//   out of Lobby or a table's channel (never out of, say, a music channel);
// - [leftRoom] (Q3 "A") moves a player who chose to leave their room, only
//   when they are in that room's channel, and only to Lobby;
// - [publish] tells each linked player (only them) where they are, so their
//   page knows before the click whether it moves them or opens Discord.
//
// Everything runs on DiscordVoice's own thread, as the tables' passes do.

/**
 * Where a linked player is in voice, told to that player only
 * (never to anybody else): LOBBY, TABLE (a table's channel; [roomId] while its room is open),
 * OTHER (any other channel: never moved from there) or NONE. Their page
 * decides from it, before the click, whether Join voice moves them or opens
 * Discord (a tab opened after waiting for an answer could be blocked).
 */
@Serializable
data class VoiceYou(
    val linked: Boolean,
    val where: String = NONE,
    val roomId: String? = null,
) {
    companion object {
        const val LOBBY = "LOBBY"
        const val TABLE = "TABLE"
        const val OTHER = "OTHER"
        const val NONE = "NONE"
    }
}

/** What a Join voice click came to. */
enum class MoveResult {
    /** Moved into their table's channel. */
    MOVED,

    /** Already in it. */
    ALREADY,

    /** Not in voice (or the live list is down): the page opens Discord instead. */
    NOT_IN_VOICE,

    /** In a channel that is neither Lobby nor a table's: never moved from there. */
    ELSEWHERE,

    /** Their room has no channel (yet). */
    NO_CHANNEL,

    /** Not linked, not in a room, Discord off, or Discord refused. */
    FAILED,
}

class VoicePlayers internal constructor(
    private val tables: TableChannels,
    private val gateway: DiscordGateway,
    private val rest: DiscordRest,
    /** Discord account -> Arena account. */
    private val links: () -> Map<String, UUID>,
    private val log: Logger,
    /** DiscordVoice's own thread: everything here runs on it. */
    private val thread: ExecutorService,
    /** A pass soon (a closed room's voice emptied at once). */
    private val passSoon: () -> Unit = {},
) {
    private fun post(task: () -> Unit) {
        runCatching { thread.execute(task) }
    }

    /** Told when where a linked player is in voice changes (to them only). */
    @Volatile
    var toldYou: (UUID, VoiceYou) -> Unit = { _, _ -> }

    /** Where each linked player is in voice, as last told. */
    @Volatile
    var you: Map<UUID, VoiceYou> = emptyMap()
        private set

    @Volatile private var available = false

    /** A link was made or removed: the players told where they are. */
    fun linksChanged() {
        post { publish(available) }
    }

    /**
     * The player clicked Join voice in their own room: moved into its channel
     * when they are in Lobby or in a table's channel; never from anywhere
     * else. Waits (off any room's or game's thread) a few seconds at most.
     */
    fun moveToTable(
        discordId: String,
        roomId: UUID,
    ): MoveResult =
        if (!moving.add(discordId)) {
            MoveResult.FAILED
        } else {
            val move = thread.submit(Callable { moveNow(discordId, roomId) })
            runCatching { move.get(MOVE_WAIT_SECONDS, TimeUnit.SECONDS) }
                // Given up on: not moved later, when they may have gone elsewhere.
                .onFailure { move.cancel(false) }
                .getOrDefault(MoveResult.FAILED)
                .also { moving.remove(discordId) }
        }

    /** Whose move is under way: one at a time each. */
    private val moving = ConcurrentHashMap.newKeySet<String>()

    /**
     * Q3 "A" — a linked player left their room: in its channel, to Lobby at once; anywhere else, untouched.
     * (owner, by prompt, 2026-12-06: "Everyone at once") [closed] — the host closed it
     * (Close room, or leaving) — and everybody else in its voice goes to Lobby at once too (the next
     * pass), not after the minute.
     */
    fun leftRoom(
        userId: UUID,
        roomId: UUID,
        closed: Boolean = false,
    ) {
        post {
            if (closed) {
                tables.closeAtOnce.add(roomId)
                passSoon()
            }
            val discordId = linked().entries.firstOrNull { it.value == userId }?.key
            val channel = tables.channelOf(roomId)
            val inIt = discordId != null && channel != null && gateway.voice.channelOf(discordId) == channel
            val lobby = tables.lobbyId
            if (inIt && lobby != null) {
                try {
                    rest.move(discordId!!, lobby)
                } catch (failure: DiscordFailure) {
                    log.warnCoded(
                        "DISCORD_FAILED",
                        "Discord: moving a player who left their room to Lobby failed: {}",
                        failure.message,
                    )
                }
            }
        }
    }

    /** Each linked player whose place in voice changed is told; an unlinked one, once. */
    internal fun publish(available: Boolean) {
        this.available = available
        val before = you
        val next = runCatching { youNow(available) }.getOrDefault(before)
        if (next == before) return
        you = next
        val told =
            next.filter { (user, where) -> before[user] != where } +
                (before.keys - next.keys).associateWith { VoiceYou(linked = false) }
        for ((user, where) in told) {
            runCatching {
                toldYou(user, where)
            }.onFailure { log.warnCoded("NOTICE_NOT_SENT", "Discord: telling a player failed", it) }
        }
    }

    private fun linked(): Map<String, UUID> = runCatching(links).getOrDefault(emptyMap())

    private fun moveNow(
        discordId: String,
        roomId: UUID,
    ): MoveResult {
        val target = tables.tables[roomId] ?: return MoveResult.NO_CHANNEL
        val now = gateway.voice.channelOf(discordId)?.takeIf { gateway.live && !tables.down }
        return when {
            now == null -> {
                MoveResult.NOT_IN_VOICE
            }

            now == target -> {
                MoveResult.ALREADY
            }

            now != tables.lobbyId && !tables.isTable(now) -> {
                MoveResult.ELSEWHERE
            }

            else -> {
                try {
                    rest.move(discordId, target)
                    MoveResult.MOVED
                } catch (failure: DiscordFailure) {
                    log.warnCoded(
                        "DISCORD_FAILED",
                        "Discord: moving a player into their table failed: {}",
                        failure.message,
                    )
                    MoveResult.FAILED
                }
            }
        }
    }

    private fun youNow(available: Boolean): Map<UUID, VoiceYou> {
        val lobby = tables.lobbyId
        val live = available && gateway.live
        // links() itself: a database that failed to answer keeps what was told, not "unlinked".
        return links().entries.associate { (discordId, userId) ->
            val channel = if (live) gateway.voice.channelOf(discordId) else null
            userId to
                when {
                    channel == null -> {
                        VoiceYou(linked = true)
                    }

                    channel == lobby -> {
                        VoiceYou(linked = true, where = VoiceYou.LOBBY)
                    }

                    tables.isTable(channel) -> {
                        val room =
                            tables.tables.entries
                                .firstOrNull { it.value == channel }
                                ?.key
                        VoiceYou(linked = true, where = VoiceYou.TABLE, roomId = room?.toString())
                    }

                    else -> {
                        VoiceYou(linked = true, where = VoiceYou.OTHER)
                    }
                }
        }
    }

    private companion object {
        const val MOVE_WAIT_SECONDS = 8L
    }
}
