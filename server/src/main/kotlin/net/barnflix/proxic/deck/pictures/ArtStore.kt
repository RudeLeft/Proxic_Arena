package net.barnflix.proxic.deck.pictures

import net.barnflix.proxic.base.PlayerWords
import net.barnflix.proxic.deck.pack.PackageLimits
import java.awt.image.BufferedImage
import java.io.File
import java.security.MessageDigest
import java.util.UUID

// Validated, de-duplicated card art — PHASE_02 §2.53, §2.57, §2.134,
// §2.135.
//
// Art is CONTENT-ADDRESSED: one file per distinct image, shared by
// every deck that uses it. §2.57 describes art living under each
// deck's directory; §2.135 (added 2026-10-15) supersedes that for
// storage, because every deck containing Lightning Bolt would
// otherwise carry its own copy and five players with several decks
// each is tens of gigabytes of identical files.
//
// De-duplication is STORAGE ONLY. Access stays per match and per
// viewer (Phase 6 §6.122); nothing here grants a player the ability
// to enumerate art they have no right to see.

data class StoredArt(
    val sha256: String,
    val byteSize: Long,
    val width: Int,
    val height: Int,
)

sealed interface ArtResult {
    data class Ok(
        val art: StoredArt,
    ) : ArtResult

    data class Rejected(
        val code: String,
        val detail: String,
    ) : ArtResult
}

