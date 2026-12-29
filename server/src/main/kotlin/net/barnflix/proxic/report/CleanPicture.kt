package net.barnflix.proxic.report

import java.awt.Color
import java.awt.image.BufferedImage
import java.io.ByteArrayOutputStream
import javax.imageio.IIOImage
import javax.imageio.ImageIO
import javax.imageio.ImageWriteParam

/**
 * A report's picture, opened and saved afresh as a JPEG: only what can be
 * seen is kept. What a photo carries beside it (where it was taken) and
 * anything put after the picture's end never reach the disk or an email.
 */
internal object CleanPicture {
    const val NOT_OPENED = "That picture couldn't be opened. Choose another PNG or JPEG."
    private const val MOST_ON_A_SIDE = 8_000

    /** A 6K screen is 20 million: past this, a small file is made to fill the memory. */
    private const val MOST_PIXELS = 40_000_000L
    private const val QUALITY = 0.92f

    /** One at a time: a big picture opened is a hundred megabytes. */
    @Synchronized
    fun of(sent: ByteArray): ByteArray {
        val seen = runCatching { read(sent) }.getOrNull() ?: throw ReportRefused(NOT_OPENED)
        return jpeg(seen)
    }

    /** Null when it is no picture, or too many pixels: its size is read before any of it is opened. */
    private fun read(sent: ByteArray): BufferedImage? =
        ImageIO.createImageInputStream(sent.inputStream()).use { input ->
            val reader = ImageIO.getImageReaders(input).asSequence().firstOrNull() ?: return null
            try {
                reader.input = input
                val width = reader.getWidth(0)
                val height = reader.getHeight(0)
                val small = maxOf(width, height) <= MOST_ON_A_SIDE && width.toLong() * height <= MOST_PIXELS
                if (small) reader.read(0) else null
            } finally {
                reader.dispose()
            }
        }

    private fun jpeg(seen: BufferedImage): ByteArray {
        // A JPEG has no see-through parts: they are white.
        val flat = BufferedImage(seen.width, seen.height, BufferedImage.TYPE_INT_RGB)
        flat.createGraphics().apply {
            drawImage(seen, 0, 0, Color.WHITE, null)
            dispose()
        }
        val out = ByteArrayOutputStream()
        val writer = ImageIO.getImageWritersByFormatName("jpeg").next()
        try {
            val how =
                writer.defaultWriteParam.apply {
                    compressionMode = ImageWriteParam.MODE_EXPLICIT
                    compressionQuality = QUALITY
                }
            ImageIO.createImageOutputStream(out).use {
                writer.output = it
                writer.write(null, IIOImage(flat, null, null), how)
            }
        } finally {
            writer.dispose()
        }
        return out.toByteArray()
    }
}
