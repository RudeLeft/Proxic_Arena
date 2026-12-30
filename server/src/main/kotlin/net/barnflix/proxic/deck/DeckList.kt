package net.barnflix.proxic.deck

import net.barnflix.proxic.base.PlayerWords

//
// The Deck Builder decklist, parsed.
//
// Grammar, observed from a real export rather than assumed:
//
// ```text
// // Basic_Mono_Red_65_Card_Deck (commander)
//
// 4 Fiery Temper [INR:154]
// 25 Mountain [FRA:287]
// 4 Reckless Stormseeker // Storm-Charged Slasher [MID:157]
// ```
//
// UTF-8, no BOM, LF line endings.
//
// A `// Tokens` line starts the token section. Every line
// after it is a token card, sent for its picture only:
//
// ```text
// // Tokens
// 1 Ape [TMH1:2]
// ```
//
// The owner's choice: a `// Sideboard` line starts the
// optional sideboard: every card line after it (until `// Tokens`) is a
// sideboard card, up to 15, kept only when something in the deck can use it.
// Until this spec it was an ordinary comment and its cards counted as the
// main deck.
//
// ```text
// // Sideboard
// 1 Lava Axe [M19:150]
// 1 Lurrus of the Dream-Den [IKO:226]
// ```
//
// A `// Commander` line starts the deck's commanders, 1 or 2 cards; a
// `// Deck` line goes back to the deck's other cards. A deck with a commander
// is a Commander deck, checked by CommanderFormat; with none, Open Format.
//

/** One parsed line. [sourceText] is kept verbatim. */
data class DeckEntry(
    val quantity: Int,
    val name: String,
    val setCode: String?,
    val collectorNumber: String?,
    val sourceText: String,
    val lineNumber: Int,
    /** A card of the deck's sideboard (the owner's choice), not the deck itself. */
    val sideboard: Boolean = false,
    /** One of the deck's commanders, a card of the deck itself. */
    val commander: Boolean = false,
) {
    /** The line's section, as stored and as the worker is told it. */
    val section: String get() =
        if (commander) {
            COMMANDER
        } else if (sideboard) {
            SIDEBOARD
        } else {
            MAIN
        }

    /**
     * The face the artwork is filed under.
     *
     * Pictures go by the FRONT face's name: that of
     * `Reckless Stormseeker // Storm-Charged Slasher` is `Reckless Stormseeker`.
     * The face it turns over to has a picture of its own, by its own name.
     */
    val frontFaceName: String get() = frontFaceOf(name)

    companion object {
        const val MAIN = "MAIN"
        const val SIDEBOARD = "SIDEBOARD"
        const val COMMANDER = "COMMANDER"
    }
}

/** A card's front face, or its whole name when it has one face. */
internal fun frontFaceOf(name: String): String = name.substringBefore(" // ").trim()

data class ParsedDeck(
    val declaredName: String?,
    val entries: List<DeckEntry>,
    /**
     * The token section: pictures only. Never resolved, never
     * counted, never in legality, so nothing that reads [entries] sees them.
     */
    val tokens: List<DeckEntry> = emptyList(),
    /**
     * The owner's choice: the optional sideboard: cards outside
     * the game a wish or a companion can use. Never in [entries], so the deck's
     * size and everything that reads the deck alone never sees them; each
     * entry has [DeckEntry.sideboard] set.
     */
    val sideboard: List<DeckEntry> = emptyList(),
) {
    /** The deck's commanders; a deck with one is a Commander deck. */
    val commanders: List<DeckEntry> get() = entries.filter { it.commander }

    val totalCards: Int get() = entries.sumOf { it.quantity }

    /** How many cards the sideboard holds. */
    val sideboardCards: Int get() = sideboard.sumOf { it.quantity }

    /** The deck's lines and its sideboard's, as stored together. */
    val allEntries: List<DeckEntry> get() = entries + sideboard

    companion object {
        /** A deck read back from storage: its lines split into the deck and its sideboard. */
        fun of(stored: List<DeckEntry>): ParsedDeck {
            val (side, main) = stored.partition { it.sideboard }
            return ParsedDeck(null, main, sideboard = side)
        }
    }
}

sealed interface DeckParseResult {
    data class Ok(
        val deck: ParsedDeck,
    ) : DeckParseResult

    /** [line] is 1-based, or 0 when the problem is the file itself. */
    data class Invalid(
        val reason: String,
        val line: Int,
    ) : DeckParseResult
}

object DeckListParser {
    /**
     * `<quantity> <card name> [<SET>:<COLLECTOR>]`
     *
     * The bracketed part is optional: a line may name no printing.
     *
     * The name is non-greedy up to the final bracket, because a card
     * name may itself contain brackets in principle and the LAST
     * group is the printing.
     */
    private val LINE = Regex("""^(\d+)\s+(.+?)(?:\s+\[([^:\]]+)(?::([^\]]+))?])?$""")

