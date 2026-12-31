package net.barnflix.proxic.match.live

import net.barnflix.proxic.match.launch.AbandonPress
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

/** Abandon Game in a game being played: both agree, or nobody answers for 2 minutes. */
class AbandonAskTest {
    private var now = 1_000_000L
    private val ask = AbandonAsk { now }

    private fun press(
        seat: Int,
        turn: Int,
        playing: Set<Int> = setOf(1, 2),
    ) = ask.press(seat, turn, playing)

    @Test
    fun `one asks and the other agrees`() {
        assertEquals(AbandonPress.ASKED, press(1, turn = 3))
        assertEquals(1, ask.waiting?.seat)
        assertEquals(AbandonPress.ENDED, press(2, turn = 3))
    }

    @Test
    fun `asking again is no way to end it alone`() {
        press(1, turn = 3)
        now += AbandonAsk.ALONE_MS - 1
        assertEquals(AbandonPress.ASKED, press(1, turn = 5))
        now += 1
        assertEquals(AbandonPress.ENDED, press(1, turn = 5), "2 minutes from the first time, unanswered")
    }

    @Test
    fun `after a no, the game goes on and the question waits for another turn`() {
        press(1, turn = 3)
        assertNull(ask.playOn(1, turn = 3), "not theirs to answer")
        assertEquals(1, ask.playOn(2, turn = 3)?.seat)
        assertNull(ask.waiting)
        now += AbandonAsk.ALONE_MS
        assertEquals(AbandonPress.REFUSED, press(1, turn = 3))
        assertEquals(AbandonPress.ASKED, press(2, turn = 3), "the one who said no may ask")
        ask.playOn(1, turn = 3)
        assertEquals(AbandonPress.ASKED, press(1, turn = 4))
    }

    @Test
    fun `with 4 players everyone still playing has to agree`() {
        val playing = setOf(1, 2, 4)
        assertEquals(AbandonPress.ASKED, press(2, turn = 3, playing))
        assertEquals(AbandonPress.ASKED, press(1, turn = 3, playing))
        assertEquals("[1]", ask.message(ask.waiting!!)["agreed"].toString())
        assertEquals(AbandonPress.ASKED, press(1, turn = 3, playing), "a second yes is no more than the first")
        assertEquals(AbandonPress.ENDED, press(4, turn = 3, playing))
    }

    @Test
    fun `with 4 players one no ends the question for all of them`() {
        val playing = setOf(1, 2, 3, 4)
        press(2, turn = 3, playing)
        press(1, turn = 3, playing)
        assertEquals(2, ask.playOn(4, turn = 3)?.seat)
        assertEquals(AbandonPress.REFUSED, press(2, turn = 3, playing))
        // A new question starts with no yes from the last one.
        assertEquals(AbandonPress.ASKED, press(3, turn = 3, playing))
        assertEquals(null, ask.message(ask.waiting!!)["agreed"])
    }
}
