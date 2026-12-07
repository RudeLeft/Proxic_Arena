package net.barnflix.proxic.deck

import org.junit.jupiter.api.Assumptions.assumeTrue
import org.slf4j.LoggerFactory
import java.awt.Color
import java.awt.image.BufferedImage
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.file.Files
import java.util.concurrent.TimeUnit
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import javax.imageio.ImageIO
import kotlin.random.Random
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertTrue

/**
 * Spec 0161 -- card pictures as WebP only, step 1: the one-time job over the
 * pictures already stored (F-0161-A), conversion on arrival and the duplicate
 * check by the old hash (F-0161-B), WebP art crops (F-0161-C).
 *
 * Most of it runs with stand-ins (this PC has no `cwebp` or `dwebp`): an
 * encoder that writes a WebP header of the size it is handed and remembers
 * the quality, and a decoder that reads that header back. The test with the
 * real tools runs in CI (the server-tests job installs Ubuntu's `webp`) and
 * skips here. The weekly clean-up of retired files is PictureCleanupTest's;
 * the addresses over HTTP and art_asset.byte_size are WebpOnlyRoutesTest's.
 */
class WebpOnlyTest {
    private val dir = Files.createTempDirectory("webp0161").toFile()
    private val data = File(dir, "data")
    private val log = LoggerFactory.getLogger(WebpOnlyTest::class.java)

    @AfterTest
    fun tidy() {
        dir.deleteRecursively()
    }

    private val missing = WebpEncoder { _, _ -> throw EncoderMissing("not here") }

    private fun store(encoder: WebpEncoder = StandInEncoder0161()) = ArtStore(data, encoder, StandInDecoder0161())

    /** A card-shaped scan: noisy art, a red border. */
    private fun scan(
        width: Int = 300,
        height: Int = 420,
    ): BufferedImage {
        val image = BufferedImage(width, height, BufferedImage.TYPE_INT_RGB)
        val random = Random(width)
        for (y in 0 until height) {
            for (x in 0 until width) {
                val border = x < 10 || y < 10 || x >= width - 10 || y >= height - 10
                image.setRGB(x, y, if (border) Color(160, 20, 20).rgb else Color(random.nextInt(256), 90, 140).rgb)
            }
        }
        return image
    }

    // --- a store as earlier versions left it ----------------------------------

    private fun sha(n: Int) = n.toString().padStart(64, 'c')

    private fun file(
        folder: String,
        sha: String,
        extension: String,
    ) = File(data, "art/$folder/${sha.substring(0, 2)}/$sha.$extension")

    private fun put(
        folder: String,
        sha: String,
        extension: String,
        bytes: ByteArray,
    ): File = file(folder, sha, extension).apply { parentFile.mkdirs() }.also { it.writeBytes(bytes) }

    private fun pngBytes(image: BufferedImage = scan()) =
        File(dir, "p.png").also { ImageIO.write(image, "png", it) }.readBytes()

    private fun jpegBytes(image: BufferedImage = scan()) =
        File(dir, "j.jpg").also { ZoomCopy.write(image, it) }.readBytes()

    private val pngPicture = sha(1)
    private val jpegPicture = sha(2)
    private val jpegNoCloseUp = sha(3)
    private val webpPicture = sha(4)
    private val jpegCrop = sha(5)
    private val leftoverCopies = sha(6)

