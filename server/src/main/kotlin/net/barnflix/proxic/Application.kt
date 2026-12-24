package net.barnflix.proxic

import io.ktor.http.*
import io.ktor.serialization.kotlinx.json.*
import io.ktor.server.application.*
import io.ktor.server.engine.*
import io.ktor.server.http.content.*
import io.ktor.server.netty.*
import io.ktor.server.plugins.autohead.*
import io.ktor.server.plugins.callid.*
import io.ktor.server.plugins.calllogging.*
import io.ktor.server.plugins.contentnegotiation.*
import io.ktor.server.plugins.statuspages.*
import io.ktor.server.request.*
import io.ktor.server.response.*
import io.ktor.server.routing.*
import io.ktor.server.websocket.*
import io.ktor.websocket.*
import kotlinx.serialization.json.Json
import net.barnflix.proxic.admin.UpdateWaiting
import net.barnflix.proxic.admin.adminRoutes
import net.barnflix.proxic.auth.AccountChanges
import net.barnflix.proxic.auth.Accounts
import net.barnflix.proxic.auth.LoginThrottle
import net.barnflix.proxic.auth.OldLinks
import net.barnflix.proxic.auth.Principal
import net.barnflix.proxic.auth.Renames
import net.barnflix.proxic.auth.Role
import net.barnflix.proxic.auth.SIGNED_IN
import net.barnflix.proxic.auth.Sessions
import net.barnflix.proxic.auth.SignInLog
import net.barnflix.proxic.auth.authRoutes
import net.barnflix.proxic.auth.csrfOk
import net.barnflix.proxic.auth.installSignedInGate
import net.barnflix.proxic.auth.requireAuth
import net.barnflix.proxic.auth.userSocket
import net.barnflix.proxic.cards.CardLookup
import net.barnflix.proxic.cards.CardSearch
import net.barnflix.proxic.cards.cardLookupRoutes
import net.barnflix.proxic.cards.cardSearchRoutes
import net.barnflix.proxic.deck.ArtStore
import net.barnflix.proxic.deck.CardResolver
import net.barnflix.proxic.deck.DeckAuthorization
import net.barnflix.proxic.deck.DeckCategoryFill
import net.barnflix.proxic.deck.DeckImporter
import net.barnflix.proxic.deck.WorkingDeckPut
import net.barnflix.proxic.deck.deckBuilderRoutes
import net.barnflix.proxic.deck.deckRoutes
import net.barnflix.proxic.deck.deckRulesOf
import net.barnflix.proxic.deck.deckRulesRoutes
import net.barnflix.proxic.deck.startPictureCleanup
import net.barnflix.proxic.deck.workingDeckRoutes
import net.barnflix.proxic.hall.HallCache
import net.barnflix.proxic.hall.HallGameSource
import net.barnflix.proxic.hall.hallRoutes
import net.barnflix.proxic.lobby.AccountNames
import net.barnflix.proxic.lobby.DatabaseChat
import net.barnflix.proxic.lobby.GameSeats
import net.barnflix.proxic.lobby.LobbyHub
import net.barnflix.proxic.lobby.LobbyService
import net.barnflix.proxic.lobby.StandingsSource
import net.barnflix.proxic.match.MatchLauncher
import net.barnflix.proxic.match.MatchRecovery
import net.barnflix.proxic.match.MatchRuntime
import net.barnflix.proxic.match.MatchStore
import net.barnflix.proxic.match.MatchTiming
import net.barnflix.proxic.match.TestDeals
import net.barnflix.proxic.match.matchHubFor
import net.barnflix.proxic.match.matchRoutes
import net.barnflix.proxic.match.matchSocket
import net.barnflix.proxic.match.spectatableRoom
import net.barnflix.proxic.match.testDealRoute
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
import org.slf4j.event.Level
import java.io.File
import java.util.UUID
import java.util.concurrent.atomic.AtomicLong
import kotlin.system.exitProcess
import kotlin.time.Duration.Companion.seconds

