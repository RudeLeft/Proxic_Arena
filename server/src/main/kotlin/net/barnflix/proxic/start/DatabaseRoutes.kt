package net.barnflix.proxic.start

import io.ktor.server.application.*
import io.ktor.server.routing.*
import net.barnflix.proxic.admin.adminRoutes
import net.barnflix.proxic.admin.update.UpdateWaiting
import net.barnflix.proxic.auth.accounts.AccountChanges
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Principal
import net.barnflix.proxic.auth.accounts.Renames
import net.barnflix.proxic.auth.links.OldLinks
import net.barnflix.proxic.auth.signin.LoginThrottle
import net.barnflix.proxic.auth.signin.Sessions
import net.barnflix.proxic.auth.signin.SignInLog
import net.barnflix.proxic.auth.signin.authRoutes
import net.barnflix.proxic.auth.signin.csrfOk
import net.barnflix.proxic.auth.signin.installSignedInGate
import net.barnflix.proxic.auth.signin.requireAuth
import net.barnflix.proxic.auth.signin.userSocket
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.deck.DeckAuthorization
import net.barnflix.proxic.deck.check.CardResolver
import net.barnflix.proxic.deck.check.deckRulesOf
import net.barnflix.proxic.deck.depot.DeckCategoryFill
import net.barnflix.proxic.deck.depot.deckRoutes
import net.barnflix.proxic.deck.pack.DeckImporter
import net.barnflix.proxic.deck.pictures.ArtStore
import net.barnflix.proxic.deck.pictures.CwebpEncoder
import net.barnflix.proxic.deck.pictures.DwebpDecoder
import net.barnflix.proxic.deck.pictures.startPictureCleanup
import net.barnflix.proxic.hall.HallCache
import net.barnflix.proxic.hall.HallGameSource
import net.barnflix.proxic.hall.hallRoutes
import net.barnflix.proxic.lobby.AccountNames
import net.barnflix.proxic.lobby.DatabaseChat
import net.barnflix.proxic.lobby.GameSeats
import net.barnflix.proxic.lobby.LobbyHub
import net.barnflix.proxic.lobby.LobbyService
import net.barnflix.proxic.lobby.StandingsSource
import net.barnflix.proxic.match.board.matchHubFor
import net.barnflix.proxic.match.launch.MatchLauncher
import net.barnflix.proxic.match.launch.TestDeals
import net.barnflix.proxic.match.launch.matchRoutes
import net.barnflix.proxic.match.launch.testDealRoute
import net.barnflix.proxic.match.live.MatchRuntime
import net.barnflix.proxic.match.records.MatchRecovery
import net.barnflix.proxic.match.records.MatchStore
import net.barnflix.proxic.match.socket.matchSocket
import net.barnflix.proxic.match.socket.spectatableRoom
import net.barnflix.proxic.report.Reports
import net.barnflix.proxic.report.reportRoutes
import net.barnflix.proxic.room.MatchPreflight
import net.barnflix.proxic.room.MatchSetupService
import net.barnflix.proxic.room.RoomIdle
import net.barnflix.proxic.room.RoomRecovery
import net.barnflix.proxic.room.RoomService
import net.barnflix.proxic.room.matchPresetRoutes
import net.barnflix.proxic.room.matchSetupRoutes
import net.barnflix.proxic.room.roomRoutes
import net.barnflix.proxic.web.routedPath
import java.io.File

// The routes, timers and dependencies that need PostgreSQL, in the order they start.

/** The authenticated caller, once a route has established one. */
val PRINCIPAL_KEY: io.ktor.util.AttributeKey<Principal> =
    io.ktor.util.AttributeKey("proxic.principal")

/** Said once at startup when the test-only deals are on (spec 0229 gave it the TEST_SWITCH_ON code). */
private const val TEST_DEALS_ON = "PROXIC_TEST_DEALS is on: tests may deal set cards. Never in production."

/**
 * The /api paths that need a session and put its principal in
 * PRINCIPAL_KEY (see databaseRoutes). Spec 0018 added /api/hall;
 * spec 0039 /api/reports, where any signed-in player sends a report.
 */
