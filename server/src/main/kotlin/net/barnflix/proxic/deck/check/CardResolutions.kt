package net.barnflix.proxic.deck.check

import net.barnflix.proxic.deck.DeckEntry
import java.util.Locale

// What the rules engine answered about each card, and the key each answer is filed under.

/** What Forge said about one requested entry. */
data class CardResolution(
    val name: String,
    val status: Status,
    val detail: String?,
    val actualSet: String? = null,
    val actualNumber: String? = null,
    /** LAND, CREATURE or SPELL, as Forge reads the card. */
    val category: String? = null,
    /**
     * CONTRAPTIONS or ATTRACTIONS for a card that goes
     * to its own deck, as Forge reads it; null for the main deck.
     */
    val section: String? = null,
    /** The face a two-faced card turns over to, as Forge names it. */
    val backFace: String? = null,
    /** The card's colour identity as Forge reads it, "WUBRG" letters ("" colourless). */
    val colors: String? = null,
    /**
     * The card's printing changes what it does (an Attraction's
     * lights), as Forge reads it; such a card must come in a printing Forge has.
     */
    val printingMatters: Boolean = false,
    /**
     * The printing this answer was asked for: a deck line's own
     * set and collector number. Two lines of one card in two printings are
     * two questions, and each line keeps its own answer.
     */
    val requestedSet: String? = null,
    val requestedNumber: String? = null,
    /**
     * How the card uses a sideboard, as Forge's script reads it:
     * [USES_SIDEBOARD] (it reaches outside the game, or puts a card there) or
     * [COMPANION]; null for neither.
     */
    val sideboard: String? = null,
    /**
     * The printed card's type line and rules text, as Forge reads
     * them, kept with the deck so the Deck Depot can show a card's words when
     * its picture fails to load. Null when Forge found no card (or no text).
     */
    val typeLine: String? = null,
    val rulesText: String? = null,
    /** The card's own name: several written names find one card, and copies are counted by this one. */
    val cardName: String? = null,
) {
    /** The key the asking deck line finds this answer by. */
    val key: String get() = resolutionKey(name, requestedSet, requestedNumber)

    /**
     * A deck may hold this card as the entry asks. Forge knows the printing,
     * or knows the card and the printing does not change it: the player's
     * printing and picture are kept and Forge plays the one it recorded
     * (`actualSet`/`actualNumber`). The owner's choice.
     */
    val playable: Boolean
        get() = status == Status.RESOLVED || (status == Status.PRINTING_MISMATCH && !printingMatters)

    /**
     * A card that uses stickers has no status of its own (the owner's
     * choice): a sticker deck is given its sheets and plays.
     */
    enum class Status { RESOLVED, NOT_FOUND, PRINTING_MISMATCH, UNAVAILABLE }

    companion object {
        /** The card checker could not be asked, said once for the deck. */
        const val NOT_CHECKED = "The cards could not be checked just now. Try sending the deck again in a minute."

        /**
         * A player's words for each answer,
         * keyed on the answer's status, so no text of the rules engine's
         * reaches a player unmapped. Null when there is nothing to say.
         */
        fun wordsFor(status: Status): String? =
            when (status) {
                Status.RESOLVED -> null
                Status.NOT_FOUND -> "Arena doesn't know this card yet."
                Status.PRINTING_MISMATCH -> "Arena doesn't have this printing of this card."
                Status.UNAVAILABLE -> "The cards could not be checked just now."
            }

        /** The worker's word for a card that reaches outside the game or puts a card there. */
        const val USES_SIDEBOARD = "USES"

        /** The worker's word for a companion. */
        const val COMPANION = "COMPANION"
    }
}

/**
 * One card in one printing: the name and the line's own set and
 * collector number, lowercase. Four Mountain printings are four keys.
 */
internal fun resolutionKey(
    name: String,
    set: String?,
    number: String?,
): String = listOf(name, set.orEmpty(), number.orEmpty()).joinToString("|").lowercase(Locale.ROOT)

/** The key this line's answer is filed under. */
internal val DeckEntry.resolutionKey: String get() = resolutionKey(name, setCode, collectorNumber)

/**
 * Each answer labelled with the printing it was asked for. The
 * worker answers the cards in the order they were asked, one each.
 */
internal fun List<CardResolution>.asked(entries: List<DeckEntry>): List<CardResolution> =
    mapIndexed { index, answer ->
        val entry = entries.getOrNull(index)
        if (entry == null || !entry.name.equals(answer.name, ignoreCase = true)) {
            answer
        } else {
            answer.copy(requestedSet = entry.setCode, requestedNumber = entry.collectorNumber)
        }
    }

/** What Forge's own deck contains. */
data class ForgeDeckBuild(
    val totalCards: Int,
    val countsByName: Map<String, Int>,
    val unresolved: List<String>,
    /** Contraption and attraction cards: name to section. */
    val sections: Map<String, String> = emptyMap(),
    /** The name a line was written with, to the card's own name. */
    val names: Map<String, String> = emptyMap(),
    /** False when the card checker could not be asked at all (said once, not as a card). */
    val checked: Boolean = true,
)
