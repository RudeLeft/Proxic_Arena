package net.barnflix.proxic.deck.builder

import kotlin.test.Test
import kotlin.test.assertEquals

// Spec 0292 (Decision 169 Q7 A) -- where a card can be played, as its window says it.
class CardFormatsTest {
    private fun said(
        name: String,
        typeLine: String,
        rules: String,
        vararg legalities: String,
    ) = WhereItCanBePlayed.of(name, typeLine, rules, legalities.toList()).map {
        "${it.copies}: ${it.formats.joinToString(", ")}"
    }

    @Test
    fun `a card's formats stand under how many copies each allows`() {
        assertEquals(
            listOf(
                "Up to 4 copies: Legacy, Pauper",
                "Only 1 copy per deck, like every card there: Commander, Oathbreaker, Duel Commander",
                "Only 1 copy: too strong for 4: Vintage",
                "Can also be played in: Tarkir Dragonstorm Limited",
            ),
            said(
                "Brainstorm",
                "Instant",
                "draw three cards",
                """{"commander":"legal","duel":"legal","legacy":"legal","modern":"not_legal","oathbreaker":"legal",
                "pauper":"legal","standard":"banned","tlr":"legal","vintage":"restricted"}""",
            ),
        )
    }

    @Test
    fun `a card with its own number of copies says that number`() {
        val both = """{"commander":"legal","modern":"legal"}"""
        assertEquals(listOf("Any number of copies: Commander, Modern"), said("Island", "Basic Land — Island", "", both))
        assertEquals(
            listOf("Up to 7 copies: Commander, Modern"),
            said("Seven Dwarves", "Creature", "a deck can have up to seven cards named seven dwarves.", both),
        )
    }

    @Test
    fun `any printing that can be played counts, and a card for no format has nothing to say`() {
        assertEquals(
            listOf("Up to 4 copies: Modern"),
            said("Opt", "Instant", "", """{"modern":"not_legal"}""", """{"modern":"legal"}"""),
        )
        assertEquals(emptyList(), said("Opt", "Instant", "", """{"modern":"banned"}"""))
    }
}
