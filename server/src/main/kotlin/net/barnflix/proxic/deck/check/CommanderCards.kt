package net.barnflix.proxic.deck.check

import net.barnflix.proxic.deck.frontFaceOf
import java.util.Locale
import javax.sql.DataSource

// What Commander's deck rules ask of a card, from the card list (AGENTS
// CARD-001): Scryfall says whether a card is legal in Commander and what its
// colors are. The engine still decides whether Arena can play it.

/** A card as Commander's deck rules read it, whichever printing the deck holds. */
data class CommanderCard(
    val name: String,
    val typeLine: String,
    /** The front face's rules, a line for each ability. */
    val rules: String,
    /** Every face's rules, folded for [net.barnflix.proxic.deck.builder.FormatCheck.copyLimit]. */
    val foldedRules: String,
    /** The letters of its color identity, both faces and the rules text included (CR 903.4). */
    val colors: Set<Char>,
    /** The front face has a power printed on it. */
    val hasPower: Boolean,
    /** Its mana value, both halves of a split card counted. */
    val manaValue: Int,
    /** Its mana cost: the front face's, or both halves of a split card. */
    val manaCost: String,
    /** What Scryfall says of it in Commander, over its printings: "legal", "banned", "not_legal". */
    val statuses: Set<String>,
) {
    /** The front face's words before the dash and after it. */
    private val types = typeLine.substringBefore(" // ").split(Regex("\\s+[—–-]\\s+"), limit = 2)
    val cardTypes = types[0].split(' ').toSet()
    val subtypes = types.getOrElse(1) { "" }.trim()
    val abilities = rules.lines().map { it.substringBefore(" (").trim() }

    val legendary get() = "Legendary" in cardTypes

    /** Legendary creature, Vehicle or Spacecraft with a power, or a card that says so (CR 903.3). */
    val leads: Boolean
        get() =
            when {
                SAYS_IT_LEADS in rules -> true
                !legendary -> false
                "Spacecraft" in subtypes && hasPower -> true
                else -> "Creature" in cardTypes || "Vehicle" in subtypes || ELSEWHERE in rules
            }

    /** A legendary Background, which leads only beside Choose a Background (CR 702.124k). */
    val background get() = legendary && "Background" in subtypes

    /** "A deck with this commander has no maximum deck size." */
    val anySize get() = "has no maximum deck size" in rules

    val companion get() = abilities.any { COMPANION.containsMatchIn(it) }

    /** Whether the two may lead a deck together (CR 702.124). */
    fun leadsWith(other: CommanderCard): Boolean = pairs(other) || other.pairs(this)

    private fun pairs(other: CommanderCard): Boolean =
        when {
            has("Partner") -> other.has("Partner")
            has("Partner with ${frontFaceOf(other.name)}") -> other.has("Partner with ${frontFaceOf(name)}")
            has("Choose a Background") -> other.background
            has("Doctor's companion") -> other.doctor
            else -> partnerKind != null && partnerKind == other.partnerKind
        }

    /** It has words that let a second commander lead beside it, or is one. */
    val pairs get() =
        background || doctor || has("Choose a Background") || has("Doctor's companion") ||
            abilities.any { it.startsWith("Partner", ignoreCase = true) }

    private fun has(ability: String) = abilities.any { it.replace('’', '\'').equals(ability, ignoreCase = true) }

    /** "Partner—Survivors": both cards have the same words after the dash. */
    private val partnerKind get() = abilities.firstNotNullOfOrNull { PARTNER_KIND.matchEntire(it)?.groupValues?.get(1) }

    /** A Time Lord Doctor and no other creature type. */
    private val doctor get() = legendary && "Creature" in cardTypes && subtypes == "Time Lord Doctor"

    private companion object {
        const val SAYS_IT_LEADS = "can be your commander"

        /** Grist is a creature everywhere but the battlefield, so also in the command zone. */
        val ELSEWHERE = Regex("isn['’]t on the battlefield, it['’]s an? [^.]*creature")
        val COMPANION = Regex("^Companion\\s*[—–-]")
        val PARTNER_KIND = Regex("Partner\\s*[—–-]\\s*(.+)", RegexOption.IGNORE_CASE)

        operator fun String.contains(pattern: Regex) = pattern.containsMatchIn(this)
    }
}

/** The live card list's cards, for Commander's deck rules. */
class CommanderCards(
    private val dataSource: DataSource,
) {
    /** Each of [names] (as a deck writes it: both faces, or the front one) to its card; one not listed is left out. */
    fun named(names: Collection<String>): Map<String, CommanderCard> {
        val fronts = names.map { frontFaceOf(it).lowercase(Locale.ROOT) }.distinct()
        val rows = if (fronts.isEmpty()) emptyList() else read(fronts)
        val byName = rows.groupBy { it.name.lowercase(Locale.ROOT) }
        val byFront = rows.groupBy { frontFaceOf(it.name).lowercase(Locale.ROOT) }
        return names
            .distinct()
            .mapNotNull { name ->
                val same = byName[name.lowercase(Locale.ROOT)] ?: byFront[frontFaceOf(name).lowercase(Locale.ROOT)]
                same?.let { name to merged(it) }
            }.toMap()
    }

    /** Some printings (a gold border) and some joke cards of the same name are not legal; the card is if any is. */
    private fun merged(rows: List<CommanderCard>): CommanderCard =
        (rows.firstOrNull { "legal" in it.statuses } ?: rows.first())
            .copy(statuses = rows.flatMap { it.statuses }.toSet())

    private fun read(fronts: List<String>): List<CommanderCard> =
        dataSource.connection.use { c ->
            c.prepareStatement(CARDS).use { s ->
                s.setArray(1, c.createArrayOf("text", fronts.toTypedArray()))
                s.executeQuery().use { r ->
                    buildList {
                        while (r.next()) {
                            add(
                                CommanderCard(
                                    name = r.getString(1),
                                    typeLine = r.getString(2),
                                    rules = r.getString(3),
                                    foldedRules = r.getString(4),
                                    colors = r.getString(5).filter { it.isLetter() }.toSet(),
                                    hasPower = r.getBoolean(6),
                                    manaValue = r.getDouble(7).toInt(),
                                    manaCost = r.getString(8),
                                    statuses = setOfNotNull(r.getString(9)),
                                ),
                            )
                        }
                    }
                }
            }
        }

    private companion object {
        const val CARDS = """
            SELECT DISTINCT p.name, p.type_line,
                   coalesce(nullif(p.oracle_text, ''), p.card_faces->0->>'oracle_text', ''), p.oracle_text_search,
                   p.color_identity, coalesce(p.power, p.card_faces->0->>'power') IS NOT NULL,
                   p.cmc,
                   CASE WHEN p.layout = 'split' THEN coalesce(p.mana_cost, '')
                        ELSE split_part(coalesce(nullif(p.mana_cost, ''), p.card_faces->0->>'mana_cost', ''), ' // ', 1)
                   END,
                   p.legalities->>'commander'
              FROM card_printing p
             WHERE p.slot = (SELECT live_slot FROM card_list_state WHERE id = 1) AND p.content_kind = 'card'
               AND lower(split_part(p.name, ' // ', 1)) = ANY (?)
        """
    }
}
