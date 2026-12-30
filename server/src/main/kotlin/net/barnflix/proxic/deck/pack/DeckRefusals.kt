package net.barnflix.proxic.deck.pack

import net.barnflix.proxic.deck.DeckEntry
import net.barnflix.proxic.deck.ParsedDeck
import net.barnflix.proxic.deck.builder.WorkingDeckCheck
import net.barnflix.proxic.deck.check.CardResolution
import net.barnflix.proxic.deck.check.DeckLegality
import net.barnflix.proxic.deck.check.DeckViolation
import net.barnflix.proxic.deck.check.resolutionKey

// Why a deck is refused: the format's rules, and cards that cannot be played.

/**
 * The rest of Open Format legality, with Forge's reading of which cards
 * are Contraptions or Attractions. With no answer from Forge there is no
 * reading either: nothing is said here, and the cards are reported as
 * not checked -- never a deck with Contraptions as too large.
 */
internal fun legalityByForge(
    legality: DeckLegality,
    deck: ParsedDeck,
    resolutions: Collection<CardResolution>,
    commander: Boolean,
): List<DeckViolation> {
    if (resolutions.any { it.status == CardResolution.Status.UNAVAILABLE }) return emptyList()
    val sections = resolutions.mapNotNull { r -> r.section?.let { r.name to it } }.toMap()
    val names = resolutions.mapNotNull { r -> r.cardName?.let { r.name to it } }.toMap()
    return legality.violations(deck, sections, names, commander)
}

internal fun notLegal(
    reasons: List<String>,
    commander: Boolean,
) = ImportResult.Rejected(
    "DECK_NOT_LEGAL",
    "The deck is not legal in ${DeckLegality.formatOf(commander)}.",
    reasons,
)

internal fun notSupported(reasons: List<String>) =
    ImportResult.Rejected("CARDS_NOT_RESOLVED", "Some cards in this deck are not supported yet.", reasons)

/**
 * The cards Forge could not answer for, or null when every one plays. The
 * card checker being down has its own one sentence.
 */
internal fun cardsRefused(
    deck: ParsedDeck,
    resolutions: Map<String, CardResolution>,
): ImportResult.Rejected? {
    if (resolutions.values.any { it.status == CardResolution.Status.UNAVAILABLE }) {
        // The card checker was down, so no card was
        // checked. Said once, never as every card "not supported yet".
        return ImportResult.Rejected("CARDS_NOT_RESOLVED", CardResolution.NOT_CHECKED, emptyList())
    }
    // A card Forge knows in another printing is kept in the
    // player's, unless its printing changes what it does.
    val unresolved = deck.allEntries.filter { resolutions[it.resolutionKey]?.playable != true }
    if (unresolved.isEmpty()) return null
    // The owner's choice: one unresolvable card rejects the
    // whole import. Never a degraded or flagged deck, and
    // never a substitution -- of a CARD. A printing
    // is no longer one: the entry keeps the
    // player's printing and picture, and records Forge's.
    return notSupported(unresolved.map { entry -> notPlayable(entry, resolutions[entry.resolutionKey]) })
}

/** One refused line, naming the card, and a printing Arena lacks in game words. */
private fun notPlayable(
    entry: DeckEntry,
    resolution: CardResolution?,
): String {
    val detail =
        if (resolution?.printingMatters == true) {
            WorkingDeckCheck.PRINTING_MATTERS
        } else {
            // Fixed words keyed on the status,
            // never the rules engine's own text.
            resolution?.let { CardResolution.wordsFor(it.status) }
        }
    return "Line ${entry.lineNumber}, ${entry.name}${detail?.let { ": $it" } ?: ""}"
}
