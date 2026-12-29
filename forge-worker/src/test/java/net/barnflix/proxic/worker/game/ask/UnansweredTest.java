package net.barnflix.proxic.worker.game.ask;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

/** The loop guard's count: a loop that answers nothing adds up; a player who keeps answering never does. */
class UnansweredTest {

    @Test
    void onlyWindowsWithNoAnswerBetweenThemAddUp() {
        Playing.Unanswered count = new Playing.Unanswered();
        for (int i = 1; i <= 1_000; i++) {
            assertEquals(1, count.window(i), "a player answered since the last one");
        }
        assertEquals(2, count.window(1_000));
        assertEquals(3, count.window(1_000));
        assertEquals(1, count.window(1_001));
    }
}