/**
 * Arena Server — Phase 1 Application Foundation.
 *
 * What this process owns (`PHASE_01` §1.7): HTTP, WebSocket, static
 * serving, sessions and worker lifecycle. What it must never become:
 * a second Magic rules engine. It does not depend on Forge at all
 * (AGENTS ARCH-001) — the worker does, behind a process boundary.
 */
fun main() {
    val config = ServerConfig.fromEnvironment()

    // §1.46: a production run with a missing or placeholder secret
    // must not start. Failing here is loud and cheap; starting with
    // an insecure default is quiet and expensive.
    val problems = config.startupProblems()
    if (problems.isNotEmpty()) {
        System.err.println("Refusing to start in ${config.appEnv}:")
        problems.forEach { System.err.println("  - $it") }
        exitProcess(78) // EX_CONFIG
    }
    logStrayFailures()

    embeddedServer(
        Netty,
        configure = {
            // Ktor 3 (spec 0130 step 4): the port and host are a connector
            // here, beside the engine's settings; Ktor 3 has no overload
            // taking both a port and an engine configuration.
            connector {
                port = config.port
                host = config.host
            }
            // §1.100 — a connection that opens and then says nothing
            // holds a thread and a socket. These bound both ends.
            requestReadTimeoutSeconds = Limits.REQUEST_READ_TIMEOUT_SECONDS
            responseWriteTimeoutSeconds = Limits.RESPONSE_WRITE_TIMEOUT_SECONDS
        },
    ) {
        module(config)
    }.let { server ->
        try {
            server.start(wait = true)
        } catch (e: Throwable) {
            // The line is already in the log (installPluginsAndDependencies);
            // no stack trace follows it.
            if (generateSequence(e) { it.cause }.take(MAX_CAUSE_DEPTH).none { it is StartupStopped }) throw e
            exitProcess(EXIT_STARTUP_STOPPED)
        }
    }
}

/** A cause chain is searched this deep for [StartupStopped]. */
private const val MAX_CAUSE_DEPTH = 32

/** The exit code when startup stops on purpose (a failed database update). */
const val EXIT_STARTUP_STOPPED = 1

/**
 * Startup stopped on purpose, its reason already logged in plain words.
 * No stack trace: the line is the whole story, and a trace under it is
 * the spam the owner asked to keep out of the log.
 */
class StartupStopped(
    reason: String,
) : RuntimeException(reason, null, false, false)

/** Set on a 404 whose words the global 404 handler must not replace. */
private val OWN_NOT_FOUND_WORDS: io.ktor.util.AttributeKey<Unit> = io.ktor.util.AttributeKey("proxic.own-404-words")

/** The authenticated caller, once a route has established one. */
val PRINCIPAL_KEY: io.ktor.util.AttributeKey<Principal> =
    io.ktor.util.AttributeKey("proxic.principal")

/** Counts connections so logs can be correlated (§1.30). */
private val connectionSequence = AtomicLong(0)

/**
 * Currently open /ws/system connections (§1.100).
 *
 * Separate from [connectionSequence], which only ever increases and
 * exists to name connections. This one goes down again, and a leak
 * here would quietly refuse every future connection.
 */
private val openConnections =
    java.util.concurrent.atomic
        .AtomicInteger(0)

/**
 * The ONE serializer used for WebSocket frames.
 *
 * `encodeDefaults = true` is load-bearing, not a style choice. The
 * default `Json` omits properties that equal their default, so
 * `Envelope.protocolVersion` — which always equals its default —
 * vanished from the wire. The server was emitting a HELLO that its
 * own client parser correctly rejected as malformed.
 *
 * Caught by driving the live server with a real WebSocket client. The
 * shared-fixture tests could not catch it: they prove the two MODELS
 * agree with the FIXTURES, not that the running server emits
 * conformant frames.
 */
private val wireJson =
    Json {
        encodeDefaults = true
        ignoreUnknownKeys = true
    }

