package net.barnflix.proxic.match.live

import net.barnflix.proxic.match.worker.concede
import net.barnflix.proxic.match.worker.reportsClosed
import java.util.UUID

// What a seated player asks of a running game: to concede, to end it for an away player, to close a report.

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
