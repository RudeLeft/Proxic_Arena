package net.barnflix.proxic.deck

import org.slf4j.LoggerFactory
import java.awt.image.BufferedImage
import java.io.File

/**
 * Spec 0161 -- a picture's WebP original, for [ArtStore] (on arrival) and
 * [WebpOnly] (the one-time job): made from a PNG or a JPEG, read back by the
 * decoder, and only then put in place.
 */
internal class WebpOriginals(
    private val originals: File,
    private val encoder: WebpEncoder,
    private val decoder: WebpDecoder,
) {
    private val log = LoggerFactory.getLogger(ArtStore::class.java)

    /**
     * Spec 0161 -- a new picture's original: a PNG or a JPEG as a WebP made
     * from it (quality 90 for a card picture, 80 for an art crop), checked by
     * reading it back; a WebP as it came. Only when the WebP tools fail is a
     * PNG or a JPEG kept as it came (logged; the one-time job converts it at
     * the next start): nobody's send is refused for it.
     */
    fun keep(
        source: File,
        kind: String,
        sha: String,
        image: BufferedImage,
        crop: Boolean,
    ): File {
        val folder = File(originals, sha.substring(0, 2))
        folder.mkdirs()
        if (kind != "webp") {
            val webp = File(folder, "$sha.webp")
            val quality = if (crop) CwebpEncoder.QUALITY else CwebpEncoder.ORIGINAL_QUALITY
            val failure = runCatching { write(image, webp, quality) }.exceptionOrNull()
            if (failure == null) return webp
            if (failure !is EncoderMissing && failure !is DecoderMissing) {
                log.warn("picture {} kept as {}: its WebP was not made ({})", sha, kind, failure.message)
            }
        }
        val target = File(folder, "$sha.$kind")
        val partial = File(folder, "${target.name}.part")
        source.copyTo(partial, overwrite = true)
        partial.renameTo(target)
        return target
    }

    /**
     * Spec 0161 -- [image] as a WebP original at [target] at [quality]:
     * written to `<target>.part`, read back by the decoder (its size must
     * match), then renamed into place. Throws, leaving nothing, when any step
     * fails.
     */
    fun write(
        image: BufferedImage,
        target: File,
        quality: Int,
    ) {
        val partial = File(target.parentFile, "${target.name}.part")
        try {
            encoder.encodeAt(ZoomCopy.opaque(image, image.width), partial, quality)
            placeChecked(partial, target, image.width to image.height)
        } finally {
            partial.delete()
        }
    }

    /**
     * Spec 0161 -- [partial], a WebP, read back by the decoder: when its size
     * is [size], renamed to [target]; otherwise an exception.
     */
    fun placeChecked(
        partial: File,
        target: File,
        size: Pair<Int, Int>,
    ) {
        val back = decoder.decode(partial)
        check(back.width to back.height == size) {
            "the WebP read back as ${back.width}x${back.height}, not ${size.first}x${size.second}"
        }
        check(partial.renameTo(target)) { "could not move the WebP into place" }
    }
}