/** Said once at startup when the test-only deals are on (spec 0229 gave it the TEST_SWITCH_ON code). */
private const val TEST_DEALS_ON = "PROXIC_TEST_DEALS is on: tests may deal set cards. Never in production."

/**
 * Compose the application: plugins, dependencies, routes.
 *
 * Split into three because the combined function was 170
 * lines and detekt was right about it: plugin configuration,
 * dependency startup and route declaration change for
 * different reasons and read better apart.
 */
fun Application.module(config: ServerConfig = ServerConfig.fromEnvironment()) {
    // TEST ONLY -- Phase 11 P11-D0. Timing marks in the log, off unless
    // PROXIC_TEST_TIMING=true (the local override only).
    MatchTiming
        .enable(config.testTiming)
    val dependencies = installPluginsAndDependencies(config)
    installRoutes(config, dependencies)
}

/** What the routes need, built once at startup. */
class Dependencies(
    val health: HealthChecks,
    val database: Database?,
    val forgeWorker: ForgeWorker,
)

private fun Application.installPluginsAndDependencies(config: ServerConfig): Dependencies {
    // WHICH BUILD IS THIS? — carried unresolved from the Phase 3 and
    // Phase 4 gates.
    //
    // `/api/version` has answered this since Phase 4, but answering
    // it needs a reachable server, a session for the page, and
    // somebody who knows the endpoint exists. `docker logs` is
    // where anyone actually looks first, and it said nothing at
    // all: the Phase 4 deployment was diagnosed by comparing
    // frontend bundle hashes, and it cost an hour.
    //
    // First line of the log, before anything can fail, because the
    // build identity is most valuable precisely when startup is
    // going wrong.
    log.info(
        "Proxic Arena {} · protocol {} · {} · build {}",
        BuildInfo.PROXIC_VERSION,
        BuildInfo.PROTOCOL_VERSION,
        BuildInfo.FORGE_RELEASE,
        BuildInfo.buildId ?: "unidentified (PROXIC_BUILD_ID is unset)",
    )

    install(ContentNegotiation) {
        json(
            Json {
                prettyPrint = false
                encodeDefaults = true
                // An unknown field from a newer client must not 500 the
                // server; protocol version is what gates compatibility.
                ignoreUnknownKeys = true
            },
        )
    }

    // §1.43: every HTTP request carries an id, so a log line can be
    // traced to a request and later to a connection, session, player
    // and match.
    install(CallId) {
        header(HttpHeaders.XRequestId)
        generate { UUID.randomUUID().toString() }
        verify { it.isNotBlank() }
    }

    install(CallLogging) {
        level = Level.INFO
        callIdMdc("requestId")
        // §1.42: no println. Logback owns output.

        // Ktor colourises the status line by default, which reaches
        // for jansi, which unpacks a .so into /tmp and executes it.
        // /tmp is a noexec tmpfs on purpose (§1.59), so every startup
        // printed an UnsatisfiedLinkError stack trace -- alarming,
        // harmless, and the first thing anyone reads in a deployment
        // log.
        //
        // Colour in a container log is noise anyway: nothing reads
        // this on a terminal. Turning it off here is better than the
        // two things I tried first -- jansi has no `disable`
        // property, and excluding the library breaks CallLogging
        // outright (ClassNotFoundException: Ansi$Color).
        disableDefaultColors()
    }

    // §1.99, §1.100 — bounded HTTP body, before the bytes are read.
    install(BodySizeLimit)

    // Answer HEAD wherever GET is answered.
    //
    // Found on the first public deployment: GET / returned 200 and
    // HEAD / returned 404, because Ktor routes HEAD separately.
    // Uptime monitors and health checkers default to HEAD, so the
    // site would have been reported down while serving perfectly --
    // and a monitor that cries wolf is worse than no monitor.
    install(AutoHeadResponse)

    // §3.99-§3.101 -- nosniff, clickjacking, referrer and CSP on
    // every response, including error responses and static assets.
    install(SecurityHeaders)

    // Phase 11 E3/E4/E17: gzip for text, and who may keep what (HttpEfficiency.kt).
    installHttpEfficiency()

    install(WebSockets) {
        // Ktor 3 takes kotlin.time.Duration here (Ktor 2 took java.time's).
        pingPeriod = Limits.WS_PING_SECONDS.seconds
        timeout = Limits.WS_TIMEOUT_SECONDS.seconds
        // §1.100 — a hostile or broken client must not be able to
        // make the server allocate without bound. Idle sockets are
        // handled by the ping/timeout pair above: a peer that stops
        // answering pings is closed rather than held open forever.
        maxFrameSize = Limits.MAX_WS_FRAME_BYTES
        // PHASE_11 P11-D2 -- permessage-deflate, when the browser offers it.
        extensions { install(SocketCompression) }
    }

    // §1.44: one error shape, everywhere. A thrown exception must not
    // leak a stack trace to a client (§1.26, §2.76).
    install(StatusPages) {
        exception<Throwable> { call, cause ->
            // Spec 0118: a body that passed its limit while a route read it
            // (BodySizeLimit) is the caller's 413, not the server's error.
            if (call.bodyLimitPassed()) {
                return@exception call.respondError(
                    HttpStatusCode.PayloadTooLarge,
                    "BODY_TOO_LARGE",
                    ErrorWords.TOO_MUCH,
                )
            }
            call.application.log.errorCoded("INTERNAL_ERROR", "unhandled error", cause)
            call.respondError(
                HttpStatusCode.InternalServerError,
                "INTERNAL_ERROR",
                "The server could not complete the request.",
            )
        }
        status(HttpStatusCode.NotFound) { call, _ ->
            // A missing /assets/ file keeps its own words (owner
            // 2026-11-29); every other 404 is said one way.
            if (call.attributes.contains(OWN_NOT_FOUND_WORDS)) return@status
            call.respondError(HttpStatusCode.NotFound, "NOT_FOUND", ErrorWords.NO_PAGE)
        }
    }

    // §1.36-§1.38. Null when no database is configured, which is a
    // supported Phase 1 state, not a failure.
    val database = Database.connect(config)

    if (database != null) {
        // A database update (a Flyway migration) that fails stops the
        // server (owner 2026-12-06, by prompt: "Stop with a clear
        // error"). Phase 1 carried on "degraded" here because it stored
        // nothing; every page now reads tables, and a server running on
        // a half-updated schema fails in ways nobody can read. One
        // plain line says why (Database.updateFailedLine), then main
        // exits non-zero; Compose's restart policy starts it again, and
        // each start says the same line until it is fixed. A database
        // that answers late is waited for by the pool (connectionTimeout)
        // and, under Compose, by postgres's health check first.
        runCatching { database.migrate() }
            .onFailure {
                val line = Database.updateFailedLine(it)
                log.errorCoded("DATABASE_UPDATE_FAILED", line)
                database.close()
                throw StartupStopped(line)
            }
    }

    monitor.subscribe(ApplicationStopped) { database?.close() }

    // §1.65 — one handshake at startup. A worker costs ~611 MB and
    // ~2.8 s, so probing per readiness request would be a
    // self-inflicted load generator; Phase 6 owns per-match spawning.
    val forgeWorker = ForgeWorker(config)
    forgeWorker.probe()

    val health = HealthChecks(config, database, forgeWorker)

    return Dependencies(health, database, forgeWorker)
}

