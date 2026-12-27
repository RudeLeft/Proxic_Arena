package net.barnflix.proxic.match.board

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * Spec 0207 (Phase 12 Decision 75, Arena's half) -- a specialized card wears
 * its own picture when the deck brought it. The Deck Builder sends a
 * Specialize card's five faces as pictures no deck line names
 * (`real_cards/Skanos, White Dragon Vassal [HBG].webp`), which the import keeps
 * by the face's name, lowercase (`deck_face_art`, PHASE_07 §7.59, as a back
 * face). Arena needs no change: the table and the report window look a card
 * up by its printing (filed under the FRONT face's name, so it never matches a
 * specialized face), then its name, then `face:<name>`; a face the deck did
 * not bring has no picture, never the front's.
 */
class MatchArtSpecialized0207Test {
    private val alice = 1
    private val bob = 2
    private val front = "a".repeat(64)
    private val white = "b".repeat(64)
    private val blue = "c".repeat(64)

    private fun art(withFaces: Boolean) =
        MatchArt(
            mapOf(
                alice to
                    buildMap {
                        put("Skanos, Dragon Vassal", front)
                        put("${MatchArt.PRINTING}HBG/18|Skanos, Dragon Vassal", front)
                        if (withFaces) {
                            put("${MatchArt.FACE}skanos, white dragon vassal", white)
                            put("${MatchArt.FACE}skanos, blue dragon vassal", blue)
                        }
                    },
            ),
        )

    /** The worker's card: Skanos's printing (the front's, HBG 18) whatever face is up. */
    private fun skanos(name: String) =
        """{"id":"card:7","seat":1,"owner":1,"name":"$name","known":true,"printing":"HBG/18"}"""

    private fun table(
        art: MatchArt,
        name: String,
        viewer: Int,
    ): String? {
        val state: JsonObject =
            art.annotate(
                Json
                    .parseToJsonElement(
                        """{"seat":$viewer,"battlefield":[${skanos(name)}],"hand":[],"players":[]}""",
                    ).jsonObject,
                viewer,
            )
        return state["battlefield"]!!
            .jsonArray[0]
            .jsonObject["art"]
            ?.jsonPrimitive
            ?.content
    }

    @Test
    fun `F-0207-G a specialized face wears its own picture, never the front's`() {
        val art = art(withFaces = true)
        assertEquals(front, table(art, "Skanos, Dragon Vassal", alice), "the front, by its printing")
        assertEquals(white, table(art, "Skanos, White Dragon Vassal", alice), "white: its own picture")
        assertEquals(blue, table(art, "Skanos, Blue Dragon Vassal", bob), "blue, on Bob's table too")
        assertTrue(art.mayFetch(bob, blue), "shown to Bob, so Bob may fetch it")
        assertFalse(art.mayFetch(bob, white), "never shown to Bob")
    }

    @Test
    fun `F-0207-G a face the deck did not bring has no picture`() {
        val art = art(withFaces = false)
        assertNull(table(art, "Skanos, White Dragon Vassal", alice), "a deck sent before: the name tile")
        assertNull(table(art, "Skanos, Red Dragon Vassal", alice))
    }

    @Test
    fun `F-0207-G the other player's report window shows the new face's picture`() {
        val art = art(withFaces = true)
        val reveal =
            """{"key":"reveal:4","stamp":4,"by":1,"source":"Skanos, Dragon Vassal",""" +
                """"said":"Skanos, Dragon Vassal specialized into Skanos, White Dragon Vassal.",""" +
                """"cards":[{"id":"revealed:4:0","seat":1,"owner":1,"name":"Skanos, White Dragon Vassal",""" +
                """"known":true,"printing":"HBG/18"}],"marks":[{"kind":"color","color":"white"}]}"""
        val board = """{"seat":2,"battlefield":[],"hand":[],"players":[],"reveal":$reveal}"""
        val state = art.annotate(Json.parseToJsonElement(board).jsonObject, bob)
        val shown = state["reveal"]!!.jsonObject
        assertEquals(
            white,
            shown["cards"]!!
                .jsonArray[0]
                .jsonObject["art"]!!
                .jsonPrimitive.content,
        )
        val plate =
            shown["marks"]!!
                .jsonArray[0]
                .jsonObject["color"]!!
                .jsonPrimitive.content
        assertEquals("white", plate, "the plate kept")
        assertTrue(art.mayFetch(bob, white))
    }
}
