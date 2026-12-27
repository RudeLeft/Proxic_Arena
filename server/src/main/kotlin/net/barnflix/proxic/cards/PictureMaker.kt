package net.barnflix.proxic.cards

import net.barnflix.proxic.deck.pictures.CwebpEncoder
import java.io.File
import java.util.concurrent.TimeUnit

// Spec 0270 (P13-02; AGENTS CARD-003, Decision 147) -- Arena's three pictures
// of a card face, from Scryfall's PNG and art crop.
//
// The close-up is the PNG as it is (745 wide) at WebP 90; the table picture
// is the PNG 384 wide at WebP 80; both keep the PNG's see-through corners
// (Decision 147 q1 E: no fill colour, the page's frames round to the card).
// The art crop is Scryfall's crop at WebP 80. Resizing and WebP only:
// nothing is cropped, stretched, blurred, sharpened or recoloured.
//
// libwebp's `cwebp` (in the image already, ENV-005) reads the PNG and the
// JPEG itself, one child process per picture at the lowest priority
// (`nice -n 19`), so games get the processor first and no picture is decoded
// inside the server's own process (a crash in native code stays in its own).

/** The three pictures made for one face. */
data class FacePictures(
    val closeUp: File,
    val table: File,
    /** Null when Scryfall has no art crop for the face. */
    val crop: File?,
)

/** Makes a face's three WebP pictures; throws when it could not. */
fun interface PictureMaker {
    /** From [png] (and [crop], a JPEG, when there is one) into [folder]. */
    fun make(
        png: File,
        crop: File?,
        folder: File,
    ): FacePictures
}

class CwebpPictureMaker(
    private val command: String = "cwebp",
    private val timeoutSeconds: Long = CwebpEncoder.TIMEOUT_SECONDS,
) : PictureMaker {
    override fun make(
        png: File,
        crop: File?,
        folder: File,
    ): FacePictures {
        folder.mkdirs()
        val closeUp = File(folder, "${png.nameWithoutExtension}.full.webp")
        val table = File(folder, "${png.nameWithoutExtension}.table.webp")
        run(png, closeUp, CLOSE_UP_QUALITY)
        run(png, table, TABLE_QUALITY, listOf("-resize", "$TABLE_WIDTH", "0"))
        val cropped =
            crop?.let {
                File(folder, "${it.nameWithoutExtension}.crop.webp").also { out ->
                    run(it, out, TABLE_QUALITY)
                }
            }
        return FacePictures(closeUp, table, cropped)
    }

    private fun run(
        source: File,
        target: File,
        quality: Int,
        extra: List<String> = emptyList(),
    ) {
        val arguments =
            lowest() +
                listOf(command, "-quiet", "-q", "$quality", "-m", "$METHOD", "-metadata", "none") + extra +
                listOf(source.absolutePath, "-o", target.absolutePath)
        val process =
            ProcessBuilder(arguments)
                .redirectErrorStream(true)
                .redirectOutput(ProcessBuilder.Redirect.DISCARD)
                .start()
        if (!process.waitFor(timeoutSeconds, TimeUnit.SECONDS)) {
            process.destroyForcibly()
            error("$command took longer than $timeoutSeconds s")
        }
        check(process.exitValue() == 0) { "$command failed (exit ${process.exitValue()})" }
        check(target.isFile && target.length() > 0) { "$command wrote nothing" }
    }

    companion object {
        /** Decision 147 q2 A: the close-up at 90, the table picture and the art crop at 80. */
        const val CLOSE_UP_QUALITY = 90
        const val TABLE_QUALITY = 80

        /** ArtStore's table width (spec 0121). */
        const val TABLE_WIDTH = 384
        private const val METHOD = 4

        /** The lowest priority there is: a game's turn never waits on the copy. */
        private const val NICENESS = 19

        private fun lowest(): List<String> =
            listOf("/usr/bin/nice", "/bin/nice")
                .firstOrNull { File(it).canExecute() }
                ?.let { listOf(it, "-n", "$NICENESS") }
                .orEmpty()
    }
}
