package net.barnflix.proxic.match

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.BuildInfo
import net.barnflix.proxic.LogContext
import net.barnflix.proxic.ServerConfig
import net.barnflix.proxic.deck.DeckEntry
import net.barnflix.proxic.errorCoded
import net.barnflix.proxic.warnCoded
import org.slf4j.LoggerFactory
import java.io.File
import java.util.UUID
import java.util.concurrent.TimeUnit

// One worker process, one match — PHASE_06 §6.15, §6.17, §6.24-§6.29.
//
// Phase 0A chose ONE JVM PER MATCH with no pre-warming, and measured
// what that costs: ~611 MB flat and ~2.8 s to start. This is that
// process, and unlike CardResolver's workers it is NOT
// request-and-exit — a match lives for as long as the game does, so
// the process is held and the streams stay open.
//
// §6.24's trust boundary: the browser never speaks to this. It is a
// child process on a pipe, with no port and nothing listening.

private const val START_TIMEOUT_SECONDS = 180L

/**
 * A seat's deck, as the worker needs it.
 *
 * Card NAMES and printings, not a deck id: the worker has no
 * database, and its decks are built from the stored resolution
 * (§6.32). The server resolves the
 * id to a list, which is also where Phase 2's stored resolution
 * gets reused rather than re-derived.
 */
data class WorkerSeat(
    val displayName: String,
    /**
     * The identity everything downstream routes on.
     *
     * Not the display name: display names were not unique until spec
     * 0154 (and a seat is a position, not a name), so an answer routed
     * by name could reach the wrong human.
     */
    val seatNumber: Int,
    val cards: List<DeckEntry>,
    /** Spec 0035 — this player follows the one stops rule; false asks at every step. */
    val stops: Boolean = false,
    /** TEST ONLY -- spec 0098: the seat's deal, attached only when PROXIC_TEST_DEALS is on. */
    val deal: SeatDeal? = null,
)

sealed interface WorkerStart {
    data class Running(
        val turn: Int,
    ) : WorkerStart

    /** §6.15 — it did not start, and this is why. */
    data class Failed(
        val code: String,
        val detail: String,
    ) : WorkerStart
}

