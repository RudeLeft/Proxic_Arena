package net.barnflix.proxic.match.worker

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.put

// What the worker says, as types — PHASE_06 §6.98-§6.104.
//
// The wire is line-delimited JSON on a pipe (§6.24: no port, no
// listener, not reachable from a browser). These are the frames
// that matter to the server; everything else the worker prints is
// Forge's own chatter and is dropped.

/** §6.49 — a presentation hint, never authority. */
data class DecisionOption(
    val actionId: String,
    val label: String?,
    /**
     * PHASE_07 §7.61 B5 — what the option is about ("card:N", "stack:N",
     * "player:SEAT"), as the worker derived it. Passed through untouched:
     * the server neither reads nor checks it, and a browser that clicks
     * the board still answers with the actionId.
     */
    val objectId: String? = null,
    /** §7.61 B8 — false when Forge's payment check says it cannot be paid now. */
    val payable: Boolean = true,
    /** What a spell costs right now, Forge's reckoning ("{R}"); null for anything else. */
    val cost: String? = null,
    /** Phase 9 W-12 -- a named card's type line ("Creature — Goblin Scout"); null otherwise. */
    val types: String? = null,
    /**
     * Spec 0057, item 5 -- for a card that can be played or discarded for
     * something (cycling, landcycling, channel): what this option does with
     * it, and its words. Passed through untouched, like [objectId].
     */
    val use: JsonObject? = null,
    /**
     * Spec 0107 -- a "Change split" option's fight (a blocked trampler's, at
     * declare blockers). Passed through untouched, like [use].
     */
    val fight: JsonObject? = null,
    /**
     * Spec 0172 (Phase 12 Standard 3) -- a yes/no question's "yes" or "no",
     * so the browser never tells them apart by a label's first word.
     * Passed through untouched, like [objectId].
     */
    val role: String? = null,
) {
    /** The option as the browser reads it: what the worker sent, nothing added. */
    fun toJson(): JsonObject =
        buildJsonObject {
            put("actionId", actionId)
            put("label", label)
            // PHASE_07 §7.61 B5, B8 -- the worker sent them; the
            // first build of the board found they stopped here.
            objectId?.let { put("objectId", it) }
            if (!payable) put("payable", false)
            cost?.let { put("cost", it) }
            types?.let { put("types", it) }
            // Spec 0057, item 5 -- play it, or discard it for something.
            use?.let { put("use", it) }
            // Spec 0107 -- "Change split": the fight it changes.
            fight?.let { put("fight", it) }
            // Spec 0172 -- the yes or the no of a yes/no question.
            role?.let { put("role", it) }
        }
}

/**
 * One question Forge is blocked on — §6.99.
 *
 * TWO SEATS, and the server must not collapse them (§6.37):
 *
 *   actedForSeat     the Forge player the decision is ABOUT
 *   authorisedSeat   the seat whose human may answer it
 *
 * Equal in every ordinary decision; different under Mindslaver.
 * Routing on the first would hand the answer to the player being
 * controlled, which is precisely the effect's point.
 *
 * Seat NUMBERS, not names: a seat is a position, and a display name can change.
 */