private fun Application.installRoutes(
    config: ServerConfig,
    dependencies: Dependencies,
) {
    val health = dependencies.health
    routing {
        route("/api") {
            // §1.23 — alive, regardless of dependencies.
            get("/health/live") {
                call.respond(Liveness())
            }

            // §1.24 — can we actually do our job right now?
            get("/health/ready") {
                val result = health.readiness()
                val code =
                    if (result.status == "ok") {
                        HttpStatusCode.OK
                    } else {
                        HttpStatusCode.ServiceUnavailable
                    }
                call.respond(code, result)
            }

            // §1.25. Spec 0114: the engine fields go to an administrator
            // only. With no database there are no accounts and no gate
            // (Phase 1's foundation server), so everything is answered.
            get("/version") {
                val signedIn = call.attributes.getOrNull(SIGNED_IN)
                if (signedIn == null || signedIn.user.role == Role.ADMIN) {
                    call.respond(VersionInfo())
                } else {
                    call.respond(PlayerVersionInfo())
                }
            }

            // §1.26 — never secrets, never traces.
            get("/system/status") {
                call.respond(health.systemStatus())
            }
        }

        // §1.29 — infrastructure WebSocket. No Magic messages.
        // §1.29 handler lives in its own function: detekt was
        // right that installRoutes had grown past readable.
        systemWebSocket(config)

        // PHASE_02 onwards — everything that needs a database.
        // Registered only when one exists: every route in there
        // needs it, and a 404 is a better answer than a 500 for a
        // server that was never configured to store anything.
        //
        // Its own function because detekt was right that
        // installRoutes had grown past readable -- for the third
        // time, which is the point at which the seam is real.
        // Spec 0241 -- every route under /api, whoever adds it: no database
        // query, password or deck check holds a request thread.
        route("/api") { onSlowThreads() }
        dependencies.database?.let { databaseRoutes(config, it, health) }

        // §1.27 — production static serving. In development Vite
        // serves the app and proxies here (§1.28), so this directory
        // legitimately does not exist and must not break startup.
        val staticDir = File(config.staticRoot)
        val indexHtml = File(staticDir, "index.html")

        // SPA fallback. React owns /play and /settings; there is no
        // file at either path, and a 404 would be wrong.
        //
        // The guard is the point: Ktor picks this wildcard for an
        // unmatched /api/* or /ws/* path too, and answering those with
        // index.html would hand a client HTML where it expected JSON
        // and turn a typo'd endpoint into a silent, confusing success.
        get("{...}") {
            // Spec 0241: as the gates read it (routing has already refused
            // an address whose codes cannot be read).
            val path = call.routedPath().orEmpty()
            if (path.startsWith("/api") || path.startsWith("/ws")) {
                call.respondError(HttpStatusCode.NotFound, "NOT_FOUND", ErrorWords.NO_PAGE)
                return@get
            }
            // A real built file (/assets/index-abc.js, /favicon.ico)
            // is served as itself; everything else is a client-side
            // route and gets the app.
            val file = resolveStaticFile(staticDir, path)
            if (file != null) {
                if (file.name == "index.html") call.respondPage(file) else call.respondFile(file)
            } else if (path.startsWith("/assets/")) {
                // A MISSING build asset must 404. Falling back to
                // index.html here answers a script request with HTML,
                // and the browser reports it as a syntax error in the
                // bundle -- a stale cached page looks like a code bug.
                // Spec 0060: it says no-store (installSignedInGate), so no
                // browser or cache keeps the failure.
                // Owner 2026-11-29: mostly a script or stylesheet a page
                // left open across an update still names, so a picture
                // keeps the picture words and anything else says reload.
                call.attributes.put(OWN_NOT_FOUND_WORDS, Unit)
                call.respondError(HttpStatusCode.NotFound, "NOT_FOUND", PlayerWords.missingAsset(path))
            } else if (indexHtml.isFile) {
                // The page names THIS build's scripts by their hashed
                // names; a cached copy names the last build's, and a
                // player kept the old screens after an update
                // (2026-10-21). Always asked for again; the hashed
                // scripts themselves may be kept for ever.
                // P11-E3: with an ETag, so an unchanged page is a 304.
                call.respondPage(indexHtml)
            } else {
                // Honest about WHY, per §1.71: the frontend was never
                // built, which is not the same as a missing route. Where it
                // was looked for is the owner's to know (spec 0241).
                log.warnCoded("FRONTEND_NOT_BUILT", "no built frontend at {}", config.staticRoot)
                call.respondError(
                    HttpStatusCode.ServiceUnavailable,
                    "FRONTEND_NOT_BUILT",
                    "This page isn't working right now. Try again in a moment.",
                )
            }
        }
    }
}

