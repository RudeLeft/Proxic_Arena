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
 * Spec 0230 (Phase 12 Decision 100) -- a card half the game names by its
 * half (Stomp, Ice, a prepared spell) and a flipped Kamigawa card (Tok-Tok)
 * wear the picture of the whole printed card, which the deck filed under that
 * card's name: the worker sends it as `whole`. The server reads `whole` and
 * never sends it on. A transformed back face (no `whole`) still never wears
 * its front's picture (§7.59).
 */
class MatchArtHalves0230Test {
    private companion object {
        const val ICE_ON_STACK = """{"id":"stack:1","name":"Ice","owner":1,"controller":1,"whole":"Fire // Ice"}"""
    }

    private val alice = 1
    private val bob = 2
    private val giant = "b".repeat(64)
    private val fireIce = "f".repeat(64)
    private val akki = "a".repeat(64)
    private val delver = "d".repeat(64)
    private val giantCrop = "c".repeat(64)

    private fun art() =
        MatchArt(
            mapOf(
                alice to
                    mapOf(
                        "Bonecrusher Giant" to giant,
                        MatchArt.CROP + "bonecrusher giant" to giantCrop,
                        "Fire // Ice" to fireIce,
                        "${MatchArt.PRINTING}MH2/290|Fire // Ice" to fireIce,
                        "Akki Lavarunner" to akki,
                        "Delver of Secrets // Insectile Aberration" to delver,
                    ),
                bob to mapOf(),
            ),
        )

    private fun parse(text: String): JsonObject = Json.parseToJsonElement(text).jsonObject

    private fun board(
        zone: String,
        vararg cards: String,
    ): JsonObject =
        parse("""{"seat":1,"battlefield":[],"hand":[],"stack":[],"players":[],"$zone":[${cards.joinToString(",")}]}""")

    private fun card(
        name: String,
        whole: String?,
        extra: String = "",
    ) = """{"id":"card:1","seat":1,"owner":1,"name":"$name","known":true,"faceDown":false""" +
        (whole?.let { ""","whole":"$it"""" } ?: "") + extra + "}"

    private fun first(
        state: JsonObject,
        zone: String,
    ): JsonObject = state[zone]!!.jsonArray[0].jsonObject

    /** F-0230-S3 -- Stomp being cast and Ice on the stack wear the whole card's picture, to both seats. */
    @Test
    fun `a card half wears its whole card's picture`() {
        for (viewer in listOf(alice, bob)) {
            val pictures = art()
            val stomp = board("casting", card("Stomp", "Bonecrusher Giant"))
            val casting = first(pictures.annotate(stomp, viewer), "casting")
            assertEquals(giant, casting["art"]?.jsonPrimitive?.content, "$casting")
            assertEquals(giantCrop, casting["crop"]?.jsonPrimitive?.content, "the whole card's crop: $casting")
            assertFalse("whole" in casting, "never sent on: $casting")
            val stack =
                first(
                    pictures.annotate(
                        board("stack", ICE_ON_STACK),
                        viewer,
                    ),
                    "stack",
                )
            assertEquals(fireIce, stack["art"]?.jsonPrimitive?.content, "$stack")
            assertFalse("whole" in stack, "never sent on: $stack")
            assertTrue(pictures.mayFetch(viewer, giant) && pictures.mayFetch(viewer, fireIce), "shown, so fetchable")
        }
    }

    /** F-0230-S4 -- by its printing too: Ice of MH2/290 finds Fire // Ice's printing picture. */
    @Test
    fun `a half finds its whole card's printing`() {
        val seen =
            first(
                art().annotate(board("exile", card("Ice", "Fire // Ice", ""","printing":"MH2/290"""")), alice),
                "exile",
            )
        assertEquals(fireIce, seen["art"]?.jsonPrimitive?.content, "$seen")
    }

    /** F-0230-S4b -- Deck Builder sends a split card's one picture under its first half: Ice finds "Fire". */
    @Test
    fun `a split half finds the picture filed under the first half`() {
        val pictures = MatchArt(mapOf(alice to mapOf("Fire" to fireIce), bob to mapOf()))
        val stack =
            first(
                pictures.annotate(
                    board("stack", """{"id":"stack:1","name":"Ice","owner":1,"controller":1,"whole":"Fire // Ice"}"""),
                    bob,
                ),
                "stack",
            )
        assertEquals(fireIce, stack["art"]?.jsonPrimitive?.content, "$stack")
    }

    /** F-0230-S5 -- a flipped card: its own card's picture (the page turns it), `flipped` kept. */
    @Test
    fun `a flipped card wears its own card's picture`() {
        val seen =
            first(
                art().annotate(
                    board("battlefield", card("Tok-Tok, Volcano Born", "Akki Lavarunner", ""","flipped":true""")),
                    bob,
                ),
                "battlefield",
            )
        assertEquals(akki, seen["art"]?.jsonPrimitive?.content, "$seen")
        assertEquals(true, seen["flipped"]?.jsonPrimitive?.content?.toBoolean(), "$seen")
        assertFalse("whole" in seen, "$seen")
    }

    /** F-0230-S6 -- without `whole` nothing changes: a transformed back never wears its front's picture. */
    @Test
    fun `a back face without whole keeps no picture`() {
        val back = first(art().annotate(board("battlefield", card("Insectile Aberration", null)), alice), "battlefield")
        assertNull(back["art"], "§7.59: $back")
        val stomp = first(art().annotate(board("casting", card("Stomp", null)), alice), "casting")
        assertNull(stomp["art"], "no whole, no picture: $stomp")
    }

    /** F-0230-S7 -- a card this viewer may not identify carries nothing, `whole` included (§6.124). */
    @Test
    fun `an unknown card gets nothing`() {
        val hidden =
            first(
                art().annotate(
                    board("battlefield", """{"id":"card:1","seat":1,"owner":1,"name":"Face-down","known":false}"""),
                    bob,
                ),
                "battlefield",
            )
        assertNull(hidden["art"])
        assertFalse(art().mayFetch(bob, giant))
    }

    /** F-0230-S8 -- a prepared spell's copy (a token copy) wears its creature's picture before any token's. */
    @Test
    fun `a prepared spell wears its creature's picture`() {
        val seen =
            first(
                art().annotate(
                    board("exile", card("Stomp", "Bonecrusher Giant", ""","token":true""")),
                    alice,
                ),
                "exile",
            )
        assertEquals(giant, seen["art"]?.jsonPrimitive?.content, "$seen")
    }
}
