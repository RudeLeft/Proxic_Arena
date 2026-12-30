package net.barnflix.proxic.deck.builder

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.cards.CardFixtures
import net.barnflix.proxic.cards.CardListStore
import net.barnflix.proxic.cards.CardRow
import net.barnflix.proxic.createUser
import net.barnflix.proxic.deck.check.CardResolution
import net.barnflix.proxic.deck.check.CardResolver
import net.barnflix.proxic.deck.check.DeckRules
import net.barnflix.proxic.deck.check.fakeChecker
import net.barnflix.proxic.findByName
import net.barnflix.proxic.start.ServerConfig
import java.io.File
import java.util.UUID
import javax.sql.DataSource
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertTrue

/**
 * The deck column's check against a real
 * PostgreSQL, the test card file as the live card list and a fixed deck
 * rules document as the engine's. The page's warnings and the server's
 * refusals agree word for word on a fixed set of decks: each deck goes
 * through the column's check, through Put in Deck Depot (which runs the same
 * check), and through the import's own path with a stand-in card checker
 * that answers as the document does (Put without the column's check).
 */
class WorkingDeckCheckTest {
    private var database: FreshDatabase? = null
    private lateinit var dataSource: DataSource
    private val dir = File("build/test-working-check/" + UUID.randomUUID())
    private lateinit var rude: UUID
    private val decks by lazy { WorkingDecks(dataSource) }

    /** Sixteen cards of the test list, each one English printing with a picture: (name, set, number). */
    private lateinit var cards: List<Triple<String, String, String>>

    @BeforeTest
    fun start() {
        database = TestPostgres.fresh()
        dataSource =
            database!!.dataSource()
        Accounts(dataSource).createUser("RudeLeft", "a perfectly fine passphrase", Role.ADMIN)
        rude = Accounts(dataSource).findByName("RudeLeft")!!.userId
        CardListStore(dataSource).load(1, CardFixtures.cards.map(CardRow::from).asSequence())
        sql("UPDATE card_list_state SET live_slot = 1")
        cards =
            query(
                """
                SELECT name, set_code, collector_number FROM (
                  SELECT DISTINCT ON (name) name, set_code, collector_number FROM card_printing
                   WHERE content_kind = 'card' AND lang = 'en' AND image_png IS NOT NULL
                     AND coalesce(image_status, '') NOT IN ('missing', 'placeholder')
                     AND name NOT LIKE '%//%' AND type_line NOT LIKE 'Basic%' AND name NOT LIKE '%"%'
                     AND type_line NOT LIKE 'Legendary%'
                   ORDER BY name, set_code, collector_number) n
                 ORDER BY name LIMIT 16
                """.trimIndent(),
            ) { Triple(it.getString(1), it.getString(2), it.getString(3)) }
        cards.forEach { (_, set, number) -> copied(set, number) }
    }

    @AfterTest
    fun stop() {
        database?.stop()
        dir.deleteRecursively()
    }

    private fun sql(statements: String) =
        dataSource.connection.use { c ->
            c.createStatement().use {
                it.execute(statements)
            }
        }

    private fun <T> query(
        q: String,
        row: (java.sql.ResultSet) -> T,
    ): List<T> =
        dataSource.connection.use { c ->
            c.createStatement().use { s -> s.executeQuery(q).use { r -> buildList { while (r.next()) add(row(r)) } } }
        }

    private fun copied(
        set: String,
        number: String,
    ) {
        val sha =
            "%064x".format(
                java.math.BigInteger(
                    1,
                    java.security.MessageDigest
                        .getInstance("SHA-256")
                        .digest("$set/$number".toByteArray()),
                ),
            )
        sql(
            """
            INSERT INTO art_asset (content_sha256, byte_size) VALUES ('$sha', 1000) ON CONFLICT DO NOTHING;
            INSERT INTO card_picture (printing_id, face, full_sha256, source, byte_size, copied_at, copied_by)
              SELECT id, 0, '$sha', image_png, 1000, now(), 'FILL' FROM card_printing
               WHERE set_code = '$set' AND collector_number = '$number' AND lang = 'en'
              ON CONFLICT DO NOTHING;
            """.trimIndent(),
        )
    }

