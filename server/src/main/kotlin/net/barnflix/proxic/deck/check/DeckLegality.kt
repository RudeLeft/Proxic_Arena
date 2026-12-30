package net.barnflix.proxic.deck.check

import net.barnflix.proxic.deck.ParsedDeck
import javax.sql.DataSource

/** A deck against the rules of the format it is for: a deck with a commander is a Commander deck. */
class DeckLegality(
    dataSource: DataSource,
) {
    private val cards = CommanderCards(dataSource)

    /** What is wrong whatever the engine says of the cards ([OpenFormat.certainViolations]). */
    fun certain(
        deck: ParsedDeck,
        commander: Boolean = deck.commanders.isNotEmpty(),
    ): List<DeckViolation> = if (commander) emptyList() else OpenFormat.certainViolations(deck)

    fun violations(
        deck: ParsedDeck,
        sections: Map<String, String>,
        names: Map<String, String>,
        /** The Deck Builder knows a deck is for Commander before it has a commander. */
        commander: Boolean = deck.commanders.isNotEmpty(),
    ): List<DeckViolation> =
        if (commander) {
            CommanderFormat.validate(deck, cards.named(deck.allEntries.map { it.name }), sections, names)
        } else {
            OpenFormat.validate(deck, sections, names)
        }

    /** What Commander's rules know of each named card. */
    fun commanderCards(names: Collection<String>): Map<String, CommanderCard> = cards.named(names)

    companion object {
        /** The format's name, for "The deck is not legal in ...". */
        fun formatOf(commander: Boolean) = if (commander) "Commander" else "Open Format"
    }
}
