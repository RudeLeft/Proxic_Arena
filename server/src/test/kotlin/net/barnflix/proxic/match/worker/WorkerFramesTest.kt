package net.barnflix.proxic.match.worker

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.deck.DeckEntry
import net.barnflix.proxic.match.live.concedeFrame
import net.barnflix.proxic.match.live.doingWord
import net.barnflix.proxic.match.socket.askingMessage
import net.barnflix.proxic.match.socket.decisionMessage
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * Reading the worker's wire — PHASE_06 §6.37, §6.99, §6.100.
 *
 * The server and the worker are built together and pinned
 * together, so these are not tests about hostile input. They are
 * tests about what the server does when a frame is NOT what it
 * expects, and the answer has to be "drop it" rather than "fill
 * in the blanks" — because the blank that matters here is which
 * human is allowed to answer.
 */
class WorkerFramesTest {
    private val json = Json

    private fun frame(text: String): JsonObject = json.parseToJsonElement(text) as JsonObject

    @Test
    fun `a decision frame reads into both seats`() {
        val request =
            readDecisionFrame(
                frame(
                    """
                    {"type":"DECISION_REQUEST","decisionId":"12","actedForSeat":1,
                     "authorisedSeat":2,"kind":"chooseSpellAbilityToPlay","stateVersion":"8",
                     "options":[{"actionId":"action:0:card:7","label":"Mountain - tap"}]}
                    """.trimIndent(),
                ),
            )

        assertEquals(12L, request?.decisionId)
        assertEquals(1, request?.actedForSeat)
        assertEquals(2, request?.authorisedSeat)
        assertEquals(8L, request?.stateVersion)
        assertEquals("action:0:card:7", request?.options?.single()?.actionId)
        assertEquals("Mountain - tap", request?.options?.single()?.label)
        assertEquals(null, request?.options?.single()?.role)
    }

    @Test
    fun `a yes or no option carries its role through (spec 0172)`() {
        val request =
            readDecisionFrame(
                frame(
                    """
                    {"type":"DECISION_REQUEST","decisionId":"13","actedForSeat":1,
                     "authorisedSeat":1,"kind":"confirmTrigger","stateVersion":"9",
                     "options":[{"actionId":"confirm:yes","label":"Deal 1 damage","role":"yes"},
                                {"actionId":"confirm:no","label":"Don't","role":"no"}]}
                    """.trimIndent(),
                ),
            )

        assertEquals(listOf("yes", "no"), request?.options?.map { it.role })
        val yes = request!!.options.first().toJson()
        assertEquals("yes", yes["role"]?.jsonPrimitive?.content)
    }

    /** Spec 0245 (Decision 107 S9) -- what the subject is called on each other board; a strange seat is dropped. */
    @Test
    fun `a subject's number on each board is read`() {
        val base =
            """"type":"DECISION_REQUEST","decisionId":"1","actedForSeat":2,"authorisedSeat":2,"kind":"x",
                "stateVersion":"1","options":[]"""
        val request =
            readDecisionFrame(
                frame(
                    """{$base,"subjectFor":{"0":"card:1000001","1":"card:1000002","x":"card:3"}}""",
                ),
            )
        assertEquals(mapOf(0 to "card:1000001", 1 to "card:1000002"), request?.subjectFor)
        assertEquals(emptyMap(), readDecisionFrame(frame("""{$base}"""))?.subjectFor)
    }

    @Test
    fun `a mandatory decision is read as mandatory, and absence means optional`() {
        val base = """"decisionId":"1","actedForSeat":1,"authorisedSeat":1,"stateVersion":"1""""
        val mandatory = readDecisionFrame(frame("{$base,\"mandatory\":true,\"options\":[]}"))
        assertEquals(true, mandatory?.mandatory)

        // An older worker that does not send the field must not
        // accidentally make a decision unrefusable.
        val silent = readDecisionFrame(frame("{$base,\"options\":[]}"))
        assertEquals(false, silent?.mandatory)
    }

