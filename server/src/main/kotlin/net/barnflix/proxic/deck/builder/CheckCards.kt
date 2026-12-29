package net.barnflix.proxic.deck.builder

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import net.barnflix.proxic.cards.PictureCopyStore.Companion.HAS_PICTURE
import java.sql.Connection
import java.sql.ResultSet
import java.util.Locale
import java.util.UUID
import javax.sql.DataSource

// What the deck column reads from the card
// list (search and deck building only, AGENTS CARD-001): each line's
// printing (its cost, type line and picture), and the cards and tokens its
// cards link to, for "Brought with the deck". No refusal reads it: the
// deck's stops come from the engine's deck rules (WorkingDeckCheck).

/** A printing of the live card list, as the deck column reads it. */
data class CheckRow(
    val id: UUID,
    val name: String,
    val manaCost: String,
    val cmc: Double,
    val typeLine: String,
    val layout: String?,
    val foldedRules: String,
    val keywords: String,
    val relatedParts: String,
    val contentKind: String,
    val setCode: String,
    val number: String,
    val english: Boolean,
    val paper: Boolean,
    val released: String?,
    val hasPicture: Boolean,
    /** For the check of another format. */
    val oracleId: UUID?,
    val legalities: String,
    val gameChanger: Boolean,
)

internal class CheckCards(
    private val dataSource: DataSource,
) {
    /** Each line's printing (by its set and number, else the card's default), or null when the list has none. */
    fun forLines(lines: List<WorkingLine>): List<CheckRow?> {
        if (lines.isEmpty()) return emptyList()
        val names = lines.map { it.cardName.lowercase(Locale.ROOT) }.toSet()
        val rows =
            select("lower(p.name) = ANY (?)", names.toList(), forPicking = true).groupBy {
                it.name.lowercase(Locale.ROOT)
            }
        val picked =
            lines.map { line ->
                val of = rows[line.cardName.lowercase(Locale.ROOT)].orEmpty()
                of.firstOrNull {
                    it.setCode.equals(line.setCode, ignoreCase = true) && it.number == line.collectorNumber
                } ?: of.minWithOrNull(DEFAULT_FIRST)
            }
        val full = byIds(picked.mapNotNull { it?.id }.toSet())
        return picked.map { row -> row?.let { full[it.id] } }
    }

    /** Printings by their Scryfall ids. */
    fun byIds(ids: Collection<UUID>): Map<UUID, CheckRow> =
        if (ids.isEmpty()) emptyMap() else select("p.id = ANY (?)", ids.toList()).associateBy { it.id }

    /** Everything the card list keeps of each of these printings, for the .json download. */
    fun details(ids: Collection<UUID>): Map<UUID, JsonObject> =
        dataSource.connection.use { c ->
            c
                .prepareStatement(
                    """
                    SELECT p.id, (to_jsonb(p) - 'slot' - 'name_search' - 'oracle_text_search')::text
                      FROM card_printing p JOIN card_list_state s ON s.live_slot = p.slot WHERE p.id = ANY (?)
                    """.trimIndent(),
                ).use { s ->
                    s.setArray(1, c.createArrayOf("uuid", ids.toTypedArray()))
                    s.executeQuery().use { r ->
                        buildMap {
                            while (r.next()) {
                                put(r.getObject(1) as UUID, Json.parseToJsonElement(r.getString(2)).jsonObject)
                            }
                        }
                    }
                }
        }

    /** The token printing to bring for each name (lowercase): English, newest, with a picture. */
    fun tokensNamed(names: Collection<String>): Map<String, CheckRow> {
        if (names.isEmpty()) return emptyMap()
        return select(
            "lower(p.name) = ANY (?) AND p.content_kind = 'token' AND ($HAS_PICTURE)",
            names.map { it.lowercase(Locale.ROOT) },
        ).sortedWith(DEFAULT_FIRST).groupBy { it.name.lowercase(Locale.ROOT) }.mapValues { it.value.first() }
    }

    /** The token printing each of [picks] names, with a picture, by its name (lowercase). */
    fun tokensAt(picks: List<WorkingLine>): Map<String, CheckRow> {
        if (picks.isEmpty()) return emptyMap()
        val rows =
            select(
                "lower(p.name) = ANY (?) AND p.content_kind = 'token' AND ($HAS_PICTURE)",
                picks.map { it.cardName.lowercase(Locale.ROOT) },
            )
        return picks
            .mapNotNull { pick ->
                rows
                    .firstOrNull {
                        it.name.equals(pick.cardName, ignoreCase = true) &&
                            it.setCode.equals(pick.setCode, ignoreCase = true) && it.number == pick.collectorNumber
                    }?.let { pick.cardName.lowercase(Locale.ROOT) to it }
            }.toMap()
    }

    private fun select(
        where: String,
        values: List<Any>,
        /** Only what picks a printing: a basic land has a thousand, and their rules and legalities fill the memory. */
        forPicking: Boolean = false,
    ): List<CheckRow> =
        dataSource.connection.use { c ->
            c
                .prepareStatement(
                    """
                    SELECT p.id, p.name, p.mana_cost, p.cmc, p.type_line, p.layout,
                           ${if (forPicking) "'', '', ''" else RULES}, p.content_kind, p.set_code, p.collector_number,
                           p.lang = 'en', p.paper, p.released_at, ($HAS_PICTURE), p.oracle_id,
                           ${if (forPicking) "''" else "p.legalities::text"},
                           p.game_changer
                      FROM card_printing p
                     WHERE p.slot = (SELECT live_slot FROM card_list_state WHERE id = 1) AND $where
                    """.trimIndent(),
                ).use { s ->
                    s.setArray(1, array(c, values))
                    s.executeQuery().use { r -> buildList { while (r.next()) add(row(r)) } }
                }
        }

    private fun array(
        c: Connection,
        values: List<Any>,
    ) = if (values.firstOrNull() is UUID) {
        c.createArrayOf("uuid", values.toTypedArray())
    } else {
        c.createArrayOf("text", values.map { it.toString() }.toTypedArray())
    }

    private fun row(r: ResultSet) =
        CheckRow(
            id = r.getObject(1) as UUID,
            name = r.getString(2),
            manaCost = r.getString(3),
            cmc = r.getDouble(4),
            typeLine = r.getString(5),
            layout = r.getString(6),
            foldedRules = r.getString(7),
            keywords = r.getString(8),
            relatedParts = r.getString(9),
            contentKind = r.getString(10),
            setCode = r.getString(11),
            number = r.getString(12),
            english = r.getBoolean(13),
            paper = r.getBoolean(14),
            released = r.getString(15),
            hasPicture = r.getBoolean(16),
            oracleId = r.getObject(17) as UUID?,
            legalities = r.getString(18),
            gameChanger = r.getBoolean(19),
        )

    private companion object {
        const val RULES = "p.oracle_text_search, p.keywords::text, p.related_parts::text"

        /** The printing taken when none is named: a card before a token, a picture, paper, English, newest. */
        val DEFAULT_FIRST: Comparator<CheckRow> =
            compareByDescending<CheckRow> { it.contentKind == "card" }
                .thenByDescending { it.hasPicture }
                .thenByDescending { it.paper }
                .thenByDescending { it.english }
                .thenByDescending { it.released.orEmpty() }
                .thenBy { it.setCode }
                .thenBy { it.number }
    }
}
