package net.barnflix.proxic.match

import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonPrimitive
import java.util.UUID
import java.util.concurrent.atomic.AtomicReference

// One running match, and the question it is blocked on —
// PHASE_06 §6.37, §6.38, §6.98-§6.104, §6.111, §6.112.
//
// THE MAPPING LIVES HERE, and nowhere else. §6.38 names the four
// things a decision has to keep straight:
//
//     Forge player affected by the decision
//     current Forge controller of that decision
//     Arena user authorised to answer
//     viewer receiving private decision data
//
// and §6.38's last line is the rule that puts them in this class:
// "The client never decides this mapping." A browser that says
// which seat it is speaking for is saying nothing the server may
// act on (§6.100).

/**
 * The live state of one match.
 *
 * Deliberately small and deliberately NOT a database row. The
 * pending decision is a property of a blocked call stack inside a
 * worker process, so it lives exactly as long as that process and
 * is rebuilt from the worker on restart rather than persisted
 * (§6.157 invalidates running matches after a restart precisely
 * because nothing here survives one).
 */
class LiveMatch(
    val match: Match,
    val worker: MatchWorker,
    /**
     * §6.122 — which artwork each seat may see and fetch.
     *
     * Per match and per viewer, and it dies with this object, which
     * is what makes §6.130 true without any code: a match that has
     * ended grants nothing.
     */
    val art: MatchArt = MatchArt(emptyMap()),
    /**
     * Spec 0120 -- which seats have a game connection, which dropped, and
     * whether the game is paused ([SeatLinks]); kept across Karn's restart
     * (the same match), so the pause budget carries on. Dies with the match.
     */
    val links: SeatLinks =
        SeatLinks({
            net.barnflix.proxic.room.RoomTimeouts.active.away
                .toMillis()
        }),
    /**
     * How an authorised SEARCH reaches the worker (P6-AG). Before
     * `send`, so a test's trailing lambda still means `send`.
     */
    private val find: (Long, Int, String) -> Boolean = worker::search,
    /**
     * How an authorised answer reaches the worker.
     *
     * A seam, defaulting to the real worker, so the
     * AUTHORISATION rules can be tested without spawning a 611 MB
     * JVM and playing a game of Magic to reach a priority window.
     * The rules in this class are the ones that decide whether an
     * opponent can answer your decisions; they deserve tests that
     * run in milliseconds and therefore run often.
     */
    private val send: (Long, Int, Long, String?) -> Boolean = worker::answer,
) {
    /**
     * The question Forge is currently blocked on, if any.
     *
     * Atomic because three threads touch it: the worker's pump
     * writes it, a socket handler reads it to answer, and another
     * socket handler reads it on connect to re-send (§6.111).
     */
    private val pending = AtomicReference<DecisionRequest?>()

    /**
     * The decision an answer has already been FORWARDED for.
     *
     * P6-R. The same player in two tabs can answer the same
     * question at the same instant, and `pending` cannot stop the
     * second: it is cleared only when the worker acknowledges, so
     * both answers passed every check here and both were forwarded.
     * The worker's gate refused the duplicate — Forge applied it
     * once, measured — but this method had already told the second
     * tab DECISION_ACCEPTED, because "forwarded" was being reported
     * as "accepted". The worker's refusal then arrived after the
     * question had been cleared and reached nobody.
     *
     * Claiming the decision atomically before forwarding makes the
     * server the first duplicate defence, which is where §6.102
     * puts it: refused here, truthfully, before Forge is troubled.
     */
    private val forwarded = AtomicReference<Long?>()

    fun pending(): DecisionRequest? = pending.get()

    /**
     * Spec 0239 (G1) -- the question still waiting for its player's answer:
     * null once one has gone to the worker. A page that comes back in the
     * moment before the worker has read it is not asked again for an answer
     * the server already took; if the worker refuses it, it is asked then
     * (MatchDecisions).
     */
    val unanswered: DecisionRequest?
        get() = pending.get()?.takeIf { forwarded.get() != it.decisionId }

    /**
     * §6.111 — the latest state each seat was sent.
     *
     * Kept so a connection that arrives mid-game gets the board
     * before anything else. "Do not reconstruct from the
     * browser's cached state" — so the server holds the last one
     * it sent rather than asking the client what it had.
     */
    private val snapshots = java.util.concurrent.ConcurrentHashMap<Int, Any>()

    fun snapshotTaken(
        seat: Int,
        state: kotlinx.serialization.json.JsonObject,
    ) {
        snapshots[seat] = state
        // Spec 0067 — the public view's lines too: the spectators' log.
        playLogs.keep(seat, state)
    }

    /**
     * Spec 0136 -- this game's numbers (life, damage, spells, tokens...), counted
     * from one seat's boards, the lowest a participant holds ([GameNumbers]);
     * saved once, at the end. Dies with the match.
     */
    val numbers = GameNumbers(match.participants.minOfOrNull { it.seatNumber } ?: 1)

    /** Spec 0064 — each seat's play log for the match ([SeatPlayLogs]). */
    val playLogs = SeatPlayLogs()

    /**
     * P11-D6 (spec 0119) -- each seat's last boards and steps as sent, for a
     * page that comes back to resume from ([SeatReplay]); the public view's
     * for spectators. Dies with the match.
     */
    val replay = SeatReplay()

    /**
     * The turn the game is on, from the newest board any seat was sent; null
     * before one. The public view's may be old (it is built only while
     * somebody watches), and a restarted game (`gameEpoch`) counts from 1 again.
     */
    val turn: Int?
        get() =
            snapshots.values
                .mapNotNull { state ->
                    val board = state as? kotlinx.serialization.json.JsonObject
                    val number = { key: String ->
                        (board?.get(key) as? kotlinx.serialization.json.JsonPrimitive)?.intOrNull
                    }
                    number("turn")?.let { (number("gameEpoch") ?: 0) to it }
                }.maxWithOrNull(compareBy({ it.first }, { it.second }))
                ?.second

    /** Spec 0047 — the latest public view, for a spectator who just arrived. */
    val publicSnapshot: kotlinx.serialization.json.JsonObject?
        get() = snapshots[PUBLIC_SEAT] as? kotlinx.serialization.json.JsonObject

    /**
     * Spec 0067 — the game is past its opening hands (the worker said it
     * is running): spectators may come in. The lobby's "Starting..." turns
     * to Spectate on this.
     */
    @Volatile
    var running: Boolean = false

    /**
     * Spec 0047 — who is watching (allowed to fetch the pictures the
     * public view showed). Added when their connection opens.
     */
    val spectators: MutableSet<UUID> =
        java.util.concurrent.ConcurrentHashMap
            .newKeySet()

    /**
     * Spec 0127 -- a concession sent for an away seat by "End the game"
     * ([endForAway]): the conceding seat, and the player who pressed the
     * button. The worker's refusal of that concession goes to them, never
     * to the away player (MatchDecisions). Taken off when the refusal comes,
     * or when the seat concedes for itself ([concede]); the match's end
     * drops the rest with this object.
     */
    val awayEnds: java.util.concurrent.ConcurrentHashMap<Int, UUID> = java.util.concurrent.ConcurrentHashMap()

    /**
     * The latest board this user's seat was sent, carrying (spec 0064) the
     * seat's WHOLE play log so far instead of only that round's lines: what
     * a connection that just arrived needs. The lines are all from rounds up
     * to this board's, so none is ahead of it (HID-005).
     */
    fun snapshotFor(userId: UUID): kotlinx.serialization.json.JsonObject? {
        val seat = seatOf(userId) ?: return null
        val state = snapshots[seat] as? kotlinx.serialization.json.JsonObject ?: return null
        val log = playLogs.of(seat)
        if (log.isEmpty()) return state
        return kotlinx.serialization.json.JsonObject(state + ("playLog" to SeatPlayLogs.shownOnly(log, state)))
    }

    fun nowAsking(request: DecisionRequest) {
        pending.set(request)
    }

    /**
     * Clear a decision that has been answered.
     *
     * By id, so a late clear cannot wipe the NEXT question. The
     * worker publishes the following DECISION_REQUEST from Forge's
     * thread the instant the answer is accepted, and the
     * DECISION_ACCEPTED for the previous one is written from the
     * same `send` by a different thread — so the two can arrive in
     * either order. An unconditional clear would silently discard
     * a live question, and the players would sit looking at a game
     * that was waiting for them.
     *
     * True when this cleared it -- nobody is asked now (spec 0002) --
     * and false when the next question had already taken its place.
     */
    fun answered(decisionId: Long): Boolean =
        pending
            .getAndUpdate { current ->
                if (current?.decisionId == decisionId) null else current
            }?.decisionId == decisionId

    /**
     * Who may answer the question outstanding right now.
     *
     * The AUTHORISED seat, never the one being acted for. §6.37
     * forbids assuming they are the same, and Mindslaver is the
     * case where assuming it hands somebody their opponent's
     * decisions.
     */
    fun authorisedUser(): UUID? {
        val question = pending.get() ?: return null
        return match.participants
            .firstOrNull { it.seatNumber == question.authorisedSeat }
            ?.userId
    }

    /**
     * Check an answer, then forward it — §6.101, §6.102.
     *
     * Returns null when the worker took it, or the reason it did
     * not. Everything checked here is checked AGAIN at the gate,
     * and that is not duplication for its own sake: this side can
     * see who is authenticated, and only the gate can see whether
     * the decision is still the one Forge is blocked on. §6.102 is
     * why the wrong user is stopped here rather than there —
     * "do not forward anything to Forge".
     */
    fun answer(
        userId: UUID,
        decisionId: Long,
        actionId: String?,
    ): DecisionRefusal? {
        // Spec 0120 (G1) -- FIRST: while a player's connection is down nobody
        // moves. Before the `forwarded` claim, so an answer read after the
        // drop is refused and the question stays answerable once the game
        // goes on; one read before it was already claimed and forwarded (its
        // boards go into the dropped seat's kept list, spec 0119).
        if (links.paused) return DecisionRefusal.PAUSED
        val question = pending.get() ?: return DecisionRefusal.NOT_PENDING
        if (question.decisionId != decisionId) return DecisionRefusal.STALE_DECISION

        val seat = seatOf(userId) ?: return DecisionRefusal.NOT_YOURS
        if (seat != question.authorisedSeat) return DecisionRefusal.NOT_YOURS

        // Some decisions have no "no". Refused HERE as well as at
        // the gate, because §6.100 says the browser's word is not
        // authority and a pass that reached Forge would be
        // answered by nobody.
        if (actionId == null && question.mandatory) {
            return DecisionRefusal.PASS_NOT_ALLOWED
        }

        // §6.101 — the choice must be one THIS decision offered. A
        // null actionId is a pass, which is allowed unless the
        // decision says otherwise.
        // Spec 0070: or a take-back of a card picked for a cost.
        if (actionId != null && question.options.none { it.actionId == actionId } && actionId !in question.unpicks) {
            return DecisionRefusal.STALE_DECISION
        }

        // The state version comes from the QUESTION, not from the
        // browser (§6.100). A client that could name its own
        // version could defeat §6.104 by naming the current one.
        // One forward per decision. getAndUpdate is the atomic
        // claim: whoever sees the PREVIOUS value already equal to
        // this decision was second.
        if (forwarded.getAndUpdate { decisionId } == decisionId) {
            return DecisionRefusal.DUPLICATE
        }

        val sent = send(decisionId, seat, question.stateVersion, actionId)
        if (!sent) release(decisionId)
        return if (sent) null else DecisionRefusal.UNREACHABLE
    }

    /**
     * Search a searchable question's options — P6-AG.
     *
     * The same authorisation as an answer: the question must be
     * outstanding, this one, searchable, and the caller the user
     * authorised to answer it. Results arrive later as a
     * [WorkerEvent.Options] and go to [offered].
     */
    fun search(
        userId: UUID,
        decisionId: Long,
        query: String,
    ): DecisionRefusal? {
        val question = pending.get() ?: return DecisionRefusal.NOT_PENDING
        if (question.decisionId != decisionId) return DecisionRefusal.STALE_DECISION
        val seat = seatOf(userId) ?: return DecisionRefusal.NOT_YOURS
        if (seat != question.authorisedSeat) return DecisionRefusal.NOT_YOURS
        if (!question.searchable) return DecisionRefusal.NOT_SEARCHABLE
        // A card name is short. A megabyte of "query" is not a search.
        val trimmed = query.trim().take(MAX_QUERY)
        return if (find(decisionId, seat, trimmed)) null else DecisionRefusal.UNREACHABLE
    }

    /**
     * Results that were shown, added to what may be answered.
     *
     * §6.101 says the answer must be one THIS decision offered, and
     * for a searchable question that means offered to this player:
     * a name they were never shown is refused here, even if Forge
     * would allow it. By id, like [answered], so results for an
     * old question cannot leak into a new one.
     */
    fun offered(
        decisionId: Long,
        options: List<DecisionOption>,
    ) {
        pending.getAndUpdate { current ->
            if (current?.decisionId != decisionId) {
                current
            } else {
                current.copy(options = (current.options + options).distinctBy { it.actionId })
            }
        }
    }

    /**
     * The worker refused what was forwarded, so the question is
     * answerable again — a stale state version is a reason to try
     * once more, not to be locked out of the decision.
     */
    fun release(decisionId: Long) {
        forwarded.compareAndSet(decisionId, null)
    }

    private companion object {
        const val MAX_QUERY = 64
    }
}

