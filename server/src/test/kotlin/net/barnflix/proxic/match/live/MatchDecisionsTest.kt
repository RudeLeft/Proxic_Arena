package net.barnflix.proxic.match.live

import net.barnflix.proxic.match.launch.Match
import net.barnflix.proxic.match.launch.MatchParticipant
import net.barnflix.proxic.match.launch.MatchStatus
import net.barnflix.proxic.match.socket.askingMessage
import net.barnflix.proxic.match.worker.DecisionOption
import net.barnflix.proxic.match.worker.DecisionRefusal
import net.barnflix.proxic.match.worker.DecisionRequest
import net.barnflix.proxic.match.worker.MatchWorker
import net.barnflix.proxic.match.worker.WorkerEvent
import net.barnflix.proxic.start.ServerConfig
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * Who is told what — PHASE_06 §6.37, §6.38, §6.103.
 *
 * §6.38's four lines are the whole subject of this class, and the
 * last of them is the one a real game caught: "viewer receiving
 * private decision data". The first build told the new holder and
 * nobody else, so the PREVIOUS holder kept a prompt on screen for
 * a question that no longer existed. Both players appeared to
 * have priority at once, which cannot happen in Magic.
 */
class MatchDecisionsTest {
    private val alice = UUID.randomUUID()
    private val bob = UUID.randomUUID()

    /** Every message, as "who/what", in the order it was sent. */
    private val told = mutableListOf<String>()

    private val announcer =
        object : DecisionAnnouncer {
            override suspend fun ask(
                matchId: UUID,
                userId: UUID,
                request: DecisionRequest,
            ) {
                told += "${name(userId)}/ASK:${request.decisionId}"
            }

            override suspend fun snapshot(
                matchId: UUID,
                userId: UUID,
                state: kotlinx.serialization.json.JsonObject,
            ) {
                told += "${name(userId)}/SNAPSHOT"
            }

            override suspend fun cleared(
                matchId: UUID,
                userId: UUID,
            ) {
                told += "${name(userId)}/CLEARED"
            }

            override suspend fun refused(
                matchId: UUID,
                userId: UUID,
                decisionId: Long,
                reason: DecisionRefusal,
            ) {
                told += "${name(userId)}/REFUSED:$reason"
            }

            override suspend fun options(
                matchId: UUID,
                userId: UUID,
                found: WorkerEvent.Options,
            ) {
                told += "${name(userId)}/OPTIONS:${found.options.size}"
            }

            override suspend fun step(
                matchId: UUID,
                userId: UUID,
                state: kotlinx.serialization.json.JsonObject,
            ) {
                told += "${name(userId)}/STEP:${state["phase"]}"
            }

            // Spec 0002 -- kept apart from `told`, whose exact order the
            // tests below pin.
            override suspend fun asking(
                matchId: UUID,
                userId: UUID,
                seat: Int?,
                doing: String?,
                subject: String?,
            ) {
                asked += "${name(userId)}/ASKING:${seat ?: "nobody"}"
            }

            override suspend fun spectate(
                matchId: UUID,
                message: kotlinx.serialization.json.JsonObject,
            ) {
                spectated += message
            }

            override suspend fun concedeRefused(
                matchId: UUID,
                userId: UUID,
                reason: String,
            ) {
                told += "${name(userId)}/CONCEDE_REFUSED:$reason"
            }

            // Spec 0127 -- End the game's answer is a message delivered as it is.
            override suspend fun deliver(
                matchId: UUID,
                userId: UUID,
                message: kotlinx.serialization.json.JsonObject,
            ) {
                val type = (message["type"] as? kotlinx.serialization.json.JsonPrimitive)?.content
                if (type == "AWAY_END_REFUSED") {
                    told += "${name(userId)}/AWAY_END_REFUSED:${message["reason"]?.toString()?.trim('"')}"
                } else {
                    super.deliver(matchId, userId, message)
                }
            }
        }

    /** Phase 9 Amendment 22 — every frame sent to spectators. */
    private val spectated = mutableListOf<kotlinx.serialization.json.JsonObject>()

    /** Spec 0002 — every MATCH_ASKING, in order. */
    private val asked = mutableListOf<String>()

    private fun name(userId: UUID) = if (userId == alice) "alice" else "bob"

    private fun match() =
        Match(
            matchId = UUID.randomUUID(),
            setupId = UUID.randomUUID(),
            roomId = UUID.randomUUID(),
            status = MatchStatus.RUNNING,
            presetId = "OPEN_FORMAT_1V1",
            participants =
                listOf(
                    MatchParticipant(alice, 1, UUID.randomUUID(), "Mono Red", "Alice"),
                    MatchParticipant(bob, 2, UUID.randomUUID(), "Mono Blue", "Bob"),
                ),
        )

