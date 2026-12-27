package net.barnflix.proxic.match.live

import kotlinx.coroutines.runBlocking
import net.barnflix.proxic.base.errorCoded
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.match.launch.Match
import net.barnflix.proxic.match.launch.MatchAnnouncer
import net.barnflix.proxic.match.launch.MatchStatus
import net.barnflix.proxic.match.records.MatchRecords
import net.barnflix.proxic.match.records.PlayerNumbers
import net.barnflix.proxic.match.socket.SpectatorsTold
import net.barnflix.proxic.match.worker.GameOutcome
import net.barnflix.proxic.room.RoomAnnouncer
import net.barnflix.proxic.room.RoomService
import net.barnflix.proxic.room.SilentAnnouncer
import org.slf4j.LoggerFactory
import java.time.Instant

// How a match stops — PHASE_06 §6.15, §6.149, §6.151, §6.154.
//
// Split from MatchRuntime, which owns processes and the live map.
// This owns one question and answers it the same way every time:
// when a match stops, WHAT IS WRITTEN DOWN AND WHO IS TOLD?
//
// Two things end a match and they are not the same thing:
//
//   a FAILED START   no game ever existed (§6.15)
//   a FINISH         Forge played one and reported a result, or
//                    the worker died under it (§6.151, §6.154)
//
// Both share a tail -- give the room back, say so -- and that
// shared tail is why this is one class. The room coming back is
// the owner's D4 amendment to §6.151: OPEN with both players
// still seated and readiness reset, not CLOSED.

/** The waits between tries of one write (8 seconds in all): a database that restarts is back by then. */
private val WRITE_AGAIN_MS = listOf(500L, 2_500L, 5_000L)

