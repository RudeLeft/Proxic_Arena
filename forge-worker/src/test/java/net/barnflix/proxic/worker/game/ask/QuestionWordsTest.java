package net.barnflix.proxic.worker.game.ask;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.game.report.CostSentences;
import net.barnflix.proxic.worker.game.report.ReportReader;

/** The owner's choice: the worker's words for the game screen's questions. */
class QuestionWordsTest {

    @Test
    void aModeTheRulesLeaveOutSaysWhyInTheCardsWords() {
        // Cryptic Command with nothing on the stack.
        assertEquals("No spell to counter", Modes.cantChooseWhy("Counter target spell.", true));
        assertEquals("No permanent to return",
                Modes.cantChooseWhy("Return target permanent to its owner's hand.", true));
        assertEquals("No artifact to destroy", Modes.cantChooseWhy("Destroy target artifact.", true));
        assertEquals("No creature an opponent controls to exile",
                Modes.cantChooseWhy("Exile target creature an opponent controls.", true));
        assertEquals("Nothing it can target", Modes.cantChooseWhy("Each opponent loses 2 life.", true));
        assertEquals("Can't be chosen now", Modes.cantChooseWhy("Draw a card.", false));
    }

    @Test
    void aForetellIsPaidToForetell() {
        // "Pay {2} to foretell Saw It Coming", never "for Saw It Coming's ability".
        String[] words = CostSentences.payFor("foretell", "Saw It Coming", "Counter target spell.");
        assertEquals("to foretell Saw It Coming", words[0]);
        assertEquals(null, words[1]);
    }

    @Test
    void aFreeSecondCastAndADredgeAreAskedByTheirCards() {
        assertEquals("Cast Staggershock again for free?", YesNoWords.castAgain("Staggershock").title());
        assertEquals("Dredge Stinkweed Imp?", YesNoWords.dredge("Stinkweed Imp").title());
        assertEquals("Mill 5 cards and return it to your hand instead of drawing.", YesNoWords.dredgeLine("5"));
    }

    @Test
    void castingFaceDownIsSaidAsAChoice() {
        // Exalted Angel's morph, never the reminder in brackets.
        assertEquals("Cast face down · 3 mana", PlayLines.faceDownTitle(3));
        assertEquals("A hidden 2/2. Turn it face up later for its morph cost.",
                PlayLines.faceDownLine("morph"));
    }

    @Test
    void anEarlierReportIsNamedByItsCard() {
        // The footer names each older report by its card, else its heading.
        com.google.gson.JsonObject ponder = new com.google.gson.JsonObject();
        ponder.addProperty("title", "Ponder:");
        ponder.addProperty("source", "Ponder");
        assertEquals("Ponder", ReportReader.nameOf(ponder));
        com.google.gson.JsonObject coin = new com.google.gson.JsonObject();
        coin.addProperty("title", "Coin flip:");
        assertEquals("Coin flip", ReportReader.nameOf(coin));
    }
}
