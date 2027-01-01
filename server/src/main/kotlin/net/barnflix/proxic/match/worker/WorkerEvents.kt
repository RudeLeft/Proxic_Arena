package net.barnflix.proxic.match.worker

// What happened in a game, as the worker says it: a question, a step, a board, the ending.

/**
 * How a game finished
 *
 * FORGE's answer, carried verbatim. Arena never derives a winner from life
 * totals, a dropped connection or a worker exiting; none of those says who
 * won.
 *
 * The winner is a SEAT. Forge names the winning player, and a
 * display name is not an identity: it can change.
 */
data class SeatLoss(
    val seat: Int,
    /** Forge's GameLossReason by name. */
    val reason: String,
    val turn: Int,
)

data class GameOutcome(
    val kind: String,
    val winningSeat: Int?,
    val turn: Int,
    /**
     * Why it stopped, when it stopped badly.
     *
     * Safe technical evidence: a Forge method and message, never
     * a stack trace and never game state. Null unless the game
     * failed. The commonest value names the interaction the
     * protocol cannot yet represent, which is the single fact
     * needed to implement it.
     */
    val detail: String? = null,
    /**
     * Why Forge says the winner won, in Forge's
     * words: the winner's PlayerOutcome, e.g. "has won due to
     * effect of 'Laboratory Maniac'". Carried, never composed --
     * an alternate win is a rule Forge applied, and the players
     * are owed the name of it. Null when there is no winner.
     */
    val reason: String? = null,
    /**
     * The seat that conceded, from Forge's own record
     * of why that player lost. Null when nobody conceded.
     */
    val concededSeat: Int? = null,
    /**
     * Why the loser lost, Forge's GameLossReason by name
     * ("Milled", "LifeReachedZero"...). Null for an alternate win, a
     * concession, a draw or a failure.
     */
    val lossReason: String? = null,
    /** Everyone who lost, in the order they went out: a game for 3 or 4. */
    val losses: List<SeatLoss> = emptyList(),
) {
    companion object {
        const val WINNER = "WINNER"
        const val DRAW = "DRAW"

        /** Forge's name for a concession, in [losses]. */
        const val CONCEDED = "Conceded"

        /** The game stopped without Forge reaching a result. */
        const val FAILED = "FAILED"
    }
}

/**
 * Everything the worker says that the server acts on.
 *
 * A sealed type rather than three callbacks: the pump has one
 * thread and one place that decides what a frame means, so the
 * "which of these did I forget to wire" failure cannot happen
 * quietly. That failure has happened five times this phase.
 */
sealed interface WorkerEvent {
    /** Forge is blocked, waiting for a human. */
    data class Decision(
        val request: DecisionRequest,
    ) : WorkerEvent

    /** The gate took an answer. Authoritative; the server's own checks are a pre-filter. */
    data class Answered(
        val decisionId: Long,
    ) : WorkerEvent

    /** The gate refused one, and this is the reason it gave. */
    data class Refused(
        val decisionId: Long,
        val reason: DecisionRefusal,
    ) : WorkerEvent

    /** The worker refused a concession (e.g. NOT_STARTED), for [seat]. */
    data class ConcedeRefused(
        val seat: Int,
        val reason: String,
    ) : WorkerEvent

    /**
     * The game moved to a step nobody is asked at: turn,
     * step, active and priority seat. Public, the same for every seat.
     */
    data class Step(
        val state: kotlinx.serialization.json.JsonObject,
    ) : WorkerEvent

    /**
     * What a search of a searchable question found.
     *
     * `seat` is the one the server sent, echoed: results go to the
     * user authorised to answer, and to nobody else.
     */
    data class Options(
        val decisionId: Long,
        val seat: Int,
        val query: String,
        val options: List<DecisionOption>,
        val total: Int,
    ) : WorkerEvent

    /** The game is over, and this is what Forge said. */
    data class Ended(
        val outcome: GameOutcome,
    ) : WorkerEvent

    /**
     * What ONE seat can see, as the worker built it.
     *
     * Carried through unchanged. The worker removed everything
     * this viewer may not see before it was serialised,
     * and the server's job is routing, not filtering: a second
     * filter here would be a second opinion about visibility,
     * and the one that matters is Forge's.
     */
    data class Snapshot(
        val seat: Int,
        val state: kotlinx.serialization.json.JsonObject,
    ) : WorkerEvent

    /**
     * The worker stopped talking
     *
     * Distinct from [Ended] on purpose. A pipe that closed is not
     * a result: it is a RUNNING match whose process is gone, which
     * is FAILED_RUNTIME and never a win for the player who
     * happened to still be connected.
     */
    data object Stopped : WorkerEvent
}