    /**
     * Six pictures as 1.88 left them: a PNG scan with its WebP-80 copies; a
     * JPEG with its WebP-80 copies; a JPEG whose close-up came out no lighter
     * (`.nowebp`); a WebP from Deck Builder 1.4.8; an art crop (JPEG) whose
     * table copy is still a JPEG; a WebP with a leftover JPEG table copy and
     * JPEG close-up (the encoder failed once).
     */
    private fun oldStore(): Map<String, Map<String, ByteArray>> {
        val table = webpBytes0161(300, 420, 900)
        put("original", pngPicture, "png", pngBytes())
        put("display", pngPicture, "webp", webpBytes0161(300, 420, 800))
        put("zoom", pngPicture, "webp", webpBytes0161(300, 420, 1_500))
        put("original", jpegPicture, "jpg", jpegBytes())
        put("display", jpegPicture, "webp", table)
        put("zoom", jpegPicture, "webp", webpBytes0161(300, 420, 1_400))
        put("original", jpegNoCloseUp, "jpg", jpegBytes(scan(301)))
        put("display", jpegNoCloseUp, "webp", table)
        put("zoom", jpegNoCloseUp, "nowebp", ByteArray(0))
        put("original", webpPicture, "webp", webpBytes0161(300, 420, 5_000))
        put("display", webpPicture, "webp", table)
        put("zoom", webpPicture, "nowebp", ByteArray(0))
        put("original", jpegCrop, "jpg", jpegBytes(scan(250, 180)))
        put("display", jpegCrop, "jpg", jpegBytes(scan(250, 180)))
        put("zoom", jpegCrop, "nowebp", ByteArray(0))
        put("original", leftoverCopies, "webp", webpBytes0161(300, 420, 5_000))
        put("display", leftoverCopies, "jpg", jpegBytes())
        put("zoom", leftoverCopies, "jpg", jpegBytes())
        val all = listOf(pngPicture, jpegPicture, jpegNoCloseUp, webpPicture, jpegCrop, leftoverCopies)
        return all.associateWith { sha ->
            listOf("original", "display", "zoom")
                .flatMap { folder -> File(data, "art/$folder").walkTopDown().filter { it.isFile }.map { folder to it } }
                .filter { (_, it) -> it.name.startsWith(sha) }
                .associate { (folder, it) -> "$folder/${it.name}" to it.readBytes() }
        }
    }

    private fun liveFiles() =
        listOf("original", "display", "zoom").flatMap { folder ->
            File(data, "art/$folder").walkTopDown().filter { it.isFile }.toList()
        }

    private fun retired(
        folder: String,
        sha: String,
        extension: String,
    ) = File(data, "art/retired/$folder/${sha.substring(0, 2)}/$sha.$extension")

    // --- F-0161-A: the one-time job -------------------------------------------

