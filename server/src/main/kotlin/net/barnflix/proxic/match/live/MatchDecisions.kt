package net.barnflix.proxic.match.live

import kotlinx.coroutines.runBlocking
import net.barnflix.proxic.base.errorCoded
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.match.socket.askingMessage
import net.barnflix.proxic.match.socket.snapshotMessage
import net.barnflix.proxic.match.worker.DecisionRequest
import net.barnflix.proxic.match.worker.MatchTiming
import net.barnflix.proxic.match.worker.WorkerEvent
import org.slf4j.LoggerFactory

// Acting on what the worker says — PHASE_06 §6.37, §6.99, §6.103.
//
// Split from MatchRuntime, which owns processes, threads and the
// database. This owns one question: when the worker says
// something about a decision, who is told?
//
// Everything here runs on the PUMP THREAD. While it is in here
// the worker's stdout is not being read, the pipe's buffer is
// filling, and behind it a Forge thread is blocked waiting for an
// answer — so nothing here may be slow and nothing here may
// throw past the runCatching.

class MatchDecisions(
    private val announcer: DecisionAnnouncer,
    /**
     * Spec 0128 -- "End the game" refused by the game because the game has
     * not started (NOT_STARTED): the match ends with no winner, as Abandon
     * match does, for this away seat. The runtime's (it owns the process,
     * the record and the room); it must not block this thread.
     */
    private val endBeforeStart: (LiveMatch, Int) -> Unit = { _, _ -> },
    /** P11-D6 -- the server's clock, for each board's and step's `sentAt` (tests fix it). */
    private val clock: () -> Long = System::currentTimeMillis,
) {
    private val log = LoggerFactory.getLogger(MatchDecisions::class.java)

    fun handle(
        live: LiveMatch,
        event: WorkerEvent,
    ) {
        when (event) {
            is WorkerEvent.Decision -> {
                ask(live, event.request)
            }

            // §6.103 — the gate accepted an answer, so the
            // question is closed. Cleared by id, because the NEXT
            // question may already have arrived -- and then nobody
            // is told "nobody is asked" (spec 0002), because somebody is.
            is WorkerEvent.Answered -> {
                if (live.answered(event.decisionId)) {
                    everyone(live) { user -> announcer.asking(live.match.matchId, user, null) }
                    tell { announcer.spectate(live.match.matchId, askingMessage(null)) }
                }
            }

            // Spec 0047 — seat 0 is the PUBLIC view, built by the worker
            // with no viewer: stored for spectators who arrive, and sent
            // to spectators only. No participant sits at seat 0.
            is WorkerEvent.Snapshot -> {
                if (event.seat == PUBLIC_SEAT) {
                    publicView(live, event)
                } else {
                    // §6.121 — the asset step, and the only place it
                    // happens. Annotating BEFORE storing means a
                    // reconnecting player gets the same references as
                    // the one who never left, and that sending IS what
                    // authorises the fetch (§6.129).
                    val pictured = MatchTiming.now()
                    val state = live.art.annotate(event.state, event.seat)
                    // P11-D6 (spec 0119) -- stamped once, kept for a resume, and
                    // queued for the seat under the replay's lock (SeatReplay).
                    val message = snapshotMessage(state, clock())
                    if (MatchTiming.on) {
                        val dur = MatchTiming.now() - pictured
                        MatchTiming.mark(
                            "art",
                            pictured,
                            "match" to live.match.matchId,
                            "seat" to event.seat,
                            "dur" to dur,
                        )
                    }
                    val user =
                        live.match.participants
                            .firstOrNull { it.seatNumber == event.seat }
                            ?.userId
                    synchronized(live.replay) {
                        live.snapshotTaken(event.seat, state)
                        live.replay.keep(event.seat, message)
                        user?.let { tell { announcer.deliver(live.match.matchId, it, message) } }
                    }
                    // Spec 0136 -- the game's numbers, from one seat's boards
                    // (GameNumbers ignores the others), after the board is on
                    // its way. Never allowed to stop the pump.
                    runCatching { live.numbers.board(event.seat, event.state) }
                        .onFailure {
                            log.warnCoded(
                                "RECORD_NOT_WRITTEN",
                                "match ${live.match.matchId}: a board was not counted",
                                it,
                                match = live.match.matchId,
                            )
                        }
                }
            }

            // Not this class's business: the match LIFECYCLE
            // belongs to the runtime, which owns the database row,
            // the room and the worker process. Named rather than
            // swept into an `else` so that adding a new event
            // still breaks the build here and makes somebody
            // decide where it belongs.
            is WorkerEvent.Ended, WorkerEvent.Stopped -> {
                Unit
            }

            // P6-AG — shown to the asked player, and only what was
            // shown may then be answered.
            // Dropped entirely unless they are for the seat being
            // asked: results nobody was shown must not become
            // answerable.
            is WorkerEvent.Options -> {
                val asked =
                    live.match.participants
                        .firstOrNull { it.seatNumber == event.seat }
                        ?.takeIf { it.userId == live.authorisedUser() }
                if (asked != null) {
                    live.offered(event.decisionId, event.options)
                    tell { announcer.options(live.match.matchId, asked.userId, event) }
                }
            }

            // AMENDMENT 13 — public: everybody's step bar moves.
            // P11-D6 -- each seat's own message, stamped and kept with its boards.
            is WorkerEvent.Step -> {
                val now = clock()
                synchronized(live.replay) {
                    live.match.participants.distinctBy { it.userId }.forEach { seat ->
                        val message = stepMessage(event.state, now)
                        live.replay.keep(seat.seatNumber, message)
                        tell { announcer.deliver(live.match.matchId, seat.userId, message) }
                    }
                    val public = stepMessage(event.state, now)
                    live.replay.keep(PUBLIC_SEAT, public)
                    tell { announcer.spectate(live.match.matchId, public) }
                }
            }

            is WorkerEvent.ConcedeRefused -> {
                concedeRefused(live, event)
            }

            is WorkerEvent.Refused -> {
                live.release(event.decisionId)
                // Whoever got this far WAS the authorised user:
                // anybody else is stopped before the worker is
                // troubled (§6.102).
                live.authorisedUser()?.let { user ->
                    // Spec 0239 (G1) -- asked again first: the page was told its
                    // answer was taken (or came back since), so the question is gone there.
                    live.unanswered?.takeIf { it.decisionId == event.decisionId }?.let { question ->
                        tell { announcer.ask(live.match.matchId, user, question) }
                    }
                    tell {
                        announcer.refused(
                            live.match.matchId,
                            user,
                            event.decisionId,
                            event.reason,
                        )
                    }
                }
            }
        }
    }

    // §7.55 — to the player who conceded, and nobody else.
    // Spec 0127 -- a concession "End the game" sent for an away
    // seat goes back to the player who pressed it, as that
    // button's answer; the away player is told nothing.
    // Spec 0128 (owner 2026-11-29, Option B) -- refused because the
    // game has not started: no refusal, the game ends with no winner.
    private fun concedeRefused(
        live: LiveMatch,
        event: WorkerEvent.ConcedeRefused,
    ) {
        val asker = live.awayEnds.remove(event.seat)
        if (asker != null && event.reason == NOT_STARTED) {
            runCatching { endBeforeStart(live, event.seat) }
                .onFailure {
                    log.warnCoded(
                        "GAME_NOT_ENDED",
                        "match ${live.match.matchId}: the game was not ended",
                        it,
                        match = live.match.matchId,
                    )
                }
        } else if (asker != null) {
            tell { announcer.deliver(live.match.matchId, asker, awayEndMessage(event.reason)) }
        } else {
            live.match.participants
                .firstOrNull { it.seatNumber == event.seat }
                ?.let { seat ->
                    tell { announcer.concedeRefused(live.match.matchId, seat.userId, event.reason) }
                }
        }
    }

    private fun publicView(
        live: LiveMatch,
        event: WorkerEvent.Snapshot,
    ) {
        val state = live.art.annotate(event.state, PUBLIC_SEAT)
        val message = snapshotMessage(state, clock())
        synchronized(live.replay) {
            live.snapshotTaken(PUBLIC_SEAT, state)
            live.replay.keep(PUBLIC_SEAT, message)
            tell { announcer.spectate(live.match.matchId, message) }
        }
    }

    private fun ask(
        live: LiveMatch,
        asked: DecisionRequest,
    ) {
        // Spec 0001 D3 -- the cards being looked at wear their pictures,
        // for the asked seat only; annotated before storing, as a
        // snapshot is, so a reconnect is sent the same.
        val request =
            if (asked.looking.isEmpty()) {
                asked
            } else {
                asked.copy(looking = live.art.annotateCards(asked.looking, asked.authorisedSeat))
            }
        live.nowAsking(request)
        val user = live.authorisedUser()
        if (user == null) {
            // §6.37's failure mode, made loud rather than
            // plausible. A seat with no Arena user behind it means
            // the mapping is wrong, and the tempting recovery —
            // fall back to the seat being acted for — is exactly
            // how an opponent ends up answering your decisions.
            log.errorCoded(
                "DECISION_NO_SEAT",
                "match ${live.match.matchId}: decision ${request.decisionId} authorises " +
                    "seat ${request.authorisedSeat}, which no participant holds",
                match = live.match.matchId,
            )
            return
        }
        tell { announcer.ask(live.match.matchId, user, request) }

        // AND TELL EVERYONE ELSE IT IS NOT THEIRS. Only one
        // player holds priority, so a decision arriving for one
        // seat means every other seat's prompt is now dead. The
        // first version told only the new holder, which left the
        // previous one looking at a question that no longer
        // existed -- refused on click, which is safe, but reads
        // as the game having broken.
        live.match.participants
            .map { it.userId }
            .filterNot { it == user }
            .distinct()
            .forEach { other -> tell { announcer.cleared(live.match.matchId, other) } }

        // Spec 0002 -- and everyone learns WHO is asked, so nobody's
        // screen guesses it from priority: the AUTHORISED seat, the
        // one actually deciding (under Mindslaver, the controller).
        everyone(live) { other ->
            // Spec 0104: each player's own line (a choice from their hand says so).
            announcer.asking(
                live.match.matchId,
                other,
                request.authorisedSeat,
                doingWord(request, live.seatOf(other)),
                subjectWord(request, live.seatOf(other)),
            )
        }
        // Phase 9 Amendment 22: spectators too -- public, as for the players.
        tell {
            announcer.spectate(
                live.match.matchId,
                askingMessage(request.authorisedSeat, doingWord(request), subjectWord(request, PUBLIC_SEAT)),
            )
        }
    }

    /** Say something to every participant, once each. */
    private fun everyone(
        live: LiveMatch,
        block: suspend (java.util.UUID) -> Unit,
    ) {
        live.match.participants
            .map { it.userId }
            .distinct()
            .forEach { user -> tell { block(user) } }
    }

    /**
     * Say something, from a thread that is not a coroutine.
     *
     * Never allowed to propagate: a socket that will not take a
     * frame must not stop the pump, because the pump is what
     * keeps Forge moving.
     */
    private fun tell(block: suspend () -> Unit) {
        runCatching { runBlocking { block() } }
            .onFailure { log.warnCoded("MESSAGE_NOT_DELIVERED", "a decision message was not delivered", it) }
    }
}

/** The worker's refusal of a concession while the opening hands are chosen (GameHost.concede). */
private const val NOT_STARTED = "NOT_STARTED"
