package net.barnflix.proxic.cards

import net.barnflix.proxic.base.warnCoded
import org.slf4j.LoggerFactory
import java.sql.Connection
import java.sql.SQLException
import java.util.Optional
import java.util.concurrent.ConcurrentHashMap

/** One face's picture in Arena's own copy. */
data class FacePicture(
    val face: String,
    val full: String,
    val crop: String?,
)

/** A card's plain printing in Arena's own copy, and each of its faces that has a picture of its own. */
data class NamedPicture(
    val card: String,
    val faces: List<FacePicture>,
) {
    /** The picture of the face called [name]: of the whole card, for a half printed on the same side (Ice, Stomp). */
    fun of(name: String): FacePicture = faces.firstOrNull { it.face.equals(name, ignoreCase = true) } ?: faces.first()

    /** The other side, when it has a picture too. */
    fun otherThan(shown: FacePicture): FacePicture? = faces.firstOrNull { it != shown }
}

/**
 * The card called [name], by its whole name, its front face's or its other
 * face's: its English printing that the Deck Builder would choose, with a picture.
 */
internal fun Connection.namedPicture(name: String): NamedPicture? =
    sequenceOf("lower(split_part(p.name, ' // ', 1))", "p.name LIKE '% // %' AND lower(split_part(p.name, ' // ', 2))")
        .firstNotNullOfOrNull { face ->
            prepareStatement(
                """
                SELECT b.name, coalesce(b.card_faces -> c.face::int ->> 'name', b.name), c.full_sha256, c.crop_sha256
                  FROM (SELECT p.id, p.name, p.card_faces FROM card_printing p
                         WHERE $LIVE AND $face = lower(?) AND p.content_kind = 'card'
                           AND EXISTS (SELECT 1 FROM card_picture c WHERE c.printing_id = p.id AND c.face = 0)
                         ORDER BY (lower(p.name) = lower(?)) DESC, (p.lang = 'en') DESC, $RANKED LIMIT 1) b
                  JOIN card_picture c ON c.printing_id = b.id
                 ORDER BY c.face
                """.trimIndent(),
            ).use { s ->
                s.setString(1, if (" // " in name) name.substringBefore(" // ") else name)
                s.setString(2, name)
                s.executeQuery().use { r ->
                    var card = ""
                    val faces =
                        buildList {
                            while (r.next()) {
                                card = r.getString(1)
                                add(FacePicture(r.getString(2), r.getString(3), r.getString(4)))
                            }
                        }
                    faces.takeIf { it.isNotEmpty() }?.let { NamedPicture(card, it) }
                }
            }
        }

/** The picture of the card, or the card's face, called [name], for any signed-in player. */
internal fun PictureCopyStore.named(name: String): String? =
    dataSource.connection
        .use { it.namedPicture(name) }
        ?.of(name)
        ?.full

/**
 * What one game has looked up: each name once. A game never waits on a card
 * list that cannot be read: after a failure it asks again a minute later, and
 * until then the card is drawn without its picture.
 */
class NamedPictures(
    private val lookUp: (String) -> NamedPicture? = { null },
) {
    private val known = ConcurrentHashMap<String, Optional<NamedPicture>>()

    @Volatile private var askAgainAt = System.nanoTime()

    fun named(name: String): NamedPicture? {
        val key = name.lowercase()
        known[key]?.let { return it.orElse(null) }
        if (System.nanoTime() - askAgainAt < 0) return null
        return try {
            lookUp(name).also { known[key] = Optional.ofNullable(it) }
        } catch (e: SQLException) {
            askAgainAt = System.nanoTime() + PAUSE_NANOS
            log.warnCoded("CARD_PICTURE_NOT_READ", "a card's picture was not looked up: {}", e.javaClass.simpleName)
            null
        }
    }

    private companion object {
        const val PAUSE_NANOS = 60_000_000_000L
        val log = LoggerFactory.getLogger(NamedPictures::class.java)
    }
}