    @Test
    fun `F-0161-A the job leaves only WebP card pictures, retires the old files and updates the sizes`() {
        val before = oldStore()
        val encoder = StandInEncoder0161()
        val sizes = mutableMapOf<String, Long>()
        val progress = WebpOnlyProgress()
        val job =
            WebpOnly(
                store(encoder),
                log,
                crops = { setOf(jpegCrop) },
                resized = { sha, bytes -> sizes[sha] = bytes },
                progress = progress,
                graceMillis = 0,
            )
        assertEquals(listOf(pngPicture, jpegPicture, jpegNoCloseUp, jpegCrop, leftoverCopies), job.waiting())

        val report = job.run()

        // Only WebP live files (and the marks that a WebP original is its own close-up).
        val live = liveFiles()
        assertTrue(live.all { it.extension == "webp" || it.extension == "nowebp" }, "only WebP: $live")
        val store = store()
        for (sha in before.keys) {
            assertEquals("webp", store.originalPath(sha).extension, sha)
            assertEquals(
                store.originalPath(sha),
                store.fileFor(sha, closeUp = true),
                "$sha: the original is the close-up",
            )
            assertEquals("webp", store.fileFor(sha, closeUp = false)!!.extension, "$sha: a WebP table copy")
            assertTrue(file("zoom", sha, PictureCopies.NO_WEBP).isFile, sha)
            assertFalse(store.needsCopies(store.originalPath(sha)), sha)
        }

        // PNG: a new WebP at 90 from the PNG; the PNG and the WebP-80 close-up retired, as they were.
        assertContentEquals(
            before.getValue(pngPicture).getValue("original/$pngPicture.png"),
            retired("original", pngPicture, "png").readBytes(),
        )
        assertContentEquals(
            before.getValue(pngPicture).getValue("zoom/$pngPicture.webp"),
            retired("zoom", pngPicture, "webp").readBytes(),
        )
        assertContentEquals(
            before.getValue(pngPicture).getValue("display/$pngPicture.webp"),
            file("display", pngPicture, "webp").readBytes(),
            "the table's WebP stays",
        )
        // JPEG: its WebP-80 close-up IS the original now, with no new encode.
        assertContentEquals(
            before.getValue(jpegPicture).getValue("zoom/$jpegPicture.webp"),
            file("original", jpegPicture, "webp").readBytes(),
        )
        assertTrue(retired("original", jpegPicture, "jpg").isFile && retired("zoom", jpegPicture, "webp").isFile)
        // The art crop's JPEG table copy retired; at 250 wide its WebP copy was no
        // lighter than its WebP original, so the original serves the table too.
        assertTrue(retired("display", jpegCrop, "jpg").isFile)
        assertTrue(file("display", jpegCrop, PictureCopies.NO_WEBP).isFile)
        assertEquals(store.originalPath(jpegCrop), store.fileFor(jpegCrop, closeUp = false))
        // Leftover JPEG copies of a WebP picture: retired; the WebP original untouched.
        assertContentEquals(
            before.getValue(leftoverCopies).getValue("original/$leftoverCopies.webp"),
            file("original", leftoverCopies, "webp").readBytes(),
        )
        assertTrue(retired("display", leftoverCopies, "jpg").isFile && retired("zoom", leftoverCopies, "jpg").isFile)
        // The 1.4.8 WebP: nothing to do, nothing touched.
        for ((name, bytes) in before.getValue(webpPicture)) {
            val (folder, file) = name.split('/')
            assertContentEquals(bytes, File(data, "art/$folder/${file.substring(0, 2)}/$file").readBytes(), name)
        }
        assertFalse(File(data, "art/retired").walkTopDown().any { it.name.startsWith(webpPicture) })

        // Quality 90 for the PNG and the JPEG with no close-up; 80 for the art crop; table copies at 80.
        assertEquals(listOf(90, 90, 80, 80, 80), encoder.qualities)
        assertEquals(
            setOf(pngPicture, jpegPicture, jpegNoCloseUp, jpegCrop, leftoverCopies),
            sizes.keys,
            "every converted picture's size is updated",
        )
        for ((sha, bytes) in sizes) assertEquals(file("original", sha, "webp").length(), bytes, sha)
        assertEquals(5, report.looked)
        assertEquals(3, report.encoded)
        assertEquals(1, report.promoted)
        assertEquals(1, report.copiesOnly)
        assertEquals(0, report.failed)
        assertEquals(CardPicturesView(WebpOnlyProgress.DONE, 5, 5), progress.view)
    }

    @Test
    fun `F-0161-A run again, it finds nothing and changes nothing`() {
        oldStore()
        WebpOnly(store(), log, graceMillis = 0, progress = WebpOnlyProgress()).run()
        val after = liveFiles().associate { it.path to it.readBytes().toList() }
        val encoder = StandInEncoder0161()
        val progress = WebpOnlyProgress()

        val again = WebpOnly(store(encoder), log, graceMillis = 0, progress = progress).run()

        assertEquals(0, again.looked)
        assertTrue(encoder.qualities.isEmpty(), "no encode")
        assertEquals(after, liveFiles().associate { it.path to it.readBytes().toList() })
        assertEquals(WebpOnlyProgress.DONE, progress.view.state)
    }

