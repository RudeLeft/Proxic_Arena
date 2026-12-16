package net.barnflix.proxic.deck

import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertTrue

/**
 * Spec 0215 (Phase 12 Decision 90) -- the optional sideboard, as the server
 * reads a deck: the `// Sideboard` section, the official set's rules (R1 up
 * to 15, R2 four copies across deck and sideboard, R3 a companion is one of
 * the 15), `/api/deck-rules`' sideboard object, and "Leave them out": a
 * sideboard nothing in the deck uses is dropped, never refused.
 */
class Sideboard0215Test {
    private fun parse(text: String): ParsedDeck = assertIs<DeckParseResult.Ok>(DeckListParser.parse(text)).deck

    private val burn =
        """
        // Burn
        56 Mountain [FRA:287]
        4 Burning Wish [JUD:83]
        // Sideboard
        1 Lava Axe [M19:150]
        2 Flame Slash [ROE:143]
        // Tokens
        1 Goblin [M10:1]
        """.trimIndent()

    @Test
    fun `F-0215-H the sideboard section is read apart from the deck and its tokens`() {
        val deck = parse(burn)
        assertEquals(60, deck.totalCards, "the sideboard never counts in the deck")
        assertEquals(listOf("Mountain", "Burning Wish"), deck.entries.map { it.name })
        assertEquals(listOf("Lava Axe", "Flame Slash"), deck.sideboard.map { it.name })
        assertEquals(3, deck.sideboardCards)
        assertTrue(deck.sideboard.all { it.sideboard })
        assertTrue(deck.entries.none { it.sideboard })
        assertEquals(listOf("Goblin"), deck.tokens.map { it.name })
        assertEquals(deck.entries + deck.sideboard, deck.allEntries)
        // Read back from storage: the same split.
        val stored = ParsedDeck.of(deck.allEntries)
        assertEquals(deck.entries, stored.entries)
        assertEquals(deck.sideboard, stored.sideboard)
    }

    @Test
    fun `F-0215-H the marker in any case, and a deck with no sideboard is unchanged`() {
        val deck = parse("60 Mountain\n// SIDEBOARD\n1 Lava Axe\n")
        assertEquals(listOf("Lava Axe"), deck.sideboard.map { it.name })
        val plain = parse("// Deck\n60 Mountain\n// a comment\n")
        assertTrue(plain.sideboard.isEmpty())
        assertEquals(60, plain.totalCards)
    }

    @Test
    fun `F-0215-I R1 a sideboard of 16 is too large, 15 is not`() {
        val fifteen = parse("60 Mountain\n// Sideboard\n4 Lava Axe\n4 Shock\n4 Opt\n3 Duress\n")
        assertTrue(OpenFormat.validate(fifteen).isEmpty(), OpenFormat.validate(fifteen).toString())
        val sixteen = parse("60 Mountain\n// Sideboard\n4 Lava Axe\n4 Shock\n4 Opt\n4 Duress\n")
        val violation = OpenFormat.validate(sixteen).single()
        assertEquals("SIDEBOARD_TOO_LARGE", violation.code)
        assertEquals("A sideboard can have at most 15 cards. This one has 16.", violation.detail)
    }

    @Test
    fun `F-0215-I R2 four copies across the deck and sideboard together, basics exempt`() {
        val five = parse("57 Mountain\n3 Shock\n// Sideboard\n2 Shock\n10 Mountain\n")
        val violation = OpenFormat.validate(five).single()
        assertEquals("TOO_MANY_COPIES", violation.code)
        assertEquals(
            "Open Format allows at most four copies of \"Shock\" in the deck and sideboard together. " +
                "This deck has three in the deck and two in the sideboard.",
            violation.detail,
        )
        assertEquals(2, violation.line, "the deck's own line")
        val four = parse("56 Mountain\n2 Shock\n2 Opt\n// Sideboard\n2 Shock\n")
        assertTrue(OpenFormat.validate(four).isEmpty())
        // The deck's own words are unchanged.
        val deckOnly = parse("55 Mountain\n5 Shock\n")
        assertEquals(
            "Open Format allows at most four copies of \"Shock\". This deck has five.",
            OpenFormat.validate(deckOnly).single().detail,
        )
    }

