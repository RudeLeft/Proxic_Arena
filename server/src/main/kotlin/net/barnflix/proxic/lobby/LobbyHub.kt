package net.barnflix.proxic.lobby

import io.ktor.websocket.Frame
import kotlinx.coroutines.channels.SendChannel
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.JsonObject
import net.barnflix.proxic.auth.accounts.User
import net.barnflix.proxic.match.socket.SendQueue
import net.barnflix.proxic.room.Presence
import java.time.Instant
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

// Presence: who is online.
//
// There are no join codes, so this is how somebody gets into a room: the
// host sees who is online and clicks a name (or a player asks the host).
// That makes presence a feature rather than a diagnostic.
//
// Everything here is in MEMORY on purpose. Presence is connection state,
// and only users who are online can be invited (the owner's choice), so an
// invitation is a message to a live connection rather than a row with five
// states and an expiry policy.
//
// The pending invitations themselves, recorded server-side so that a
// room id alone is not a join code, are no longer held here: see
// Invitations (Invitations.kt), split from this class.

/**
 * Someone connected, as everyone else may see them (never an email): an id
 * and a display name. (HID-001) never their email, and no
 * username (there is none); other players see display names only.
 */
data class PresenceEntry(
    val userId: UUID,
    val displayName: String,
    /** The avatar's name ("avatar-07"), or null for the default. */
    val avatar: String? = null,
    /** Since when every connection of theirs has been idle; null while active. */
    val awaySince: String? = null,
    /** Their latest session activity, for "last seen" while offline. */
    val lastSeenAt: String? = null,
)

/**
 * A live connection. The hub writes to it through [offer] and nothing else.
 *
 * As a game's connection does (SendQueue): each has its
 * own queue, emptied in order into [outgoing], so a page that stops reading
 * holds up nobody else's lobby. One that falls far behind is told to [behind]
 * (the socket closes it, and its page comes back to a fresh lobby).
 */
class LobbyConnection(
    val connectionId: String,
    user: User,
    outgoing: SendChannel<Frame>,
    behind: (waiting: Int, oldestMillis: Long) -> Unit = { _, _ -> },
) {
    /**
     * One message, one FRAME, made as it leaves: a Frame is backed by a buffer
     * the writer CONSUMES, so one given to two connections reaches the second
     * empty. Found by a chat test where the message reached nobody but the
     * sender, and it would have reached a player's second tab the same way.
     */
    private val queue =
        SendQueue<String> { text ->
            outgoing.send(Frame.Text(text))
            true
        }.also { it.start(SendQueue.DIRECT, behind) }

    /** Put [text] behind everything before it. Never waits for the page. */
    fun offer(text: String) {
        queue.offer(text)
    }

    /** The connection is gone: what is still queued is never sent. */
    fun stop() = queue.stop()

    /** Whose it is, by the name they have now. */
    @Volatile var user: User = user
        private set

    /** Their name is [name] from now on. */
    fun renamed(name: String) {
        if (name != user.displayName) user = user.copy(displayName = name)
    }

    /** When this tab went idle, as its page reported; null while active. */
    @Volatile var awaySince: Instant? = null
}

/**
 * Who is connected (invitations are Invitations').
 *
 * Thread-safe by construction: every connection is its own coroutine
 * and all of them touch this.
 */