    /**
     * THE ONE THAT MATTERS. A frame with no authorised seat is
     * unreadable, not half-understood.
     *
     * The tempting recovery is to fall back to the seat being
     * acted for, which is right in every ordinary decision and
     * wrong in exactly the case the field exists for (§6.37).
     * Dropping the frame leaves Forge blocked and a human
     * looking at a stuck game, which is visible; guessing hands
     * somebody their opponent's decisions, which is not.
     */
    @Test
    fun `a decision with no authorised seat is dropped, not guessed`() {
        val request =
            readDecisionFrame(
                frame(
                    """
                    {"type":"DECISION_REQUEST","decisionId":"12","actedForSeat":1,
                     "kind":"chooseSpellAbilityToPlay","stateVersion":"8","options":[]}
                    """.trimIndent(),
                ),
            )

        assertNull(request)
    }

    /**
     * PHASE_07 §7.61 B5, B8 — found by the first live game on the new
     * board: the worker sent each option's object and payability, and
     * the server dropped both on the way to the browser, so no card in
     * hand could be clicked to play it.
     */
    @Test
    fun `an option's object and payability reach the browser`() {
        val request =
            readDecisionFrame(
                frame(
                    """
                    {"decisionId":"3","actedForSeat":1,"authorisedSeat":1,"kind":"chooseSpellAbilityToPlay",
                     "stateVersion":"2","options":[
                       {"actionId":"action:0:card:7","label":"Mountain","objectId":"card:7"},
                       {"actionId":"action:1:card:9","label":"Bolt","objectId":"card:9","payable":false,"cost":"{R}"},
                       {"actionId":"mode:0","label":"Mode"}]}
                    """.trimIndent(),
                ),
            )!!
        val sent = decisionMessage(request).toString()
        val mountain = "\"actionId\":\"action:0:card:7\",\"label\":\"Mountain\",\"objectId\":\"card:7\"}"
        assertTrue(sent.contains(mountain), sent)
        // And what it costs right now (owner 2026-10-21), as the worker said.
        assertTrue(sent.contains("\"objectId\":\"card:9\",\"payable\":false,\"cost\":\"{R}\"}"), sent)
        // Absent stays absent: no object invented, payable not written.
        assertTrue(sent.contains("{\"actionId\":\"mode:0\",\"label\":\"Mode\"}"), sent)
    }

    /** Spec 0057, item 5 -- what an option does with a play-or-discard card reaches the browser. */
    @Test
    fun `an option's use reaches the browser untouched`() {
        val request =
            readDecisionFrame(
                frame(
                    """
                    {"decisionId":"4","actedForSeat":1,"authorisedSeat":1,"kind":"chooseSpellAbilityToPlay",
                     "stateVersion":"2","options":[
                       {"actionId":"action:2:card:7","label":"Cave","objectId":"card:7",
                        "use":{"kind":"cycling","title":"Cycle it instead","cost":"{R}"}},
                       {"actionId":"mode:0","label":"Mode"}]}
                    """.trimIndent(),
                ),
            )!!
        val sent = decisionMessage(request).toString()
        val use = "\"use\":{\"kind\":\"cycling\",\"title\":\"Cycle it instead\",\"cost\":\"{R}\"}"
        assertTrue(sent.contains(use), sent)
        assertTrue(sent.contains("{\"actionId\":\"mode:0\",\"label\":\"Mode\"}"), sent)
    }

    /** Spec 0107 -- a "Change split" option's fight reaches the browser untouched. */
    @Test
    fun `a split option's fight reaches the browser untouched`() {
        val request =
            readDecisionFrame(
                frame(
                    """
                    {"decisionId":"4","actedForSeat":1,"authorisedSeat":1,"kind":"chooseSpellAbilityToPlay",
                     "stateVersion":"2","options":[
                       {"actionId":"split:card:7","label":"Change split",
                        "fight":{"damage":6,"attacker":"card:7","blockers":[{"card":"card:64","lethal":2}],
                                 "trample":true,"usual":{"blockers":[2],"player":4}}}]}
                    """.trimIndent(),
                ),
            )!!
        val sent = decisionMessage(request).toString()
        val fight =
            "\"fight\":{\"damage\":6,\"attacker\":\"card:7\",\"blockers\":[{\"card\":\"card:64\",\"lethal\":2}]," +
                "\"trample\":true,\"usual\":{\"blockers\":[2],\"player\":4}}"
        assertTrue(sent.contains(fight), sent)
        assertTrue(!sent.contains("objectId"), sent)
    }

