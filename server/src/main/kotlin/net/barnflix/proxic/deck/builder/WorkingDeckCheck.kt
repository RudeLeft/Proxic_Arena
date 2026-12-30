package net.barnflix.proxic.deck.builder

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import net.barnflix.proxic.cards.Formats
import net.barnflix.proxic.deck.ParsedDeck
import net.barnflix.proxic.deck.check.CardResolution
import net.barnflix.proxic.deck.check.DeckLegality
import net.barnflix.proxic.deck.check.DeckPool
import net.barnflix.proxic.deck.check.DeckRules
import net.barnflix.proxic.deck.check.sideboardUnused
import net.barnflix.proxic.deck.frontFaceOf
import java.util.Locale
import javax.sql.DataSource

// The owner's choice: the deck
// column's check, shown at once as the player builds and run again by Put in
// Deck Depot (WorkingDeckPut), so the page's warnings and the server's
// refusals are one list in one set of words.
//
// What stops a deck is read from the engine's deck rules document
// (DeckPool) and worded by the import's own code: OpenFormat's size,
// copies, sideboard and side deck rules, with each card's side deck as the
// engine reads it; a card the engine does not play, or whose printing
// matters and is not one it has (cardsRefused's words); a sideboard nothing
// in the deck uses is left out first (SideboardUse), as import leaves it.
// One thing only warns: a legendary permanent held more than once (the
// Windows Deck Builder's ARN-009 words, from the card list's type line).

/** One reason, as the column lists it: its words, whether it stops the deck, and the lines it is about. */
@Serializable
data class CheckReason(
    val text: String,
    val stops: Boolean,
    /** Indexes into the deck's lines. */
    val lines: List<Int> = emptyList(),
    /** The deck size it missed (60 or 100); null for any other reason. */
    val limit: Int? = null,
)

/** A line's card as the column shows it: its printing's picture, cost and group. */
@Serializable
data class LineCard(
    val printingId: String,
    val manaCost: String,
    val cmc: Double,
    /** LAND, CREATURE or SPELL: the engine's rule (land, else creature, else spell) on the front face. */
    val category: String,
    val typeLine: String,
    val layout: String? = null,
    val foldedRules: String = "",
    /** CONTRAPTIONS or ATTRACTIONS when the engine sends it to a side deck. */
    val section: String? = null,
    /** In a Commander deck. */
    val commander: CommanderSide? = null,
)

/** A card as the box of a Commander deck needs it. */
@Serializable
data class CommanderSide(
    /** The letters of its color identity. */
    val colors: String,
    /** It can be this deck's commander. */
    val leads: Boolean,
    /** It can lead beside the 1 commander the deck has. */
    val beside: Boolean,
    /** It can have a second commander beside it. */
    val pairs: Boolean,
)

@Serializable
data class BroughtView(
    val name: String,
    val why: String,
    val printingId: String? = null,
    /** A token, whose picture a player can pick. */
    val token: Boolean = false,
)

@Serializable
data class DeckCheckView(
    /** False when the engine's deck rules could not be read just now: nothing is said about the deck. */
    val checked: Boolean,
    val reasons: List<CheckReason>,
    /** By line; null for a card the card list does not hold. */
    val cards: List<LineCard?>,
    val sideboardLeftOut: Boolean,
    val brought: List<BroughtView>,
    /** The check of the format the deck is built for; null for any format. It stops nothing; Commander's rules do. */
    val format: FormatCheckView? = null,
)

/** The stops of a deck, and whether its sideboard is left out. */
data class DeckStops(
    val reasons: List<CheckReason>,
    val sideboardLeftOut: Boolean,
    /** Some reason is a rule of Open Format (the rest are cards the engine does not play). */
    val notLegal: Boolean,
)

