package net.barnflix.proxic.deck.check

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.yield
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals

class CheckTurnsTest {
    @Test
    fun `one player's checks wait their turn, and hold up nobody else's`() =
        runBlocking {
            val rude = UUID.randomUUID()
            val finish = CompletableDeferred<Unit>()
            var underWay = 0
            var done = 0
            val sent =
                List(10) {
                    launch {
                        CheckTurns.inTurn(rude) {
                            underWay++
                            finish.await()
                            underWay--
                            done++
                        }
                    }
                }
            repeat(20) { yield() }
            assertEquals(2, underWay)
            val other = async { CheckTurns.inTurn(UUID.randomUUID()) { "checked" } }
            assertEquals("checked", withTimeout(5_000) { other.await() })
            finish.complete(Unit)
            sent.forEach { it.join() }
            assertEquals(10, done)
        }
}