/**
 * §6.36's chain, read backwards: Arena user → seat.
 *
 * An extension rather than a member: it reads only the participant
 * list, and the class is at detekt's function ceiling.
 */
fun LiveMatch.seatOf(userId: UUID): Int? = match.participants.firstOrNull { it.userId == userId }?.seatNumber

/**
 * PHASE_07 §7.55 — [userId] concedes. Null when it went to Forge, or why
 * not. Only a seated participant, and only for their OWN seat: under
 * Mindslaver the controller still concedes for themselves, not for the
 * player they are controlling.
 */
fun LiveMatch.concede(
    userId: UUID,
    send: (Int) -> Boolean = worker::concede,
): String? {
    val seat = seatOf(userId) ?: return "NOT_A_PLAYER"
    // Spec 0127 -- their own concession now: its refusal is theirs.
    awayEnds.remove(seat)
    return if (send(seat)) null else "UNREACHABLE"
}

/**
 * Spec 0088 (Q3 C) -- [userId] closed their report window, up to the
 * stamp [upTo]: their own seat's reports only, never another's (a spectator
 * or a stranger has none). Null when it went to the worker, or why not.
 */
fun LiveMatch.reportsClosed(
    userId: UUID,
    upTo: Long,
    send: (Int, Long) -> Boolean = worker::reportsClosed,
): String? {
    val seat = seatOf(userId) ?: return "NOT_A_PLAYER"
    return if (send(seat, upTo)) null else "UNREACHABLE"
}

