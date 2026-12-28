package net.barnflix.proxic.deck.pictures

import java.awt.image.BufferedImage
import java.io.ByteArrayOutputStream
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.CopyOnWriteArrayList

/**
 * Spec 0165 -- the tests' card pictures: a real lossless WebP (VP8L) of one
 * colour, written by hand, as `scripts/decks/make-ci-deck.mjs` writes the CI decks'.
 *
 * Since spec 0165 Arena takes WebP card pictures only, and Java has no WebP
 * writer; this is the smallest honest one. Every one of the five prefix codes
 * (green, red, blue, alpha, distance) is a "simple" code of one symbol, so
 * each pixel costs no bits at all: the file is a header and a few bytes,
 * whatever its size. libwebp's `dwebp` (CI) reads it as the colour it says;
 * on a PC without `dwebp` the tests read it with a stand-in decoder
 * ([StandInWebpDecoder]) that gives back the size its header says.
 */
object TestWebp {
    /** A [width] by [height] WebP of the colour [rgb] (0xRRGGBB). */
    fun solid(
        width: Int,
        height: Int,
        rgb: Int,
    ): ByteArray {
        require(width in 1..MAX_SIDE && height in 1..MAX_SIDE) { "a VP8L side is 1 to $MAX_SIDE" }
        val bits = Bits()
        bits.put(SIGNATURE, BYTE)
        bits.put(width - 1, SIDE_BITS)
        bits.put(height - 1, SIDE_BITS)
        bits.put(0, 1) // no alpha used
        bits.put(0, VERSION_BITS) // version 0
        bits.put(0, 1) // no transform
        bits.put(0, 1) // no colour cache
        bits.put(0, 1) // no meta prefix codes
        // Green, red, blue, alpha, distance: one symbol each.
        listOf((rgb shr GREEN) and FF, (rgb shr RED) and FF, rgb and FF, FF, 0).forEach { bits.simpleCode(it) }
        return riff(bits.bytes())
    }

    /** [solid] written to [file]. */
    fun write(
        file: File,
        width: Int = 60,
        height: Int = 84,
        rgb: Int = 0x8a3b2a,
    ): File =
        file.also {
            it.parentFile?.mkdirs()
            it.writeBytes(solid(width, height, rgb))
        }

    private fun riff(vp8l: ByteArray): ByteArray {
        val padded = vp8l.size + (vp8l.size and 1)
        val buffer = ByteBuffer.allocate(RIFF_HEADER + padded).order(ByteOrder.LITTLE_ENDIAN)
        buffer.put("RIFF".toByteArray(Charsets.US_ASCII))
        buffer.putInt(RIFF_HEADER - CHUNK_HEADER + padded)
        buffer.put("WEBPVP8L".toByteArray(Charsets.US_ASCII))
        buffer.putInt(vp8l.size)
        buffer.put(vp8l)
        return buffer.array()
    }

    /** Bits written least significant first, as VP8L reads them. */
    private class Bits {
        private val out = ByteArrayOutputStream()
        private var pending = 0L
        private var count = 0

        fun put(
            value: Int,
            width: Int,
        ) {
            pending = pending or ((value.toLong() and ((1L shl width) - 1)) shl count)
            count += width
            while (count >= BYTE) {
                out.write((pending and FF.toLong()).toInt())
                pending = pending ushr BYTE
                count -= BYTE
            }
        }

        /** A simple prefix code of one symbol: no bits per use. */
        fun simpleCode(symbol: Int) {
            put(1, 1) // simple
            put(0, 1) // one symbol
            if (symbol < 2) {
                put(0, 1)
                put(symbol, 1)
            } else {
                put(1, 1)
                put(symbol, BYTE)
            }
        }

        fun bytes(): ByteArray {
            if (count > 0) put(0, BYTE - count)
            return out.toByteArray()
        }
    }

    private const val SIGNATURE = 0x2f
    private const val BYTE = 8
    private const val SIDE_BITS = 14
    private const val VERSION_BITS = 3
    private const val MAX_SIDE = 1 shl SIDE_BITS
    private const val FF = 0xff
    private const val RED = 16
    private const val GREEN = 8
    private const val RIFF_HEADER = 20
    private const val CHUNK_HEADER = 8
}

/**
 * Spec 0165 -- reads a WebP as opaque pixels of the size its header says, in
 * one colour: what the tests need where `dwebp` is not installed (this PC).
 * The real `dwebp` reads [TestWebp]'s files in CI.
 */
class StandInWebpDecoder(
    private val rgb: Int = 0xa01414,
) : WebpDecoder {
    // Spec 0276: ArtStoreTest decodes from eight threads at once, and a plain list
    // added to at once can throw -- which the store reports as a picture that
    // could not be opened.
    val read: MutableList<File> = CopyOnWriteArrayList()

    override fun decode(source: File): BufferedImage {
        read += source
        val (width, height) = checkNotNull(webpSize(source)) { "not a WebP" }
        val image = BufferedImage(width, height, BufferedImage.TYPE_INT_RGB)
        for (y in 0 until height) for (x in 0 until width) image.setRGB(x, y, rgb)
        return image
    }
}

/** Spec 0165 -- whether libwebp's `dwebp` is on this machine (CI: yes; the owner's PC: no). */
val dwebpHere: Boolean get() = DwebpDecoder.shared.available
