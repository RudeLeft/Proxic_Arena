package net.barnflix.proxic.deck.pack

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import java.util.zip.ZipFile

// Card pictures as WebP only, step 2 (by
// prompt: "Message A"; "Refuse, same message" for Deck Builder 1.4.8's JPEG
// art crops).
//
// Deck Builders before 1.4.9 send PNG card pictures (before 1.4.0), JPEG ones
// (1.4.0-1.4.7) or JPEG art crops (1.4.8). Arena takes WebP only now, so such
// a deck is refused WHOLE, with one sentence that says what to do and no list
// of the pictures: every one of them would say the same. It is read off the
// names alone, before anything is unpacked and before any other check of the
// package, so the player of an old Deck Builder always gets this sentence and
// never "a file Arena doesn't expect". A package that only NAMES such
// pictures in `pictures.json` (pictures it left out because the
// sender's decks hold them) is from the same Deck Builders, and gets the same.

internal object OldPictures {
    /** The refusal's code. */
    const val CODE = "OLD_PICTURE_FORMAT"

    /** The whole of the refusal, as the owner approved it ("Message A"). */
    const val WORDS =
        "This deck's pictures are in an older format that Proxic Arena no longer takes. " +
            "Update Proxic Deck Builder to 1.4.9 or later, then send the deck again."

    /** The picture kinds Arena no longer takes: only WebP is taken. */
    private val EXTENSIONS = listOf(".png", ".jpg", ".jpeg")

    /** The refusal when [zip] carries or names a PNG or JPEG card picture or art crop; null otherwise. */
    fun refusal(zip: ZipFile): PackageResult.Rejected? {
        // Too many entries is the inspector's to refuse: they are not listed here first.
        if (zip.size() > PackageLimits.MAX_ENTRIES) return null
        val entries = zip.entries().toList()
        val carried = entries.any { named(it.name) }
        val listed =
            entries
                .firstOrNull { it.name.equals(PackageInspector.PICTURES_ENTRY, ignoreCase = true) }
                ?.takeIf { it.size in 0..PackageLimits.MAX_DECK_TEXT_BYTES }
                ?.let { entry ->
                    // At most the deck list's limit, whatever the zip claims;
                    // anything unreadable is the importer's to refuse later.
                    val text =
                        zip.getInputStream(entry).use { it.readNBytes(PackageLimits.MAX_DECK_TEXT_BYTES.toInt()) }
                    val names = runCatching { Json.parseToJsonElement(text.decodeToString()) as? JsonObject }
                    names.getOrNull()?.keys?.any(::named)
                } == true
        return if (carried || listed) PackageResult.Rejected(CODE, WORDS) else null
    }

    /** A card picture (`real_cards/`) or an art crop (`art_crops/`) named as a PNG or a JPEG. */
    fun named(name: String): Boolean =
        PackageInspector.isPictureIn(PackageInspector.ART_DIRECTORY, name, EXTENSIONS) ||
            PackageInspector.isPictureIn(PackageInspector.CROP_DIRECTORY, name, EXTENSIONS)
}