    @Test
    fun `F-0215-I R3 a companion counts as one of the 15`() {
        val deck = parse("60 Mountain\n// Sideboard\n1 Lurrus of the Dream-Den\n4 Lava Axe\n4 Shock\n4 Opt\n3 Duress\n")
        assertEquals("SIDEBOARD_TOO_LARGE", OpenFormat.validate(deck).single().code)
    }

    @Test
    fun `F-0215-J the sideboard's rules wait for the card checker, which may leave it out`() {
        val deck = parse("60 Mountain\n// Sideboard\n4 Lava Axe\n4 Shock\n4 Opt\n4 Duress\n")
        assertTrue(OpenFormat.certainViolations(deck).isEmpty(), "never refused before Forge reads the deck")
    }

    private fun answer(
        entry: DeckEntry,
        sideboard: String? = null,
    ) = CardResolution(
        name = entry.name,
        status = CardResolution.Status.RESOLVED,
        detail = null,
        requestedSet = entry.setCode,
        requestedNumber = entry.collectorNumber,
        sideboard = sideboard,
    )

    private fun answers(
        deck: ParsedDeck,
        uses: Map<String, String>,
    ): Map<String, CardResolution> = deck.allEntries.associate { it.resolutionKey to answer(it, uses[it.name]) }

    @Test
    fun `F-0215-K a sideboard is kept only when something in the deck uses it`() {
        val deck = parse(burn)
        assertFalse(sideboardUnused(deck, answers(deck, mapOf("Burning Wish" to "USES"))), "a wish uses it")
        assertTrue(sideboardUnused(deck, answers(deck, emptyMap())), "nothing uses it: left out")
        // A wish in the sideboard does not count: only the deck's own cards reach out.
        val wishAside = parse("60 Mountain\n// Sideboard\n1 Burning Wish\n")
        assertTrue(sideboardUnused(wishAside, answers(wishAside, mapOf("Burning Wish" to "USES"))))
        // A companion in the sideboard is used by being there.
        val lurrus = parse("60 Plains\n// Sideboard\n1 Lurrus of the Dream-Den\n1 Lava Axe\n")
        assertFalse(sideboardUnused(lurrus, answers(lurrus, mapOf("Lurrus of the Dream-Den" to "COMPANION"))))
        // A companion in the deck is no companion.
        val lurrusMain = parse("59 Plains\n1 Lurrus of the Dream-Den\n// Sideboard\n1 Lava Axe\n")
        assertTrue(sideboardUnused(lurrusMain, answers(lurrusMain, mapOf("Lurrus of the Dream-Den" to "COMPANION"))))
        // No sideboard: nothing to leave out, nothing said.
        val plain = parse("60 Mountain\n")
        assertFalse(sideboardUnused(plain, answers(plain, emptyMap())))
        assertEquals("Sideboard left out: nothing in this deck uses it.", SIDEBOARD_LEFT_OUT)
    }

    @Test
    fun `F-0215-L deck-rules sideboard is an object of the rules`() {
        val sideboard = DeckRules.formatPart()["sideboard"]!!.jsonObject
        assertEquals(15, sideboard["maxCards"]!!.jsonPrimitive.int)
        assertTrue(sideboard["copiesCountWithMain"]!!.jsonPrimitive.boolean)
        assertTrue(sideboard["companionCounts"]!!.jsonPrimitive.boolean)
        assertTrue(sideboard["onlyWhenUsed"]!!.jsonPrimitive.boolean)
        assertEquals("// Sideboard", sideboard["marker"]!!.jsonPrimitive.content)
        assertEquals(SIDEBOARD_LEFT_OUT, sideboard["leftOutNote"]!!.jsonPrimitive.content)
        assertEquals(4, DeckRules.POOL_REVISION, "the pool now carries each card's sideboard word")
    }
}
