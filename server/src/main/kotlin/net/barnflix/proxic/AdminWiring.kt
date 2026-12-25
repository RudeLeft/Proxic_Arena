package net.barnflix.proxic

import io.ktor.server.application.ApplicationStopped
import io.ktor.server.application.log
import io.ktor.server.routing.Route
import io.ktor.server.routing.application

// Wiring for PHASE_07 §7.67's Admin API and the sign-in records it
// reads. Split from Application.kt, which detekt counts by function;
// it is the same kind of code as the rest of that file.

/** §3.90 -- expired rows are swept on a timer; PHASE_07 adds old sign-in records. */
internal fun Route.startSessionMaintenance(
    sessions: net.barnflix.proxic.auth.Sessions,
    throttle: net.barnflix.proxic.auth.LoginThrottle,
    signIns: net.barnflix.proxic.auth.SignInLog,
    oldLinks: net.barnflix.proxic.auth.OldLinks,
) {
    val maintenance =
        net.barnflix.proxic.auth.SessionMaintenance(
            sessions,
            throttle,
            application.log,
            alsoSweep =
                mapOf(
                    "old sign-in records" to { signIns.purge() },
                    // Spec 0246 — links that ended over 30 days ago; counts only, never an address.
                    "ended links" to {
                        val gone = oldLinks.purge()
                        if (gone.isNotEmpty()) {
                            application.log.info(
                                "deleted links that ended over 30 days ago: {}",
                                gone,
                            )
                        }
                    },
                ),
        )
    maintenance.start()
    application.monitor.subscribe(ApplicationStopped) {
        maintenance.stop()
    }
}

/**
 * PHASE_05 §5.50, §5.51 — a deck deleted or a share revoked reaches whoever
 * is sitting in a lobby with it selected; P11-E10 — and a deck the Hall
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

/** What databaseRoutes already built, that the Admin API also needs. */
internal class AdminParts(
    val sessions: net.barnflix.proxic.auth.Sessions,
    val accounts: net.barnflix.proxic.auth.Accounts,
    val signIns: net.barnflix.proxic.auth.SignInLog,
    val rooms: net.barnflix.proxic.room.RoomService,
    val runtime: net.barnflix.proxic.match.MatchRuntime,
    val lobby: net.barnflix.proxic.lobby.LobbyService,
    /** Spec 0056, 0146 — the hold the lobby, the rooms and the launcher also read, and what it waits for. */
    val updates: net.barnflix.proxic.admin.UpdateDesk =
        net.barnflix.proxic.admin.UpdateDesk(
            net.barnflix.proxic.admin
                .UpdateWaiting(),
        ),
    /** Spec 0155 — Discord's tables: the Server and Checks line, and (Amendment 1) the Discord box. */
    val discord: net.barnflix.proxic.discord.DiscordSwitch? = null,
    /** Spec 0268 — the card list and its daily check. */
    val cardList: net.barnflix.proxic.cards.CardList? = null,
)

/**
 * Spec 0146 — the hold's desk: the games and rooms it waits for, and the
 * administrators' email when it is safe (with the Email tab's account).
 */
