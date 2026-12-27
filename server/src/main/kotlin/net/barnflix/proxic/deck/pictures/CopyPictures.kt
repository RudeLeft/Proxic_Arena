package net.barnflix.proxic.deck.pictures

import net.barnflix.proxic.cards.PictureCopyStore
import net.barnflix.proxic.deck.depot.DeckDetail

/**
 * Spec 0270 -- a line with no picture of its own whose printing (set and
 * number) the card list knows wears the copy's picture: its store address
 * when copied, else the first-look address, which the page draws as an empty
 * frame with a spinning ring until the picture arrives (Decision 147 q3 B).
 * A deck's own pictures are never replaced.
 */
internal fun copyPictures(
    detail: DeckDetail,
    find: ((Set<Pair<String, String>>) -> Map<Pair<String, String>, PictureCopyStore.PrintingPicture>)?,
): DeckDetail {
    val bare = detail.entries.filter { it.artUrl == null && it.setCode != null && it.collectorNumber != null }
    if (find == null || bare.isEmpty()) return detail
    val found = find(bare.map { it.setCode!!.lowercase() to it.collectorNumber!! }.toSet())
    return detail.copy(
        entries =
            detail.entries.map { entry ->
                val printing =
                    found[(entry.setCode?.lowercase() ?: "") to (entry.collectorNumber ?: "")]
                        ?.takeIf { entry.artUrl == null }
                        ?: return@map entry
                entry.copy(
                    artUrl =
                        printing.fullSha?.let { "/api/pictures/$it" }
                            ?: "/api/card-pictures/${printing.printingId}",
                )
            },
    )
}
