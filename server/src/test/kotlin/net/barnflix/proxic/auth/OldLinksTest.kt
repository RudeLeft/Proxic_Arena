package net.barnflix.proxic.auth

import net.barnflix.proxic.FreshDatabase
import net.barnflix.proxic.TestPostgres
import net.barnflix.proxic.createUser
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.postgresql.ds.PGSimpleDataSource
import org.testcontainers.DockerClientFactory
import java.time.Duration
import java.time.Instant
import java.util.UUID
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertNotNull
import kotlin.test.assertNull

/** Spec 0246 -- a one-time link's row goes 30 days after the link ended; nothing else does. */
class OldLinksTest {
    private var container: FreshDatabase? = null
    private lateinit var source: PGSimpleDataSource
    private val password = "a perfectly fine passphrase"
    private val started: Instant = Instant.now().minusSeconds(60)
    private var now = started

    @BeforeTest
    fun start() {
        assumeTrue(
            runCatching { DockerClientFactory.instance().isDockerAvailable }.getOrDefault(false),
            "SKIPPED: Docker is not available (ADR 0001)",
        )
        container = TestPostgres.fresh()
        source =
            PGSimpleDataSource().apply {
                setURL(container!!.jdbcUrl)
                user = container!!.username
                password = container!!.password
            }
    }

    @AfterTest
    fun stop() {
        container?.stop()
    }

    private fun count(table: String): Int =
        source.connection.use { c ->
            c.createStatement().use { s ->
                s.executeQuery("SELECT count(*) FROM $table").use {
                    it.next()
                    it.getInt(1)
                }
            }
        }

    /** Every table but the four, by its number of rows: what must never change. */
    private fun everythingElse(): Map<String, Int> {
        val tables =
            source.connection.use { c ->
                c.createStatement().use { s ->
                    s.executeQuery("SELECT tablename FROM pg_tables WHERE schemaname = 'public'").use { rows ->
                        buildList { while (rows.next()) add(rows.getString(1)) }
                    }
                }
            }
        return (tables - LINKS).associateWith(::count)
    }

    @Test
    fun `the four kinds go 30 days after they ended, however they ended, and everything else stays`() {
        val sessions = Sessions(source)
        val accounts = Accounts(source, sessions)
        val owner = accounts.createUser("RudeLeft", password, Role.ADMIN).userId
        val pat = accounts.createUser("Pat", password, Role.PLAYER).userId
        val resets = PasswordResets(source, accounts, sessions) { now }
        val changes = EmailChanges(source) { now }
        val invites = Invites(source, accounts, sessions) { now }
        val devices = DeviceLinks(source) { now }

        // Used: an invitation joined (it names the account it made) and a computer linked.
        val joined = assertNotNull(invites.create("sam@example.com", Role.PLAYER, owner))
        val sam = assertIs<JoinResult.Joined>(invites.join(joined.token, "Sam", password)).user.userId
        val code = devices.makeCode(pat)
        assertNotNull(devices.link(code.code, "Pat's PC"))
        // Cancelled, replaced and expired ones.
        val cancelled = assertNotNull(invites.create("kim@example.com", Role.PLAYER, owner))
        invites.cancel(cancelled.inviteId)
        val (replaced, _) = resets.create(pat, owner)
        val (reset, _) = resets.create(pat, owner)
        assertIs<ResetResult.Done>(resets.redeem(reset, "a brand new passphrase"))
        val change = changes.create(sam, "sam.new@example.com")
        assertIs<EmailConfirm.Done>(changes.confirm(change))
        AdminActionsRow.write(source, owner)
        assertEquals(listOf(2, 1, 2, 1), LINKS.map(::count))
        val others = everythingElse()

        // Not a day before. A link made now still works; those that ended later stay longer.
        now = started.plus(OldLinks.KEEP).minusSeconds(60)
        assertEquals(emptyMap(), OldLinks(source) { now }.purge())
        val waiting = assertNotNull(invites.create("new@example.com", Role.PLAYER, owner))
        val (live, _) = resets.create(pat, owner)

        now = started.plus(OldLinks.KEEP).plus(Duration.ofMinutes(10))
        val gone = OldLinks(source) { now }.purge()
        assertEquals(
            mapOf("password reset" to 2, "email change" to 1, "invitation" to 2, "computer code" to 1),
            gone,
            "counts, and nothing that names anybody",
        )
        assertEquals(listOf(1, 0, 1, 0), LINKS.map(::count))
        assertEquals(others, everythingElse(), "accounts, linked computers, Admin's record, sessions: untouched")

        // The working ones work, the dead ones are still refused, with the same answers.
        assertNotNull(invites.peek(waiting.token))
        assertNotNull(resets.peek(live))
        assertNull(invites.peek(joined.token))
        assertNull(invites.peek(cancelled.token))
        assertEquals(JoinResult.Invalid, invites.join(joined.token, "Again", password))
        assertNull(resets.peek(replaced))
        assertEquals(ResetResult.Invalid, resets.redeem(reset, "and another passphrase"))
        assertEquals(EmailConfirm.Invalid, changes.confirm(change))
        assertNull(devices.link(code.code, "Another PC"))
        assertNull(invites.resend(cancelled.inviteId, owner), "Admin's Send again: no longer there")
        assertEquals(listOf("new@example.com"), invites.recent().map { it.email }, "Admin's list")
        assertEquals(1, invites.waiting())

        // One nobody used ends when it expires: 30 days from then, not from when it was made.
        now = now.plus(OldLinks.KEEP).plus(Duration.ofHours(2))
        assertEquals(mapOf("password reset" to 1), OldLinks(source) { now }.purge(), "the invitation lived for days")
        now = now.plus(Invites.LIFETIME)
        assertEquals(mapOf("invitation" to 1), OldLinks(source) { now }.purge())
    }

    @Test
    fun `asking again is limited as before just after a clean-up`() {
        val accounts = Accounts(source)
        val pat = accounts.createUser("Pat", password, Role.PLAYER).userId
        val resets = PasswordResets(source, accounts, Sessions(source)) { now }
        repeat(3) { resets.create(pat, null) }
        OldLinks(source) { now }.purge()
        assertEquals(3, resets.sentSince(pat, now.minus(Duration.ofDays(1))))
    }

    /** Nothing may point at the four: a foreign key added later would make the clean-up fail, or take more with it. */
    @Test
    fun `no other table points at a link`() {
        val pointing =
            source.connection.use { c ->
                c.createStatement().use { s ->
                    s
                        .executeQuery(
                            "SELECT conrelid::regclass::text FROM pg_constraint WHERE contype = 'f' AND " +
                                "confrelid IN (${LINKS.joinToString { "'$it'::regclass" }})",
                        ).use { rows -> buildList { while (rows.next()) add(rows.getString(1)) } }
                }
            }
        assertEquals(emptyList<String>(), pointing)
    }

    /** One row of Admin's record, kept for good. */
    private object AdminActionsRow {
        fun write(
            source: PGSimpleDataSource,
            by: UUID,
        ) = net.barnflix.proxic.admin
            .AdminActions(source)
            .record(by, "owner@example.com", net.barnflix.proxic.admin.AdminAction.INVITE_SENT, "sam@example.com")
    }

    private companion object {
        val LINKS = listOf("password_reset", "email_change", "account_invite", "device_code")
    }
}
