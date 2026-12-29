package net.barnflix.proxic.match.records

import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import net.barnflix.proxic.base.SweptFolder
import net.barnflix.proxic.base.warnCoded
import org.slf4j.Logger
import java.io.File
import java.io.Writer
import java.time.Duration
import java.time.Instant
import java.util.UUID
import java.util.concurrent.atomic.AtomicInteger
import java.util.zip.GZIPOutputStream

// The game record.
//
// Every frame between the server and a match's worker, in order, with the
// milliseconds since the match started: every question to whom with every
// option, every answer and whether it was taken (the worker's
// DECISION_ACCEPTED or its refusal, and the server's own refusals, written
// as notes), every snapshot each seat was sent, Forge's game log (GAME_LOG
// frames) and the timings. The worker's stderr is kept beside this
// (WorkerLaunch.kt).
//
// It holds BOTH players' hidden information, so nothing here is ever sent
// to a player: the only way out is the administrator's download
// (AdminRoutes). It is the production equivalent of the Mechanics Lab
// traces.
//
// One gzip file per match. Each line is flushed as it is written, so a
// match whose server died still has its record up to that moment.

/**
 * Where match records live, and how long they are kept. The
 * engine's own log of a game (match-logs, MatchWorker.kt) goes with it.
 */
class GameRecords(
    private val dataRoot: String,
    /** "a bounded, configurable period" (PROXIC_MATCH_RECORD_DAYS). */
    val keep: Duration = Duration.ofDays(DEFAULT_DAYS),
) {
    val directory = File(dataRoot, RECORDS)

    fun fileFor(matchId: UUID): File = File(directory, "$matchId$RECORD_ENDING")

    /**
     * Records older than [keep], deleted. Returns how many went. Never one
     * of a game being [played], however long it has waited on its players.
     */
    fun sweep(
        now: Instant = Instant.now(),
        played: (UUID) -> Boolean = { false },
    ): Int = deleteOld(RECORDS, RECORD_ENDING, now) { !played(it) }

    /**
     * The owner's choice: the engine's logs older than [keep],
     * deleted. Returns how many went. Never one of a game being [played], nor
     * one whose record is still kept: the two go together, so this runs after
     * [sweep]. A log whose game has no record goes by its own age.
     */
    fun sweepLogs(
        now: Instant = Instant.now(),
        played: (UUID) -> Boolean = { false },
    ): Int = deleteOld(LOGS, LOG_ENDING, now) { !played(it) && !fileFor(it).exists() }

    /** The files in [folder] named `<match id><ending>`, last written before [keep] ago, that [may] go. */
    private fun deleteOld(
        folder: String,
        ending: String,
        now: Instant,
        may: (UUID) -> Boolean,
    ): Int {
        val cutoff = now.minus(keep)
        return SweptFolder(File(dataRoot), folder)
            .entries()
            .filter { file ->
                val match = matchOf(file.fileName.toString(), ending)
                match != null && SweptFolder.isFile(file) && may(match)
            }.count { file -> SweptFolder.lastWritten(file)?.isBefore(cutoff) == true && SweptFolder.delete(file) }
    }

    /** The match a file is named after, or null for a name this server does not write. */
    private fun matchOf(
        name: String,
        ending: String,
    ): UUID? =
        runCatching { UUID.fromString(name.removeSuffix(ending)) }
            .getOrNull()
            ?.takeIf { "$it$ending" == name }

    companion object {
        const val DEFAULT_DAYS = 30L

        /** Under the data folder: the records here, the engine's logs (MatchWorker.kt) there. */
        private const val RECORDS = "match-records"
        const val LOGS = "match-logs"
        private const val RECORD_ENDING = ".jsonl.gz"
        private const val LOG_ENDING = ".log"
    }
}

/** One match's record. Never throws: a record that cannot be written must not stop a game. */
class GameRecord private constructor(
    private val writer: Writer?,
) {
    private val started = System.nanoTime()

    /** A frame the worker sent, exactly as it arrived. */
    fun fromWorker(frameJson: String) = write("worker", frameJson)

    /** A frame the server sent the worker. */
    fun toWorker(frameJson: String) = write("server", frameJson)

    /** Something the server decided without the worker -- a refused answer. */
    fun note(noteJson: String) = write("note", noteJson)

    private val refusals = AtomicInteger()
    private var kept = 0L
    private var full = false

    /**
     * An answer the server refused, which the worker never saw. The first
     * [REFUSALS_KEPT] of a game: a page that sends them without end fills no disk.
     */
    fun refused(
        why: String,
        userId: UUID,
        decisionId: Long,
        actionId: String?,
    ) {
        if (refusals.incrementAndGet() > REFUSALS_KEPT) return
        note(
            buildJsonObject {
                put("refusedAnswer", why)
                put("userId", userId.toString())
                put("decisionId", decisionId)
                put("actionId", actionId?.take(ACTION_ID_KEPT))
            }.toString(),
        )
    }

    @Synchronized
    fun close() {
        runCatching { writer?.close() }
    }

    @Synchronized
    private fun write(
        from: String,
        json: String,
    ) {
        val out = writer ?: return
        val ms = (System.nanoTime() - started) / NANOS_PER_MILLI
        if (full) return
        kept += json.length
        full = kept > MOST_KEPT
        // Its last line says that there is no more, not that nothing more happened.
        val said = if (full) "{\"recordFull\":true}" else json
        runCatching {
            out.write("{\"ms\":$ms,\"from\":\"$from\",\"frame\":$said}\n")
            out.flush()
        }
    }

    companion object {
        private const val NANOS_PER_MILLI = 1_000_000L
        private const val REFUSALS_KEPT = 500

        /** Before it is zipped: many times the longest real game. */
        private const val MOST_KEPT = 2_000_000_000L
        private const val ACTION_ID_KEPT = 200

        /** A record for this match, or one that writes nothing if the file cannot be made. */
        fun open(
            records: GameRecords?,
            matchId: UUID,
            log: Logger,
        ): GameRecord {
            if (records == null) return GameRecord(null)
            val writer =
                runCatching {
                    records.directory.mkdirs()
                    // syncFlush: each flush() reaches the file, so a crash
                    // loses at most the line being written.
                    GZIPOutputStream(records.fileFor(matchId).outputStream(), true).bufferedWriter()
                }.onFailure {
                    log.warnCoded(
                        "RECORD_NOT_WRITTEN",
                        "match $matchId: no game record; it is not being kept",
                        it,
                        match = matchId,
                    )
                }.getOrNull()
            return GameRecord(writer)
        }
    }
}
