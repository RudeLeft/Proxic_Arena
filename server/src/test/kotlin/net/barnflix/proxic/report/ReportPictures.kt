package net.barnflix.proxic.report

import java.awt.Color
import java.awt.image.BufferedImage
import java.io.ByteArrayOutputStream
import java.util.Base64
import java.util.Random
import javax.imageio.ImageIO

/** A real picture of [width] by [height], orange, as [format]. */
internal fun realPicture(
    format: String = "jpeg",
    width: Int = 60,
    height: Int = 40,
): ByteArray {
    val image = BufferedImage(width, height, BufferedImage.TYPE_INT_RGB)
    image.createGraphics().apply {
        color = Color.ORANGE
        fillRect(0, 0, width, height)
        dispose()
    }
    return ByteArrayOutputStream().also { ImageIO.write(image, format, it) }.toByteArray()
}

/** A real JPEG with something else put after its end, [bytes] long in all, as base64. */
internal fun jpegOf(bytes: Int): String {
    val noise = ByteArray(bytes).also { Random(11).nextBytes(it) }
    realPicture().copyInto(noise)
    return Base64.getEncoder().encodeToString(noise)
}
