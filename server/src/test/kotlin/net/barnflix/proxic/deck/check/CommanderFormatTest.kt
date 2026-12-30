package net.barnflix.proxic.deck.check

import net.barnflix.proxic.deck.DeckEntry
import net.barnflix.proxic.deck.ParsedDeck
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/** Commander's deck rules (CR 903.5): each refuses the deck that breaks it, in words, and a legal deck passes. */
class CommanderFormatTest {
    private fun card(
        name: String,
        type: String,
        colors: String = "",
        rules: String = "",
        power: Boolean = "Creature" in type,
        status: String? = "legal",
        cost: String = "",
        value: Int = 0,
    ) = CommanderCard(name, type, rules, rules.lowercase(), colors.toSet(), power, value, cost, setOfNotNull(status))

    private val cards =
        listOf(
            card("Raffine, Scheming Seer", "Legendary Creature — Sphinx Demon", "WUB", value = 3),
            card("Krenko, Mob Boss", "Legendary Creature — Goblin Warrior", "R"),
            card("Thrasios, Triton Hero", "Legendary Creature — Merfolk Wizard", "GU", "Partner (You can have two.)"),
            card(
                "Tymna the Weaver",
                "Legendary Creature — Human Cleric",
                "WB",
                "Lifelink\nPartner (You can have two.)",
            ),
            card(
                "Pir, Imaginative Rascal",
                "Legendary Creature — Human",
                "G",
                "Partner with Toothy, Imaginary Friend (When)",
            ),
            card(
                "Toothy, Imaginary Friend",
                "Legendary Creature — Illusion",
                "U",
                "Partner with Pir, Imaginative Rascal (When)",
            ),
            card("Abby", "Legendary Creature — Human", "W", "Partner—Survivors (Both)"),
            card("Ellie", "Legendary Creature — Human", "G", "Partner—Survivors (Both)"),
            card("April", "Legendary Creature — Human", "U", "Partner—Character select (Both)"),
            card("Wilson, Refined Grizzly", "Legendary Creature — Bear Warrior", "G", "Choose a Background (You can)"),
            card("Raised by Giants", "Legendary Enchantment — Background", "G"),
            card("The Tenth Doctor", "Legendary Creature — Time Lord Doctor", "UR"),
            card("Rose Tyler", "Legendary Creature — Human", "W", "Doctor's companion (You can)"),
            card("Parhelion II", "Legendary Artifact — Vehicle", "W", power = true),
            card("Hearthhull", "Legendary Artifact — Spacecraft", "BRG", power = true),
            card("Deep Space 9", "Legendary Artifact — Spacecraft"),
            card("Teferi, Temporal Archmage", "Legendary Planeswalker — Teferi", "U", "Teferi can be your commander."),
            card(
                "Grist",
                "Legendary Planeswalker — Grist",
                "BG",
                "As long as Grist isn't on the battlefield, it's a 1/1 Insect creature in addition to its other types.",
            ),
            card("Jace", "Legendary Planeswalker — Jace", "U"),
            card("Valki // Tibalt", "Legendary Creature — God // Legendary Planeswalker — Tibalt", "BR"),
            card("Akki // Tok-Tok", "Creature — Goblin // Legendary Creature — Goblin", "R"),
            card("Lurrus", "Legendary Creature — Cat Nightmare", "WB", COMPANION_OF_2),
            card("Mountain", "Basic Land — Mountain", "R"),
            card("Island", "Basic Land — Island", "U"),
            card(
                "Relentless Rats",
                "Creature — Rat",
                "B",
                "A deck can have any number of cards named Relentless Rats.",
            ),
            card("Seven Dwarves", "Creature — Dwarf", "R", "A deck can have up to seven cards named Seven Dwarves."),
            card("Sol Ring", "Artifact"),
            card("Lightning Bolt", "Instant", "R"),
            card("Fire // Ice", "Instant // Instant", "UR"),
            card("Black Lotus", "Artifact", status = "banned"),
            card("Cid", "Legendary Creature — Human", rules = "A deck can have any number of cards named Cid."),
            card("Piper", "Legendary Creature", rules = "If this is your commander, $CHOOSES\nPartner (Two)"),
            card(
                "Seluma",
                "Legendary Creature — Angel",
                "W",
                "Rulebreaker — A deck with this commander can have Angel cards of any color identity " +
                    "and any basic land cards.",
            ),
            card("Red Angel", "Creature — Angel", "R"),
            card(
                "Whtz",
                "Legendary Creature",
                "U",
                "Rulebreaker — A deck with this commander has no maximum deck size.",
            ),
            card("Lutri, the Spellchaser", "Legendary Creature — Elemental Otter", rules = "Companion — Each nonland"),
            card(
                "Yorion",
                "Legendary Creature",
                rules = "Companion — Your deck contains at least twenty cards more than",
            ),
            card("Chaos Goblin", "Creature — Goblin", status = "not_legal"),
            card("Preview Card", "Creature — Goblin", status = null),
        ).associateBy { it.name }

