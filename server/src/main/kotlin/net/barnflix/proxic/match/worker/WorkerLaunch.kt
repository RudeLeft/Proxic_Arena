package net.barnflix.proxic.match.worker

import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.match.records.GameRecords
import net.barnflix.proxic.start.ServerConfig
import java.io.File
import java.util.UUID

// Starting the worker's process: its command line, and where its errors are written.

// Not class members: these touch nothing the worker owns, and
// detekt counts what a class does. A process launcher that also
// knows how to spell java.exe is two jobs.

internal fun javaExecutable(): String {
    val home = System.getProperty("java.home")
    val candidate = File(home, if (isWindows()) "bin/java.exe" else "bin/java")
    return if (candidate.isFile) candidate.absolutePath else "java"
}

private fun isWindows(): Boolean = System.getProperty("os.name").orEmpty().startsWith("Windows", ignoreCase = true)

/**
 * §6.155 — where the worker's stderr goes.
 *
 * NOT /dev/null, which is where it went until a real game
 * stopped mid-turn and the only evidence of why had already
 * been thrown away. Forge's own stack traces and the
 * adapter's "[STUB REACHED] PlayerController.<method>" lines
 * are written there, and §6.106 requires exact evidence to
 * be recorded for future implementation.
 *
 * One file per match, named by match id, so a failure can be
 * read without untangling three concurrent games. Falls back
 * to discarding if the directory cannot be made: a worker
 * that refused to start because a log file could not be
 * opened would be a worse failure than the one this exists
 * to diagnose. Deleted with the game's record ([GameRecords.sweepLogs],
 * spec 0246).
 */
internal fun stderrTarget(
    dataRoot: String,
    matchId: UUID,
    log: org.slf4j.Logger,
): ProcessBuilder.Redirect =
    runCatching {
        val directory = File(dataRoot, GameRecords.LOGS)
        directory.mkdirs()
        ProcessBuilder.Redirect.to(File(directory, "$matchId.log"))
    }.getOrElse {
        log.warnCoded(
            "WORKER_LOG_LOST",
            "match $matchId: no worker log; stderr is being discarded",
            it,
            match = matchId,
        )
        ProcessBuilder.Redirect.DISCARD
    }

/**
 * The worker's command line: `java -jar <jar> [res]`, and -- only with
 * spec 0098's test switch on -- `--lab-deal`, without which the worker
 * refuses any deal (LAB_DEAL_REFUSED).
 */
internal fun workerCommand(
    config: ServerConfig,
    jar: File,
): List<String> =
    buildList {
        add(javaExecutable())
        add("-jar")
        add(jar.absolutePath)
        config.forgeResRoot?.let { add(it) }
        if (config.testDeals) add("--lab-deal")
    }
