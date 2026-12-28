package net.barnflix.proxic.start

import net.barnflix.proxic.base.Database
import net.barnflix.proxic.match.worker.ForgeWorker
import net.barnflix.proxic.web.Readiness
import net.barnflix.proxic.web.SystemStatus
import java.io.File

/**
 * Liveness, readiness and status.
 *
 * Status must be REAL. These checks therefore report what they actually
 * observe, and a dependency that is not configured is reported as
 * "unconfigured" rather than "ok" -- a green light nobody earned is worse
 * than a red one.
 *
 * The database's answer is a SELECT 1 round trip (Database.health), the
 * worker's a handshake at startup (ForgeWorker.probe).
 */
class HealthChecks(
    private val config: ServerConfig,
    private val database: Database? = null,
    private val worker: ForgeWorker? = null,
) {
    fun readiness(): Readiness {
        val checks = linkedMapOf<String, String>()

        checks["dataRoot"] = if (ensureDataRoot()) "ok" else "unwritable"
        checks["database"] = databaseState()
        checks["forgeWorker"] = forgeWorkerState()

        // Only a genuine failure blocks readiness. "unconfigured" is a
        // server run without that part on purpose, as in development.
        val failed = checks.filterValues { it != "ok" && it != "unconfigured" }
        return Readiness(
            status = if (failed.isEmpty()) "ok" else "degraded",
            checks = checks,
        )
    }

    fun systemStatus(): SystemStatus =
        SystemStatus(
            server = "ok",
            database = databaseState(),
            forgeRuntime = forgeWorkerState(),
        )

    private fun ensureDataRoot(): Boolean =
        try {
            val dir = File(config.dataRoot)
            if (!dir.exists()) dir.mkdirs()
            dir.isDirectory && dir.canWrite()
        } catch (e: SecurityException) {
            false
        }

    /**
     * Three distinct states, because they mean different things:
     *
     *   unconfigured  no database URL -- a server run without one
     *   ok            a SELECT 1 round trip just succeeded
     *   unreachable   configured, and it did NOT answer
     *
     * "configured" used to be reported here and was a half-truth: it
     * said a setting exists, which is not the same as a database
     * that answers (1.69).
     */
    private fun databaseState(): String =
        when {
            config.databaseUrl.isNullOrBlank() -> "unconfigured"
            database == null -> "unreachable"
            else -> database.health()
        }

    /**
     * The worker's state as OBSERVED by a real handshake,
     * not inferred from a file existing.
     *
     * "ok" because the jar is present would be a false green: a jar can
     * exist, start, and report an incompatible Forge commit or missing card
     * data. Those are distinct states.
     */
    private fun forgeWorkerState(): String {
        if (worker != null) return worker.state()
        val jar = config.forgeWorkerJar
        return when {
            jar.isNullOrBlank() -> "unconfigured"
            File(jar).isFile -> "unprobed"
            else -> "missing"
        }
    }
}
