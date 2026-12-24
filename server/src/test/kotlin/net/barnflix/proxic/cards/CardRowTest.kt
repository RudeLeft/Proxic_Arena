package net.barnflix.proxic.cards

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.jsonObject
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertTrue

/**
 * Spec 0268 (P13-01) -- every worked-out search field, for every printing in
 * the test file, equals what the Windows Deck Builder's own importer worked
 * out from the same card (expected-derived.json.gz).
 */
class CardRowTest {
    /** Each field the Windows importer worked out, by its column name there. */
    private val fields: Map<String, (CardRow) -> Any?> =
        mapOf(
            "name_search" to { it.nameSearch },
            "oracle_text_search" to { it.oracleTextSearch },
            "type_line" to { it.typeLine },
            "content_kind" to { it.contentKind },
            "colors" to { it.colors },
            "color_identity" to { it.colorIdentity },
            "produced_mana" to { it.producedMana },
            "colors_mask" to { it.colorsMask },
            "identity_mask" to { it.identityMask },
            "produced_mask" to { it.producedMask },
            "trait_flags" to { it.traitFlags },
            "pips_w" to { it.pips[0] },
            "pips_u" to { it.pips[1] },
            "pips_b" to { it.pips[2] },
            "pips_r" to { it.pips[3] },
            "pips_g" to { it.pips[4] },
            "pips_c" to { it.pips[5] },
            "back_mana_cost" to { it.backManaCost },
            "back_power" to { it.backPower },
            "back_toughness" to { it.backToughness },
            "back_loyalty" to { it.backLoyalty },
            "back_defense" to { it.backDefense },
            "back_colors" to { it.backColors },
            "back_colors_mask" to { it.backColorsMask },
            "mana_cost" to { it.manaCost },
            "oracle_text" to { it.oracleText },
            "artist" to { it.artist },
            "color_indicator" to { it.colorIndicator },
            "paper" to { if (it.paper) 1 else 0 },
            "games" to { it.games },
            "power" to { it.power },
            "toughness" to { it.toughness },
        )

    private fun expectedValue(value: kotlinx.serialization.json.JsonElement): Any? {
        val p = value as? JsonPrimitive ?: return value.toString()
        if (p is kotlinx.serialization.json.JsonNull) return null
        return if (p.isString) p.content else p.booleanOrNull ?: p.content.toInt()
    }

    @Test
    fun `every search field matches the Windows Deck Builder's importer, printing by printing`() {
        val expected = CardFixtures.expectedRows
        assertEquals(CardFixtures.cards.size, expected.size)
        val wrong = mutableListOf<String>()
        for (card in CardFixtures.cards) {
            val row = CardRow.from(card)
            val want = expected.getValue(row.id.toString())
            for ((key, value) in want) {
                if (key == "id" || key == "universes_beyond") continue
                val ours = fields.getValue(key)(row)
                if (ours != expectedValue(value)) wrong += "${row.name} ${row.id} $key: ours <$ours> theirs <$value>"
            }
        }
        assertTrue(wrong.isEmpty(), "${wrong.size} differences, first: ${wrong.take(15).joinToString("\n")}")
    }

    @Test
    fun `the kinds are counted as the Windows Deck Builder counts them`() {
        val kinds = CardFixtures.cards.groupingBy { CardRow.from(it).contentKind }.eachCount()
        assertEquals(CardFixtures.expectedCounts, kinds)
    }

    @Test
    fun `names fold as any keyboard types them`() {
        assertEquals("eowyn, lady of rohan", foldSearchText("Éowyn, Lady of Rohan"))
        assertEquals("aether vial", foldSearchText("Æther Vial"))
        assertEquals("lim-dul's vault", foldSearchText("Lim-Dûl's Vault"))
    }

    /** A real two-faced card: the faces hold the text, cost and picture, the card itself none. */
    @Test
    fun `a transforming card is read from its faces, and its back face kept beside the front`() {
        val delver =
            Json
                .parseToJsonElement(
                    """
                    {"id":"11bf83bb-c95b-4b4f-9a56-ce7a1816307a","name":"Delver of Secrets // Insectile Aberration",
                     "lang":"en","layout":"transform","set":"isd","collector_number":"51","cmc":1.0,
                     "type_line":"Creature — Human Wizard // Creature — Human Insect","color_identity":["U"],
                     "games":["paper","mtgo"],"keywords":["Flying","Transform"],"legalities":{"legacy":"legal"},
                     "card_faces":[
                      {"name":"Delver of Secrets","mana_cost":"{U}","type_line":"Creature — Human Wizard",
                       "oracle_text":"At the beginning of your upkeep, look at the top card of your library.",
                       "colors":["U"],"power":"1","toughness":"1","image_uris":{"png":"https://cards.scryfall.io/png/front/d.png"}},
                      {"name":"Insectile Aberration","mana_cost":"","type_line":"Creature — Human Insect",
                       "oracle_text":"Flying","colors":["U"],"color_indicator":["U"],"power":"3","toughness":"2",
                       "image_uris":{"png":"https://cards.scryfall.io/png/back/d.png"}}]}
                    """.trimIndent(),
                ).jsonObject
        val row = CardRow.from(delver)
        assertEquals("{U}", row.manaCost)
        assertEquals("1" to "1", row.power to row.toughness)
        assertEquals("3" to "2", row.backPower to row.backToughness)
        assertEquals("U", row.backColors)
        assertEquals("https://cards.scryfall.io/png/front/d.png", row.imagePng)
        assertEquals(
            "at the beginning of your upkeep look at the top card of your library ¶ flying",
            row.oracleTextSearch,
        )
        // Two faces, power above toughness on the back, a colour indicator on the back.
        assertEquals(TRAIT_MULTI_FACED or TRAIT_TOP_HEAVY or TRAIT_COLOR_INDICATOR, row.traitFlags)
    }

    @Test
    fun `a printing with no id, name, set, number or language is refused`() {
        val card = CardFixtures.cards.first()
        for (key in listOf("id", "name", "set", "collector_number", "lang")) {
            assertFailsWith<BadCardRecord>(key) { CardRow.from(JsonObject(card - key)) }
        }
    }
}
