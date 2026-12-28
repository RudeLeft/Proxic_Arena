package net.barnflix.proxic.deck.print

import java.awt.image.BufferedImage
import java.io.File
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import javax.imageio.ImageIO
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * Spec 0279 -- the print jobs, with Scryfall stood in for by the test (no
 * test touches Scryfall): the Windows app's service tests, ported. Each exact
 * printing's picture is fetched once, a kept one is used again, a broken kept
 * one is replaced, one older than Scryfall's date is fetched again (PRN-006),
 * a picture that never reads as a PNG is tried twice and its card named and
 * left out; one job per player; Cancel mid-way leaves no PDF, no partial
 * file (PRN-003, PRN-008).
 */
class ProxyPrintsTest {
    private val temp = File("build/test-proxy-prints/" + UUID.randomUUID())
    private val asked = java.util.concurrent.CopyOnWriteArrayList<String>()
    private var gate: CountDownLatch? = null
    private val entered = CountDownLatch(1)

    /** Done after a picture is written, given how many were asked for so far. */
    private var written: (Int) -> Unit = {}

    /** The stand-in Scryfall: a drawn PNG for every address, nonsense for one with "bad" in it. */
    private val prints =
        ProxyPrints(temp) { url, into ->
            val nth = synchronized(asked) { asked.apply { add(url) }.size }
            if ("memory" in url) throw OutOfMemoryError("a picture too large")
            gate?.let {
                entered.countDown()
                it.await()
            }
            into.parentFile.mkdirs()
            if ("bad" in url) {
                into.writeText("not a png")
            } else {
                ImageIO.write(BufferedImage(25, 35, BufferedImage.TYPE_INT_ARGB), "png", into)
            }
            written(nth)
        }

    @AfterTest
    fun stop() {
        gate?.countDown()
        prints.close()
        temp.deleteRecursively()
    }

    private val rude = UUID.randomUUID()
    private val pat = UUID.randomUUID()

    private fun face(
        name: String,
        url: String = "https://cards.test/$name.png",
        face: Int = 0,
        id: UUID = UUID.nameUUIDFromBytes(name.toByteArray()),
    ) = PrintFace(id, face, url, name)

    private fun layoutOf(cards: Int) =
        SheetLayout(true, true, true, ProxySheet.layout(cards, 0, emptyList(), true, true, true).pages, emptyList())

    private fun finished(
        owner: UUID,
        id: String,
    ): PrintJobView {
        val deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(20)
        while (System.nanoTime() < deadline) {
            val view = prints.view(owner, UUID.fromString(id))!!
            if (view.stage !in setOf(ProxyPrints.PICTURES_STAGE, ProxyPrints.LAYOUT_STAGE)) return view
            Thread.sleep(10)
        }
        error("the job did not finish")
    }

