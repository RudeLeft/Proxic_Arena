package net.barnflix.proxic.deck.check

/**
 * The colors a deck's cards may have: its commanders' (CR 903.5c), and what
 * their own words add. The Prismatic Piper brings a color its player chooses;
 * a Rulebreaker commander lets cards of a kind in whatever their color.
 */
class CommanderColors(
    leaders: List<CommanderCard>,
) {
    private val allowed = leaders.flatMap { it.colors }.toSet()
    private val chosen = leaders.count { CHOOSES in it.rules }
    private val words = leaders.flatMap { it.abilities }.filter { it.startsWith("Rulebreaker") }
    private val spellColor = words.any { "instant and sorcery cards" in it && "one color of your choice" in it }

    /** Each card that is outside, by name, with its colors that are. */
    fun outside(cards: List<CommanderCard>): Map<String, Set<Char>> {
        val beyond =
            cards
                .filter { card -> words.none { lets(it, card) } }
                .associateWith { it.colors - allowed }
                .filterValues { it.isNotEmpty() }
        // The colors still to choose are those that most of the cards need.
        val picked = most(beyond, chosen)
        val left = beyond.mapValues { it.value - picked }
        val spells = left.filterKeys { "Instant" in it.cardTypes || "Sorcery" in it.cardTypes }
        val spellPick = if (spellColor) most(spells, 1) else emptySet()
        return left
            .mapValues { (card, colors) -> if (card in spells) colors - spellPick else colors }
            .filterValues { it.isNotEmpty() }
            .mapKeys { it.key.name }
    }

    private fun most(
        cards: Map<CommanderCard, Set<Char>>,
        count: Int,
    ) = cards.values
        .flatten()
        .groupingBy { it }
        .eachCount()
        .entries
        .sortedByDescending { it.value }
        .take(count)
        .map { it.key }
        .toSet()

    private fun lets(
        words: String,
        card: CommanderCard,
    ): Boolean {
        if ("any land cards" in words && "Land" in card.cardTypes) return true
        if ("any basic land cards" in words && "Basic" in card.cardTypes) return true
        val kinds = KINDS.find(words)?.groupValues?.get(1) ?: return false
        val least =
            LEAST
                .find(kinds)
                ?.groupValues
                ?.get(1)
                ?.toInt() ?: 0
        val types = (card.cardTypes + card.subtypes.split(' ')).map { it.lowercase() }
        return card.manaValue >= least &&
            kinds
                .substringBefore(" cards")
                .lowercase()
                .split(" and ")
                .any { types.containsAll(it.split(' ')) }
    }

    private companion object {
        const val CHOOSES = "choose a color before the game begins"
        val KINDS = Regex("can have (.+?) of any color identity")
        val LEAST = Regex("mana value (\\d+) or greater")
    }
}
