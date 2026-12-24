package net.barnflix.proxic.deck

import net.barnflix.proxic.cards.PictureCopyStore.Companion.HAS_PICTURE
import java.util.Locale
import java.util.UUID
import javax.sql.DataSource

// Spec 0272 -- what the Deck Builder reads from the card list and the picture
// copy (V052, V053): a card's default printing, which cards have a picture on
// some printing yet, and the copied pictures of the printings a deck holds.
// Search and deck building only (AGENTS CARD-001): no deck check reads it;
// what is playable is the engine's answer, asked by WorkingDeckPut.

/** A printing of the live card list, by its set and number. */
data class BuilderPrinting(
    val printingId: UUID,
    val name: String,
    /** Scryfall gives it a picture (Decision 141: not "missing" or "placeholder"). */
    val hasPicture: Boolean,
    /** Its copied faces, by face number (0 the front or the whole card, 1 the back). */
    val faces: Map<Int, CopiedPicture>,
)

/** A copied face: its close-up and art crop in the picture store, with their sizes. */
data class CopiedPicture(
    val full: StoredArt,
    val crop: StoredArt?,
)

class BuilderCards(
    private val dataSource: DataSource,
) {
    /**
     * Decision 141 Q2 -- the printing a card added by name gets: the newest
     * English paper printing that has a picture. Null when the list has no
     * card by that exact name (either face's name for a two-faced card).
     */
    fun defaultPrinting(name: String): WorkingLine? =
        dataSource.connection.use { c ->
            c
                .prepareStatement(
                    """
                    SELECT p.name, upper(p.set_code), p.collector_number
                      FROM card_printing p JOIN card_list_state s ON s.live_slot = p.slot
                     WHERE lower(split_part(p.name, ' // ', 1)) = lower(split_part(?, ' // ', 1))
                       AND (lower(p.name) = lower(?) OR lower(split_part(p.name, ' // ', 1)) = lower(?))
                       AND p.content_kind = 'card' AND p.paper AND ($HAS_PICTURE)
                     ORDER BY (p.lang = 'en') DESC, p.released_at DESC NULLS LAST, p.set_code, p.collector_number
                     LIMIT 1
                    """.trimIndent(),
                ).use { s ->
                    val typed = name.trim()
                    s.setString(1, typed)
                    s.setString(2, typed)
                    s.setString(3, typed)
                    s.executeQuery().use { r ->
                        if (r.next()) WorkingLine(1, r.getString(1), r.getString(2), r.getString(3)) else null
                    }
                }
        }

    /**
     * Of the cards named (front faces), the ones the card list knows and
     * whether any of their printings has a picture: name (lowercase front
     * face) to true or false; a card the list does not know is absent.
     */
    fun pictureOnAnyPrinting(names: Collection<String>): Map<String, Boolean> {
        val fronts = names.map { front(it) }.toSet()
        if (fronts.isEmpty()) return emptyMap()
        return dataSource.connection.use { c ->
            c
                .prepareStatement(
                    """
                    SELECT lower(split_part(p.name, ' // ', 1)), bool_or($HAS_PICTURE)
                      FROM card_printing p JOIN card_list_state s ON s.live_slot = p.slot
                     WHERE lower(split_part(p.name, ' // ', 1)) = ANY (?)
                     GROUP BY 1
                    """.trimIndent(),
                ).use { s ->
                    s.setArray(1, c.createArrayOf("text", fronts.toTypedArray()))
                    s.executeQuery().use { r -> buildMap { while (r.next()) put(r.getString(1), r.getBoolean(2)) } }
                }
        }
    }

    /** The printings at these (set, number) places, English first, each with its copied faces. */
    fun printingsAt(places: Set<Pair<String, String>>): Map<Pair<String, String>, BuilderPrinting> {
        if (places.isEmpty()) return emptyMap()
        val list = places.map { it.first.lowercase(Locale.ROOT) to it.second }
        return dataSource.connection.use { c ->
            val found =
                c
                    .prepareStatement(
                        """
                        SELECT DISTINCT ON (p.set_code, p.collector_number)
                               p.set_code, p.collector_number, p.id, p.name, ($HAS_PICTURE)
                          FROM card_printing p JOIN card_list_state s ON s.live_slot = p.slot
                         WHERE (p.set_code, p.collector_number) IN (SELECT * FROM unnest(?::text[], ?::text[]))
                         ORDER BY p.set_code, p.collector_number, (p.lang = 'en') DESC, p.id
                        """.trimIndent(),
                    ).use { s ->
                        s.setArray(1, c.createArrayOf("text", list.map { it.first }.toTypedArray()))
                        s.setArray(2, c.createArrayOf("text", list.map { it.second }.toTypedArray()))
                        s.executeQuery().use { r ->
                            buildList {
                                while (r.next()) {
                                    add(
                                        (r.getString(1) to r.getString(2)) to
                                            (r.getObject(3) as UUID to (r.getString(4) to r.getBoolean(5))),
                                    )
                                }
                            }
                        }
                    }
            val faces = copiedFaces(c, found.map { it.second.first })
            found.associate { (place, printing) ->
                val (id, rest) = printing
                place to BuilderPrinting(id, rest.first, rest.second, faces[id].orEmpty())
            }
        }
    }

    private fun copiedFaces(
        c: java.sql.Connection,
        ids: List<UUID>,
    ): Map<UUID, Map<Int, CopiedPicture>> {
        if (ids.isEmpty()) return emptyMap()
        return c
            .prepareStatement(
                """
                SELECT c.printing_id, c.face, c.full_sha256, f.byte_size, c.crop_sha256, k.byte_size
                  FROM card_picture c
                  JOIN art_asset f ON f.content_sha256 = c.full_sha256
                  LEFT JOIN art_asset k ON k.content_sha256 = c.crop_sha256
                 WHERE c.printing_id = ANY (?)
                """.trimIndent(),
            ).use { s ->
                s.setArray(1, c.createArrayOf("uuid", ids.toTypedArray()))
                s.executeQuery().use { r ->
                    val out = HashMap<UUID, MutableMap<Int, CopiedPicture>>()
                    while (r.next()) {
                        val crop = r.getString(5)?.let { StoredArt(it, r.getLong(6), 0, 0) }
                        out.getOrPut(r.getObject(1) as UUID) { mutableMapOf() }[r.getInt(2)] =
                            CopiedPicture(StoredArt(r.getString(3), r.getLong(4), 0, 0), crop)
                    }
                    out
                }
            }
    }

    companion object {
        /** A card's front face, lowercase: how a card is matched by name here. */
        fun front(name: String): String = name.substringBefore(" // ").trim().lowercase(Locale.ROOT)
    }
}
