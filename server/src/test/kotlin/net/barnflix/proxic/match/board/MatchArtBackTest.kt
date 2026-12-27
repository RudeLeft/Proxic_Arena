package net.barnflix.proxic.match.board

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * Spec 0187 (Phase 12 Standard 6 item 6, Decision 49 D8) -- the close-up's
 * Turn over: a card with two faces carries its other face's own picture as
 * `backArt`, either way up, and being shown it authorises it for that viewer
 * only. A face the deck brought no picture for gets none (never the front's),
 * and a card of one face, or a Room, none at all.
 */
class MatchArtBackTest {
    private val alice = 1
    private val bob = 2
    private val front = "a".repeat(64)
    private val back = "d".repeat(64)
    private val delver = "b".repeat(64)

    private val art =
        MatchArt(
            mapOf(
                alice to
                    mapOf(
                        "Reckless Stormseeker // Storm-Charged Slasher" to front,
                        "${MatchArt.PRINTING}MID/157|Reckless Stormseeker // Storm-Charged Slasher" to front,
                        "${MatchArt.FACE}storm-charged slasher" to back,
                        "Delver of Secrets // Insectile Aberration" to delver,
                    ),
            ),
        )

    private fun entry(
        name: String,
        extra: String,
    ) = """{"id":"card:1","seat":1,"owner":1,"name":"$name","known":true,"printing":"MID/157"$extra}"""

    private fun backOf(entry: String): String? {
        val state: JsonObject =
            art.annotate(
                Json.parseToJsonElement("""{"seat":1,"battlefield":[$entry],"hand":[],"players":[]}""").jsonObject,
                alice,
            )
        return state["battlefield"]!!
            .jsonArray[0]
            .jsonObject["backArt"]
            ?.jsonPrimitive
            ?.content
    }

    private val stormseeker = ""","faces":["Reckless Stormseeker","Storm-Charged Slasher"]"""

    @Test
    fun `the front up carries the back's own picture, and only its viewer may fetch it`() {
        assertEquals(back, backOf(entry("Reckless Stormseeker", stormseeker)))
        assertTrue(art.mayFetch(alice, back))
        assertEquals(false, art.mayFetch(bob, back), "Bob was never shown it")
    }

    @Test
    fun `turned over it carries the front's picture`() {
        assertEquals(front, backOf(entry("Storm-Charged Slasher", stormseeker)))
    }

    @Test
    fun `a face the deck brought no picture for, one face, or a Room carry none`() {
        assertNull(
            backOf(
                """{"id":"card:2","seat":1,"name":"Delver of Secrets","known":true,""" +
                    """"faces":["Delver of Secrets","Insectile Aberration"]}""",
            ),
        )
        assertNull(backOf(entry("Reckless Stormseeker", "")))
        assertNull(backOf(entry("Reckless Stormseeker", "$stormseeker,\"locked\":[\"Storm-Charged Slasher\"]")))
    }
}