    /** PHASE_07 B7 (owner 2026-10-21) -- why a card cannot act now reaches the player. */
    @Test
    fun `reasons a card cannot act reach the browser, and only string pairs`() {
        val request =
            readDecisionFrame(
                frame(
                    """
                    {"decisionId":"4","actedForSeat":1,"authorisedSeat":1,"kind":"declareAttackers",
                     "stateVersion":"2","options":[],
                     "unavailable":{"card:5":"Came in this turn — it can't attack yet.","card:6":{"x":1}}}
                    """.trimIndent(),
                ),
            )!!
        assertTrue(request.unavailable == mapOf("card:5" to "Came in this turn — it can't attack yet."))
        val sent = decisionMessage(request).toString()
        assertTrue(sent.contains("\"unavailable\":{\"card:5\":\"Came in this turn — it can't attack yet.\"}"), sent)
        // None to give: not written at all.
        val plain = decisionMessage(request.copy(unavailable = emptyMap())).toString()
        assertTrue(!plain.contains("unavailable"), plain)
    }

    /** Spec 0005 -- a response window reaches the browser, and only when it is one. */
    @Test
    fun `a response window is carried to the asked player`() {
        val window =
            readDecisionFrame(
                frame(
                    """
                    {"decisionId":"8","actedForSeat":1,"authorisedSeat":1,"kind":"chooseSpellAbilityToPlay",
                     "stateVersion":"3","options":[],"window":true}
                    """.trimIndent(),
                ),
            )!!
        assertTrue(window.window)
        assertTrue(decisionMessage(window).toString().contains("\"window\":true"))
        val plain = window.copy(window = false)
        assertTrue(!decisionMessage(plain).toString().contains("window"))
    }

    /** Spec 0097 -- why the last answer was refused reaches the asked player, as sent. */
    @Test
    fun `a refusal is carried to the asked player`() {
        val request =
            readDecisionFrame(
                frame(
                    """
                    {"decisionId":"9","actedForSeat":1,"authorisedSeat":1,"kind":"declareAttackers",
                     "stateVersion":"3","options":[],"refused":"That attack breaks a rule."}
                    """.trimIndent(),
                ),
            )!!
        assertEquals("That attack breaks a rule.", request.refused)
        assertTrue(decisionMessage(request).toString().contains("\"refused\":\"That attack breaks a rule.\""))
        assertTrue(!decisionMessage(request.copy(refused = null)).toString().contains("refused"))
    }

    /** Owner 2026-10-22 -- what Cancel backs out of reaches the browser. */
    @Test
    fun `what a question is about reaches the browser`() {
        val request =
            readDecisionFrame(
                frame(
                    """
                    {"decisionId":"7","actedForSeat":1,"authorisedSeat":1,"kind":"chooseTargetsFor",
                     "stateVersion":"3","options":[],
                     "about":{"name":"Lightning Bolt","kind":"spell","from":"hand"}}
                    """.trimIndent(),
                ),
            )!!
        assertTrue(request.about == mapOf("name" to "Lightning Bolt", "kind" to "spell", "from" to "hand"))
        val sent = decisionMessage(request).toString()
        assertTrue(sent.contains("\"about\":{\"name\":\"Lightning Bolt\",\"kind\":\"spell\",\"from\":\"hand\"}"), sent)
        assertTrue(!decisionMessage(request.copy(about = emptyMap())).toString().contains("about"))
    }

