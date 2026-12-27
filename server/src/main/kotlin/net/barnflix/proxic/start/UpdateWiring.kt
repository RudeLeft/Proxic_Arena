package net.barnflix.proxic.start

import io.ktor.server.application.ApplicationStopped
import io.ktor.server.application.log
import io.ktor.server.routing.Route
import io.ktor.server.routing.application
import net.barnflix.proxic.admin.update.GitHubReleases
import net.barnflix.proxic.admin.update.ReleaseCheck
import net.barnflix.proxic.admin.update.RunningGameView
import net.barnflix.proxic.admin.update.UpdateDesk
import net.barnflix.proxic.admin.update.UpdateWaiting
import net.barnflix.proxic.auth.accounts.EmailAddresses
import net.barnflix.proxic.auth.mail.MailSettings
import net.barnflix.proxic.auth.mail.mailerFor
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.match.live.MatchRuntime
import net.barnflix.proxic.match.live.stopMatchesWithServer
import net.barnflix.proxic.match.socket.MatchHub

// "Update coming" and the watch for a new release.

/**
 * Spec 0146 — the hold's desk: the games and rooms it waits for, and the
 * administrators' email when it is safe (with the Email tab's account).
 */
private fun updateDesk(
    config: ServerConfig,
    database: Database,
    hold: UpdateWaiting,
    runtime: MatchRuntime,
    mail: MailSettings,
): UpdateDesk {
    val rooms =
        net.barnflix.proxic.room.RoomService(
            database.dataSource(),
            net.barnflix.proxic.deck
                .DeckAuthorization(database.dataSource()),
        )
    val log = org.slf4j.LoggerFactory.getLogger("net.barnflix.proxic.updates")
    return UpdateDesk(
        hold = hold,
        runningGames = {
            runtime.games.map { game ->
                RunningGameView(
                    matchId = game.match.matchId.toString(),
                    players =
                        game.match.participants
                            .sortedBy { it.seatNumber }
                            .joinToString(" vs ") { it.displayName },
                    turn = game.turn,
                )
            }
        },
        gameRooms = { runtime.games.map { it.match.roomId }.toSet() },
        activeRooms = { rooms.list.active() },
        adminAddresses =
            EmailAddresses(database.dataSource())::administrators,
        mailer =
            mailerFor(config.testMailDir, mail::current, log),
        mailReady = { mail.current().configured },
        releaseCheck = config.releaseCheckMinutes > 0,
        publicOrigin = config.publicOrigin,
    )
}

/**
 * Spec 0056, 0146 — what a stop does while games run (told first; waited
 * for first, up to [ServerConfig.stopWaitMinutes]), the hold's desk, and
 * the release check that sets the hold. The desk, for the Admin page.
 */
internal fun Route.startUpdateWatch(
    config: ServerConfig,
    database: Database,
    hold: UpdateWaiting,
    runtime: MatchRuntime,
    hub: MatchHub,
): UpdateDesk {
    stopMatchesWithServer(
        this,
        runtime,
        hub,
        hold,
        java.time.Duration.ofMinutes(config.stopWaitMinutes),
    )
    // Its own copy of the Email tab's settings, as adminServices keeps one.
    val desk = updateDesk(config, database, hold, runtime, mailSettings(config, database))
    startReleaseCheck(config, desk)
    return desk
}

/**
 * Spec 0146 — the release check: every [ServerConfig.releaseCheckMinutes]
 * (0: never), and the desk's "safe now" email once a minute with it.
 */
private fun Route.startReleaseCheck(
    config: ServerConfig,
    desk: UpdateDesk,
) {
    if (config.releaseCheckMinutes <= 0) {
        application.log.info("release check: off (PROXIC_RELEASE_CHECK_MINUTES=0)")
        return
    }
    val check =
        ReleaseCheck(
            ownVersion = BuildInfo.PROXIC_VERSION,
            hold = desk.hold,
            ask =
                GitHubReleases(config.releaseCheckUrl)::ask,
            every = java.time.Duration.ofMinutes(config.releaseCheckMinutes),
            desk = desk,
        )
    check.start()
    application.monitor.subscribe(ApplicationStopped) { check.stop() }
}
