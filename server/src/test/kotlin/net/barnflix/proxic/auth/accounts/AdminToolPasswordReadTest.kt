package net.barnflix.proxic.auth.accounts

import net.barnflix.proxic.auth.signin.Sessions
import java.io.ByteArrayInputStream
import java.lang.reflect.Proxy
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertNull

/**
 * How arena-admin reads a new password (owner 2026-11-29). No Docker:
 * reading happens before anything touches the database, and these call
 * the reads themselves; `AdminToolTest` drives `create` and
 * `set-password` end to end.
 */
class AdminToolPasswordReadTest {
    /** A data source that fails if anything asks it for anything. */
    private val nowhere =
        Proxy.newProxyInstance(DataSource::class.java.classLoader, arrayOf(DataSource::class.java)) { _, _, _ ->
            error("no database in this test")
        } as DataSource

    private fun toolWith(vararg answers: String): AdminTool {
        val sessions = Sessions(nowhere)
        val queue = ArrayDeque(answers.toList())
        return AdminTool(Accounts(nowhere, sessions), sessions, nowhere, { queue.removeFirstOrNull()?.toCharArray() })
    }

    @Test
    fun `two different passwords say they don't match`() {
        val tool = toolWith("a perfectly fine passphrase", "a perfectly fine passphrasf")
        val refused = assertIs<PasswordChoice.Refused>(tool.readNewPassword())
        assertEquals("The two passwords don't match.", refused.words)
    }

    @Test
    fun `the same password twice is chosen as typed`() {
        val tool = toolWith("  spaced passphrase ", "  spaced passphrase ")
        val chosen = assertIs<PasswordChoice.Chosen>(tool.readNewPassword())
        assertEquals("  spaced passphrase ", chosen.password)
    }

    @Test
    fun `stdin loses its line break and keeps its spaces`() {
        fun line(text: String) = AdminTool.firstLine(ByteArrayInputStream(text.toByteArray(Charsets.UTF_8)))
        assertEquals("  my long passphrase  ", line("  my long passphrase  \n"))
        assertEquals("  my long passphrase  ", line("  my long passphrase  \r\n"))
        assertEquals("  my long passphrase  ", line("  my long passphrase  "))
        assertEquals("first line only", line("first line only\nsecond\n"))
        assertEquals("pässwörd über alles", line("pässwörd über alles\n"))
        assertEquals("", line("\n"))
        assertNull(line(""))
    }
}
