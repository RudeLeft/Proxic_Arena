package net.barnflix.proxic.base

import ch.qos.logback.classic.LoggerContext
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.runBlocking
import net.barnflix.proxic.auth.accounts.AccountChanges
import net.barnflix.proxic.auth.accounts.AccountStatus
import net.barnflix.proxic.auth.accounts.Principal
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.accounts.User
import net.barnflix.proxic.discord.DiscordConfig
import net.barnflix.proxic.discord.DiscordLinking
import net.barnflix.proxic.discord.DiscordLinks
import net.barnflix.proxic.discord.LinkOutcome
import net.barnflix.proxic.discord.LinkStart
import net.barnflix.proxic.discord.StandInDiscord
import org.postgresql.ds.PGSimpleDataSource
import org.slf4j.LoggerFactory
import java.util.UUID
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertIs
import kotlin.test.assertTrue

/** F-0241-F (C32) -- failures that were dropped without a word say why, and never a secret. */
class LoggedReasonsTest {
    private val appender = ListAppender<ILoggingEvent>()
    private val root get() = (LoggerFactory.getILoggerFactory() as LoggerContext).getLogger("ROOT")

    @BeforeTest
    fun watch() {
        appender.start()
        root.addAppender(appender)
    }

    @AfterTest
    fun unwatch() {
        root.detachAppender(appender)
    }

    private fun warned(code: String) =
        appender.list.filter { it.mdcPropertyMap[LogContext.ERROR_CODE] == code }.map { it.formattedMessage }

    private val who =
        Principal(
            User(UUID.randomUUID(), "pat@example.test", "Pat", Role.PLAYER, AccountStatus.ACTIVE),
            UUID.randomUUID(),
        )

    private fun linking() = DiscordLinking(DiscordLinks(PGSimpleDataSource()), "http://127.0.0.1/back")

    private fun config(apiBase: String) =
        DiscordConfig(
            tokenValue = SECRET,
            serverId = "200000000000000001",
            inviteUrl = null,
            apiBase = apiBase,
            clientSecretValue = SECRET,
            standIn = true,
        )

    @Test
    fun `Discord refusing the link, or not there at all, is in the log with the call and the reason`() {
        StandInDiscord().use { discord ->
            assertIs<LinkStart.Refused>(linking().start(who, config("${discord.base}/api/nowhere")))
        }
        assertIs<LinkStart.Refused>(linking().start(who, config("http://127.0.0.1:1/api/v10")))

        val said = warned("DISCORD_LINK_FAILED")
        assertEquals(2, said.size, "$said")
        assertTrue(Regex("/api/nowhere/applications/@me gave status 4\\d\\d$").containsMatchIn(said[0]), said[0])
        assertTrue(said[1].endsWith("/api/v10/applications/@me gave ConnectException"), said[1])
        assertTrue(appender.list.none { SECRET in it.formattedMessage }, "never the token or the secret")
    }

    @Test
    fun `a link the database could not keep has failed, said in the log and to the player`() {
        StandInDiscord().use { discord ->
            discord.clientSecret = SECRET
            val away =
                PGSimpleDataSource().apply {
                    serverNames = arrayOf("127.0.0.1")
                    portNumbers = intArrayOf(1)
                }
            val linking = DiscordLinking(DiscordLinks(away), "http://127.0.0.1/back")
            val go = assertIs<LinkStart.Go>(linking.start(who, config("${discord.base}/api/v10")))
            discord.codes["code"] = StandInDiscord.OAuthUser("300000000000000001", "pat_plays")
            val state = go.url.substringAfter("state=").substringBefore('&')
            assertEquals(LinkOutcome.FAILED, linking.finish(who, "code", state, null))
        }
        val said = warned("DISCORD_LINK_FAILED").single()
        assertTrue(said.startsWith("linking Discord: the save gave "), said)
        assertTrue("300000000000000001" !in said && "pat_plays" !in said, said)
    }

    @Test
    fun `an account change the pages were not told about is in the log, and the rest are still told`() {
        val changes = AccountChanges()
        var told = 0
        changes.onChange { error("the Players list broke") }
        changes.onChange { told++ }
        runBlocking { changes.changed() }
        assertEquals(1, told)
        assertEquals(1, warned("ACCOUNT_CHANGE_UNTOLD").size)
        assertTrue(appender.list.any { it.throwableProxy?.message == "the Players list broke" })
    }

    @Test
    fun `a stop is passed on, not logged as a failure`() {
        val changes = AccountChanges()
        changes.onRenamed { throw CancellationException("stopping") }
        assertFailsWith<CancellationException> { runBlocking { changes.renamed(UUID.randomUUID()) } }
        assertEquals(emptyList(), warned("ACCOUNT_CHANGE_UNTOLD"))
    }

    private companion object {
        const val SECRET = "stand-in-secret-never-logged"
    }
}