    private fun deck(
        commanders: List<String>,
        others: List<Pair<String, Int>>,
        sideboard: List<String> = emptyList(),
    ): ParsedDeck {
        var line = 0

        fun entry(
            name: String,
            quantity: Int = 1,
            side: Boolean = false,
            leads: Boolean = false,
        ) = DeckEntry(quantity, name, null, null, name, ++line, side, leads)
        return ParsedDeck(
            null,
            commanders.map { entry(it, leads = true) } + others.map { (name, n) -> entry(name, n) },
            sideboard = sideboard.map { entry(it, side = true) },
        )
    }

    private fun said(
        commanders: List<String>,
        vararg others: Pair<String, Int>,
        sideboard: List<String> = emptyList(),
    ) = CommanderFormat.validate(deck(commanders, others.toList(), sideboard), cards).map { it.detail }

    private val raffine = listOf("Raffine, Scheming Seer")

    @Test
    fun `a legal deck passes, with any number of basic lands and the cards that say so`() {
        assertEquals(emptyList(), said(raffine, "Island" to 98, "Sol Ring" to 1))
        assertEquals(emptyList(), said(raffine, "Relentless Rats" to 99))
        assertEquals(emptyList(), said(listOf("Krenko, Mob Boss"), "Seven Dwarves" to 7, "Mountain" to 92))
    }

    @Test
    fun `everything wrong with a deck is said at once`() {
        assertEquals(
            listOf(
                "A Commander deck has exactly 100 cards, its commander included. This one has 98.",
                "Sol Ring: 2 copies. Commander allows 1.",
                "Black Lotus is banned in Commander.",
                "Chaos Goblin is not legal in Commander.",
                "Arena doesn't know if Preview Card can be played in Commander.",
                "Arena doesn't know if Never Printed can be played in Commander.",
                "Lightning Bolt has red in it, which is not one of your commander's colors.",
            ),
            said(
                raffine,
                "Sol Ring" to 2,
                "Black Lotus" to 1,
                "Chaos Goblin" to 1,
                "Preview Card" to 1,
                "Never Printed" to 1,
                "Lightning Bolt" to 1,
                "Island" to 90,
            ),
        )
        assertEquals(
            listOf("Seven Dwarves: 8 copies. Commander allows 7."),
            said(
                listOf("Krenko, Mob Boss"),
                "Seven Dwarves" to 8,
                "Mountain" to 91,
            ),
        )
        assertEquals(
            listOf("Fire // Ice has blue and red in it, which are not your commanders' colors."),
            said(listOf("Abby", "Tymna the Weaver"), "Fire // Ice" to 1, "Sol Ring" to 1).filter { "Fire" in it },
        )
    }

    @Test
    fun `a card that is not listed is one copy only`() {
        assertTrue("Never Printed: 2 copies. Commander allows 1." in said(raffine, "Never Printed" to 2))
    }

