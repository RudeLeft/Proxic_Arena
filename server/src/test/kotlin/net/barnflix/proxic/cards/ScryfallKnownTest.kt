package net.barnflix.proxic.cards

import kotlin.test.Test
import kotlin.test.assertEquals

/** Spec 0268, Decision 145 -- the server reads the Scryfall words it knows from cards/scryfall-known.json. */
class ScryfallKnownTest {
    @Test
    fun `the catalogs kept and the card shapes' kinds come from the known file`() {
        assertEquals(
            listOf(
                "card-types",
                "artifact-types",
                "battle-types",
                "creature-types",
                "enchantment-types",
                "land-types",
                "planeswalker-types",
                "spell-types",
                "keyword-abilities",
                "keyword-actions",
                "ability-words",
            ),
            SCRYFALL_CATALOGS,
        )
        val kinds = listOf("normal", "art_series", "front_card", "token", "double_faced_token", "emblem", "station")
        assertEquals(listOf("card", "art", "art", "token", "token", "emblem", "card"), kinds.map(::contentKind))
    }
}