private val GUARDED_API =
    listOf(
        "/api/decks",
        "/api/rooms",
        "/api/matches",
        "/api/match-presets",
        "/api/hall",
        "/api/reports",
        "/api/voice", // spec 0155: the Voice Chat box's pictures; 0156: Link Discord and the move
        "/api/working-decks", // spec 0272: the Deck Builder's working decks
        "/api/cards", // spec 0273: the search file and the exact look-ups (any signed-in player)
        "/api/print", // spec 0279: proxy print sheets (any signed-in player; CARD-004)
    )

/**
 * Routes, sweeps and dependencies that need PostgreSQL.
 *
 * Accounts, decks, the authenticated socket, rooms and match
 * setup. Split out of [installRoutes] when that function passed
 * detekt's length limit for the third time.
 */
internal fun Route.databaseRoutes(
    config: ServerConfig,
    database: Database,
    health: HealthChecks,
) {
    val sessions = Sessions(database.dataSource())
    val accounts = Accounts(database.dataSource(), sessions)
    val throttle = LoginThrottle()
    // PHASE_07 §7.67 — sign-in attempts an administrator can read.
    val signIns = SignInLog(database.dataSource())
    startSessionMaintenance(sessions, throttle, signIns, OldLinks(database.dataSource()))
    // Owner 2026-10-24: a stranger gets the sign-in screen and nothing else.
    application.installSignedInGate(sessions, File(config.staticRoot))
    val accountChanges = AccountChanges() // spec 0006

    val reach = accountReach(config, database, accounts, sessions) // specs 0014, 0021, 0026
    route("/api") { authRoutes(config, accounts, sessions, throttle, signIns, accountChanges, reach.resets) }

    // §3.77-§3.82 — the authenticated WebSocket. Outside
    // /api, beside /ws/system, the infrastructure socket (§3.83),
    // which carries no Magic but since the sign-in gate (owner
    // 2026-10-24, auth/signin/SignedInGate.kt installSignedInGate) also
    // needs a session.
    //
    // PHASE_05 — presence, invitations and chat ride on this
    // socket rather than a second endpoint (§5.66, and
    // carry-forward C3): authentication and the 30-second
    // revalidation already live here, and a second socket
    // would have to reimplement both.
    // Spec 0056 — "Update waiting", off at every start: the lobby tells
    // everybody, the launcher refuses new games, the Admin page switches it.
    // Spec 0146 — "Update coming": a newer release switches it on too, and
    // while it is on no room opens either (RoomService.create).
    val updateWaiting = UpdateWaiting()
    val roomService = RoomService(database.dataSource(), DeckAuthorization(database.dataSource()), updateWaiting)
    val lobbyHub = LobbyHub()
    val lobby = lobbyService(database, roomService, lobbyHub, accountChanges, updateWaiting)
    // Before ApplicationStopped closes the database (spec 0130 step 4).
    application.monitor.subscribe(ApplicationStopping) { lobby.timers.cancel() }
    // PHASE_06 §6.107-§6.109 — where a decision reaches a
    // human, and the runtime that publishes into it. Both live
    // out here with the other sockets rather than inside
    // /api: §6.107 names the endpoint /ws/matches/{matchId},
    // and a socket nested in the /api block would be served at
    // /api/ws/... behind the REST auth gate, which answers an
    // upgrade with a 401 the browser reports as "connection
    // failed".
    // P11-D4 -- only what changed (MATCH_DELTA), behind its switches.
    val matchHub = matchHubFor(config, application.log)
    // TEST ONLY -- spec 0098. Null unless PROXIC_TEST_DEALS=true (the local
    // and CI overrides only): then no route below and no deal for any match.
    val testDeals =
        TestDeals()
            .takeIf { config.testDeals }
            ?.also { application.log.warnCoded("TEST_SWITCH_ON", TEST_DEALS_ON) }
    val matchRuntime =
        MatchRuntime(
            database.dataSource(),
            config,
            announcer = lobby,
            rooms = roomService,
            roomAnnouncer = lobby,
            decisions = matchHub,
            spectatorsTold = matchHub.endings,
            testDeals = testDeals,
        )
    lobby.spectatable = { roomId -> matchRuntime.spectatableRoom(roomId) } // spec 0067: "Starting..." until then
    // Spec 0056: told first. Spec 0146: waited for first, and the release check.
    val updates = startUpdateWatch(config, database, updateWaiting, matchRuntime, matchHub)

    userSocket(sessions, config, lobby)

    matchSocket(
        sessions,
        MatchStore(database.dataSource()),
        matchRuntime,
        matchHub,
        config,
        // Spec 0122: the watch address finds a room's game.
        rooms = roomService,
    )

    route("/api") {
        // PHASE 3 AMENDMENT 1 (owner decision D1): every
        // deck endpoint requires a session. This ends the
        // anonymous access PHASE 2 AMENDMENT 1 allowed,
        // which existed only because there was no
        // authentication to require.
        //
        // Each deck belongs to one player. Others see it
        // only when it is shared with them.
        //
        // PHASE_05 carry-forward C4: /api/rooms is gated the
        // same way rather than growing its own copy. Two
        // authentication gates is one gate and one future
        // oversight.
        intercept(io.ktor.server.application.ApplicationCallPipeline.Plugins) {
            val path = call.routedPath().orEmpty()
            // §5.31, §5.32 — /api/match-presets is in here too, and was
            // not at first. It answered 200 to anybody, which was
            // caught by probing the DEPLOYED server rather than by
            // any test: LOBBY_PROTOCOL.md said it was gated, the
            // README says everything but health, version and status
            // needs a session, and the code agreed with neither.
            //
            // Nothing sensitive leaked -- one preset name and a
            // player count. The reason to fix it is that a claim in
            // a document and the behaviour of the server must not
            // disagree, which is a Phase 5 exit criterion.
            // PHASE_06 — /api/matches joins the list. The last
            // addition, /api/match-presets, was open to the world
            // because it did not share a prefix with anything here
            // and nothing noticed until the deployed server was
            // probed. The route test enumerates every one of these
            // now, so the next omission fails a build rather than
            // reaching production.
            if (GUARDED_API.none { path.startsWith(it) }) return@intercept
            val principal = call.requireAuth(sessions) ?: return@intercept finish()
            if (!call.csrfOk(config)) return@intercept finish()
            call.attributes.put(PRINCIPAL_KEY, principal)
        }

        // PHASE_05 §5.120, §5.122, §5.198, §5.213 — what a restart
        // has to put right: readiness nobody is behind, and a setup
        // frozen for players who have all gone. Before the routes
        // open, so no client is ever served a room claiming either.
        RoomRecovery(database.dataSource(), application.log).recover()

        // §6.157 — and every match, because a worker is a CHILD
        // PROCESS of this server and died with the last one.
        // Without this, /api/matches/current hands players back a
        // match whose Forge is gone and both of them wait for a
        // decision that will never arrive.
        MatchRecovery(database.dataSource(), application.log)
            .recover()

        startCategoryFill(config, database, lobby.hall)
        lobby.watchStandings()

        startRoomMaintenance(config, database, lobby, lobbyHub.offline, updateWaiting, matchRuntime::isLive)
        val discord = startDiscord(roomService, lobby, config, database) // spec 0155
        startPictureCleanup(database.dataSource(), File(config.dataRoot)) { matchRuntime.picturesInPlay } // spec 0052
        val cardList = startDataKeeping(config, database) // specs 0246, 0268

        // PHASE_05 §5.14, §5.76-§5.81, §5.138, §5.139. The
        // lobby is the announcer: an HTTP response reaches
        // the caller, and the other members learn through
        // the socket they already hold.
        roomRoutes(
            roomService,
            lobby,
            RoomIdle(database.dataSource()),
        )

        // PHASE_05 §5.91-§5.117 — prepare and cancel a
        // match setup. Preparation starts nothing; it
        // validates and freezes the snapshot Phase 6 will
        // launch from.
        matchSetupRoutes(
            MatchSetupService(
                database.dataSource(),
                DeckAuthorization(database.dataSource()),
                MatchPreflight(
                    database.dataSource(),
                    CardResolver(config),
                ),
                lobbyHub,
            ),
            roomService,
            lobby,
        )

        // PHASE_06 §6.10, §6.11, §6.114 — launch a match from a
        // prepared setup, and find the one you are in. The record
        // exists in LAUNCHING before a worker starts, so one that
        // fails has somewhere to say so.
        matchRoutes(
            MatchLauncher(
                database.dataSource(),
                DeckAuthorization(database.dataSource()),
                newGames = updateWaiting,
            ),
            MatchStore(database.dataSource()),
            matchRuntime,
            rooms = roomService,
            roomAnnouncer = lobby,
            matchAnnouncer = lobby,
            control = matchRuntime,
            assets = matchRuntime,
            artStore = ArtStore(File(config.dataRoot)),
        )

        // TEST ONLY -- spec 0098: mounted only with the switch on.
        testDeals?.let { deals ->
            testDealRoute(deals) { accounts.findByEmail(it)?.userId }
        }

        // PHASE_07 §7.67 — the Admin page's API, administrators only.
        val parts =
            AdminParts(sessions, accounts, signIns, roomService, matchRuntime, lobby, updates, discord, cardList)
        adminRoutes(adminServices(config, database, health, parts))

        // §5.32, §5.94 — the server says which presets
        // exist; a browser holding a stale list is
        // corrected rather than believed.
        matchPresetRoutes()
        // Spec 0018; P11-E2: each player the Hall names comes with their avatar.
        hallRoutes(lobby.hall!!, AccountNames(database.dataSource())::avatarsOf)
        // Spec 0039; spec 0148: each report emailed to the administrators once it is saved.
        val reports = Reports(database.dataSource(), config.dataRoot, config.gameRecords())
        reportRoutes(reports, reportMail(config, database, reports)::reported)

        val importer = DeckImporter(config, database.dataSource(), CardResolver(config))
        val deckAccess = deckAccessFor(database, lobby)
        deckRoutes(
            config = config,
            dataSource = database.dataSource(),
            // PHASE_05 §5.50, §5.51 — a deck deleted or a share
            // revoked reaches whoever is sitting in a lobby with it
            // selected. The §5.228 audit found RoomDeckWatch
            // written, tested and called by nothing; this is the
            // call it was missing.
            deckAccess = deckAccess,
            importer = importer,
            importEnabled = config.deckImportEnabled,
            // Spec 0137 — each deck's record, from the Hall's kept games.
            hall = lobby.hall,
            pictures = cardList.pictures, // Spec 0270 -- the picture copy.
        )

        val deckRules = deckRulesOf(config)
        deckBuilderPageRoutes(config, database, deckRules, cardList, deckAccess, lobby.hall)
    }
}