    @Test
    fun `F-0161-A a server stopped mid-way carries on at the next start`() {
        oldStore()
        // The first run stops at its second encode (the server went down).
        val first = StandInEncoder0161().apply { failAfter = 1 }
        val stopped =
            WebpOnly(store(first), log, crops = {
                setOf(jpegCrop)
            }, graceMillis = 0, progress = WebpOnlyProgress()).run()
        assertTrue(stopped.failed > 0, "some were left")
        // And a crash between placing a WebP and retiring the old file: both are there.
        put("original", sha(7), "png", pngBytes())
        put("original", sha(7), "webp", webpBytes0161(300, 420, 2_000))
        put("display", sha(7), "webp", webpBytes0161(300, 420, 800))
        val stale = put("original", sha(7), "webp.part", ByteArray(10))
        stale.setLastModified(System.currentTimeMillis() - TimeUnit.HOURS.toMillis(2))

        val second = StandInEncoder0161()
        val progress = WebpOnlyProgress()
        val resumed =
            WebpOnly(
                store(second),
                log,
                crops = { setOf(jpegCrop) },
                graceMillis = 0,
                progress = progress,
            ).run()

        assertEquals(0, resumed.failed)
        assertTrue(liveFiles().all { it.extension == "webp" || it.extension == "nowebp" }, "only WebP: ${liveFiles()}")
        assertTrue(retired("original", sha(7), "png").isFile, "the crash's leftover PNG retired")
        assertFalse(stale.exists(), "a crash's half-written file removed")
        assertEquals(5, first.qualities.size + second.qualities.size, "nothing encoded twice")
        assertEquals(WebpOnlyProgress.DONE, progress.view.state)
    }

    @Test
    fun `F-0161-A a picture answers from a WebP at every step, and its old file stays until it is in place`() {
        oldStore()
        val store = store()
        val seen = mutableListOf<String>()
        WebpOnly(
            store,
            log,
            resized = { sha, _ ->
                // The new WebP is in place; the old files are not retired yet.
                assertEquals("webp", store.fileFor(sha, closeUp = true)!!.extension, sha)
                assertTrue(store.fileFor(sha, closeUp = false)!!.isFile, sha)
                if (sha == pngPicture) assertTrue(file("original", sha, "png").isFile, "the PNG is still there")
                seen += sha
            },
            graceMillis = 50,
            progress = WebpOnlyProgress(),
        ).run()
        assertTrue(pngPicture in seen)
        assertFalse(file("original", pngPicture, "png").isFile, "retired once the grace passed")
    }

    @Test
    fun `F-0161-A with the WebP tools missing the job waits, changes nothing and says so`() {
        val before = oldStore()
        val progress = WebpOnlyProgress()
        val absent =
            ArtStore(data, CwebpEncoder(command = "proxic-no-such-cwebp-${System.nanoTime()}"), StandInDecoder0161())

        val report = WebpOnly(absent, log, graceMillis = 0, progress = progress).run()

        assertEquals(5, report.failed)
        assertEquals(CardPicturesView(WebpOnlyProgress.TOOLS_MISSING, 0, 5), progress.view)
        assertEquals(before.values.sumOf { it.size }, liveFiles().size)
    }

    // --- F-0161-B: on arrival -------------------------------------------------

    @Test
    fun `F-0161-B a PNG or JPEG card picture or art crop is stored as WebP only`() {
        val encoder = StandInEncoder0161()
        val store = store(encoder)
        val png = File(dir, "card.png").also { ImageIO.write(scan(), "png", it) }
        val jpeg = File(dir, "card.jpg").also { ZoomCopy.write(scan(310), it) }
        val crop = File(dir, "crop.jpg").also { ZoomCopy.write(scan(250, 180), it) }

        val stored =
            listOf(png to "real_cards/A [SET].png", jpeg to "real_cards/B [SET].jpg", crop to "art_crops/B [SET].jpg")
                .map { (source, member) -> assertIs<ArtResult.Ok>(store.store(source, member)).art }

        assertTrue(liveFiles().all { it.extension == "webp" || it.extension == "nowebp" }, "only WebP: ${liveFiles()}")
        for (art in stored) {
            val original = store.originalPath(art.sha256)
            assertEquals("webp", original.extension)
            assertEquals(original.length(), art.byteSize, "the size kept is the WebP's")
            assertEquals(original, store.fileFor(art.sha256, closeUp = true))
        }
        assertEquals(
            stored.map {
                it.sha256
            },
            listOf(png, jpeg, crop).map { ArtStore.sha256Of(it) },
            "addressed by the bytes as sent",
        )
        // 90 for each card picture, 80 for the crop, then the table copies at 80.
        assertEquals(listOf(90, 80, 90, 80, 80, 80), encoder.qualities)
    }

