package net.barnflix.proxic.match.live

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.put
import net.barnflix.proxic.match.launch.AbandonPress
import net.barnflix.proxic.match.launch.Match
import net.barnflix.proxic.match.launch.MatchControl
import net.barnflix.proxic.match.socket.envelope
import java.util.UUID

// Abandon Game once a game is being played (the owner's choice): both players must agree, so nobody
// gets out of a loss alone. One asks; the other ends it or plays on. With no answer for
// [AbandonAsk.ALONE_MS] the asker may end it alone, which is what a stuck game or a player who
// left needs.

/** [seat] asks to end the game, and may end it alone from [aloneAt] (ms, the server's clock). */
data class AbandonQuestion(
    val seat: Int,
    val aloneAt: Long,
)

class AbandonAsk(
    private val clock: () -> Long = System::currentTimeMillis,
) {
    private var asked: AbandonQuestion? = null

    /** The turn a seat was last told no on: it may ask again on another. */
    private val refusedOn = HashMap<Int, Int?>()

    /** The question waiting for an answer now. */
    val waiting: AbandonQuestion?
        @Synchronized get() = asked

    /** [seat] pressed Abandon Game: a yes to the other's question, or a question of its own. */
    @Synchronized
    fun press(
        seat: Int,
        turn: Int?,
    ): AbandonPress {
        val now = clock()
        val question = asked
        return when {
            question == null && seat in refusedOn && refusedOn[seat] == turn -> {
                AbandonPress.REFUSED
            }

            question == null -> {
                asked = AbandonQuestion(seat, now + ALONE_MS)
                AbandonPress.ASKED
            }

            question.seat != seat || now >= question.aloneAt -> {
                AbandonPress.ENDED
            }

            else -> {
                AbandonPress.ASKED
            }
        }
    }

    /** [seat] plays on: the other player's question, now answered, or null when there was none. */
    @Synchronized
    fun playOn(
        seat: Int,
        turn: Int?,
    ): AbandonQuestion? {
        val question = asked?.takeIf { it.seat != seat } ?: return null
        asked = null
        refusedOn[question.seat] = turn
        return question
    }

    /** ABANDON_ASKED, for both players and for a page that opens while it waits. */
    fun message(question: AbandonQuestion): JsonObject =
        envelope("ABANDON_ASKED") {
            put("seat", question.seat)
            put("aloneAt", question.aloneAt)
            // The server's clock as it is sent: the page turns aloneAt into its own time.
            put("now", clock())
        }

    companion object {
        /** The owner's choice: 2 minutes with no answer, and the asker may end it alone. */
        const val ALONE_MS = 2 * 60_000L

        /** ABANDON_DECLINED: the player who asked is told the other plays on. */
        fun declined(question: AbandonQuestion): JsonObject =
            envelope("ABANDON_DECLINED") {
                put("seat", question.seat)
            }
    }
}

/** Abandon Game as a player presses it; [ending] ends a game whatever the players say (the Admin page, a stuck one). */
internal class Abandoning(
    private val live: (UUID) -> LiveMatch?,
    private val decisions: DecisionAnnouncer,
    private val ending: MatchControl,
) : MatchControl by ending {
    /** One that is still starting, has no worker any more, or is against the computer, ends at once. */
    override suspend fun abandonPressed(
        match: Match,
        userId: UUID,
    ): AbandonPress {
        // Nobody is there to agree when the computer plays.
        val alone = match.participants.any { it.computer != null }
        val playing = live(match.matchId)?.takeIf { !alone && it.running && it.worker.isAlive() }
        val seat = playing?.seatOf(userId)
        val press = if (seat == null) AbandonPress.ENDED else playing.abandonAsk.press(seat, playing.turn)
        when (press) {
            AbandonPress.ENDED -> ending.abandon(match)
            AbandonPress.ASKED -> playing?.run { abandonAsk.waiting?.let { tell(match, abandonAsk.message(it)) } }
            AbandonPress.REFUSED -> Unit
        }
        return press
    }

    override suspend fun playOn(
        match: Match,
        userId: UUID,
    ) {
        val playing = live(match.matchId) ?: return
        val seat = playing.seatOf(userId) ?: return
        playing.abandonAsk.playOn(seat, playing.turn)?.let { tell(match, AbandonAsk.declined(it)) }
    }

    private suspend fun tell(
        match: Match,
        message: JsonObject,
    ) = match.participants.forEach { decisions.deliver(match.matchId, it.userId, message) }
}
