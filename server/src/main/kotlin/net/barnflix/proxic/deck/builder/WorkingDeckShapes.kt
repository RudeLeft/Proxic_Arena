package net.barnflix.proxic.deck.builder

import kotlinx.serialization.Serializable
import net.barnflix.proxic.cards.DeckFormat

// What the Deck Builder's working deck routes send and read.

@Serializable
data class WorkingDeckList(
    val decks: List<WorkingDeckSummary>,
)

@Serializable
data class WorkingOrigin(
    val deckId: String,
    val displayName: String,
    /** The player's record with it, counted over its current version only. */
    val wins: Int,
    val losses: Int,
)

@Serializable
data class WorkingDeckView(
    val workingDeckId: String,
    val displayName: String,
    val revision: Long,
    val lines: List<WorkingLine>,
    /** The Deck Depot deck it came from, or null (a new deck, or Edit a copy). */
    val origin: WorkingOrigin? = null,
    /** Cards changed since it was put in Deck Depot (Decision 149 Q5); 0 with no origin. */
    val changed: Int = 0,
    /** Cards no printing has a picture of yet: Put in Deck Depot waits for them. */
    val waits: List<String> = emptyList(),
    /** Spec 0287 -- the format it is built for; null for any format. */
    val format: DeckFormat? = null,
    /** Spec 0294 -- the pictures picked for the tokens it brings, a line for each. */
    val tokens: List<WorkingLine> = emptyList(),
)

@Serializable
data class SaveLinesRequest(
    val revision: Long = -1,
    val lines: List<WorkingLine> = emptyList(),
)

@Serializable
data class SavedLines(
    val revision: Long,
    val changed: Int,
    val waits: List<String>,
)

@Serializable
data class WorkingNameRequest(
    val displayName: String = "",
)

@Serializable
data class WorkingNamed(
    val displayName: String,
)

@Serializable
data class PutRequest(
    /** Update the Deck Depot deck it came from; otherwise a new deck. */
    val update: Boolean = false,
    /** A new deck's name; the working deck's own when absent. */
    val displayName: String? = null,
)

@Serializable
data class PutView(
    val deckId: String,
    val displayName: String,
    val updated: Boolean,
)

/** A refusal with what the page needs to say it: each reason, a free name. */
@Serializable
data class WorkingRefusal(
    val errorCode: String,
    val detail: String,
    val problems: List<String> = emptyList(),
    val suggestion: String? = null,
    val requestId: String? = null,
)

@Serializable
data class EditedView(
    val workingDeckId: String,
)

@Serializable
data class CheckRequest(
    val lines: List<WorkingLine> = emptyList(),
    val format: String? = null,
    val tokens: List<WorkingLine> = emptyList(),
)
