package net.barnflix.proxic.deck

import kotlinx.serialization.Serializable
import net.barnflix.proxic.cards.Formats

// Spec 0292 (Phase 13 step 15, Decision 169 Q7 A, Canvas 92) -- where a card
// can be played, for its window in the Deck Builder: its formats under how
// many copies a deck there may hold.

/** Formats that allow the same number of copies, and the words over them. */
@Serializable
data class CardFormats(
    val copies: String,
    val formats: List<String>,
)

object WhereItCanBePlayed {
    /** Every card there is the only one of its name. */
    private val ONE_EACH =
        setOf(
            "commander",
            "duel",
            "brawl",
            "competitivebrawl",
            "standardbrawl",
            "oathbreaker",
            "paupercommander",
            "predh",
            "gladiator",
        )
    private val FOUR_EACH =
        setOf(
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
        )

    private const val ANY = "Any number of copies"
    private const val ONE_OF_EVERY = "Only 1 copy per deck, like every card there"
    private const val RESTRICTED = "Only 1 copy: too strong for 4"

    /** A format whose deck rules Arena doesn't know. */
    private const val OTHER = "Can also be played in"

    /** [legalities]: Scryfall's JSON of each printing. A format counts when any printing can be played there. */
    fun of(
        name: String,
        typeLine: String,
        foldedRules: String,
        legalities: Collection<String>,
    ): List<CardFormats> {
        val statuses = legalities.toSet().map(Formats::statuses)
        val playable = statuses.flatMap { s -> s.filterValues { it == "legal" || it == "restricted" }.keys }.toSet()

        fun words(format: String): String {
            if (statuses.any { it[format] == "restricted" }) return RESTRICTED
            val usual =
                when (format) {
                    in ONE_EACH -> 1
                    in FOUR_EACH -> 4
                    else -> return OTHER
                }
            return when (val limit = FormatCheck.copyLimit(name, typeLine, foldedRules, usual)) {
                null -> ANY
                1 -> ONE_OF_EVERY
                else -> "Up to $limit copies"
            }
        }
        val order = { words: String -> listOf(ANY, ONE_OF_EVERY, RESTRICTED, OTHER).indexOf(words) }
        return Formats
            .ordered(playable)
            .groupBy({ words(it.key) }, { it.name })
            .map { (copies, formats) -> CardFormats(copies, formats) }
            .sortedBy { order(it.copies) }
    }
}
