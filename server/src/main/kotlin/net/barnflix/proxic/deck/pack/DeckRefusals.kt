package net.barnflix.proxic.deck.pack

import net.barnflix.proxic.deck.DeckEntry
import net.barnflix.proxic.deck.ParsedDeck
import net.barnflix.proxic.deck.builder.WorkingDeckCheck
import net.barnflix.proxic.deck.check.CardResolution
import net.barnflix.proxic.deck.check.DeckViolation
import net.barnflix.proxic.deck.check.OpenFormat
import net.barnflix.proxic.deck.check.resolutionKey

// Why a deck is refused: the format's rules, and cards that cannot be played.

/**
 * The rest of Open Format legality, with Forge's reading of which cards
 * are Contraptions or Attractions. With no answer from Forge there is no
 * reading either: nothing is said here, and the cards are reported as
 * not checked -- never a deck with Contraptions as too large.
 */
internal fun legalityByForge(
    deck: ParsedDeck,
    resolutions: Collection<CardResolution>,
): List<DeckViolation> {
    if (resolutions.any { it.status == CardResolution.Status.UNAVAILABLE }) return emptyList()
    val sections = resolutions.mapNotNull { r -> r.section?.let { r.name to it } }.toMap()
    return OpenFormat.validate(deck, sections)
}

internal fun notLegal(reasons: List<String>) =
    ImportResult.Rejected("DECK_NOT_LEGAL", "The deck is not legal in Open Format.", reasons)

internal fun notSupported(reasons: List<String>) =
    ImportResult.Rejected("CARDS_NOT_RESOLVED", "Some cards in this deck are not supported yet.", reasons)

/**
 * The cards Forge could not answer for, or null when every one plays.
 * Split from [runImport] (detekt's return count) when spec 0114 gave the
 * card checker being down its own one sentence.
 */
internal fun cardsRefused(
    deck: ParsedDeck,
    resolutions: Map<String, CardResolution>,
): ImportResult.Rejected? {
    if (resolutions.values.any { it.status == CardResolution.Status.UNAVAILABLE }) {
        // Spec 0114 (W2-099): the card checker was down, so no card was
        // checked. Said once, never as every card "not supported yet".
        return ImportResult.Rejected("CARDS_NOT_RESOLVED", CardResolution.NOT_CHECKED, emptyList())
    }
    // Spec 0024: a card Forge knows in another printing is kept in the
    // player's, unless its printing changes what it does.
    val unresolved = deck.allEntries.filter { resolutions[it.resolutionKey]?.playable != true }
    if (unresolved.isEmpty()) return null
    // Owner decision D2: one unresolvable card rejects the
    // whole import. Never a degraded or flagged deck, and
    // never a substitution (§2.94) -- of a CARD. A printing
    // is no longer one (spec 0024): the entry keeps the
    // player's printing and picture, and records Forge's.
    return notSupported(unresolved.map { entry -> notPlayable(entry, resolutions[entry.resolutionKey]) })
}

/** One refused line, naming the card; spec 0024's printing case in game words. */
private fun notPlayable(
    entry: DeckEntry,
    resolution: CardResolution?,
): String {
    val detail =
        if (resolution?.printingMatters == true) {
            WorkingDeckCheck.PRINTING_MATTERS
        } else {
            // Spec 0114 (W2-001, W2-101): fixed words keyed on the status,
            // never the rules engine's own text.
            resolution?.let { CardResolution.wordsFor(it.status) }
        }
    return "Line ${entry.lineNumber}, ${entry.name}${detail?.let { ": $it" } ?: ""}"
}
