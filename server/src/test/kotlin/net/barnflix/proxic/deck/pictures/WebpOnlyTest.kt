package net.barnflix.proxic.deck.pictures

import net.barnflix.proxic.deck.pack.PackageInspector
import net.barnflix.proxic.deck.pack.PackageResult
import org.junit.jupiter.api.Assumptions.assumeTrue
import java.awt.image.BufferedImage
import java.io.ByteArrayOutputStream
import java.io.File
import java.nio.file.Files
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import javax.imageio.ImageIO
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * Spec 0165 -- card pictures as WebP only, step 2 (step 1 was spec 0161's).
 *
 * F-0165-A: a deck with a PNG or a JPEG card picture or art crop is refused
 * whole, with one sentence, before anything is unpacked (it was F-0161-B:
 * such a picture was kept as a WebP made from it). F-0165-B: a PNG or a JPEG
 * renamed `.webp` is refused by its first bytes. F-0165-C: a WebP card
 * picture or art crop is kept as it came, its own close-up, with only its
 * table copy made; a picture stored before (spec 0161 made it a WebP under the
 * hash of the bytes first sent) is still found and served.
 *
 * The decoding runs with a stand-in here (this PC has no `dwebp`); the test
 * with the real tools runs in CI (the server-tests job installs Ubuntu's
 * `webp`) and skips here. The deck rules' lists are DeckRulesTest's; the
 * sentence through the Deck Builder's own route is DeckPackageApiTest's.
 */
class WebpOnlyTest {
    private val dir = Files.createTempDirectory("webp0165").toFile()
    private val data = File(dir, "data")

    @AfterTest
    fun tidy() {
        dir.deleteRecursively()
    }

    /** Writes a 2,000-byte WebP header of the size it is handed (heavier than [TestWebp]'s, so never kept). */
    private class StandInEncoder : WebpEncoder {
        val widths = mutableListOf<Int>()

        override fun encode(
            image: BufferedImage,
            target: File,
        ) {
            widths += image.width
            target.parentFile.mkdirs()
            val header = TestWebp.solid(image.width, image.height, 0x202020)
            target.writeBytes(header + ByteArray(2_000))
        }
    }

    private fun zip(vararg members: Pair<String, ByteArray>): File =
        File(dir, "Deck-${members.size}-${System.nanoTime()}.zip").also { file ->
            ZipOutputStream(file.outputStream()).use { out ->
                for ((name, bytes) in members) {
                    out.putNextEntry(ZipEntry(name))
                    out.write(bytes)
                    out.closeEntry()
                }
            }
        }

    private val list = "Deck.txt" to "56 Mountain\n4 Lightning Bolt\n".toByteArray()
    private val webp = TestWebp.solid(60, 84, 0x8a3b2a)

    private fun pngBytes(): ByteArray =
        ByteArrayOutputStream()
            .also { ImageIO.write(BufferedImage(60, 84, BufferedImage.TYPE_INT_RGB), "png", it) }
            .toByteArray()

    private fun jpegBytes(): ByteArray =
        ByteArrayOutputStream()
            .also { ImageIO.write(BufferedImage(60, 84, BufferedImage.TYPE_INT_RGB), "jpg", it) }
            .toByteArray()

    // --- F-0165-A: a PNG or JPEG anywhere refuses the deck --------------------

    @Test
    fun `F-0165-A a PNG or JPEG card picture or art crop refuses the whole deck with one sentence`() {
        val old =
            listOf(
                "real_cards/Mountain [CI].png" to pngBytes(),
                "real_cards/Mountain [CI].jpg" to jpegBytes(),
                "real_cards/Mountain [CI].JPEG" to jpegBytes(),
                // Deck Builder 1.4.8: WebP card pictures, JPEG art crops ("Refuse, same message").
                "art_crops/Mountain [CI].jpg" to jpegBytes(),
                "art_crops/Mountain [CI].png" to pngBytes(),
            )
        for (member in old) {
            val refused =
                assertIs<PackageResult.Rejected>(
                    PackageInspector.inspect(zip(list, "real_cards/Lightning Bolt [CI].webp" to webp, member)),
                    member.first,
                )
            assertEquals("OLD_PICTURE_FORMAT", refused.code, member.first)
            assertEquals(
                "This deck's pictures are in an older format that Proxic Arena no longer takes. " +
                    "Update Proxic Deck Builder to 1.4.9 or later, then send the deck again.",
                refused.detail,
            )
        }
        // Read off the names before anything else: a file Arena does not
        // expect, listed first, does not hide it.
        val first = zip("extra.exe" to ByteArray(4), list, "real_cards/Mountain [CI].png" to pngBytes())
        assertEquals("OLD_PICTURE_FORMAT", assertIs<PackageResult.Rejected>(PackageInspector.inspect(first)).code)
        // Pictures held already and only named in pictures.json (spec 0022), as 1.4.8 names its JPEG crops.
        val sha = "a".repeat(64)
        val named = zip(list, "pictures.json" to """{"art_crops/Mountain [CI].jpg":"$sha"}""".toByteArray())
        assertEquals("OLD_PICTURE_FORMAT", assertIs<PackageResult.Rejected>(PackageInspector.inspect(named)).code)
        val namedWebp = zip(list, "pictures.json" to """{"art_crops/Mountain [CI].webp":"$sha"}""".toByteArray())
        assertIs<PackageResult.Ok>(PackageInspector.inspect(namedWebp))
        // A deck of WebP pictures and crops is taken.
        val ok =
            zip(
                list,
                "real_cards/Mountain [CI].webp" to webp,
                "art_crops/Mountain [CI].webp" to webp,
                "real_cards/Mountain [DD1-60].webp" to webp,
            )
        val inspected = assertIs<PackageResult.Ok>(PackageInspector.inspect(ok)).inspected
        assertEquals(
            listOf("real_cards/Mountain [CI].webp", "real_cards/Mountain [DD1-60].webp"),
            inspected.imageEntries,
        )
        assertEquals(listOf("art_crops/Mountain [CI].webp"), inspected.cropEntries)
    }

    @Test
    fun `F-0165-A a PNG outside the picture folders is still an unexpected file`() {
        val refused = assertIs<PackageResult.Rejected>(PackageInspector.inspect(zip(list, "cover.png" to pngBytes())))
        assertEquals("UNEXPECTED_ENTRY", refused.code)
    }

    // --- F-0165-B: the first bytes are checked --------------------------------

    @Test
    fun `F-0165-B a PNG or a JPEG renamed webp is refused as not a WebP`() {
        val store = ArtStore(data, StandInEncoder(), StandInWebpDecoder())
        for ((name, bytes) in listOf("png" to pngBytes(), "jpeg" to jpegBytes())) {
            val source = File(dir, "$name.webp").also { it.writeBytes(bytes) }
            val refused =
                assertIs<ArtResult.Rejected>(store.store(source, "real_cards/Lightning Bolt [CI].webp"), name)
            assertEquals("NOT_A_PICTURE", refused.code)
            assertEquals("The picture for Lightning Bolt is not a WebP file.", refused.detail)
        }
        assertTrue(data.walkTopDown().none { it.isFile }, "nothing kept")
    }

    // --- F-0165-C: a WebP is kept as it came ----------------------------------

    @Test
    fun `F-0165-C a WebP card picture or crop is kept as it came, its own close-up, with a table copy`() {
        val encoder = StandInEncoder()
        val decoder = StandInWebpDecoder()
        val store = ArtStore(data, encoder, decoder)
        val scan = TestWebp.solid(745, 1040, 0x8a3b2a) + ByteArray(300_000)
        val crop = TestWebp.solid(626, 457, 0xf0c828) + ByteArray(30_000)
        for ((bytes, member) in listOf(
            scan to "real_cards/Mountain [CI].webp",
            crop to "art_crops/Mountain [CI].webp",
        )) {
            val source = File(dir, "in.webp").also { it.writeBytes(bytes) }
            val art = assertIs<ArtResult.Ok>(store.store(source, member)).art
            assertEquals(ArtStore.sha256Of(source), art.sha256, "addressed by its bytes")
            val original = store.originalPath(art.sha256)
            assertContentEquals(bytes, original.readBytes(), "kept as it came")
            assertEquals(bytes.size.toLong(), art.byteSize)
            assertEquals(original, store.fileFor(art.sha256, closeUp = true), "its own close-up")
            assertEquals(384, webpSize(store.fileFor(art.sha256, closeUp = false)!!)!!.first, "the table copy")
        }
        assertEquals(listOf(384, 384), encoder.widths, "the table copies only: nothing re-encoded")
        assertTrue(data.walkTopDown().filter { it.isFile }.all { it.extension == "webp" }, "only WebP files")
        // Sent again: found by its hash, nothing decoded or encoded again.
        val again = File(dir, "again.webp").also { it.writeBytes(scan) }
        assertIs<ArtResult.Ok>(store.store(again, "real_cards/Mountain [CI].webp"))
        assertEquals(2, decoder.read.size)
        assertEquals(2, encoder.widths.size)
    }

    @Test
    fun `F-0165-C a picture spec 0161 made a WebP is served under the hash of the bytes first sent`() {
        // As spec 0161's job left a PNG sent by Deck Builder 1.3: the WebP
        // under the PNG's hash, its table copy, and a close-up mark.
        val sha = ArtStore.sha256Of(File(dir, "old.png").also { it.writeBytes(pngBytes()) })
        val original = File(data, "art/original/${sha.take(2)}/$sha.webp").also { TestWebp.write(it) }
        File(data, "art/zoom/${sha.take(2)}/$sha.nowebp").also { it.parentFile.mkdirs() }.createNewFile()
        val table = File(data, "art/display/${sha.take(2)}/$sha.webp").also { TestWebp.write(it, 384, 537) }
        val store = ArtStore(data, StandInEncoder(), StandInWebpDecoder())

        assertEquals(original, store.fileFor(sha, closeUp = true))
        assertEquals(table, store.fileFor(sha, closeUp = false))
        assertNull(store.fileFor("d".repeat(64), closeUp = false), "an unknown hash")
    }

    @Test
    fun `F-0165-C with no table copy the original is served at the table too`() {
        val store = ArtStore(data, { _, _ -> throw EncoderMissing("not in this test") }, StandInWebpDecoder())
        val source = TestWebp.write(File(dir, "card.webp"), 745, 1040)
        val art = assertIs<ArtResult.Ok>(store.store(source, "real_cards/Mountain [CI].webp")).art
        assertEquals(store.originalPath(art.sha256), store.fileFor(art.sha256, closeUp = false))
        assertTrue(store.needsCopies(store.originalPath(art.sha256)), "its copy is still owed")
    }

    // --- the real dwebp (CI and the Docker stacks) -----------------------------

    @Test
    fun `F-0165-C the real tools read the tests' hand-made WebP and keep it as sent`() {
        assumeTrue(
            CwebpEncoder.shared.available && dwebpHere,
            "SKIPPED: cwebp and dwebp are not installed here (CI's server-tests job installs them)",
        )
        val pixels = DwebpDecoder.shared.decode(TestWebp.write(File(dir, "solid.webp"), 60, 84, 0x8a3b2a))
        assertEquals(60 to 84, pixels.width to pixels.height)
        assertEquals(0x8a3b2a, pixels.getRGB(30, 40) and 0xffffff, "the colour it says")
        val real = ArtStore(data)
        val source = TestWebp.write(File(dir, "card.webp"), 745, 1040)
        val art = assertIs<ArtResult.Ok>(real.store(source, "real_cards/Mountain [CI].webp")).art
        assertContentEquals(source.readBytes(), real.originalPath(art.sha256).readBytes())
        // A solid colour's lossless WebP is far lighter than any lossy copy: no copy kept.
        assertEquals(real.originalPath(art.sha256), real.fileFor(art.sha256, closeUp = false))
    }
}