private suspend fun DefaultWebSocketServerSession.sendEnvelope(
    type: String,
    payload: Map<String, String>,
    correlatesTo: String? = null,
) {
    send(
        Frame.Text(
            wireJson.encodeToString(
                Envelope.serializer(),
                Envelope(
                    type = type,
                    messageId = correlatesTo ?: UUID.randomUUID().toString(),
                    payload = payload,
                ),
            ),
        ),
    )
}

/**
 * Resolve a request path to a file INSIDE the static root, or null.
 *
 * Canonical paths are compared rather than the requested string: a
 * request for `/../../etc/passwd` or an encoded equivalent must not
 * escape the directory, and string prefix checks on the raw path miss
 * that. Returning null for anything that escapes means a traversal
 * attempt degrades to the SPA fallback rather than serving a file.
 */
internal fun resolveStaticFile(
    root: File,
    requestPath: String,
): File? {
    if (!root.isDirectory) return null
    val relative = requestPath.trimStart('/')
    if (relative.isEmpty()) return null
    val candidate = File(root, relative)
    val canonicalRoot = root.canonicalFile
    val canonical = runCatching { candidate.canonicalFile }.getOrNull() ?: return null
    if (!canonical.toPath().startsWith(canonicalRoot.toPath())) return null
    return if (canonical.isFile) canonical else null
}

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
        "/api/cards", // spec 0273: the search file and the exact look-ups (administrators only, in their routes)
    )