    /** Spec 0173 (Decision 35) -- the resolving stack entry reaches the asking browser. */
    @Test
    fun `the stack entry a question belongs to reaches the browser`() {
        val request =
            readDecisionFrame(
                frame(
                    """
                    {"decisionId":"7","actedForSeat":1,"authorisedSeat":1,"kind":"confirmAction",
                     "stateVersion":"3","options":[],"resolving":"stack:12"}
                    """.trimIndent(),
                ),
            )!!
        assertEquals("stack:12", request.resolving)
        assertTrue(decisionMessage(request).toString().contains("\"resolving\":\"stack:12\""))
        assertTrue(!decisionMessage(request.copy(resolving = null)).toString().contains("resolving"))
    }

    /** Spec 0001 D3 -- the cards a surveil shows reach the asked player, as sent. */
    @Test
    fun `the cards a question shows reach the browser`() {
        val request =
            readDecisionFrame(
                frame(
                    """
                    {"decisionId":"8","actedForSeat":1,"authorisedSeat":1,"kind":"arrangeForSurveil",
                     "stateVersion":"4","options":[],
                     "looking":[{"id":"card:12","seat":1,"name":"Island","known":true},"not a card"]}
                    """.trimIndent(),
                ),
            )!!
        assertEquals(1, request.looking.size, "a card is an object; anything else is dropped")
        val sent = decisionMessage(request).toString()
        assertTrue(sent.contains("\"looking\":[{\"id\":\"card:12\""), sent)
        assertTrue(!decisionMessage(request.copy(looking = emptyList())).toString().contains("looking"))
    }

    /** Phase 9 W-07..W-10 -- how the tray lays a question out reaches the browser, as sent. */
    @Test
    fun `the tray layout of a question reaches the browser`() {
        val request =
            readDecisionFrame(
                frame(
                    """
                    {"decisionId":"9","actedForSeat":1,"authorisedSeat":1,"kind":"chooseCardsPile",
                     "stateVersion":"4","options":[],
                     "arrange":{"piles":[{"cards":["card:3"],"count":1},{"cards":[],"count":4}]}}
                    """.trimIndent(),
                ),
            )!!
        val sent = decisionMessage(request).toString()
        assertTrue(sent.contains("\"arrange\":{\"piles\":[{\"cards\":[\"card:3\"],\"count\":1}"), sent)
        assertTrue(!decisionMessage(request.copy(arrange = null)).toString().contains("arrange"))
    }

    /** Spec 0070 -- the cards picked so far for a cost reach the asking browser, as sent. */
    @Test
    fun `the cards picked for a cost reach the browser`() {
        val request =
            readDecisionFrame(
                frame(
                    """
                    {"decisionId":"9","actedForSeat":1,"authorisedSeat":1,"kind":"CostTapType",
                     "stateVersion":"4","options":[{"actionId":"cost:card:4","label":"Elf"}],
                     "picking":{"word":"TAP","tone":"tap","lean":true,
                       "picked":[{"objectId":"card:3","actionId":"unpick:card:3","label":"Elf"}]}}
                    """.trimIndent(),
                ),
            )!!
        assertEquals(setOf("unpick:card:3"), request.unpicks)
        val sent = decisionMessage(request).toString()
        assertTrue(sent.contains("\"picking\":{\"word\":\"TAP\""), sent)
        assertTrue(sent.contains("\"actionId\":\"unpick:card:3\""), sent)
        assertTrue(!decisionMessage(request.copy(picking = null)).toString().contains("picking"))
        assertTrue(request.copy(picking = null).unpicks.isEmpty())
    }

