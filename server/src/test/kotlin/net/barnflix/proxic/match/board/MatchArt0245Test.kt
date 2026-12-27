package net.barnflix.proxic.match.board

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** Spec 0245 (Phase 12 Decision 107) -- the pictures of a hand you have seen, and of MTG Arena's rebalanced cards. */
class MatchArt0245Test {
    private val alice = 1
    private val bob = 2
    private val bolt = "b".repeat(64)
    private val plains = "c".repeat(64)
    private val secret = "d".repeat(64)

    /** Spec 0245 (Decision 107 S9) -- a hand kept as this viewer saw it wears its pictures, and stays what it was. */
    @Test
    fun `a hand as you saw it carries its pictures`() {
        val art = MatchArt(mapOf(alice to emptyMap(), bob to mapOf("Black Lotus" to secret)))
        val state =
            Json
                .parseToJsonElement(
                    """{"seat":1,"battlefield":[],"hand":[],"players":[],
                "seenHands":[{"seat":2,"turn":4,"of":1,
                  "cards":[{"id":"seen:2:0","seat":2,"owner":2,"known":true,"name":"Black Lotus"}],
                  "since":[{"what":"faceDown","count":1}]}]}""",
                ).jsonObject

        val hand =
            art
                .annotate(state, alice)["seenHands"]!!
                .jsonArray
                .single()
                .jsonObject

        assertEquals(
            secret,
            hand["cards"]!!
                .jsonArray
                .single()
                .jsonObject["art"]
                ?.jsonPrimitive
                ?.content,
        )
        val before = state["seenHands"]!!.jsonArray.single().jsonObject
        assertEquals(before - "cards", hand - "cards", "the rest of the list is passed on as it came")
        assertTrue(art.mayFetch(alice, secret))
    }

    /** Spec 0245 (Decision 107 S10) -- sent by its real name, filed in the deck as "A-...": its own picture. */
    @Test
    fun `a rebalanced card wears its own picture, not the printed card's`() {
        val art = MatchArt(mapOf(alice to mapOf("A-Cauldron Familiar" to bolt, "Cauldron Familiar" to plains)))
        val cat = """"id":"card:1","seat":1,"owner":1,"controller":1,"known":true,"name":"Cauldron Familiar""""
        val state =
            Json
                .parseToJsonElement(
                    """{"seat":1,"battlefield":[{$cat,"rebalanced":true},{$cat}],"stack":[{$cat,"rebalanced":true}]}""",
                ).jsonObject

        val seen = art.annotate(state, alice)

        fun arts(zone: String) =
            seen[zone]!!.jsonArray.map {
                it.jsonObject["art"]?.jsonPrimitive?.content
            }
        assertEquals(listOf<String?>(bolt, plains), arts("battlefield"))
        assertEquals(listOf<String?>(bolt), arts("stack"))
    }
}
