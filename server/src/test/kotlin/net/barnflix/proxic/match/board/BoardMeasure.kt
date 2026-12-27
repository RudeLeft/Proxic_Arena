package net.barnflix.proxic.match.board

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.match.launch.Match
import net.barnflix.proxic.match.launch.MatchParticipant
import net.barnflix.proxic.match.launch.MatchStatus
import net.barnflix.proxic.match.live.DecisionAnnouncer
import net.barnflix.proxic.match.live.LiveMatch
import net.barnflix.proxic.match.live.MatchDecisions
import net.barnflix.proxic.match.records.GameNumbers
import net.barnflix.proxic.match.worker.MatchWorker
import net.barnflix.proxic.match.worker.WorkerEvent
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.condition.EnabledIfSystemProperty
import java.io.File
import java.util.UUID
import kotlin.test.Test

/**
 * Spec 0136 (F-0136-E) -- the server's time per board, on the pump thread,
 * over Mechanics Lab traces: each trace's boards (both seats, and the
 * public view when the trace has one) replayed through
 * [MatchDecisions.handle], as the worker's frames reach it in a game
 * (pictures added, the message stamped and kept for a resume, delivered).
 * The delivery here writes the message as text, standing in for the hub's
 * encoding; the network is not in it. Not a check (it asserts nothing); run
 * on purpose, with a folder of Lab traces:
 *
 *     ./gradlew :server:test --tests '*BoardMeasure*' -PmeasureBoards=<traces folder>
 *
 * Every number is the median of [REPEAT] replays of the whole game after
 * [WARM] warm-up replays, in microseconds per board; printed as
 * `BOARD-MEASURE` lines. Phase 11's own per-board figure (P11-D1, "Arena
 * Server CPU per board", about 1.9-2.2 ms) is the whole server's CPU in a
 * real game divided by boards; this isolates the part spec 0136 changes.
 */
@EnabledIfSystemProperty(named = "proxic.measure.boards", matches = ".+")
class BoardMeasure {
    @Test
    fun `the server's time per board, over Lab traces`() {
        val folder = File(System.getProperty("proxic.measure.boards"))
        println("BOARD-MEASURE trace | boards | handle() us/board median | p90 of replays | tally us/board")
        folder
            .listFiles { file -> file.name.endsWith(".jsonl") }
            .orEmpty()
            .sortedBy { it.name }
            .forEach { measure(it) }
    }

    private fun measure(trace: File) {
        val boards =
            trace.useLines { lines ->
                lines
                    .map { Json.parseToJsonElement(it).jsonObject["frame"]!!.jsonObject }
                    .filter { it["type"]?.jsonPrimitive?.content == "MATCH_SNAPSHOT" }
                    .map { WorkerEvent.Snapshot(it["seat"]!!.jsonPrimitive.content.toInt(), it["state"]!!.jsonObject) }
                    .toList()
            }
        if (boards.isEmpty()) return
        val decisions = MatchDecisions(TEXT)
        val perBoard =
            (1..WARM + REPEAT)
                .map {
                    val live = LiveMatch(match(), worker = NO_WORKER) { _, _, _, _ -> true }
                    val start = System.nanoTime()
                    for (board in boards) decisions.handle(live, board)
                    (System.nanoTime() - start) / NANOS_PER_MICRO / boards.size
                }.drop(WARM)
                .sorted()
        println(
            "BOARD-MEASURE ${trace.nameWithoutExtension} | ${boards.size} | " +
                "${"%.1f".format(
                    perBoard[perBoard.size / 2],
                )} | ${"%.1f".format(perBoard[perBoard.size * 9 / 10])} | " +
                tally(boards),
        )
    }

    /** The tally alone ([GameNumbers]), per board of the stream it reads (spec 0136). */
    private fun tally(boards: List<WorkerEvent.Snapshot>): String {
        val read = boards.filter { it.seat == 1 }
        val perBoard =
            (1..WARM + REPEAT)
                .map {
                    val numbers = GameNumbers(1)
                    val start = System.nanoTime()
                    for (board in read) numbers.board(board.seat, board.state)
                    sink = numbers.rows().size
                    (System.nanoTime() - start) / NANOS_PER_MICRO / read.size
                }.drop(WARM)
                .sorted()
        return "%.2f".format(perBoard[perBoard.size / 2])
    }

    private fun match() =
        Match(
            matchId = UUID.randomUUID(),
            setupId = UUID.randomUUID(),
            roomId = UUID.randomUUID(),
            status = MatchStatus.RUNNING,
            presetId = "OPEN_FORMAT_1V1",
            participants =
                listOf(
                    MatchParticipant(UUID.randomUUID(), 1, UUID.randomUUID(), "One", "Alice"),
                    MatchParticipant(UUID.randomUUID(), 2, UUID.randomUUID(), "Two", "Bob"),
                ),
        )

    private companion object {
        const val WARM = 5
        const val REPEAT = 15
        const val NANOS_PER_MICRO = 1000.0

        /** Delivery written as text: the hub's encoding, without a socket. */
        val TEXT =
            object : DecisionAnnouncer by DecisionAnnouncer.NONE {
                override suspend fun deliver(
                    matchId: UUID,
                    userId: UUID,
                    message: JsonObject,
                ) {
                    sink = message.toString().length
                }

                override suspend fun spectate(
                    matchId: UUID,
                    message: JsonObject,
                ) {
                    sink = message.toString().length
                }
            }

        @Volatile
        var sink = 0

        /** Never started: the replay only routes boards. */
        val NO_WORKER =
            MatchWorker(
                ServerConfig(
                    host = "0.0.0.0",
                    port = 0,
                    databaseUrl = null,
                    forgeWorkerJar = null,
                    dataRoot = "build/test-board-measure",
                ),
                UUID.randomUUID(),
            )
    }
}