data class DecisionRequest(
    val decisionId: Long,
    val actedForSeat: Int,
    val authorisedSeat: Int,
    val kind: String,
    val stateVersion: Long,
    val options: List<DecisionOption>,
    /**
     * Some decisions have no "no" — §6.105's other side.
     *
     * Discarding to hand size is the plain case: the rules say
     * discard, so only WHICH is open. Forge's own input disables
     * cancelling for it. The client must not offer a pass the
     * gate will refuse, and the server must not forward one.
     */
    val mandatory: Boolean = false,
    /**
     * Forge's own wording for the question, when it has any.
     *
     * A generic chooser is unusable without it — "choose one"
     * says nothing and "Choose a creature to sacrifice" says
     * everything. Null when the kind is self-explanatory.
     */
    val prompt: String? = null,
    /**
     * P6-AG — too many options to send, so the player searches.
     *
     * Naming any card offers ~30,000 names. The question arrives
     * with [optionCount] and no options; the browser sends
     * DECISION_SEARCH and is sent what matched. [options] then
     * grows with every result shown, because an answer is accepted
     * only if it is one this player was SHOWN (§6.101) -- never a
     * name guessed from outside the results.
     */
    val searchable: Boolean = false,
    val optionCount: Int = 0,
    /**
     * §6.70 — which Forge game of this match the question is in.
     *
     * Karn Liberated restarts the game inside the same match, and
     * Forge keeps card id numbers across it, so `card:45` may name
     * a card in either game. Decision ids keep rising across a
     * restart, which is what makes an old answer unacceptable; the
     * epoch is what lets a client tell the boards apart.
     */
    val gameEpoch: Int = 1,
    /**
     * PHASE_07 §7.61 B7 — why each of the player's cards that is NOT
     * offered cannot act now, by object id ("card:N"). Read off Forge's
     * facts by the worker; passed through untouched, to the same seat
     * the question goes to and nobody else.
     */
    val unavailable: Map<String, String> = emptyMap(),
    /**
     * Phase 9 W-16 — each of the asked player's permanents' abilities that
     * are NOT offered now, and why ("Needs 7 loyalty"), by object id: rows
     * of {label, why}. Words only; passed through untouched, to the same
     * seat the question goes to and nobody else.
     */
    val notNow: JsonObject? = null,
    /** Phase 9 Amendment 13 -- the mana still due, "{1}{R}", on a payment question. */
    val owing: String? = null,
    /**
     * Spec 0097 -- why the game refused the last answer (an attack a rule
     * forbids, a name the card won't take), on the question asked again.
     * Words only; to the same seat the question goes to and nobody else.
     */
    val refused: String? = null,
    /**
     * Owner 2026-10-22 — what a question that can be backed out of is
     * about ("name", "kind": spell/ability/trigger/card, and a spell's
     * "from"), so Cancel can say what it undoes. The asking player's own
     * spell; passed through untouched to that seat only.
     */
    val about: Map<String, String> = emptyMap(),
    /**
     * Spec 0173 (Decision 35) -- the stack entry ("stack:N") this question
     * belongs to while it resolves: the asking seat's window points at it,
     * and every reader's waiting line names it ([subjectWord]). Public: the
     * entry is on the stack for everyone.
     */
    val resolving: String? = null,
    /**
     * Spec 0245 -- the subject's card (`about.seen`) by the number it goes by
     * on another seat's board (0: the public view), only where that differs
     * from the asked player's. The SERVER's alone: each reader's waiting line
     * gets its own ([subjectWord]); never forwarded.
     */
    val subjectFor: Map<Int, String> = emptyMap(),
    /**
     * Spec 0001 D3 — the cards the asking player is LOOKING at (a scry's,
     * a surveil's top cards), described as a snapshot describes a card to
     * that player. The worker built them for the asker alone; the server
     * adds their pictures for that seat ([MatchArt.annotateCards]) and
     * passes them to that seat only, as the whole question goes.
     */
    val looking: List<JsonObject> = emptyList(),
    /**
     * Phase 9 W-07..W-10 — how the tray lays the question out: where the
     * cards go ("to"), which end the first pick lands at ("first"), a
     * shuffle that may follow, the hidden zone the cards are in, a Fact or
     * Fiction split or its two piles. The worker's facts, passed through
     * untouched, to the asking seat only, as the whole question goes.
     */
    val arrange: JsonObject? = null,
    /**
     * Spec 0005 — a response window: the asked player's OWN spell, ability
     * or trigger is on top of the stack. Their page counts down and passes
     * if they let it run out (Phase 8 Amendment 4). To that seat only.
     */
    val window: Boolean = false,
    /**
     * Spec 0070 — a cost paid by picking cards one at a time: what it does
     * to the cards picked so far ("word", "tone", "lean") and which they
     * are ("picked": objectId, actionId, label). The worker's facts, passed
     * through untouched, to the asking seat only, as the whole question
     * goes: the other player and spectators are told nothing until the
     * cost is paid.
     */
    val picking: JsonObject? = null,
    /**
     * Spec 0112 -- an "each player" sacrifice (Barter in Blood): the seats
     * the game will ask after this one, the worker's reading of the game's
     * own order. The SERVER's alone: it adds "you choose next" to those
     * seats' waiting lines ([doingWord]) and never forwards it.
     */
    val nextSeats: List<Int> = emptyList(),
    /**
     * Spec 0112 -- what the players asked before this one sacrificed:
     * rows of {seat, cards: [{id, name}]}, cards now in a graveyard
     * (public). The worker's facts, passed through untouched, to the asking
     * seat only, as the whole question goes.
     */
    val earlier: JsonArray? = null,
) {
    /**
     * Spec 0070 — the take-back answers: picking a picked card again
     * un-picks it. Answers this question accepts beside its options.
     */
    val unpicks: Set<String>
        get() =
            (picking?.get("picked") as? JsonArray)
                .orEmpty()
                .mapNotNull {
                    ((it as? JsonObject)?.get("actionId") as? JsonPrimitive)?.contentOrNull
                }.toSet()
}

/** Why the worker refused an answer. §6.101's list, as it comes back. */
enum class DecisionRefusal {
    NOT_PENDING,
    WRONG_SEAT,
    DUPLICATE,
    STALE_DECISION,
    STALE_STATE,

    /** The worker is gone, or never heard us. */
    UNREACHABLE,

    /** Refused by the SERVER, before the worker was troubled. */
    NOT_YOURS,

    /** There was no "no" to choose. */
    PASS_NOT_ALLOWED,

    /** A search, for a question that is not answered by searching. */
    NOT_SEARCHABLE,

    /** Spec 0120 -- the game is paused: a player's connection is down. Nobody moves. */
    PAUSED,
}