/** The lobby, with the account list its Players panel needs (PHASE_07 Amendment 11). */
private fun lobbyService(
    database: Database,
    roomService: RoomService,
    hub: LobbyHub,
    accountChanges: AccountChanges,
    updateWaiting: UpdateWaiting,
    // The Hall's finished games, kept (HallCache lists what drops them).
    hallCache: HallCache =
        HallCache
            .of(HallGameSource(database.dataSource())),
) = LobbyService(
    hub,
    roomService,
    accounts = AccountNames(database.dataSource())::active,
    accountChanges = accountChanges,
    standings = StandingsSource(database.dataSource(), hallCache)::standings,
    hall = hallCache,
    gameTables = GameSeats(database.dataSource()),
    chatted = RoomIdle(database.dataSource())::chatted,
    renameNotice = Renames(database.dataSource())::takeNotice,
    updateWaiting = updateWaiting,
    // Spec 0158 — the chat is kept; an administrator's delete is recorded.
    chatStore = DatabaseChat(database.dataSource()),
    adminDeletedChat = net.barnflix.proxic.admin
        .ChatDeletions(database.dataSource())::record,
)

/**
 * PHASE_07 Amendment 10 — decks imported before card categories
 * existed get them from Forge, once, in the background. Only where a
 * worker can actually run.
 */
private fun Route.startCategoryFill(
    config: ServerConfig,
    database: Database,
    hallCache: HallCache?,
) {
    // Spec 0165 — every card picture is a WebP, read by libwebp's `dwebp`:
    // asked once at start, so a server without it says so in its log at
    // once (an error naming the fix), not at the first deck sent. Spec
    // 0161's one-time job and spec 0121's copy pass are gone (their work is
    // done on every server since 1.89.0).
    kotlin.concurrent.thread(name = "picture-tools-check", isDaemon = true, priority = Thread.MIN_PRIORITY) {
        DwebpDecoder.shared.available
        CwebpEncoder.shared.available
    }
    if (config.forgeWorkerJar?.let { java.io.File(it).isFile } != true) return
    val categoryFill =
        DeckCategoryFill(
            database.dataSource(),
            CardResolver(config),
            application.log,
            filledSome = { hallCache?.invalidate() },
        )
    categoryFill.start()
    application.monitor.subscribe(ApplicationStopped) { categoryFill.stop() }
}
