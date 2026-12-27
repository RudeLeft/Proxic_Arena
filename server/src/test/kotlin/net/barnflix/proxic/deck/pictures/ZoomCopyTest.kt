package net.barnflix.proxic.deck.pictures

import java.awt.Color
import java.awt.image.BufferedImage
import java.io.File
import java.nio.file.Files
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * Spec 0015, 0051 and 0121 -- the copy: the picture scaled, its see-through
 * corners in the border colour, handed to the WebP encoder. Spec 0165: the
 * JPEG writer is gone, and the close-up is always the original.
 */
class ZoomCopyTest {
    /** A card-shaped scan: noisy art (as real scans are), a red border, and see-through corners. */
    private fun scan(): BufferedImage {
        val image = BufferedImage(744, 1040, BufferedImage.TYPE_INT_ARGB)
        val random = Random(7)
        for (y in 0 until image.height) {
            for (x in 0 until image.width) {
                val border = x < 30 || y < 30 || x >= image.width - 30 || y >= image.height - 30
                val rgb = if (border) Color(160, 20, 20).rgb else Color(random.nextInt(256), 90, 140).rgb
                image.setRGB(x, y, rgb)
            }
        }
        for (y in 0 until 12) for (x in 0 until 12) image.setRGB(x, y, 0) // a see-through corner
        return image
    }

    @Test
    fun `the copy is scaled with the corners in the border colour`() {
        val dir = Files.createTempDirectory("zoom").toFile()
        val handed = mutableListOf<BufferedImage>()
        ZoomCopy.writeWebp(scan(), File(dir, "copy.webp"), { image, _ -> handed += image }, 384)

        val copy = handed.single()
        assertEquals(384 to 536, copy.width to copy.height)
        val corner = Color(copy.getRGB(1, 1))
        val bordered = corner.red > 120 && corner.green < 70 && corner.blue < 70
        assertTrue(bordered, "the corner took the border colour: $corner")
    }

    @Test
    fun `a close-up is served the original, and the table its copy`() {
        val dir = Files.createTempDirectory("art").toFile()
        val store =
            ArtStore(
                dir,
                encoder = { image, target -> TestWebp.write(target, image.width, image.height) },
                decoder = StandInWebpDecoder(),
            )
        val card = File(dir, "card.webp").also { it.writeBytes(TestWebp.solid(744, 1040, 0xa01414) + ByteArray(9_000)) }
        val sha = (store.store(card, "real_cards/Card [SET].webp") as ArtResult.Ok).art.sha256

        assertEquals(store.originalPath(sha), store.fileFor(sha, closeUp = true))
        assertEquals(store.displayPath(sha), store.fileFor(sha, closeUp = false))
        store.displayPath(sha).delete()
        assertEquals(store.originalPath(sha), store.fileFor(sha, closeUp = false), "falls back to the original")
    }
}
