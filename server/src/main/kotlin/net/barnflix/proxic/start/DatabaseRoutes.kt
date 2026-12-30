package net.barnflix.proxic.start

import io.ktor.http.HttpMethod
import io.ktor.server.application.*
import io.ktor.server.application.ApplicationCall
import io.ktor.server.request.httpMethod
import io.ktor.server.routing.*
import io.ktor.server.routing.RoutingContext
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
import net.barnflix.proxic.auth.signin.requireAuth
import net.barnflix.proxic.auth.signin.userSocket
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.base.PlayerLimit
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.deck.DeckAuthorization
import net.barnflix.proxic.deck.check.CardResolver
import net.barnflix.proxic.deck.check.computerAvoids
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
import net.barnflix.proxic.web.notTooFast
import net.barnflix.proxic.web.routedPath
import java.io.File
import java.time.Duration
import java.util.UUID

// The routes, timers and dependencies that need PostgreSQL, in the order they start.

/** The authenticated caller, once a route has established one. */
val PRINCIPAL_KEY: io.ktor.util.AttributeKey<Principal> =
    io.ktor.util.AttributeKey("proxic.principal")

/**
 * The signed-in player making this request: from their session, never from
 * anything a client can send. The /api gate refuses anybody signed out.
 */
internal fun RoutingContext.callerId(): UUID = call.attributes[PRINCIPAL_KEY].user.userId

/** Said once at startup when the test-only deals are on (with the TEST_SWITCH_ON code). */
private const val TEST_DEALS_ON = "PROXIC_TEST_DEALS is on: tests may deal set cards. Never in production."

/**
 * The /api paths that need a session and put its principal in PRINCIPAL_KEY
 * (see databaseRoutes). In /api/reports any signed-in player sends a
 * report.
 */
private val GUARDED_API =
    listOf(
        "/api/decks",
        "/api/rooms",
        "/api/matches",
        "/api/match-presets",
        "/api/hall",
        "/api/reports",
        "/api/voice", // The Voice Chat box's pictures; 0156: Link Discord and the move
        "/api/working-decks", // The Deck Builder's working decks
        "/api/cards", // The search file and the exact look-ups (any signed-in player)
        "/api/print", // Proxy print sheets (any signed-in player; CARD-004)
    )

/** What one player may change, and how often: far above what a person's clicks do. */
private class Changes {
    private val asked = PlayerLimit(burst = 100, refillEvery = Duration.ofMillis(200))

    /** Changes that go out to every page, or have the Hall counted again. */
    private val told = PlayerLimit(burst = 40, refillEvery = Duration.ofSeconds(1))

