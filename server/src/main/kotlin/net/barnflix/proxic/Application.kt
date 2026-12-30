package net.barnflix.proxic

import io.ktor.server.application.*
import io.ktor.server.engine.*
import io.ktor.server.netty.*
import net.barnflix.proxic.auth.signin.useCookies
import net.barnflix.proxic.auth.signin.useTunnel
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.base.logStrayFailures
import net.barnflix.proxic.match.worker.ForgeWorker
import net.barnflix.proxic.match.worker.MatchTiming
import net.barnflix.proxic.start.HealthChecks
import net.barnflix.proxic.start.ServerConfig
import net.barnflix.proxic.start.installPluginsAndDependencies
import net.barnflix.proxic.start.installRoutes
import net.barnflix.proxic.web.Limits
import kotlin.system.exitProcess

/**
 * Arena Server Application Foundation.
 *
 * What this process owns: HTTP, WebSocket, static
 * serving, sessions and worker lifecycle. What it must never become:
 * a second Magic rules engine. It does not depend on Forge at all
 * (AGENTS ARCH-001) — the worker does, behind a process boundary.
 */
fun main() {
    val config = ServerConfig.fromEnvironment()

    // A production run with a missing or placeholder secret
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
            // Ktor 3: the port and host are a connector
            // here, beside the engine's settings; Ktor 3 has no overload
            // taking both a port and an engine configuration.
            connector {
                port = config.port
                host = config.host
            }
            // A connection that opens and then says nothing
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

/**
 * Compose the application: plugins, dependencies, routes.
 *
 * Split into three because the combined function was 170
 * lines and detekt was right about it: plugin configuration,
 * dependency startup and route declaration change for
 * different reasons and read better apart.
 */
fun Application.module(config: ServerConfig = ServerConfig.fromEnvironment()) {
    // TEST ONLY. Timing marks in the log, off unless
    // PROXIC_TEST_TIMING=true (the local and CI overrides only).
    MatchTiming
        .enable(config.testTiming)
    useCookies { config.address.secure }
    useTunnel { !config.homeInstall || config.address.saved != null }
    val dependencies = installPluginsAndDependencies(config)
    installRoutes(config, dependencies)
}

/** What the routes need, built once at startup. */
class Dependencies(
    val health: HealthChecks,
    val database: Database?,
    val forgeWorker: ForgeWorker,
)
