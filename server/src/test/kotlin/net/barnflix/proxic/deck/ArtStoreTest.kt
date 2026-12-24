package net.barnflix.proxic.deck

import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.CyclicBarrier
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertIs

/**
 * A picture's size is read from its header before it is decoded —
 * 2026-10-22 review.
 *
 * A picture of one colour compresses about a thousand to one, so a file
 * far under the byte limit can claim 40,000 x 40,000 and decode to
 * gigabytes. Each hostile case has its negative control: a real card-
 * sized picture still stores.
 */
class ArtStoreTest {
    private val root = File("build/test-art-store").apply { mkdirs() }

    // Spec 0165: WebP only; read by a stand-in where `dwebp` is missing (this PC).
    private val store = ArtStore(root, decoder = StandInWebpDecoder())

    private fun file(name: String) = File(root, name).apply { parentFile.mkdirs() }

    /** A WebP (VP8X) header claiming [width] x [height], and nothing after it (spec 0165; a PNG's IHDR before). */
    private fun headerOnly(
        width: Int,
        height: Int,
    ): File {
        val bytes =
            ByteBuffer
                .allocate(30)
                .order(ByteOrder.LITTLE_ENDIAN)
                .put("RIFF".toByteArray(Charsets.US_ASCII))
                .putInt(22)
                .put("WEBPVP8X".toByteArray(Charsets.US_ASCII))
                .putInt(10)
                .putInt(0)
                .apply {
                    listOf(width - 1, height - 1).forEach {
                        put(it.toByte())
                        put((it shr 8).toByte())
                        put((it shr 16).toByte())
                    }
                }.array()
        return file("claims-${width}x$height.webp").apply { writeBytes(bytes) }
    }

    @Test
    fun `a picture claiming an enormous size is refused before it is decoded`() {
        // Undecodable past its header: had the decoder run first, the
        // answer would be UNDECODABLE_IMAGE, not the size.
        val result = store.store(headerOnly(40_000, 40_000), "Bomb.webp")
        assertIs<ArtResult.Rejected>(result)
        assertEquals("UNREASONABLE_DIMENSIONS", result.code)
    }

    @Test
    fun `a file that is not a WebP is refused as one`() {
        val result = store.store(file("script.webp").apply { writeText("<script>alert(1)</script>") }, "x.webp")
        assertIs<ArtResult.Rejected>(result)
        assertEquals("NOT_A_PICTURE", result.code)
    }

    @Test
    fun `a card-sized picture still stores`() {
        val card = TestWebp.write(file("card.webp"), 745, 1040)
        val result = store.store(card, "Card.webp")
        assertIs<ArtResult.Ok>(result)
        assertEquals(745 to 1040, result.art.width to result.art.height)
    }

    /**
     * F-0241-G (C33) -- one picture sent many times at once: every send
     * stores it. They shared the name of the half-written file, so one could
     * move another's into place, or find its own gone.
     */
    @Test
    fun `the same picture sent many times at once is stored by all of them`() {
        val senders = 8
        val pool = Executors.newFixedThreadPool(senders)
        try {
            repeat(12) { round ->
                val card = TestWebp.write(file("at-once-$round.webp"), 300 + round, 420)
                val together = CyclicBarrier(senders)
                val results =
                    (1..senders)
                        .map {
                            pool.submit<ArtResult> {
                                together.await(20, TimeUnit.SECONDS)
                                store.store(card, "Card.webp")
                            }
                        }.map { it.get(60, TimeUnit.SECONDS) }
                // Spec 0275: seen failing once on CI (51278485028), not reproduced; the
                // failure now names what every sender got.
                results.forEach { assertIs<ArtResult.Ok>(it, "round $round: $results") }
                val sha = (results.first() as ArtResult.Ok).art.sha256
                val kept = store.originalPath(sha)
                assertContentEquals(card.readBytes(), kept.readBytes())
                assertEquals(emptyList(), kept.parentFile.listFiles()!!.filter { it.name.endsWith(".part") })
                kept.delete()
            }
        } finally {
            pool.shutdownNow()
        }
    }
}