class WorkingDeckCheck(
    dataSource: DataSource,
    /** The rules without a wait ([DeckRules.ready]); null: [rules] never makes anybody wait. */
    private val ready: (() -> DeckRules.Document?)? = null,
    private val rules: () -> DeckRules.Document?,
) {
    private val cards = CheckCards(dataSource)
    private val legality = DeckLegality(dataSource)

    fun check(
        lines: List<WorkingLine>,
        format: String? = null,
        tokens: List<WorkingLine> = emptyList(),
    ): DeckCheckView {
        val rows = cards.forLines(lines)
        val pool = rules()?.let { DeckPool.of(it) }
        val stops = pool?.let { stops(lines, it, format) }
        val kept = lines.indices.filter { stops?.sideboardLeftOut != true || !lines[it].sideboard }
        val brought = BroughtCards.of(kept.mapNotNull { rows[it] }, cards, tokens)
        val sections = lines.map { pool?.card(it.cardName)?.section }
        val sides = if (Formats.isCommander(format) || lines.any { it.commander }) sides(lines) else emptyMap()
        return DeckCheckView(
            checked = stops != null,
            reasons = stops?.reasons.orEmpty() + legendary(lines, rows),
            cards = rows.mapIndexed { i, row -> row?.let { lineCard(it, sections[i], sides[lines[i].cardName]) } },
            sideboardLeftOut = stops?.sideboardLeftOut == true,
            brought =
                brought.map {
                    val token = it.kind == BroughtKind.TOKEN && it.printing != null
                    BroughtView(it.name, it.why, it.printing?.id?.toString(), token)
                },
            format =
                format?.let {
                    // A side deck's cards (Attractions, Contraptions) are not of the deck's size.
                    val own = lines.indices.filter { i -> sections[i] == null }
                    val seen =
                        FormatCheck.of(
                            it,
                            own.map { i -> lines[i].run { FormatLine(cardName, quantity, sideboard, rows[i]) } },
                        )
                    // Commander's rules stop the deck: what is wrong is what the reasons say.
                    if (Formats.isCommander(it)) {
                        val (stop, warn) = stops?.reasons.orEmpty().partition { r -> r.stops }
                        seen.copy(problems = stop.map { r -> r.text }, notes = warn.map { r -> r.text })
                    } else {
                        seen
                    }
                },
        )
    }

    private fun sides(lines: List<WorkingLine>): Map<String, CommanderSide> {
        val cards = legality.commanderCards(lines.map { it.cardName })
        val alone = lines.filter { it.commander }.singleOrNull()?.takeIf { it.quantity == 1 }
        val first = alone?.let { cards[it.cardName] }
        return cards.mapValues { (name, card) ->
            CommanderSide(
                "WUBRG".filter { it in card.colors },
                card.leads,
                first != null && name != alone.cardName && card.leadsWith(first),
                card.pairs,
            )
        }
    }

    /** Each line's card in full, for the .json download. */
    fun details(lines: List<WorkingLine>): List<JsonObject?> {
        val rows = cards.forLines(lines)
        val full = cards.details(rows.mapNotNull { it?.id })
        return rows.map { row -> row?.let { full[it.id] } }
    }

    /** The deck's stops from the engine's deck rules; null when they could not be read just now. */
    fun stops(
        lines: List<WorkingLine>,
        format: String?,
    ): DeckStops? = rules()?.let { stops(lines, DeckPool.of(it), format) }

    /** The reasons that stop the deck, in the import's words and order. */
    private fun stops(
        lines: List<WorkingLine>,
        pool: DeckPool,
        format: String?,
    ): DeckStops {
        val sent = WorkingDeckPut.parsed(lines)
        val commander = Formats.isCommander(format) || sent.commanders.isNotEmpty()
        val leftOut = sideboardUnused(sent, pool)
        val deck = if (leftOut) sent.copy(sideboard = emptyList()) else sent
        val sections = deck.allEntries.mapNotNull { e -> pool.card(e.name)?.section?.let { e.name to it } }.toMap()
        val names = deck.allEntries.mapNotNull { e -> pool.card(e.name)?.let { e.name to it.name } }.toMap()
        val violations =
            legality.violations(deck, sections, names, commander).map { v ->
                val about =
                    if (v.line > 0) {
                        val card = { name: String -> (names[name] ?: name).lowercase(Locale.ROOT) }
                        val same = card(lines[v.line - 1].cardName)
                        deck.allEntries.filter { card(it.name) == same }.map { it.lineNumber - 1 }
                    } else {
                        emptyList()
                    }
                CheckReason(v.detail, true, about, v.limit)
            }
        val refused =
            deck.allEntries.mapNotNull { e ->
                val card = pool.card(e.name)
                val words =
                    when {
                        card == null -> CardResolution.wordsFor(CardResolution.Status.NOT_FOUND)
                        !pool.hasPrinting(card, e.setCode, e.collectorNumber) -> PRINTING_MATTERS
                        else -> return@mapNotNull null
                    }
                CheckReason("Line ${e.lineNumber}, ${e.name}: $words", true, listOf(e.lineNumber - 1))
            }
        return DeckStops(violations + refused, leftOut, violations.isNotEmpty())
    }

    /**
     * What the deck's cards bring, for Put in Deck Depot: [lines] as kept (a
     * left-out sideboard taken off), its tokens in the pictures picked.
     */
    fun brought(
        lines: List<WorkingLine>,
        tokens: List<WorkingLine>,
    ): List<Brought> = BroughtCards.of(cards.forLines(lines).filterNotNull(), cards, tokens)

    /** [lines] as Put in Deck Depot would keep them: less a sideboard nothing uses, once the rules can say. */
    fun kept(lines: List<WorkingLine>): List<WorkingLine> {
        if (lines.none { it.sideboard }) return lines
        val pool = (ready ?: rules)()?.let(DeckPool::of) ?: return lines
        return if (sideboardUnused(WorkingDeckPut.parsed(lines), pool)) lines.filter { !it.sideboard } else lines
    }

    companion object {
        private fun sideboardUnused(
            deck: ParsedDeck,
            pool: DeckPool,
        ) = sideboardUnused(deck) { pool.card(it.name)?.sideboard }

        /** The words for a card whose printing changes what it does, in a printing the engine lacks. */
        const val PRINTING_MATTERS = "This card works differently in each printing, and Arena doesn't have this one."

        private val PERMANENT = setOf("artifact", "battle", "creature", "enchantment", "land", "planeswalker")

        /** Any face Legendary and a permanent type (the Windows app's _is_legendary_permanent). */
        internal fun legendaryPermanent(typeLine: String): Boolean =
            typeLine.split("//").any { face ->
                val words =
                    face
                        .trim()
                        .split(Regex("\\s+[—–-]\\s+"), limit = 2)[0]
                        .split(Regex("\\s+"))
                        .map { it.lowercase(Locale.ROOT) }
                        .toSet()
                "legendary" in words && words.any { it in PERMANENT }
            }

        /** ARN-009 -- a legendary permanent held more than once in the main deck: a warning, never a stop. */
        internal fun legendary(
            lines: List<WorkingLine>,
            rows: List<CheckRow?>,
        ): List<CheckReason> =
            lines.indices
                .filter { !lines[it].sideboard && rows[it]?.let { r -> legendaryPermanent(r.typeLine) } == true }
                .groupBy {
                    frontFaceOf(lines[it].cardName).lowercase(Locale.ROOT)
                }.mapNotNull { (_, at) ->
                    val copies = at.sumOf { lines[it].quantity }
                    if (copies < 2) return@mapNotNull null
                    val name = frontFaceOf(lines[at.first()].cardName)
                    CheckReason(
                        "$name: $copies copies. Allowed, but it's legendary: you can control only one at a time, " +
                            "so Arena asks you to discard the other.",
                        false,
                        at,
                    )
                }

        private fun lineCard(
            row: CheckRow,
            section: String?,
            commander: CommanderSide?,
        ): LineCard {
            val front = row.typeLine.substringBefore(" // ")
            val words = front.split(Regex("[\\s—–-]+")).toSet()
            val category =
                when {
                    "Land" in words -> "LAND"
                    "Creature" in words -> "CREATURE"
                    else -> "SPELL"
                }
            return LineCard(
                row.id.toString(),
                row.manaCost.substringBefore(" // ").trim(),
                row.cmc,
                category,
                row.typeLine,
                row.layout,
                row.foldedRules,
                section,
                commander,
            )
        }
    }
}