    private const val MAX_QUANTITY = 1000

    private const val TOKENS = "TOKENS"

    /** The longest card name is 141; a line far past it was made to be slow to read. */
    private const val MAX_LINE = 400

    /** The comment that starts the token section. */
    const val TOKENS_MARKER = "// Tokens"

    /** The comment that starts the sideboard section. */
    const val SIDEBOARD_MARKER = "// Sideboard"

    /** The comment that starts the commanders, and the one that goes back to the deck's other cards. */
    const val COMMANDER_MARKER = "// Commander"
    const val DECK_MARKER = "// Deck"

    /**
     * Parse decklist text. Never throws; a bad file is a result.
     *
     * The header's format label is deliberately NOT read. A real
     * export of a 65-card mono-red deck declared "(commander)"
     * (inspection finding 1) — the label reflects a Deck Builder
     * setting, not legality, and Commander is out of scope. Legality
     * is Proxic's own determination.
     */
    fun parse(text: String): DeckParseResult {
        // Tolerate CRLF even though the exporter writes LF: a package
        // can be hand-edited on Windows, and failing on a line ending
        // would be a baffling error for a file that looks identical.
        val lines = text.replace("\r\n", "\n").replace('\r', '\n').split('\n')

        var declaredName: String? = null
        val entries = mutableListOf<DeckEntry>()
        val tokens = mutableListOf<DeckEntry>()
        val sideboard = mutableListOf<DeckEntry>()
        var section = DeckEntry.MAIN

        lines.forEachIndexed { index, raw ->
            val lineNumber = index + 1
            val line = raw.trim()
            when {
                line.isEmpty() -> {
                    Unit
                }

                // Checked before the name, so a deck with no name line
                // never takes "Tokens" as its name.
                line.equals(TOKENS_MARKER, ignoreCase = true) -> {
                    section = TOKENS
                }

                // Likewise checked before the name.
                line.equals(SIDEBOARD_MARKER, ignoreCase = true) -> {
                    section = DeckEntry.SIDEBOARD
                }

                line.equals(COMMANDER_MARKER, ignoreCase = true) -> {
                    section = DeckEntry.COMMANDER
                }

                line.equals(DECK_MARKER, ignoreCase = true) && section == DeckEntry.COMMANDER -> {
                    section = DeckEntry.MAIN
                }

                line.startsWith("//") -> {
                    // First comment is the deck name; the trailing
                    // "(format)" is stripped and discarded.
                    if (declaredName == null) {
                        declaredName =
                            line
                                .removePrefix("//")
                                .trim()
                                .substringBeforeLast(" (")
                                .trim()
                                .ifEmpty { null }
                    }
                }

                else -> {
                    val match =
                        line.takeIf { it.length <= MAX_LINE }?.let(LINE::matchEntire)
                            ?: return DeckParseResult.Invalid(
                                "This line should be a number of copies and then a card name, " +
                                    "for example \"4 Lightning Bolt\".",
                                lineNumber,
                            )
                    val quantity =
                        match.groupValues[1].toIntOrNull()
                            ?: return DeckParseResult.Invalid(
                                "The number of copies is missing or is not a number.",
                                lineNumber,
                            )
                    // A quantity of zero is not a card, and an
                    // absurd one is a resource question, not a deck.
                    if (quantity <= 0) {
                        return DeckParseResult.Invalid("A card needs at least one copy.", lineNumber)
                    }
                    if (quantity > MAX_QUANTITY) {
                        return DeckParseResult.Invalid(
                            "${PlayerWords.number(quantity)} copies is too many; a line can have at most " +
                                "${PlayerWords.number(MAX_QUANTITY)}.",
                            lineNumber,
                        )
                    }
                    val name = match.groupValues[2].trim()
                    if (name.isEmpty()) {
                        return DeckParseResult.Invalid("This line has no card name.", lineNumber)
                    }
                    val into =
                        when (section) {
                            TOKENS -> tokens
                            DeckEntry.SIDEBOARD -> sideboard
                            else -> entries
                        }
                    into +=
                        DeckEntry(
                            quantity = quantity,
                            name = name,
                            setCode = match.groupValues[3].takeIf { it.isNotEmpty() },
                            collectorNumber = match.groupValues[4].takeIf { it.isNotEmpty() },
                            sourceText = raw,
                            lineNumber = lineNumber,
                            sideboard = section == DeckEntry.SIDEBOARD,
                            commander = section == DeckEntry.COMMANDER,
                        )
                }
            }
        }

        if (entries.isEmpty()) {
            return DeckParseResult.Invalid("The deck list has no cards in it.", 0)
        }
        return DeckParseResult.Ok(ParsedDeck(declaredName, entries, tokens, sideboard))
    }
}