    @Test
    fun `F-0161-B a picture stored before is found by its old hash once it is a WebP`() {
        val png = File(dir, "card.png").also { ImageIO.write(scan(), "png", it) }
        // Stored as 1.88 stored it (no WebP tools then), then converted by the job.
        val sha =
            assertIs<ArtResult.Ok>(
                ArtStore(data, missing, StandInDecoder0161()).store(png, "real_cards/A.png"),
            ).art.sha256
        assertEquals("png", store().originalPath(sha).extension)
        WebpOnly(store(), log, graceMillis = 0, progress = WebpOnlyProgress()).run()
        val webp = file("original", sha, "webp")
        val bytes = webp.readBytes()
        val encoder = StandInEncoder0161()

        val again = assertIs<ArtResult.Ok>(store(encoder).store(png, "real_cards/A.png")).art

        assertEquals(sha, again.sha256)
        assertEquals(webp.length(), again.byteSize)
        assertTrue(encoder.qualities.isEmpty(), "not encoded again")
        assertFalse(file("original", sha, "png").isFile, "no PNG written beside it")
        assertContentEquals(bytes, webp.readBytes())
    }

    @Test
    fun `F-0161-B with the WebP tools missing a PNG is kept as sent and nobody is refused`() {
        val png = File(dir, "card.png").also { ImageIO.write(scan(), "png", it) }
        val stored =
            assertIs<ArtResult.Ok>(
                ArtStore(data, missing, StandInDecoder0161()).store(png, "real_cards/A.png"),
            ).art
        assertEquals("png", store().originalPath(stored.sha256).extension)
        assertContentEquals(png.readBytes(), store().originalPath(stored.sha256).readBytes())
    }

    // --- F-0161-C: WebP art crops ---------------------------------------------

    @Test
    fun `F-0161-C a WebP art crop passes the structural check and is kept as sent`() {
        val crop = webpBytes0161(626, 457, 30_000)
        val zip = File(dir, "Deck.zip")
        ZipOutputStream(zip.outputStream()).use { out ->
            for ((name, bytes) in listOf(
                "Deck.txt" to "60 Mountain\n".toByteArray(),
                "art_crops/Mountain [SET].webp" to crop,
            )) {
                out.putNextEntry(ZipEntry(name))
                out.write(bytes)
                out.closeEntry()
            }
        }
        val inspected = assertIs<PackageResult.Ok>(PackageInspector.inspect(zip)).inspected
        assertEquals(listOf("art_crops/Mountain [SET].webp"), inspected.cropEntries)
        assertEquals("mountain", frontNameOf("art_crops/Mountain [SET].webp"))

        val encoder = StandInEncoder0161()
        val source = File(dir, "crop.webp").also { it.writeBytes(crop) }
        val art = assertIs<ArtResult.Ok>(store(encoder).store(source, "art_crops/Mountain [SET].webp")).art
        assertContentEquals(crop, store().originalPath(art.sha256).readBytes(), "as it came")
        assertEquals(listOf(80), encoder.qualities, "only its 384-wide table copy is made")
        assertEquals(384, webpSize(store().fileFor(art.sha256, closeUp = false)!!)!!.first)
    }

    // --- the real cwebp and dwebp (CI and the Docker stacks) ------------------

