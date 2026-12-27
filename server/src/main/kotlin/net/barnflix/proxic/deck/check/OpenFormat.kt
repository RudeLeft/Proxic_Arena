package net.barnflix.proxic.deck.check

import net.barnflix.proxic.base.PlayerWords
import net.barnflix.proxic.deck.DeckEntry
import net.barnflix.proxic.deck.ParsedDeck
import net.barnflix.proxic.deck.frontFaceOf

/**
 * Open Format legality — PHASE_02 §2.44, §2.45.
 *
 * The only play mode (owner decision 2026-10-15,
 * `docs/architecture/OPEN_FORMAT.md`):
 *
 * ```text
 * 60–100 cards (60–65 until spec 0051, owner 2026-11-01)
 * at most 4 copies of any one card
 * basic lands unlimited
 * an optional sideboard of up to 15 (spec 0215)
 * 2 players
 * ```
 *
 * Spec 0215 (Phase 12 Decision 90, "the official set"; supersedes the owner's
 * 2026-10-15 "no sideboard"): R1 a sideboard holds at most 15 cards; R2 at
 * most four copies of a card in the deck and sideboard together (basic lands
 * unlimited); R3 a companion is a sideboard card, so it counts in the 15. A
 * sideboard nothing in the deck can use is left out at import (DeckImporter),
 * never refused.
 *
 * Phase 8 Amendment 3 (owner, 2026-10-23): Contraptions and Attractions
 * (the Un-sets) go to their own small decks, sorted by card type -- as
 * Forge reads the card -- and are not in the 60–100 or the copy count.
 * Each such deck follows its own Constructed rule, as Forge has it: at
 * least 15 Contraptions or 10 Attractions, one copy of each.
 *
 * §2.45: legality is **Proxic's own determination**. Forge's
 * `DeckFormat` is not consulted, and the decklist's own header is
 * not trusted — a real export of a 65-card mono-red deck declared
 * itself "(commander)".
 *
 * Every violation is REPORTED. A deck is never silently trimmed to
 * fit: a player receiving a quietly-corrected deck is exactly the
 * divergence this project keeps finding (§2.94).
 */

data class DeckViolation(
    val code: String,
    val detail: String,
    /** 1-based line in the decklist, or 0 for a whole-deck rule. */
    val line: Int = 0,
    /** Spec 0298 -- the deck size it missed; null for any other rule. */
    val limit: Int? = null,
)

object OpenFormat {
    const val MIN_CARDS = 60
    const val MAX_CARDS = 100
    const val MAX_COPIES = 4

    /** Spec 0215 (Decision 90 R1) -- the most cards a sideboard may hold. */
    const val MAX_SIDEBOARD = 15

    /** Phase 8 Amendment 3 — the side decks, and the least each may hold. */
    val SIDE_DECKS = mapOf("CONTRAPTIONS" to 15, "ATTRACTIONS" to 10)

    /** Phase 8 Amendment 3 — a side deck holds one copy of each card. */
    const val SIDE_DECK_MAX_COPIES = 1

    /**
     * The basic land names: the five, Wastes, and their snow-covered kinds.
     *
     * Deliberately a name list and not Forge's
     * `DeckFormat.canHaveAnyNumberOf()`. That helper also returns
     * true for cards reading "A deck can have any number of cards
     * named CARDNAME" — Relentless Rats, Shadowborn Apostle,
     * Persistent Petitioners, Dragon's Approach — and the owner
     * confirmed on 2026-10-15 that those are **not** exempt. Calling
     * it would silently permit a deck nobody chose.
     *
     * Snow-covered basics are basic lands and are included. Wastes
     * is a basic land type and is included.
     */
    internal val BASIC_LAND_NAMES =
        setOf(
            "plains",
            "island",
            "swamp",
            "mountain",
            "forest",
            "wastes",
            "snow-covered plains",
            "snow-covered island",
            "snow-covered swamp",
            "snow-covered mountain",
            "snow-covered forest",
            "snow-covered wastes",
        )

    fun isBasicLand(name: String): Boolean = frontFaceOf(name).lowercase() in BASIC_LAND_NAMES

    /**
     * The violations that hold whatever Forge says about the cards, so a
     * deck can be refused before Forge is asked (which costs a worker).
     * Taking cards out to a contraption or attraction deck only makes the
     * main deck smaller, so "too few" stands; more than 4 copies breaks
     * the main deck's limit and the side decks' one-of alike. Only "too
     * many" waits for Forge: those extra cards may be Contraptions. So does
     * every sideboard rule (spec 0215): whether the sideboard is kept at all
     * is Forge's reading of the deck's cards.
     */
    fun certainViolations(deck: ParsedDeck): List<DeckViolation> {
        val forgeDecides = "DECK_TOO_LARGE"
        // Spec 0215 -- the sideboard's rules wait for Forge too: a sideboard
        // nothing in the deck can use is left out, never refused (DeckImporter).
        return validate(deck.copy(sideboard = emptyList())).filterNot { it.code == forgeDecides }
    }