    /** The engine's deck rules as the document carries them: these cards, [uses] marked as using a sideboard. */
    private fun rules(
        names: List<String>,
        uses: String? = null,
    ): DeckRules.Document {
        val cards =
            buildJsonArray {
                names.distinct().forEach { name ->
                    add(
                        buildJsonObject {
                            put("name", name)
                            put("faces", buildJsonArray { add(name) })
                            if (name == uses) put("sideboard", CardResolution.USES_SIDEBOARD)
                            put("printings", buildJsonArray {})
                        },
                    )
                }
            }
        return DeckRules.Document("test-${names.hashCode()}-$uses", cards, JsonObject(emptyMap()))
    }

    private fun checker(script: String) =
        CardResolver(
            ServerConfig(
                "0.0.0.0",
                0,
                null,
                File(dir, "checker.jar")
                    .also {
                        it.parentFile.mkdirs()
                        it.writeText("stand-in")
                    }.path,
                dir.path,
            ),
            fakeChecker(File(dir, "checker-${UUID.randomUUID()}"), script),
        )

    private fun line(
        i: Int,
        quantity: Int = 4,
        sideboard: Boolean = false,
    ) = cards[i].let { (name, set, number) -> WorkingLine(quantity, name, set.uppercase(), number, sideboard) }

    private fun working(
        lines: List<WorkingLine>,
        format: String? = null,
    ): UUID {
        val id = decks.create(rude)
        DeckFormats(dataSource).save(rude, id, format)
        assertIs<SaveResult.Saved>(decks.save(rude, id, 1, lines))
        return id
    }

    /** What Put in Deck Depot refused the deck for, or nothing when it was put. */
    private fun putProblems(
        lines: List<WorkingLine>,
        put: WorkingDeckPut,
        format: String? = null,
    ): List<String> =
        when (val result = runBlocking { put.put(rude, working(lines, format), update = false, name = null) }) {
            is PutResult.Refused -> result.problems
            is PutResult.Put -> emptyList()
            else -> error("unexpected $result")
        }

    @Test
    fun `the page's warnings and the server's refusals agree on a fixed set of decks`() {
        val pool = cards.drop(1).map { it.first }
        val decks =
            mapOf(
                "a legal 60" to ((1 until 16).map { line(it) }),
                "41 cards and five copies" to (listOf(line(1, quantity = 5)) + (2 until 11).map { line(it) }),
                "101 cards" to ((1 until 16).map { line(it) } + WorkingLine(41, "Mountain")),
                "a card the engine does not play" to ((0 until 15).map { line(it) }),
                "a sideboard of 16 nothing uses, left out" to
                    ((1 until 16).map { line(it) } + line(1, quantity = 16, sideboard = true)),
            )
        val rules = rules(pool + "Mountain")
        val check = WorkingDeckCheck(dataSource) { rules }
        for ((what, lines) in decks) {
            val page =
                check
                    .check(lines)
                    .reasons
                    .filter { it.stops }
                    .map { it.text }
            val server = putProblems(lines, WorkingDeckPut(dataSource, checker("words"), null, deckCheck = check))
            assertEquals(page, server, "$what: the page and Put in Deck Depot")
            // The import's own path, its card checker answering as the document does.
            val script = if (what == "a card the engine does not play") "notfound" else "words"
            val import = putProblems(lines, WorkingDeckPut(dataSource, checker(script), null))
            assertEquals(page, import, "$what: the page and the import's own check")
        }
        val shown = check.check(decks.getValue("101 cards")).reasons.map { it.text }
        assertEquals(listOf("Open Format allows at most 100 cards. This deck has 101."), shown)
        // The size it missed comes with the reason, and with no other.
        val limits = decks.mapValues { (_, lines) -> check.check(lines).reasons.map { it.limit } }
        assertEquals(listOf(60, null), limits["41 cards and five copies"])
        assertEquals(listOf(100), limits["101 cards"]!!.filterNotNull())
        assertEquals(listOf(null), limits["a card the engine does not play"])
        val engine = check.check(decks.getValue("a card the engine does not play")).reasons.map { it.text }
        assertEquals(listOf("Line 1, ${cards[0].first}: Arena doesn't know this card yet."), engine)
    }