    private fun live() = LiveMatch(match(), worker = NO_WORKER) { _, _, _, _ -> true }

    private fun question(
        decisionId: Long,
        authorised: Int,
        actedFor: Int = authorised,
    ) = DecisionRequest(
        decisionId = decisionId,
        actedForSeat = actedFor,
        authorisedSeat = authorised,
        kind = "chooseSpellAbilityToPlay",
        stateVersion = decisionId,
        options = listOf(DecisionOption("action:0:card:7", "Staggershock - cast")),
    )

    /**
     * THE REPORTED BUG. Priority moves from seat 2 to seat 1, and
     * seat 2 must be told their prompt is gone.
     *
     * Without the clear, both browsers show "Your move": one with
     * Forge's real actions and one with a dead prompt that is
     * refused when clicked.
     */
    @Test
    fun `the other seat is told when priority moves`() {
        val decisions = MatchDecisions(announcer)
        val live = live()

        decisions.handle(live, WorkerEvent.Decision(question(1, authorised = 2)))
        decisions.handle(live, WorkerEvent.Answered(1))
        decisions.handle(live, WorkerEvent.Decision(question(2, authorised = 1)))

        assertEquals(
            listOf(
                "bob/ASK:1",
                "alice/CLEARED",
                "alice/ASK:2",
                "bob/CLEARED",
            ),
            told,
        )
    }

    /** PHASE_07 AMENDMENT 13 — a step nobody is asked at is public: everybody's bar moves. */
    @Test
    fun `a step change reaches every player`() {
        val decisions = MatchDecisions(announcer)
        val state =
            kotlinx.serialization.json.Json
                .parseToJsonElement("""{"turn":3,"phase":"UPKEEP","activeSeat":1,"prioritySeat":1}""")
                as kotlinx.serialization.json.JsonObject

        decisions.handle(live(), WorkerEvent.Step(state))

        assertEquals(listOf("alice/STEP:\"UPKEEP\"", "bob/STEP:\"UPKEEP\""), told)
    }

    /** The one being asked is never also told it is not theirs. */
    @Test
    fun `the player being asked gets the question and nothing else`() {
        val decisions = MatchDecisions(announcer)

        decisions.handle(live(), WorkerEvent.Decision(question(1, authorised = 1)))

        assertEquals(listOf("alice/ASK:1", "bob/CLEARED"), told)
    }

    /**
     * §6.37 — under a control effect the CONTROLLER is asked, and
     * the controlled player is the one told it is not theirs.
     *
     * Exactly inverted from the seat the decision is about, which
     * is the whole reason both seats travel.
     */
    @Test
    fun `under a control effect the controlled player is the one cleared`() {
        val decisions = MatchDecisions(announcer)

        // About seat 1 (Alice); Bob answers.
        decisions.handle(live(), WorkerEvent.Decision(question(1, authorised = 2, actedFor = 1)))

        assertEquals(listOf("bob/ASK:1", "alice/CLEARED"), told)
    }

    /**
     * A seat nobody holds is an error, and NOBODY is told.
     *
     * The tempting recovery is to fall back to the seat being
     * acted for. That is right in every ordinary decision and
     * wrong in the only case the field exists for, so the
     * decision is dropped and logged instead.
     */
    @Test
    fun `a decision for a seat nobody holds reaches nobody`() {
        val decisions = MatchDecisions(announcer)

        // Acted for seat 1, which Alice holds: falling back to the seat
        // acted for would ask her. (Until 2026-12-07 actedFor was 9 too, so
        // that fallback found nobody either and the test could not fail.)
        decisions.handle(live(), WorkerEvent.Decision(question(1, authorised = 9, actedFor = 1)))

        assertTrue(told.isEmpty(), "somebody was asked a decision that is not theirs: $told")
    }

    @Test
    fun `a refusal goes to the player who could have answered`() {
        val decisions = MatchDecisions(announcer)
        val live = live()
        decisions.handle(live, WorkerEvent.Decision(question(1, authorised = 2)))
        told.clear()

        decisions.handle(live, WorkerEvent.Refused(1, DecisionRefusal.STALE_STATE))

        // Spec 0239 (G1) -- asked again first: his page took the question away when it was accepted.
        assertEquals(listOf("bob/ASK:1", "bob/REFUSED:STALE_STATE"), told)
    }

    /** §6.103 — an accepted answer closes the question. */
    @Test
    fun `an acceptance clears the pending question`() {
        val decisions = MatchDecisions(announcer)
        val live = live()
        decisions.handle(live, WorkerEvent.Decision(question(1, authorised = 1)))

        decisions.handle(live, WorkerEvent.Answered(1))

        assertEquals(null, live.pending())
    }