    @Test
    fun `a deck needs a commander, and holds at most 2`() {
        assertEquals(listOf("Choose a commander for this deck."), said(emptyList(), "Island" to 100))
        assertEquals(
            listOf("A deck has 1 commander, or 2 that can lead together. This one has 3."),
            said(listOf("Thrasios, Triton Hero", "Tymna the Weaver", "Pir, Imaginative Rascal"), "Island" to 97),
        )
    }

    @Test
    fun `only a card that may lead is a commander`() {
        val leads =
            cards.values
                .filter { it.leads }
                .map { it.name }
                .toSet()
        val never =
            setOf("Raised by Giants", "Deep Space 9", "Jace", "Akki // Tok-Tok", "Sol Ring", "Mountain", "Chaos Goblin")
        assertTrue(leads.none { it in never }, "$leads")
        val may = listOf("Parhelion II", "Hearthhull", "Teferi, Temporal Archmage", "Grist", "Valki // Tibalt")
        assertTrue(leads.containsAll(may), "$leads")
        assertEquals(listOf("Jace can't be a commander."), said(listOf("Jace"), "Island" to 99))
        assertEquals(
            listOf("Raised by Giants can be a commander only beside one with Choose a Background."),
            said(listOf("Raised by Giants"), "Sol Ring" to 1).filter { "Giants" in it },
        )
    }

    @Test
    fun `2 commanders lead together only when their cards say so`() {
        val pairs =
            listOf(
                "Thrasios, Triton Hero" to "Tymna the Weaver",
                "Pir, Imaginative Rascal" to "Toothy, Imaginary Friend",
                "Abby" to "Ellie",
                "Raised by Giants" to "Wilson, Refined Grizzly",
                "Rose Tyler" to "The Tenth Doctor",
            )
        for ((one, two) in pairs) {
            assertTrue(cards.getValue(one).leadsWith(cards.getValue(two)), "$one and $two")
            assertTrue(cards.getValue(two).leadsWith(cards.getValue(one)), "$two and $one")
        }
        for ((one, two) in listOf(
            "Thrasios, Triton Hero" to "Pir, Imaginative Rascal",
            "Thrasios, Triton Hero" to "Abby",
            "Abby" to "April",
            "Raffine, Scheming Seer" to "Raised by Giants",
            "Rose Tyler" to "Krenko, Mob Boss",
        )) {
            assertFalse(cards.getValue(one).leadsWith(cards.getValue(two)), "$one and $two")
        }
        assertEquals(
            listOf("Krenko, Mob Boss and Thrasios, Triton Hero can't lead a deck together."),
            said(listOf("Krenko, Mob Boss", "Thrasios, Triton Hero"), "Island" to 98),
        )
    }

    @Test
    fun `a sideboard is 1 companion, inside the colors, or nothing`() {
        val partners = listOf("Thrasios, Triton Hero", "Tymna the Weaver")
        assertEquals(emptyList(), said(partners, "Relentless Rats" to 98, sideboard = listOf("Lurrus")))
        val none = "A Commander deck has no sideboard, except for 1 companion."
        assertEquals(listOf(none), said(raffine, "Island" to 99, sideboard = listOf("Sol Ring")))
        assertEquals(
            listOf("Lurrus has white and black in it, which are not your commander's colors."),
            said(listOf("Krenko, Mob Boss"), "Mountain" to 99, sideboard = listOf("Lurrus")),
        )
    }

