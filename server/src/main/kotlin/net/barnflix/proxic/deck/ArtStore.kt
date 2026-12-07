package net.barnflix.proxic.deck

import net.barnflix.proxic.PlayerWords
import java.awt.image.BufferedImage
import java.io.File
import java.security.MessageDigest
import javax.imageio.ImageIO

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

    /** Spec 0015 — the close-up copies (WebP since spec 0121, JPEG before), for the zoom views. */
    private val zoom = File(dataRoot, "art/zoom")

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
     * Validate a PNG or a JPEG and store it, returning its content hash.
     *
     * §2.53: the extension is not trusted. The bytes are decoded,
     * and a file that does not decode is rejected — which also means
     * a "PNG" that is really a script or a payload never reaches
     * disk under a name the browser might serve.
     *
     * Spec 0051: a JPEG is accepted as well (the Deck Builder's light
     * card pictures and Scryfall's art crops). Spec 0121 reversed "a JPEG
     * original IS its own close-up": every picture gets a WebP close-up copy
     * (a second encode, quality 80); the original is kept as it came. And a
     * picture already stored with its copies is recognised by its hash
     * before anything is decoded: identical bytes were decoded and
     * checked when they first came.
     *
     * Spec 0147: a WebP card picture is accepted too (the Deck Builder's
     * close-up, made once from the scan). It is read by [decoder] and kept as
     * it came, and it IS its own close-up ([PictureCopies]): never squeezed
     * again.
     *
     * Spec 0161 (owner 2026-12-07, "Everything needs to be webp format"): a
     * PNG or a JPEG is kept as a WebP made from it ([keep]), so the server
     * holds WebP card pictures only; its address is still the hash of the
     * bytes as sent, so a picture is found by that hash whatever kind it is
     * kept as.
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
        val header = ByteArray(PNG_HEADER_BYTES)
        val headerRead = source.inputStream().use { it.readNBytes(header, 0, header.size) }
        val kind =
            kindOf(header, headerRead)
                ?: return ArtResult.Rejected("NOT_A_PICTURE", "$card is not a PNG, JPEG or WebP file.")

        // The size, from the header, BEFORE decoding (2026-10-22 review).
        // A picture of one colour compresses about a thousand to one, so a
        // file well under the byte limit can claim 40,000 x 40,000 and
        // decode to gigabytes -- the server's memory, for everyone. A
        // JPEG's size is read by the decoder's reader without decoding.
        val claimed = claimedSize(kind, header, headerRead, source)
        if (claimed == null || !reasonable(claimed.first, claimed.second)) {
            return ArtResult.Rejected(
                "UNREASONABLE_DIMENSIONS",
                claimed?.let { sizeWords(card, it.first, it.second) } ?: "$card has no size we can read.",
            )
        }

        val sha = sha256(source)
        // Spec 0161: a picture is found by its hash whatever kind it is kept
        // as -- a PNG sent before is a WebP now, under the same address.
        val existing = originalPath(sha).takeIf { it.isFile }
        if (existing != null && !needsCopies(existing)) {
            // Spec 0052: stored again, so not "unused for 30 days" -- the
            // weekly clean-up leaves a picture with a fresh time alone.
            existing.setLastModified(System.currentTimeMillis())
            return ArtResult.Ok(StoredArt(sha, existing.length(), claimed.first, claimed.second))
        }

        val image: BufferedImage =
            decode(source, kind)
                ?: return ArtResult.Rejected("UNDECODABLE_IMAGE", "$card could not be opened.")

        if (!reasonable(image.width, image.height)) {
            return ArtResult.Rejected("UNREASONABLE_DIMENSIONS", sizeWords(card, image.width, image.height))
        }

        // Already stored by another deck, or by this one: content
        // addressing makes the write idempotent, which is what lets
        // a failed import leave art behind harmlessly. Through a
        // partial file, so a half-written original is never served.
        val crop = member.startsWith(PackageInspector.CROP_DIRECTORY)
        val original = existing ?: webpOriginals.keep(source, kind, sha, image, crop)

        makeCopies(sha, image, original)

        return ArtResult.Ok(StoredArt(sha, original.length(), image.width, image.height))
    }

    /** Spec 0161 -- a picture's WebP original: made, checked and put in place. */
    internal val webpOriginals = WebpOriginals(originals, encoder, decoder)

    /** Whether both WebP tools are here: the one-time job (spec 0161) asks before it starts. */
    internal val toolsReady: Boolean
        get() = copies.encoderReady && ((decoder as? DwebpDecoder)?.available ?: true)

    /** Spec 0161 -- where a picture's old files go for 30 days: `art/retired/<folder>/xx/<file>`. */
    internal val retired = File(dataRoot, "art/retired")

    /** Spec 0161 -- the three live folders, for the one-time job. */
    internal val liveFolders: Map<String, File> get() =
        mapOf(
            "original" to originals,
            "display" to display,
            "zoom" to zoom,
        )

    /** Spec 0121 -- the table's and the close-up's copies: which files, and making them. */
    internal val copies = PictureCopies(display, zoom, encoder, displayWidth)

    /**
     * The table's copy and the close-up copy, each only when missing. Shared
     * with the background pass for pictures stored before a copy existed.
     * Since spec 0121 both are WebP at quality 80 ([PictureCopies]).
     */
    internal fun makeCopies(
        sha: String,
        image: BufferedImage,
        original: File,
    ) = copies.make(sha, image, original)

    /** A picture's pixels, by its kind (a stored original's is its extension); null when it cannot be read. */
    internal fun decode(
        source: File,
        kind: String = source.extension,
    ): BufferedImage? =
        if (kind == WEBP) {
            runCatching { decoder.decode(source) }.getOrNull()
        } else {
            runCatching { ImageIO.read(source) }.getOrNull()
        }

    /** Whether a stored original still lacks a copy it should have ([PictureCopies.needed]). */
    internal fun needsCopies(original: File): Boolean = copies.needed(original)

    /** Where a hash's PNG lives, fanned out so no directory holds 100,000 files. */
    fun pathFor(
        root: File,
        sha256: String,
    ): File = File(File(root, sha256.substring(0, 2)), "$sha256.png")

    /**
     * The stored original, a PNG, (spec 0051) a JPEG or (spec 0147) a WebP;
     * the PNG's path when none exists. Spec 0161: the WebP first -- while the
     * one-time job converts a picture its old file and the new WebP both exist
     * for a moment, and the WebP is the one that stays.
     */
    fun originalPath(sha256: String): File {
        val png = pathFor(originals, sha256)
        return listOf(File(png.parentFile, "$sha256.$WEBP"), png, File(png.parentFile, "$sha256.$JPEG"))
            .firstOrNull { it.isFile } ?: png
    }

    /**
     * The table's copy that is served: a WebP since spec 0121, a JPEG since
     * spec 0051, a PNG before; the WebP's path when none exists.
     */
    fun displayPath(sha256: String): File =
        listOf(copies.webp(sha256, closeUp = false), copies.jpegTable(sha256), copies.pngTable(sha256))
            .firstOrNull { it.isFile } ?: copies.webp(sha256, closeUp = false)

    /** Spec 0015's JPEG close-up copy (since spec 0121 made only when the WebP one cannot be). */
    fun zoomPath(sha256: String): File = copies.jpegCloseUp(sha256)

    /**
     * The file to serve, for every picture address (spec 0052's one address
     * and the old per-match and per-deck ones). Spec 0121's order: the WebP
     * copy, then the older JPEG (or PNG) copy, then the original -- which is
     * what exists when no copy was made, or none was lighter.
     */
    fun fileFor(
        sha256: String,
        closeUp: Boolean,
    ): File? {
        val copy =
            if (closeUp) {
                listOf(copies.webp(sha256, closeUp = true), copies.jpegCloseUp(sha256)).firstOrNull { it.isFile }
            } else {
                displayPath(sha256).takeIf { it.isFile }
            }
        return copy ?: originalPath(sha256).takeIf { it.isFile }
    }

    /** Every original, PNG, JPEG or WebP, for filling in copies made after it. */
    val originalFiles: Sequence<File>
        get() = originals.walkTopDown().filter { it.isFile && it.extension in ORIGINAL_KINDS }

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
        private val PNG_MAGIC =
            byteArrayOf(-119, 80, 78, 71, 13, 10, 26, 10)

        /** Spec 0051 -- a JPEG begins with its start-of-image marker and a segment marker. */
        private val JPEG_MAGIC = byteArrayOf(-1, -40, -1)

        private const val PNG = "png"
        private const val JPEG = "jpg"

        /** Spec 0147 -- the Deck Builder's WebP card pictures. */
        private const val WEBP = "webp"
        private val ORIGINAL_KINDS = setOf(PNG, JPEG, WEBP)

        /** The kind of picture its first bytes say: a PNG, a JPEG or (spec 0147) a WebP; null for anything else. */
        private fun kindOf(
            header: ByteArray,
            length: Int,
        ): String? =
            when {
                length >= PNG_MAGIC.size && header.copyOf(PNG_MAGIC.size).contentEquals(PNG_MAGIC) -> PNG
                length >= JPEG_MAGIC.size && header.copyOf(JPEG_MAGIC.size).contentEquals(JPEG_MAGIC) -> JPEG
                isWebp(header, length) -> WEBP
                else -> null
            }

        /**
         * The size a picture's header claims, read without decoding: a PNG's
         * from its IHDR, a WebP's from its frame header, a JPEG's by the
         * decoder's reader.
         */
        private fun claimedSize(
            kind: String,
            header: ByteArray,
            length: Int,
            source: File,
        ): Pair<Int, Int>? =
            when (kind) {
                PNG -> dimensionsOf(header, length)
                WEBP -> runCatching { webpSize(source) }.getOrNull()
                else -> jpegDimensionsOf(source)
            }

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

        /** Signature, IHDR length and type, width, height. */
        private const val PNG_HEADER_BYTES = 24
        private const val IHDR = "IHDR"
        private const val IHDR_TYPE_AT = 12
        private const val IHDR_WIDTH_AT = 16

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

        /** Width and height from the IHDR chunk, which a PNG must begin with; null if it does not. */
        private fun dimensionsOf(
            header: ByteArray,
            length: Int,
        ): Pair<Int, Int>? {
            if (length < PNG_HEADER_BYTES) return null
            val chunk = String(header, IHDR_TYPE_AT, IHDR.length, Charsets.US_ASCII)
            if (chunk != IHDR) return null
            val buffer = java.nio.ByteBuffer.wrap(header)
            return buffer.getInt(IHDR_WIDTH_AT) to buffer.getInt(IHDR_WIDTH_AT + Int.SIZE_BYTES)
        }

        /** A JPEG's width and height as its header says, read without decoding the picture; null if unreadable. */
        private fun jpegDimensionsOf(source: File): Pair<Int, Int>? =
            runCatching {
                ImageIO.createImageInputStream(source).use { input ->
                    val reader = ImageIO.getImageReaders(input).asSequence().firstOrNull() ?: return null
                    try {
                        reader.input = input
                        reader.getWidth(0) to reader.getHeight(0)
                    } finally {
                        reader.dispose()
                    }
                }
            }.getOrNull()

        /** SHA-256 of a byte stream, for the package checksum (§2.72). */
        fun sha256Of(file: File): String = ArtStore(File(".")).sha256(file)
    }
}