    @Test
    fun `an each-player sacrifice's next seats stay on the server, its earlier choices go to the asker`() {
        // Spec 0112 (F-0112-B): the worker's frame, as check-sacrifice's barter game sent it.
        val request =
            readDecisionFrame(
                frame(
                    """
                    {"decisionId":"12","actedForSeat":1,"authorisedSeat":1,
                     "kind":"choosePermanentsToSacrifice","stateVersion":"30","mandatory":true,
                     "options":[{"actionId":"card:56","label":"Walking Corpse"}],
                     "nextSeats":[2]}
                    """.trimIndent(),
                ),
            )!!
        assertEquals(listOf(2), request.nextSeats)
        val bobs =
            readDecisionFrame(
                frame(
                    """
                    {"decisionId":"14","actedForSeat":2,"authorisedSeat":2,
                     "kind":"choosePermanentsToSacrifice","stateVersion":"33","mandatory":true,
                     "options":[{"actionId":"card:78","label":"Grizzly Bears"}],
                     "earlier":[{"seat":1,"cards":[{"id":"card:56","name":"Walking Corpse"},
                       {"id":"card:58","name":"Walking Corpse"}]}]}
                    """.trimIndent(),
                ),
            )!!
        // Every frame a page receives about these questions: the question
        // itself (to the asker), and the asking line (to everyone, spectators too).
        val pageFrames =
            listOf(
                decisionMessage(request),
                decisionMessage(bobs),
                askingMessage(1, doingWord(request, 2)),
                askingMessage(1, doingWord(request, 1)),
                askingMessage(1, doingWord(request)),
            )
        pageFrames.forEach { sent ->
            assertTrue("nextSeats" !in sent.toString(), "the next seats never reach a page: $sent")
        }
        val sent = decisionMessage(bobs).toString()
        assertTrue(sent.contains("\"earlier\":[{\"seat\":1,\"cards\":[{\"id\":\"card:56\""), sent)
        assertTrue("earlier" !in decisionMessage(request).toString())
    }

    @Test
    fun `an option with no action id is dropped rather than offered blank`() {
        val request =
            readDecisionFrame(
                frame(
                    """
                    {"decisionId":"1","actedForSeat":1,"authorisedSeat":1,"kind":"k",
                     "stateVersion":"1","options":[{"label":"no id here"},
                     {"actionId":"action:0:card:3","label":null}]}
                    """.trimIndent(),
                ),
            )

        assertEquals(1, request?.options?.size)
        assertEquals("action:0:card:3", request?.options?.single()?.actionId)
        // A label is a presentation hint (§6.49) and may be absent;
        // an action id is the thing the answer names and may not.
        assertNull(request?.options?.single()?.label)
    }

    @Test
    fun `an unknown refusal reason is not invented`() {
        assertEquals(
            DecisionRefusal.WRONG_SEAT,
            readRefusal(frame("""{"detail":"WRONG_SEAT"}""")),
        )
        assertEquals(
            DecisionRefusal.NOT_PENDING,
            readRefusal(frame("""{"detail":"SOMETHING_NEW"}""")),
        )
        assertEquals(DecisionRefusal.NOT_PENDING, readRefusal(frame("{}")))
    }

    /** §6.36 — the seat number travels, because the name cannot. */
    @Test
    fun `the start frame carries a seat number for every player`() {
        val built =
            startGameFrame(
                java.util.UUID.randomUUID(),
                listOf(
                    WorkerSeat("Pat", 1, listOf(entry("Mountain", 30))),
                    // The SAME display name, which Arena permitted
                    // until spec 0154 made them unique. The seat
                    // numbers are what keep these two apart.
                    WorkerSeat("Pat", 2, listOf(entry("Forest", 30))),
                ),
            )

        val players = built["players"] as kotlinx.serialization.json.JsonArray
        val seats =
            players.map { (it as JsonObject).getValue("seatNumber").toString().toInt() }
        assertEquals(listOf(1, 2), seats)
    }

    /**
     * TEST ONLY field (protocol/README.md, "Test-only: the Lab's
     * deal"). The worker arranges a library from a START_GAME seat's
     * `labDeal`; the server builds each seat field by field, adding it
     * only from its own test-deal store (spec 0098, `WorkerSeat.deal`,
     * unset here), so no deck line -- whatever a player typed into it --
     * can add one.
     */
    @Test
    fun `the start frame never carries the Lab's deal`() {
        val sneaky = "1 Island\",\"labDeal\":{\"hand\":[\"Black Lotus\"]}"
        val built =
            startGameFrame(
                java.util.UUID.randomUUID(),
                listOf(
                    WorkerSeat("Pat", 1, listOf(DeckEntry(60, sneaky, null, null, sneaky, 1)), stops = true),
                    WorkerSeat("labDeal", 2, listOf(entry("Forest", 60))),
                ),
            )

        val players = built["players"] as kotlinx.serialization.json.JsonArray
        players.forEach { player ->
            val seat = player as JsonObject
            val allowed = setOf("displayName", "seatNumber", "cards", "stops")
            assertTrue(seat.keys.all { it in allowed }, "seat keys: ${seat.keys}")
            (seat.getValue("cards") as kotlinx.serialization.json.JsonArray).forEach { card ->
                assertTrue((card as JsonObject).keys.all { it in setOf("name", "set", "number", "quantity") })
            }
        }
        assertTrue(built.keys.none { it == "labDeal" })
    }