/**
 * Spec 0054 (owner 2026-11-03) -- [userId] ends the game because the
 * other player has been offline at least [away]: the other player's
 * concession, so the winner is still the game's to name. The one
 * exception to "a disconnect never concedes" (§6.111), and only the
 * player left waiting can make it. Null when it went to the game, or why
 * not: "NOT_A_PLAYER", "NOT_AWAY" (they are back, or not gone long
 * enough), "UNREACHABLE". Spec 0120: "gone" is the game connection's drop.
 */
fun LiveMatch.endForAway(
    userId: UUID,
    now: Long = System.currentTimeMillis(),
    // Spec 0120 (D8, Q6 B) -- counted from the GAME connection (SeatLinks),
    // not the lobby's presence: the drop, plus the away setting, or sooner
    // once the seat's pauses this game reach it in all (the budget).
    awayAt: (Int) -> Long? = links::awayAt,
    send: (Int) -> Boolean = worker::concede,
): String? {
    seatOf(userId) ?: return "NOT_A_PLAYER"
    val other = match.participants.firstOrNull { it.userId != userId } ?: return "NOT_A_PLAYER"
    val opens = awayAt(other.seatNumber) ?: return "NOT_AWAY"
    if (opens > now) return "NOT_AWAY"
    // Spec 0127 -- remembered BEFORE the send, so a refusal that comes
    // back at once still finds who asked (the worker may refuse it:
    // the opening hands are still being chosen, or the game is over).
    awayEnds[other.seatNumber] = userId
    if (send(other.seatNumber)) return null
    awayEnds.remove(other.seatNumber, userId)
    return "UNREACHABLE"
}