class ArtStore(
    private val dataRoot: File,
    /** Spec 0121 -- the WebP writer: libwebp's `cwebp`, or a stand-in in tests. */
    private val encoder: WebpEncoder = CwebpEncoder.shared,
    /** Spec 0147 -- the WebP reader for the Deck Builder's WebP pictures: libwebp's `dwebp`, or a stand-in. */
    private val decoder: WebpDecoder = DwebpDecoder.shared,
) {
    private val originals = File(dataRoot, "art/original")
    private val display = File(dataRoot, "art/display")

    /**
     * Display derivative width.
     *
     * §2.134 measured the problem: sources are 745x1040 and a card
     * draws at 97.5x136.5 on a 1920x1080 battlefield. The cost being
     * avoided is DECODE, not disk — the old project spent 82 ms a
     * frame rebuilding card faces and capped the client at 12 fps.
     *
     * The sizes that matter:
     *
     * ```text
     *   1920x1080 card   97.5 x 136.5      2x = 195 x 273
     *   2560x1440 card  130.0 x 182.0      2x = 260 x 364
     *   source                             745 x 1040  (0.77 MP)
     * ```
     *
     * 384 covers 2x on a 1440p board with headroom, and is 0.21 MP —
     * **3.7x fewer pixels** than the source.
     *
     * A first attempt used 512, which was only 2x fewer pixels and,
     * measured, produced 585-974 KB files: BIGGER than the four
     * sources that were already small. Java's PNG writer is not
     * clever, so a generous width buys nothing and costs disk.
     *
     * The ORIGINAL is kept for the zoom view, which is the one place
     * the extra pixels are actually seen.
     *
     * Spec 0051: the copy is a JPEG now (ZoomCopy's writer, scaled), not
     * a PNG: 384 wide either way, a fraction of the bytes.
     *
     * Spec 0121: a WebP at quality 80 now, 384 wide (or the picture's own
     * width when it is narrower), about a third lighter again.
     */
    private val displayWidth = 384

    /**
     * Validate a WebP card picture or art crop and store it, returning its
     * content hash.
     *
     * §2.53: the extension is not trusted. The bytes are decoded,
     * and a file that does not decode is rejected — which also means
     * a "picture" that is really a script or a payload never reaches
     * disk under a name the browser might serve.
     *
     * Spec 0147: the Deck Builder's WebP card picture (its close-up, made
     * once from the scan) is read by [decoder] and kept as it came, and it IS
     * its own close-up: never squeezed again. Only its 384-wide table copy
     * is made ([PictureCopies]). A picture already stored with its copy is
     * recognised by its hash before anything is decoded: identical bytes
     * were decoded and checked when they first came.
     *
     * Spec 0165 (owner 2026-12-07, step 2 of spec 0161): a WebP is the only
     * kind taken. A package with a PNG or a JPEG never gets here (refused
     * whole by [PackageInspector], `OLD_PICTURE_FORMAT`); this checks the
     * first bytes, so a PNG or a JPEG renamed `.webp` is refused as not a
     * WebP. Pictures sent as PNG or JPEG before spec 0161 are WebP on the
     * server now (its one-time job) and keep their address, the hash of the
     * bytes as first sent.
     */
    fun store(
        source: File,
        member: String,
    ): ArtResult {
        // Spec 0114 (W2-086, W2-087): each problem names the card, never
        // the file inside the deck file, and says sizes as a player would.
        val card = "The picture for ${pictureName(member)}"
        if (source.length() > PackageLimits.MAX_ENTRY_BYTES) {
            return ArtResult.Rejected(
                "IMAGE_TOO_LARGE",
                "$card is too big (${PlayerWords.megabytes(source.length())}; " +
                    "the most is ${PlayerWords.megabytes(PackageLimits.MAX_ENTRY_BYTES)}).",
            )
        }

        // Magic bytes first: cheap, and refuses the obvious case
        // before handing anything to an image decoder.
        val header = ByteArray(WEBP_SIGNATURE_BYTES)
        val headerRead = source.inputStream().use { it.readNBytes(header, 0, header.size) }
        if (!isWebp(header, headerRead)) {
            return ArtResult.Rejected("NOT_A_PICTURE", "$card is not a WebP file.")
        }

        // The size, from the header, BEFORE decoding (2026-10-22 review).
        // A picture of one colour compresses about a thousand to one, so a
        // file well under the byte limit can claim 40,000 x 40,000 and
        // decode to gigabytes -- the server's memory, for everyone.
        val claimed = runCatching { webpSize(source) }.getOrNull()
        if (claimed == null || !reasonable(claimed.first, claimed.second)) {
            return ArtResult.Rejected(
                "UNREASONABLE_DIMENSIONS",
                claimed?.let { sizeWords(card, it.first, it.second) } ?: "$card has no size we can read.",
            )
        }

        val sha = sha256(source)
        // Spec 0161: a picture is found by its hash whatever kind it was
        // sent as -- a PNG sent before is a WebP now, under the same address.
        val existing = originalPath(sha).takeIf { it.isFile }
        if (existing != null && !needsCopies(existing)) {
            // Spec 0052: stored again, so not "unused for 30 days" -- the
            // weekly clean-up leaves a picture with a fresh time alone.
            existing.setLastModified(System.currentTimeMillis())
            return ArtResult.Ok(StoredArt(sha, existing.length(), claimed.first, claimed.second))
        }

        val image: BufferedImage =
            decode(source)
                ?: return ArtResult.Rejected("UNDECODABLE_IMAGE", "$card could not be opened.")

        if (!reasonable(image.width, image.height)) {
            return ArtResult.Rejected("UNREASONABLE_DIMENSIONS", sizeWords(card, image.width, image.height))
        }

        // Already stored by another deck, or by this one: content
        // addressing makes the write idempotent, which is what lets
        // a failed import leave art behind harmlessly.
        val original = existing ?: keep(source, sha)

        makeCopies(sha, image, original)

        return ArtResult.Ok(StoredArt(sha, original.length(), image.width, image.height))
    }

    /**
     * A new picture's original, kept as it came (spec 0165: always a WebP),
     * through a partial file, so a half-written original is never served.
     * Spec 0241 -- a partial of this send's own: two sends of one picture at
     * once shared a name, so one could move the other's half-written file
     * into place, or fail because it had gone.
     */
    private fun keep(
        source: File,
        sha: String,
    ): File {
        val target = originalPath(sha)
        target.parentFile.mkdirs()
        val partial = partialOf(target)
        try {
            source.copyTo(partial)
            check(movedInto(partial, target)) { "could not move picture $sha into place" }
        } finally {
            partial.delete()
        }
        return target
    }

    /** Spec 0121 -- the table's copy: which file, and making it. */
    internal val copies = PictureCopies(display, encoder, displayWidth)

    /**
     * The table's copy, only when missing: a WebP at quality 80, 384 wide
     * (spec 0121). Since spec 0147 every original is its own close-up.
     */
    internal fun makeCopies(
        sha: String,
        image: BufferedImage,
        original: File,
    ) = copies.make(sha, image, original)

    /**
     * A WebP's pixels, read by [decoder] (libwebp's `dwebp`); null when it
     * cannot be read -- including when `dwebp` is not on this machine, where
     * no picture can be taken at all (spec 0165; `DwebpDecoder` logs it).
     */
    internal fun decode(source: File): BufferedImage? = runCatching { decoder.decode(source) }.getOrNull()

    /** Whether a stored original still lacks its table copy ([PictureCopies.needed]). */
    internal fun needsCopies(original: File): Boolean = copies.needed(original)

    /**
     * The stored original: since spec 0165 always `<sha>.webp`, fanned out
     * by the hash's first two characters so no directory holds 100,000
     * files. (Spec 0161's one-time job turned every PNG and JPEG original
     * into a WebP under the same hash.)
     */
    fun originalPath(sha256: String): File = File(File(originals, sha256.substring(0, 2)), "$sha256.$WEBP")

    /** The table's copy (a WebP since spec 0121); it may not exist. */
    fun displayPath(sha256: String): File = copies.table(sha256)

    /**
     * The file to serve, for every picture address (spec 0052's one address
     * and the old per-match and per-deck ones). The close-up is the original
     * (spec 0147, and since spec 0161 every original); the table gets its
     * WebP copy, or the original when no copy was made or none was lighter.
     */
    fun fileFor(
        sha256: String,
        closeUp: Boolean,
    ): File? {
        val copy = if (closeUp) null else displayPath(sha256).takeIf { it.isFile }
        return copy ?: originalPath(sha256).takeIf { it.isFile }
    }

    private fun sha256(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { stream ->
            val buffer = ByteArray(64 * 1024)
            while (true) {
                val read = stream.read(buffer)
                if (read <= 0) break
                digest.update(buffer, 0, read)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }

    companion object {
        private const val WEBP = "webp"

        /** A WebP begins `RIFF`, four bytes of length, then `WEBP`. */
        private fun isWebp(
            header: ByteArray,
            length: Int,
        ): Boolean =
            length >= WEBP_SIGNATURE_BYTES &&
                String(header, 0, RIFF.length, Charsets.US_ASCII) == RIFF &&
                String(header, WEBP_AT, WEBP_TAG.length, Charsets.US_ASCII) == WEBP_TAG

        private const val RIFF = "RIFF"
        private const val WEBP_TAG = "WEBP"
        private const val WEBP_AT = 8
        private const val WEBP_SIGNATURE_BYTES = 12

        /** A card image smaller than this is not a card image. */
        private const val MIN_DIMENSION = 50

        /** 745x1040 is the observed source; this leaves generous room. */
        private const val MAX_DIMENSION = 4000

        /** "The picture for Foo is too big (9000 by 9000 pixels)." or "... too small (...)". */
        private fun sizeWords(
            card: String,
            width: Int,
            height: Int,
        ): String {
            val big = width > MAX_DIMENSION || height > MAX_DIMENSION
            return "$card is too ${if (big) "big" else "small"} ($width by $height pixels)."
        }

        private fun reasonable(
            width: Int,
            height: Int,
        ) = width in MIN_DIMENSION..MAX_DIMENSION && height in MIN_DIMENSION..MAX_DIMENSION

        /** SHA-256 of a byte stream, for the package checksum (§2.72). */
        fun sha256Of(file: File): String = ArtStore(File(".")).sha256(file)
    }
}

/** Spec 0241 -- where this one write of [target] is made before it is moved into place. */
internal fun partialOf(target: File): File = File(target.parentFile, "${target.name}.${UUID.randomUUID()}.part")

/**
 * [partial] moved to [target], or [target] there already: the name is the
 * picture's hash, so whoever was first wrote the same picture (Windows
 * refuses to replace it).
 */
internal fun movedInto(
    partial: File,
    target: File,
): Boolean = partial.renameTo(target) || target.isFile

/** [file] kept as [target], copied when it can't be moved there: whole, or not at all. */
internal fun placed(
    file: File,
    target: File,
    copy: (File, File) -> Unit = { from, to -> from.copyTo(to) },
) {
    target.parentFile.mkdirs()
    if (movedInto(file, target)) return
    val partial = partialOf(target)
    try {
        copy(file, partial)
        check(movedInto(partial, target)) { "could not keep $target" }
    } finally {
        partial.delete()
    }
}
