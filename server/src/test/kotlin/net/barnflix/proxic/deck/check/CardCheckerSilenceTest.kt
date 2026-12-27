package net.barnflix.proxic.deck.check

import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import net.barnflix.proxic.deck.DeckEntry
import net.barnflix.proxic.start.ServerConfig
import org.slf4j.LoggerFactory
import java.io.File
import java.nio.file.Files
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/**
 * Spec 0126 (item 1) -- a deck check that gets no answer says why, in
 * the log: how long it took, whether the checker exited and with what
 * code or timed out, and the tail of its stderr, bounded.
 *
 * Driven against a real stand-in checker process ([FakeChecker]), so
 * the exit code, the timing and the stderr pipe are the real ones.
 */
class CardCheckerSilenceTest {
    private val dir = Files.createTempDirectory("card-checker-silence").toFile()
    private val jar = File(dir, "worker.jar").apply { writeText("not a real jar; the fake command ignores it") }
    private val state = File(dir, "starts")
    private val appender = ListAppender<ILoggingEvent>()
    private val logger = LoggerFactory.getLogger(CardResolver::class.java) as Logger

    @BeforeTest
    fun watch() {
        appender.start()
        logger.addAppender(appender)
    }

    @AfterTest
    fun unwatch() {
        logger.detachAppender(appender)
        dir.deleteRecursively()
    }

    private fun resolver(script: String) =
        CardResolver(
            ServerConfig("0.0.0.0", 0, null, jar.path, "build/test-data"),
            fakeChecker(state, script),
        )

    private val deck = listOf(DeckEntry(4, "Lightning Bolt", null, null, "4 Lightning Bolt", 1))

    private fun silences() = appender.list.map { it.formattedMessage }.filter { it.startsWith(SILENT) }

    @Test
    fun `a checker that dies is logged with its exit code, duration and stderr tail`() {
        val built = resolver("exit").buildDeck(deck)

        assertFalse(built.checked)
        val line = silences().single()
        assertTrue(line.contains("request=BUILD_DECK"), line)
        assertTrue(line.contains("step=WORKER_READY"), line)
        assertTrue(Regex("after=\\d+ms").containsMatchIn(line), line)
        assertTrue(line.contains("exited with code 3"), line)
        assertTrue(
            line.contains("stderr tail: fake checker: loading cards | fake checker: out of memory, giving up"),
            line,
        )
    }

    @Test
    fun `a checker that stays silent is logged as timed out, still running`() {
        val built = resolver("hang").buildDeck(deck, timeoutSeconds = 1)

        assertFalse(built.checked)
        val line = silences().single()
        assertTrue(line.contains("step=reply"), line)
        assertTrue(line.contains("still running after 1s (timed out)"), line)
        assertTrue(line.contains("stderr tail: (none)"), line)
    }

    @Test
    fun `a checker slow to start has only what is left of the time to answer`() {
        assertFalse(resolver("slow").buildDeck(deck, timeoutSeconds = 3).checked)
        val after = Regex("after=(\\d+)ms").find(silences().single())!!.groupValues[1].toInt()
        assertTrue(after < 4_500, "three seconds for the whole exchange, not three a step: $after ms")
    }

    @Test
    fun `a checker that begins a line and never ends it is given up on time`() {
        assertFalse(resolver("half").buildDeck(deck, timeoutSeconds = 3).checked)
        val line = silences().single()
        assertTrue(line.contains("step=reply") && line.contains("still running after 3s"), line)
    }

    /** F-0241-F (C5) -- a deck import asks its own way, and its silent checker used to say nothing. */
    @Test
    fun `a checker that dies while a deck is imported is logged the same`() {
        val cards = resolver("exit").resolve(deck)

        assertEquals(CardResolution.Status.UNAVAILABLE, cards.single().status)
        assertEquals(2, silences().size, "asked once more, and only once")
        val line = silences().first()
        assertTrue(line.contains("request=RESOLVE_CARDS"), line)
        assertTrue(line.contains("exited with code 3"), line)
        assertTrue(line.contains("out of memory, giving up"), line)
    }

    @Test
    fun `0248 a deck import whose checker crashed is asked once more, and the deck comes in`() {
        val cards = resolver("crash,words").resolve(deck)

        assertEquals(CardResolution.Status.RESOLVED, cards.single().status)
        assertEquals("2", state.readText())
        assertTrue(silences().single().contains("step=unreadable reply"), "${silences()}")
    }

    @Test
    fun `0248 a checker silent to the end of its time is not asked again`() {
        val cards = resolver("hang,words").resolve(deck, timeoutSeconds = 2)

        assertEquals(CardResolution.Status.UNAVAILABLE, cards.single().status)
        assertEquals("1", state.readText())
    }

    @Test
    fun `a wrong answer to a deck import names what came`() {
        resolver("built").resolve(deck)
        val said = appender.list.map { it.formattedMessage }
        assertTrue(said.any { it.contains("reply type DECK_BUILT") }, "$said")
    }

    @Test
    fun `only the last few KB of stderr are kept`() {
        resolver("loud").buildDeck(deck)

        val line = silences().single()
        val tail = line.substringAfter("stderr tail: ")
        assertTrue(tail.endsWith("fake checker: last words"), tail.takeLast(200))
        assertFalse(tail.contains("noise line 0 "), "the head of ~100 KB is not kept")
        // The bytes kept are bounded; " | " in place of each line break adds a little.
        assertTrue(tail.length <= STDERR_TAIL_BYTES * 11 / 10, "tail is ${tail.length} characters")
        assertTrue(line.contains("exited with code 4"), line.take(300))
    }

    @Test
    fun `a checker that answers logs no silence`() {
        val built = resolver("built").buildDeck(deck)

        assertTrue(built.checked)
        assertEquals(emptyList(), silences())
    }

    private companion object {
        const val SILENT = "card checker gave no answer"
    }
}
