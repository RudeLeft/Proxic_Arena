package net.barnflix.proxic.report

import java.awt.Color
import java.awt.image.BufferedImage
import java.awt.image.DataBuffer
import java.io.ByteArrayOutputStream
import javax.imageio.IIOImage
import javax.imageio.ImageIO
import javax.imageio.ImageReader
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

    /** Opened, 4 bytes for each of [MOST_PIXELS]; a pixel can be sent as 8. */
    private const val MOST_BYTES = 4 * MOST_PIXELS

    /** A JPEG drawn in steps has about 10; each step goes over the whole picture again. */
    private const val MOST_STEPS = 30
    private const val STEP = 0xDA.toByte()
    private const val MARKER = 0xFF.toByte()
    private const val START = 0xD8.toByte()
    private const val END = 0xD9.toByte()
    private val RESTARTS = 0xD0.toByte()..0xD7.toByte()
    private const val QUALITY = 0.92f

    /** One at a time: a big picture opened is a hundred megabytes. */
    @Synchronized
    fun of(sent: ByteArray): ByteArray {
        val seen = runCatching { read(sent) }.getOrNull() ?: throw ReportRefused(NOT_OPENED)
        return jpeg(seen)
    }

    /** Null when it is no picture, or too many pixels: its size is read before any of it is opened. */
    private fun read(sent: ByteArray): BufferedImage? {
        if (steps(sent) > MOST_STEPS) return null
        return ImageIO.createImageInputStream(sent.inputStream()).use { input ->
            val reader = ImageIO.getImageReaders(input).asSequence().firstOrNull() ?: return null
            try {
                reader.input = input
                val width = reader.getWidth(0)
                val height = reader.getHeight(0)
                val small = maxOf(width, height) <= MOST_ON_A_SIDE && width.toLong() * height <= MOST_PIXELS
                if (small && width.toLong() * height * bytesAPixel(reader) <= MOST_BYTES) reader.read(0) else null
            } finally {
                reader.dispose()
            }
        }
    }

    /** The steps a JPEG is drawn in, up to its end: what a phone puts after it (a video) is none of them. */
    private fun steps(sent: ByteArray): Int {
        if (sent.size < 2 || sent[0] != MARKER || sent[1] != START) return 0
        var steps = 0
        var at = 2
        while (at + 3 < sent.size && steps <= MOST_STEPS) {
            val kind = sent[at + 1]
            when {
                // Not a part's first byte: the picture's own data, or padding.
                sent[at] != MARKER || kind == MARKER || kind == 0.toByte() || kind in RESTARTS -> {
                    at++
                }

                kind == END -> {
                    break
                }

                else -> {
                    if (kind == STEP) steps++
                    at += 2 + (sent[at + 2].toUByte().toInt() shl Byte.SIZE_BITS) + sent[at + 3].toUByte().toInt()
                }
            }
        }
        return steps
    }

    private fun bytesAPixel(reader: ImageReader): Int {
        // A JPEG doesn't say: it is opened as 3.
        val model = reader.getRawImageType(0)?.sampleModel ?: return 3
        return model.numBands * DataBuffer.getDataTypeSize(model.dataType) / Byte.SIZE_BITS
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