    /** Whether [player] may make this request now; when not, they have been answered. */
    suspend fun allowed(
        call: ApplicationCall,
        path: String,
        player: UUID,
    ): Boolean {
        if (call.request.httpMethod == HttpMethod.Get) return true
        return call.notTooFast(if (path.startsWith("/api/rooms") || "/shares" in path) told else asked, player)
    }
}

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
    val throttle = LoginThrottle(perSource = 50)
    // Sign-in attempts an administrator can read.
    val signIns = SignInLog(database.dataSource())
    startSessionMaintenance(sessions, throttle, signIns, OldLinks(database.dataSource()))
    // The owner's choice: a stranger gets the sign-in screen and nothing else.
    openTheDoor(config, accounts, sessions, throttle, signIns)
    val accountChanges = AccountChanges()

    val reach = accountReach(config, database, accounts, sessions)
    route("/api") { authRoutes(config, accounts, sessions, throttle, signIns, accountChanges, reach.resets) }

    // The authenticated WebSocket. Outside /api: it checks the session itself.
    //
    // Presence, invitations and chat ride on this socket rather than a
    // second endpoint: authentication and the 30-second revalidation
    // already live here, and a second socket would have to reimplement
    // both.
    // "Update waiting", off at every start: the lobby tells
    // everybody, the launcher refuses new games, the Admin page switches it.
    // "Update coming": a newer release switches it on too, and
    // while it is on no room opens either (RoomService.create).
    val updateWaiting = UpdateWaiting()
    val deckRules = deckRulesOf(config)
    val roomService = roomsOf(database.dataSource(), updateWaiting, deckRules)
    val lobbyHub = LobbyHub()
    val lobby = lobbyService(database, roomService, lobbyHub, accountChanges, updateWaiting)
    // Before ApplicationStopped closes the database.
    application.monitor.subscribe(ApplicationStopping) { lobby.timers.cancel() }
    // Where a decision reaches a human, and the runtime that publishes into
    // it. Both live out here with the other sockets rather than inside
    // /api: the endpoint is /ws/matches/{matchId}, and a socket nested in
    // the /api block would be served at /api/ws/... behind the REST auth
    // gate, which answers an upgrade with a 401 the browser reports as
    // "connection failed".
    // Only what changed (MATCH_DELTA), behind its switches.
    val matchHub = matchHubFor(config, application.log)
    // TEST ONLY. Null unless PROXIC_TEST_DEALS=true (the local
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
    lobby.spectatable = { roomId -> matchRuntime.spectatableRoom(roomId) } // "Starting..." until then
    // Told first. Waited for first, and the release check.
    val updates = startUpdateWatch(config, database, updateWaiting, matchRuntime, matchHub)

    userSocket(sessions, config, lobby)

    matchSocket(
        sessions,
        MatchStore(database.dataSource()),
        matchRuntime,
        matchHub,
        config,
        // The watch address finds a room's game.
        rooms = roomService,
    )

    val changes = Changes()
    route("/api") {
        // Every deck endpoint requires a session (the owner's choice).
        //
        // Each deck belongs to one player. Others see it
        // only when it is shared with them.
        //
        // /api/rooms is gated the same way rather than growing its own
        // copy. Two authentication gates is one gate and one future
        // oversight.
        intercept(io.ktor.server.application.ApplicationCallPipeline.Plugins) {
            val path = call.routedPath().orEmpty()
            // /api/match-presets is in here too: everything but health,
            // version and status needs a session (AUTHENTICATION.md), even
            // where nothing sensitive would leak -- a claim in a document
            // and the behaviour of the server must not disagree. A new
            // address that shares no prefix with anything here is open to
            // the world until it is added, and is easy to miss, so the
            // route test enumerates every one of these: an omission fails a
            // build rather than reaching production.
            if (GUARDED_API.none { path.startsWith(it) }) return@intercept
            val principal = call.requireAuth(sessions) ?: return@intercept finish()
            if (!call.csrfOk(config)) return@intercept finish()
            if (!changes.allowed(call, path, principal.user.userId)) return@intercept finish()
            call.attributes.put(PRINCIPAL_KEY, principal)
        }

        // What a restart
        // has to put right: readiness nobody is behind, and a setup
        // frozen for players who have all gone. Before the routes
        // open, so no client is ever served a room claiming either.
        RoomRecovery(database.dataSource(), application.log).recover()

        // And every match, because a worker is a CHILD
        // PROCESS of this server and died with the last one.
        // Without this, /api/matches/current hands players back a
        // match whose Forge is gone and both of them wait for a
        // decision that will never arrive.
        MatchRecovery(database.dataSource(), application.log)
            .recover()

        startCategoryFill(config, database, lobby.hall)
        lobby.watchStandings()

        startRoomMaintenance(config, database, lobby, lobbyHub.offline, updateWaiting, matchRuntime::isLive)
        val discord = startDiscord(roomService, lobby, config, database)
        startPictureCleanup(database.dataSource(), File(config.dataRoot)) { matchRuntime.picturesInPlay }
        val cardList = startDataKeeping(config, database)

        // The
        // lobby is the announcer: an HTTP response reaches
        // the caller, and the other members learn through
        // the socket they already hold.
        roomRoutes(
            roomService,
            lobby,
            RoomIdle(database.dataSource()),
        )

        // Prepare and cancel a match setup. Preparation starts nothing; it
        // validates and freezes the snapshot a match is launched from.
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

        // Launch a match from a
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
            control = matchRuntime.abandoning,
            assets = matchRuntime,
            artStore = ArtStore(File(config.dataRoot)),
        )

        // TEST ONLY: mounted only with the switch on.
        testDeals?.let { deals ->
            testDealRoute(deals) { accounts.findByEmail(it)?.userId }
        }

        // The Admin page's API, administrators only.
        val parts =
            AdminParts(sessions, accounts, signIns, roomService, matchRuntime, lobby, updates, discord, cardList)
        adminRoutes(adminServices(config, database, health, parts))

        // The server says which presets
        // exist; a browser holding a stale list is
        // corrected rather than believed.
        matchPresetRoutes()
        // Each player the Hall names comes with their avatar.
        hallRoutes(lobby.hall!!, AccountNames(database.dataSource())::avatarsOf)
        // Each report emailed to the administrators once it is saved.
        val reports = Reports(database.dataSource(), config.dataRoot, config.gameRecords())
        reportRoutes(reports, reportMail(config, database, reports)::reported)

        val importer = DeckImporter(config, database.dataSource(), CardResolver(config))
        val deckAccess = deckAccessFor(database, lobby)
        deckRoutes(
            config = config,
            dataSource = database.dataSource(),
            // A deck deleted or a share revoked reaches whoever is sitting
            // in a lobby with it selected: this is what calls
            // RoomDeckWatch.
            deckAccess = deckAccess,
            importer = importer,
            importEnabled = config.deckImportEnabled,
            // Each deck's record, from the Hall's kept games.
            hall = lobby.hall,
            pictures = cardList.pictures, // The picture copy.
        )

        deckBuilderPageRoutes(config, database, deckRules, cardList, deckAccess, lobby.hall)
    }
}

private fun roomsOf(
    source: javax.sql.DataSource,
    updateWaiting: UpdateWaiting,
    deckRules: net.barnflix.proxic.deck.check.DeckRules,
) = RoomService(source, DeckAuthorization(source), updateWaiting, computerAvoids(source, deckRules))

/** The lobby, with the account list its Players panel needs. */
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
    // The chat is kept; an administrator's delete is recorded.
    chatStore = DatabaseChat(database.dataSource()),
    adminDeletedChat = net.barnflix.proxic.admin
        .ChatDeletions(database.dataSource())::record,
)

/**
 * Decks imported before card categories
 * existed get them from Forge, once, in the background. Only where a
 * worker can actually run.
 */
private fun Route.startCategoryFill(
    config: ServerConfig,
    database: Database,
    hallCache: HallCache?,
) {
    // Every card picture is a WebP, read by libwebp's `dwebp`: asked once
    // at start, so a server without it says so in its log at once (an error
    // naming the fix), not at the first deck sent.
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
