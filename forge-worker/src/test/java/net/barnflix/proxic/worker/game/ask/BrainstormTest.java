package net.barnflix.proxic.worker.game.ask;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

/**
 * The owner's choice: Brainstorm's put-back question, as
 * the player reads it: what to do, where to click, and that the order comes
 * next.
 */
class BrainstormTest {
    @Test
    void theQuestionSaysWhatToDoAndThatTheOrderComesNext() {
        assertEquals("Put 2 cards from your hand on top of your library. Choose 2 cards in your hand."
                + " You choose their order next.", CardPicks.putBackWords(2));
        assertEquals("Put a card from your hand on top of your library. Choose a card in your hand.",
                CardPicks.putBackWords(1));
    }
}