    /**
     * §6.33, P6-BD — the PRINTING travels, not just the name: two
     * printings of one card stay two entries, each with its own set
     * and collector number, which the worker builds exactly
     * (scripts/lab/check-printings.py). A name with no printing sends
     * none rather than an empty one.
     */
    @Test
    fun `the start frame carries each entry's printing`() {
        val built =
            startGameFrame(
                java.util.UUID.randomUUID(),
                listOf(
                    WorkerSeat(
                        "Pat",
                        1,
                        listOf(
                            DeckEntry(15, "Lightning Bolt", "M10", "146", "15 Lightning Bolt (M10) 146", 1),
                            DeckEntry(15, "Lightning Bolt", "A25", "141", "15 Lightning Bolt (A25) 141", 2),
                            DeckEntry(30, "Mountain", null, null, "30 Mountain", 3),
                        ),
                    ),
                ),
            )

        val cards =
            ((built["players"] as kotlinx.serialization.json.JsonArray)[0] as JsonObject)
                .getValue("cards") as kotlinx.serialization.json.JsonArray
        val printings =
            cards.map {
                val card = it as JsonObject
                listOf("name", "set", "number").map { key -> card[key]?.toString()?.trim('"') }
            }
        assertEquals(
            listOf(
                listOf("Lightning Bolt", "M10", "146"),
                listOf("Lightning Bolt", "A25", "141"),
                listOf("Mountain", null, null),
            ),
            printings,
        )
    }

    /**
     * §6.100 — a pass is an absent actionId, not an empty one.
     *
     * The worker turns a missing field into Forge's `null`, which
     * is the pass. An empty string would be an action id that
     * matches nothing, and the gate would refuse it.
     */
    @Test
    fun `a pass leaves the action out`() {
        val passing = decisionResponseFrame(7, 1, 42, null)
        val playing = decisionResponseFrame(7, 1, 42, "action:0:card:7")

        assertTrue("actionId" !in passing.keys, "a pass carried an action")
        assertEquals("action:0:card:7", playing.getValue("actionId").toString().trim('"'))
        assertEquals("1", passing.getValue("seat").toString())
        assertEquals("42", passing.getValue("stateVersion").toString())
    }

    // --- how a game ends — §6.149, §6.151, §6.154 ---------------------

    @Test
    fun `a winner is read as a seat`() {
        val outcome =
            readOutcomeFrame(frame("""{"outcome":"WINNER","winningSeat":2,"turn":11}"""))

        assertEquals("WINNER", outcome?.kind)
        assertEquals(2, outcome?.winningSeat)
        assertEquals(11, outcome?.turn)
    }

    /** A draw has no winning seat, and absent is not seat zero. */
    @Test
    fun `a draw names nobody`() {
        val outcome = readOutcomeFrame(frame("""{"outcome":"DRAW","turn":7}"""))

        assertEquals("DRAW", outcome?.kind)
        assertNull(outcome?.winningSeat)
    }

    /**
     * §6.154 — a failure names nobody either.
     *
     * The temptation is to treat the surviving player as the
     * winner. Nothing in this path can produce one: the frame
     * carries no seat and nothing here supplies a default.
     */
    @Test
    fun `a failure names nobody`() {
        val outcome = readOutcomeFrame(frame("""{"outcome":"FAILED","turn":3}"""))

        assertEquals(GameOutcome.FAILED, outcome?.kind)
        assertNull(outcome?.winningSeat)
    }