    @Test
    fun `F-0161-A the real tools convert a PNG and a JPEG, and a new upload, to WebP that dwebp reads`() {
        assumeTrue(
            CwebpEncoder.shared.available && DwebpDecoder.shared.available,
            "SKIPPED: cwebp and dwebp are not installed here (CI's server-tests job installs them)",
        )
        val image = scan(745, 1040)
        val old = ArtStore(data, missing)
        val png = File(dir, "card.png").also { ImageIO.write(image, "png", it) }
        val jpeg = File(dir, "card.jpg").also { ZoomCopy.write(scan(744, 1040), it) }
        val shas = listOf(png, jpeg).map { assertIs<ArtResult.Ok>(old.store(it, "real_cards/${it.name}")).art.sha256 }
        val real = ArtStore(data)

        val report = WebpOnly(real, log, graceMillis = 0, progress = WebpOnlyProgress()).run()

        assertEquals(0, report.failed)
        assertEquals(2, report.encoded, "no WebP close-ups existed, so both were encoded at 90")
        for (sha in shas) {
            val original = real.originalPath(sha)
            assertEquals("webp", original.extension)
            val decoded = DwebpDecoder.shared.decode(original)
            assertTrue(decoded.width >= 744 && decoded.height == 1040)
            assertEquals(384, DwebpDecoder.shared.decode(real.fileFor(sha, closeUp = false)!!).width)
        }
        assertTrue(real.originalPath(shas[0]).length() < png.length(), "lighter than the PNG")
        val fresh = File(dir, "fresh.png").also { ImageIO.write(scan(500, 700), "png", it) }
        val stored = assertIs<ArtResult.Ok>(real.store(fresh, "real_cards/fresh.png")).art
        assertEquals("webp", real.originalPath(stored.sha256).extension)
        assertEquals(500, DwebpDecoder.shared.decode(real.originalPath(stored.sha256)).width)
    }
}

/** Writes a WebP header (VP8X) of the size it is handed, [weight] bytes long, and remembers each quality. */
internal class StandInEncoder0161(
    private val weight: Int = 2_000,
) : WebpEncoder {
    val qualities = mutableListOf<Int>()
    var failAfter = Int.MAX_VALUE

    override fun encode(
        image: BufferedImage,
        target: File,
    ) = encodeAt(image, target, CwebpEncoder.QUALITY)

    override fun encodeAt(
        image: BufferedImage,
        target: File,
        quality: Int,
    ) {
        if (qualities.size >= failAfter) error("the server stopped here")
        qualities += quality
        target.parentFile.mkdirs()
        target.writeBytes(webpBytes0161(image.width, image.height, weight + quality))
    }
}

/** Hands back opaque pixels of the size the header says. */
internal class StandInDecoder0161 : WebpDecoder {
    override fun decode(source: File): BufferedImage {
        val (width, height) = checkNotNull(webpSize(source)) { "not a WebP" }
        return BufferedImage(width, height, BufferedImage.TYPE_INT_RGB)
    }
}

private const val WEBP_HEADER_0161 = 30

/** A WebP header (VP8X) of this size, padded to [weight] bytes. */
internal fun webpBytes0161(
    width: Int,
    height: Int,
    weight: Int,
): ByteArray {
    val header =
        ByteBuffer.allocate(WEBP_HEADER_0161).order(ByteOrder.LITTLE_ENDIAN).apply {
            put("RIFF".toByteArray())
            putInt(weight - 8)
            put("WEBPVP8X".toByteArray())
            putInt(10)
            putInt(0)
            listOf(width - 1, height - 1).forEach {
                put(it.toByte())
                put((it shr 8).toByte())
                put((it shr 16).toByte())
            }
        }
    // Noise, as a real picture's bytes are: they do not compress.
    return header.array() + Random(weight).nextBytes(weight - WEBP_HEADER_0161)
}