class MatchWorker(
    private val config: ServerConfig,
    private val matchId: UUID,
    /**
     * §6.29 — how long a start may go with the worker saying NOTHING
     * while no player is being asked anything. Not a cap on the start:
     * the worker owns the real budget, counted in Forge's time only.
     */
    private val startSilenceSeconds: Long = START_TIMEOUT_SECONDS,
    /**
     * Where a decision goes.
     *
     * Called from the pump thread, so it must return quickly: the
     * worker's stdout is not being read while this runs, and
     * behind it sits a Forge thread blocked on an answer.
     */
    private val onEvent: (WorkerEvent) -> Unit = {},
) {
    private val log = LoggerFactory.getLogger(MatchWorker::class.java)
    private val json = Json { ignoreUnknownKeys = true }

    private var process: Process? = null
    private var toWorker: java.io.BufferedWriter? = null

    /** PHASE_07 §7.56 — everything said each way, for an administrator. */
    val record = GameRecord.open(config.gameRecords(), matchId, log)

    /**
     * How the start result gets back from the pump thread.
     *
     * A queue rather than a return value because of a RACE the
     * first version of this lost: the worker publishes its first
     * DECISION_REQUEST from Forge's thread the moment a priority
     * window opens, and writes GAME_STARTED from its main thread
     * just after awaitRunning returns. Those are two threads
     * behind one synchronized send, so either frame can be first.
     * The old code read exactly one frame and treated anything
     * that was not GAME_STARTED as a failed start, so a perfectly
     * good game would have been reported FAILED_STARTUP depending
     * on which thread won.
     *
     * The pump reads everything and files it by type instead.
     */
    private val startResult = java.util.concurrent.ArrayBlockingQueue<WorkerStart>(1)

    /** When the worker last said anything, and whether that was a question to a player. */
    @Volatile private var lastHeard = System.nanoTime()

    @Volatile private var waitingOnPlayer = false

    /** The game started: a failure from here on ends a game, not a start. */
    @Volatile private var begun = false

    /** The worker is being read; the reading closes [record] when it ends. */
    private var pumping = false

    /**
     * Spawn, handshake, and start the game.
     *
     * Blocks until Forge reaches the running milestone or fails.
     * That is deliberate: the CALLER decides whether to wait on a
     * thread, and a method that returned early would hand back a
     * "running" match whose game throws a second later.
     */
    fun start(seats: List<WorkerSeat>): WorkerStart {
        return try {
            val jarPath = config.forgeWorkerJar
            if (jarPath.isNullOrBlank()) {
                // §6.15 — a server with no worker cannot run matches,
                // and must say so rather than appear to start one.
                return WorkerStart.Failed("WORKER_UNCONFIGURED", "No Forge worker is configured.")
            }
            val jar = File(jarPath)
            if (!jar.isFile) {
                return WorkerStart.Failed("WORKER_MISSING", "The Forge worker jar is not there.")
            }

            val command = workerCommand(config, jar)
            val started =
                ProcessBuilder(command)
                    .redirectError(stderrTarget(config.dataRoot, matchId, log))
                    .start()
            process = started
            spawned = true
            greetAndStart(started, seats)
        } catch (e: Exception) {
            // §1.66's rule, carried here: a worker that cannot be
            // spawned is a RESULT, never an exception escaping into
            // a route.
            log.warnCoded("WORKER_NOT_SPAWNED", "match $matchId: worker could not be spawned", e, match = matchId)
            WorkerStart.Failed("WORKER_UNREACHABLE", e.javaClass.simpleName)
        } finally {
            if (!pumping) record.close()
        }
    }

    private fun greetAndStart(
        started: Process,
        seats: List<WorkerSeat>,
    ): WorkerStart {
        val reader = started.inputStream.bufferedReader()
        val writer = started.outputStream.bufferedWriter()
        toWorker = writer

        // §6.26 — verify what we are talking to BEFORE trusting it
        // with a match. A worker built against a different Forge
        // would run a different game.
        val ready =
            readFrame(reader) ?: return WorkerStart.Failed(
                "WORKER_UNREACHABLE",
                "The worker said nothing.",
            )
        if (ready["type"]?.jsonPrimitive?.content != "WORKER_READY") {
            return WorkerStart.Failed("WORKER_UNREACHABLE", "The worker did not greet us.")
        }
        // P6-AU — the worker's protocol, checked before anything
        // else it says is believed. A worker speaking another
        // version would read START_GAME, and every answer after it,
        // by different rules; "probably compatible" is how a
        // decision ends up applied to the wrong question.
        val protocol = ready["protocolVersion"]?.jsonPrimitive?.contentOrNull?.toIntOrNull()
        if (protocol != BuildInfo.PROTOCOL_VERSION) {
            return WorkerStart.Failed(
                "WORKER_INCOMPATIBLE",
                "The worker speaks protocol version $protocol, not ${BuildInfo.PROTOCOL_VERSION}.",
            )
        }
        val commit = ready["forgeCommit"]?.jsonPrimitive?.content
        if (commit != BuildInfo.FORGE_COMMIT) {
            // Not a warning. A mismatch here means the match would
            // be played under rules the server does not think it
            // pinned.
            return WorkerStart.Failed(
                "WORKER_INCOMPATIBLE",
                "The worker is built against a different Forge.",
            )
        }

        // The pump starts BEFORE the request, so nothing the
        // worker says in reply can be missed.
        startPump(reader)

        send(startGameFrame(matchId, seats))

        // §6.29: "Human gameplay decisions do not use this startup
        // timeout." A fixed 180 seconds counted a player's mulligan
        // against Forge and failed a real match mid-decision; now a
        // start fails here only on SILENCE with nobody being asked.
        val silence = TimeUnit.SECONDS.toNanos(startSilenceSeconds)
        lastHeard = System.nanoTime()
        while (true) {
            startResult.poll(1, TimeUnit.SECONDS)?.let { return it }
            if (!waitingOnPlayer && System.nanoTime() - lastHeard > silence) {
                return WorkerStart.Failed("GAME_START_TIMEOUT", "Forge did not start a game in time.")
            }
        }
    }

    /**
     * Read the worker's stdout for as long as it lives.
     *
     * One thread per match, daemon, named for thread dumps. It
     * does no work beyond parsing and handing off: a slow consumer
     * here stops the server reading the pipe, the pipe's buffer
     * fills, and Forge blocks on its own println -- a deadlock
     * that would look like "the game froze".
     */
    private fun startPump(reader: java.io.BufferedReader) {
        val thread =
            Thread({
                // Everything the worker's messages set off is logged with its game.
                LogContext.withFields(LogContext.MATCH_ID to matchId.toString()) {
                    runCatching { reader.forEachLine { line -> dispatch(line) } }
                        .onFailure {
                            log.warnCoded(
                                "WORKER_STOPPED",
                                "match $matchId: reading the worker stopped",
                                it,
                                match = matchId,
                            )
                        }
                    // The worker died without answering. Nobody should
                    // be left waiting on the start queue for three
                    // minutes to find that out.
                    startResult.offer(
                        WorkerStart.Failed("WORKER_UNREACHABLE", "The worker stopped talking."),
                    )
                    // And if it was already RUNNING, that offer goes
                    // nowhere -- nobody is polling any more. §6.154 is
                    // a separate event for exactly that case.
                    raise(WorkerEvent.Stopped)
                    record.close()
                }
            }, "proxic-match-pump-$matchId")
        thread.isDaemon = true
        thread.start()
        pumping = true
    }

    private fun dispatch(line: String) {
        // Forge's own chatter ("Read cards: 33980 files") shares
        // this stream, so a line that is not a frame is skipped
        // rather than treated as a malformed one.
        if (!line.trimStart().startsWith("{")) return
        // P11-D0 (test only): 0 while timing is off.
        val read = MatchTiming.now()
        val frame = runCatching { json.parseToJsonElement(line) as JsonObject }.getOrNull()
        if (frame == null) {
            brokenFrame(line)?.let { lostFrame(it, "not whole") }
            return
        }
        val parsed = MatchTiming.now()
        record.fromWorker(line.trim())

        val type = frame["type"]?.jsonPrimitive?.content
        framesRead.mark(matchId, frame, line.length, read, parsed)
        lastHeard = System.nanoTime()
        when (type) {
            "DECISION_REQUEST" -> waitingOnPlayer = true

            // Not ERROR: a refused answer leaves the question open.
            "DECISION_ACCEPTED", "GAME_STARTED", "GAME_ENDED" -> waitingOnPlayer = false
        }
        when (type) {
            "GAME_STARTED" -> {
                begun = true
                startResult.offer(WorkerStart.Running(frame["turn"]?.jsonPrimitive?.int ?: 0))
            }

            in READ_AS_EVENTS -> {
                readEvent(type, frame)?.let(raise) ?: lostFrame(type.orEmpty(), UNREADABLE_FIELD)
            }

            "ERROR" -> {
                onError(frame)
            }

            else -> {
                Unit
            }
        }
        MatchTiming.workerFrameDone(matchId)
    }

    /** P11-D0 (test only) -- the worker's frames read so far, by type. */
    private val framesRead = FrameCounts()

    private fun onError(frame: JsonObject) {
        val code = frame["errorCode"]?.jsonPrimitive?.content ?: "GAME_START_FAILED"
        if (code == "CONCEDE_REFUSED") {
            val seat = frame["seat"]?.jsonPrimitive?.content?.toIntOrNull() ?: return
            raise(WorkerEvent.ConcedeRefused(seat, frame["detail"]?.jsonPrimitive?.content ?: "REFUSED"))
            return
        }
        if (code == "DECISION_REFUSED") {
            // The GATE's verdict, which outranks the server's
            // pre-filter: only the gate can see whether this is
            // still the pending decision.
            readDecisionId(frame)?.let { id -> raise(WorkerEvent.Refused(id, readRefusal(frame))) }
            return
        }
        // A safe application-level message. The worker's detail
        // is a class name, never a stack trace, and nothing from
        // Forge's internals travels further than this log line.
        val detail = frame["detail"]?.jsonPrimitive?.content ?: "unknown"
        log.warnCoded(code, "match $matchId: worker error $code $detail", match = matchId)
        // Only meaningful while a start is outstanding; offer()
        // on a full queue is a no-op, which is exactly right once
        // the game is running.
        startResult.offer(WorkerStart.Failed(code, detail))
    }

    /**
     * The event sink, wrapped so a consumer cannot stop the pump.
     *
     * A value rather than a method because that is what it is:
     * the caller's sink with a guard around it. Behind this pipe
     * sits a Forge thread blocked on an answer, and a listener
     * that throws must not be the reason it stays blocked.
     */
    private val raise: (WorkerEvent) -> Unit = { event ->
        runCatching { onEvent(event) }
            .onFailure {
                log.warnCoded(
                    "MESSAGE_NOT_DELIVERED",
                    "match $matchId: event not delivered",
                    it,
                    match = matchId,
                )
            }
    }

    /**
     * Spec 0236 (STUB-002: loud, never silent) -- a message from the game that
     * can't be read (its type, and why). A question or a result lost would
     * leave the game waiting for ever with nobody asked: the match fails,
     * saying so. The next board or search replaces a lost one, so those are
     * only logged. A value, as [raise] is.
     */
    private val lostFrame: (String, String) -> Unit = { type, why ->
        log.errorCoded("WORKER_MESSAGE_UNREADABLE", "match $matchId: $type from the worker: $why", match = matchId)
        val detail = "the worker's $type could not be read: $why"
        when {
            type !in NEEDED -> Unit
            begun -> raise(WorkerEvent.Ended(GameOutcome(GameOutcome.FAILED, null, 0, detail = detail)))
            else -> startResult.offer(WorkerStart.Failed("WORKER_MESSAGE_UNREADABLE", detail))
        }
    }

    /**
     * Send one frame the server has already authorised.
     *
     * False rather than a throw when the pipe is gone: the caller
     * tells the player "the game did not receive that", which is
     * the truth. Every frame after the start goes this way: [answer],
     * [search], [concede], [watched], [reportsClosed] and [hold].
     */
    internal fun forward(
        frame: JsonObject,
        what: String,
    ): Boolean =
        runCatching {
            val start = MatchTiming.now()
            send(frame)
            MatchTiming.forwarded(matchId, what, start)
            true
        }.getOrElse {
            log.warnCoded("MESSAGE_NOT_DELIVERED", "match $matchId: could not send $what", it, match = matchId)
            false
        }

    @Synchronized
    private fun send(frame: JsonObject) {
        val writer = toWorker ?: error("the worker is not started")
        record.toWorker(frame.toString())
        writer.write(frame.toString())
        writer.newLine()
        writer.flush()
    }

    /** Is the process still there? §6.17's RUNNING depends on it. */
    fun isAlive(): Boolean = process?.isAlive == true

    /** Spec 0120 -- a process was started for this match (it may have ended since). */
    @Volatile
    var spawned: Boolean = false
        private set

    /**
     * §6.162 — stop this match without touching any other.
     *
     * destroyForcibly rather than destroy: a JVM inside a Forge
     * game is not reliably interruptible, and a terminate that
     * leaves a 611 MB process running is not a terminate.
     */
    fun stop() {
        process?.let { running ->
            runCatching {
                running.destroyForcibly()
                running.waitFor(10, TimeUnit.SECONDS)
            }
        }
        process = null
    }

    private fun readFrame(
        reader: java.io.BufferedReader,
        timeoutSeconds: Long = 60,
    ): JsonObject? {
        val deadline = System.currentTimeMillis() + timeoutSeconds * 1000
        while (System.currentTimeMillis() < deadline) {
            if (!reader.ready()) {
                if (process?.isAlive != true) return null
                Thread.sleep(50)
                continue
            }
            val line = reader.readLine() ?: return null
            // The worker's stdout also carries Forge's own chatter
            // ("Read cards: 33980 files"), so a line that is not a
            // frame is skipped rather than treated as a malformed
            // answer.
            if (!line.trimStart().startsWith("{")) continue
            val frame = runCatching { json.parseToJsonElement(line) as JsonObject }.getOrNull() ?: continue
            record.fromWorker(line.trim())
            return frame
        }
        return null
    }
}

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
private fun stderrTarget(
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

/** §6.100 — forward an answer the server authorised. */
fun MatchWorker.answer(
    decisionId: Long,
    seat: Int,
    stateVersion: Long,
    actionId: String?,
): Boolean = forward(decisionResponseFrame(decisionId, seat, stateVersion, actionId), "an answer")

/** Spec 0047 — somebody is watching (or nobody now): the public view on or off. */
fun MatchWorker.watched(on: Boolean): Boolean = forward(watchedFrame(on), "watching")

/** §7.55 — forward a concession the server authorised. Forge ends the game. */
fun MatchWorker.concede(seat: Int): Boolean = forward(concedeFrame(seat), "a concession")

/** Spec 0088 (Q3 C) — a player's report window closed, up to [upTo], for their seat. */
fun MatchWorker.reportsClosed(
    seat: Int,
    upTo: Long,
): Boolean = forward(reportsClosedFrame(seat, upTo), "a closed report")

/** P6-AG — ask the worker what matches; the reply is a [WorkerEvent.Options]. */
fun MatchWorker.search(
    decisionId: Long,
    seat: Int,
    query: String,
): Boolean = forward(decisionSearchFrame(decisionId, seat, query), "a search")
