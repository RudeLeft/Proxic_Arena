package net.barnflix.proxic.match.board

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.cards.CardFixtures
import net.barnflix.proxic.cards.CardListStore
import net.barnflix.proxic.cards.CardRow
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** What no deck has a picture of wears Arena's own copy of the real card (the test card list). */
class CommonPicturesTest {
    private lateinit var database: FreshDatabase
    private lateinit var common: CommonPictures

    @BeforeTest
    fun start() {
        database = TestPostgres.fresh()
        val source = database.dataSource()
        CardListStore(source).load(1, CardFixtures.cards.map(CardRow::from).asSequence())
        source.connection.use { c ->
            c.createStatement().use { it.execute("UPDATE card_list_state SET live_slot = 1") }
            c.createStatement().use { it.execute(COPIED) }
            common = c.commonPictures()
        }
    }

    @AfterTest
    fun stop() {
        database.stop()
    }

    @Test
    fun `a token wears the picture of its color, then of its size`() {
        val white = seen(token("Spirit Token", "W", "1", "1"))
        val both = seen(token("Spirit Token", "WB", "1", "1"))
        assertEquals("Spirit W 1/1", what(white))
        assertEquals("Spirit BW 1/1", what(both))
        assertEquals(
            "Treasure  ",
            what(seen("""{"id":"card:1","seat":1,"name":"Treasure Token","known":true,"token":true}""")),
        )
    }

    @Test
    fun `the monarch, the initiative and a dungeon wear their cards on the stack`() {
        for (name in listOf("The Monarch", "The Initiative", "Undercity")) {
            val stack = """{"stack":[{"id":"stack:1","name":"$name","owner":1,"controller":1}]}"""
            val art = MatchArt(emptyMap(), common)
            val item = art.annotate(parsed(stack), 2)["stack"]!!.jsonArray[0].jsonObject
            assertEquals(name, common.marker(name)!!.name)
            assertEquals(common.marker(name)!!.full, item.art())
            assertTrue(art.mayFetch(2, item.art()!!), "shown to both players")
        }
        assertFalse(common.marker("The Initiative")!!.full == common.marker("Undercity")!!.full, "one card's two sides")
    }

    @Test
    fun `a deck's own picture is worn first`() {
        val mine = "d".repeat(64)
        val art = MatchArt(mapOf(1 to mapOf("${MatchArt.TOKEN}spirit" to mine)), common)
        assertEquals(mine, seen(token("Spirit Token", "W", "1", "1"), art).art())
    }

    @Test
    fun `a card never wears a token's picture, nor a token a marker's`() {
        assertNull(seen("""{"id":"card:1","seat":1,"owner":1,"name":"Spirit","known":true}""").art())
        assertNull(seen(token("The Monarch", "", "1", "1")).art())
        assertNull(seen("""{"id":"card:1","seat":1,"name":"Spirit Token","known":false,"token":true}""").art())
    }

    private fun parsed(json: String) = Json.parseToJsonElement(json).jsonObject

    private fun token(
        name: String,
        colors: String,
        power: String,
        toughness: String,
    ) = """{"id":"card:1","seat":1,"name":"$name","known":true,"token":true,"colors":"$colors",""" +
        """"basePower":$power,"baseToughness":$toughness}"""

    private fun seen(
        card: String,
        art: MatchArt = MatchArt(emptyMap(), common),
    ): JsonObject = art.annotate(parsed("""{"battlefield":[$card]}"""), 1)["battlefield"]!!.jsonArray[0].jsonObject

    private fun JsonObject.art() = this["art"]?.jsonPrimitive?.content

    /** The card the picture shows, read back from the list. */
    private fun what(card: JsonObject): String =
        database.dataSource().connection.use { c ->
            c.prepareStatement(WHAT).use { s ->
                s.setString(1, card.art())
                s.executeQuery().use { r ->
                    assertTrue(r.next(), "a stored picture: $card")
                    r.getString(1)
                }
            }
        }

    private companion object {
        /** Every token's and marker's picture is copied, each side its own. */
        val COPIED =
            """
            CREATE TEMP TABLE copied AS
              SELECT id, face, encode(sha256((id::text || face)::bytea), 'hex') AS sha FROM card_printing p,
                     generate_series(0, 1) face
               WHERE (content_kind = 'token' OR type_line LIKE 'Dungeon%')
                 AND (face = 0 OR jsonb_array_length(card_faces) = 2);
            INSERT INTO art_asset (content_sha256, byte_size) SELECT sha, 1000 FROM copied;
            INSERT INTO card_picture (printing_id, face, full_sha256, source, byte_size, copied_at, copied_by)
              SELECT id, face, sha, 'test', 1000, now(), 'FILL' FROM copied;
            """.trimIndent()

        val WHAT =
            """
            SELECT p.name || ' ' || replace(p.colors, ',', '') || ' ' || coalesce(p.power || '/' || p.toughness, '')
              FROM card_picture c JOIN card_printing p ON p.id = c.printing_id WHERE c.full_sha256 = ?
            """.trimIndent()
    }
}
