package net.barnflix.proxic.deck.builder

import kotlinx.serialization.Serializable
import net.barnflix.proxic.cards.Formats
import net.barnflix.proxic.cards.normalizeRulesText

// The owner's choice: the check of a working deck against the format it is
// built for, ported from the Windows Deck Builder's mtgdb/deck/legality.py
// (read only). For playing elsewhere: it stops nothing in Arena. Commander,
// which Arena plays, has rules of its own (CommanderFormat, FMT-001).

@Serializable
data class FormatCheckView(
    val name: String,
    /** What to fix. */
    val problems: List<String>,
    /** What could not be checked. */
    val notes: List<String>,
    /** Commander's Game Changers in the deck. */
    val gameChangers: List<String>,
)

/** A line as the format check reads it: [row] is null for a card the card list does not hold. */
data class FormatLine(
    val name: String,
    val quantity: Int,
    val sideboard: Boolean,
    val row: CheckRow?,
)

object FormatCheck {
    /** What a format asks of a deck: [size] cards ([exact], or at least), and how many copies of a card. */
    internal class Rule(
        val size: Int,
        val exact: Boolean,
        val sideboard: Int,
        val copies: Int,
        val included: String = "",
    )

    private const val WITH_COMMANDER = ", your commander included"
    private val COMMANDER = Rule(100, true, 0, 1, WITH_COMMANDER)
    private val CONSTRUCTED = Rule(60, false, 15, 4)

    /**
     * The formats whose deck rules are known, for the deck's check and the
     * card's window (CardFormats.kt); any other has only its cards checked.
     */
    internal val RULES =
        listOf("commander", "duel", "brawl", "competitivebrawl", "paupercommander", "predh")
            .associateWith { COMMANDER } +
            mapOf(
                "standardbrawl" to Rule(60, true, 0, 1, WITH_COMMANDER),
                "oathbreaker" to Rule(60, true, 0, 1, ", your Oathbreaker and Signature Spell included"),
                "gladiator" to Rule(100, false, 0, 1),
            ) +
            listOf(
                "standard",
                "future",
                "pioneer",
                "modern",
                "legacy",
                "vintage",
                "pauper",
                "historic",
                "timeless",
                "alchemy",
                "penny",
                "oldschool",
                "premodern",
            ).associateWith { CONSTRUCTED }

    fun of(
        format: String,
        lines: List<FormatLine>,
    ): FormatCheckView {
        val name = Formats.of(format).name
        val rule = RULES[format]
        val cards =
            lines.groupBy { it.row?.oracleId?.toString() ?: it.name.lowercase() }.values.map { Held(it, format) }
        val unknown = cards.filter { it.statuses.isEmpty() }.map { it.name }
        return FormatCheckView(
            name,
            problems = rule?.let { size(it, name, lines) }.orEmpty() + cards.flatMap { it.problems(rule, name) },
            notes =
                listOfNotNull(
                    (
                        "Arena doesn't know $name's deck rules. Only its card lists were checked, " +
                            "not the deck's size or copies."
                    ).takeIf { rule == null },
                    "Scryfall doesn't say whether these can be played in $name: ${unknown.joinToString(", ")}."
                        .takeIf { unknown.isNotEmpty() },
                ),
            gameChangers =
                if (format == "commander") {
                    cards.filter { c -> c.lines.any { it.row?.gameChanger == true } }.map { it.name }
                } else {
                    emptyList()
                },
        )
    }

    private fun cards(n: Int) = if (n == 1) "1 card" else "$n cards"

    private fun size(
        rule: Rule,
        name: String,
        lines: List<FormatLine>,
    ): List<String> {
        val main = lines.filter { !it.sideboard }.sumOf { it.quantity }
        val side = lines.filter { it.sideboard }.sumOf { it.quantity }
        val needs = "The deck has ${cards(main)}. $name needs"
        return listOfNotNull(
            when {
                rule.exact && main != rule.size -> "$needs exactly ${rule.size}${rule.included}."
                !rule.exact && main < rule.size -> "$needs at least ${rule.size}."
                else -> null
            },
            when {
                side <= rule.sideboard -> null
                rule.sideboard == 0 -> "The sideboard has ${cards(side)}. $name has no sideboard."
                else -> "The sideboard has ${cards(side)}. $name allows ${rule.sideboard}."
            },
        )
    }

    /** One card, however many printings and lines of it the deck holds. */
    private class Held(
        val lines: List<FormatLine>,
        format: String,
    ) {
        val name = lines.first().name
        private val copies = lines.sumOf { it.quantity }
        val statuses = lines.mapNotNull { l -> l.row?.let { Formats.statuses(it.legalities)[format] } }.toSet()

        fun problems(
            rule: Rule?,
            format: String,
        ): List<String> {
            val limit =
                when {
                    "restricted" in statuses -> 1
                    rule == null -> null
                    else -> limit(rule.copies)
                }
            return listOfNotNull(
                "$name is banned in $format.".takeIf { "banned" in statuses },
                "$name is not legal in $format.".takeIf { "banned" !in statuses && "not_legal" in statuses },
                "$name: $copies copies. $format allows $limit.".takeIf { limit != null && copies > limit },
            )
        }

        /** The most permissive of its printings' limits; null for any number. */
        private fun limit(usual: Int): Int? {
            val limits =
                lines.map {
                    if (it.row ==
                        null
                    ) {
                        usual
                    } else {
                        it.row.run { copyLimit(name, typeLine, foldedRules, usual) }
                    }
                }
            return if (null in limits) null else limits.maxOf { it!! }
        }
    }

    /** How many copies a card allows by its own words; null for any number, as basic lands and Relentless Rats. */
    internal fun copyLimit(
        name: String,
        typeLine: String,
        foldedRules: String,
        usual: Int,
    ): Int? {
        val basic =
            typeLine.split("//").any { face ->
                val words = face.trim().split(Regex("\\s+[—–-]\\s+"), limit = 2)[0].split(Regex("\\s+"))
                "Basic" in words && "Land" in words
            }
        if (basic) return null
        val named = "cards named ${Regex.escape(normalizeRulesText(name))}(?!\\w)"
        if (Regex("\\bdeck can have any number of $named").containsMatchIn(foldedRules)) return null
        val upTo = Regex("\\bdeck can have up to ([a-z]+|\\d+) $named").find(foldedRules)?.groupValues?.get(1)
        return upTo?.let { it.toIntOrNull() ?: NUMBERS.indexOf(it).takeIf { n -> n >= 0 } } ?: usual
    }

    private val NUMBERS =
        listOf("zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten")
}
