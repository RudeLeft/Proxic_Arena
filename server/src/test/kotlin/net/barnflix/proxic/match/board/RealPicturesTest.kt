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
import net.barnflix.proxic.cards.NamedPictures
import net.barnflix.proxic.cards.namedPicture
import java.sql.SQLException
import javax.sql.DataSource
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** A card no deck has a picture of wears the real card's, from Arena's own copy (the test card list). */
class RealPicturesTest {
    private lateinit var database: FreshDatabase
    private lateinit var source: DataSource
    private val asked = mutableListOf<String>()

    @BeforeTest
    fun start() {
        database = TestPostgres.fresh()
        source = database.dataSource()
        CardListStore(source).load(1, CardFixtures.cards.map(CardRow::from).asSequence())
        source.connection.use { c ->
            c.createStatement().use { it.execute("UPDATE card_list_state SET live_slot = 1") }
            c.createStatement().use { it.execute(COPIED) }
        }
    }

    @AfterTest
    fun stop() {
        database.stop()
    }

    @Test
    fun `a card made in the game wears its real picture everywhere it is seen`() {
        for (zone in listOf("hand", "battlefield", "graveyard", "exile", "stack")) {
            val art = pictures()
            val card = seen("Dismember", zone, art)
            assertEquals("Dismember 0", shows(card.art()), zone)
            assertTrue(art.mayFetch(1, card.art()!!))
            assertTrue(!art.mayFetch(2, card.art()!!), "only who was shown it")
        }
    }

    @Test
    fun `a card turned over wears its back, and names its other side`() {
        val back = seen("Compleated Conjurer", "battlefield")
        assertEquals("Captive Weird // Compleated Conjurer 1", shows(back.art()))
        assertEquals(
            "Captive Weird // Compleated Conjurer 0",
            shows(back["backArt"]!!.jsonPrimitive.content),
        )
        assertEquals("Captive Weird // Compleated Conjurer 0", shows(seen("Captive Weird", "hand").art()))
    }

    @Test
    fun `a half wears its whole card`() {
        val stomp = """{"id":"stack:1","name":"Stomp","whole":"Bonecrusher Giant","owner":1,"controller":1}"""
        val item = pictures().annotate(parsed("""{"stack":[$stomp]}"""), 1)["stack"]!!.jsonArray[0].jsonObject
        assertEquals("Bonecrusher Giant // Stomp 0", shows(item.art()))
    }

    @Test
    fun `a deck's own picture is worn first, and nothing is looked up`() {
        val mine = "d".repeat(64)
        assertEquals(mine, seen("Dismember", "hand", pictures(mapOf(1 to mapOf("Dismember" to mine)))).art())
        assertEquals(emptyList(), asked)
    }

    @Test
    fun `a card this player may not know is never looked up`() {
        val hidden = """{"id":"card:1","seat":2,"owner":2,"name":"Face-down","known":false}"""
        val card = pictures().annotate(parsed("""{"battlefield":[$hidden]}"""), 1)["battlefield"]!!.jsonArray[0]
        assertNull(card.jsonObject.art())
        assertEquals(emptyList(), asked)
    }

    @Test
    fun `each name is looked up once, found or not`() {
        val art = pictures()
        repeat(3) {
            seen("Dismember", "hand", art)
            assertNull(seen("No Such Card", "hand", art).art())
        }
        assertEquals(listOf("Dismember", "No Such Card"), asked.distinct())
        assertEquals(2, asked.size)
    }

    @Test
    fun `a card list that cannot be read costs the picture, not the game`() {
        var tries = 0
        val art =
            MatchArt(
                emptyMap(),
                real =
                    NamedPictures {
                        tries++
                        throw SQLException("down")
                    },
            )
        repeat(5) { assertNull(seen("Dismember", "hand", art).art()) }
        assertEquals(1, tries, "not asked again at every look")
    }

    private fun pictures(decks: Map<Int, Map<String, String>> = emptyMap()) =
        MatchArt(
            decks,
            real =
                NamedPictures { name ->
                    asked += name
                    source.connection.use { it.namedPicture(name) }
                },
        )

    private fun parsed(json: String) = Json.parseToJsonElement(json).jsonObject

    private fun seen(
        name: String,
        zone: String,
        art: MatchArt = pictures(),
    ): JsonObject {
        val card = """{"id":"card:1","seat":1,"owner":1,"controller":1,"name":"$name","known":true}"""
        return art.annotate(parsed("""{"$zone":[$card]}"""), 1)[zone]!!.jsonArray[0].jsonObject
    }

    private fun JsonObject.art() = this["art"]?.jsonPrimitive?.content

    /** The card and the side the picture shows, read back from the list. */
    private fun shows(sha: String?): String =
        source.connection.use { c ->
            c.prepareStatement(SHOWS).use { s ->
                s.setString(1, sha)
                s.executeQuery().use { r -> if (r.next()) r.getString(1) else "no stored picture: $sha" }
            }
        }

    private companion object {
        /** Every card's picture is copied, a two-faced card's sides each their own. */
        val COPIED =
            """
            CREATE TEMP TABLE copied AS
              SELECT id, face, encode(sha256((id::text || face)::bytea), 'hex') AS sha FROM card_printing p,
                     generate_series(0, 1) face
               WHERE content_kind = 'card' AND (face = 0 OR layout IN ('transform', 'modal_dfc'));
            INSERT INTO art_asset (content_sha256, byte_size) SELECT sha, 1000 FROM copied;
            INSERT INTO card_picture (printing_id, face, full_sha256, source, byte_size, copied_at, copied_by)
              SELECT id, face, sha, 'test', 1000, now(), 'FILL' FROM copied;
            """.trimIndent()

        val SHOWS =
            """
            SELECT p.name || ' ' || c.face
              FROM card_picture c JOIN card_printing p ON p.id = c.printing_id WHERE c.full_sha256 = ?
            """.trimIndent()
    }
}