    @Test
    fun `a companion's condition holds for the commander too`() {
        assertEquals(
            listOf("Lurrus can't be your companion: Raffine, Scheming Seer breaks its condition."),
            said(raffine, "Island" to 99, sideboard = listOf("Lurrus")),
        )
        assertEquals(
            listOf("Lutri, the Spellchaser can't be your companion: it is banned as one in Commander."),
            said(raffine, "Island" to 99, sideboard = listOf("Lutri, the Spellchaser")),
        )
        assertEquals(emptyList(), said(listOf("Lutri, the Spellchaser"), "Sol Ring" to 1).filter { "Lutri" in it })
        assertEquals(
            listOf("Yorion can't be your companion: your deck needs 120 cards."),
            said(raffine, "Island" to 99, sideboard = listOf("Yorion")),
        )
        assertEquals(emptyList(), said(listOf("Whtz"), "Island" to 119, sideboard = listOf("Yorion")))
    }

    @Test
    fun `each companion's own condition`() {
        fun breaks(
            condition: String,
            vararg deck: CommanderCard,
        ): List<String> {
            val companion = card("Pet", "Legendary Creature", rules = "Companion — $condition")
            val all = (deck.toList() + companion).associateBy { it.name }
            val lines = deck.mapIndexed { i, c -> DeckEntry(1, c.name, null, null, c.name, i + 1, false, false) }
            val pet = DeckEntry(1, "Pet", null, null, "Pet", 99, true, false)
            return CommanderCompanion.violations(pet, companion, lines, all).map { lines[it.line - 1].name }
        }
        val land = card("Land", "Basic Land — Island")
        val one = card("One", "Creature — Cat", cost = "{G}", value = 1)
        val two = card("Two", "Instant", cost = "{G}{G}", value = 2)
        val three = card("Three", "Artifact Creature — Golem", cost = "{3}", value = 3, rules = "Flying\nEquip {2}")
        val said =
            card("Said", "Enchantment", cost = "{2}{G}", value = 3, rules = "It has \"{T}: Draw a card.\" (0: No)")
        val all = arrayOf(land, one, two, three, said)
        assertEquals(listOf("Three", "Said"), breaks("Each permanent card has mana value 2 or less.", *all))
        assertEquals(listOf("One", "Two"), breaks("only cards with mana value 3 or greater and land cards.", *all))
        assertEquals(listOf("One", "Three", "Said"), breaks("only cards with even mana value.", *all))
        assertEquals(listOf("Two"), breaks("only cards with odd mana value and land cards.", *all))
        assertEquals(listOf("Two"), breaks("more than one of the same mana symbol in its mana cost.", *all))
        assertEquals(listOf("Three"), breaks("Each creature card in your starting deck is a Cat", *all))
        assertEquals(listOf("One", "Said"), breaks("Each permanent card has an activated ability.", *all))
        assertEquals(listOf("Two"), breaks("Each nonland card shares a card type.", *all))
        assertEquals(emptyList(), breaks("Each nonland card shares a card type.", land, one, three))
    }

    @Test
    fun `2 of one commander can't lead, even one a deck may have any number of`() {
        val twice = ParsedDeck(null, listOf(DeckEntry(2, "Cid", null, null, "Cid", 1, false, true)))
        assertTrue(
            CommanderFormat.validate(twice, cards).any { it.detail == "Cid and Cid can't lead a deck together." },
        )
    }

    @Test
    fun `a commander that brings a color or breaks the color rule`() {
        val piper = listOf("Piper", "Thrasios, Triton Hero")
        assertEquals(emptyList(), said(piper, "Island" to 97, "Lightning Bolt" to 1))
        assertEquals(
            listOf("Relentless Rats has black in it, which is not one of your commanders' colors."),
            said(piper, "Lightning Bolt" to 1, "Krenko, Mob Boss" to 1, "Island" to 95, "Relentless Rats" to 1),
        )
        assertEquals(
            listOf("Lightning Bolt has red in it, which is not one of your commander's colors."),
            said(listOf("Seluma"), "Red Angel" to 1, "Island" to 97, "Lightning Bolt" to 1),
        )
    }

    private companion object {
        const val COMPANION_OF_2 = "Companion — Each permanent card has mana value 2 or less.\nLifelink"
        const val CHOOSES = "choose a color before the game begins."
    }
}
