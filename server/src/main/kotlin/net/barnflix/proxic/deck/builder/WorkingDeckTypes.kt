package net.barnflix.proxic.deck.builder

import kotlinx.serialization.Serializable
import java.util.UUID

// A working deck, its lines, and how a save or a rename ends.

/** One line of a working deck: a card, in one printing, so many copies, in the main deck, the sideboard or as commander. */
@Serializable
data class WorkingLine(
    val quantity: Int,
    val cardName: String,
    val setCode: String? = null,
    val collectorNumber: String? = null,
    val sideboard: Boolean = false,
    /** One of the deck's commanders. Only a deck built for Commander has any. */
    val commander: Boolean = false,
)

/** A working deck as stored. */
data class WorkingDeck(
    val id: UUID,
    val owner: UUID,
    val displayName: String,
    val icon: String?,
    val originDeckId: UUID?,
    val revision: Long,
    val lines: List<WorkingLine>,
    /** The format it is built for, by Scryfall's key; null for any format. */
    val format: String? = null,
    /** The pictures picked for the tokens it brings. */
    val tokens: List<WorkingLine> = emptyList(),
)

/** A working deck in the page's list. */
@Serializable
data class WorkingDeckSummary(
    val workingDeckId: String,
    val displayName: String,
    val cards: Int,
    val updatedAt: String,
    /** Its place among the open tabs; null while it is put away. */
    val tab: Int? = null,
    /** It came from a Deck Depot deck, or was put there. */
    val inDepot: Boolean = false,
    /** Cards changed since (the owner's choice); counted for an open tab only. */
    val changed: Int = 0,
)

sealed interface SaveResult {
    data class Saved(
        val revision: Long,
    ) : SaveResult

    /** The page saw an older revision than the one stored: the newer one stays. */
    data object Stale : SaveResult

    data object Gone : SaveResult
}

sealed interface WorkingRename {
    data object Renamed : WorkingRename

    /** Taken: [suggestion] is the next free name ("Goblins 2"). */
    data class Taken(
        val suggestion: String,
    ) : WorkingRename

    data object Gone : WorkingRename
}

/** A new working deck's name, icon and the Depot deck (and its version) it came from. */
internal class WorkingHead(
    val name: String,
    val icon: String? = null,
    val origin: Pair<UUID, Int>? = null,
    val format: String? = null,
    val tokens: List<WorkingLine> = emptyList(),
)