    @Test
    fun `each exact printing is fetched once, both faces of a two-faced card, kept pictures used again`() {
        val shared = UUID.randomUUID()
        val proxies =
            List(8) { face("Shared A", id = shared) } +
                List(2) { face("Shared B") } +
                List(2) {
                    listOf(
                        face("Two Sides", "https://cards.test/front.png"),
                        face(
                            "Reverse",
                            "https://cards.test/back.png",
                            face = 1,
                            id = UUID.nameUUIDFromBytes("Two Sides".toByteArray()),
                        ),
                    )
                }.flatten()
        // The pictures wait until the start has been read: they come at once here, and a busy machine
        // could be placing the 14 cards by then (CI run 51839974937).
        val pictures = CountDownLatch(1).also { gate = it }
        val started = prints.start(rude, "Snapshot Deck", proxies, layoutOf(proxies.size))!!
        assertEquals(4, started.total, "the pictures to get, from the start")
        pictures.countDown()
        val done = finished(rude, started.jobId)
        assertEquals(ProxyPrints.READY, done.stage)
        assertEquals(4, done.pictures)
        assertEquals(14, done.cards)
        assertEquals(2, done.pages)
        assertEquals(
            listOf(
                "https://cards.test/Shared A.png",
                "https://cards.test/Shared B.png",
                "https://cards.test/front.png",
                "https://cards.test/back.png",
            ),
            asked,
        )
        assertEquals("Snapshot Deck proxies.pdf", done.fileName)
        val (pdf, name) = prints.pdf(rude, UUID.fromString(started.jobId))!!
        assertTrue(pdf.readBytes().copyOf(5).contentEquals("%PDF-".toByteArray()))
        assertEquals("Snapshot Deck proxies.pdf", name)
        assertEquals(2, Sheet.read(pdf).pages.size)
        assertNull(prints.pdf(pat, UUID.fromString(started.jobId)), "another player's PDF is not theirs")

        // Again: every picture is kept, nothing fetched.
        asked.clear()
        assertEquals(
            ProxyPrints.READY,
            finished(rude, prints.start(rude, "Snapshot Deck", proxies, layoutOf(14))!!.jobId).stage,
        )
        assertEquals(emptyList(), asked)
        assertTrue(File(temp, "print-png").list()!!.none { it.endsWith(".download") })
    }

    @Test
    fun `a broken kept picture is replaced, and one older than Scryfall's date is fetched again`() {
        val broken = face("Broken")
        File(temp, "print-png").mkdirs()
        File(temp, "print-png/${broken.printingId}-0.png").writeText("not a png")
        val stale = face("Stale", "https://cards.test/stale.png?1900000000")
        val kept = File(temp, "print-png/${stale.printingId}-0.png")
        ImageIO.write(BufferedImage(25, 35, BufferedImage.TYPE_INT_RGB), "png", kept)
        kept.setLastModified(1_800_000_000_000L)
        val fresh = face("Fresh", "https://cards.test/fresh.png?1700000000")
        ImageIO.write(
            BufferedImage(25, 35, BufferedImage.TYPE_INT_RGB),
            "png",
            File(temp, "print-png/${fresh.printingId}-0.png"),
        )

        val job = prints.start(rude, "Deck", listOf(broken, stale, fresh), layoutOf(3))!!
        assertEquals(ProxyPrints.READY, finished(rude, job.jobId).stage)
        assertEquals(listOf(broken.png, stale.png), asked, "the fresh one is kept")
        assertTrue(ProxyPrints.readable(File(temp, "print-png/${broken.printingId}-0.png")))
    }

    @Test
    fun `a picture that never reads as a PNG is tried twice, then its card is named and left out`() {
        val job =
            prints.start(
                rude,
                "Deck",
                listOf(face("Good"), face("Mogg Fanatic", "https://cards.test/bad.png")),
                layoutOf(2),
            )!!
        val done = finished(rude, job.jobId)
        assertEquals(ProxyPrints.READY, done.stage)
        assertEquals(listOf("Mogg Fanatic"), done.notFetched)
        assertEquals(2, asked.count { "bad" in it })
        assertEquals(
            1,
            Sheet
                .read(prints.pdf(rude, UUID.fromString(job.jobId))!!.first)
                .pages
                .single()
                .borders.size,
        )
    }