    /**
     * F-0002-A. The owner's report: RudeLeft tapped Krenko, and while the
     * engine made Goblins RudeLeft's screen said "Waiting for Pat" and
     * Pat's "Waiting for RudeLeft". Everyone is told who is asked, and,
     * once an answer goes in with nothing new yet, that nobody is.
     */
    @Test
    fun `everyone is told who is asked, and when nobody is`() {
        val decisions = MatchDecisions(announcer)
        val live = live()

        decisions.handle(live, WorkerEvent.Decision(question(1, authorised = 1)))
        decisions.handle(live, WorkerEvent.Answered(1))
        decisions.handle(live, WorkerEvent.Decision(question(2, authorised = 2)))

        assertEquals(
            listOf(
                "alice/ASKING:1",
                "bob/ASKING:1",
                "alice/ASKING:nobody",
                "bob/ASKING:nobody",
                "alice/ASKING:2",
                "bob/ASKING:2",
            ),
            asked,
        )
    }

    /**
     * The receipt and the next question come from different threads, so
     * the next question can be handled first. "Nobody is asked" then would
     * be false -- Bob is -- and both screens would say "Resolving…" over a
     * live question.
     */
    @Test
    fun `a late receipt does not say nobody is asked`() {
        val decisions = MatchDecisions(announcer)
        val live = live()
        decisions.handle(live, WorkerEvent.Decision(question(1, authorised = 1)))
        decisions.handle(live, WorkerEvent.Decision(question(2, authorised = 2)))
        asked.clear()

        decisions.handle(live, WorkerEvent.Answered(1))

        assertTrue(asked.isEmpty(), "told $asked while seat 2 was being asked")
        assertEquals(2L, live.pending()?.decisionId)
    }

    /** Under Mindslaver the seat that ANSWERS is named: Bob decides Alice's turn. */
    @Test
    fun `under a control effect the deciding seat is the one named`() {
        val decisions = MatchDecisions(announcer)

        decisions.handle(live(), WorkerEvent.Decision(question(1, authorised = 2, actedFor = 1)))

        assertEquals(listOf("alice/ASKING:2", "bob/ASKING:2"), asked)
    }

    /** Phase 9 Amendment 22 — spectators learn who is asked too, as it changes. */
    @Test
    fun `spectators are told who is asked`() {
        val decisions = MatchDecisions(announcer)

        decisions.handle(live(), WorkerEvent.Decision(question(1, authorised = 2)))

        val asking = spectated.filter { it["type"].toString().trim('"') == "MATCH_ASKING" }
        assertEquals(listOf("2"), asking.map { it["seat"].toString() })
    }

    /** The message itself: a seat, or an explicit null -- and, with no `doing` word (spec 0104), nothing else. */
    @Test
    fun `the asking message carries a seat and nothing else`() {
        val some = askingMessage(2)
        val none = askingMessage(null)

        assertEquals("MATCH_ASKING", some["type"]?.toString()?.trim('"'))
        assertEquals("2", some["seat"].toString())
        assertEquals(kotlinx.serialization.json.JsonNull, none["seat"])
        assertEquals(setOf("protocolVersion", "type", "messageId", "seat"), some.keys)
    }

    private companion object {
        /** Never started, never spoken to; the send seam is used instead. */
        val NO_WORKER =
            MatchWorker(
                ServerConfig(
                    host = "0.0.0.0",
                    port = 0,
                    databaseUrl = null,
                    forgeWorkerJar = null,
                    dataRoot = "build/test-match-decisions",
                ),
                UUID.randomUUID(),
            )
    }

    /**
     * P6-AG — search results go to the player being asked, and
     * become answerable. A name in a result is a name that player
     * has now been shown; nobody else is told what they searched.
     */
    @Test
    fun `search results reach only the asked player and become answerable`() {
        val decisions = MatchDecisions(announcer)
        val live = live()
        decisions.handle(
            live,
            WorkerEvent.Decision(question(5, authorised = 1).copy(options = emptyList(), searchable = true)),
        )
        told.clear()

        val bolt = DecisionOption("name:4410", "Lightning Bolt")
        decisions.handle(live, WorkerEvent.Options(5, seat = 1, query = "bolt", options = listOf(bolt), total = 1))

        assertEquals(listOf("alice/OPTIONS:1"), told)
        assertEquals(listOf(bolt), live.pending()?.options)
    }

    /** Results for a seat that is not the one asked are dropped, not delivered. */
    @Test
    fun `results echoed for the wrong seat reach nobody`() {
        val decisions = MatchDecisions(announcer)
        val live = live()
        decisions.handle(
            live,
            WorkerEvent.Decision(question(5, authorised = 1).copy(options = emptyList(), searchable = true)),
        )
        told.clear()

        val stray = listOf(DecisionOption("name:1", "x"))
        decisions.handle(live, WorkerEvent.Options(5, seat = 2, query = "bolt", options = stray, total = 1))

        assertTrue(told.isEmpty(), "results went to $told")
        assertEquals(emptyList(), live.pending()?.options, "results nobody was shown became answerable")
    }