    @Test
    fun `a used sideboard is checked, and five copies mark every line of the card`() {
        val lines =
            (1 until 16).map { line(it) } + line(1, quantity = 1, sideboard = true) +
                line(2, quantity = 15, sideboard = true)
        val rules = rules(cards.map { it.first }, uses = cards[3].first)
        val check = WorkingDeckCheck(dataSource) { rules }
        val seen = check.check(lines)
        assertEquals(
            listOf(
                CheckReason(
                    "A sideboard can have at most 15 cards. This one has 16.",
                    true,
                ),
                CheckReason(
                    "Open Format allows at most 4 copies of \"${cards[1].first}\" in the deck and sideboard " +
                        "together. This deck has 4 in the deck and one in the sideboard.",
                    true,
                    listOf(0, 15),
                ),
                CheckReason(
                    "Open Format allows at most 4 copies of \"${cards[2].first}\" in the deck and sideboard " +
                        "together. This deck has 4 in the deck and 15 in the sideboard.",
                    true,
                    listOf(1, 16),
                ),
            ),
            seen.reasons,
        )
        assertEquals(false, seen.sideboardLeftOut)
        val server = putProblems(lines, WorkingDeckPut(dataSource, checker("words"), null, deckCheck = check))
        assertEquals(seen.reasons.map { it.text }, server)
    }

    @Test
    fun `a sideboard Put in Deck Depot leaves out is no change to the deck`() {
        val main = (1 until 16).map { line(it) }
        val rules = rules(cards.map { it.first })
        val check = WorkingDeckCheck(dataSource) { rules }
        val desk =
            WorkingDesk(dataSource, WorkingDeckPut(dataSource, checker("words"), null, deckCheck = check), null, check)
        val id = working(main + line(0, quantity = 3, sideboard = true))
        WorkingDeckTabs(dataSource).open(rude, listOf(id))
        assertIs<PutResult.Put>(runBlocking { desk.depot.put(rude, id, update = false, name = null) })

        fun counted() =
            runBlocking { desk.view(rude, id)!!.changed } to
                desk.decks
                    .list(rude)
                    .single()
                    .changed
        assertEquals(0 to 0, counted(), "the three cards left out are no change")
        val put = decks.get(rude, id)!!
        assertEquals(16, put.lines.size, "the working deck keeps its sideboard")
        assertIs<SaveResult.Saved>(decks.save(rude, id, put.revision, put.lines + line(0, quantity = 1)))
        assertEquals(1 to 1, counted())
    }

    @Test
    fun `two copies of a legendary creature only warn, and meld, tokens, Roles and Specialize are brought`() {
        val krenko = printingOf("Krenko, Mob Boss")
        val bruna = printingOf("Bruna, the Fading Light", "emn")
        val sheet = query("SELECT id FROM card_printing WHERE name = 'Monster // Sorcerer' LIMIT 1") { it.getString(1) }
        val brisela = printingOf("Brisela, Voice of Nightmares")
        // Made-up cards: a Role maker and a Specialize card (the test file holds neither), linking real rows.
        val sheetPart = """[{"component":"token","name":"Monster // Sorcerer","id":"${sheet[0]}"}]"""
        madeUp("Zzyzx Role Maker", "zz1", "[]", sheetPart)
        madeUp(
            "Zzyzx Specialist, the Test",
            "zz2",
            """["Specialize"]""",
            """[{"component":"combo_piece","name":"Zzyzx Specialist, the Test","id":"${UUID.randomUUID()}"},""" +
                """{"component":"combo_piece","name":"Brisela, Voice of Nightmares","id":"${brisela.third}"}]""",
        )
        val lines =
            (1 until 13).map { line(it) } +
                listOf(
                    WorkingLine(2, krenko.first, krenko.second.uppercase(), numberOf(krenko)),
                    WorkingLine(1, bruna.first, "EMN", "15"),
                    WorkingLine(1, "Zzyzx Role Maker", "ZZ1", "1"),
                    WorkingLine(1, "Zzyzx Specialist, the Test", "ZZ2", "1"),
                )
        val rules = rules(lines.map { it.cardName })
        val seen = WorkingDeckCheck(dataSource) { rules }.check(lines)
        assertEquals(
            listOf(
                CheckReason("Open Format requires at least 60 cards. This deck has 53.", true, limit = 60),
                CheckReason(
                    "Krenko, Mob Boss: 2 copies. Allowed, but it's legendary: you can control only one at a time, " +
                        "so Arena asks you to discard the other.",
                    false,
                    listOf(12),
                ),
            ),
            seen.reasons,
        )
        assertEquals(
            listOf(
                "Goblin" to "Token creature, from Krenko, Mob Boss",
                "Monster // Sorcerer" to "Role sheet, from Zzyzx Role Maker",
                "Brisela, Voice of Nightmares" to "Meld result of Bruna and Gisela",
                "Brisela, Voice of Nightmares" to "Specialize face of Zzyzx Specialist",
            ),
            seen.brought.map { it.name to it.why },
        )
        assertTrue(seen.brought.all { it.printingId != null }, "each with a picture to bring: ${seen.brought}")
        assertEquals("CREATURE", seen.cards[12]!!.category)
    }

