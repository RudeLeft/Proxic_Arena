package net.barnflix.proxic.deck.check

import net.barnflix.proxic.deck.DeckEntry

/**
 * Whether a deck's cards, its commanders among them, meet its companion's
 * condition (CR 702.139c). The engine looks at the library alone, so a
 * commander that breaks the condition is caught only here.
 */
object CommanderCompanion {
    /** Legal in Commander but as a companion (Wizards of the Coast, 9 February 2026). */
    private const val BANNED = "Lutri, the Spellchaser"
    private const val LARGER = CommanderFormat.CARDS + 20

    /** Yorion's condition, in the card's own words. */
    private val LARGER_DECK = Regex("twenty cards more")

    fun violations(
        line: DeckEntry,
        companion: CommanderCard,
        deck: List<DeckEntry>,
        cards: Map<String, CommanderCard>,
    ): List<DeckViolation> {
        fun not(
            why: String,
            at: DeckEntry,
        ) = DeckViolation("COMPANION", "${line.name} can't be your companion: $why", at.lineNumber)
        if (companion.name == BANNED) return listOf(not("it is banned as one in Commander.", line))
        val words = companion.abilities.first { it.startsWith("Companion") }
        if (LARGER_DECK in words) {
            return listOfNotNull(
                not("your deck needs $LARGER cards.", line).takeIf { deck.sumOf { it.quantity } < LARGER },
            )
        }
        val known = deck.distinctBy { it.name }.mapNotNull { entry -> cards[entry.name]?.let { entry to it } }
        return breaking(words, known).map { not("${it.name} breaks its condition.", it) }
    }

    private fun breaking(
        words: String,
        deck: List<Pair<DeckEntry, CommanderCard>>,
    ): List<DeckEntry> {
        if ("shares a card type" in words) return listOfNotNull(notSharing(deck))
        val meets: (CommanderCard) -> Boolean =
            when {
                "mana value 2 or less" in words -> { c -> !c.permanent || c.manaValue <= 2 }

                "mana value 3 or greater" in words -> { c -> c.land || c.manaValue >= 3 }

                "even mana value" in words -> { c -> c.manaValue % 2 == 0 }

                "odd mana value" in words -> { c -> c.land || c.manaValue % 2 == 1 }

                "same mana symbol" in words -> { c -> SYMBOL.findAll(c.manaCost).map { it.value }.isDistinct() }

                "Each creature card" in words -> { c ->
                    "Creature" !in c.cardTypes ||
                        c.subtypes.split(' ').any { it in KINDS }
                }

                "activated ability" in words -> { c -> !c.permanent || activated(c) }

                else -> { _ -> true }
            }
        return deck.filterNot { meets(it.second) }.map { it.first }
    }

    /** The first card with no type that all the cards before it have. */
    private fun notSharing(deck: List<Pair<DeckEntry, CommanderCard>>): DeckEntry? {
        val spells = deck.filterNot { it.second.land }
        var shared = TYPES
        return spells
            .firstOrNull { (_, card) ->
                shared = shared intersect card.cardTypes
                shared.isEmpty()
            }?.first
    }

    private fun activated(card: CommanderCard): Boolean =
        BASIC.any { it in card.subtypes.split(' ') } ||
            card.rules
                .replace(REMINDER, "")
                .replace(QUOTED, "")
                .let { ":" in it || KEYWORD.containsMatchIn(it) }

    private fun Sequence<String>.isDistinct() = toList().let { it.size == it.toSet().size }

    private val CommanderCard.land get() = "Land" in cardTypes
    private val CommanderCard.permanent get() = "Instant" !in cardTypes && "Sorcery" !in cardTypes

    private val SYMBOL = Regex("\\{[^}]+}")
    private val REMINDER = Regex("\\([^)]*\\)")
    private val QUOTED = Regex("[\"“][^\"”]*[\"”]")
    private val KINDS = listOf("Cat", "Elemental", "Nightmare", "Dinosaur", "Beast")
    private val BASIC = setOf("Plains", "Island", "Swamp", "Mountain", "Forest")
    private val TYPES =
        setOf("Artifact", "Battle", "Creature", "Enchantment", "Instant", "Kindred", "Planeswalker", "Sorcery")

    /** The keywords that are activated abilities with no colon in their words. */
    private val KEYWORD =
        Regex(
            "^(equip|\\w*cycling|crew|level up|reconfigure|fortify|unearth|embalm|eternalize|scavenge|outlast|" +
                "(commander )?ninjutsu|transmute|transfigure|aura swap|reinforce|encore|saddle|station|craft)\\b",
            setOf(RegexOption.IGNORE_CASE, RegexOption.MULTILINE),
        )
}