private fun updateDesk(
    config: ServerConfig,
    database: Database,
    hold: net.barnflix.proxic.admin.UpdateWaiting,
    runtime: net.barnflix.proxic.match.MatchRuntime,
    mail: net.barnflix.proxic.auth.MailSettings,
): net.barnflix.proxic.admin.UpdateDesk {
    val rooms =
        net.barnflix.proxic.room.RoomService(
            database.dataSource(),
            net.barnflix.proxic.deck
                .DeckAuthorization(database.dataSource()),
        )
    val log = org.slf4j.LoggerFactory.getLogger("net.barnflix.proxic.updates")
    return net.barnflix.proxic.admin.UpdateDesk(
        hold = hold,
        runningGames = {
            runtime.games.map { game ->
                net.barnflix.proxic.admin.RunningGameView(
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
            net.barnflix.proxic.auth
                .EmailAddresses(database.dataSource())::administrators,
        mailer =
            net.barnflix.proxic.auth
                .mailerFor(config.testMailDir, mail::current, log),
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
    hold: net.barnflix.proxic.admin.UpdateWaiting,
    runtime: net.barnflix.proxic.match.MatchRuntime,
    hub: net.barnflix.proxic.match.MatchHub,
): net.barnflix.proxic.admin.UpdateDesk {
    net.barnflix.proxic.match.stopMatchesWithServer(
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
    desk: net.barnflix.proxic.admin.UpdateDesk,
) {
    if (config.releaseCheckMinutes <= 0) {
        application.log.info("release check: off (PROXIC_RELEASE_CHECK_MINUTES=0)")
        return
    }
    val check =
        net.barnflix.proxic.admin.ReleaseCheck(
            ownVersion = BuildInfo.PROXIC_VERSION,
            hold = desk.hold,
            ask =
                net.barnflix.proxic.admin
                    .GitHubReleases(config.releaseCheckUrl)::ask,
            every = java.time.Duration.ofMinutes(config.releaseCheckMinutes),
            desk = desk,
        )
    check.start()
    application.monitor.subscribe(ApplicationStopped) { check.stop() }
}

/**
 * How an account is reached beyond the browser: the Email tab's settings
 * (spec 0014 amendment 1), password resets that send with them (spec 0026)
 * and linked computers (spec 0021).
 */
internal class AccountReach(
    val mail: net.barnflix.proxic.auth.MailSettings,
    val resets: net.barnflix.proxic.auth.ResetDesk,
    val devices: net.barnflix.proxic.auth.DeviceLinks,
) {
    val links =
        net.barnflix.proxic.auth
            .AccountLinks(devices, resets)
}

/** PHASE_07 §7.67 — the Admin API's dependencies, and the server state it reports. */
internal fun adminServices(
    config: ServerConfig,
    database: Database,
    health: HealthChecks,
    parts: AdminParts,
): net.barnflix.proxic.admin.AdminServices {
    val adminRooms =
        net.barnflix.proxic.admin.AdminRooms(
            parts.rooms,
            net.barnflix.proxic.match
                .MatchStore(database.dataSource()),
            parts.runtime,
            parts.lobby,
        )
    // Its own copy: both read the same settings and rows, and hold nothing else.
    val reach = accountReach(config, database, parts.accounts, parts.sessions)
    val mail = reach.mail
    return net.barnflix.proxic.admin.AdminServices(
        config = config,
        sessions = parts.sessions,
        adminAccounts =
            net.barnflix.proxic.admin
                .AdminAccounts(database.dataSource(), parts.accounts, parts.sessions),
        records =
            net.barnflix.proxic.admin.AdminRecords(
                net.barnflix.proxic.admin
                    .AdminActions(database.dataSource()),
                parts.signIns,
                net.barnflix.proxic.admin
                    .AdminMatches(database.dataSource(), config.gameRecords()),
            ),
        rooms = adminRooms,
        accountsChanged = { parts.lobby.accountChanges?.changed() },
        renames =
            net.barnflix.proxic.auth
                .Renames(database.dataSource()),
        renamed = { userId -> parts.lobby.accountChanges?.renamed(userId) },
        // Spec 0056, 0146 — the hold, and the games and rooms it waits for.
        updates = parts.updates,
        inviteDesk = inviteDesk(config, parts, mail),
        mailSettings = mail,
        // Spec 0155 Amendment 1 — the Discord box.
        discord = parts.discord,
        cardList = parts.cardList,
        deckPictures = parts.cardList?.let { startDeckPictures(config, database, it, parts.runtime) }, // spec 0289
        resetDesk = reach.resets,
        computers =
            net.barnflix.proxic.admin
                .AdminComputers(database.dataSource()),
        // Spec 0039 — the Reports tab.
        reports =
            net.barnflix.proxic.report
                .Reports(database.dataSource(), config.dataRoot, config.gameRecords()),
        // Spec 0148 — "Email new reports".
        reportEmails =
            net.barnflix.proxic.report
                .ReportEmailSwitch(database.dataSource()),
        // Spec 0048 — the Belt and records tab.
        recordsDesk =
            net.barnflix.proxic.admin.AdminRecordsDesk(
                database.dataSource(),
                net.barnflix.proxic.admin.AdminPurge(
                    database.dataSource(),
                    config.gameRecords(),
                    config.dataRoot,
                    parts.runtime::isLive,
                ) { parts.runtime.runningCount },
                net.barnflix.proxic.admin
                    .BeltReset(database.dataSource()),
                // P11-E10 — the lobby's kept Hall, which a reset drops.
                hall =
                    parts.lobby.hall ?: net.barnflix.proxic.hall.HallCache.uncached(
                        net.barnflix.proxic.hall
                            .HallGameSource(database.dataSource()),
                    ),
            ),
        serverState = {
            val status = health.systemStatus()
            net.barnflix.proxic.admin.ServerStateView(
                version = BuildInfo.PROXIC_VERSION + (BuildInfo.buildId?.let { " ($it)" } ?: ""),
                database =
                    if (status.database == "ok") database.serverVersion() ?: "PostgreSQL" else status.database,
                forgeWorker = status.forgeRuntime,
                gamesRunning = parts.runtime.runningCount,
                uptimeSeconds =
                    java.lang.management.ManagementFactory
                        .getRuntimeMXBean()
                        .uptime / 1000,
                // Spec 0155 — connected / not set up / the last error.
                discord =
                    parts.discord?.status()
                        ?: net.barnflix.proxic.discord
                            .DiscordStatusView("NOT_SET_UP"),
            )
        },
    )
}

/** Spec 0014 — invitations, emailed with the Email tab's account (else the settings file's). */
private fun inviteDesk(
    config: ServerConfig,
    parts: AdminParts,
    settings: net.barnflix.proxic.auth.MailSettings,
): net.barnflix.proxic.auth.InviteDesk {
    val log = org.slf4j.LoggerFactory.getLogger("net.barnflix.proxic.invites")
    val state = settings.view().source
    log.info("invitation email: {}", if (state == "NONE") "not set up; links are copied by hand" else "set up ($state)")
    return net.barnflix.proxic.auth.InviteDesk(
        invites = parts.accounts.invites(),
        mailer =
            net.barnflix.proxic.auth
                .mailerFor(config.testMailDir, settings::current, log),
        emailReady = { settings.current().configured },
        publicOrigin = config.publicOrigin,
    )
}

/** [AccountReach]: password resets are emailed with the same account as invitations. */
internal fun accountReach(
    config: ServerConfig,
    database: Database,
    accounts: net.barnflix.proxic.auth.Accounts,
    sessions: net.barnflix.proxic.auth.Sessions,
): AccountReach {
    val settings = mailSettings(config, database)
    val log = org.slf4j.LoggerFactory.getLogger("net.barnflix.proxic.resets")
    val desk =
        net.barnflix.proxic.auth.ResetDesk(
            resets =
                net.barnflix.proxic.auth
                    .PasswordResets(database.dataSource(), accounts, sessions),
            addresses =
                net.barnflix.proxic.auth
                    .EmailAddresses(database.dataSource()),
            mailer =
                net.barnflix.proxic.auth
                    .mailerFor(config.testMailDir, settings::current, log),
            emailReady = { settings.current().configured },
            publicOrigin = config.publicOrigin,
        )
    return AccountReach(
        settings,
        desk,
        net.barnflix.proxic.auth
            .DeviceLinks(database.dataSource()),
    )
}

/**
 * Spec 0148 — each saved report emailed to the administrators, in the
 * background, with the Email tab's account (else the settings file's).
 */
internal fun reportMail(
    config: ServerConfig,
    database: Database,
    reports: net.barnflix.proxic.report.Reports,
): net.barnflix.proxic.report.ReportMail {
    val settings = mailSettings(config, database)
    val log = org.slf4j.LoggerFactory.getLogger("net.barnflix.proxic.report.emails")
    return net.barnflix.proxic.report.ReportMail(
        load = { number ->
            reports.detail(number)?.let {
                net.barnflix.proxic.report
                    .ReportForEmail(it, reports.picture(number))
            }
        },
        switchOn =
            net.barnflix.proxic.report
                .ReportEmailSwitch(database.dataSource())::on,
        mailReady = { settings.current().configured },
        addresses =
            net.barnflix.proxic.auth
                .EmailAddresses(database.dataSource())::administrators,
        mailer =
            net.barnflix.proxic.auth
                .mailerFor(config.testMailDir, settings::current, log),
        origin = config.publicOrigin,
    )
}

/** Spec 0014 amendment 1 — the Email tab's settings, sealed with the server's secret. */
private fun mailSettings(
    config: ServerConfig,
    database: Database,
) = net.barnflix.proxic.auth.MailSettings(
    database.dataSource(),
    config.sessionSecret(),
    net.barnflix.proxic.auth.MailConfig
        .fromEnvironment(),
)
