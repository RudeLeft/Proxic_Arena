package net.barnflix.proxic.match.records

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlin.test.Test
import kotlin.test.assertEquals

/** A game for 3 or 4: whose damage it was when no source is named, and the life of the others. */
class GameNumbersForFourTest {
    private fun board(
        active: Int,
        lives: List<Int>,
        changes: String = "",
        battlefield: String = "",
    ) = Json
        .parseToJsonElement(
            """
            {"gameEpoch":0,"turn":9,"activeSeat":$active,
             "players":[${lives.mapIndexed { at, life -> """{"seat":${at + 1},"life":$life}""" }.joinToString(",")}],
             "life":{"key":"life:9","changes":[$changes]},
             "battlefield":[$battlefield]}
            """.trimIndent(),
        ).jsonObject

    private fun damage(
        to: Int,
        amount: Int,
        source: String = "",
    ) = """{"kind":"damage","player":$to,"amount":$amount$source}"""

    private fun GameNumbers.dealt() = rows().map { it.damageDealt }

    @Test
    fun `attackers at 2 players -- the damage is the attacking player's`() {
        val numbers = GameNumbers(1)
        numbers.board(1, board(3, listOf(35, 36, 40, 40), damage(1, 5) + "," + damage(2, 4)))
        assertEquals(listOf(0, 0, 9, 0), numbers.dealt())
    }

    @Test
    fun `a named source is its controller's on anybody's turn, and hurting yourself is nobody's`() {
        val numbers = GameNumbers(1)
        val bolt = """{"id":"card:7","seat":4,"types":"Instant"}"""
        val changes = damage(1, 3, ""","source":"card:7"""") + "," + damage(3, 1)
        numbers.board(1, board(3, listOf(37, 40, 39, 40), changes, bolt))
        assertEquals(listOf(0, 0, 0, 3), numbers.dealt())
    }

    @Test
    fun `the others' life is the lowest of them`() {
        val numbers = GameNumbers(1)
        numbers.board(1, board(1, listOf(12, 3, -11, 0)))
        assertEquals(listOf(-11, -11, 0, -11), numbers.rows().map { it.opponentLifeAtEnd })
    }
}