/** Spec 0064 — how many play log lines are kept per seat for a match. */
const val PLAY_LOG_KEPT = 2_000

/**
 * Spec 0064 — each seat's play log for the match, as the worker wrote it
 * for that seat (its `playLog` lines, each round's in that round's
 * snapshot). Kept so a refresh or a reconnect gets the whole log back: the
 * worker sends each line once. Per seat, and only ever sent to that seat's
 * own user (HID-001): never re-written or merged across seats. Bounded;
 * the oldest lines go first.
 */
class SeatPlayLogs {
    private val bySeat =
        java.util.concurrent.ConcurrentHashMap<Int, ArrayDeque<kotlinx.serialization.json.JsonElement>>()

    fun keep(
        seat: Int,
        state: kotlinx.serialization.json.JsonObject,
    ) {
        val lines = state["playLog"] as? kotlinx.serialization.json.JsonArray ?: return
        val kept = bySeat.computeIfAbsent(seat) { ArrayDeque() }
        synchronized(kept) {
            kept.addAll(lines)
            while (kept.size > PLAY_LOG_KEPT) kept.removeFirst()
        }
    }

    /** This seat's play log so far, oldest first. */
    fun of(seat: Int): kotlinx.serialization.json.JsonArray {
        val kept = bySeat[seat] ?: return kotlinx.serialization.json.JsonArray(emptyList())
        return synchronized(kept) { kotlinx.serialization.json.JsonArray(kept.toList()) }
    }

