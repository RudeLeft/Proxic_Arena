package net.barnflix.proxic.match.board

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

/**
 * Spec 0218 (Phase 12 Decision 92) -- a card a name sticker renamed
 * ("Minotaur Goblin") keeps its picture: the worker sends the name it was
 * printed with (`printedName`) and the table looks the picture up by it,
 * by printing first as always. A card the viewer may not identify carries
 * no picture, renamed or not.
 */
class MatchArtSticker0218Test {
    private val goblin = "d".repeat(64)

    private val art =
        MatchArt(
            mapOf(
                1 to
                    mapOf(
                        "_____ Goblin" to goblin,
                        "${MatchArt.PRINTING}UNF/107|_____ Goblin" to goblin,
                    ),
            ),
        )

    private fun table(card: String): String? =
        art
            .annotate(
                Json.parseToJsonElement("""{"seat":2,"battlefield":[$card],"hand":[],"players":[]}""").jsonObject,
                2,
            )["battlefield"]!!
            .jsonArray[0]
            .jsonObject["art"]
            ?.jsonPrimitive
            ?.content

    @Test
    fun `F-0218-H a renamed card wears the picture of its printed name`() {
        val renamed =
            """{"id":"card:7","seat":1,"owner":1,"name":"Minotaur Goblin","printedName":"_____ Goblin",""" +
                """"known":true,"printing":"UNF/107"}"""
        assertEquals(goblin, table(renamed), "by its printing, under its printed name")
        val noPrinting =
            """{"id":"card:7","seat":1,"owner":1,"name":"Minotaur Goblin",""" +
                """"printedName":"_____ Goblin","known":true}"""
        assertEquals(goblin, table(noPrinting), "by its printed name")
        val hidden =
            """{"id":"card:7","seat":1,"owner":1,"name":"Face-down",""" +
                """"printedName":"_____ Goblin","known":false}"""
        assertNull(table(hidden), "a card the viewer may not identify wears nothing")
    }
}
