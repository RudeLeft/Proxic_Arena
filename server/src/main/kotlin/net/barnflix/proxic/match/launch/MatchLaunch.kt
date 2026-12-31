package net.barnflix.proxic.match.launch

import net.barnflix.proxic.match.worker.GameOutcome
import net.barnflix.proxic.room.ComputerLevel
import java.util.UUID

// Launching a match.
//
// Getting a room ready ends at a frozen setup. This is the vocabulary for
// consuming one, kept separate from the service so the rules below read as
// rules rather than as column juggling.

/** The match lifecycle, as the database CHECK enforces it. */
enum class MatchStatus {
    LAUNCHING,
    RUNNING,
    ENDED,
    FAILED_STARTUP,
    FAILED_RUNTIME,
    TERMINATED,
}

/** A seat, as it stood at launch. */
data class MatchParticipant(
    val userId: UUID,
    val seatNumber: Int,
    val deckId: UUID?,
    val deckName: String,
    val displayName: String,
    val teamId: Int? = null,
    /** The computer plays this seat, this well; null for a player. */
    val computer: ComputerLevel? = null,
)

data class Match(
    val matchId: UUID,
    val setupId: UUID,
    val roomId: UUID,
    val status: MatchStatus,
    val presetId: String,
    val participants: List<MatchParticipant>,
    /** Why it stopped, when it failed (SERVER_RESTARTED is said as the update). */
    val failureCode: String? = null,
)

/**
 * Why a launch was refused.
 *
 * What a launch needs is checked again immediately before claiming. Every
 * one of these is an expected answer a host must be shown, not a fault —
 * and the detail is written for them.
 */
sealed interface LaunchError {
    val code: String
    val detail: String

    /**
     * A setup you may not launch and one that does not exist are the same
     * answer.
     */
    data object SetupNotFound : LaunchError {
        override val code = "SETUP_NOT_FOUND"
        override val detail = "That game is no longer being set up. Press Start Game again."
    }

    /** Only the host of the source room may launch. */
    data object HostRequired : LaunchError {
        override val code = "MATCH_HOST_REQUIRED"
        override val detail = "Only the host can start the game."
    }

    /**
     * Somebody else got there first.
     *
     * Distinct from SetupNotFound on purpose: the host who lost the
     * race is a legitimate participant who should be told the match
     * is starting, not told their setup never existed.
     */
    data object AlreadyLaunched : LaunchError {
        override val code = "MATCH_ALREADY_LAUNCHED"
        override val detail = "That game has already started."
    }

    /** The setup was invalidated before anyone launched it. */
    data object SetupNotReady : LaunchError {
        override val code = "SETUP_NOT_READY"
        override val detail = "Something changed. Press Start Game again."
    }

    /**
     * Something changed between preparation and launch.
     *
     * A deck deleted, a share revoked, an account disabled. The detail
     * names which seat so the host can act, and no more: it does not say
     * WHY that player's deck failed.
     */
    data class RevalidationFailed(
        override val detail: String,
    ) : LaunchError {
        override val code = "LAUNCH_REVALIDATION_FAILED"
    }

    /**
     * The owner has switched on "Update waiting": the games
     * being played finish, and no new one starts until the update is done.
     * The lobby's own words (owner-approved).
     */
    data object UpdateWaiting : LaunchError {
        override val code = "UPDATE_WAITING"

        // The owner's newer words, shared with a refused room.
        override val detail = net.barnflix.proxic.room.UPDATE_COMING_WORDS
    }
}

sealed interface LaunchResult {
    data class Launched(
        val match: Match,
    ) : LaunchResult

    data class Refused(
        val error: LaunchError,
    ) : LaunchResult
}

/**
 * Something that turns a claimed match into a running one.
 *
 * An interface, and the reason is timing rather than taste.
 * Claiming a setup takes milliseconds; starting Forge takes a JVM
 * and most of a minute. The route does the first and hands the
 * second to this, so an HTTP request never waits on a process
 * spawn — Cloudflare cuts a request off at 100 seconds, and a
 * launch that took longer would look like a failure while the
 * match started perfectly.
 *
 * It also keeps the route tests deterministic. With a real starter
 * they would spawn workers, fail asynchronously on a machine with
 * no Forge, and flip the match out of LAUNCHING while a test was
 * asserting on it.
 */
