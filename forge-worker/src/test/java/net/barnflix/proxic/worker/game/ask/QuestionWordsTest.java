package net.barnflix.proxic.worker.game.ask;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.game.report.CostSentences;
import net.barnflix.proxic.worker.game.report.EngineWords;
import net.barnflix.proxic.worker.game.report.PlainWords;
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
    void theEnginesOwnTitlesAreSaidPlainly() {
        assertEquals("Keep 1 Karn Liberated. The others go to the graveyard.", EngineWords.forgeWords(
                "You have multiple legendary permanents named \"Karn Liberated\" in play.\n\nChoose the one to stay on "
                        + "battlefield (the rest will be moved to graveyard)"));
        assertEquals("Proliferate: choose any you want.", EngineWords.wholeQuestion(
                "Choose any number of permanents and/or players for proliferate", "Alice"));
        assertEquals("Keep 1 card on top?",
                EngineWords.wholeQuestion("Choose a card to leave on top of Alice library", "Alice"));
        assertEquals("Keep 1 card on top of Bob's library?",
                EngineWords.wholeQuestion("Choose a card to leave on top of Bob library", "Alice"));
        assertEquals(null, EngineWords.wholeQuestion("Choose a creature", "Alice"));
    }

    @Test
    void aPromisedGiftIsSaidAsWhatHappens() {
        assertEquals("Kitnap · Your opponent draws a card.",
                EngineWords.forgeWords("Kitnap · Gift a a card to null"));
        assertEquals("Bob gets a tapped Fish. Exile it.",
                EngineWords.forgeWords("Gift a tapped Fish to Bob. Exile it."));
        assertEquals("Bob takes an extra turn.", PlainWords.gift("Bob", "an extra turn"));
    }

    @Test
    void whatTheEngineLeavesCutOrEmptyIsSaidWhole() {
        assertEquals("Choose what Hyena Umbra enchants",
                EngineWords.attachWords("Hyena Umbra - Select a card to attach to.", "Hyena Umbra"::equals));
        assertEquals("Choose what Bonesplitter is attached to",
                EngineWords.attachWords("Bonesplitter - Select a card to attach to.", "Hyena Umbra"::equals));
        assertEquals("Choose one to discard. (or you lose 2 life.)",
                EngineWords.orYouLose("Choose one to discard. (or: Bree loses 2 life.)", "Bree"));
        assertEquals("Choose one to discard. (or: Cole loses 2 life.)",
                EngineWords.orYouLose("Choose one to discard. (or: Cole loses 2 life.)", "Bree"), "it is not theirs");
        String dig = "Choose card(s) to put into Battlefield";
        assertEquals("Put a creature onto the battlefield", EngineWords.ontoBattlefield(dig, 1, "Creature"));
        assertEquals("Put a card onto the battlefield", EngineWords.ontoBattlefield(dig, 1, "Creature.cmcLE3"));
        assertEquals("Put cards onto the battlefield", EngineWords.ontoBattlefield(dig, 2, null));
        assertEquals("Choose a card", EngineWords.ontoBattlefield("Choose a card", 1, "Creature"));
        assertEquals("You may cast a copy of Improvisation Capstone from exile without paying its mana cost.",
                Targets.triggerEffect("Paradigm (Then exile this spell. After you first resolve it, more.)",
                        "Improvisation Capstone' Paradigm"));
        assertEquals("Change the target of Improvisation Capstone?",
                EngineWords.forgeWords("Do you want to change targets of Improvisation Capstone' Paradigm?"));
    }

    @Test
    void aFreeCardIsCastAndALandIsPlayed() {
        assertTrue(YesNoWords.asksToPlay("Do you want to play Grizzly Bears?"));
        assertFalse(YesNoWords.asksToPlay("Do you want to play Grizzly Bears transformed?"));
        assertEquals("Cast Grizzly Bears for free?", YesNoWords.play("Grizzly Bears", false, true).title());
        assertEquals("Cast Fiery Temper?", YesNoWords.play("Fiery Temper", false, false).title());
        assertEquals("Play Forest?", YesNoWords.play("Forest", true, true).title());
    }

    @Test
    void aCardFromAHandIsAskedOfWhoeverHoldsIt() {
        assertEquals("Exile a card from your hand.", OneChoice.choiceWords(
                "[+4]: Target player exiles a card from their hand.", "Karn Liberated", true));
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
