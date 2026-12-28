package net.barnflix.proxic.deck.builder

import net.barnflix.proxic.cards.PictureCopy
import net.barnflix.proxic.deck.DeckEntry
import net.barnflix.proxic.deck.ParsedDeck
import net.barnflix.proxic.deck.check.CardResolution
import net.barnflix.proxic.deck.check.resolutionKey
import net.barnflix.proxic.deck.frontFaceOf
import net.barnflix.proxic.deck.pictures.StoredArt
import net.barnflix.proxic.deck.pictures.printingKey
import java.util.Locale
import java.util.UUID
import javax.sql.DataSource

/**
 * Spec 0272 -- the pictures of a deck Put in Deck Depot: each line's picture,
 * art crop and back face, filed as an import files a package's (by the line's
 * printing: PrintingPictures.kt). From the picture copy, fetched there and
 * then when not copied yet (Decision 140 Q4); else the picture the Depot deck
 * it came from already wears for that line. [fill] returns the refusals: a
 * printing with no picture, by name (Decision 141).
 */
internal class BuiltPictures(
    private val dataSource: DataSource,
    private val cards: BuilderCards,
    private val copy: PictureCopy?,
) {
    fun fill(
        deck: ParsedDeck,
        resolutions: Map<String, CardResolution>,
        origin: UUID?,
        art: MutableMap<String, StoredArt>,
        crops: MutableMap<String, StoredArt>,
    ): List<String> {
        val entries = deck.allEntries.distinctBy { it.resolutionKey }
        val printings = cards.withPictures(entries.mapNotNull { placeOf(it) }.toSet(), copy)
        val known = cards.pictureOnAnyPrinting(entries.map { it.frontFaceName })
        val held = origin?.let { originPictures(it) }.orEmpty()
        val problems = mutableListOf<String>()
        for (entry in entries) {
            val key = keyOf(entry)
            val back = resolutions[entry.resolutionKey]?.backFace?.lowercase(Locale.ROOT)
            // Another card's printing dresses no card: it would play as one card and look like another.
            val card = BuilderCards.front(entry.frontFaceName)
            val printing = printings[placeOf(entry)]?.takeIf { card !in known || BuilderCards.front(it.name) == card }
            val picture =
                printing?.faces?.get(0)?.let { it to printing.faces[1] }
                    ?: held[key]?.let { it to back?.let(held::get) }
            if (picture == null) {
                problems += missing(entry, printing)
                continue
            }
            val (front, other) = picture
            art[key] = front.full
            front.crop?.let { crops[key] = it }
            if (back != null && other != null) {
                art.putIfAbsent(back, other.full)
                other.crop?.let { crops.putIfAbsent(back, it) }
            }
        }
        return problems
    }

    /** Why a line has no picture: a printing without one is refused by name; one still to come is waited for. */
    private fun missing(
        entry: DeckEntry,
        printing: BuilderPrinting?,
    ): String {
        if (printing?.hasPicture == true) return "Waits for the picture of ${entry.frontFaceName}"
        val at =
            entry.setCode
                ?.let { set -> listOfNotNull(set.uppercase(Locale.ROOT), entry.collectorNumber).joinToString(" ") }
                ?.let { " ($it)" }
                .orEmpty()
        return "${entry.frontFaceName}$at has no picture: pick a printing that has one"
    }

    /** The pictures a Depot deck's lines wear, by the key each line's picture is filed under. */
    private fun originPictures(deckId: UUID): Map<String, CopiedPicture> =
        dataSource.connection.use { c ->
            val crops =
                c
                    .prepareStatement(
                        """
                        SELECT k.face_name, a.content_sha256, a.byte_size FROM deck_crop_art k
                          JOIN art_asset a ON a.content_sha256 = k.art_sha256 WHERE k.deck_id = ?
                        """.trimIndent(),
                    ).use { s ->
                        s.setObject(1, deckId)
                        s.executeQuery().use { r ->
                            buildMap {
                                while (r.next()) {
                                    put(
                                        r.getString(1),
                                        StoredArt(r.getString(2), r.getLong(3), 0, 0),
                                    )
                                }
                            }
                        }
                    }
            val out = mutableMapOf<String, CopiedPicture>()
            c
                .prepareStatement(
                    """
                    SELECT e.card_name, e.set_code, e.collector_number, a.content_sha256, a.byte_size
                      FROM deck_entry e JOIN art_asset a ON a.content_sha256 = e.art_sha256 WHERE e.deck_id = ?
                    UNION ALL
                    SELECT f.face_name, NULL, NULL, a.content_sha256, a.byte_size
                      FROM deck_face_art f JOIN art_asset a ON a.content_sha256 = f.art_sha256 WHERE f.deck_id = ?
                    """.trimIndent(),
                ).use { s ->
                    s.setObject(1, deckId)
                    s.setObject(2, deckId)
                    s.executeQuery().use { r ->
                        while (r.next()) {
                            val front = frontFaceOf(r.getString(1))
                            val key = keyOf(front, r.getString(2), r.getString(3))
                            val crop = crops[key] ?: crops[front.lowercase(Locale.ROOT)]
                            out.putIfAbsent(key, CopiedPicture(StoredArt(r.getString(4), r.getLong(5), 0, 0), crop))
                        }
                    }
                }
            out
        }

    private companion object {
        fun placeOf(entry: DeckEntry): Pair<String, String>? =
            entry.setCode?.let { set -> entry.collectorNumber?.let { set.lowercase(Locale.ROOT) to it } }

        fun keyOf(entry: DeckEntry): String = keyOf(entry.frontFaceName, entry.setCode, entry.collectorNumber)

        /** The key a line's picture is filed under: its printing's, or its name's (PrintingPictures.kt). */
        fun keyOf(
            front: String,
            set: String?,
            number: String?,
        ): String = if (set != null && number != null) printingKey(front, set, number) else front.lowercase(Locale.ROOT)
    }
}

/** The printings at [places], each fetched first if it has a picture not copied yet. */
internal fun BuilderCards.withPictures(
    places: Set<Pair<String, String>>,
    copy: PictureCopy?,
): Map<Pair<String, String>, BuilderPrinting> {
    val found = printingsAt(places)
    val fetch = found.values.filter { it.hasPicture && it.faces.isEmpty() }
    if (copy == null || fetch.isEmpty()) return found
    fetch.forEach { copy.look(it.printingId, 0) }
    return printingsAt(places)
}
