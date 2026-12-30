package net.barnflix.proxic.base

import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.start.HealthChecks
import net.barnflix.proxic.start.ServerConfig
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.testcontainers.DockerClientFactory
import java.sql.SQLException
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertTrue

/**
 * Database and migrations.
 *
 * Runs against a THROWAWAY PostgreSQL started by Testcontainers, so
 * the migration is proven against a clean database every time and
 * never against anyone's development data.
 *
 * Without Docker these tests are SKIPPED, loudly. They are not quietly
 * passed: a green tick for a database test that never saw a database is
 * exactly the false green to prevent.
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
        // TestPostgres pins the image by digest, not `latest`.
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

    /** What the server may do once it has started, asked of the database itself. */
    @Test
    fun `after the update the server can read and write rows, and nothing else`() {
        // Twice: the second start finds the account the first one made.
        repeat(2) {
            Database.connect(configFor(container!!))!!.use { db ->
                db.migrate()
                db.workWithRowsOnly("a server secret for the test")

                // Every connection there can be at once, not only the next one.
                val open = List(10) { db.dataSource().connection }
                for (connection in open) {
                    val rows = connection.createStatement().executeQuery("SELECT current_user")
                    rows.next()
                    assertTrue(rows.getString(1).startsWith("rows_of_"), rows.getString(1))
                }
                open.forEach { it.close() }

                fun run(sql: String) = db.dataSource().connection.use { it.createStatement().execute(sql) }

                fun refused(sql: String) =
                    // 42501: not allowed.
                    assertEquals("42501", assertFailsWith<SQLException>(sql) { run(sql) }.sqlState, sql)

                run(
                    "INSERT INTO app_user (user_id, email, display_name, role, status, password_hash) VALUES " +
                        "(gen_random_uuid(), 'a$it@example.com', 'A$it', 'PLAYER', 'ACTIVE', 'x')",
                )
                run("UPDATE app_user SET display_name = 'B$it' WHERE email = 'a$it@example.com'")
                run("DELETE FROM app_user WHERE email = 'a$it@example.com'")
                run("TRUNCATE card_printing_1")
                run("TRUNCATE card_printing_2")
                run("SELECT count(*) FROM flyway_schema_history")

                refused("DROP TABLE app_user")
                refused("CREATE TABLE extra (x int)")
                refused("TRUNCATE app_user CASCADE")
                refused("DELETE FROM flyway_schema_history")
                refused("CREATE ROLE another")
                refused("SELECT * FROM pg_authid")
                refused("COPY (SELECT 1) TO PROGRAM 'true'")
                refused("SELECT pg_read_file('/etc/passwd')")
            }
        }
    }

    @Test
    fun `an owner who may not make accounts leaves the server working with its own`() {
        val c = container!!
        Database.connect(configFor(c))!!.use { db ->
            db.dataSource().connection.use {
                it.createStatement().execute("CREATE ROLE plain_${c.hashCode()} LOGIN PASSWORD 'x'")
                it.createStatement().execute("GRANT ALL ON SCHEMA public TO plain_${c.hashCode()}")
            }
        }
        val plain = configFor(c).copy(databaseUserValue = "plain_${c.hashCode()}", databasePasswordValue = "x")
        Database.connect(plain)!!.use { db ->
            db.migrate()
            db.workWithRowsOnly("a server secret for the test")
            assertEquals("ok", db.health())
            db.dataSource().connection.use { it.createStatement().execute("SELECT count(*) FROM app_user") }
        }
    }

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
            // owns the schema -- V001 itself creates no tables.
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
     * No speculative schema.
     *
     * The assertion is the EXACT set rather than a count, so a table nobody
     * decided on shows up as a failure the moment it appears — which is the
     * whole point, and the reason this test is updated with each new table
     * instead of deleted.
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
                            // imported_deck, deck_entry, art_asset.
                            // app_user, user_session.
                            // deck_share. Ownership is a COLUMN
                            // on imported_deck, not a table
                            // Room, room_member, match_setup,
                            // match_setup_player. The chat's tables are
                            // below.
                            // Match, match_participant. This is the match
                            // RECORD, not match history: it says what is
                            // running and what ran, and it is no replay
                            // system.
                            // sign_in_event
                            // and admin_action, what the Admin page reads.
                            // Records of attempts and of administrators'
                            // actions, not of play.
                            // deck_face_art, a deck's back-face pictures. (No
                            // player_stops: there is one stops rule, so
                            // nothing to save.)
                            // account_invite, invitations; and mail_settings,
                            // the Email account tab's one row.
                            // (No device_code or device_link: no computer is
                            // linked.)
                            // deck_token, a deck's token pictures.
                            // password_reset, emailed reset links.
                            // bug_report, players' reports and ideas.
                            // belt_reset, Admin's Reset the Belt.
                            // deck_crop_art, each picture's art crop.
                            // match_player_numbers, each finished
                            // game's public numbers per player (life, damage,
                            // spells, tokens...), saved with its result.
                            // report_email_switch, Admin's "Email
                            // new reports" (one row at most).
                            // email_change, a player's new email
                            // waiting for its confirmation link.
                            // discord_settings, the
                            // Admin page's Discord box (one row at most).
                            // discord_link, a player's linked
                            // Discord account (its number, name, picture).
                            // chat_message and chat_reaction, the kept chat
                            // (the owner's choice): the lobby's last 100
                            // lines, a game's while it exists.
                            // card_printing (with its two slots,
                            // card_printing_1 and _2), card_catalog and
                            // card_list_state, Scryfall's card list for search
                            // and deck building (CARD-001).
                            // card_picture and picture_copy_state, the picture
                            // copy (CARD-003).
                            // working_deck and working_deck_line, the Deck
                            // Builder's decks.
                            // working_deck_token, a token's picked
                            // picture.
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
                                    "deck_share",
                                    "deck_token",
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
                                    // A new install's web address (one row at most).
                                    "web_address",
                                    "working_deck",
                                    "working_deck_line",
                                    "working_deck_token",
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
