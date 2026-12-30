package net.barnflix.proxic.deck.check

import net.barnflix.proxic.deck.DeckEntry
import net.barnflix.proxic.deck.ParsedDeck
import net.barnflix.proxic.deck.builder.FormatCheck

/**
 * Commander's deck rules (CR 903.5; the owner's choice: "commander decks need
 * strict rules following magics rules. if it cannot be played it cannot be
 * allowed to be in a commander deck").
 *
 * ```text
 * exactly 100 cards, the 1 or 2 commanders included
 * 1 copy of a card, but for basic lands and cards that say otherwise
 * every card inside the commanders' colors
 * every card legal in Commander; one nobody can say that of is refused
 * no sideboard, but for 1 companion whose condition every card of the deck,
 * the commanders too, meets (CR 702.139, outside the 100)
 * ```
 *
 * Every violation is reported, as Open Format's are. A card the engine cannot
 * play is refused beside these, as for any deck.
 */
object CommanderFormat {
    const val CARDS = 100
    const val MAX_COMMANDERS = 2

    fun validate(
        deck: ParsedDeck,
        /** Each line's card name to its card; a card the list does not hold is absent. */
        cards: Map<String, CommanderCard>,
        sections: Map<String, String> = emptyMap(),
        names: Map<String, String> = emptyMap(),
    ): List<DeckViolation> {
        val lines = DeckNaming(sections, names)
        val (side, main) = deck.entries.partition { lines.sectionOf(it) != null }
        val leading = deck.commanders.mapNotNull { cards[it.name] }
        return size(main.sumOf { it.quantity }, leading.any { it.anySize }) +
            leaders(deck.commanders, cards) +
            OpenFormat.sideDecks(side, lines) +
            sideboard(deck, main, cards) +
            copies(main + deck.sideboard, cards, lines) +
            (deck.entries + deck.sideboard).distinctBy(lines::cardOf).flatMap { legality(it, cards[it.name]) } +
            colors(deck, cards, lines)
    }

    private fun size(
        total: Int,
        anySize: Boolean,
    ) = listOfNotNull(
        DeckViolation(
            "COMMANDER_DECK_SIZE",
            "A Commander deck has exactly $CARDS cards, its commander included. " +
                "This one has $total.",
            limit = CARDS,
        ).takeIf { total < CARDS || (total > CARDS && !anySize) },
    )

    private fun leaders(
        commanders: List<DeckEntry>,
        cards: Map<String, CommanderCard>,
    ): List<DeckViolation> {
        val count = commanders.sumOf { it.quantity }
        if (count == 0) return listOf(DeckViolation("COMMANDER_MISSING", "Choose a commander for this deck."))
        if (count > MAX_COMMANDERS) {
            val words = "A deck has 1 commander, or 2 that can lead together. This one has $count."
            return listOf(DeckViolation("TOO_MANY_COMMANDERS", words))
        }
        // A card the list does not know is refused for that alone.
        val known =
            commanders
                .mapNotNull { line ->
                    cards[line.name]?.let { line to it }
                }.flatMap { p -> List(p.first.quantity) { p } }
        val cannot = known.filter { (_, card) -> !card.leads && !card.background }
        if (cannot.isNotEmpty()) {
            return cannot.map { (line, _) ->
                DeckViolation("CANNOT_LEAD", "${line.name} can't be a commander.", line.lineNumber)
            }
        }
        val (first, card) = known.firstOrNull() ?: return emptyList()
        if (count == 1) {
            val alone = "${first.name} can be a commander only beside one with Choose a Background."
            return listOfNotNull(DeckViolation("CANNOT_LEAD", alone, first.lineNumber).takeIf { !card.leads })
        }
        val (second, other) = known.getOrNull(1) ?: return emptyList()
        val together = "${first.name} and ${second.name} can't lead a deck together."
        return listOfNotNull(
            DeckViolation("CANNOT_LEAD_TOGETHER", together, second.lineNumber).takeIf { !card.leadsWith(other) },
        )
    }

    private fun sideboard(
        deck: ParsedDeck,
        main: List<DeckEntry>,
        cards: Map<String, CommanderCard>,
    ): List<DeckViolation> {
        val line = deck.sideboard.firstOrNull() ?: return emptyList()
        val companion = cards[line.name]?.takeIf { it.companion && deck.sideboardCards == 1 }
        if (companion != null) return CommanderCompanion.violations(line, companion, main, cards)
        return listOf(
            DeckViolation(
                "COMMANDER_SIDEBOARD",
                "A Commander deck has no sideboard, except for 1 companion.",
                deck.sideboard.last().lineNumber,
            ),
        )
    }

    private fun copies(
        entries: List<DeckEntry>,
        cards: Map<String, CommanderCard>,
        lines: DeckNaming,
    ) = entries.groupBy(lines::cardOf).values.mapNotNull { same ->
        val line = same.first()
        val total = same.sumOf { it.quantity }
        val limit =
            when (val card = cards[line.name]) {
                null -> 1
                else -> card.run { FormatCheck.copyLimit(name, typeLine, foldedRules, 1) } ?: return@mapNotNull null
            }
        if (total <= limit) return@mapNotNull null
        DeckViolation(
            "TOO_MANY_COPIES",
            "${line.name}: $total copies. Commander allows $limit.",
            line.lineNumber,
        )
    }

    private fun legality(
        line: DeckEntry,
        card: CommanderCard?,
    ): List<DeckViolation> {
        val statuses = card?.statuses.orEmpty()
        val (code, words) =
            when {
                "banned" in statuses -> "BANNED" to "${line.name} is banned in Commander."
                "legal" in statuses -> return emptyList()
                "not_legal" in statuses -> "NOT_LEGAL" to "${line.name} is not legal in Commander."
                else -> "LEGALITY_UNKNOWN" to "Arena doesn't know if ${line.name} can be played in Commander."
            }
        return listOf(DeckViolation(code, words, line.lineNumber))
    }

    private fun colors(
        deck: ParsedDeck,
        cards: Map<String, CommanderCard>,
        lines: DeckNaming,
    ): List<DeckViolation> {
        // Without a commander Arena knows, there are no colors to be inside.
        val leaders = deck.commanders.map { cards[it.name] ?: return emptyList() }
        if (leaders.isEmpty()) return emptyList()
        val whose = if (leaders.size == 1) "commander's" else "commanders'"
        val others = (deck.entries.filter { !it.commander } + deck.sideboard).distinctBy(lines::cardOf)
        val beyond = CommanderColors(leaders).outside(others.mapNotNull { cards[it.name] })
        return others.mapNotNull { line ->
            val outside = COLORS.filterKeys { it in beyond[cards[line.name]?.name].orEmpty() }.values.toList()
            if (outside.isEmpty()) return@mapNotNull null
            val said = listOf(outside.dropLast(1).joinToString(", "), outside.last()).filter { it.isNotEmpty() }
            val not = if (outside.size == 1) "which is not one of" else "which are not"
            DeckViolation(
                "OUTSIDE_COLORS",
                "${line.name} has ${said.joinToString(" and ")} in it, $not your $whose colors.",
                line.lineNumber,
            )
        }
    }

    private val COLORS = linkedMapOf('W' to "white", 'U' to "blue", 'B' to "black", 'R' to "red", 'G' to "green")
}
