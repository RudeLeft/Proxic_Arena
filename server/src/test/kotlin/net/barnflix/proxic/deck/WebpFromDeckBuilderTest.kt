package net.barnflix.proxic.deck

import org.junit.jupiter.api.Assumptions.assumeTrue
import java.awt.Color
import java.awt.image.BufferedImage
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.file.Files
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertTrue

/**
 * Spec 0147 -- the Deck Builder's WebP card pictures: listed in the deck rules
 * (F-0147-A), accepted in a package and refused when broken (F-0147-B), kept
 * as their own close-up and never squeezed again, with a 384-wide table copy
 * (F-0147-C). (F-0147-D, the one-time pass, went with the pass in spec 0165.)
 *
 * Most of it runs with stand-ins (this PC has no `cwebp` or `dwebp`): a
 * decoder that hands back pixels of the size the file's header says, and an
 * encoder that writes a WebP header of the size it was given. The test with
 * the real `cwebp` and `dwebp` runs in CI (the server-tests job installs
 * Ubuntu's `webp`) and skips here.
 */
class WebpFromDeckBuilderTest {
    private val dir = Files.createTempDirectory("webp0147").toFile()

    @AfterTest
    fun tidy() {
        dir.deleteRecursively()
    }

    /** A WebP header (VP8X) of this size, padded so it is a plausible card picture's weight. */
    private fun webpBytes(
        width: Int,
        height: Int,
        weight: Int = 200_000,
    ): ByteArray {
        val header =
            ByteBuffer.allocate(HEADER).order(ByteOrder.LITTLE_ENDIAN).apply {
                put("RIFF".toByteArray())
                putInt(weight - 8)
                put("WEBPVP8X".toByteArray())
                putInt(10)
                putInt(0)
                put24(width - 1)
                put24(height - 1)
            }
        return header.array() + ByteArray(weight - HEADER) { (it % 251).toByte() }
    }

    private fun ByteBuffer.put24(value: Int) {
        put(value.toByte())
        put((value shr 8).toByte())
        put((value shr 16).toByte())
    }

    /** Hands back opaque pixels of the size the header says (a red border, as a card's). */
    private class StandInDecoder : WebpDecoder {
        val read = mutableListOf<File>()

        override fun decode(source: File): BufferedImage {
            read += source
            val (width, height) = webpSize(source)!!
            val image = BufferedImage(width, height, BufferedImage.TYPE_INT_RGB)
            val g = image.createGraphics()
            g.color = Color(160, 20, 20)
            g.fillRect(0, 0, width, height)
            g.dispose()
            return image
        }
    }

    /** Writes a small WebP header of the size it is handed, and remembers the sizes. */
    private class StandInEncoder : WebpEncoder {
        val widths = mutableListOf<Int>()

        override fun encode(
            image: BufferedImage,
            target: File,
        ) {
            widths += image.width
            target.parentFile.mkdirs()
            val header =
                ByteBuffer.allocate(HEADER).order(ByteOrder.LITTLE_ENDIAN).apply {
                    put("RIFF".toByteArray())
                    putInt(HEADER - 8)
                    put("WEBPVP8X".toByteArray())
                    putInt(10)
                    putInt(0)
                    listOf(image.width - 1, image.height - 1).forEach {
                        put(it.toByte())
                        put((it shr 8).toByte())
                        put((it shr 16).toByte())
                    }
                }
            target.writeBytes(header.array())
        }
    }

    private fun webpFile(
        name: String,
        width: Int = 745,
        height: Int = 1040,
    ) = File(dir, name).also { it.writeBytes(webpBytes(width, height)) }

    // --- F-0147-A --------------------------------------------------------

    @Test
    fun `F-0147-A the deck rules list WebP (since spec 0165, WebP alone)`() {
        assertEquals(listOf("webp"), PackageLimits.PICTURE_FORMATS)
    }

    // --- F-0147-B --------------------------------------------------------

    @Test
    fun `F-0147-B a package with WebP card pictures passes the structural check`() {
        val zip = File(dir, "Deck.zip")
        ZipOutputStream(zip.outputStream()).use { out ->
            out.putNextEntry(ZipEntry("Deck.txt"))
            out.write("4 Mountain [DD1:59]\n4 Mountain [DD1:60]\n".toByteArray())
            out.closeEntry()
            for (member in listOf(
                "real_cards/Mountain [DD1].webp",
                "real_cards/Mountain [DD1-60].webp",
                "real_cards/Goblin [TEVG].webp",
                "art_crops/Mountain [DD1].webp",
            )) {
                out.putNextEntry(ZipEntry(member))
                out.write(ByteArray(64))
                out.closeEntry()
            }
        }
        assertIs<PackageResult.Ok>(PackageInspector.inspect(zip))
        val cards = PackageInspector.IMAGE_EXTENSIONS
        assertTrue(PackageInspector.isPictureIn("real_cards/", "real_cards/Mountain [DD1].webp", cards))
        val crops = PackageInspector.CROP_EXTENSIONS
        // Spec 0161 (2026-12-07): a WebP art crop is accepted too (it was refused here).
        assertTrue(PackageInspector.isPictureIn("art_crops/", "art_crops/Mountain [DD1].webp", crops))
        val printing = printingKeyOf("real_cards/Mountain [DD1-60].webp")
        assertEquals("mountain [dd1-60]", printing, "a printing's WebP is its printing")
    }