/**
 * Routes, sweeps and dependencies that need PostgreSQL.
 *
 * Accounts, decks, the authenticated socket, rooms and match
 * setup. Split out of [installRoutes] when that function passed
 * detekt's length limit for the third time.
 */
private fun Route.databaseRoutes(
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
    route("/api") { authRoutes(config, accounts, sessions, throttle, signIns, accountChanges, reach.links) }

    // §3.77-§3.82 — the authenticated WebSocket. Outside
    // /api, beside /ws/system, the infrastructure socket (§3.83),
    // which carries no Magic but since the sign-in gate (owner
    // 2026-10-24, auth/SignedInGate.kt installSignedInGate) also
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
        // Decks remain UNOWNED (§3.86): any signed-in user
        // sees all of them, and none belong to anybody
        // until Phase 4.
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
        // prepared setup, and find the one you are in. No Forge is
        // started yet: the record exists in LAUNCHING so a worker
        // that fails has somewhere to say so.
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
            // PHASE 2 AMENDMENT 1: on by default, by owner
            // decision, with the switch kept because the
            // endpoint is unauthenticated until Phase 3.
            importEnabled = config.deckImportEnabled,
            // Spec 0137 — each deck's record, from the Hall's kept games.
            hall = lobby.hall,
            pictures = cardList.pictures, // Spec 0270 -- the picture copy.
        )

        val deckRules = deckRulesOf(config)
        deckRulesRoutes(deckRules, sessions, reach.devices) // spec 0021
        // Spec 0273 -- the Deck Builder's search file, playable from the same deck rules.
        cardSearchRoutes(CardSearch(database.dataSource(), deckRules::document), sessions)
        cardLookupRoutes(CardLookup(database.dataSource()), sessions)
        // Spec 0022 -- a linked computer sends its decks.
        deckBuilderRoutes(config, database.dataSource(), reach.devices, importer, config.deckImportEnabled)
        // Spec 0272 -- the Deck Builder's working decks and Put in Deck Depot (administrators only until Gate A).
        val put = WorkingDeckPut(database.dataSource(), CardResolver(config), cardList.pictures, deckAccess)
        workingDeckRoutes(database.dataSource(), put, lobby.hall)
    }
}

