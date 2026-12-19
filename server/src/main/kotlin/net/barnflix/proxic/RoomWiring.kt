package net.barnflix.proxic

import io.ktor.server.application.ApplicationStopped
import io.ktor.server.application.log
import io.ktor.server.routing.Route
import io.ktor.server.routing.application

// Wiring for spec 0054's idle-room sweep. Split from Application.kt, which
// detekt counts by function; it is the same kind of code as the rest of
// that file.

/**
 * §5.124-§5.126, spec 0054 — idle rooms close. Not housekeeping: nothing
 * else closes a room, so without it they stay forever. Split out of
 * Application.kt's databaseRoutes at detekt's limits.
 */
internal fun Route.startRoomMaintenance(
    config: ServerConfig,
    database: Database,
    lobby: net.barnflix.proxic.lobby.LobbyService,
    presence: net.barnflix.proxic.room.Presence,
    /** Spec 0146 — rooms with no game close 10 minutes into an update hold. */
    hold: net.barnflix.proxic.admin.UpdateWaiting? = null,
    /** Whether a game is being played on this server now: its files stay (spec 0246). */
    played: (java.util.UUID) -> Boolean,
) {
    net.barnflix.proxic.room.RoomTimeouts.active = config.roomTimeouts
    val roomMaintenance =
        net.barnflix.proxic.room.RoomMaintenance(
            database.dataSource(),
            lobby,
            application.log,
            presence = presence,
            // The lobby's chat limiter and spec 0158's game-chat
            // sweep (a game's lines deleted once its end screen is
            // over, LobbyService.sweep) ride this tick rather than
            // owning a second scheduled executor.
            alsoSweep = {
                lobby.sweep()
                // §7.56 — game records are kept for a bounded time; spec
                // 0246: and each game's engine log as long, after them.
                sweepGameFiles(config.gameRecords(), application.log, played)
            },
            updateCloses = { roomId, now -> hold?.roomClosesAt(roomId, now) },
        )
    roomMaintenance.start()
    application.monitor.subscribe(ApplicationStopped) {
        roomMaintenance.stop()
    }
}

/**
 * §7.56, spec 0246 -- the hourly clean-up's games: records past their keep
 * date, then the engine logs of the same age. Each on its own: one that
 * fails is logged and tried again in an hour, and stops nothing else.
 */
internal fun sweepGameFiles(
    records: net.barnflix.proxic.match.GameRecords,
    log: org.slf4j.Logger,
    played: (java.util.UUID) -> Boolean,
    now: java.time.Instant = java.time.Instant.now(),
) {
    runCatching { records.sweep(now, played) }
        .onSuccess { if (it > 0) log.info("deleted $it game record(s) past their keep date") }
        .onFailure { log.warnCoded("SWEEP_FAILED", "old game records not deleted; will retry", it) }
    runCatching { records.sweepLogs(now, played) }
        .onSuccess { if (it > 0) log.info("deleted $it game log(s) past their keep date") }
        .onFailure { log.warnCoded("SWEEP_FAILED", "old game logs not deleted; will retry", it) }
}
