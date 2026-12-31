package net.barnflix.proxic.match.live

import net.barnflix.proxic.match.launch.Match
import net.barnflix.proxic.match.worker.concede
import net.barnflix.proxic.match.worker.reportsClosed
import net.barnflix.proxic.match.worker.restOver
import java.time.Duration
import java.util.UUID

// What a seated player asks of a running game: to concede, to end it for an away player, to close a report.

/**
 * [userId] concedes. Null when it went to Forge, or why
 * not. Only a seated participant, and only for their OWN seat: under
 * Mindslaver the controller still concedes for themselves, not for the
 * player they are controlling.
 */
fun LiveMatch.concede(
    userId: UUID,
    send: (Int) -> Boolean = worker::concede,
): String? {
    val seat = seatOf(userId) ?: return "NOT_A_PLAYER"
    // Their own concession now: its refusal is theirs.
    awayEnds.remove(seat)
    return if (send(seat)) null else "UNREACHABLE"
}

/**
 * End the games against the computer whose player has been gone for [limit]: nobody is left to end them,
 * and each holds a worker and an update back. No result: a dropped connection never loses a game.
 */
fun MatchRuntime.endLeftToTheComputer(
    limit: Duration,
    now: Long = System.currentTimeMillis(),
) = games
    .filter { it.match.leftToTheComputer(it.links, now - limit.toMillis()) }
    .forEach { abandon(it.match) }

/** Whether this is a game against the computer whose every player has been gone since [before] (ms). */
internal fun Match.leftToTheComputer(
    links: SeatLinks,
    before: Long,
): Boolean {
    val players = participants.filter { it.computer == null }
    return players.size < participants.size &&
        players.all { player -> links.goneSince(player.seatNumber)?.let { it <= before } ?: false }
}

/**
 * [userId] closed their report window, up to the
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

/** [userId] goes on without waiting for stack entry [entry]'s rest: their own seat's word only. */
fun LiveMatch.restOver(
    userId: UUID,
    entry: Int,
    send: (Int, Int) -> Boolean = worker::restOver,
): String? {
    val seat = seatOf(userId) ?: return "NOT_A_PLAYER"
    return if (send(seat, entry)) null else "UNREACHABLE"
}

/**
 * The owner's choice: [userId] ends the game because the
 * other player has been offline at least [away]: the other player's
 * concession, so the winner is still the game's to name. The one
 * exception to "a disconnect never concedes", and only the
 * player left waiting can make it. Null when it went to the game, or why
 * not: "NOT_A_PLAYER", "NOT_AWAY" (they are back, or not gone long
 * enough), "UNREACHABLE". "gone" is the game connection's drop.
 */
fun LiveMatch.endForAway(
    userId: UUID,
    now: Long = System.currentTimeMillis(),
    // Counted from the GAME connection (SeatLinks),
    // not the lobby's presence: the drop, plus the away setting, or sooner
    // once the seat's pauses this game reach it in all (the budget).
    awayAt: (Int) -> Long? = links::awayAt,
    send: (Int) -> Boolean = worker::concede,
): String? {
    seatOf(userId) ?: return "NOT_A_PLAYER"
    val other = match.participants.firstOrNull { it.userId != userId } ?: return "NOT_A_PLAYER"
    val opens = awayAt(other.seatNumber) ?: return "NOT_AWAY"
    if (opens > now) return "NOT_AWAY"
    // Remembered BEFORE the send, so a refusal that comes
    // back at once still finds who asked (the worker may refuse it:
    // the opening hands are still being chosen, or the game is over).
    awayEnds[other.seatNumber] = userId
    if (send(other.seatNumber)) return null
    awayEnds.remove(other.seatNumber, userId)
    return "UNREACHABLE"
}
