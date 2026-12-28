package net.barnflix.proxic.deck.pictures

import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.slf4j.LoggerFactory
import java.awt.Color
import java.awt.image.BufferedImage
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.file.Files
import java.util.concurrent.TimeUnit
import javax.imageio.ImageIO
import kotlin.random.Random
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * Spec 0121 -- card pictures as WebP at quality 80: the table's copy
 * (F-0121-A), and what happens with no encoder (F-0121-B).
 *
 * Spec 0165 (step 2 of spec 0161): every original is a WebP and its own
 * close-up, so the close-up copy, the JPEG copies kept for a missing encoder,
 * the serving order through older copies and the one-time pass (F-0121-C) are
 * gone with the code they tested. The originals are [TestWebp]'s, read by a
 * stand-in decoder.
 *
 * Most of it runs with a stand-in encoder (this PC has no `cwebp`; the owner
 * decides whether to install it), which writes a WebP header of the size it
 * was given and keeps the pixels it was handed. The tests that need the real
 * `cwebp` run in CI (the server-tests job installs Ubuntu's `webp`) and skip
 * here; CI fails a skip it does not expect (ci/tests/check-skips.sh).
 */
class WebpPicturesTest {
    private val dir = Files.createTempDirectory("webp").toFile()
    private val logs = ListAppender<ILoggingEvent>().also { it.start() }

    init {
        (LoggerFactory.getLogger(ArtStore::class.java) as Logger).addAppender(logs)
    }

    @AfterTest
    fun tidy() {
        (LoggerFactory.getLogger(ArtStore::class.java) as Logger).detachAppender(logs)
        dir.deleteRecursively()
    }

    /** Writes a real WebP header (VP8X) of the size it is handed, and keeps the pixels. */
    private class StandIn : WebpEncoder {
        val handed = mutableListOf<BufferedImage>()

        override fun encode(
            image: BufferedImage,
            target: File,
        ) {
            handed += image
            target.parentFile.mkdirs()
            val header =
                ByteBuffer.allocate(HEADER).order(ByteOrder.LITTLE_ENDIAN).apply {
                    put("RIFF".toByteArray())
                    putInt(HEADER - 8)
                    put("WEBPVP8X".toByteArray())
                    putInt(10)
                    putInt(0)
                    put24(image.width - 1)
                    put24(image.height - 1)
                }
            target.writeBytes(header.array())
        }

        private fun ByteBuffer.put24(value: Int) {
            put(value.toByte())
            put((value shr 8).toByte())
            put((value shr 16).toByte())
        }

        companion object {
            const val HEADER = 30
        }
    }

    private val broken = WebpEncoder { _, _ -> error("the encoder fell over") }

    /** A card-shaped scan: noisy art, a red border, see-through corners. */
    private fun scan(
        width: Int = 744,
        height: Int = 1040,
        art: Int = 90,
    ): BufferedImage {
        val image = BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB)
        val random = Random(width + art)
        for (y in 0 until height) {
            for (x in 0 until width) {
                val border = x < 30 || y < 30 || x >= width - 30 || y >= height - 30
                val rgb = if (border) Color(160, 20, 20).rgb else Color(random.nextInt(256), art, 140).rgb
                image.setRGB(x, y, rgb)
            }
        }
        for (y in 0 until 12) for (x in 0 until 12) image.setRGB(x, y, 0)
        return image
    }

    /** A WebP original of this size, [weight] bytes (heavier than any stand-in copy). */
    private fun original(
        name: String,
        width: Int = 744,
        height: Int = 1040,
        weight: Int = 200_000,
    ) = File(dir, name).also {
        val picture = TestWebp.solid(width, height, 0xa01414)
        it.writeBytes(picture + ByteArray(maxOf(0, weight - picture.size)))
    }

    private fun store(
        root: String,
        encoder: WebpEncoder,
    ) = ArtStore(File(dir, root), encoder, StandInWebpDecoder())

    // --- F-0121-A: the table's copy -------------------------------------------

    @Test
    fun `F-0121-A a card picture and an art crop each get a 384-wide table WebP, the original their close-up`() {
        val encoder = StandIn()
        val store = store("data", encoder)
        for ((source, member) in listOf(
            original("card.webp") to "real_cards/card.webp",
            original("crop.webp", 626, 457) to "art_crops/crop.webp",
        )) {
            val before = source.readBytes()
            val sha = assertIs<ArtResult.Ok>(store.store(source, member)).art.sha256
            val original = store.originalPath(sha)

            val table = assertNotNull(store.fileFor(sha, closeUp = false))
            assertEquals(store.copies.table(sha), table, "${source.name}: the table's WebP is served")
            assertEquals(384, webpSize(table)!!.first, "${source.name}: 384 wide")
            assertEquals(original, store.fileFor(sha, closeUp = true), "${source.name}: the original is the close-up")
            assertTrue(original.readBytes().contentEquals(before), "${source.name}: the original is kept as it came")
            assertFalse(store.needsCopies(original), "${source.name}: done")
        }
        assertEquals(listOf(384, 384), encoder.handed.map { it.width }, "the table copies, nothing else")
        assertEquals(BufferedImage.TYPE_INT_RGB, encoder.handed.first().type, "opaque pixels go to the encoder")
        assertTrue(File(dir, "data/art").walkTopDown().filter { it.isFile }.all { it.extension == "webp" })
    }

    @Test
    fun `F-0121-A a narrow picture's table copy keeps its width, and a copy no lighter is not kept`() {
        val store = store("data", StandIn())
        val small = original("small.webp", 300, 220)
        val sha = assertIs<ArtResult.Ok>(store.store(small, "art_crops/small.webp")).art.sha256
        assertEquals(300, webpSize(store.fileFor(sha, closeUp = false)!!)!!.first)

        // An encoder whose answer is heavier than the original: not kept, and not tried again.
        var asked = 0
        val heavy =
            WebpEncoder { _, target ->
                asked++
                target.parentFile.mkdirs()
                target.writeBytes(ByteArray(5_000_000))
            }
        val heavyStore = store("heavy", heavy)
        val heavySource = original("h.webp")
        val heavySha = assertIs<ArtResult.Ok>(heavyStore.store(heavySource, "real_cards/h.webp")).art.sha256
        val heavyOriginal = heavyStore.originalPath(heavySha)
        assertEquals(heavyOriginal, heavyStore.fileFor(heavySha, closeUp = false), "the original serves")
        assertFalse(heavyStore.needsCopies(heavyOriginal), "tried, and marked")
        assertEquals(1, asked)
        heavyStore.store(heavySource, "real_cards/h.webp")
        assertEquals(1, asked, "stored again: not encoded again")
    }

    // --- F-0121-B: no encoder -------------------------------------------------

    @Test
    fun `F-0121-B a failing encoder leaves the import accepted, the original served, and says so`() {
        val store = store("data", broken)
        val sha = assertIs<ArtResult.Ok>(store.store(original("card.webp"), "real_cards/card.webp")).art.sha256
        assertEquals(store.originalPath(sha), store.fileFor(sha, closeUp = false), "the original, at the table too")
        assertTrue(store.needsCopies(store.originalPath(sha)), "the copy is still owed")
        val warned =
            logs.list.filter {
                it.formattedMessage.contains("table copy of picture $sha was not made (the encoder fell over)")
            }
        assertEquals(1, warned.size, logs.list.joinToString { it.formattedMessage })
        assertTrue(File(dir, "data/art").walkTopDown().none { it.name.endsWith(".part") })
        assertFalse(File(dir, "data/art/display").walkTopDown().any { it.isFile }, "no copy left behind")
    }

    @Test
    fun `F-0121-B a missing cwebp is found once and logged, and every picture is served as sent`() {
        val absent = CwebpEncoder(command = "proxic-no-such-cwebp-${System.nanoTime()}")
        assertFalse(absent.available)
        val store = store("data", absent)
        val sha = assertIs<ArtResult.Ok>(store.store(original("card.webp"), "real_cards/card.webp")).art.sha256
        assertEquals(store.originalPath(sha), store.fileFor(sha, closeUp = false))
        assertEquals(store.originalPath(sha), store.fileFor(sha, closeUp = true))
        assertNull(store.fileFor("0".repeat(64), closeUp = false), "nothing for an unknown picture")
    }

    // --- the real encoder (CI and the Docker stacks) -------------------------

    /**
     * Amended by spec 0161 and 0165: the original is the WebP as sent, its own
     * close-up; the table's copy is WebP at 80, method 4, no metadata. (Was:
     * "the real cwebp writes decodable WebP at quality 80, method 4, with no
     * metadata", the close-up a copy, and a PNG or JPEG original.)
     */
    @Test
    fun `F-0121-A the real cwebp writes the table copy at quality 80, method 4, no metadata`() {
        val real = CwebpEncoder.shared
        assumeTrue(
            real.available && DwebpDecoder.shared.available,
            "SKIPPED: cwebp is not installed here (CI's server-tests job installs it)",
        )
        val sent = File(dir, "sent.webp").also { real.encode(ZoomCopy.opaque(scan(), 744), it) }
        val store = ArtStore(File(dir, "data"), real)
        val sha = assertIs<ArtResult.Ok>(store.store(sent, "real_cards/sent.webp")).art.sha256
        val table = store.fileFor(sha, closeUp = false)!!
        val closeUp = store.fileFor(sha, closeUp = true)!!
        assertEquals(store.originalPath(sha), closeUp, "the WebP original is its own close-up")
        assertTrue(closeUp.readBytes().contentEquals(sent.readBytes()), "as sent")
        assertEquals(384 to 536, webpSize(table))
        assertTrue(decodes(table), "dwebp decodes it")

        // The same pixels through cwebp by hand, with the spec's settings, give the same bytes.
        val pixels = ZoomCopy.opaque(DwebpDecoder.shared.decode(sent), 384)
        val ppm = File(dir, "table.ppm").also { CwebpEncoder.writePpm(pixels, it) }
        val byHand = File(dir, "table.webp")
        run("cwebp", "-quiet", "-q", "80", "-m", "4", "-metadata", "none", ppm.path, "-o", byHand.path)
        assertTrue(byHand.readBytes().contentEquals(table.readBytes()), "quality 80, method 4, no metadata")
        assertFalse(String(table.readBytes(), Charsets.ISO_8859_1).contains("EXIF"), "no metadata")
    }

    private fun decodes(webp: File): Boolean {
        val out = File(dir, "decoded.png")
        out.delete()
        return run("dwebp", "-quiet", webp.path, "-o", out.path) && ImageIO.read(out) != null
    }

    private fun run(vararg command: String): Boolean {
        val process = ProcessBuilder(*command).redirectErrorStream(true).start()
        process.inputStream.readAllBytes()
        return process.waitFor(60, TimeUnit.SECONDS) && process.exitValue() == 0
    }
}
