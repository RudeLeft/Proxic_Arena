package net.barnflix.proxic.deck

/**
 * Deck package resource limits — PHASE_02 §2.30, §2.31.
 *
 * §2.30 says to measure real exports and leave a safety margin, and
 * explicitly not to pick arbitrary tiny values. These come from the
 * real export inspected on 2026-10-15
 * (`docs/history/phases/phase-02/research/DECK_BUILDER_EXPORT_INSPECTION.md`):
 *
 * ```text
 * 12,404,818 bytes uncompressed, 12 entries, 11 PNGs
 * largest PNG 1.77 MB, median 1.5 MB
 * compression ratio 1.0001
 * ```
 *
 * These limits matter more than they otherwise would. PHASE 2
 * AMENDMENT 1 enabled import on a public endpoint with no
 * authentication; since PHASE 3 AMENDMENT 1 an import needs a
 * session (or, for the Deck Builder's send, a linked device token),
 * but any signed-in account may upload, so these are still what
 * bounds a hostile or careless upload. They are not a formality.
 */
object PackageLimits {
    /**
     * Largest accepted upload.
     *
     * A 65-card deck of entirely distinct cards is ~65 images at
     * ~1.1 MB, so ~70 MB is a plausible honest maximum. (Spec 0051: a
     * 100-card deck sends light JPEGs: planned at about 22 MB, measured
     * 30.3 MB with its art crops (F-0051-G); the limit stays for
     * PNG packages from older Deck Builders.) 150 MB is
     * roughly double that: generous enough that a legitimate deck is
     * never refused, small enough that filling a disk takes
     * deliberate effort rather than one request.
     */
    const val MAX_ARCHIVE_BYTES: Long = 150L * 1024 * 1024

    /** Uncompressed total. PNGs do not compress, so this is close to the above. */
    const val MAX_UNCOMPRESSED_BYTES: Long = 200L * 1024 * 1024

    /**
     * Compression ratio ceiling.
     *
     * The real export measured **1.0001** — PNG data is already
     * compressed, so an honest package is barely smaller than its
     * contents. A ratio above 10 is therefore not a well-packed
     * deck; it is compressed nothing, which is what a zip bomb is.
     *
     * This is a far better signal than absolute size alone: a 1 MB
     * archive expanding to 4 GB passes every size check and fails
     * this one.
     */
    const val MAX_COMPRESSION_RATIO: Double = 10.0

    /**
     * One deck list and its pictures, plus margin. Spec 0051: 100 cards,
     * their back faces, tokens, and an art crop for each -- up to
     * [MAX_IMAGE_COUNT] pictures.
     */
    const val MAX_ENTRIES: Int = 600

    /** Largest single member. The biggest PNG observed was 1.77 MB. */
    const val MAX_ENTRY_BYTES: Long = 16L * 1024 * 1024

    /**
     * The decklist is text: 365 bytes for 65 cards, ~600 for 100.
     *
     * 1 MB is three orders of magnitude of headroom and still
     * refuses a "deck list" that is actually a payload.
     */
    const val MAX_DECK_TEXT_BYTES: Long = 1L * 1024 * 1024

    /**
     * Spec 0051: 100 distinct cards is the format maximum. Each may bring
     * a picture, a back face's and an art crop of each, and tokens bring
     * theirs: about 450 at the very most. (200 when decks were 65 cards
     * and art crops did not exist.)
     */
    const val MAX_IMAGE_COUNT: Int = 500

    /**
     * Spec 0051 -- the picture formats a package may carry, as
     * `/api/deck-rules` tells the Deck Builder (`pictures.formats`). PNG
     * first, then JPEG (spec 0051), then WebP (spec 0147: the Deck Builder's
     * close-ups, made once from the scan).
     *
     * Spec 0165 (owner 2026-12-07, step 2 of spec 0161): WebP only. The
     * field stays, never empty: a Deck Builder that finds no `formats` sends
     * PNGs, which Arena now refuses (`OLD_PICTURE_FORMAT`).
     */
    val PICTURE_FORMATS = listOf("webp")

    /**
     * Spec 0161 -- the art crop formats a package may carry, as
     * `/api/deck-rules` tells the Deck Builder (`pictures.cropFormats`): a
     * WebP made from Scryfall's JPEG (Deck Builder 1.4.9 makes it at 80).
     * Spec 0165: WebP only (it was `jpeg`, `webp`); the field stays, because a
     * Deck Builder that finds no `cropFormats` sends JPEG crops.
     */
    val CROP_FORMATS = listOf("webp")
}
