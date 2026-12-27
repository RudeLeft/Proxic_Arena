package net.barnflix.proxic.match.worker

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.deck.check.StderrTail
import net.barnflix.proxic.start.BuildInfo
import net.barnflix.proxic.start.ServerConfig
import org.slf4j.LoggerFactory
import java.io.File
import java.util.concurrent.FutureTask
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException
import kotlin.concurrent.thread

/**
 * Forge worker lifecycle and handshake — PHASE_01 §1.65, §1.66.
 *
 * The server spawns the worker as a CHILD PROCESS and talks
 * line-delimited JSON to it. Phase 0A chose one JVM per match with no
 * pre-warming, and proved the isolation that buys: a worker killed
 * mid-run left the others untouched.
 *
 * Phase 1 does one handshake, at startup, and caches the result
 * (§1.64 — diagnostics only, no gameplay). It deliberately does NOT
 * probe per readiness request: a worker costs ~611 MB and ~2.8 s to
 * start, so a health check that spawned one would be a self-inflicted
 * load generator. Phase 6 owns per-match spawning.
 *
 * §1.66 requires the server to survive all of: worker could not
 * start, worker exited unexpectedly, worker incompatible, Forge
 * resources missing, protocol mismatch. Every one of those is a
 * [Result] here, not an exception that escapes.
 */
