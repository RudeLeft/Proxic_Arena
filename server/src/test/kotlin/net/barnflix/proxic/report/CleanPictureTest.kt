package net.barnflix.proxic.report

import java.io.ByteArrayInputStream
import java.util.zip.CRC32
import javax.imageio.ImageIO
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/** What a report keeps of the picture it was sent. */
class CleanPictureTest {
    private fun refused(sent: ByteArray) {
        val refusal = assertFailsWith<ReportRefused> { CleanPicture.of(sent) }
        assertEquals("That picture couldn't be opened. Choose another PNG or JPEG.", refusal.message)
    }

    @Test
    fun `a PNG and a JPEG are kept as the same picture, saved afresh`() {
        for (format in listOf("png", "jpeg")) {
            val kept = ImageIO.read(ByteArrayInputStream(CleanPicture.of(realPicture(format))))
            assertEquals(60 to 40, kept.width to kept.height, format)
            val middle = java.awt.Color(kept.getRGB(30, 20))
            assertTrue(middle.red > 240 && middle.green in 180..220 && middle.blue < 20, "$format: $middle")
        }
    }

    @Test
    fun `what is hidden beside or after the picture is gone`() {
        val secret = "GPS 39.7392 -104.9903"
        val real = realPicture()
        // A photo's own note (APP1), straight after the two bytes every JPEG starts with.
        val note = secret.toByteArray()
        val size = note.size + 2
        val beside = real.copyOf(2) + byteArrayOf(-1, 0xE1.toByte(), 0, size.toByte()) + note + real.drop(2)
        val after = real + "<script>$secret</script>".toByteArray()
        for (sent in listOf(beside, after)) {
            assertTrue(String(sent, Charsets.ISO_8859_1).contains(secret))
            assertFalse(String(CleanPicture.of(sent), Charsets.ISO_8859_1).contains(secret))
        }
    }

    @Test
    fun `a file that only starts like a picture is refused`() {
        refused(byteArrayOf(-1, 0xD8.toByte(), -1) + ByteArray(5_000) { 7 })
        refused(realPicture("png").copyOf(40))
        refused("not a picture at all".toByteArray())
    }

    @Test
    fun `a small file that claims a huge picture is refused before it is opened`() {
        val png = realPicture("png")

        // The width and height a PNG says in its first part, with that part's own sum put right.
        fun claiming(
            width: Int,
            height: Int,
        ): ByteArray {
            val claim = java.nio.ByteBuffer.wrap(png.copyOf())
            claim.putInt(16, width).putInt(20, height)
            val sum = CRC32().apply { update(claim.array(), 12, 17) }
            return claim.putInt(29, sum.value.toInt()).array()
        }
        refused(claiming(30_000, 30_000))
        refused(claiming(8_001, 10))
        refused(claiming(8_000, 8_000))
    }
}
