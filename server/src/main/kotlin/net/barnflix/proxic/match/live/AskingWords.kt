package net.barnflix.proxic.match.live

import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import net.barnflix.proxic.match.worker.DecisionRequest

/** Spec 0112 -- what the asked player is doing while they choose what to sacrifice. */
const val SACRIFICING = "Choosing what to sacrifice"

/**
 * Spec 0173 (Phase 12 Decision 39) -- what EVERY reader may be told the
 * question is about, for their waiting line and ring: the resolving stack
 * entry ("stack:N"), else the worker's `seen` ("card:N", a face-up card on
 * the battlefield; "casting", the spell being cast). Only those shapes pass;
 * the worker never sets `seen` for a card in a hand or a face-down card, so
 * nothing hidden travels (HID-001). Each reader's page names it from its own
 * board. Spec 0245 -- for [readerSeat] (0: a spectator) by the number the
 * card goes by on that reader's board, when it is not the asked player's.
 */
fun subjectWord(
    request: DecisionRequest,
    readerSeat: Int? = null,
): String? =
    request.resolving?.takeIf { it.startsWith("stack:") }
        ?: request.subjectFor[readerSeat]?.takeIf { it.startsWith("card:") }
        ?: request.about["seen"]?.takeIf { it == "casting" || it.startsWith("card:") }

/** The questions whose kind alone says what is being chosen. */
private val KIND_WORDS =
    mapOf(
        "declareAttackers" to "Choosing attackers",
        "chooseDefender" to "Choosing attackers",
        "declareBlockers" to "Choosing blockers",
        "chooseBlockTarget" to "Choosing blockers",
        // Spec 0172 (Decision 29) -- a target question says so: "Bob is choosing a target".
        "chooseTargetsFor" to "Choosing a target",
        "chooseSector" to "Choosing a sector",
        // Spec 0238 -- play or draw first is asked of one player in the open, before
        // any hand: never "Choosing their opening hand" (the page's words for a plain
        // "Choosing" before turn 1). Spec 0245 (Decision 107 S10): it is no secret
        // what is being chosen, so the line says it.
        "chooseStartingPlayer" to "Choosing who goes first",
        // Spec 0218 (Decision 92) -- stickers and their sheets are public (CR 123.2c).
        "chooseSticker" to "Choosing a sticker",
        "chooseStickerNamePosition" to "Choosing a sticker",
    )

/**
 * Phase 9 Amendment 21 — what the asked player is doing, for everyone
 * else's waiting line: "Splitting the cards", "Choosing a pile". Only
 * choices every player can see anyway, each a fixed word chosen here;
 * nothing of the question itself (its words, its options, its kind)
 * travels. "Choosing" for any other choice, so the line can say "Making a
 * choice for your Fact or Fiction" instead of "May respond" — null for
 * priority, when they ARE being given a chance to respond.
 *
 * Spec 0104 — [readerSeat], the seat the line is for: a choice from that
 * seat's own hand (the tray's `arrange` zone "hand" and owner, never the
 * prompt's English, PROTO-006) reads "Choosing from your hand" —
 * the same whether one card or two fit, so the count does not leak.
 *
 * Spec 0112 -- an "each player" sacrifice (Barter in Blood) reads "Choosing
 * what to sacrifice"; for a reader the game will ask next (the worker's
 * `nextSeats`, a seat list -- never the prompt's English, PROTO-006) it adds
 * ". You choose next." (spec 0172, proposal 3c row 19: sentences, no middle
 * dot). The same words whether the reader has two creatures or ten. A
 * spectator, or the reconnect path (no reader), gets the plain words.
 */
fun doingWord(
    request: DecisionRequest,
    readerSeat: Int? = null,
): String? {
    val arrange = request.arrange
    val zone = (arrange?.get("zone") as? JsonPrimitive)?.contentOrNull
    val owner = (arrange?.get("owner") as? JsonPrimitive)?.intOrNull
    return when {
        request.kind == "chooseSpellAbilityToPlay" -> {
            null
        }

        arrange?.containsKey("split") == true -> {
            "Splitting the cards"
        }

        arrange?.containsKey("piles") == true -> {
            "Choosing a pile"
        }

        request.kind in KIND_WORDS -> {
            KIND_WORDS.getValue(request.kind)
        }

        request.kind == "chooseSingleCardFace" && arrange?.containsKey("dungeons") == true -> {
            "Choosing a dungeon"
        }

        request.kind == "choosePermanentsToSacrifice" -> {
            if (readerSeat != null && readerSeat in request.nextSeats) {
                "$SACRIFICING. You choose next."
            } else {
                SACRIFICING
            }
        }

        zone == "hand" && owner != null && readerSeat == owner && owner != request.authorisedSeat -> {
            "Choosing from your hand"
        }

        // Spec 0215 (Phase 12 Decision 90) -- a wish choosing from its player's
        // own sideboard: the same words whatever the sideboard holds, never a
        // card. The companion choice before the opening hands stays plain
        // "Choosing": saying "companion" would tell the other player one is
        // possible even when it is declined.
        zone == "sideboard" && arrange?.containsKey("companion") != true -> {
            "Choosing a card from outside the game"
        }

        else -> {
            "Choosing"
        }
    }
}
