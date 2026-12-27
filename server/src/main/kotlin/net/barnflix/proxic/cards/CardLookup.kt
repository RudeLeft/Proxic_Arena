package net.barnflix.proxic.cards

import net.barnflix.proxic.deck.builder.WhereItCanBePlayed
import java.sql.ResultSet
import javax.sql.DataSource

// Spec 0273 (P13-04) -- the exact look-ups stay on the server, from the live
// card list: every printing under a card's exact name, and a pasted list's
// lines. Both as the Windows Deck Builder answers them (its
// mtgdb/database/queries.py printings_named / get_by_name and mtgdb/deck/io.py
// deck_from_text; ported, ISO-002). Names match as SQLite's COLLATE NOCASE
// does: A-Z case ignored, nothing else folded.

class CardLookup(
    internal val dataSource: DataSource,
) {
    /**
     * Spec 0274 -- every printing of the card named exactly [name] (A-Z case
     * ignored), newest first, for the printings window; null when there is
     * none. Spec 0294: with [tokens], of the token of that name alone (some
     * tokens are named like a card).
     */
    fun printings(
        name: String,
        tokens: Boolean = false,
    ): CardPrintings? =
        dataSource.connection.use { c ->
            c.prepareStatement(WINDOW).use { s ->
                s.setString(1, name)
                s.setString(2, name)
                s.setBoolean(3, tokens)
                s.executeQuery().use { r ->
                    var named: String? = null
                    val formats = CardWords()
                    val found =
                        buildList {
                            while (r.next()) {
                                named = named ?: r.getString("name")
                                formats.read(r)
                                add(
                                    WindowPrinting(
                                        id = r.getString("id"),
                                        set = r.getString("set_code"),
                                        setName = r.getString("set_name"),
                                        number = r.getString("collector_number"),
                                        released = r.getString("released_at"),
                                        artist = r.getString("artist"),
                                        lang = r.getString("lang"),
                                        paper = r.getBoolean("paper"),
                                        hasPicture = r.getBoolean("has_picture"),
                                        backFace = r.getBoolean("back_face"),
                                        layout = r.getString("layout"),
                                    ),
                                )
                            }
                        }
                    named?.let { CardPrintings(it, found, formats.of(it)) }
                }
            }
        }

    /** What a card's formats are read from: its printings' statuses, and its own words on copies. */
    private class CardWords {
        private var typeLine = ""
        private var rules = ""
        private val legalities = mutableSetOf<String>()

        fun read(r: ResultSet) {
            typeLine = r.getString("type_line")
            rules = r.getString("oracle_text_search")
            legalities += r.getString("legalities")
        }

        fun of(name: String) = WhereItCanBePlayed.of(name, typeLine, rules, legalities)
    }

    companion object {
        private val WINDOW =
            """
            SELECT p.id, p.name, p.set_code, p.set_name, p.collector_number, p.released_at, p.artist, p.lang,
                   p.paper, p.layout, (${PictureCopyStore.HAS_PICTURE}) AS has_picture,
                   (p.card_faces -> 1 -> 'image_uris') IS NOT NULL AS back_face,
                   p.type_line, p.oracle_text_search, p.legalities
              FROM card_printing p
             WHERE $LIVE AND $NAME_IS AND (NOT ? OR p.content_kind = 'token')
             ORDER BY p.released_at DESC NULLS LAST, p.set_code,
                      COALESCE(substring(p.collector_number from '^\s*\d{1,9}')::int, 0), p.collector_number, p.id
            """.trimIndent()
    }
}
