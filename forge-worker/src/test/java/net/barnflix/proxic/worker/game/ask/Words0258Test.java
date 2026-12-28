package net.barnflix.proxic.worker.game.ask;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.game.report.ActionReports;
import net.barnflix.proxic.worker.game.report.PlainWords;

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

    @Test
    void aForetellIsPaidToForetell() {
        // Item 19: "Pay {2} to foretell Saw It Coming", never "for Saw It Coming's ability".
        String[] words = PlainWords.payFor("foretell", "Saw It Coming", "Counter target spell.");
        assertEquals("to foretell Saw It Coming", words[0]);
        assertEquals(null, words[1]);
    }

    @Test
    void castingFaceDownIsSaidAsAChoice() {
        // Item 20: Exalted Angel's morph, never the reminder in brackets.
        assertEquals("Cast face down · 3 mana", MatchController.faceDownTitle(3));
        assertEquals("A hidden 2/2. Turn it face up later for its morph cost.",
                MatchController.faceDownLine("morph"));
    }

    @Test
    void anEarlierReportIsNamedByItsCard() {
        // Item 23: the footer names each older report by its card, else its heading.
        com.google.gson.JsonObject ponder = new com.google.gson.JsonObject();
        ponder.addProperty("title", "Ponder:");
        ponder.addProperty("source", "Ponder");
        assertEquals("Ponder", ActionReports.nameOf(ponder));
        com.google.gson.JsonObject coin = new com.google.gson.JsonObject();
        coin.addProperty("title", "Coin flip:");
        assertEquals("Coin flip", ActionReports.nameOf(coin));
    }
}
