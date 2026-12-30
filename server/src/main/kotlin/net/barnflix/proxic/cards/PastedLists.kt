package net.barnflix.proxic.cards

import java.sql.Connection

// Reading a pasted list, line by line.

/**
 * A pasted list, line by line (Windows deck_from_text, with its
 * whole-library defaults). Arena adds: the deck's name from a "// Name"
 * first line; every line that names nothing, by its place; each skipped
 * section with its line count; Attractions and Contraptions read into the
 * deck (the card's own type puts it in its side deck); and a printing with
 * no picture swapped for one with a picture (the owner's choice).
 */
fun CardLookup.read(text: String): ReadList =
    dataSource.connection.use { c ->
        val lines = mutableListOf<ListLine>()
        val notFound = mutableListOf<MissingLine>()
        val skipped = mutableListOf<SkippedSection>()
        var name: String? = null
        var format: DeckFormat? = null
        var board: String? = "main"
        val rows = text.trimStart(BOM).lines()
        val first = rows.indexOfFirst { it.trim(BOM, ' ', '\t').isNotEmpty() }
        rows.forEachIndexed { index, raw ->
            val line = raw.trim().trim(BOM).trim()
            when {
                // A list with a Commander heading often has none over the rest, only a space between.
                line.isEmpty() -> {
                    val led = lines.any { it.board == COMMANDER } || notFound.any { it.board == COMMANDER }
                    if (board == COMMANDER && led) board = "main"
                }

                line.startsWith("#") -> {}

                line.startsWith("//") -> {
                    if (index == first && line.length <= MAX_LINE) {
                        name = deckName(line)
                        format = c.deckFormat(line)
                    }
                }

                section(line) != null -> {
                    board = section(line)!!.board
                    if (board == null) skipped += SkippedSection(index, line.trimEnd(':').trim(), 0)
                }

                board == null -> {
                    skipped[skipped.lastIndex] = skipped.last().let { it.copy(lines = it.lines + 1) }
                }

                // No card is this long, and a pattern would read it for a long time.
                line.length > MAX_LINE -> {
                    notFound += MissingLine(index, line.take(MAX_LINE), 1, board!!)
                }

                else -> {
                    when (val read = c.readLine(index, line, board!!)) {
                        is ListLine -> {
                            lines += read
                        }

                        is MissingLine -> {
                            notFound += read
                        }

                        null -> {}
                    }
                }
            }
        }
        ReadList(name, format, lines, notFound, skipped)
    }

/** One card line: what it named, or the line itself when it named nothing; null for "0 Island" or a heading. */
private fun Connection.readLine(
    index: Int,
    line: String,
    board: String,
): ReadLine? {
    val counted = LINE.matchEntire(line)
    val quantity = counted?.groupValues?.get(1)?.toIntOrNull() ?: if (counted == null) 1 else 0
    if (quantity <= 0) return null
    val printing = resolve(counted?.groupValues?.get(2)?.trim() ?: line)
    return when {
        printing != null -> {
            val pictured = if (printing.hasPicture) null else withPicture(printing)
            ListLine(index, quantity, board, pictured ?: printing, pictured?.let { faceless(printing) })
        }

        // A bare line nothing matches that reads as a heading ("Creatures (24)", "Lands:") is not a card.
        counted == null && HEADING.matches(line) -> {
            null
        }

        else -> {
            MissingLine(index, line, quantity, board)
        }
    }
}

/** "// Burn (modern)": Modern, by Scryfall's word for it or its name; null for anything else. */
private fun Connection.deckFormat(line: String): DeckFormat? {
    val said =
        NAMED
            .matchEntire(line.removePrefix("//").trim())
            ?.groupValues
            ?.get(2)
            ?.trim() ?: return null
    return prepareStatement(FORMATS)
        .use { s ->
            s.executeQuery().use { r -> buildList { while (r.next()) add(Formats.of(r.getString(1))) } }
        }.firstOrNull { said.equals(it.key, ignoreCase = true) || said.equals(it.name, ignoreCase = true) }
}

/** A section heading: Deck / Sideboard / Commander start a board, Maybeboard and the like are skipped. */
private class Section(
    val board: String?,
)

private fun section(line: String): Section? =
    when (line.lowercase().trimEnd(':').trim()) {
        in MAIN_HEADERS -> Section("main")
        in LEADER_HEADERS -> Section(COMMANDER)
        in SIDE_HEADERS -> Section("side")
        in SKIP_HEADERS -> Section(null)
        else -> null
    }

private const val BOM = '\uFEFF'

/** Every format of the live list: Scryfall gives each card a status in all of them. */
private const val FORMATS =
    "SELECT jsonb_object_keys(legalities) FROM " +
        "(SELECT legalities FROM card_printing WHERE $LIVE AND legalities <> '{}' LIMIT 1) one"

/** The longest line read; the longest card name with its set and number is about half of it. */
private const val MAX_LINE = 300

/** "4 Bolt", "4x Bolt", "4 x Bolt", from a trimmed line. No two parts can share a space: that took for ever. */
private val LINE = Regex("""^(\d++)(?:\s*+[xX])?\s++(\S.*)$""", RegexOption.DOT_MATCHES_ALL)

private val SIDE_HEADERS = setOf("sideboard", "side", "sb")

// The owner's choice: Attractions and Contraptions are read into the deck, where each card's
// own type puts it in its side deck; the Windows app skipped Attractions.
private val MAIN_HEADERS =
    setOf("deck", "main", "maindeck", "mainboard", "companion", "attractions", "contraptions")

/** Who leads the deck; "Commander (1)" too. */
private const val COMMANDER = "commander"
private val LEADER_HEADERS = setOf(COMMANDER, "commanders", "commander (1)", "commanders (2)")
private val SKIP_HEADERS = setOf("maybeboard", "maybe", "considering", "tokens", "stickers", "about")

/** A bare line that reads as a heading: ends in a count in brackets or a colon. */
private val HEADING = Regex("""^\D.*(\(\d+\)|:)$""")
private val NAMED = Regex("""^(.+?)\s*\(([^()]+)\)$""")

/** "// Rakdos Goblins" or "// Burn (modern)": the name, without a format or count in brackets. */
private fun deckName(line: String): String? {
    val body = line.removePrefix("//").trim()
    return (NAMED.matchEntire(body)?.groupValues?.get(1) ?: body).trim().ifEmpty { null }
}