    @Test
    fun `one job per player at a time, and Cancel mid-way leaves no PDF and no partial file`() {
        gate = CountDownLatch(1)
        val job = prints.start(rude, "Deck", listOf(face("Slow"), face("Next")), layoutOf(2))!!
        assertTrue(entered.await(10, TimeUnit.SECONDS))
        assertNull(prints.start(rude, "Deck", listOf(face("Other")), layoutOf(1)), "their first job is still running")
        val pats = prints.start(pat, "Deck", listOf(face("Pat's")), layoutOf(1))
        assertNotNull(pats, "another player's job runs beside it")
        assertEquals(ProxyPrints.PICTURES_STAGE, prints.view(rude, UUID.fromString(job.jobId))!!.stage)
        assertTrue(prints.cancel(rude, UUID.fromString(job.jobId)))
        gate!!.countDown()
        assertEquals(ProxyPrints.CANCELLED, finished(rude, job.jobId).stage)
        finished(pat, pats.jobId) // Pat's own picture may be half-fetched until then
        assertNull(prints.pdf(rude, UUID.fromString(job.jobId)))
        assertTrue(
            File(temp, "print-pdf").list().orEmpty().none { it.startsWith(job.jobId) },
            "no PDF, whole or partial",
        )
        // A cancel before any picture was fetched leaves no folder at all: none half-fetched either.
        assertTrue(
            File(temp, "print-png").list().orEmpty().none { it.endsWith(".download") },
            "no half-fetched picture",
        )
        // After a cancel, a new job starts.
        gate = null
        assertNotNull(prints.start(rude, "Deck", listOf(face("Next")), layoutOf(1)))
    }

    @Test
    fun `a job cancelled while it still waits its turn ends, and the player can start another`() {
        gate = CountDownLatch(1)
        // Two at once for the whole server: these hold both places.
        val busy =
            listOf(pat, UUID.randomUUID()).map { player ->
                player to prints.start(player, "Deck", listOf(face("Slow")), layoutOf(1))!!
            }
        val waiting = prints.start(rude, "Deck", listOf(face("Next")), layoutOf(1))!!
        assertTrue(prints.cancel(rude, UUID.fromString(waiting.jobId)))
        assertEquals(ProxyPrints.CANCELLED, prints.view(rude, UUID.fromString(waiting.jobId))!!.stage)
        val next = prints.start(rude, "Deck", listOf(face("Next")), layoutOf(1))
        assertNotNull(next, "their cancelled job is not in the way")
        gate!!.countDown()
        busy.forEach { (owner, job) -> assertEquals(ProxyPrints.READY, finished(owner, job.jobId).stage) }
        assertEquals(ProxyPrints.READY, finished(rude, next.jobId).stage)
        assertEquals(1, asked.count { "Next" in it }, "the cancelled one never began")
    }

    @Test
    fun `a job that runs out of memory ends as failed`() {
        val job = prints.start(rude, "Deck", listOf(face("memory")), layoutOf(1))!!
        val ended = finished(rude, job.jobId)
        assertEquals(ProxyPrints.FAILED, ended.stage)
        assertEquals("The PDF could not be made. Try again.", ended.problem)
    }

    @Test
    fun `two jobs fetching the same printing at once both have it`() {
        val patDone = CountDownLatch(1)
        val rudeWrote = CountDownLatch(1)
        written = { nth ->
            if (nth == 1) {
                rudeWrote.countDown()
                patDone.await()
            }
        }
        val first = prints.start(rude, "Deck", listOf(face("Shared")), layoutOf(1))!!
        assertTrue(rudeWrote.await(10, TimeUnit.SECONDS))
        val second = prints.start(pat, "Deck", listOf(face("Shared")), layoutOf(1))!!
        assertEquals(ProxyPrints.READY, finished(pat, second.jobId).stage)
        patDone.countDown()
        assertEquals(ProxyPrints.READY, finished(rude, first.jobId).stage)
        assertEquals(2, asked.size, "each fetched it once: neither took the other's file away")
    }

    @Test
    fun `a new PDF takes the place of the player's last one`() {
        val first = prints.start(rude, "Deck", listOf(face("One")), layoutOf(1))!!
        assertEquals(ProxyPrints.READY, finished(rude, first.jobId).stage)
        val second = prints.start(rude, "Deck", listOf(face("Two")), layoutOf(1))!!
        assertEquals(ProxyPrints.READY, finished(rude, second.jobId).stage)
        assertEquals(listOf("${second.jobId}.pdf"), File(temp, "print-pdf").list()!!.toList())
    }
}
