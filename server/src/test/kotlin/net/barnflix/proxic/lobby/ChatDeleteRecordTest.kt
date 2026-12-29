package net.barnflix.proxic.lobby

import io.ktor.websocket.Frame
import io.ktor.websocket.readText
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import net.barnflix.proxic.auth.accounts.AccountStatus
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.accounts.User
import net.barnflix.proxic.base.PlayerLimit
import java.time.Instant
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * An administrator's delete of somebody else's line is recorded.
 * The record is written with the delete, before anybody's page hears of it,
 * and a page that closes in between does not lose it.
 *
 * Found by ChatKeptTest failing once: it read the record
 * right after CHAT_DELETED arrived, and it was not written yet.
 */
class ChatDeleteRecordTest {
    private val admin = user("Sam", Role.ADMIN)
    private val author = user("RudeLeft", Role.PLAYER)
    private val line = StoredLine(UUID.randomUUID(), null, author.userId, "RudeLeft", "my secret plan", Instant.now())
    private val hub = LobbyHub()
    private val page = Channel<Frame>(Channel.UNLIMITED).also { hub.register(LobbyConnection("author", author, it)) }
    private val ask =
        buildJsonObject {
            put("type", "CHAT_DELETE")
            put("lineId", line.messageId.toString())
        }

    private fun user(
        name: String,
        role: Role,
    ) = User(UUID.randomUUID(), "${name.lowercase()}@example.test", name, role, AccountStatus.ACTIVE)

    /** One kept line; [deleting] runs while its words are being deleted. */
    private inner class OneLine(
        val deleting: () -> Unit = {},
    ) : ChatStore {
        override fun line(messageId: UUID) = line.takeIf { it.messageId == messageId }

        override fun delete(
            messageId: UUID,
            at: Instant,
        ): Boolean {
            deleting()
            return true
        }

        override fun add(line: StoredLine) = error("not used")

        override fun lobby() = listOf(line)

        override fun game(matchId: UUID) = emptyList<StoredLine>()

        override fun edit(
            messageId: UUID,
            text: String,
            at: Instant,
        ) = error("not used")

        override fun react(
            messageId: UUID,
            userId: UUID,
            emoji: String,
            on: Boolean,
        ) = error("not used")

        override fun sweep() = 0
    }

    private suspend fun heard(waitMillis: Long): String? =
        withTimeoutOrNull(waitMillis) { (page.receive() as Frame.Text).readText() }

    @Test
    fun `the record is written before anybody is told`() =
        runBlocking {
            var recorded = 0
            var toldFirst: String? = null
            val desk =
                ChatDesk(hub, OneLine(), GameTables.None, PlayerLimit(), adminDeleted = { who, what ->
                    assertEquals(admin to line, who to what)
                    toldFirst = runBlocking { heard(500) }
                    recorded++
                })
            desk.handle("CHAT_DELETE", admin, ask) { error("refused: $it") }
            assertEquals(1, recorded, "the delete is recorded")
            assertNull(toldFirst, "a page was told before the record was written")
            assertTrue(heard(5_000).orEmpty().contains("CHAT_DELETED"), "and then the author's page is told")
        }

    @Test
    fun `an administrator's page closing during the delete does not lose the record`() =
        runBlocking {
            var recorded = 0
            lateinit var asking: Job
            val store = OneLine(deleting = { asking.cancel() })
            val desk = ChatDesk(hub, store, GameTables.None, PlayerLimit(), adminDeleted = { _, _ -> recorded++ })
            asking = launch { desk.handle("CHAT_DELETE", admin, ask) { error("refused: $it") } }
            asking.join()
            assertEquals(1, recorded, "the words are gone, so the record must be there")
        }
}
