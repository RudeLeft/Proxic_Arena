package net.barnflix.proxic

import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * Database and migrations — PHASE_01 §1.36–§1.38.
 *
 * Runs against a THROWAWAY PostgreSQL started by Testcontainers, so
 * the migration is proven against a clean database every time and
 * never against anyone's development data.
 *
 * Without Docker these tests are SKIPPED, loudly. They are not
 * quietly passed: a green tick for a database test that never saw a
 * database is exactly the false-green §1.69 exists to prevent, and
 * the whole point of ADR 0001 was to stop carrying unverified
 * subsystems forward.
 */
class DatabaseTest {
    private var container: FreshDatabase? = null

    private fun requireDocker() {
        val probe = runCatching { DockerClientFactory.instance().isDockerAvailable }
        // The REASON matters. A silent false here is how a skip
        // becomes permanent: nobody ever learns why Docker was not
        // found, and the tests quietly never run again.
        probe.exceptionOrNull()?.let { println("DOCKER PROBE FAILED: $it") }
        val available = probe.getOrDefault(false)
        if (!available) println("DOCKER PROBE: isDockerAvailable=false DOCKER_HOST=" + System.getenv("DOCKER_HOST"))
        assumeTrue(available, "SKIPPED: Docker is not available on this machine (ADR 0001)")
    }

    @BeforeTest
    fun start() {
        requireDocker()
        // TestPostgres pins the image by digest, not `latest` (§1.5, §1.58).
        container =
            TestPostgres.fresh(migrated = false)
    }

    @AfterTest
    fun stop() {
        container?.stop()
    }

    private fun configFor(c: FreshDatabase) =
        ServerConfig(
            host = "0.0.0.0",
            port = 0,
            databaseUrl = c.jdbcUrl,
            forgeWorkerJar = null,
            dataRoot = "build/test-data",
            databasePasswordValue = c.password,
            databaseUserValue = c.username,
        )

    @Test
    fun `migration runs once, is recorded, and is idempotent`() {
        val c = container!!
        val db = Database.connect(configFor(c))!!
        db.use {
            // Every migration in the repository applies. The count
            // grows with each phase, so this asserts "more than
            // none" rather than a number that needs editing every
            // time; the IDEMPOTENCY assertion below is the point.
            assertTrue(it.migrate() >= 1, "migrations should apply on a clean database")

            // The history row is the observable evidence that Flyway
            // owns the schema -- V001 itself creates no tables (§1.36).
            it.dataSource().connection.use { conn ->
                conn.createStatement().use { st ->
                    st
                        .executeQuery(
                            "SELECT version, success FROM flyway_schema_history ORDER BY installed_rank",
                        ).use { rows ->
                            assertTrue(rows.next(), "no migration was recorded")
                            assertEquals("001", rows.getString("version"))
                            assertTrue(rows.getBoolean("success"))
                            // Later migrations must have succeeded too.
                            while (rows.next()) {
                                assertTrue(
                                    rows.getBoolean("success"),
                                    "migration ${rows.getString("version")} failed",
                                )
                            }
                        }
                }
            }

            // Re-running must be a no-op; a server restart must not
            // re-apply migrations.
            assertEquals(0, it.migrate(), "second run should apply nothing")
        }
    }

