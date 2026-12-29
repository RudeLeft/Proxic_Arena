package net.barnflix.proxic.room

import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.base.Database
import net.barnflix.proxic.createUser
import net.barnflix.proxic.deck.check.CardResolver
import net.barnflix.proxic.deck.check.fakeChecker
import net.barnflix.proxic.findByName
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.slf4j.LoggerFactory
import org.testcontainers.DockerClientFactory
import java.util.UUID
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * Pre-match deck validation.
 *
 * Proxic's half of the preflight, which is the half that can be tested
 * without a Forge worker: Open Format's bounds are Proxic's policy rather
 * than Magic's rules, precisely because Forge cannot express them.
 *
 * Forge's half — BUILD_DECK — is tested with the worker's own tests. What
 * IS tested here is the boundary between them: which check runs first, and
 * what happens when Forge cannot be reached at all.
 */
class MatchPreflightTest {
    private var container: FreshDatabase? = null
    private var database: Database? = null

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container =
            TestPostgres.fresh()
        database = Database.connect(config())!!.also { it.migrate() }
        Accounts(database!!.dataSource())
            .createUser("RudeLeft", "a perfectly fine passphrase", Role.PLAYER)
    }

    @AfterTest
    fun stop() {
        database?.close()
        container!!.stop()
    }

    private fun config() =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = container!!.jdbcUrl,
            // No worker. Every test here either never reaches Forge
            // or is specifically about what happens when it cannot.
            forgeWorkerJar = null,
            dataRoot = "build/test-preflight",
            secureCookies = false,
            databasePasswordValue = container!!.password,
            databaseUserValue = container!!.username,
        )

    private fun preflight() = MatchPreflight(database!!.dataSource(), CardResolver(config()))

    /** The deck is gone, or was never theirs to begin with. */
    @Test
    fun `a deck that does not exist is reported as unavailable`() {
        val check = preflight().validate(UUID.randomUUID())
        assertEquals(DeckVerdict.ACCESS_REVOKED, check.verdict)
    }

    /**
     * Open Format's deck size, re-checked HERE.
     *
     * Open Format is enforced at import and again at match setup, and this
     * is the second place. A deck stored before a rule changed is not
     * evidence that it still passes.
     */
    @Test
    fun `an oversized deck is invalid for the preset`() {
        // More than 100 (it was 70 when the limit was 65).
        val deckId = deckOf(101)
        val check = preflight().validate(deckId)

        assertEquals(DeckVerdict.INVALID_FOR_PRESET, check.verdict, check.detail)
        assertTrue(check.detail.isNotBlank(), "the owner needs to know which rule")
    }

    /** At most four copies, basics excepted. */
    @Test
    fun `a fifth copy is invalid for the preset`() {
        val deckId = deckOf(60, fiveOfOne = true)
        val check = preflight().validate(deckId)
        assertEquals(DeckVerdict.INVALID_FOR_PRESET, check.verdict, check.detail)
    }

    /**
     * The order, and the failure mode.
     *
     * A legal-by-Proxic deck gets as far as Forge, and with no
     * worker configured it FAILS rather than passing. That is the
     * assertion worth having: a preflight that failed open would
     * launch matches with decks nothing had checked, on exactly the
     * deployment where the worker is misconfigured.
     */
    @Test
    fun `a deck Proxic accepts still needs Forge, and fails closed without it`() {
        val deckId = deckOf(60)
        val check = preflight().validate(deckId)

        assertEquals(DeckVerdict.FORGE_RESOLUTION_ERROR, check.verdict, check.detail)
        // A safe application-level message, not a trace.
        assertTrue(check.detail.isNotBlank())
        // Said once, never "Not supported yet: the card checker ...".
        assertEquals("The deck could not be checked right now. Try again in a moment.", check.detail)
        assertTrue(
            !check.detail.contains("Exception") && !check.detail.contains(".jar"),
            "a browser must not see internals: ${check.detail}",
        )
    }

    /**
     * (the room's half) a card kept in the player's
     * own printing (one Forge lacks) passes the check before a game, because
     * the check asks Forge about the printing it recorded at import, as the
     * match does. Asking with the player's printing refused it ("Not
     * supported yet") and the game could never start.
     */
    @Test
    fun `a card kept in the player's own printing passes the check`() {
        val workerJar = java.io.File("../forge-worker/target/forge-worker-0.1.0.jar")
        val resRoot = java.io.File("../spikes/forge-phase0a/forge-upstream/forge-gui/res")
        assumeTrue(workerJar.isFile, "SKIPPED: build the worker first")
        assumeTrue(resRoot.isDirectory, "SKIPPED: no Forge resource checkout")

        val deckId = deckOf(60, withEntries = false)
        database!!.dataSource().connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    INSERT INTO deck_entry
                        (deck_id, line_number, quantity, card_name, set_code, collector_number,
                         source_text, resolution_status, resolved_set, resolved_number)
                    VALUES (?, 1, 59, 'Mountain', 'M10', '242', '59 Mountain', 'RESOLVED', 'M10', '242'),
                           (?, 2, 1, 'Lightning Bolt', 'ZZZ', '1', '1 Lightning Bolt [ZZZ:1]',
                            'PRINTING_MISMATCH', 'M10', '146')
                    """.trimIndent(),
                ).use {
                    it.setObject(1, deckId)
                    it.setObject(2, deckId)
                    it.executeUpdate()
                }
        }
        val withWorker = config().copy(forgeWorkerJar = workerJar.path, forgeResRoot = resRoot.path)
        val check = MatchPreflight(database!!.dataSource(), CardResolver(withWorker)).validate(deckId)
        assertEquals(DeckVerdict.VALID, check.verdict, check.detail)
    }

    @Test
    fun `one card under several names counts as one card`() {
        val workerJar = java.io.File("../forge-worker/target/forge-worker-0.1.0.jar")
        val resRoot = java.io.File("../spikes/forge-phase0a/forge-upstream/forge-gui/res")
        assumeTrue(workerJar.isFile, "SKIPPED: build the worker first")
        assumeTrue(resRoot.isDirectory, "SKIPPED: no Forge resource checkout")
        val withWorker = config().copy(forgeWorkerJar = workerJar.path, forgeResRoot = resRoot.path)
        val preflight = MatchPreflight(database!!.dataSource(), CardResolver(withWorker))
        for (other in listOf("Lightning Bolt // a", "Lightning Bolt|M10", "Lightning Bolt+")) {
            val check = preflight.validate(deckWith(56 to "Mountain", 4 to "Lightning Bolt", 1 to other))
            assertEquals(DeckVerdict.INVALID_FOR_PRESET, check.verdict, other)
            assertTrue("at most 4 copies of \"Lightning Bolt\"" in check.detail, check.detail)
        }
        val fair = deckWith(56 to "Mountain", 2 to "Reckless Stormseeker", 2 to "Storm-Charged Slasher")
        assertEquals(DeckVerdict.VALID, preflight.validate(fair).verdict, "both faces, 4 in all")
    }

    /**
     * The deck check, asked through a stand-in
     * checker process that follows [script] (see [FakeChecker]). Returns
     * the check, how many checkers were started, and the preflight's log.
     */
    private fun checkWith(script: String): Triple<DeckCheck, Int, List<String>> {
        val dir =
            java.nio.file.Files
                .createTempDirectory("preflight-retry")
                .toFile()
        val jar = java.io.File(dir, "worker.jar").apply { writeText("stand-in") }
        val state = java.io.File(dir, "starts")
        val appender = ListAppender<ILoggingEvent>().apply { start() }
        val logger = LoggerFactory.getLogger(MatchPreflight::class.java) as Logger
        logger.addAppender(appender)
        try {
            val resolver = CardResolver(config().copy(forgeWorkerJar = jar.path), fakeChecker(state, script))
            val check = MatchPreflight(database!!.dataSource(), resolver).validate(deckOf(60))
            return Triple(check, state.readText().trim().toInt(), appender.list.map { it.formattedMessage })
        } finally {
            logger.detachAppender(appender)
            dir.deleteRecursively()
        }
    }

    @Test
    fun `a check with no answer is asked once more, and the second answer starts the game`() {
        val (check, starts, log) = checkWith("exit,built")
        assertEquals(DeckVerdict.VALID, check.verdict, check.detail)
        assertEquals(2, starts)
        assertTrue(log.any { it.startsWith("deck check gave no answer") && it.endsWith("asking once more") }, "$log")
        assertTrue(log.any { it.startsWith("deck check retry") && it.endsWith("answered") }, "$log")
    }

    @Test
    fun `no answer twice shows today's message`() {
        val (check, starts, log) = checkWith("exit,exit")
        assertEquals(DeckVerdict.FORGE_RESOLUTION_ERROR, check.verdict, check.detail)
        assertEquals("The deck could not be checked right now. Try again in a moment.", check.detail)
        assertEquals(2, starts, "asked once more, and only once")
        assertTrue(log.any { it.startsWith("deck check retry") && it.contains("no answer again") }, "$log")
    }

    @Test
    fun `a real refusal is not asked again`() {
        val (check, starts, log) = checkWith("refuse,built")
        // The card is marked in Deck Depot, not named here.
        assertEquals(DeckVerdict.NOT_PLAYABLE_YET, check.verdict, check.detail)
        assertEquals(MatchPreflight.NOT_PLAYABLE_YET, check.detail)
        assertEquals(1, starts)
        assertTrue(log.none { it.startsWith("deck check") }, "$log")
    }

    @Test
    fun `an answer the first time starts one checker only`() {
        val (check, starts, _) = checkWith("built,built")
        assertEquals(DeckVerdict.VALID, check.verdict, check.detail)
        assertEquals(1, starts)
    }

    /** [lines] (quantity to name) as the deck's stored entries. */
    private fun deckWith(vararg lines: Pair<Int, String>): UUID {
        val deckId = deckOf(lines.sumOf { it.first }, withEntries = false)
        database!!.dataSource().connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    INSERT INTO deck_entry
                        (deck_id, line_number, quantity, card_name, source_text, resolution_status)
                    VALUES (?, ?, ?, ?, ?, 'RESOLVED')
                    """.trimIndent(),
                ).use { statement ->
                    lines.forEachIndexed { index, (quantity, name) ->
                        statement.setObject(1, deckId)
                        statement.setInt(2, index + 1)
                        statement.setInt(3, quantity)
                        statement.setString(4, name)
                        statement.setString(5, "$quantity $name")
                        statement.addBatch()
                    }
                    statement.executeBatch()
                }
        }
        return deckId
    }

    /** One sentence per problem, joined with a space, counts in words. */
    @Test
    fun `each problem is its own sentence`() {
        val check = preflight().validate(deckWith(47 to "Mountain", 5 to "Lightning Bolt"))
        assertEquals(DeckVerdict.INVALID_FOR_PRESET, check.verdict, check.detail)
        assertEquals(
            "Open Format requires at least 60 cards. This deck has 52. " +
                "Open Format allows at most 4 copies of \"Lightning Bolt\". This deck has 5.",
            check.detail,
        )
    }

    /** The deck's lines the last answered check marked not playable. */
    private fun marked(deckId: UUID): List<String> =
        database!!.dataSource().connection.use { connection ->
            connection
                .prepareStatement(
                    "SELECT card_name FROM deck_entry WHERE deck_id = ? AND not_playable ORDER BY line_number",
                ).use { statement ->
                    statement.setObject(1, deckId)
                    statement.executeQuery().use { rows -> buildList { while (rows.next()) add(rows.getString(1)) } }
                }
        }

    /**
     * A deck with two cards the rules engine does not know gets the one
     * sentence, naming no card, and exactly those two lines are marked for Deck
     * Depot; once the deck builds, the next check clears the marks. A playable
     * deck is never marked.
     */
    @Test
    fun `cards that can't be played yet are marked, not named`() {
        val workerJar = java.io.File("../forge-worker/target/forge-worker-0.1.0.jar")
        val resRoot = java.io.File("../spikes/forge-phase0a/forge-upstream/forge-gui/res")
        assumeTrue(workerJar.isFile, "SKIPPED: build the worker first")
        assumeTrue(resRoot.isDirectory, "SKIPPED: no Forge resource checkout")
        val withWorker = config().copy(forgeWorkerJar = workerJar.path, forgeResRoot = resRoot.path)
        val preflight = MatchPreflight(database!!.dataSource(), CardResolver(withWorker))
        val deckId = deckWith(58 to "Mountain", 1 to "Not A Card One", 1 to "Not A Card Two")

        val check = preflight.validate(deckId)
        assertEquals(DeckVerdict.NOT_PLAYABLE_YET, check.verdict, check.detail)
        assertEquals("Some cards in this deck can't be played yet. They're marked in Deck Depot.", check.detail)
        assertEquals(listOf("Not A Card One", "Not A Card Two"), marked(deckId))

        rename(deckId, "Not A Card One", "Mountain")
        rename(deckId, "Not A Card Two", "Mountain")
        val again = preflight.validate(deckId)
        assertEquals(DeckVerdict.VALID, again.verdict, again.detail)
        assertEquals(emptyList(), marked(deckId), "a deck that builds keeps no mark")
    }

    private fun rename(
        deckId: UUID,
        from: String,
        to: String,
    ) {
        database!!.dataSource().connection.use { connection ->
            connection.prepareStatement("UPDATE deck_entry SET card_name = ? WHERE deck_id = ? AND card_name = ?").use {
                it.setString(1, to)
                it.setObject(2, deckId)
                it.setString(3, from)
                it.executeUpdate()
            }
        }
    }

    /**
     * The owner's choice: a deck with a card that uses stickers plays; a
     * refused card beside it refuses the deck, in the one sentence.
     */
    @Test
    fun `a card that uses stickers is not refused`() {
        val workerJar = java.io.File("../forge-worker/target/forge-worker-0.1.0.jar")
        val resRoot = java.io.File("../spikes/forge-phase0a/forge-upstream/forge-gui/res")
        assumeTrue(workerJar.isFile, "SKIPPED: build the worker first")
        assumeTrue(resRoot.isDirectory, "SKIPPED: no Forge resource checkout")
        val withWorker = config().copy(forgeWorkerJar = workerJar.path, forgeResRoot = resRoot.path)
        val preflight = MatchPreflight(database!!.dataSource(), CardResolver(withWorker))
        val alone = preflight.validate(deckWith(59 to "Mountain", 1 to "_____ Goblin"))
        assertEquals(DeckVerdict.VALID, alone.verdict, alone.detail)
        val mixed = preflight.validate(deckWith(58 to "Mountain", 1 to "_____ Goblin", 1 to "Not A Card One"))
        assertEquals(DeckVerdict.NOT_PLAYABLE_YET, mixed.verdict, mixed.detail)
        assertEquals(MatchPreflight.NOT_PLAYABLE_YET, mixed.detail)
    }

    /**
     * A deck of [total] cards, four copies of each name (five with
     * [fiveOfOne]); with [withEntries] false, no entries are stored.
     */
    private fun deckOf(
        total: Int,
        fiveOfOne: Boolean = false,
        withEntries: Boolean = true,
    ): UUID {
        val deckId = UUID.randomUUID()
        val owner = Accounts(database!!.dataSource()).findByName("RudeLeft")!!.userId

        database!!.dataSource().connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    INSERT INTO imported_deck
                        (deck_id, display_name, source_filename, package_sha256,
                         total_cards, distinct_cards, import_schema_version, owner_user_id)
                    VALUES (?, 'Test deck', 'test.zip', ?, ?, 15, 1, ?)
                    """.trimIndent(),
                ).use {
                    it.setObject(1, deckId)
                    it.setString(
                        2,
                        deckId
                            .toString()
                            .replace("-", "")
                            .repeat(2)
                            .take(64),
                    )
                    it.setInt(3, total)
                    it.setObject(4, owner)
                    it.executeUpdate()
                }

            if (!withEntries) return@use
            // Non-basic names, so the copy limit actually applies.
            val perEntry = if (fiveOfOne) 5 else 4
            var remaining = total
            var line = 1
            connection
                .prepareStatement(
                    """
                    INSERT INTO deck_entry
                        (deck_id, line_number, quantity, card_name, source_text,
                         resolution_status)
                    VALUES (?, ?, ?, ?, ?, 'RESOLVED')
                    """.trimIndent(),
                ).use { statement ->
                    while (remaining > 0) {
                        val quantity = minOf(perEntry, remaining)
                        val name = "Test Creature $line"
                        statement.setObject(1, deckId)
                        statement.setInt(2, line)
                        statement.setInt(3, quantity)
                        statement.setString(4, name)
                        statement.setString(5, "$quantity $name")
                        statement.addBatch()
                        remaining -= quantity
                        line++
                    }
                    statement.executeBatch()
                }
        }
        return deckId
    }
}
