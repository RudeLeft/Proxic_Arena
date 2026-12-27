package net.barnflix.proxic.deck.builder

import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals

/** Spec 0298 (F-0298-G) -- the 8 formats the deck's check learned, and its agreement with the card's window. */
class FormatCheckTest {
    private fun row(
        name: String,
        typeLine: String,
        format: String,
    ) = CheckRow(
        id = UUID.randomUUID(),
        name = name,
        manaCost = "",
        cmc = 0.0,
        typeLine = typeLine,
        layout = "normal",
        foldedRules = "",
        keywords = "[]",
        relatedParts = "[]",
        contentKind = "card",
        setCode = "tst",
        number = "1",
        english = true,
        paper = true,
        released = null,
        hasPicture = true,
        oracleId = null,
        legalities = """{"$format":"legal"}""",
        gameChanger = false,
    )

    /** Any number of basic lands, [copies] of one other card, and a sideboard. */
    private fun problems(
        format: String,
        main: Int,
        side: Int = 0,
        copies: Int = 1,
    ): List<String> {
        fun line(
            name: String,
            typeLine: String,
            quantity: Int,
            sideboard: Boolean = false,
        ) = FormatLine(name, quantity, sideboard, row(name, typeLine, format))
        val lines =
            listOf(
                line("Opt", "Instant", copies),
                line("Island", "Basic Land — Island", main - copies),
                line("Island", "Basic Land — Island", side, true),
            )
        return FormatCheck.of(format, lines.filter { it.quantity > 0 }).problems
    }

    @Test
    fun `Premodern, Old School, Penny Dreadful and Future Standard - at least 60, 4 copies, a sideboard of 15`() {
        val names =
            mapOf(
                "premodern" to "Premodern",
                "oldschool" to "Old School",
                "penny" to "Penny Dreadful",
                "future" to "Future Standard",
            )
        for ((key, name) in names) {
            assertEquals(emptyList(), problems(key, 60, side = 15, copies = 4), name)
            assertEquals(emptyList(), problems(key, 75), name)
            assertEquals(
                listOf(
                    "The deck has 59 cards. $name needs at least 60.",
                    "The sideboard has 16 cards. $name allows 15.",
                    "Opt: 5 copies. $name allows 4.",
                ),
                problems(key, 59, side = 16, copies = 5),
            )
        }
    }

    @Test
    fun `Gladiator - at least 100, one copy, no sideboard, no commander`() {
        assertEquals(emptyList(), problems("gladiator", 100))
        assertEquals(emptyList(), problems("gladiator", 130))
        assertEquals(
            listOf(
                "The deck has 99 cards. Gladiator needs at least 100.",
                "The sideboard has 1 card. Gladiator has no sideboard.",
                "Opt: 2 copies. Gladiator allows 1.",
            ),
            problems("gladiator", 99, side = 1, copies = 2),
        )
    }

    @Test
    fun `Pauper Commander, PreDH and Standard Brawl - an exact size with the commander, one copy, no sideboard`() {
        val sizes =
            mapOf(
                "paupercommander" to ("Pauper Commander" to 100),
                "predh" to ("PreDH" to 100),
                "standardbrawl" to ("Standard Brawl" to 60),
            )
        for ((key, format) in sizes) {
            val (name, size) = format
            assertEquals(emptyList(), problems(key, size), name)
            assertEquals(
                listOf(
                    "The deck has ${size + 1} cards. $name needs exactly $size, your commander included.",
                    "The sideboard has 1 card. $name has no sideboard.",
                    "Opt: 2 copies. $name allows 1.",
                ),
                problems(key, size + 1, side = 1, copies = 2),
            )
        }
    }

    @Test
    fun `the card's window and the deck's check allow the same copies in every format`() {
        assertEquals(22, FormatCheck.RULES.size)
        for (format in FormatCheck.RULES.keys + "tlr") {
            val window = WhereItCanBePlayed.of("Opt", "Instant", "", listOf("""{"$format":"legal"}""")).single().copies
            val allowed = (1..5).filter { n -> problems(format, 100, copies = n).none { "copies" in it } }.max()
            val expected =
                when (allowed) {
                    1 -> "Only 1 copy per deck, like every card there"
                    4 -> "Up to 4 copies"
                    else -> "Can also be played in"
                }
            assertEquals(expected, window, format)
        }
    }
}
