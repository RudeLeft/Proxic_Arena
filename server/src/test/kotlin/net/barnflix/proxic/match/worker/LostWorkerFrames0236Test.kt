package net.barnflix.proxic.match.worker

import net.barnflix.proxic.deck.DeckEntry
import net.barnflix.proxic.start.BuildInfo
import net.barnflix.proxic.start.ServerConfig
import java.io.File
import java.nio.file.Files
import java.util.UUID
import java.util.concurrent.CopyOnWriteArrayList
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertTrue

/**
 * Spec 0236 (STUB-002) -- a message from the game that can't be read is never
 * lost in silence. The game waits on an answer to the question it asked; if the
 * server never understood the question, nobody is asked, and the game stands
 * still for good. So a lost question or a lost result ends the match as failed.
 *
 * A real process ([ImpostorWorker]) and the real pump.
 */
class LostWorkerFrames0236Test {
    private val scratch = Files.createTempDirectory("proxic-lost").toFile()
    private val workers = mutableListOf<MatchWorker>()
    private val events = CopyOnWriteArrayList<WorkerEvent>()

    @AfterTest
    fun cleanUp() {
        workers.forEach { it.stop() }
        scratch.deleteRecursively()
    }

    private val v = BuildInfo.PROTOCOL_VERSION
    private val greeting =
        "{\"protocolVersion\":$v,\"type\":\"WORKER_READY\",\"forgeCommit\":\"${BuildInfo.FORGE_COMMIT}\"}"
    private val started = "{\"protocolVersion\":$v,\"type\":\"GAME_STARTED\",\"turn\":1}"

    /** A question with no seat to ask: the game would wait for ever. */
    @Test
    fun `a question that cannot be read fails the game`() {
        play("{\"protocolVersion\":$v,\"type\":\"DECISION_REQUEST\",\"decisionId\":7,\"kind\":\"confirmTrigger\"}")
        assertFailed()
    }

    @Test
    fun `a question cut short on the wire fails the game`() {
        play("{\"protocolVersion\":$v,\"type\":\"DECISION_REQUEST\",\"decisionId\":7,\"actedFor")
        assertFailed()
    }

    @Test
    fun `a result that cannot be read fails the game`() {
        play("{\"protocolVersion\":$v,\"type\":\"GAME_ENDED\",\"turn\":4}")
        assertFailed()
    }

    /**
     * Nothing waits on these: the game goes on. Spec 0260 item 7 (C-31): a
     * readable frame comes last, and frames are read in order, so once its
     * event is here the three before it were read: no sleep decides it.
     */
    @Test
    fun `a lost board or search does not end the game`() {
        play(
            "{\"protocolVersion\":$v,\"type\":\"MATCH_SNAPSHOT\",\"seat\":1}",
            "{\"protocolVersion\":$v,\"type\":\"DECISION_OPTIONS\",\"decisionId\":7}",
            "{\"protocolVersion\":$v,\"type\":\"DECISION_ACCEPTED\"}",
            "{\"protocolVersion\":$v,\"type\":\"DECISION_ACCEPTED\",\"decisionId\":8}",
        )
        awaitAnEvent()
        assertEquals(listOf<WorkerEvent>(WorkerEvent.Answered(8)), events.toList())
    }

    private fun assertFailed() {
        awaitAnEvent()
        assertEquals(GameOutcome.FAILED, assertIs<WorkerEvent.Ended>(events.single()).outcome.kind)
    }

    /** The first event; [WAIT] only bounds a test that would otherwise hang. */
    private fun awaitAnEvent() {
        val until = System.currentTimeMillis() + WAIT
        while (events.isEmpty() && System.currentTimeMillis() < until) Thread.sleep(20)
        assertTrue(events.isNotEmpty(), "the message was lost: nobody was told, and the game waits for ever")
    }

    private fun play(vararg frames: String) {
        val jar = ImpostorWorker.jar(scratch, greeting, listOf(started) + frames, pauseMillis = 100)
        val config =
            ServerConfig(
                host = "0.0.0.0",
                port = 0,
                databaseUrl = null,
                forgeWorkerJar = jar.path,
                dataRoot = File(scratch, "data").path,
                forgeResRoot = File(scratch, "heard-${UUID.randomUUID()}.txt").path,
            )
        val worker = MatchWorker(config, UUID.randomUUID()) { events += it }
        workers += worker
        assertIs<WorkerStart.Running>(
            worker.start(
                listOf(WorkerSeat("Alice", 1, listOf(DeckEntry(60, "Mountain", null, null, "60 Mountain", 1)))),
            ),
        )
    }

    private companion object {
        const val WAIT = 30_000L
    }
}