    /**
     * Every violation, not just the first.
     *
     * A player fixing one problem at a time, with an upload between
     * each, is a worse experience than one list of everything wrong.
     */
    fun validate(
        deck: ParsedDeck,
        /** Card name (any case) to CONTRAPTIONS or ATTRACTIONS, as Forge reads it; absent is the main deck. */
        sections: Map<String, String> = emptyMap(),
    ): List<DeckViolation> {
        val violations = mutableListOf<DeckViolation>()
        val sectionOf = sections.mapKeys { it.key.lowercase() }
        val (sideEntries, mainEntries) = deck.entries.partition { it.name.lowercase() in sectionOf }

        SIDE_DECKS.forEach { (section, least) ->
            val cards = sideEntries.filter { sectionOf[it.name.lowercase()] == section }
            if (cards.isEmpty()) return@forEach
            val word = if (section == "CONTRAPTIONS") "Contraption" else "Attraction"
            val a = if (section == "CONTRAPTIONS") "A" else "An"
            val total = cards.sumOf { it.quantity }
            if (total < least) {
                violations +=
                    DeckViolation(
                        "${section}_DECK_TOO_SMALL",
                        "$a $word deck needs at least ${PlayerWords.number(least)} ${word}s, or none. " +
                            "This deck has ${PlayerWords.number(total)}.",
                    )
            }
            cards.groupBy { it.name.lowercase() }.forEach { (_, same) ->
                val copies = same.sumOf { it.quantity }
                if (copies > SIDE_DECK_MAX_COPIES) {
                    violations +=
                        DeckViolation(
                            "TOO_MANY_COPIES",
                            "$a $word deck can have only one copy of each card. This deck has " +
                                "${PlayerWords.count(copies, "copy", "copies")} of \"${same.first().name}\".",
                            same.first().lineNumber,
                        )
                }
            }
        }

        val total = mainEntries.sumOf { it.quantity }
        if (total < MIN_CARDS) {
            violations +=
                DeckViolation(
                    "DECK_TOO_SMALL",
                    "Open Format requires at least $MIN_CARDS cards. This deck has ${PlayerWords.number(total)}.",
                    limit = MIN_CARDS,
                )
        }
        if (total > MAX_CARDS) {
            violations +=
                DeckViolation(
                    "DECK_TOO_LARGE",
                    "Open Format allows at most $MAX_CARDS cards. This deck has ${PlayerWords.number(total)}.",
                    limit = MAX_CARDS,
                )
        }

        // The sideboard's size; a companion counts in it.
        val sideboardTotal = deck.sideboardCards
        if (sideboardTotal > MAX_SIDEBOARD) {
            violations +=
                DeckViolation(
                    "SIDEBOARD_TOO_LARGE",
                    "A sideboard can have at most ${PlayerWords.number(MAX_SIDEBOARD)} cards. " +
                        "This one has ${PlayerWords.number(sideboardTotal)}.",
                )
        }

        violations += copyViolations(mainEntries, deck.sideboard)
        return violations
    }

    /**
     * Copies are counted across LINES, not per line: the same card can
     * legitimately appear twice with different printings, and three plus two
     * is still five copies. Spec 0215 (Decision 90 R2): the deck and its
     * sideboard together.
     */
    private fun copyViolations(
        mainEntries: List<DeckEntry>,
        sideboard: List<DeckEntry>,
    ): List<DeckViolation> =
        (mainEntries + sideboard)
            .filterNot { isBasicLand(it.name) }
            .groupBy { it.name.lowercase() }
            .mapNotNull { (_, sameCard) ->
                val copies = sameCard.sumOf { it.quantity }
                if (copies <= MAX_COPIES) return@mapNotNull null
                val inSideboard = sameCard.filter { it.sideboard }.sumOf { it.quantity }
                val name = sameCard.first().name
                val line = (sameCard.firstOrNull { !it.sideboard } ?: sameCard.first()).lineNumber
                val detail =
                    if (inSideboard == 0) {
                        "Open Format allows at most ${PlayerWords.number(MAX_COPIES)} copies of " +
                            "\"$name\". This deck has ${PlayerWords.number(copies)}."
                    } else {
                        "Open Format allows at most ${PlayerWords.number(MAX_COPIES)} copies of \"$name\" in the " +
                            "deck and sideboard together. This deck has ${PlayerWords.number(copies - inSideboard)} " +
                            "in the deck and ${PlayerWords.number(inSideboard)} in the sideboard."
                    }
                DeckViolation("TOO_MANY_COPIES", detail, line)
            }
}