    @Test
    fun `a token wears the picture picked for it, in the check, in Deck Depot and in a copy`() {
        val krenko = printingOf("Krenko, Mob Boss")
        // The test cards have one Goblin token: a second printing of it.
        sql(
            """
            CREATE TEMP TABLE g AS SELECT * FROM card_printing WHERE name = 'Goblin' AND content_kind = 'token';
            UPDATE g SET id = gen_random_uuid(), collector_number = '99';
            INSERT INTO card_printing SELECT * FROM g;
            """.trimIndent(),
        )
        val goblins =
            query(
                "SELECT name, set_code, collector_number, id FROM card_printing WHERE name = 'Goblin' " +
                    "AND content_kind = 'token' AND image_png IS NOT NULL ORDER BY set_code, collector_number",
            ) { WorkingLine(1, it.getString(1), it.getString(2), it.getString(3)) to it.getString(4) }
        val lines =
            (1 until 15).map { line(it) } +
                WorkingLine(4, krenko.first, krenko.second.uppercase(), numberOf(krenko))
        copied(krenko.second, numberOf(krenko))
        goblins.forEach { (g, _) -> copied(g.setCode!!, g.collectorNumber!!) }
        val check = WorkingDeckCheck(dataSource) { null }

        fun shown(tokens: List<WorkingLine>) =
            check
                .check(lines, tokens = tokens)
                .brought
                .single { it.name == "Goblin" }
        val usual = shown(emptyList())
        assertTrue(usual.token)
        val (pick, picture) = goblins.first { it.second != usual.printingId }
        assertEquals(picture, shown(listOf(pick)).printingId)
        assertEquals(usual, shown(listOf(pick.copy(collectorNumber = "0"))), "no such printing: Arena's own")

        val id = working(lines)
        val picks = TokenPictures(dataSource)
        assertTrue(picks.pick(rude, id, pick))
        assertFalse(picks.pick(UUID.randomUUID(), id, pick), "another player's deck")

        fun put(update: Boolean) =
            WorkingDeckPut(dataSource, checker("words"), null, deckCheck = check).let {
                assertIs<PutResult.Put>(runBlocking { it.put(rude, id, update, name = null) })
            }
        val made = put(update = false)

        fun inDepot() =
            query(
                "SELECT set_code, collector_number, art_sha256 FROM deck_token " +
                    "WHERE deck_id = '${made.deckId}' AND token_name = 'Goblin'",
            ) {
                Triple(it.getString(1).lowercase(), it.getString(2), it.getString(3))
            }.single()

        fun wearing(line: WorkingLine) =
            query(
                "SELECT full_sha256 FROM card_picture c JOIN card_printing p ON p.id = c.printing_id " +
                    "WHERE p.set_code = '${line.setCode}' AND p.collector_number = '${line.collectorNumber}'",
            ) { Triple(line.setCode!!.lowercase(), line.collectorNumber!!, it.getString(1)) }.first()
        assertEquals(wearing(pick), inDepot())

        // Another picture, and Update: the deck's own token changes, its version (and so its record) stays.
        val other = goblins.first { it.first != pick }.first
        assertTrue(picks.pick(rude, id, other.copy(cardName = "goblin")))
        put(update = true)
        assertEquals(wearing(other), inDepot())
        assertEquals(1, query("SELECT version FROM imported_deck") { it.getInt(1) }.single())

        // A picture of its own that came with the deck stays when Update has none to put in its place.
        sql("UPDATE deck_token SET collector_number = 'own' WHERE token_name = 'Goblin'")
        assertTrue(picks.pick(rude, id, other.copy(collectorNumber = "own")))
        put(update = true)
        assertEquals("own", inDepot().second)
        sql("UPDATE deck_token SET collector_number = '${other.collectorNumber}' WHERE token_name = 'Goblin'")
        assertTrue(picks.pick(rude, id, other))

        // A copy of it, from Deck Depot or from its tab, has the picture too.
        for (copy in listOf(decks.editCopy(rude, made.deckId)!!, WorkingDeckTabs(dataSource).copy(rude, id)!!)) {
            val kept = decks.get(rude, copy)!!.tokens.single { it.cardName.equals("Goblin", ignoreCase = true) }
            assertEquals(wearing(other), wearing(kept.copy(setCode = kept.setCode!!.lowercase())))
        }
    }

