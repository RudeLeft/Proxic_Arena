package net.barnflix.proxic.worker.game.ask;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.game.pay.CostPicks;

/**
 * Spec 0264 item 3 (Decision 131 Q4 A) -- Brainstorm's put-back question, as
 * the player reads it: what to do, where to click, and that the order comes
 * next; its picks can be taken back and end with Done.
 */
class Brainstorm0264Test {
    @Test
    void theQuestionSaysWhatToDoAndThatTheOrderComesNext() {
        assertEquals("Put 2 cards from your hand on top of your library. Choose 2 cards in your hand."
                + " You choose their order next.", MatchController.putBackWords(2));
        assertEquals("Put a card from your hand on top of your library. Choose a card in your hand.",
                MatchController.putBackWords(1));
        assertTrue(CostPicks.takesBack(2, true, "to", "top"), "picks taken back, then Done");
    }
}