internal class MatchEndings(
    private val records: MatchRecords,
    private val announcer: MatchAnnouncer,
    private val rooms: RoomService?,
    private val roomAnnouncer: RoomAnnouncer = SilentAnnouncer,
    private val clock: () -> Instant = Instant::now,
    /** Spec 0067 — the spectators are told the end on the match socket. */
    private val spectators: SpectatorsTold = SpectatorsTold.NONE,
) {
    private val log = LoggerFactory.getLogger(MatchEndings::class.java)

    /**
     * §6.17 — Forge is up and the game is real.
     *
     * Not an ending, and it lives here because this class owns
     * every "the match moved, tell the participants" message.
     * Having one of them somewhere else is how the launch
     * announcement came to be missing in the first place.
     *
     * False: the match was ended while it started, and stays ended.
     */
    fun running(live: LiveMatch): Boolean {
        val match = live.match
        if (!records.recordRunning(match.matchId, clock())) return false
        // Spec 0067 — before the lobby hears it: its room's card
        // then offers Spectate rather than "Starting...".
        live.running = true
        tell("match") { announcer.matchChanged(match.copy(status = MatchStatus.RUNNING), null, null) }
        return true
    }

    /**
     * §6.151 — the sequence a finished game runs.
     *
     * Persist what Forge said, give the room back, shut the
     * worker down, tell both players. Order matters: the record
     * is written FIRST, so a server that dies halfway through
     * still knows the game is over. The announcements are
     * best-effort; the row is not, so it is tried again ([written]).
     *
     * [alreadyGone] is how a SECOND ending is recognised, and
     * there will often be one: GAME_ENDED followed by the pipe
     * closing as the worker exits is the NORMAL ending, not an
     * unusual one. The UPDATE is also conditional on RUNNING, so
     * even a racing second call cannot turn a real result into
     * FAILED_RUNTIME.
     */
    fun finish(
        live: LiveMatch,
        outcome: GameOutcome,
        alreadyGone: Boolean,
    ) {
        if (alreadyGone) return
        val match = live.match
        val failed = outcome.kind == GameOutcome.FAILED

        // Its worker stops and the players are told whatever becomes of the row.
        written(match) {
            records.recordEnded(match.matchId, outcome, clock(), if (failed) emptyList() else numbersOf(live))
        }
        tell("result") { announcer.resultSaved() }
        if (failed) {
            // §6.106 — "record exact evidence for future
            // implementation". This line IS that record, and it
            // is the reason the players' message can stay vague:
            // they are told the game stopped, and the detail
            // that lets somebody fix it lives here instead.
            log.warnCoded(
                "FAILED_RUNTIME",
                "match ${match.matchId}: FAILED_RUNTIME on turn ${outcome.turn} " +
                    "-- ${outcome.detail ?: "no detail from the worker"}",
                match = match.matchId,
            )
        } else {
            log.info("match ${match.matchId}: ${outcome.kind} on turn ${outcome.turn}")
        }
        live.worker.stop()

        val status = if (failed) MatchStatus.FAILED_RUNTIME else MatchStatus.ENDED
        giveTheRoomBack(
            match.copy(status = status),
            // §6.154 — a worker that stopped is a fault, and the
            // players are told that rather than being told
            // somebody won.
            if (failed) "WORKER_STOPPED" else null,
            outcome,
        )
    }

    /**
     * Spec 0136 -- each participant's numbers, by user, from the game's tally.
     * Never allowed to stop the ending: a tally that cannot be read saves no
     * numbers, and the result is still written.
     */
    private fun numbersOf(live: LiveMatch): List<Pair<java.util.UUID, PlayerNumbers>> =
        runCatching {
            val bySeat = live.numbers.rows().associateBy { it.seat }
            live.match.participants.mapNotNull { seat -> bySeat[seat.seatNumber]?.let { seat.userId to it } }
        }.onFailure {
            log.warnCoded(
                "RECORD_NOT_WRITTEN",
                "match ${live.match.matchId}: the game's numbers were not read",
                it,
                match = live.match.matchId,
            )
        }.getOrDefault(emptyList())

    /**
     * §6.17 (TERMINATED) — a match somebody ended on purpose.
     *
     * NOT a concession and NOT a result. §6.153 forbids declaring
     * the opponent the winner without Forge's, and Forge did not
     * report one, so nobody won: TERMINATED with no summary.
     *
     * The room comes back the same way it does after a real
     * ending, which is the entire point of the feature -- a room
     * whose match has wedged was previously unleavable,
     * unclosable and unpreparable until the 24-hour sweep.
     */
    fun abandoned(
        match: Match,
        // Spec 0128 -- the away seat, when "End the game" ended it before the
        // first turn (the game refused the concession: NOT_STARTED). Still no
        // winner and no result (§6.153); only the players' words differ.
        awaySeat: Int? = null,
    ) {
        if (!records.recordTerminated(match.matchId, clock())) {
            // Already over. Someone else abandoned it, or it
            // finished between the check and here.
            return
        }
        if (awaySeat == null) {
            log.info("match ${match.matchId}: TERMINATED by a participant")
        } else {
            log.info("match ${match.matchId}: TERMINATED before the first turn, seat $awaySeat away (spec 0128)")
        }
        giveTheRoomBack(match.copy(status = MatchStatus.TERMINATED), null, null, awaySeat)
    }

    /**
     * [abandoned], then its worker stopped, in that order. Stopping it fails a
     * start still waiting for the first turn, and the first ending written is
     * the one the players are told: they read "The Game Did Not Start" for a
     * game somebody had just ended.
     */
    fun endedOnPurpose(
        match: Match,
        running: LiveMatch?,
        awaySeat: Int? = null,
    ) {
        try {
            abandoned(match, awaySeat)
        } finally {
            running?.worker?.stop()
        }
    }

    /**
     * Spec 0056 — the server is stopping under a game (an update, a
     * restart). NOT a result: FAILED_RUNTIME with SERVER_RESTARTED and no
     * summary, exactly as MatchRecovery writes at the next start, and the
     * room given back. Never allowed to throw: the server is going anyway.
     */
    fun serverStopped(match: Match) {
        val recorded =
            runCatching { records.recordServerStopped(match.matchId, clock()) }
                .onFailure {
                    log.warnCoded(
                        "RECORD_NOT_WRITTEN",
                        "match ${match.matchId}: the stop was not recorded",
                        it,
                        match = match.matchId,
                    )
                }.getOrDefault(false)
        if (!recorded) return
        log.warnCoded(
            "SERVER_RESTARTED",
            "match ${match.matchId}: FAILED_RUNTIME SERVER_RESTARTED -- the server stopped under it",
            match = match.matchId,
        )
        runCatching { giveTheRoomBack(match.copy(status = MatchStatus.FAILED_RUNTIME), SERVER_RESTARTED, null) }
            .onFailure {
                log.warnCoded(
                    "ROOM_NOT_RETURNED",
                    "match ${match.matchId}: the room was not given back at the stop",
                    it,
                    match = match.matchId,
                )
            }
    }

    /**
     * §6.15 — a start that never became a game.
     *
     * Without this a failed start BRICKS the room: the claim
     * consumed the setup and locked the room, so the players
     * could neither start nor prepare again, and only the 24-hour
     * expiry sweep ever freed it. False: it had already ended, and
     * its players were told that instead.
     */
    fun failedStart(
        match: Match,
        failureCode: String,
    ): Boolean {
        if (written(match) { records.recordFailure(match.matchId, failureCode, clock()) } == false) return false
        giveTheRoomBack(match.copy(status = MatchStatus.FAILED_STARTUP), failureCode, null)
        return true
    }

    /**
     * The shared tail: the room is usable again, and everybody
     * who cares is told.
     *
     * Both halves matter, for different reasons. The UPDATE is
     * what lets the players prepare again; the announcements are
     * what mean they find that out without reloading the page.
     * Either alone leaves somebody looking at a lie.
     */
    private fun giveTheRoomBack(
        match: Match,
        failureCode: String?,
        outcome: GameOutcome?,
        // Spec 0128 -- ended before the first turn for this away seat (MatchAnnouncer.matchChanged).
        awaySeat: Int? = null,
    ) {
        // D4 (lock review) — OPEN, both players still seated with
        // their decks, readiness reset. The locked §6.151 says
        // CLOSED; the owner decision in the same document
        // supersedes it, because two people who have just
        // finished a game are the likeliest to want another.
        written(match) { records.releaseRoom(match.roomId) }

        tell("match") { announcer.matchChanged(match, failureCode, outcome, awaySeat) }
        // Spec 0067 — and whoever is watching: the result, then a clean close.
        tell("spectator") { spectators.ended(match, failureCode, outcome) }
        tell("room") { rooms?.find(match.roomId)?.let { room -> roomAnnouncer.roomChanged(room) } }
    }

    /**
     * One write of an ending, tried again while the database does not
     * answer: nothing else would ever write it. Null when it never was.
     * Every write here changes only a row still waiting for it, so a second
     * try after a lost answer changes nothing.
     */
    private fun <T> written(
        match: Match,
        write: () -> T,
    ): T? {
        for (pause in WRITE_AGAIN_MS) {
            runCatching(write).onSuccess { return it }
            Thread.sleep(pause)
        }
        return runCatching(write)
            .onFailure {
                log.errorCoded(
                    "RECORD_NOT_WRITTEN",
                    "match ${match.matchId}: its ending was not written",
                    it,
                    match = match.matchId,
                )
            }.getOrNull()
    }

    /**
     * Say something, from a thread that is not a coroutine.
     *
     * Never allowed to propagate. A match that ended but was not
     * announced is recoverable by a reload; one that was rolled
     * back because a socket write failed is not.
     */
    private fun tell(
        what: String,
        block: suspend () -> Unit,
    ) {
        runCatching { runBlocking { block() } }
            .onFailure { log.warnCoded("MESSAGE_NOT_DELIVERED", "a $what message was not delivered", it) }
    }
}
