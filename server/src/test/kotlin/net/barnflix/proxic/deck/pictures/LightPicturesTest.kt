package net.barnflix.proxic.deck.pictures

import net.barnflix.proxic.deck.pack.PackageInspector
import net.barnflix.proxic.deck.pack.PackageResult
import net.barnflix.proxic.deck.pack.picturesNamed
import java.io.File
import java.nio.file.Files
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs

/**
 * Spec 0051 -- light pictures: a card picture and its art crop, the
 * table's copy 384 wide, and a crop smaller than that served as it came
 * (F-0051-C, F-0051-D).
 *
 * Spec 0121 made the copies WebP; spec 0165 made every picture a WebP, so
 * spec 0051's JPEG pictures and copies are gone from here (a deck with a JPEG
 * is refused whole: WebpOnlyTest's F-0165-A). The pictures are [TestWebp]'s,
 * read by a stand-in decoder (this PC has no `dwebp`).
 */
class LightPicturesTest {
    /** Writes a heavier-than-[TestWebp] copy of the size it is handed, so a copy of a big picture is kept. */
    private val encoder =
        WebpEncoder { image, target ->
            target.parentFile.mkdirs()
            target.writeBytes(TestWebp.solid(image.width, image.height, 0x202020) + ByteArray(1_000))
        }

    @Test
    fun `a card picture is its own close-up and gets a 384-wide table copy`() {
        val dir = Files.createTempDirectory("light").toFile()
        val store = ArtStore(File(dir, "data"), encoder, StandInWebpDecoder())
        val source =
            File(dir, "card.webp").also {
                it.writeBytes(TestWebp.solid(744, 1040, 0xa01414) + ByteArray(200_000))
            }

        val sha = assertIs<ArtResult.Ok>(store.store(source, "real_cards/Card [SET].webp")).art.sha256

        val original = store.originalPath(sha)
        assertEquals(original, store.fileFor(sha, closeUp = true), "its own close-up")
        val table = store.fileFor(sha, closeUp = false)!!
        assertEquals(store.displayPath(sha), table)
        assertEquals(384, webpSize(table)!!.first)
    }

    @Test
    fun `an art crop smaller than the table copy would be is served as it came`() {
        val dir = Files.createTempDirectory("crop").toFile()
        val store = ArtStore(File(dir, "data"), encoder, StandInWebpDecoder())
        val crop = TestWebp.write(File(dir, "crop.webp"), 300, 220)

        val stored = assertIs<ArtResult.Ok>(store.store(crop, "art_crops/Card [SET].webp"))
        assertEquals(store.originalPath(stored.art.sha256), store.fileFor(stored.art.sha256, closeUp = false))
    }

    @Test
    fun `a package may carry pictures and art crops, named as before`() {
        val dir = Files.createTempDirectory("pkg").toFile()
        val picture = TestWebp.solid(60, 84, 0x8a3b2a)
        val zip = File(dir, "Deck.zip")
        ZipOutputStream(zip.outputStream()).use { out ->
            fun put(
                name: String,
                bytes: ByteArray,
            ) {
                out.putNextEntry(ZipEntry(name))
                out.write(bytes)
                out.closeEntry()
            }
            put("Deck.txt", "60 Mountain\n".toByteArray())
            put("real_cards/Mountain [SET].webp", picture)
            put("art_crops/Mountain [SET].webp", picture)
        }
        val inspected = assertIs<PackageResult.Ok>(PackageInspector.inspect(zip)).inspected
        assertEquals(listOf("real_cards/Mountain [SET].webp"), inspected.imageEntries)
        assertEquals(listOf("art_crops/Mountain [SET].webp"), inspected.cropEntries)

        assertEquals("mountain", frontNameOf("art_crops/Mountain [SET].webp"))
        assertEquals("reckless stormseeker", frontNameOf("real_cards/Reckless Stormseeker [MID].webp"))
        // Spec 0022: pictures.json names the pictures it left out, as WebP
        // since spec 0165 (a PNG or JPEG name refuses the deck: DeckPackageApiTest).
        val sha = "a".repeat(64)
        val named = picturesNamed("""{"art_crops/Mountain [SET].webp":"$sha"}""".toByteArray())
        assertEquals(mapOf("art_crops/Mountain [SET].webp" to sha), named)
        assertEquals(null, picturesNamed("""{"art_crops/Mountain [SET].jpg":"$sha"}""".toByteArray()))
    }
}
