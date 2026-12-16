package net.barnflix.proxic.deck

import java.util.Locale

/**
 * Spec 0215 (Phase 12 Decision 90, S4 B and "Leave them out") -- what import
 * keeps of a sent deck's sideboard: the deck as kept, the pictures not kept,
 * and the sender's notes. Kept whole when something in the deck uses it;
 * otherwise no sideboard lines, no pictures of its own cards, and
 * [SIDEBOARD_LEFT_OUT].
 */
internal data class SideboardUse(
    val deck: ParsedDeck,
    val skippedPictures: Set<String>,
    val notes: List<String>,
) {
    companion object {
        fun of(
            sent: ParsedDeck,
            resolutions: Map<String, CardResolution>,
        ): SideboardUse =
            if (sideboardUnused(sent, resolutions)) {
                SideboardUse(
                    sent.copy(sideboard = emptyList()),
                    leftOutPictures(sent, resolutions),
                    listOf(SIDEBOARD_LEFT_OUT),
                )
            } else {
                SideboardUse(sent, emptySet(), emptyList())
            }
    }
}

/** Spec 0215 (Phase 12 Decision 90, "Leave them out") -- the sender's note when a sideboard is dropped. */
internal const val SIDEBOARD_LEFT_OUT = "Sideboard left out: nothing in this deck uses it."

/**
 * Spec 0215 (Phase 12 Decision 90, "Leave them out") -- a sideboard is kept
 * only when something in the deck can use it: a card in the deck that
 * reaches outside the game or puts a card there (Burning Wish, a Learn card,
 * Wizened Arbiter), or a companion in the sideboard. Forge's script decides
 * which cards those are (the worker's `sideboard`, ARCH-001), never a list of
 * names here. True when the deck has a sideboard and nothing uses it. With no
 * answer from the card checker nothing is said here (the import is refused
 * as not checked anyway).
 */
internal fun sideboardUnused(
    deck: ParsedDeck,
    resolutions: Map<String, CardResolution>,
): Boolean {
    if (deck.sideboard.isEmpty()) return false
    if (resolutions.values.any { it.status == CardResolution.Status.UNAVAILABLE }) return false
    val mainUses = deck.entries.any { resolutions[it.resolutionKey]?.sideboard == CardResolution.USES_SIDEBOARD }
    val companion = deck.sideboard.any { resolutions[it.resolutionKey]?.sideboard == CardResolution.COMPANION }
    return !mainUses && !companion
}

/**
 * Spec 0215 -- the names (front faces and the faces they turn to, lowercase)
 * of the left-out sideboard's cards that nothing kept in the deck or its
 * tokens also wears: their pictures are not kept.
 */
internal fun leftOutPictures(
    deck: ParsedDeck,
    resolutions: Map<String, CardResolution>,
): Set<String> {
    fun names(entries: List<DeckEntry>) =
        entries
            .flatMap { listOfNotNull(it.frontFaceName, resolutions[it.resolutionKey]?.backFace) }
            .map { it.lowercase(Locale.ROOT) }
            .toSet()
    return names(deck.sideboard) - names(deck.entries + deck.tokens)
}