fun interface MatchStarter {
    /** Called after the claim. Must not block the caller. */
    fun begin(match: Match)

    companion object {
        /** For tests, and for a server with no Forge configured. */
        val NONE = MatchStarter { }
    }
}

/** What pressing Abandon Game did. */
enum class AbandonPress {
    /** The game is over, with no winner. */
    ENDED,

    /** The other player is being asked. */
    ASKED,

    /** The other player said no on this turn. */
    REFUSED,
}

/**
 * Ending a match that is not ending by itself (TERMINATED).
 *
 * Separate from [MatchStarter] because starting and abandoning
 * are different authorities: anybody may be told to start a
 * match they host, and abandoning is the escape hatch for a game
 * that has stopped responding.
 *
 * The browser cannot kill a worker. It names a MATCH it
 * participates in; the server decides what that means and which
 * process, if any, is involved. No pid, no path, no handle ever
 * crosses that line.
 */

fun interface MatchControl {
    fun abandon(match: Match)

    /** [userId], a player of [match], pressed Abandon Game: ended now, or the other player is asked first. */
    suspend fun abandonPressed(
        match: Match,
        userId: UUID,
    ): AbandonPress {
        abandon(match)
        return AbandonPress.ENDED
    }

    /** [userId] was asked to end the game and plays on. */
    suspend fun playOn(
        match: Match,
        userId: UUID,
    ) = Unit

    /** [userId] is out of [match], a game the others play on: they may go. */
    fun isOut(
        match: Match,
        userId: UUID,
    ): Boolean = false

    companion object {
        val NONE = MatchControl { }
    }
}

/**
 * May this player fetch this image
 *
 * Separate from MatchControl because it answers a question rather
 * than performing an action, and because the answer is per VIEWER:
 * the same asset is fetchable by the player whose snapshot carried
 * it and by nobody else.
 *
 * NONE denies, which is the safe direction for a seam: a wiring
 * mistake makes artwork stop appearing, rather than making an
 * opponent's deck readable.
 */
fun interface MatchAssets {
    /** Is this match being played on this server now. */
    fun isLive(matchId: java.util.UUID): Boolean = false

    fun mayFetch(
        matchId: java.util.UUID,
        userId: java.util.UUID,
        assetId: String,
    ): Boolean

    companion object {
        val NONE = MatchAssets { _, _, _ -> false }
    }
}

/**
 * Telling the players what their match is doing
 *
 * Declared in `match` and implemented over in `lobby`, the same
 * direction as RoomAnnouncer: the match rules have no idea a
 * WebSocket exists and keep it that way.
 *
 * This exists because the audit after the "leave room" bug found
 * the same fault three more times, and the worst of them was here:
 * launching a match announced NOTHING. The opponent's lobby still
 * showed a prepared room, and when the match became RUNNING a
 * minute later — or failed — nobody was told at all.
 *
 * That matters more here than anywhere else, because the next
 * thing built on top is a decision protocol that is entirely "tell
 * ONE connection something". A view-update model with holes in it
 * does not get better by being used 240 times a game.
 */

fun interface MatchAnnouncer {
    /**
     * The match moved. Sent to its participants, one message each
     * so a player's own deck stays their own.
     *
     * [failureCode] is null unless the match failed.
     * [outcome] is null unless it finished.
     * [awaySeat] is null unless the match ended with no winner
     * before its first turn, TERMINATED as Abandon match, because the player
     * left waiting pressed "End the game" for that away seat.
     */
    suspend fun matchChanged(
        match: Match,
        failureCode: String?,
        outcome: GameOutcome?,
        awaySeat: Int?,
    )

    /** Every match change but an ending before the first turn. */
    suspend fun matchChanged(
        match: Match,
        failureCode: String?,
        outcome: GameOutcome?,
    ) = matchChanged(match, failureCode, outcome, null)

    /**
     * A game's result was just saved, and nobody has been told yet: what is
     * counted from the results is read again, whatever fails after this.
     */
    val resultSaved: () -> Unit get() = {}

    companion object {
        val NONE = MatchAnnouncer { _, _, _, _ -> }
    }
}