    companion object {
        /**
         * [log] with a card's `id` kept only where [board] (the snapshot it
         * is sent with) carries that card id. The name is history; the id is
         * a live handle, and a card named while it was public may be in a
         * hand now (the worker's PlayLog.keepShownIds, the same rule, for the
         * round's own lines). A reference check: no visibility is decided here.
         */
        fun shownOnly(
            log: kotlinx.serialization.json.JsonArray,
            board: kotlinx.serialization.json.JsonObject,
        ): kotlinx.serialization.json.JsonArray {
            val shown = mutableSetOf<String>()
            collectIds(kotlinx.serialization.json.JsonObject(board - "playLog"), shown)
            return kotlinx.serialization.json.JsonArray(log.map { line -> withoutHiddenIds(line, shown) })
        }

        private fun withoutHiddenIds(
            line: kotlinx.serialization.json.JsonElement,
            shown: Set<String>,
        ): kotlinx.serialization.json.JsonElement {
            val row = line as? kotlinx.serialization.json.JsonObject ?: return line
            val parts = row["parts"] as? kotlinx.serialization.json.JsonArray ?: return line
            val kept =
                parts.map { part ->
                    val card = part as? kotlinx.serialization.json.JsonObject
                    val id = (card?.get("id") as? kotlinx.serialization.json.JsonPrimitive)?.content
                    val hidden = card != null && id != null && id !in shown
                    if (hidden) kotlinx.serialization.json.JsonObject(card!! - "id") else part
                }
            return kotlinx.serialization.json.JsonObject(row + ("parts" to kotlinx.serialization.json.JsonArray(kept)))
        }

        /** Where a snapshot names a card by id: a card's own `id`, a stack entry's `source`. */
        private val ID_KEYS = setOf("id", "source")

        private fun collectIds(
            node: kotlinx.serialization.json.JsonElement,
            out: MutableSet<String>,
        ) {
            when (node) {
                is kotlinx.serialization.json.JsonArray -> {
                    node.forEach { collectIds(it, out) }
                }

                is kotlinx.serialization.json.JsonObject -> {
                    node.forEach { (key, value) ->
                        val text = (value as? kotlinx.serialization.json.JsonPrimitive)?.content ?: ""
                        if (key in ID_KEYS && text.startsWith("card:")) out += text
                        collectIds(value, out)
                    }
                }

                else -> {
                    Unit
                }
            }
        }
    }
}