    @Test
    fun `F-0147-B a WebP that does not decode, or claims an unreasonable size, is refused with today's words`() {
        val broken = WebpDecoder { error("not a picture") }
        val store = ArtStore(File(dir, "data"), StandInEncoder(), broken)
        val undecodable = store.store(webpFile("bad.webp"), "real_cards/Lightning Bolt [LEA].webp")
        assertEquals(
            ArtResult.Rejected("UNDECODABLE_IMAGE", "The picture for Lightning Bolt could not be opened."),
            undecodable,
        )
        val huge =
            ArtStore(File(dir, "data"), StandInEncoder(), StandInDecoder())
                .store(webpFile("huge.webp", 9000, 9000), "real_cards/Lightning Bolt [LEA].webp")
        assertEquals("UNREASONABLE_DIMENSIONS", assertIs<ArtResult.Rejected>(huge).code)
        val notAPicture = File(dir, "fake.webp").also { it.writeBytes(ByteArray(200) { 7 }) }
        assertEquals(
            ArtResult.Rejected("NOT_A_PICTURE", "The picture for Lightning Bolt is not a WebP file."),
            store.store(notAPicture, "real_cards/Lightning Bolt [LEA].webp"),
        )
    }

    // --- F-0147-C --------------------------------------------------------

    @Test
    fun `F-0147-C a WebP original is its own close-up, never squeezed again, and gets a 384-wide table copy`() {
        val encoder = StandInEncoder()
        val decoder = StandInDecoder()
        val store = ArtStore(File(dir, "data"), encoder, decoder)
        val sent = webpFile("Lightning Bolt [LEA].webp")
        val ok = assertIs<ArtResult.Ok>(store.store(sent, "real_cards/Lightning Bolt [LEA].webp")).art
        assertEquals(745 to 1040, ok.width to ok.height)

        val closeUp = store.fileFor(ok.sha256, closeUp = true)!!
        assertEquals(store.originalPath(ok.sha256), closeUp, "the close-up is the original")
        assertEquals("webp", closeUp.extension)
        assertContentEquals(sent.readBytes(), closeUp.readBytes(), "byte for byte as the Deck Builder sent it")
        assertFalse(File(dir, "data/art/zoom").exists(), "no second close-up made, nor any mark (spec 0165)")

        val table = store.fileFor(ok.sha256, closeUp = false)!!
        assertEquals(store.copies.table(ok.sha256), table)
        assertEquals(384, webpSize(table)!!.first)
        assertEquals(listOf(384), encoder.widths, "the encoder made the table copy and nothing else")
        assertFalse(store.needsCopies(store.originalPath(ok.sha256)), "nothing left to make")

        // Sent again by another deck: recognised by its hash, not decoded again.
        decoder.read.clear()
        assertIs<ArtResult.Ok>(store.store(sent, "real_cards/Lightning Bolt [LEA].webp"))
        assertTrue(decoder.read.isEmpty())
    }

    // Spec 0165 (2026-12-07): "a PNG original is kept as a WebP" (spec 0161's
    // amendment of F-0147-C) and F-0147-D (spec 0121's one-time pass reading a
    // WebP original) are gone with what they tested: a PNG is refused
    // (WebpOnlyTest's F-0165-A), and the pass is removed.

    // --- the real cwebp and dwebp (CI and the Docker stacks) -------------------

    @Test
    fun `F-0147-B the real dwebp reads a real WebP, and the picture is served as sent`() {
        assumeTrue(
            CwebpEncoder.shared.available && DwebpDecoder.shared.available,
            "SKIPPED: cwebp and dwebp are not installed here (CI's server-tests job installs them)",
        )
        val scan = BufferedImage(745, 1040, BufferedImage.TYPE_INT_RGB)
        val g = scan.createGraphics()
        g.color = Color(160, 20, 20)
        g.fillRect(0, 0, 745, 1040)
        g.color = Color(40, 90, 140)
        g.fillRect(40, 40, 665, 500)
        g.dispose()
        val sent = File(dir, "real.webp")
        CwebpEncoder.shared.encode(scan, sent)
        val store = ArtStore(File(dir, "data"))
        val ok = assertIs<ArtResult.Ok>(store.store(sent, "real_cards/Lightning Bolt [LEA].webp")).art
        assertEquals(745 to 1040, ok.width to ok.height)
        assertContentEquals(sent.readBytes(), store.fileFor(ok.sha256, closeUp = true)!!.readBytes())
        val decoded = DwebpDecoder.shared.decode(store.fileFor(ok.sha256, closeUp = false)!!)
        assertEquals(384, decoded.width)
    }

    private companion object {
        const val HEADER = 30
    }
}