    /**
     * Spec 0127 -- THE REPORTED BUG. Bob was away; Alice pressed "End the
     * game", which sent Bob's concession; the game refused it. The refusal
     * went to Bob, whose page is closed, and Alice was never told. Now it is
     * Alice's, as the button's answer, and Bob is told nothing. (Spec 0128:
     * NOT_STARTED no longer comes back as a refusal; GAME_OVER still does.)
     */
    @Test
    fun `a refused away ending goes to the player who pressed End the game`() {
        val ended = mutableListOf<Int>()
        val decisions = MatchDecisions(announcer, endBeforeStart = { _, seat -> ended += seat })
        val live = live()
        val now = 1_800_000_000_000L
        kotlin.test.assertNull(live.endForAway(alice, now, { seat -> if (seat == 2) now else null }) { true })

        decisions.handle(live, WorkerEvent.ConcedeRefused(seat = 2, reason = "GAME_OVER"))

        assertEquals(listOf("alice/AWAY_END_REFUSED:GAME_OVER"), told)
        assertTrue(live.awayEnds.isEmpty(), "the requester is forgotten once answered")
        assertEquals(emptyList(), ended, "a game that is over was ended again")

        // Answered once: a later refusal for Bob's seat is Bob's own again.
        told.clear()
        decisions.handle(live, WorkerEvent.ConcedeRefused(seat = 2, reason = "NO_SEAT"))
        assertEquals(listOf("bob/CONCEDE_REFUSED:NO_SEAT"), told)
    }

    /**
     * Spec 0128 (owner 2026-11-29, Option B) -- Bob left before the first
     * turn; Alice pressed "End the game"; the game refused Bob's concession
     * because it has not started. Not a refusal any more: the match ends
     * with no winner, as Abandon match does, for Bob's seat. Nobody is sent
     * AWAY_END_REFUSED (the lobby's MATCH message tells both players).
     */
    @Test
    fun `End the game before the first turn ends the game with no winner`() {
        val ended = mutableListOf<Int>()
        val decisions = MatchDecisions(announcer, endBeforeStart = { _, seat -> ended += seat })
        val live = live()
        val now = 1_800_000_000_000L
        kotlin.test.assertNull(live.endForAway(alice, now, { seat -> if (seat == 2) now else null }) { true })

        decisions.handle(live, WorkerEvent.ConcedeRefused(seat = 2, reason = "NOT_STARTED"))

        assertEquals(listOf(2), ended)
        assertEquals(emptyList(), told)
        assertTrue(live.awayEnds.isEmpty(), "the requester is forgotten once answered")
    }

    /**
     * Spec 0128 -- only "End the game" ends it: a player's OWN concession
     * refused before the first turn is still their CONCEDE_REFUSED (Abandon
     * match is theirs to press), and nothing ends.
     */
    @Test
    fun `your own concession before the first turn ends nothing`() {
        val ended = mutableListOf<Int>()
        val decisions = MatchDecisions(announcer, endBeforeStart = { _, seat -> ended += seat })
        val live = live()

        decisions.handle(live, WorkerEvent.ConcedeRefused(seat = 2, reason = "NOT_STARTED"))

        assertEquals(listOf("bob/CONCEDE_REFUSED:NOT_STARTED"), told)
        assertEquals(emptyList(), ended)
    }

    /** Spec 0127 -- a player's own concession refused is still theirs, as before. */
    @Test
    fun `a refused concession of your own still comes to you`() {
        val decisions = MatchDecisions(announcer)
        val live = live()

        decisions.handle(live, WorkerEvent.ConcedeRefused(seat = 1, reason = "NOT_STARTED"))

        assertEquals(listOf("alice/CONCEDE_REFUSED:NOT_STARTED"), told)
    }

    /**
     * Spec 0127 -- Bob comes back and concedes himself after Alice's ending
     * was sent: that concession is Bob's, and so is its refusal.
     */
    @Test
    fun `the away player's own concession takes the refusal back`() {
        val decisions = MatchDecisions(announcer)
        val live = live()
        val now = 1_800_000_000_000L
        live.endForAway(alice, now, { seat -> if (seat == 2) now else null }) { true }
        kotlin.test.assertNull(live.concede(bob) { true })

        decisions.handle(live, WorkerEvent.ConcedeRefused(seat = 2, reason = "GAME_OVER"))

        assertEquals(listOf("bob/CONCEDE_REFUSED:GAME_OVER"), told)
    }
}
