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
    /** PHASE_07 Amendment 10 — LAND, CREATURE or SPELL, as Forge reads the card. */
    val category: String? = null,
    /**
     * Phase 8 Amendment 3 — CONTRAPTIONS or ATTRACTIONS for a card that goes
     * to its own deck, as Forge reads it; null for the main deck.
     */
    val section: String? = null,
    /** Spec 0008 — the face a two-faced card turns over to, as Forge names it. */
    val backFace: String? = null,
    /** Spec 0012 — the card's colour identity as Forge reads it, "WUBRG" letters ("" colourless). */
    val colors: String? = null,
    /**
     * Spec 0024 — the card's printing changes what it does (an Attraction's
     * lights), as Forge reads it; such a card must come in a printing Forge has.
     */
    val printingMatters: Boolean = false,
    /**
     * Spec 0053 — the printing this answer was asked for: a deck line's own
     * set and collector number. Two lines of one card in two printings are
     * two questions, and each line keeps its own answer.
     */
    val requestedSet: String? = null,
    val requestedNumber: String? = null,
    /**
     * Spec 0215 -- how the card uses a sideboard, as Forge's script reads it:
     * [USES_SIDEBOARD] (it reaches outside the game, or puts a card there) or
     * [COMPANION]; null for neither.
     */
    val sideboard: String? = null,
    /**
     * Spec 0233 -- the printed card's type line and rules text, as Forge reads
     * them, kept with the deck so the Deck Depot can show a card's words when
     * its picture fails to load. Null when Forge found no card (or no text).
     */
    val typeLine: String? = null,
    val rulesText: String? = null,
) {
    /** Spec 0053 — the key the asking deck line finds this answer by. */
    val key: String get() = resolutionKey(name, requestedSet, requestedNumber)

    /**
     * Spec 0024 — a deck may hold this card as the entry asks. Forge knows the
     * printing, or knows the card and the printing does not change it: the
     * player's printing and picture are kept and Forge plays the one it
     * recorded (`actualSet`/`actualNumber`). Supersedes PHASE_02 D2/§2.94 for
     * printings, by owner decision 2026-10-27.
     */
    val playable: Boolean
        get() = status == Status.RESOLVED || (status == Status.PRINTING_MISMATCH && !printingMatters)

    /**
     * Spec 0129 added USES_STICKERS (a card that uses stickers, refused);
     * spec 0218 (Phase 12 Decision 92) took it out: a sticker deck is given
     * its sheets and plays.
     */
    enum class Status { RESOLVED, NOT_FOUND, PRINTING_MISMATCH, UNAVAILABLE }

    companion object {
        /** Spec 0114 (W2-099, W2-100): the card checker could not be asked, said once for the deck. */
        const val NOT_CHECKED = "The cards could not be checked just now. Try sending the deck again in a minute."

        /**
         * Spec 0114 (W2-001, W2-101) -- a player's words for each answer,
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

        /** Spec 0215 -- the worker's word for a card that reaches outside the game or puts a card there. */
        const val USES_SIDEBOARD = "USES"

        /** Spec 0215 -- the worker's word for a companion. */
        const val COMPANION = "COMPANION"
    }
}

/**
 * Spec 0053 — one card in one printing: the name and the line's own set and
 * collector number, lowercase. Four Mountain printings are four keys.
 */
internal fun resolutionKey(
    name: String,
    set: String?,
    number: String?,
): String = listOf(name, set.orEmpty(), number.orEmpty()).joinToString("|").lowercase(Locale.ROOT)

/** Spec 0053 — the key this line's answer is filed under. */
internal val DeckEntry.resolutionKey: String get() = resolutionKey(name, setCode, collectorNumber)

/**
 * Spec 0053 — each answer labelled with the printing it was asked for. The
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

/** What Forge's own deck contains (PHASE_02 §2.92–§2.94). */
data class ForgeDeckBuild(
    val totalCards: Int,
    val countsByName: Map<String, Int>,
    val unresolved: List<String>,
    /** Phase 8 Amendment 3 — contraption and attraction cards: name to section. */
    val sections: Map<String, String> = emptyMap(),
    /** False when the card checker could not be asked at all (spec 0114: said once, not as a card). */
    val checked: Boolean = true,
)
