package net.barnflix.proxic.cards

import net.barnflix.proxic.deck.pictures.DwebpDecoder
import org.junit.jupiter.api.Assumptions.assumeTrue
import java.awt.image.BufferedImage
import java.io.File
import java.util.UUID
import javax.imageio.ImageIO
import kotlin.math.log10
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * Spec 0270, F-0270-H (AGENTS CARD-003, Decision 147) -- the real `cwebp`'s
 * three pictures from a PNG and an art crop drawn like Scryfall's (no card
 * artwork in git, GIT-001; `resources/pictures/README.md`), for a two-faced
 * card, a split card, a borderless card, a token and a white-bordered card: the
 * close-up keeps the PNG's size and its see-through corners, the table
 * picture is 384 wide with them too, the crop keeps the crop's size; and
 * inside the card every picture matches what the Windows Deck Builder makes
 * from the same files (its corners are filled in one colour: the one
 * difference Decision 147 chose). Needs `cwebp` and `dwebp` (CI installs
 * them; the image carries them).
 */
class PictureMakerTest {
    private val folder = File("build/test-picture-maker/" + UUID.randomUUID())

    @AfterTest
    fun clean() {
        folder.deleteRecursively()
    }

    private fun resource(name: String): File {
        val file = File(folder, "in/$name")
        file.parentFile.mkdirs()
        requireNotNull(javaClass.getResourceAsStream("/pictures/$name")) { "no test picture $name" }.use { input ->
            file.outputStream().use { input.copyTo(it) }
        }
        return file
    }

    private fun webp(file: File): BufferedImage = DwebpDecoder.shared.decode(file)

    @Test
    fun `F-0270-H the three pictures keep the card's size and corners and match the Windows app's inside the card`() {
        val maker = CwebpPictureMaker()
        assumeTrue(
            runCatching { ProcessBuilder("cwebp", "-version").start().waitFor() == 0 }.getOrDefault(false) &&
                DwebpDecoder.shared.available,
            "SKIPPED: cwebp is not installed here (CI's server-tests job installs it)",
        )
        for (card in CARDS) {
            val png = resource("$card.png")
            val crop = resource("$card-crop.jpg")
            val made = maker.make(png, crop, File(folder, "out/$card"))
            val scan = ImageIO.read(png)
            val closeUp = webp(made.closeUp)
            val table = webp(made.table)
            val ours = webp(made.crop!!)
            val windows = webp(resource("windows/$card.webp"))
            val windowsCrop = webp(resource("windows/$card-crop.webp"))

            assertEquals(scan.width to scan.height, closeUp.width to closeUp.height, "$card: the close-up's size")
            assertEquals(CwebpPictureMaker.TABLE_WIDTH, table.width, "$card: the table picture's width")
            val height = scan.height * CwebpPictureMaker.TABLE_WIDTH.toDouble() / scan.width
            assertTrue(
                kotlin.math.abs(table.height - height) <= 1.0,
                "$card: not stretched (${table.height} for $height)",
            )
            val jpeg = ImageIO.read(crop)
            assertEquals(jpeg.width to jpeg.height, ours.width to ours.height, "$card: the crop's size")

            // The corners: see-through where Scryfall's are, opaque where the card is.
            val corners = mismatchedAlpha(scan, closeUp)
            assertTrue(corners.second > 300, "$card: the PNG has see-through corners (${corners.second} pixels)")
            assertEquals(0, corners.first, "$card: the close-up keeps every see-through and every opaque pixel")
            assertTrue(
                alpha(table, 0, 0) == 0 && alpha(table, table.width - 1, table.height - 1) == 0,
                "$card: table corners",
            )
            assertEquals(
                255,
                alpha(table, table.width / 2, table.height / 2),
                "$card: the table picture's card is opaque",
            )
            assertEquals(
                255,
                alpha(windows, 0, 0),
                "$card: the Windows app fills its corners (what Decision 147 drops)",
            )

            // Inside the card: as close to Scryfall's PNG as the Windows app's, and close to the Windows app's.
            val toScan = psnr(closeUp, scan, scan)
            val windowsToScan = psnr(windows, scan, scan)
            assertTrue(
                toScan >= windowsToScan - 0.5,
                "$card: close-up $toScan dB vs the Windows app's $windowsToScan dB",
            )
            assertTrue(
                psnr(closeUp, windows, scan) >= 36.0,
                "$card: the close-up matches the Windows app's inside the card",
            )
            assertTrue(psnr(ours, windowsCrop, null) >= 36.0, "$card: the art crop matches the Windows app's")
        }
    }

    private fun alpha(
        image: BufferedImage,
        x: Int,
        y: Int,
    ) = image.getRGB(x, y) ushr ALPHA_SHIFT

    /** Pixels whose see-through-ness differs from [scan]'s, and how many of [scan]'s are see-through. */
    private fun mismatchedAlpha(
        scan: BufferedImage,
        made: BufferedImage,
    ): Pair<Int, Int> {
        var wrong = 0
        var clear = 0
        for (y in 0 until scan.height) {
            for (x in 0 until scan.width) {
                val want = alpha(scan, x, y)
                val got = alpha(made, x, y)
                if (want == 0) clear++
                val clearKept = want != 0 || got == 0
                val opaqueKept = want != OPAQUE || got == OPAQUE
                if (!clearKept || !opaqueKept) wrong++
            }
        }
        return wrong to clear
    }

    /** Peak signal to noise of [a] against [b], over [mask]'s opaque pixels (or every pixel). */
    private fun psnr(
        a: BufferedImage,
        b: BufferedImage,
        mask: BufferedImage?,
    ): Double {
        var sum = 0.0
        var n = 0L
        for (y in 0 until a.height) {
            for (x in 0 until a.width) {
                if (mask != null && alpha(mask, x, y) != 255) continue
                val p = a.getRGB(x, y)
                val q = b.getRGB(x, y)
                for (shift in intArrayOf(16, 8, 0)) {
                    val d = ((p shr shift) and 0xff) - ((q shr shift) and 0xff)
                    sum += d * d
                }
                n += 3
            }
        }
        return 10 * log10(255.0 * 255.0 / (sum / n))
    }

    companion object {
        private val CARDS = listOf("dfc-front", "split", "borderless", "token", "white")
        private const val ALPHA_SHIFT = 24
        private const val OPAQUE = 255
    }
}
