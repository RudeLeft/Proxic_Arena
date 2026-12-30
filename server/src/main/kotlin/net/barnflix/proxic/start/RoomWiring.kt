package net.barnflix.proxic.start

import io.ktor.server.application.ApplicationStopped
import io.ktor.server.application.log
import io.ktor.server.routing.Route
import io.ktor.server.routing.application
import net.barnflix.proxic.admin.update.UpdateWaiting
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.match.live.MatchRuntime
import net.barnflix.proxic.match.live.endLeftToTheComputer
import net.barnflix.proxic.match.records.GameRecords

// Wiring for the idle-room sweep. Split from Application.kt, to keep that
// file short; it is the same kind of code as the rest of that file.

/**
 * Idle rooms close. Not housekeeping: nothing
 * else closes a room, so without it they stay forever. Split out of
 * Application.kt's databaseRoutes at detekt's limits.
 */
internal fun Route.startRoomMaintenance(
    config: ServerConfig,
    database: Database,
    lobby: net.barnflix.proxic.lobby.LobbyService,
    presence: net.barnflix.proxic.room.Presence,
    /** Rooms with no game close 10 minutes into an update hold. */
    hold: UpdateWaiting? = null,
    /** The games played on this server now: their files stay, and one left to the computer ends. */
    games: MatchRuntime,
) {
    net.barnflix.proxic.room.RoomTimeouts.active = config.roomTimeouts
    val roomMaintenance =
        net.barnflix.proxic.room.RoomMaintenance(
            database.dataSource(),
            lobby,
            application.log,
            presence = presence,
            // The lobby's chat limiter and the game-chat sweep (a game's
            // lines deleted once its end screen is over,
            // LobbyService.sweep) ride this tick rather than owning a
            // second scheduled executor.
            alsoSweep = {
                lobby.sweep()
                // Game records are kept for a bounded time;
                // and each game's engine log as long, after them.
                sweepGameFiles(config.gameRecords(), application.log, games::isLive)
            },
            // As long as a room with one person in it may sit idle.
            everyMinute = { games.endLeftToTheComputer(config.roomTimeouts.alone) },
            updateCloses = { roomId, now -> hold?.roomClosesAt(roomId, now) },
        )
    roomMaintenance.start()
    application.monitor.subscribe(ApplicationStopped) {
        roomMaintenance.stop()
    }
}

/**
 * The hourly clean-up's games: records past their keep
 * date, then the engine logs of the same age. Each on its own: one that
 * fails is logged and tried again in an hour, and stops nothing else.
 */
internal fun sweepGameFiles(
    records: GameRecords,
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

/**
 * A deck deleted or a share revoked reaches whoever
 * is sitting in a lobby with it selected; and a deck the Hall
 * shows (its icon, its deletion) drops the kept Hall.
 */
internal fun deckAccessFor(
    database: Database,
    lobby: net.barnflix.proxic.lobby.LobbyService,
) = net.barnflix.proxic.room.RoomDeckAccess(
    net.barnflix.proxic.room.RoomDeckWatch(
        database.dataSource(),
        net.barnflix.proxic.deck
            .DeckAuthorization(database.dataSource()),
    ),
    lobby,
    net.barnflix.proxic.room
        .DeckRecipients(database.dataSource()),
    hallChanged = { lobby.hall?.invalidate() },
)
