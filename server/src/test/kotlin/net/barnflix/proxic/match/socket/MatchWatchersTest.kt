package net.barnflix.proxic.match.socket

import io.ktor.websocket.Frame
import kotlinx.coroutines.channels.Channel
import java.util.UUID
import java.util.concurrent.CyclicBarrier
import kotlin.concurrent.thread
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class MatchWatchersTest {
    /** One tab closes as another opens: the open one is always on the list. */
    @Test
    fun `a connection opened as the last one closes is kept`() {
        val watchers = MatchWatchers()
        val matchId = UUID.randomUUID()
        val userId = UUID.randomUUID()
        val together = CyclicBarrier(2)
        val rounds = 100_000
        val lost = mutableListOf<Int>()

        fun open(round: Int) = watchers.open(matchId, userId, "$round", Channel<Frame>(Channel.UNLIMITED))
        open(0)
        val closing =
            thread {
                for (round in 1..rounds) {
                    together.await()
                    watchers.close(matchId, userId, "${round - 1}")
                    together.await()
                }
            }
        for (round in 1..rounds) {
            together.await()
            val opened = open(round)
            together.await()
            if (opened !in watchers.of(matchId, userId)) lost += round
        }
        closing.join()

        assertTrue(lost.isEmpty(), "${lost.size} of $rounds were lost")
        watchers.close(matchId, userId, "$rounds")
        assertEquals(0, watchers.people(matchId))
    }
}
