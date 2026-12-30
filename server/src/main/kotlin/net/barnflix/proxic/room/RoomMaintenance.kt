package net.barnflix.proxic.room

import kotlinx.coroutines.runBlocking
import net.barnflix.proxic.base.warnCoded
import org.slf4j.Logger
import java.time.Duration
import java.time.Instant
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit
import javax.sql.DataSource

// The room sweep.
//
// Same shape as SessionMaintenance (mirroring the idiom that exists rather
// than inventing a second one), with one difference worth stating because
// it changes how much this matters.
//
// The session sweep is HOUSEKEEPING: `authenticate` already refuses
// an expired session, so if that sweep stopped, the only cost would
// be a bigger table. This sweep is not housekeeping. Nothing else
// closes an idle room — the read queries ask for status, not for age —
// so a room is abandoned exactly when this says it is.
//
// Every minute, each room in the lobby is checked against the
// owner's rules (RoomTimeouts, idleSteps): 30 minutes with nothing
// happening while the host is alone, 2 hours with two players, a host
// offline 10 minutes closes it, a guest offline 10 minutes leaves it.
// A room with a game in it is never touched. The page warns 5 minutes
// before an idle close from the same clock (the room list's clearsAt).

class RoomMaintenance(
    dataSource: DataSource,
    private val announcer: RoomAnnouncer,
    private val log: Logger,
    /** Who is offline, and since when (the lobby). */
    private val presence: Presence = EveryoneOnline,
    private val timeouts: () -> RoomTimeouts = { RoomTimeouts.active },
    private val retention: Duration = DEFAULT_RETENTION,
    private val clock: () -> Instant = Instant::now,
    /**
     * Anything else that wants an hourly tick.
     *
     * The lobby's chat limiter and the game records, today. A second
     * scheduled executor for them would be machinery; a hook on the
     * sweep that already runs is a line.
     */
    private val alsoSweep: () -> Unit = {},
    /** What else is looked at every minute: the games left to the computer. */
    private val everyMinute: () -> Unit = {},
    /**
     * While an update is coming, when this room (with no game)
     * closes: 10 minutes after the hold first saw it. Null: no such close.
     */
    private val updateCloses: (java.util.UUID, Instant) -> Instant? = { _, _ -> null },
) {
    private val expiry = RoomExpiry(dataSource)
    private val idle = RoomIdle(dataSource)
    private var ticks = 0L

    private val executor: ScheduledExecutorService =
        Executors.newSingleThreadScheduledExecutor { runnable ->
            // Named for a thread dump, daemon so it can never hold
            // the JVM open at shutdown.
            Thread(runnable, "proxic-room-maintenance").apply { isDaemon = true }
        }

    fun start() {
        executor.scheduleWithFixedDelay(::sweepQuietly, 1, 1, TimeUnit.MINUTES)
    }

    fun stop() {
        executor.shutdownNow()
    }

    /**
     * One sweep: the rooms in the lobby against the owner's rules, then
     * (once an hour) the long-finished purged and the hourly hooks.
     * Internal so a test can run it directly with a clock. The rooms
     * closed this time.
     */
    internal fun sweep(): Int {
        var closed = 0
        val now = clock()
        for (room in idle.lobbyRooms()) {
            // Each room on its own: one that failed used to end
            // the sweep, so the rooms after it stayed open, and the hourly
            // work below never ran, for as long as it kept failing.
            runCatching { sweep(room, now) }
                .onSuccess { closed += it }
                .onFailure {
                    log.warnCoded("SWEEP_FAILED", "room ${room.roomId} could not be looked at; will retry", it)
                }
        }
        runCatching { everyMinute() }.onFailure { log.warnCoded("SWEEP_FAILED", "games left alone not ended", it) }
        if (ticks++ % HOURLY_TICKS == 0L) {
            // Never allowed to fail the room sweep: this is
            // housekeeping riding along, and the rooms matter more.
            runCatching { alsoSweep() }.onFailure { log.warnCoded("SWEEP_FAILED", "lobby sweep failed", it) }
            runCatching { expiry.purgeFinished(retention) }
                .onSuccess { if (it > 0) log.info("purged $it finished room record(s)") }
                .onFailure { log.warnCoded("SWEEP_FAILED", "finished rooms not purged; will retry", it) }
        }
        return closed
    }

    /** One room against the rules: 1 when it closed. */
    private fun sweep(
        room: Room,
        now: Instant,
    ): Int {
        // An update is coming and this room's 10 minutes are up.
        if (updateCloses(room.roomId, now)?.isAfter(now) == false) return closeForUpdate(room)
        return idleSteps(room, now, presence::offlineSince, timeouts()).sumOf { step ->
            // Asked again under the room's lock: Keep it open, or somebody back, since the first look.
            apply(room, step) { step in idleSteps(it, now, presence::offlineSince, timeouts()) }
        }
    }

    /**
     * One step for one room, and the people in it told. Blocking here is
     * deliberate and cheap: this is a daemon thread whose entire job is
     * this sweep.
     */
    private fun apply(
        room: Room,
        step: IdleStep,
        due: (Room) -> Boolean,
    ): Int =
        runBlocking {
            when (step) {
                IdleStep.HostAway -> {
                    val members = idle.close(room.roomId, due) ?: return@runBlocking 0
                    announcer.roomClosed(room.roomId, members, "HOST_AWAY")
                    1
                }

                is IdleStep.Idle -> {
                    val members = idle.close(room.roomId, due) ?: return@runBlocking 0
                    announcer.roomClosed(room.roomId, members, "IDLE_${step.limit.toMinutes()}")
                    1
                }

                is IdleStep.GuestAway -> {
                    val now = idle.removeAway(room.roomId, step.userId, due) ?: return@runBlocking 0
                    announcer.removedFromRoom(room.roomId, step.userId, "AWAY")
                    announcer.roomChanged(now)
                    0
                }
            }
        }

    /** The room closes for the update; its players are told why. */
    private fun closeForUpdate(room: Room): Int =
        runBlocking {
            val members = idle.close(room.roomId) ?: return@runBlocking 0
            announcer.roomClosed(room.roomId, members, UPDATE_COMING)
            1
        }

    private fun sweepQuietly() {
        // scheduleWithFixedDelay STOPS RESCHEDULING if the task
        // throws, silently. One transient database error must not
        // end room maintenance for the lifetime of the process.
        runCatching { sweep() }
            .onSuccess { if (it > 0) log.info("closed $it idle room(s)") }
            .onFailure { log.warnCoded("SWEEP_FAILED", "room maintenance sweep failed; will retry", it) }
    }

    companion object {
        /** ROOM_CLOSED's reason when an update closed it. */
        const val UPDATE_COMING = "UPDATE_COMING"

        /** A diagnostics window, not an archive. */
        private val DEFAULT_RETENTION: Duration = Duration.ofDays(7)

        /** The hourly hooks, on a one-minute sweep. */
        private const val HOURLY_TICKS = 60L
    }
}
