package net.barnflix.proxic.discord

import net.barnflix.proxic.base.warnCoded
import org.slf4j.Logger
import java.time.Duration
import java.time.Instant
import java.util.UUID

// The tables' channels made to match the open rooms, one pass at
// a time, on DiscordVoice's own thread (and only there: nothing here is
// shared with another thread except what DiscordVoice reads back).
//
// - Set up once: the Proxic Tables category and the permanent Lobby voice
//   channel, found by name, else made.
// - After a restart (or a channel gone missing while disconnected): a
//   channel in Proxic Tables named as exactly one open room is that room's
//   again; every other one is cleared at once ("leftover table channels").
// - A room open with no channel: one is made, named as the room.
// - A room gone: its channel waits [closeDelay] (one minute), then everyone
//   still in it is moved to Lobby, then it is deleted. A room its host
//   closed skips the minute ([closeAtOnce]).
// - Discord down (no answer, a server error, a refused key, a long rate
//   limit): every call stops until the wait is over; the pages are told the
//   buttons are off. One table refused a channel: that table goes without.

internal class TableChannels(
    private val rest: DiscordRest,
    private val rooms: () -> List<TableRoom>,
    private val log: Logger,
    private val closeDelay: Duration,
    /** Who is in a voice channel now; null while the live connection is down (its list is an old one). */
    private val inChannel: (String) -> List<VoiceState>?,
    /** Ask for a pass after this long (a closed table's minute). */
    private val passAfter: (Duration) -> Unit,
) {
    var categoryId: String? = null
        private set
    var lobbyId: String? = null
        private set

    /** Open room -> its channel. */
    val tables = LinkedHashMap<UUID, String>()

    /** A channel found again that could be any of several open rooms' -> its name. */
    private val unsure = HashMap<String, String>()

    /** Discord counts as down: no buttons. */
    var down = false
        private set

    /** The problem now; null when the last pass went cleanly. */
    @Volatile var problem: String? = null
        private set

    /** The last error seen, and when (the Admin line keeps it). */
    @Volatile var lastError: Pair<String, Instant>? = null
        private set

    private val closing = LinkedHashMap<String, Instant>()

    /** A closed room's channel, during its minute (a player leaving goes to Lobby from it). */
    private val closedRooms = HashMap<UUID, String>()

    /**
     * (owner, by prompt, 2026-12-06: "Everyone at once") rooms their host
     * closed: their channel skips the minute, so the next pass moves everyone in
     * it to Lobby and deletes it. Only touched on the Discord thread.
     */
    val closeAtOnce = HashSet<UUID>()
    private val closeTries = HashMap<String, Int>()
    private val createAgainAt = HashMap<UUID, Instant>()
    private var backoffUntil: Instant = Instant.MIN
    private var troubled = false

    /** One pass. Never throws: a failure is remembered, logged once, and tried again later. */
    fun pass(now: Instant) {
        if (now.isBefore(backoffUntil)) return
        troubled = false
        try {
            setUp(now)
            syncRooms(now)
            closeDue(now)
            down = false
            if (!troubled) problem = null
        } catch (failure: DiscordFailure) {
            trouble(failure, now)
        } catch (failure: Exception) {
            // The rooms could not be read (the database); next pass.
            log.warnCoded("DISCORD_FAILED", "Discord tables: a pass failed", failure)
        }
    }

    /** A channel was deleted in Discord: forgotten here (made again if its room is still open). */
    fun forget(channelId: String) {
        if (lobbyId == channelId) lobbyId = null
        if (categoryId == channelId) categoryId = null
        tables.entries.removeIf { it.value == channelId }
        closing.remove(channelId)
        unsure.remove(channelId)
        closedRooms.values.remove(channelId)
    }

    /** [roomId]'s channel: its open room's, or its closed room's during the minute. */
    fun channelOf(roomId: UUID): String? = tables[roomId] ?: closedRooms[roomId]

    /** A channel in Proxic Tables this knows of: an open room's, or one closing. */
    fun isTable(channelId: String): Boolean = channelId in tables.values || channelId in closing || channelId in unsure

    /**
     * The live connection started afresh: a channel may have been deleted
     * while it was down (and its Channel Delete missed). The next pass lists
     * the channels again and forgets any that are gone.
     */
    fun listAgain() {
        categoryId = null
        lobbyId = null
    }

    private fun setUp(now: Instant) {
        if (categoryId != null && lobbyId != null) return
        // Read before anything is set: with no answer nothing is taken for a leftover, and the next pass sets up.
        val open = rooms()
        val channels = rest.channels()
        val category =
            channels.firstOrNull { it.type == DiscordRest.CATEGORY && it.name.equals(CATEGORY_NAME, true) }
                ?: rest.createCategory(CATEGORY_NAME)
        val lobby =
            channels.firstOrNull {
                it.type == DiscordRest.VOICE && it.name.equals(LOBBY_NAME, true) && it.parentId != category.id
            } ?: rest.createVoice(LOBBY_NAME, null)
        categoryId = category.id
        lobbyId = lobby.id
        // A table whose channel is gone (deleted while we were not told) gets a new one below.
        val ids = channels.mapTo(HashSet()) { it.id }
        tables.values.removeIf { it !in ids }
        val inCategory = channels.filter { it.type == DiscordRest.VOICE && it.parentId == category.id }
        // After a restart, or after a channel went missing: a room's channel found by its name.
        adopt(inCategory, open)
        // Any channel in Proxic Tables that is no open room's: cleared now. One whose
        // name several open rooms have may be any of theirs: left until none has it.
        val names = open.mapTo(HashSet()) { channelName(it.name) }
        unsure.clear()
        for (channel in inCategory) {
            if (channel.id in tables.values || channel.id in closing) continue
            if (channel.name in names) unsure[channel.id] = channel.name else closing[channel.id] = now
        }
    }

    /** A channel named as exactly one open room (that has none) is that room's again. */
    private fun adopt(
        inCategory: List<DiscordChannel>,
        open: List<TableRoom>,
    ) {
        val byName = open.groupBy { channelName(it.name) }
        for (channel in inCategory) {
            val room = byName[channel.name]?.singleOrNull() ?: continue
            if (room.roomId !in tables && channel.id !in tables.values) tables[room.roomId] = channel.id
        }
    }

    private fun syncRooms(now: Instant) {
        val open = rooms()
        val openIds = open.mapTo(HashSet()) { it.roomId }
        for (roomId in tables.keys.filter { it !in openIds }) {
            val channelId = tables.remove(roomId) ?: continue
            closing[channelId] = if (closeAtOnce.remove(roomId)) now else now.plus(closeDelay)
            closedRooms[roomId] = channelId
            passAfter(closeDelay)
        }
        val names = open.mapTo(HashSet()) { channelName(it.name) }
        for (channelId in unsure.filterValues { it !in names }.keys.toList()) {
            unsure.remove(channelId)
            closing[channelId] = now.plus(closeDelay)
            passAfter(closeDelay)
        }
        createAgainAt.keys.retainAll(openIds)
        for (room in open) {
            if (room.roomId in tables || createAgainAt[room.roomId]?.isAfter(now) == true) continue
            try {
                tables[room.roomId] = rest.createVoice(channelName(room.name), categoryId).id
            } catch (failure: DiscordFailure) {
                if (failure.down) throw failure
                // This table goes without (the 50-a-category limit, say); others carry on.
                createAgainAt[room.roomId] = now.plus(RETRY)
                trouble(failure, now)
            }
        }
    }

    /** Each closed table's minute is up: everyone in it to Lobby, then the channel goes. */
    private fun closeDue(now: Instant) {
        // One more try, a while from now; false when it has had them all.
        fun waitedOn(channelId: String): Boolean {
            val tries = (closeTries[channelId] ?: 0) + 1
            closeTries[channelId] = tries
            if (tries < MAX_CLOSE_TRIES) closing[channelId] = now.plus(RETRY)
            return tries < MAX_CLOSE_TRIES
        }
        // A room its host closed after its channel began its minute: due now.
        for (roomId in closeAtOnce.toList()) {
            closedRooms[roomId]?.let { if (it in closing) closing[it] = now }
            if (roomId !in tables) closeAtOnce.remove(roomId)
        }
        for (channelId in closing.filterValues { !it.isAfter(now) }.keys.toList()) {
            // Nobody is moved by an old list: they may be elsewhere by now. It waits, a few times.
            val people = inChannel(channelId)
            if (people == null && waitedOn(channelId)) continue
            try {
                lobbyId?.let { lobby -> people?.forEach { rest.move(it.userId, lobby) } }
                rest.delete(channelId)
                closing.remove(channelId)
                closeTries.remove(channelId)
                closedRooms.values.remove(channelId)
            } catch (failure: DiscordFailure) {
                if (failure.down) throw failure
                if (!waitedOn(channelId)) {
                    closing.remove(channelId)
                    closeTries.remove(channelId)
                    closedRooms.values.remove(channelId)
                }
                trouble(failure, now)
            }
        }
    }

    private fun trouble(
        failure: DiscordFailure,
        now: Instant,
    ) {
        val words = failure.message ?: "Discord did not work."
        if (words != problem) log.warnCoded("DISCORD_FAILED", "Discord: {}", words)
        problem = words
        troubled = true
        lastError = words to now
        if (failure.down) {
            down = true
            backoffUntil = now.plus(failure.retryAfter ?: DOWN_WAIT)
        }
    }

    companion object {
        const val CATEGORY_NAME = "Proxic Tables"
        const val LOBBY_NAME = "Lobby"
        private const val MAX_CLOSE_TRIES = 5
        private const val MAX_NAME = 100
        private val RETRY: Duration = Duration.ofMinutes(1)
        private val DOWN_WAIT: Duration = Duration.ofSeconds(30)

        /** A room's name as its channel's: one line, at most Discord's 100 characters. */
        fun channelName(roomName: String): String =
            roomName
                .replace(Regex("\\s+"), " ")
                .trim()
                .take(MAX_NAME)
                .ifEmpty { "Table" }
    }
}
