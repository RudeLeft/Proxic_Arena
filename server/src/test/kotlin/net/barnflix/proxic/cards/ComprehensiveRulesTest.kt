package net.barnflix.proxic.cards

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

/** Spec 0268 -- the supertypes come from the Comprehensive Rules, and any doubt is a failure. */
class ComprehensiveRulesTest {
    private val page = CardFixtures.text("rules-page.html")
    private val rules = CardFixtures.text("rules.txt")

    @Test
    fun `the one TXT link on the rules page is found, its space encoded`() {
        assertEquals(
            "https://magic.wizards.com/downloads/MagicCompRules%2020260925.txt",
            ComprehensiveRules.txtLink(page, "https://magic.wizards.com/en/rules"),
        )
        val wizards = """<a href="https://media.wizards.com/2026/downloads/MagicCompRules 20260925.txt">TXT</a>"""
        assertEquals(
            "https://media.wizards.com/2026/downloads/MagicCompRules%2020260925.txt",
            ComprehensiveRules.txtLink(wizards, "https://magic.wizards.com/en/rules"),
        )
    }

    @Test
    fun `a link to anywhere else, or two TXT links, is not taken`() {
        val elsewhere = """<a href="https://example.com/MagicCompRules.txt">TXT</a>"""
        assertFailsWith<SourceFailed> { ComprehensiveRules.txtLink(elsewhere, "https://magic.wizards.com/en/rules") }
        val two =
            """<a href="https://media.wizards.com/a/MagicCompRules 1.txt">TXT</a>
               <a href="https://media.wizards.com/a/MagicCompRules 2.txt">TXT</a>"""
        assertFailsWith<SourceFailed> { ComprehensiveRules.txtLink(two, "https://magic.wizards.com/en/rules") }
    }

    @Test
    fun `the supertypes and the rules' date are read from rule 205_4a`() {
        assertEquals(
            Supertypes(listOf("basic", "legendary", "ongoing", "snow", "world"), "September 25, 2026"),
            ComprehensiveRules.supertypes(rules),
        )
    }

    @Test
    fun `rules with no list, or an odd word in it, give no supertypes`() {
        assertFailsWith<SourceFailed> {
            ComprehensiveRules.supertypes(
                rules.replace("The supertypes are", "They include"),
            )
        }
        assertFailsWith<SourceFailed> { ComprehensiveRules.supertypes(rules.replace("snow,", "snow (2026),")) }
        assertFailsWith<SourceFailed> {
            ComprehensiveRules.supertypes(
                rules.replace("205.4. Supertypes", "205.4. Other"),
            )
        }
    }
}
