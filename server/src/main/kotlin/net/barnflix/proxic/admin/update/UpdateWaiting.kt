package net.barnflix.proxic.admin.update

import kotlinx.serialization.Serializable
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.room.NewGames
import org.slf4j.LoggerFactory
import java.time.Duration
import java.time.Instant
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.locks.ReentrantReadWriteLock
import kotlin.concurrent.read
import kotlin.concurrent.write

// Spec 0056 — an update waits for games to finish; spec 0146 — "Update
// coming": an update never ends a game.
//
// The hold. While it is on, no new room opens (RoomService.create) and no
// new game starts (MatchLauncher), both checked inside [admitting] so the
// hold cannot switch on between a check and its write; the lobby says why
// (UPDATE_WAITING on the lobby socket), a room with no game has
// [roomWarning] and then closes (RoomMaintenance, reason UPDATE_COMING),
// and games being played carry on to the end.
//
// Three things switch it on, any one is enough:
//   - [release]: the release check (ReleaseCheck) found a published release
//     newer than this server. Automatic (owner: "Yes, automatic").
//   - [manual]: the Admin page's switch, "Hold new games".
//   - [stopping]: the server was told to stop while games run (the safety
//     net, ServerStopping.kt).
// Switching it off on the Admin page ends the manual hold and cancels the
// automatic one for THAT release ([cancelled]); a newer release holds again.
//
// In memory only, as spec 0056's switch was: the update it waits for
// replaces the server, and the new server asks GitHub again.

class UpdateWaiting(
    private val clock: () -> Instant = Instant::now,
    /** Spec 0146 — how long a room with no game has once the hold is on. */
    val roomWarning: Duration = Duration.ofMinutes(10),
) : NewGames {
    private val log = LoggerFactory.getLogger(UpdateWaiting::class.java)

    private data class State(
        val manual: Boolean = false,
        val release: String? = null,
        val cancelled: String? = null,
        val stopping: Boolean = false,
    ) {
        val automatic: Boolean get() = release != null && release != cancelled
        val on: Boolean get() = manual || stopping || automatic
    }

    private val lock = ReentrantReadWriteLock()

    @Volatile
    private var state = State()

    /** When each room with no game closes, from the first time it was seen during this hold. */
    private val roomDeadlines = ConcurrentHashMap<UUID, Instant>()

    private val listeners = CopyOnWriteArrayList<suspend (Boolean) -> Unit>()

    /** True while the hold is on: no new room, no new game. */
    val on: Boolean get() = state.on

    override val held: Boolean get() = state.on

    /** The Admin page's switch is on. */
    val manual: Boolean get() = state.manual

    /** A published release newer than this server, when the check found one; null otherwise. */
    val release: String? get() = state.release

    /** The administrator cancelled the automatic hold for [release]. */
    val cancelled: Boolean get() = state.release != null && state.release == state.cancelled

    /** The server is stopping and waits for its games (the safety net). */
    val stopping: Boolean get() = state.stopping

    override fun <T> admitting(block: () -> T): T = lock.read { block() }

    /** Told every change of [on], with the new value; the lobby tells everybody. */
    fun onChange(listener: suspend (Boolean) -> Unit) {
        listeners += listener
    }

    /**
     * The Admin page's switch. On holds by hand; off ends that and cancels
     * the automatic hold for the release it was for. True when that changed
     * anything (and, if the hold went on or off, everybody has been told).
     */
    suspend fun set(value: Boolean): Boolean =
        change {
            if (value) it.copy(manual = true) else it.copy(manual = false, cancelled = it.release ?: it.cancelled)
        }

    /** The release check's answer: a newer release's version, or null when this server is current. */
    suspend fun releaseFound(version: String?): Boolean = change { it.copy(release = version) }

    /** The server was told to stop while games run: nothing new until it does. */
    suspend fun serverStopping(): Boolean = change { it.copy(stopping = true) }

    /**
     * Spec 0146 — when a room with no game closes while the hold is on:
     * [roomWarning] after the hold first saw it (the room list is drawn
     * when the hold switches on, and again when a game ends and gives its
     * room back). Null while the hold is off.
     */
    fun roomClosesAt(
        roomId: UUID,
        now: Instant = clock(),
    ): Instant? = if (!state.on) null else roomDeadlines.computeIfAbsent(roomId) { now.plus(roomWarning) }

    private suspend fun change(next: (State) -> State): Boolean {
        val (before, after) =
            lock.write {
                val before = state
                state = next(before)
                if (before.on != state.on) roomDeadlines.clear()
                before to state
            }
        if (before.on != after.on) {
            log.info(
                "update coming: {} (manual={}, release={}, stopping={})",
                if (after.on) "on -- no new rooms or games" else "off -- new rooms and games may start",
                after.manual,
                after.release.takeIf { after.automatic },
                after.stopping,
            )
            listeners.forEach { listener ->
                runCatching {
                    listener(after.on)
                }.onFailure { log.warnCoded("NOTICE_NOT_SENT", "an update-coming change was not told", it) }
            }
        }
        return before != after
    }
}

/** Spec 0056 — one game being played on this server now, for the Admin page. */
@Serializable
data class RunningGameView(
    val matchId: String,
    /** "RudeLeft vs Pat", in seat order. */
    val players: String,
    /** The turn the game is on, when the board has said; null before. */
    val turn: Int? = null,
)

/** Spec 0146 — one room open with no game in it, for the Admin page. */
@Serializable
data class WaitingRoomView(
    val roomId: String,
    val name: String,
    /** "RudeLeft and Pat", in seat order. */
    val players: String,
    /** When the hold closes it (ISO-8601); null while the hold is off. */
    val closesAt: String? = null,
)

/**
 * Spec 0056, 0146 — `GET`/`POST /api/admin/update-waiting`: the hold, why
 * it is on, and what it waits for. [safe] is no games AND no rooms open.
 */
@Serializable
data class UpdateWaitingView(
    val on: Boolean,
    val games: List<RunningGameView>,
    /** The Admin page's switch ("Hold new games") is on. */
    val manual: Boolean = false,
    /** A published release newer than this server ("Update 1.83.0 is ready"); null when none. */
    val release: String? = null,
    /** The administrator switched the automatic hold off for [release]. */
    val cancelled: Boolean = false,
    /** The server is stopping and waits for its games. */
    val stopping: Boolean = false,
    /** Rooms open with no game in them. */
    val rooms: List<WaitingRoomView> = emptyList(),
    /** Every room counted, with or without a game; [safe] needs none. */
    val roomsOpen: Int = 0,
    /** No games running and no rooms open: the update can go now. */
    val safe: Boolean = false,
    /** Whether this server asks GitHub for new releases at all. */
    val releaseCheck: Boolean = false,
)

@Serializable
data class UpdateWaitingRequest(
    val on: Boolean? = null,
)
