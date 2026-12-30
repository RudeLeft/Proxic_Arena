package net.barnflix.proxic.start

import net.barnflix.proxic.admin.view
import net.barnflix.proxic.auth.accounts.Renames
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.match.records.MatchStore

// Wiring for the Admin API and the sign-in records it reads. Split from
// Application.kt, to keep that file short; it is the same kind of code as
// the rest of that file.

/** The Admin API's dependencies, and the server state it reports. */
internal fun adminServices(
    config: ServerConfig,
    database: Database,
    health: HealthChecks,
    parts: AdminParts,
): net.barnflix.proxic.admin.AdminServices {
    val adminRooms =
        net.barnflix.proxic.admin.AdminRooms(
            parts.rooms,
            MatchStore(database.dataSource()),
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
            Renames(database.dataSource()),
        renamed = { userId -> parts.lobby.accountChanges?.renamed(userId) },
        // The hold, and the games and rooms it waits for.
        updates = parts.updates,
        inviteDesk = inviteDesk(config, parts, mail),
        mailSettings = mail,
        // The Discord box.
        discord = parts.discord,
        cardList = parts.cardList,
        resetDesk = reach.resets,
        // The Reports tab.
        reports =
            net.barnflix.proxic.report
                .Reports(database.dataSource(), config.dataRoot, config.gameRecords()),
        // "Email new reports".
        reportEmails =
            net.barnflix.proxic.report
                .ReportEmailSwitch(database.dataSource()),
        // The Belt and records tab.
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
                // The lobby's kept Hall, which a reset drops.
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
                // Connected / not set up / the last error.
                webAddress = config.address.view(),
                discord =
                    parts.discord?.status()
                        ?: net.barnflix.proxic.discord
                            .DiscordStatusView("NOT_SET_UP"),
            )
        },
    )
}
