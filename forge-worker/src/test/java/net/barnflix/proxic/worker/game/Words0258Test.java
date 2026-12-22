package net.barnflix.proxic.worker.game;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

/** Spec 0258 (Phase 12 Decision 125) -- the worker's words for the game screen's questions. */
class Words0258Test {

    @Test
    void aModeTheRulesLeaveOutSaysWhyInTheCardsWords() {
        // Item 2: Cryptic Command with nothing on the stack.
        assertEquals("No spell to counter", MatchController.cantChooseWhy("Counter target spell.", true));
        assertEquals("No permanent to return",
                MatchController.cantChooseWhy("Return target permanent to its owner's hand.", true));
        assertEquals("No artifact to destroy", MatchController.cantChooseWhy("Destroy target artifact.", true));
        assertEquals("No creature an opponent controls to exile",
                MatchController.cantChooseWhy("Exile target creature an opponent controls.", true));
        assertEquals("Nothing it can target", MatchController.cantChooseWhy("Each opponent loses 2 life.", true));
        assertEquals("Can't be chosen now", MatchController.cantChooseWhy("Draw a card.", false));
    }
}