class LobbyHub(
    clock: () -> java.time.Instant = java.time.Instant::now,
) : Presence {
    private val connections = ConcurrentHashMap<UUID, MutableSet<LobbyConnection>>()

    /** Since when each player has been offline: idle rooms, "End the game". */
    val offline = OfflineClock(clock, ::isOnline)

    // --- connections --------------------------------------------------

    /**
     * Register a connection and report whether this user just became
     * visible.
     *
     * The distinction matters: a second browser tab is the same
     * person, so it must not announce a new arrival to
     * everybody.
     */
    fun register(connection: LobbyConnection): Boolean {
        // Inside compute, so it cannot interleave with [unregister]:
        // as two steps, a reload's new connection could join the set
        // the old one was emptying, and then the whole set -- new
        // connection and all -- was dropped from the map. The player
        // was connected and, to everyone else, offline; and nothing
        // reached them until they reloaded again. Owner report
        // "I had to refresh multiple times".
        var wasEmpty = false
        connections.compute(connection.user.userId) { _, existing ->
            val set = existing ?: ConcurrentHashMap.newKeySet()
            wasEmpty = set.isEmpty()
            set.add(connection)
            set
        }
        offline.back(connection.user.userId)
        return wasEmpty
    }

    /** Returns true when the user's LAST connection just went away. */
    fun unregister(connection: LobbyConnection): Boolean {
        var last = false
        connections.computeIfPresent(connection.user.userId) { _, set ->
            if (set.remove(connection) && set.isEmpty()) {
                last = true
                null
            } else {
                set
            }
        }
        if (last) offline.left(connection.user.userId)
        connection.stop()
        return last
    }

    /**
     * Is this player actually here?
     *
     * The same map presence is drawn from, deliberately: a room
     * that refuses to prepare because somebody is offline, and a
     * presence list showing them online, would be two answers to
     * one question.
     */
    override fun isOnline(userId: UUID): Boolean = connections[userId]?.isNotEmpty() == true

    fun online(): List<PresenceEntry> {
        val everyone = connections.keys.mapNotNull { entryFor(it) }
        return everyone.sortedBy { it.displayName.lowercase() }
    }

    /**
     * The presence entry for a connected user, or null if they are not;
     * it says whether they are away.
     */
    fun entryFor(userId: UUID): PresenceEntry? {
        val set = connections[userId]?.toList().orEmpty()
        val first = set.firstOrNull() ?: return null
        return PresenceEntry(
            first.user.userId,
            first.user.displayName,
            awaySince = set.awaySince()?.toString(),
        )
    }

    /** Everybody here by the name they have now: a page may stay open for days after a change. */
    fun named(everyone: List<PresenceEntry>) {
        for (each in everyone) connections[each.userId]?.forEach { it.renamed(each.displayName) }
    }

    // --- sending ---------------------------------------------------------

    /**
     * Send to every connection a user has.
     *
     * All of them, not one: several sessions are one player, and a player
     * watching in two tabs should see the same room in both.
     */
    suspend fun sendTo(
        userId: UUID,
        message: JsonObject,
    ) {
        val text = message.toString()
        connections[userId]?.forEach { it.offer(text) }
    }

    /**
     * Everyone except one user.
     *
     * Arrivals and departures use this: you already received the
     * full presence list on connect, so being told that you have
     * arrived is noise — and noise a client would have to filter to
     * avoid announcing itself.
     */
    suspend fun broadcastExcept(
        userId: UUID,
        message: JsonObject,
    ) {
        val text = message.toString()
        connections
            .filterKeys { it != userId }
            .values
            .flatten()
            .forEach { it.offer(text) }
    }

    suspend fun broadcast(message: JsonObject) {
        val text = message.toString()
        connections.values.flatten().forEach { it.offer(text) }
    }

    suspend fun sendToAll(
        userIds: Collection<UUID>,
        message: JsonObject,
    ) {
        userIds.toSet().forEach { sendTo(it, message) }
    }
}

/**
 * One user's arrivals and departures, one at a time.
 *
 * A reload closes the old connection and opens the new one at nearly
 * the same moment, on two coroutines. Unserialised, the old one's
 * "left" could be sent AFTER the new one's "arrived", and everybody
 * else then showed a player who was there as offline (owner report
 * 2026-10-21). Per user, so a slow connection holds up nobody else's.
 */
class PresenceTurns {
    private val locks = ConcurrentHashMap<UUID, Mutex>()

    suspend fun <T> take(
        userId: UUID,
        block: suspend () -> T,
    ): T = locks.computeIfAbsent(userId) { Mutex() }.withLock { block() }
}

/**
 * Away only when EVERY connection is: a second tab in use
 * means the player is here. Away since the last of them went idle.
 */
private fun List<LobbyConnection>.awaySince(): Instant? {
    val idle = map { it.awaySince ?: return null }
    return idle.maxOrNull()
}

/**
 * Since when each player has had no lobby connection at all.
 * Somebody not seen since the server started counts from the start, so a
 * room whose host never came back after a restart still closes.
 */
class OfflineClock(
    private val clock: () -> java.time.Instant,
    private val online: (UUID) -> Boolean,
) : Presence {
    private val leftAt = ConcurrentHashMap<UUID, java.time.Instant>()
    private val startedAt = clock()

    fun left(userId: UUID) {
        leftAt[userId] = clock()
    }

    fun back(userId: UUID) {
        leftAt.remove(userId)
    }

    override fun isOnline(userId: UUID): Boolean = online(userId)

    override fun offlineSince(userId: UUID): java.time.Instant? {
        if (online(userId)) return null
        return leftAt[userId] ?: startedAt
    }
}
