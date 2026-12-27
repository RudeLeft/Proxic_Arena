package net.barnflix.proxic.match.live

import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import net.barnflix.proxic.match.socket.askingMessage
import net.barnflix.proxic.match.worker.DecisionOption
import net.barnflix.proxic.match.worker.DecisionRequest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Phase 9 Amendment 21 — what the asked player is doing, for the others' waiting line. */
class AskingWordsTest {
    private fun question(
        kind: String,
        arrange: kotlinx.serialization.json.JsonObject? = null,
    ) = DecisionRequest(
        decisionId = 1,
        actedForSeat = 2,
        authorisedSeat = 2,
        kind = kind,
        stateVersion = 1,
        options = listOf(DecisionOption("card:7", "Secret Card")),
        prompt = "Divide cards into two piles: Secret Card, Another Secret",
        arrange = arrange,
    )

    @Test
    fun `public choices get their own words, priority none, the rest a plain choosing`() {
        val split = buildJsonObject { put("split", "two") }
        val piles = buildJsonObject { put("piles", "x") }
        assertEquals("Splitting the cards", doingWord(question("chooseEntitiesForEffect", split)))
        assertEquals("Choosing a pile", doingWord(question("chooseCardsPile", piles)))
        assertEquals("Choosing blockers", doingWord(question("declareBlockers")))
        assertEquals("Choosing a sector", doingWord(question("chooseSector")))
        assertEquals("Choosing a sticker", doingWord(question("chooseSticker")))
        assertEquals("Choosing a sticker", doingWord(question("chooseStickerNamePosition")))
        // Spec 0238: who plays first is nobody's opening hand.
        assertEquals("Choosing who goes first", doingWord(question("chooseStartingPlayer")))
        assertNull(doingWord(question("chooseSpellAbilityToPlay")))
        assertEquals("Choosing", doingWord(question("chooseEntitiesForEffect")))
    }

    @Test
    fun `a choice from your own hand says so to you, and only to you`() {
        // Spec 0104: Alice (seat 2 here) chooses from Bob's (seat 1) hand.
        val hand =
            buildJsonObject {
                put("zone", "hand")
                put("owner", 1)
            }
        val asked = question("chooseSingleEntityForEffect", hand)
        assertEquals("Choosing from your hand", doingWord(asked, 1))
        // A spectator, or nobody named: the plain word.
        assertEquals("Choosing", doingWord(asked, null))
        assertEquals("Choosing", doingWord(asked, 3))
        // A library search is not a hand.
        val library = buildJsonObject { put("zone", "library") }
        assertEquals("Choosing", doingWord(question("chooseSingleEntityForEffect", library), 1))
    }

    @Test
    fun `F-0215-R a wish choosing from a sideboard says so, never what is there or a companion`() {
        val wish = buildJsonObject { put("zone", "sideboard") }
        assertEquals(
            "Choosing a card from outside the game",
            doingWord(question("chooseSingleEntityForEffect", wish), 1),
        )
        // The companion choice before the opening hands: the plain word, so a
        // declined companion is never told to the other player.
        val companion =
            buildJsonObject {
                put("zone", "sideboard")
                put("companion", true)
            }
        assertEquals("Choosing", doingWord(question("chooseSingleEntityForEffect", companion), 1))
    }

    @Test
    fun `an each-player sacrifice tells the next chooser, and only them`() {
        // Spec 0112: Alice (seat 2 here) chooses first; Bob (seat 1) is next.
        val asked = question("choosePermanentsToSacrifice").copy(nextSeats = listOf(1))
        assertEquals("Choosing what to sacrifice. You choose next.", doingWord(asked, 1))
        // Another reader, a spectator, the reconnect path (no reader): the plain words.
        assertEquals("Choosing what to sacrifice", doingWord(asked, 3))
        assertEquals("Choosing what to sacrifice", doingWord(asked, null))
        assertEquals("Choosing what to sacrifice", doingWord(asked, 2))
        // Nobody after them (Bob choosing last, a Diabolic Edict): never "next".
        val last = question("choosePermanentsToSacrifice")
        assertEquals("Choosing what to sacrifice", doingWord(last, 1))
        assertEquals("Choosing what to sacrifice", doingWord(last, 2))
    }

    @Test
    fun `the message carries the seat and the word, never the question`() {
        val split = buildJsonObject { put("split", "two") }
        val message = askingMessage(2, doingWord(question("chooseEntitiesForEffect", split)))
        assertEquals(setOf("protocolVersion", "type", "messageId", "seat", "doing"), message.keys)
        assertTrue("Secret" !in message.toString(), "the question's words never travel: $message")
        assertTrue("chooseEntitiesForEffect" !in message.toString(), "nor its kind: $message")
        // Nobody asked: no word either.
        assertEquals(setOf("protocolVersion", "type", "messageId", "seat"), askingMessage(null, "Choosing").keys)
    }

    @Test
    fun `the subject is what everyone can see -- the resolving entry, else the worker's seen (F-0173-D)`() {
        // Spec 0173 (Decision 39): Boggart Shenanigans' trigger, its source face up on the battlefield.
        val trigger =
            question("chooseTargetsFor").copy(
                about = mapOf("name" to "Boggart Shenanigans", "seen" to "card:41"),
            )
        assertEquals("card:41", subjectWord(trigger))
        // Resolving: the stack entry wins.
        assertEquals("stack:9", subjectWord(trigger.copy(resolving = "stack:9")))
        // The spell being cast.
        val about = { map: Map<String, String> -> question("chooseModeForAbility").copy(about = map) }
        assertEquals("casting", subjectWord(about(mapOf("seen" to "casting"))))
        // A hand card is never "seen" (the worker never sets it): no subject, and nothing else passes.
        assertNull(subjectWord(about(mapOf("card" to "card:7"))))
        assertNull(subjectWord(about(mapOf("seen" to "Secret Card"))))
        // Spec 0245: each reader gets the number the card goes by on their own board.
        val elsewhere = trigger.copy(subjectFor = mapOf(0 to "card:1000001", 2 to "card:1000004"))
        assertEquals("card:1000004", subjectWord(elsewhere, 2))
        assertEquals("card:1000001", subjectWord(elsewhere, 0))
        assertEquals("card:41", subjectWord(elsewhere, 1))
        // The message: beside a doing word only.
        val message = askingMessage(2, "Choosing a target", subjectWord(trigger))
        assertEquals("card:41", message["subject"]?.toString()?.trim('"'))
        val keys = setOf("protocolVersion", "type", "messageId", "seat")
        assertEquals(keys, askingMessage(2, null, "card:41").keys)
        assertEquals(keys, askingMessage(null, "Choosing", "card:41").keys)
    }
}
