package net.barnflix.proxic.match.board

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

/**
 * Spec 0220 (Phase 12 Decision 95 S4 A) -- the worker sends a card's rules
 * text (`rulesText`). Spec 0230 (Phase 12 Decision 100) replaced 0220's drop:
 * the server keeps the words on every card, pictured or not, so the page can
 * show them where a picture fails to load (and, as before, where there is none).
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

    /** F-0230-S1 (was F-0220-S1) -- a card with a picture keeps its words, as one without does. */
    @Test
    fun `every card keeps its rules text, pictured or not`() {
        val seen =
            art().annotate(
                board(
                    card("card:1", "Llanowar Elves", "{T}: Add {G}."),
                    card("card:2", "Fire Imp", "When Fire Imp enters, it deals 2 damage to target creature."),
                ),
                alice,
            )
        assertEquals(elves, at(seen, 0)["art"]?.jsonPrimitive?.content)
        assertEquals(
            "{T}: Add {G}.",
            at(seen, 0)["rulesText"]?.jsonPrimitive?.content,
            "kept for when the picture fails to load",
        )
        assertNull(at(seen, 1)["art"])
        assertEquals(
            "When Fire Imp enters, it deals 2 damage to target creature.",
            at(seen, 1)["rulesText"]?.jsonPrimitive?.content,
        )
    }

    /** F-0230-S2 (was F-0220-S2) -- a token keeps its words with or without a picture. */
    @Test
    fun `a token keeps its words with or without its picture`() {
        val bare = art().annotate(board(card("card:3", "Food Token", "You gain 3 life.", token = true)), alice)
        assertEquals("You gain 3 life.", at(bare, 0)["rulesText"]?.jsonPrimitive?.content)
        val pictured =
            art(withFood = true).annotate(
                board(card("card:3", "Food Token", "You gain 3 life.", token = true)),
                alice,
            )
        assertEquals(food, at(pictured, 0)["art"]?.jsonPrimitive?.content)
        assertEquals("You gain 3 life.", at(pictured, 0)["rulesText"]?.jsonPrimitive?.content)
    }
}
