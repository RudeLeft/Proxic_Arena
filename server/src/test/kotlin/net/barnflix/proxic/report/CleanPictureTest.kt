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

    @Test
    fun `a photo with a video after it is kept, and one drawn in endless steps is refused`() {
        val step = byteArrayOf(-1, 0xDA.toByte(), 0, 2)
        val real = realPicture()
        CleanPicture.of(real + ByteArray(step.size * 200) { step[it % step.size] })
        refused(real.copyOf(2) + ByteArray(step.size * 200) { step[it % step.size] } + real.drop(2))
    }

    @Test
    fun `a picture whose every pixel takes 6 bytes is refused when it would fill the memory`() {
        // The same picture is kept at 3 bytes a pixel.
        refused(blackPng(5_200, bits = 16))
        assertEquals(5_200, ImageIO.read(ByteArrayInputStream(CleanPicture.of(blackPng(5_200, bits = 8)))).width)
    }

    /** A real PNG, [side] by [side], all black. */
    private fun blackPng(
        side: Int,
        bits: Int,
    ): ByteArray {
        val out = java.io.ByteArrayOutputStream()

        fun part(
            name: String,
            data: ByteArray,
        ) {
            val named = name.toByteArray() + data
            val sum = CRC32().apply { update(named) }.value.toInt()
            out.write(
                java.nio.ByteBuffer
                    .allocate(4)
                    .putInt(data.size)
                    .array(),
            )
            out.write(named)
            out.write(
                java.nio.ByteBuffer
                    .allocate(4)
                    .putInt(sum)
                    .array(),
            )
        }
        val packed = java.io.ByteArrayOutputStream()
        java.util.zip.DeflaterOutputStream(packed).use { zip ->
            val row = ByteArray(1 + side * 3 * bits / 8)
            repeat(side) { zip.write(row) }
        }
        out.write(byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A))
        val head =
            java.nio.ByteBuffer
                .allocate(13)
                .putInt(side)
                .putInt(side)
        part("IHDR", head.put(bits.toByte()).put(2).array())
        part("IDAT", packed.toByteArray())
        part("IEND", ByteArray(0))
        return out.toByteArray()
    }
}
