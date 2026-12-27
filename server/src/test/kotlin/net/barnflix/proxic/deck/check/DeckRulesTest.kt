package net.barnflix.proxic.deck.check

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.io.File
import java.nio.file.Files
import java.util.concurrent.TimeUnit
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Spec 0021 — the deck rules: read once per Forge, from the worker. */
class DeckRulesTest {
    private val pool =
        Json
            .parseToJsonElement(
                """{"type":"CARD_POOL","cards":[{"name":"Lightning Bolt","faces":["Lightning Bolt"],""" +
                    """"printings":["M10 146"]}],"editions":[],"setCodes":{"M10":"M10"}}""",
            ).jsonObject

    private fun folder(): File = Files.createTempDirectory("deck-rules").toFile().also { it.deleteOnExit() }

    private fun printings(document: DeckRules.Document) =
        document.cards.map { it.jsonObject["printings"]!!.jsonArray.map { p -> p.jsonPrimitive.content } }

    /** Browsers keep the search file by this version, so it must change with whatever the file or the check reads. */
    @Test
    fun `changing Forge or a format rule changes the version, and nothing else does`() {
        val document = DeckRules(folder(), { pool }, forgeCommit = "aaaa").document()!!
        assertEquals(listOf(listOf("M10 146")), printings(document))
        assertEquals("M10", document.setCodes["M10"]!!.jsonPrimitive.content)
        assertEquals(document.version, DeckRules(folder(), { pool }, forgeCommit = "aaaa").document()!!.version)
        assertNotEquals(document.version, DeckRules(folder(), { pool }, forgeCommit = "bbbb").document()!!.version)
        val other = DeckRules(folder(), { pool }, forgeCommit = "aaaa", format = "61 cards").document()!!
        assertNotEquals(document.version, other.version)
    }

    /** What the version is made of: every number and name of Open Format's rules. */
    @Test
    fun `the version reads all of Open Format's rules`() {
        val rules = DeckRules.OPEN_FORMAT.lines()
        assertEquals(
            listOf("60", "100", "4", "15", "{CONTRAPTIONS=15, ATTRACTIONS=10}", "1", "${OpenFormat.BASIC_LAND_NAMES}"),
            rules,
        )
    }

    @Test
    fun `the worker is asked once per Forge, and a restart reads the kept pool`() {
        val root = folder()
        var asked = 0
        val counting = {
            asked++
            pool
        }
        val first = DeckRules(root, counting, forgeCommit = "cccc")
        first.document()
        first.document()
        assertEquals(1, asked, "F-0021-D: the second request is served from memory")

        val restarted = DeckRules(root, counting, forgeCommit = "cccc")
        val again = restarted.document()!!
        assertEquals(1, asked, "a restart reads the kept file, not a worker")
        assertEquals(first.document()!!.version, again.version)
        assertEquals(first.document()!!.cards, again.cards)

        DeckRules(root, counting, forgeCommit = "dddd").document()
        assertEquals(2, asked, "a new Forge commit is asked again")
    }

    /**
     * Specs 0023 and 0024 (F-0023-E, F-0024-E) — neither changes the Forge
     * commit, so the pool revision is what makes a server holding the
     * revision-2 pool ask its worker again: the kept file is not read.
     */
    @Test
    fun `a pool kept by revision 2 is asked again`() {
        val root = folder()
        File(root, "deck-rules").mkdirs()
        File(root, "deck-rules/pool-r2-ffff.json").writeText(
            """{"cards":[{"name":"Lightning Bolt","faces":["Lightning Bolt"],"printings":["SLZ 184"]}],""" +
                """"editions":[],"setCodes":{}}""",
        )
        var asked = 0
        val document =
            DeckRules(root, {
                asked++
                pool
            }, forgeCommit = "ffff").document()!!
        // Spec 0218: revision 5 (sticker cards in the pool); revision 2 is still never served.
        assertEquals(5, DeckRules.POOL_REVISION)
        assertEquals(1, asked, "the revision-2 pool is not served")
        assertEquals(listOf(listOf("M10 146")), printings(document))
        assertTrue(File(root, "deck-rules/pool-r${DeckRules.POOL_REVISION}-ffff.json").isFile)
    }

    @Test
    fun `a worker that gave no pool is not asked again for a minute`() {
        var asked = 0
        var now = 0L
        var answer: JsonObject? = null
        val rules =
            DeckRules(
                folder(),
                {
                    asked++
                    answer
                },
                forgeCommit = "abab",
                nanoTime = { now },
            )
        repeat(3) { assertNull(rules.document()) }
        assertEquals(1, asked, "the ones after the first are told at once")
        now = TimeUnit.MINUTES.toNanos(1)
        answer = pool
        assertEquals(listOf(listOf("M10 146")), printings(rules.document()!!))
        assertEquals(2, asked)
    }

    @Test
    fun `rules wanted at once come from the kept pool, and never wait for the worker`() {
        val root = folder()
        var asked = 0
        val rules =
            DeckRules(root, {
                asked++
                pool
            }, forgeCommit = "abab")
        assertNull(rules.ready())
        assertEquals(0, asked)

        val version = rules.document()!!.version
        assertEquals(version, rules.ready()!!.version)
        val restarted = DeckRules(root, { error("the worker was asked") }, forgeCommit = "abab")
        assertEquals(version, restarted.ready()!!.version)
    }

    @Test
    fun `no worker means no document, and nothing half-written is kept`() {
        val root = folder()
        assertNull(DeckRules(root, { null }, forgeCommit = "eeee").document())
        val partial = Json.parseToJsonElement("""{"type":"CARD_POOL","cards":[]}""").jsonObject
        assertNull(DeckRules(root, { partial }, forgeCommit = "eeee").document())
        assertTrue(File(root, "deck-rules").listFiles().orEmpty().none { it.name.startsWith("pool-") })
    }
}