    /**
     * §6.105, §6.106 — the EVIDENCE survives the trip.
     *
     * A real game stopped after one land was played and the only
     * record of why went to the worker's stderr, which the
     * server was discarding. The players got "the game stopped",
     * which is true and useless. §6.106 requires the source
     * method and message to be recorded, and for the adapter's
     * own loud failure the exception message names the exact
     * interaction that is not implemented yet.
     */
    @Test
    fun `a failure carries the reason it failed`() {
        val detail =
            "UnsupportedOperationException: " +
                "Phase 0A adapter does not implement chooseTargets"
        val outcome =
            readOutcomeFrame(
                frame("""{"outcome":"FAILED","turn":2,"detail":"$detail"}"""),
            )

        assertEquals(GameOutcome.FAILED, outcome?.kind)
        assertTrue(
            outcome?.detail?.contains("chooseTargets") == true,
            "the method name did not survive: ${outcome?.detail}",
        )
    }

    /** A clean ending carries no detail, because there is none. */
    @Test
    fun `a winner carries no failure detail`() {
        val outcome =
            readOutcomeFrame(frame("""{"outcome":"WINNER","winningSeat":1,"turn":9}"""))

        assertNull(outcome?.detail)
    }

    /**
     * P6-AP — an alternate win says which rule won it, in Forge's
     * words. Both players were on 20 life when Laboratory Maniac
     * won; without this the result line could only say "You won".
     */
    @Test
    fun `a winner carries Forge's reason`() {
        val outcome =
            readOutcomeFrame(
                frame(
                    "{\"outcome\":\"WINNER\",\"winningSeat\":1,\"turn\":8," +
                        "\"reason\":\"has won due to effect of 'Laboratory Maniac'\"}",
                ),
            )

        assertEquals("has won due to effect of 'Laboratory Maniac'", outcome?.reason)
        assertNull(outcome?.detail)
    }

    @Test
    fun `an outcome frame with no outcome is dropped`() {
        assertNull(readOutcomeFrame(frame("""{"turn":3}""")))
    }

    private fun entry(
        name: String,
        quantity: Int,
    ) = net.barnflix.proxic.deck
        .DeckEntry(quantity, name, null, null, "$quantity $name", 1)

    /**
     * §6.70 — a question says which game of the match it is in,
     * and the browser is told. An older worker that never restarts
     * sends nothing, which is the first game.
     */
    @Test
    fun `the game epoch is read and passed on, and absence means the first game`() {
        val base = """"decisionId":"9","actedForSeat":1,"authorisedSeat":1,"stateVersion":"9","options":[]"""
        val second = readDecisionFrame(frame("{$base,\"gameEpoch\":2}"))
        assertEquals(2, second?.gameEpoch)
        assertEquals("2", decisionMessage(second!!)["gameEpoch"].toString())

        assertEquals(1, readDecisionFrame(frame("{$base}"))?.gameEpoch)
    }

    /** PHASE_07 §7.55 — who conceded, by seat, as Forge recorded it; absent is nobody. */
    @Test
    fun `a concession names the seat that conceded`() {
        val conceded =
            readOutcomeFrame(frame("""{"outcome":"WINNER","winningSeat":2,"concededSeat":1,"turn":6}"""))
        assertEquals(2, conceded?.winningSeat)
        assertEquals(1, conceded?.concededSeat)

        assertNull(readOutcomeFrame(frame("""{"outcome":"WINNER","winningSeat":2,"turn":6}"""))?.concededSeat)

        // Spec 0045 — why the loser lost, Forge's reason by name.
        val milled = readOutcomeFrame(frame("""{"outcome":"WINNER","winningSeat":2,"turn":7,"lossReason":"Milled"}"""))
        assertEquals("Milled", milled?.lossReason)
        assertNull(readOutcomeFrame(frame("""{"outcome":"WINNER","winningSeat":2,"turn":6}"""))?.lossReason)

        val sent = concedeFrame(2)
        assertEquals("\"CONCEDE\"", sent["type"].toString())
        assertEquals("2", sent["seat"].toString())
    }
}
