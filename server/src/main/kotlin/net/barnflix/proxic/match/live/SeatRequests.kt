package net.barnflix.proxic.match.live

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull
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
    return if (send(seat)) null.also { leaves(seat) } else "UNREACHABLE"
}

/** A game for 3 or 4 goes on without a player who is out of it. */
internal val Match.goesOnWithout get() = participants.size > 2

/**
 * [seat] conceded a game the others play on: waited for no more from now. The worker carries it out only
 * after the question another player is thinking about, which a pause for this seat would never let them answer.
 */
private fun LiveMatch.leaves(seat: Int) {
    if (match.goesOnWithout) links.leaving.out(seat)
}

/** The seats a board shows as out of a game the others play on. */
internal fun seatsOut(state: JsonObject): List<Int> =
    (state["players"] as? JsonArray).orEmpty().filterIsInstance<JsonObject>().mapNotNull { player ->
        if ("out" in player) (player["seat"] as? JsonPrimitive)?.intOrNull else null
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

/**
 * Whether this is a game against the computer whose every player has been gone since [before] (ms): those
 * still playing, or, once they are all out of it, those who watched it go on.
 */
internal fun Match.leftToTheComputer(
    links: SeatLinks,
    before: Long,
): Boolean {
    val players = participants.filter { it.computer == null }
    return players.size < participants.size &&
        players.filterNot { links.leaving.isOut(it.seatNumber) }.ifEmpty { players }.all { player ->
            links.goneSince(player.seatNumber)?.let {
                it <=
                    before
            }
                ?: false
        }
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

/** The seats still in the game whose connection has been gone long enough to go on without them. */
private fun LiveMatch.goneTooLong(
    now: Long,
    awayAt: (Int) -> Long?,
): List<Int> =
    match.participants
        .map { it.seatNumber }
        .filter { !links.leaving.isOut(it) && (awayAt(it) ?: Long.MAX_VALUE) <= now }

/**
 * The seats everyone still here has agreed to play on without concede. "Here": still playing, not the
 * computer, connected. Looked at again while the game waits, for one who left it to the others by going too.
 */
internal fun LiveMatch.endAgreed(
    now: Long,
    awayAt: (Int) -> Long? = links::awayAt,
    send: (Int) -> Boolean = worker::concede,
): Boolean {
    var sent = true
    val here =
        match.participants.filter {
            it.computer == null && !links.leaving.isOut(it.seatNumber) && awayAt(it.seatNumber) == null
        }
    for (seat in goneTooLong(now, awayAt)) {
        val agreed = links.leaving.agreed(seat)
        if (here.isEmpty() || !here.all { it.seatNumber in agreed }) continue
        links.leaving.forget(seat)
        // Remembered BEFORE the send, so a refusal that comes
        // back at once still finds who asked (the worker may refuse it:
        // the opening hands are still being chosen, or the game is over).
        val by = here.first().userId
        awayEnds[seat] = by
        if (send(seat)) {
            leaves(seat)
        } else {
            awayEnds.remove(seat, by)
            sent = false
        }
    }
    return sent
}

/**
 * The owner's choice: [userId] ends the game because the
 * other player has been offline at least [away]: the other player's
 * concession, so the winner is still the game's to name. The one
 * exception to "a disconnect never concedes", and only the
 * player left waiting can make it. With 3 or 4 the others play on without
 * them, once everyone still here agrees. Null when it went to the game (or
 * this player's yes was taken), or why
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
    val seat = seatOf(userId)?.takeUnless(links.leaving::isOut) ?: return "NOT_A_PLAYER"
    val gone = goneTooLong(now, awayAt) - seat
    if (gone.isEmpty()) return "NOT_AWAY"
    gone.forEach { links.leaving.agree(it, seat) }
    return if (endAgreed(now, awayAt, send)) null else "UNREACHABLE"
}