class ForgeWorker(
    private val config: ServerConfig,
) {
    private val log = LoggerFactory.getLogger(ForgeWorker::class.java)
    private val json = Json { ignoreUnknownKeys = true }

    sealed interface Result {
        /** No worker jar configured: games cannot start. */
        data object Unconfigured : Result

        data class Ready(
            val forgeCommit: String,
            val forgeRelease: String,
            val workerVersion: String,
            val javaVersion: String,
        ) : Result

        /** The jar is configured but not where it was said to be. */
        data object Missing : Result

        /** Spawned, but never answered, or died first. */
        data class Unreachable(
            val detail: String,
        ) : Result

        /**
         * It answered, and we must not use it. Kept separate from
         * [Unreachable] because the operator action is different:
         * a mismatch is "you shipped the wrong jar", not "it is down".
         */
        data class Incompatible(
            val detail: String,
        ) : Result

        /** It runs, but Forge's own data files are not usable. */
        data class ResourcesMissing(
            val detail: String,
        ) : Result
    }

    @Volatile
    private var cached: Result = Result.Unconfigured

    /** The state readiness reports (§1.69 vocabulary). */
    fun state(): String =
        when (val result = cached) {
            is Result.Unconfigured -> "unconfigured"
            is Result.Ready -> "ok"
            is Result.Missing -> "missing"
            is Result.Unreachable -> "unreachable"
            is Result.Incompatible -> "incompatible"
            is Result.ResourcesMissing -> "resources-missing"
        }

    /**
     * Start a worker, read its WORKER_READY, shut it down again.
     *
     * Never throws. A diagnostic that can take the server down with
     * it is not a diagnostic.
     */
    fun probe(timeoutSeconds: Long = 60): Result {
        var said: StderrTail? = null
        val result =
            runCatching { doProbe(timeoutSeconds) { said = it } }
                .getOrElse { Result.Unreachable(it.toString()) }
        cached = result
        log.info("forge worker probe: {}", state())
        // Spec 0241 -- why, not only that: the state alone left the owner
        // guessing between a wrong jar, missing files and no memory.
        why(result)?.let { why ->
            val tail = said?.text().orEmpty().ifEmpty { "(none)" }
            log.warnCoded("WORKER_PROBE_FAILED", "forge worker {}: {}; stderr tail: {}", state(), why, tail)
        }
        return result
    }

    private fun why(result: Result): String? =
        when (result) {
            is Result.Unconfigured, is Result.Ready -> null
            is Result.Missing -> "no file at ${config.forgeWorkerJar}"
            is Result.Unreachable -> result.detail
            is Result.Incompatible -> result.detail
            is Result.ResourcesMissing -> result.detail
        }

    private fun doProbe(
        timeoutSeconds: Long,
        stderr: (StderrTail) -> Unit,
    ): Result {
        val jarPath = config.forgeWorkerJar
        if (jarPath.isNullOrBlank()) return Result.Unconfigured
        val jar = File(jarPath)
        if (!jar.isFile) return Result.Missing

        val command =
            buildList {
                add(javaExecutable())
                add("-jar")
                add(jar.absolutePath)
                config.forgeResRoot?.let { add(it) }
            }

        val process =
            ProcessBuilder(command)
                // Forge logs to stderr in the worker (it redirects its
                // own stdout away from the protocol stream). Only the
                // tail is kept, so a 33,980-script load stays out of our
                // log; a match's worker keeps it per match (MatchWorker).
                .start()
        stderr(StderrTail(process.errorStream))

        try {
            val reader = process.inputStream.bufferedReader()
            // A worker that starts and says nothing is the failure
            // mode a naive readLine() turns into a hung server.
            val line =
                readLineWithTimeout(reader, process, timeoutSeconds)
                    ?: return if (process.isAlive) {
                        Result.Unreachable("no WORKER_READY within ${timeoutSeconds}s")
                    } else {
                        Result.Unreachable("worker exited (code ${process.exitValue()}) before handshake")
                    }

            val frame =
                runCatching { json.parseToJsonElement(line) as JsonObject }
                    .getOrNull() ?: return Result.Incompatible("first frame was not JSON")

            val type = frame["type"]?.jsonPrimitive?.content
            if (type != "WORKER_READY") {
                return Result.Incompatible("first frame was $type, not WORKER_READY")
            }

            val workerProtocol = frame["protocolVersion"]?.jsonPrimitive?.int
            if (workerProtocol != BuildInfo.PROTOCOL_VERSION) {
                return Result.Incompatible(
                    "protocol ${workerProtocol ?: "absent"}, server speaks ${BuildInfo.PROTOCOL_VERSION}",
                )
            }

            val commit = frame["forgeCommit"]?.jsonPrimitive?.content
            if (commit != BuildInfo.FORGE_COMMIT) {
                // §1.61: an unknown or mismatched Forge revision must
                // not silently become the production build. A jar
                // built months ago against another checkout is
                // otherwise indistinguishable from a current one.
                return Result.Incompatible(
                    "forge commit ${commit?.take(10) ?: "absent"}, pinned ${BuildInfo.FORGE_COMMIT.take(10)}",
                )
            }

            val resourcesUsable = frame["resourcesUsable"]?.jsonPrimitive?.boolean ?: false
            if (!resourcesUsable) {
                return Result.ResourcesMissing(
                    frame["resourceProblems"]?.jsonPrimitive?.content ?: "unspecified",
                )
            }

            return Result.Ready(
                forgeCommit = commit,
                forgeRelease = frame["forgeRelease"]?.jsonPrimitive?.content ?: "unknown",
                workerVersion = frame["workerVersion"]?.jsonPrimitive?.content ?: "unknown",
                javaVersion = frame["javaVersion"]?.jsonPrimitive?.content ?: "unknown",
            )
        } finally {
            shutdown(process)
        }
    }

    /**
     * Ask politely, then insist.
     *
     * §1.67 forbids match-state recovery in Phase 1, but a diagnostic
     * worker left running would leak ~611 MB per probe.
     */
    private fun shutdown(process: Process) {
        runCatching {
            process.outputStream.use { it.write("{\"type\":\"SHUTDOWN\"}\n".toByteArray()) }
        }
        if (!process.waitFor(5, TimeUnit.SECONDS)) {
            process.destroyForcibly()
        }
    }

    private fun readLineWithTimeout(
        reader: java.io.BufferedReader,
        process: Process,
        seconds: Long,
    ): String? {
        // On a thread of its own: a worker can stop half way through a line.
        val line = FutureTask { reader.readLine() }
        thread(isDaemon = true, name = "forge-worker-hello") { line.run() }
        return try {
            // Its output ends a moment before the worker itself does.
            line.get(seconds, TimeUnit.SECONDS).also { if (it == null) process.waitFor(1, TimeUnit.SECONDS) }
        } catch (_: TimeoutException) {
            null
        }
    }

    private fun javaExecutable(): String {
        val home = System.getProperty("java.home")
        val name = if (System.getProperty("os.name").startsWith("Windows")) "java.exe" else "java"
        val candidate = File(File(home, "bin"), name)
        return if (candidate.isFile) candidate.absolutePath else "java"
    }
}
