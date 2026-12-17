package net.barnflix.proxic.match

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull

/**
 * Spec 0220 (Phase 12 Decision 95 S4 A) -- the worker sends a card's rules
 * text (`rulesText`); the server keeps it only on a card or token it puts no
 * picture on, so the page is sent the words only where they stand in the
 * picture's place, and a pictured card's board is no bigger than before.
 */
class MatchArtRulesText0220Test {
    private val alice = 1
    private val elves = "e".repeat(64)
    private val food = "f".repeat(64)

    private fun art(withFood: Boolean = false) =
        MatchArt(
            mapOf(
                alice to
                    buildMap {
                        put("Llanowar Elves", elves)
                        if (withFood) put(MatchArt.TOKEN + "food", food)
                    },
                2 to mapOf(),
            ),
        )

    private fun board(vararg cards: String): JsonObject =
        Json
            .parseToJsonElement(
                """{"seat":1,"battlefield":[${cards.joinToString(",")}],"hand":[],"players":[]}""",
            ).jsonObject

    private fun card(
        id: String,
        name: String,
        text: String,
        token: Boolean = false,
    ) = """{"id":"$id","seat":1,"owner":1,"name":"$name","known":true,"faceDown":false,""" +
        """"token":$token,"rulesText":"$text"}"""

    private fun at(
        state: JsonObject,
        index: Int,
    ): JsonObject = state["battlefield"]!!.jsonArray[index].jsonObject

    /** F-0220-S1 -- a card with a picture loses its words; one without keeps them. */
    @Test
    fun `only a card with no picture keeps its rules text`() {
        val seen =
            art().annotate(
                board(
                    card("card:1", "Llanowar Elves", "{T}: Add {G}."),
                    card("card:2", "Fire Imp", "When Fire Imp enters, it deals 2 damage to target creature."),
                ),
                alice,
            )
        assertEquals(elves, at(seen, 0)["art"]?.jsonPrimitive?.content)
        assertNull(at(seen, 0)["rulesText"], "the picture says it")
        assertNull(at(seen, 1)["art"])
        assertEquals(
            "When Fire Imp enters, it deals 2 damage to target creature.",
            at(seen, 1)["rulesText"]?.jsonPrimitive?.content,
        )
    }

    /** F-0220-S2 -- a token: its words unless a deck in the match brought its picture. */
    @Test
    fun `a token keeps its words until a deck brings its picture`() {
        val bare = art().annotate(board(card("card:3", "Food Token", "You gain 3 life.", token = true)), alice)
        assertEquals("You gain 3 life.", at(bare, 0)["rulesText"]?.jsonPrimitive?.content)
        val pictured =
            art(withFood = true).annotate(
                board(card("card:3", "Food Token", "You gain 3 life.", token = true)),
                alice,
            )
        assertEquals(food, at(pictured, 0)["art"]?.jsonPrimitive?.content)
        assertFalse("rulesText" in at(pictured, 0), "a pictured token sends no words")
    }
}