    /** Each card of a deck in the live list, by its name. */
    private fun named(
        quantity: Int,
        name: String,
        sideboard: Boolean = false,
    ) = printingOf(name).let { WorkingLine(quantity, it.first, it.second.uppercase(), numberOf(it), sideboard) }

    private fun formatOf(
        format: String,
        vararg lines: WorkingLine,
    ): FormatCheckView {
        val deck = lines.toList()
        val seen = WorkingDeckCheck(dataSource) { rules(deck.map { it.cardName }) }.check(deck, format)
        assertEquals(
            WorkingDeckCheck(dataSource) { rules(deck.map { it.cardName }) }.check(deck).reasons,
            seen.reasons,
            "the format says nothing about Arena",
        )
        return seen.format!!
    }

    /** A deck built for Commander is held to its rules in Arena: each reason stops it, and marks its card's lines. */
    @Test
    fun `Commander's rules stop a deck built for it, here and in Put in Deck Depot`() {
        val krenko = named(1, "Krenko, Mob Boss").copy(commander = true)

        fun check(lines: List<WorkingLine>) = WorkingDeckCheck(dataSource) { rules(lines.map { it.cardName }) }

        fun reasons(vararg lines: WorkingLine) =
            check(lines.toList()).check(lines.toList(), "commander").reasons.map { it.text }
        val wrong =
            listOf(krenko, named(2, "Sol Ring"), named(1, "Mox Jet"), named(1, "Rhystic Study"), named(96, "Mountain"))
        val seen = check(wrong).check(wrong, "commander")
        assertEquals(
            listOf(
                "A Commander deck has exactly 100 cards, its commander included. This one has 101.",
                "Sol Ring: 2 copies. Commander allows 1.",
                "Mox Jet is banned in Commander.",
                "Mox Jet has black in it, which is not one of your commander's colors.",
                "Rhystic Study has blue in it, which is not one of your commander's colors.",
            ),
            seen.reasons.filter { it.stops }.map { it.text },
        )
        assertEquals(listOf(emptyList(), listOf(1), listOf(2), listOf(2), listOf(3)), seen.reasons.map { it.lines })
        assertEquals(seen.reasons.map { it.text }, seen.format!!.problems)
        assertEquals(listOf("Rhystic Study"), seen.format.gameChangers)
        val put = WorkingDeckPut(dataSource, checker("words"), null, deckCheck = check(wrong))
        assertEquals(seen.reasons.map { it.text }, putProblems(wrong, put, "commander"))

        assertEquals(emptyList(), reasons(krenko, named(1, "Sol Ring"), named(98, "Mountain")))
        assertEquals(
            listOf(
                CommanderSide("R", leads = true, beside = false, pairs = false),
                CommanderSide("", false, false, false),
            ),
            seen.cards.take(2).map { it!!.commander },
        )
        val none = listOf("Choose a commander for this deck.")
        assertEquals(none, reasons(krenko.copy(commander = false), named(99, "Mountain")))
        // Any number of a card that says so, nine of one that says nine.
        assertEquals(none, reasons(named(40, "Shadowborn Apostle"), named(9, "Nazgûl"), named(51, "Swamp")))
    }

    @Test
    fun `a commander is kept with its deck, and is a card like any other out of Commander`() {
        val lines =
            listOf(named(1, "Krenko, Mob Boss").copy(commander = true), named(1, "Sol Ring"), named(98, "Mountain"))
        lines.forEach { copied(it.setCode!!.lowercase(), it.collectorNumber!!) }
        val check = WorkingDeckCheck(dataSource) { rules(lines.map { it.cardName }) }
        val id = working(lines, "commander")
        assertEquals(lines, decks.get(rude, id)!!.lines)
        val put = WorkingDeckPut(dataSource, checker("words"), null, deckCheck = check)
        val made = assertIs<PutResult.Put>(runBlocking { put.put(rude, id, update = false, name = null) })
        assertEquals(
            listOf("Krenko, Mob Boss" to "COMMANDER", "Sol Ring" to "MAIN", "Mountain" to "MAIN"),
            query(
                "SELECT card_name, section FROM deck_entry ORDER BY line_number",
            ) { it.getString(1) to it.getString(2) },
        )
        assertEquals(0, decks.getWithChanged(rude, id)!!.second)

        // A copy of it is a Commander deck too.
        val copy = decks.get(rude, decks.editCopy(rude, made.deckId)!!)!!
        assertEquals("commander" to lines, copy.format to copy.lines)
        assertTrue(DeckFormats(dataSource).save(rude, copy.id, "modern"))
        assertEquals(lines.map { it.copy(commander = false) }, decks.get(rude, copy.id)!!.lines)
    }

