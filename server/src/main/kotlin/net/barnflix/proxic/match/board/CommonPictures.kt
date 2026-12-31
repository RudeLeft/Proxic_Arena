package net.barnflix.proxic.match.board

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import java.sql.Connection

/** One of Arena's own pictures of a token, or of a marker such as The Monarch or a dungeon. */
data class CommonPicture(
    val name: String,
    val types: String,
    /** "1/1"; null on a marker. */
    val size: String?,
    /** Its colors' letters. */
    val colors: Set<Char>,
    val full: String,
    val crop: String?,
)

/**
 * The owner's choice: what no deck in the match has a picture of wears the
 * real card's, from Arena's own copy. Only things that are on the table for
 * everyone, so a picture says nothing that is hidden. Read once as the match
 * starts: a running game looks nothing up.
 */
class CommonPictures(
    pictures: List<CommonPicture> = emptyList(),
) {
    private val byName = pictures.groupBy { it.name.lowercase() }

    /** The token most like it: 25 different tokens are called "Elemental", so its color decides, then its size. */
    fun token(
        name: String,
        colors: String?,
        size: String?,
    ): CommonPicture? =
        byName[name.lowercase()]
            ?.filterNot(::isMarker)
            ?.maxByOrNull { (if (it.colors == colors?.toSet()) 2 else 0) + (if (it.size == size) 1 else 0) }

    /** The one the board's [entry] looks like, by any of [names]. */
    fun token(
        entry: JsonObject,
        names: List<String>,
    ): CommonPicture? {
        val colors = entry["colors"]?.jsonPrimitive?.contentOrNull
        val size = entry["basePower"]?.let { "$it/${entry["baseToughness"]}" }
        return names.firstNotNullOfOrNull { token(it, colors, size) }
    }

    /** The Monarch, The Initiative, a dungeon: never a token's or a card's namesake. */
    fun marker(name: String): CommonPicture? = byName[name.lowercase()]?.firstOrNull(::isMarker)

    private fun isMarker(picture: CommonPicture) = picture.types == "Card" || picture.types.startsWith("Dungeon")
}

/** English ones first, Magic's own before other worlds', then the newest: the first of equals is worn. */
internal fun Connection.commonPictures(): CommonPictures =
    prepareStatement(
        """
        SELECT coalesce(f.face->>'name', p.name), coalesce(f.face->>'type_line', p.type_line),
               coalesce(f.face->>'power', p.power), coalesce(f.face->>'toughness', p.toughness),
               coalesce(f.face->>'colors', p.colors), c.full_sha256, c.crop_sha256
          FROM card_printing p
          JOIN card_list_state s ON s.live_slot = p.slot
          JOIN card_picture c ON c.printing_id = p.id
          CROSS JOIN LATERAL (SELECT p.card_faces -> c.face::int AS face) f
         WHERE p.content_kind = 'token' OR p.type_line LIKE 'Dungeon%'
         ORDER BY (p.lang = 'en') DESC, p.universes_beyond, p.released_at DESC NULLS LAST,
                  p.set_code, p.collector_number, c.face
        """.trimIndent(),
    ).use { s ->
        s.executeQuery().use { r ->
            CommonPictures(
                buildList {
                    while (r.next()) {
                        val power = r.getString(3)
                        add(
                            CommonPicture(
                                name = r.getString(1),
                                types = r.getString(2),
                                size = power?.let { "$it/${r.getString(4)}" },
                                colors = r.getString(5).filter { it in "WUBRG" }.toSet(),
                                full = r.getString(6),
                                crop = r.getString(7),
                            ),
                        )
                    }
                },
            )
        }
    }
