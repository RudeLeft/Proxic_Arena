package net.barnflix.proxic.deck.pictures

import net.barnflix.proxic.base.warnCoded
import org.slf4j.LoggerFactory
import java.awt.image.BufferedImage
import java.io.File

/**
 * A stored picture's table copy in [display], for [ArtStore]: which file it
 * is, and making it.
 *
 * Spec 0121 (owner 2026-11-27): a WebP at quality 80, [tableWidth] wide (or
 * the picture's own width when narrower), made by [encoder] from the decoded
 * original. A copy no smaller than the original is not kept: the original is
 * served instead, and a `<sha>.nowebp` mark says it was tried, so it is not
 * tried again. If the encoder fails or is missing, the import still succeeds
 * and the original is served at the table too, and it is logged: a missing
 * copy is a performance problem, not a failed send.
 *
 * Spec 0165 (step 2 of spec 0161): every original is a WebP and its own
 * close-up, so this makes the table's copy only. The close-up copies (spec
 * 0015's JPEG, spec 0121's WebP) and the JPEG and PNG table copies of
 * earlier specs are no longer made or looked for: spec 0161's one-time job
 * retired every one of them.
 */
internal class PictureCopies(
    private val display: File,
    private val encoder: WebpEncoder,
    /** The table copy's width (ArtStore's 384); a narrower picture keeps its own. */
    private val tableWidth: Int,
) {
    private val log = LoggerFactory.getLogger(ArtStore::class.java)

    /** The table's copy, only when missing (or not yet tried). */
    fun make(
        sha: String,
        image: BufferedImage,
        original: File,
    ) {
        if (done(sha)) return
        val target = table(sha)
        val failure =
            runCatching { ZoomCopy.writeWebp(image, target, encoder, minOf(tableWidth, image.width)) }
                .exceptionOrNull()
        if (failure != null) {
            target.delete()
            // A missing encoder is said once, by the encoder; anything else each time.
            if (failure !is EncoderMissing) {
                log.warnCoded(
                    "PICTURE_COPY_FAILED",
                    "the WebP table copy of picture {} was not made ({}); the picture is served as sent",
                    sha,
                    failure.message,
                )
            }
            return
        }
        if (target.isFile && target.length() >= original.length()) {
            target.delete()
            File(target.parentFile, "$sha.$NO_WEBP").createNewFile()
        }
    }

    /**
     * Whether a stored original still lacks its table copy: until the WebP
     * copy exists (or was found no lighter than the original). Also true for
     * a missing original, which [ArtStore.store] then writes.
     */
    fun needed(original: File): Boolean = !original.isFile || !done(original.nameWithoutExtension)

    /** Spec 0121's WebP table copy. */
    fun table(sha: String): File = file(sha, WEBP)

    /** Done: its WebP exists, or one was found no lighter than the original. */
    private fun done(sha: String): Boolean = file(sha, WEBP).isFile || file(sha, NO_WEBP).isFile

    /** A hash's file in [display], fanned out by its first two characters. */
    private fun file(
        sha: String,
        extension: String,
    ): File = File(File(display, sha.substring(0, 2)), "$sha.$extension")

    companion object {
        /** Spec 0121 -- the mark that a WebP copy was made and was no lighter than the original. */
        const val NO_WEBP = "nowebp"

        private const val WEBP = "webp"
    }
}