    @Test
    fun `the check of any other format says what to fix, by Scryfall's own lists`() {
        val duel =
            formatOf("duel", named(2, "Sol Ring"), named(1, "Rhystic Study"), named(98, "Mountain"))
        assertEquals("Duel Commander", duel.name)
        assertTrue(
            "The deck has 101 cards. Duel Commander needs exactly 100, your commander included." in duel.problems,
            "${duel.problems}",
        )

        // Restricted, four copies of others, and the sideboard counted with the deck.
        assertEquals(
            listOf("The deck has 58 cards. Vintage needs at least 60.", "Sol Ring: 2 copies. Vintage allows 1."),
            formatOf("vintage", named(1, "Sol Ring"), named(57, "Mountain"), named(1, "Sol Ring", true)).problems,
        )
        assertEquals(
            listOf(
                "The sideboard has 16 cards. Modern allows 15.",
                "Sol Ring is not legal in Modern.",
            ),
            formatOf("modern", named(1, "Sol Ring"), named(59, "Mountain"), named(16, "Mountain", true)).problems,
        )
        assertEquals(
            "The sideboard has 1 card. Oathbreaker has no sideboard.",
            formatOf("oathbreaker", named(60, "Mountain"), named(1, "Swamp", true)).problems.single(),
        )
    }

    @Test
    fun `what the format check can't know, it says`() {
        val limited = formatOf("tlr", named(1, "Mountain"), WorkingLine(1, "No Such Card"))
        assertEquals(emptyList(), limited.problems)
        assertEquals(
            listOf(
                "Arena doesn't know Tarkir Dragonstorm Limited's deck rules. Only its card lists were checked, " +
                    "not the deck's size or copies.",
                "Scryfall doesn't say whether these can be played in Tarkir Dragonstorm Limited: No Such Card.",
            ),
            limited.notes,
        )
        // The .json download's cards: everything the list keeps, none for a card it does not hold.
        val (ring, none) =
            WorkingDeckCheck(dataSource) { null }.details(listOf(named(1, "Sol Ring"), WorkingLine(1, "No Such Card")))
        assertEquals("Artifact", ring!!.getValue("type_line").jsonPrimitive.content)
        assertEquals(
            "restricted",
            ring
                .getValue("legalities")
                .jsonObject
                .getValue("vintage")
                .jsonPrimitive.content,
        )
        assertEquals(null, none)
    }

    private fun printingOf(
        name: String,
        set: String? = null,
    ): Triple<String, String, String> =
        query(
            "SELECT name, set_code, id FROM card_printing WHERE name = '${name.replace("'", "''")}' " +
                (set?.let { "AND set_code = '$it' " } ?: "") + "AND lang = 'en' ORDER BY set_code LIMIT 1",
        ) { Triple(it.getString(1), it.getString(2), it.getString(3)) }.single()

    private fun numberOf(p: Triple<String, String, String>) =
        query("SELECT collector_number FROM card_printing WHERE id = '${p.third}'") { it.getString(1) }.single()

    private fun madeUp(
        name: String,
        set: String,
        keywords: String,
        parts: String,
    ) = sql(
        """
        INSERT INTO card_printing (slot, id, name, name_search, mana_cost, cmc, type_line, raw_type_line, oracle_text,
          oracle_text_search, colors, color_identity, produced_mana, color_indicator, rarity, set_code, collector_number,
          lang, paper, games, promo, promo_types, frame_effects, finishes, artist, reserved, full_art, game_changer,
          image_png, legalities, keywords, related_parts, card_faces, layout, content_kind, colors_mask, identity_mask,
          produced_mask, trait_flags, pips_w, pips_u, pips_b, pips_r, pips_g, pips_c, back_mana_cost)
        VALUES (1, gen_random_uuid(), '$name', lower('$name'), '{R}', 1, 'Sorcery', 'Sorcery', '', '', 'R', 'R', '', '',
          'common', '$set', '1', 'en', true, 'paper', false, '[]', '[]', '[]', 'Test', false, false, false,
          'https://cards.invalid/x.png', '{}', '$keywords', '$parts', '[]', 'normal', 'card', 8, 8, 0, 0, 0, 0, 0, 1, 0,
          0, '')
        """.trimIndent(),
    )
}
