package net.barnflix.proxic.match.live

import net.barnflix.proxic.match.launch.AbandonPress
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

/** Abandon Game in a game being played: both agree, or nobody answers for 2 minutes. */
class AbandonAskTest {
    private var now = 1_000_000L
    private val ask = AbandonAsk { now }

    @Test
    fun `one asks and the other agrees`() {
        assertEquals(AbandonPress.ASKED, ask.press(1, turn = 3))
        assertEquals(1, ask.waiting?.seat)
        assertEquals(AbandonPress.ENDED, ask.press(2, turn = 3))
    }

    @Test
    fun `asking again is no way to end it alone`() {
        ask.press(1, turn = 3)
        now += AbandonAsk.ALONE_MS - 1
        assertEquals(AbandonPress.ASKED, ask.press(1, turn = 5))
        now += 1
        assertEquals(AbandonPress.ENDED, ask.press(1, turn = 5), "2 minutes from the first time, unanswered")
    }

    @Test
    fun `after a no, the game goes on and the question waits for another turn`() {
        ask.press(1, turn = 3)
        assertNull(ask.playOn(1, turn = 3), "not theirs to answer")
        assertEquals(1, ask.playOn(2, turn = 3)?.seat)
        assertNull(ask.waiting)
        now += AbandonAsk.ALONE_MS
        assertEquals(AbandonPress.REFUSED, ask.press(1, turn = 3))
        assertEquals(AbandonPress.ASKED, ask.press(2, turn = 3), "the one who said no may ask")
        ask.playOn(1, turn = 3)
        assertEquals(AbandonPress.ASKED, ask.press(1, turn = 4))
    }
}
