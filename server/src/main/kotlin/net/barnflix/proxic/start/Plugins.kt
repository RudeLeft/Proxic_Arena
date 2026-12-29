package net.barnflix.proxic.start

import io.ktor.http.*
import io.ktor.serialization.kotlinx.json.*
import io.ktor.server.application.*
import io.ktor.server.plugins.autohead.*
import io.ktor.server.plugins.callid.*
import io.ktor.server.plugins.calllogging.*
import io.ktor.server.plugins.contentnegotiation.*
import io.ktor.server.plugins.statuspages.*
import io.ktor.server.websocket.*
import io.ktor.utils.io.ClosedByteChannelException
import kotlinx.serialization.json.Json
import net.barnflix.proxic.Dependencies
import net.barnflix.proxic.StartupStopped
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.base.errorCoded
import net.barnflix.proxic.deck.builder.TooManyDecks
import net.barnflix.proxic.deck.builder.WorkingDecks
import net.barnflix.proxic.match.worker.ForgeWorker
import net.barnflix.proxic.web.BodySizeLimit
import net.barnflix.proxic.web.ErrorWords
import net.barnflix.proxic.web.Limits
import net.barnflix.proxic.web.OWN_NOT_FOUND_WORDS
import net.barnflix.proxic.web.SecurityHeaders
import net.barnflix.proxic.web.SocketCompression
import net.barnflix.proxic.web.bodyLimitPassed
import net.barnflix.proxic.web.installHttpEfficiency
import net.barnflix.proxic.web.respondError
import org.slf4j.event.Level
import java.util.UUID
import kotlin.time.Duration.Companion.seconds

// What every request passes through, and the start of what the routes need.

/** A request's id as a caller may give it. */
private val REQUEST_ID = Regex("[A-Za-z0-9-]{1,64}")

internal fun Application.installPluginsAndDependencies(config: ServerConfig): Dependencies {
    // WHICH BUILD IS THIS?
    //
    // `/api/version` answers this, but it needs a reachable server, a
    // session for the page, and somebody who knows the endpoint exists.
    // `docker logs` is where anyone actually looks first.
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

    // Every HTTP request carries an id, so a log line can be
    // traced to a request and later to a connection, session, player
    // and match.
    install(CallId) {
        header(HttpHeaders.XRequestId)
        generate { UUID.randomUUID().toString() }
        // It goes in every log line of the request: an id, never somebody's text.
        verify { REQUEST_ID.matches(it) }
    }

    install(CallLogging) {
        level = Level.INFO
        callIdMdc("requestId")
        // No println. Logback owns output.

        // Ktor colourises the status line by default, which reaches
        // for jansi, which unpacks a .so into /tmp and executes it.
        // /tmp is a noexec tmpfs on purpose, so every startup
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

    // Bounded HTTP body, before the bytes are read.
    install(BodySizeLimit)

    // Answer HEAD wherever GET is answered.
    //
    // Found on the first public deployment: GET / returned 200 and
    // HEAD / returned 404, because Ktor routes HEAD separately.
    // Uptime monitors and health checkers default to HEAD, so the
    // site would have been reported down while serving perfectly --
    // and a monitor that cries wolf is worse than no monitor.
    install(AutoHeadResponse)

    // Nosniff, clickjacking, referrer and CSP on
    // every response, including error responses and static assets.
    install(SecurityHeaders)

    // Gzip for text, and who may keep what (HttpEfficiency.kt).
    installHttpEfficiency()

    install(WebSockets) {
        // Ktor 3 takes kotlin.time.Duration here (Ktor 2 took java.time's).
        pingPeriod = Limits.WS_PING_SECONDS.seconds
        timeout = Limits.WS_TIMEOUT_SECONDS.seconds
        // A hostile or broken client must not be able to
        // make the server allocate without bound. Idle sockets are
        // handled by the ping/timeout pair above: a peer that stops
        // answering pings is closed rather than held open forever.
        maxFrameSize = Limits.MAX_WS_FRAME_BYTES
        // Permessage-deflate, when the browser offers it.
        extensions { install(SocketCompression) }
    }

    // One error shape, everywhere. A thrown exception must not
    // leak a stack trace to a client.
    install(StatusPages) {
        exception<TooManyDecks> { call, _ ->
            call.respondError(
                HttpStatusCode.Conflict,
                "TOO_MANY_DECKS",
                "You have ${WorkingDecks.MOST} decks in the Deck Builder. Delete one first.",
            )
        }
        exception<Throwable> { call, cause ->
            // A body that passed its limit while a route read it
            // (BodySizeLimit) is the caller's 413, not the server's error.
            if (call.bodyLimitPassed()) {
                return@exception call.respondError(
                    HttpStatusCode.PayloadTooLarge,
                    "BODY_TOO_LARGE",
                    ErrorWords.TOO_MUCH,
                )
            }
            if (cause is ClosedByteChannelException) {
                // The visitor left in the middle of an answer or an upload: no fault of the server's.
                call.application.log.info("the visitor left before the request was finished")
            } else {
                call.application.log.errorCoded("INTERNAL_ERROR", "unhandled error", cause)
            }
            call.respondError(
                HttpStatusCode.InternalServerError,
                "INTERNAL_ERROR",
                "The server could not complete the request.",
            )
        }
        status(HttpStatusCode.NotFound) { call, _ ->
            // A missing /assets/ file keeps its own words; every other 404 is said one way.
            if (call.attributes.contains(OWN_NOT_FOUND_WORDS)) return@status
            call.respondError(HttpStatusCode.NotFound, "NOT_FOUND", ErrorWords.NO_PAGE)
        }
    }

    // Null when no database is configured, which is a supported state, not
    // a failure.
    val database = Database.connect(config)

    if (database != null) {
        // A database update (a Flyway migration) that fails stops the
        // server (the owner's choice). It does not carry on "degraded":
        // every page reads tables, and a server running on a half-updated
        // schema fails in ways nobody can read. One plain line says why
        // (Database.updateFailedLine), then main exits non-zero; Compose's
        // restart policy starts it again, and each start says the same line
        // until it is fixed. A database that answers late is waited for by
        // the pool (connectionTimeout) and, under Compose, by postgres's
        // health check first.
        runCatching { database.migrate() }
            .onFailure {
                val line = Database.updateFailedLine(it)
                log.errorCoded("DATABASE_UPDATE_FAILED", line)
                database.close()
                throw StartupStopped(line)
            }
        config.sessionSecret()?.let(database::workWithRowsOnly)
    }

    monitor.subscribe(ApplicationStopped) { database?.close() }

    // One handshake at startup. A worker costs ~611 MB and ~2.8 s, so
    // probing per readiness request would be a self-inflicted load
    // generator. A match's own worker is spawned when it starts.
    val forgeWorker = ForgeWorker(config)
    forgeWorker.probe()

    val health = HealthChecks(config, database, forgeWorker)

    return Dependencies(health, database, forgeWorker)
}