/** The lobby, with the account list its Players panel needs (PHASE_07 Amendment 11). */
private fun lobbyService(
    database: Database,
    roomService: RoomService,
    hub: LobbyHub,
    accountChanges: AccountChanges,
    updateWaiting: UpdateWaiting,
    // P11-E10 — the Hall's finished games, kept; dropped on a game end, an
    // account change (the Belt reset and the purge say so too) and a deck
    // the Hall shows changing (the deck routes are told it in databaseRoutes).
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
        net.barnflix.proxic.deck.DwebpDecoder.shared.available
        net.barnflix.proxic.deck.CwebpEncoder.shared.available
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

/**
 * The infrastructure WebSocket (§1.29–§1.32, §1.100).
 *
 * Extracted from installRoutes because that function had grown
 * past 120 lines. The connection lifecycle, the protocol guard and
 * the ceiling belong together and read better on their own.
 */

private fun Route.systemWebSocket(config: ServerConfig) {
    webSocket("/ws/system") {
        // §1.100 — concurrent connection ceiling. Counted on
        // entry and released in the finally below, so a client
        // that disconnects rudely does not leak a slot.
        if (openConnections.incrementAndGet() > config.maxSystemConnections) {
            openConnections.decrementAndGet()
            application.log.warnCoded("SOCKET_CEILING", "refusing ws: at the connection ceiling")
            close(CloseReason(CloseReason.Codes.TRY_AGAIN_LATER, "too many connections"))
            return@webSocket
        }

        val connectionId = "conn-${connectionSequence.incrementAndGet()}"
        // Wrapped around the LOG CALL, not the whole handler:
        // MDC is thread-local and this body suspends, so a value
        // set across a suspension point can resume on another
        // thread and attach itself to an unrelated connection's
        // lines (§1.41).
        LogContext.withFields(LogContext.CONNECTION_ID to connectionId) {
            application.log.info("ws open")
        }

        send(
            Frame.Text(
                wireJson.encodeToString(
                    Envelope.serializer(),
                    Envelope(
                        type = "HELLO",
                        messageId = UUID.randomUUID().toString(),
                        payload =
                            mapOf(
                                "serverVersion" to BuildInfo.PROXIC_VERSION,
                                "connectionId" to connectionId,
                            ),
                    ),
                ),
            ),
        )

        try {
            for (frame in incoming) {
                if (frame !is Frame.Text) continue
                val text = frame.readText()
                val msg =
                    runCatching {
                        wireJson.decodeFromString(Envelope.serializer(), text)
                    }.getOrNull()

                if (msg == null) {
                    sendEnvelope("ERROR", mapOf("errorCode" to "MALFORMED_MESSAGE"))
                    continue
                }
                // §1.32: a protocol mismatch fails clearly rather
                // than being guessed at.
                if (msg.protocolVersion != BuildInfo.PROTOCOL_VERSION) {
                    sendEnvelope(
                        "ERROR",
                        mapOf(
                            "errorCode" to "PROTOCOL_VERSION_MISMATCH",
                            "expected" to BuildInfo.PROTOCOL_VERSION.toString(),
                            "received" to msg.protocolVersion.toString(),
                        ),
                    )
                    close(CloseReason(CloseReason.Codes.CANNOT_ACCEPT, "protocol version"))
                    return@webSocket
                }

                when (msg.type) {
                    "PING" -> {
                        sendEnvelope("PONG", emptyMap(), msg.messageId)
                    }

                    else -> {
                        sendEnvelope(
                            "ERROR",
                            mapOf("errorCode" to "UNKNOWN_TYPE", "type" to msg.type),
                        )
                    }
                }
            }
        } finally {
            openConnections.decrementAndGet()
            LogContext.withFields(LogContext.CONNECTION_ID to connectionId) {
                application.log.info("ws close")
            }
        }
    }
}