    /**
     * §1.36/§1.37 — no speculative schema.
     *
     * Phase 1 created no tables at all. Phase 2 added exactly three.
     * The assertion is the EXACT set rather than a count, so a table
     * nobody decided on shows up as a failure the moment it appears
     * — which is the whole point of §1.36, and the reason this test
     * is updated per phase instead of deleted.
     */
    @Test
    fun `migrations create exactly the tables their phases defined`() {
        val c = container!!
        Database.connect(configFor(c))!!.use { db ->
            db.migrate()
            db.dataSource().connection.use { conn ->
                conn.createStatement().use { st ->
                    st
                        .executeQuery(
                            """
                            SELECT table_name FROM information_schema.tables
                            WHERE table_schema = 'public' AND table_name <> 'flyway_schema_history'
                            """.trimIndent(),
                        ).use { rows ->
                            val tables = buildList { while (rows.next()) add(rows.getString(1)) }
                            // Phase 2: imported_deck, deck_entry, art_asset.
                            // Phase 3: app_user, user_session.
                            // Phase 4: deck_share. Ownership is a COLUMN
                            // on imported_deck, not a table -- §4.10.
                            // Phase 5: room, room_member, match_setup,
                            // match_setup_player. NOT a chat table then:
                            // messages were ephemeral by owner decision
                            // D3 (until spec 0158, below).
                            // Phase 6: match, match_participant. This
                            // is the match RECORD, not match history: it
                            // says what is running and what ran, and
                            // §6.186 kept a match history UI and a
                            // replay system out of Phase 6.
                            // Phase 7 (§7.67, Amendment 9): sign_in_event
                            // and admin_action, what the Admin page reads.
                            // Records of attempts and of administrators'
                            // actions, not of play.
                            // Phase 7 (§7.59): deck_face_art, a deck's back-face
                            // pictures. (Amendment 13's player_stops went with
                            // spec 0035: one stops rule, nothing to save.)
                            // Spec 0014: account_invite, invitations; and
                            // mail_settings, the Email account tab's one row.
                            // Spec 0021: device_code and device_link, a
                            // computer linked to download the deck rules.
                            // Spec 0022: deck_token, a deck's token pictures.
                            // Spec 0026: password_reset, emailed reset links.
                            // Spec 0039: bug_report, players' reports and ideas.
                            // Spec 0048: belt_reset, Admin's Reset the Belt.
                            // Spec 0051: deck_crop_art, each picture's art crop.
                            // Spec 0136: match_player_numbers, each finished
                            // game's public numbers per player (life, damage,
                            // spells, tokens...), saved with its result.
                            // Spec 0148: report_email_switch, Admin's "Email
                            // new reports" (one row at most).
                            // Spec 0154: email_change, a player's new email
                            // waiting for its confirmation link.
                            // Spec 0155 Amendment 1: discord_settings, the
                            // Admin page's Discord box (one row at most).
                            // Spec 0156: discord_link, a player's linked
                            // Discord account (its number, name, picture).
                            // Spec 0158: chat_message and chat_reaction, the
                            // kept chat (owner 2026-12-06): the lobby's last
                            // 100 lines, a game's while it exists.
                            // Spec 0268 (P13-01): card_printing (with its two
                            // slots, card_printing_1 and _2), card_catalog and
                            // card_list_state, Scryfall's card list for search
                            // and deck building (CARD-001).
                            // Spec 0270 (P13-02): card_picture and
                            // picture_copy_state, the picture copy (CARD-003).
                            // Spec 0272 (P13-03): working_deck and
                            // working_deck_line, the Deck Builder's decks.
                            // Spec 0289 (P13-02a): deck_picture_job, _deck and _old,
                            // every deck's pictures replaced once.
                            // Still no table for friends, ratings or
                            // spectators.
                            assertEquals(
                                listOf(
                                    "account_invite",
                                    "admin_action",
                                    "app_user",
                                    "art_asset",
                                    "belt_reset",
                                    "bug_report",
                                    "card_catalog",
                                    "card_list_state",
                                    "card_picture",
                                    "card_printing",
                                    "card_printing_1",
                                    "card_printing_2",
                                    "chat_message",
                                    "chat_reaction",
                                    "deck_crop_art",
                                    "deck_entry",
                                    "deck_face_art",
                                    "deck_picture_deck",
                                    "deck_picture_job",
                                    "deck_picture_old",
                                    "deck_share",
                                    "deck_token",
                                    "device_code",
                                    "device_link",
                                    "discord_link",
                                    "discord_settings",
                                    "email_change",
                                    "imported_deck",
                                    "mail_settings",
                                    "match",
                                    "match_participant",
                                    "match_player_numbers",
                                    "match_setup",
                                    "match_setup_player",
                                    "password_reset",
                                    "picture_copy_state",
                                    "report_email_switch",
                                    "room",
                                    "room_member",
                                    "sign_in_event",
                                    "user_session",
                                    "working_deck",
                                    "working_deck_line",
                                ),
                                tables.sorted(),
                                "unexpected schema: $tables",
                            )
                        }
                }
            }
        }
    }

    @Test
    fun `readiness reports a live database as ok`() {
        val c = container!!
        val config = configFor(c)
        Database.connect(config)!!.use { db ->
            db.migrate()
            val ready = HealthChecks(config, db).readiness()
            assertEquals("ok", ready.checks["database"])
            assertEquals("ok", ready.status)
        }
    }

    /**
     * A database that goes away must stop being "ok".
     *
     * The failure this guards against is a health flag set once at
     * startup: the pool was fine, the database has since died, and
     * readiness keeps reporting success.
     */
    @Test
    fun `a database that stops is reported unreachable, not ok`() {
        val c = container!!
        val config = configFor(c)
        val db = Database.connect(config)!!
        db.use {
            it.migrate()
            assertEquals("ok", it.health())

            c.stop()

            assertEquals("unreachable", it.health())
            val ready = HealthChecks(config, it).readiness()
            assertEquals("unreachable", ready.checks["database"])
            assertEquals("degraded", ready.status)
        }
    }
}
