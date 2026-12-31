package net.barnflix.proxic.worker.game.pay;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import com.google.gson.JsonParser;

import net.barnflix.proxic.worker.game.ask.VoteWords;
import net.barnflix.proxic.worker.game.lab.LabDeal;
import net.barnflix.proxic.worker.game.report.CostSentences;
import net.barnflix.proxic.worker.game.report.PlainWords;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/**
 * The owner's choice: the words of a cost asked as one move and
 * of extra votes, and the wording slips found on the way. The games that show
 * them: scripts/lab/check-one-move.py, scripts/lab/check-votes-and-kill.py.
 */
class CostAsOneMoveTest {

    @Test
    void everyPartIsNamedInTheCardsOrder() {
        assertEquals("pay 1 life", CostWords.clause("Pay 1 life? You have 20."));
        assertEquals("sacrifice Polluted Delta", CostWords.clause("Sacrifice Polluted Delta?"));
        assertEquals("draw a card", CostWords.clause("Yawgmoth: draw a card."));
        assertEquals("Pay 1 life and sacrifice Polluted Delta?",
                CostWords.title(List.of("pay 1 life", "sacrifice Polluted Delta"), null));
        assertEquals("Pay 1 life and sacrifice which creature?",
                CostWords.title(List.of("pay 1 life"), CostWords.which("Sacrifice another creature.")));
        assertEquals("Sacrifice Swamp and which Forest?",
                CostWords.title(List.of("sacrifice Swamp"), "sacrifice which Forest"));
        assertEquals("Exile Shock and all 4 cards named Shock from your graveyard?", CostWords.title(
                List.of("exile all 4 cards named Shock from your graveyard", "exile Shock"), null));
        assertEquals("Pay both", CostWords.payAll(2));
        assertEquals("Pay all", CostWords.payAll(3));
    }

    /** Forge sorts a cost as it reads it: Sinister Concoction's mill went behind its sacrifice. */
    @Test
    void thePartsComeBackInTheCardsOrder() {
        String cost = "B PayLife<1> Mill<1> Discard<1/Card> Sac<1/CARDNAME>";
        List<forge.game.cost.CostPart> sorted = new forge.game.cost.Cost(cost, true).getCostParts();
        List<String> names = new ArrayList<>();
        for (forge.game.cost.CostPart part : OneMove.printed(sorted, cost)) {
            names.add(part.getClass().getSimpleName());
        }
        assertEquals(List.of("CostPartMana", "CostPayLife", "CostMill", "CostDiscard", "CostSacrifice"), names);
        // A part the card doesn't have keeps its place after the others, and two of a kind are both kept.
        assertEquals(sorted, OneMove.printed(sorted, null));
        String twice = "Sac<1/Swamp> Sac<1/Forest>";
        assertEquals(3, OneMove.printed(new forge.game.cost.Cost(twice + " PayLife<2>", true).getCostParts(), twice)
                .size());
    }

    @Test
    void theLineSaysWhatThePickPays() {
        assertEquals("Click the creature. That pays both.",
                CostWords.line("sacrifice which creature you control", 1, true, 2, false));
        assertEquals("Click the creature. Nothing is paid until everything is chosen.",
                CostWords.line("sacrifice which creature", 1, false, 3, false));
        assertEquals("Choose 3, then Done. That pays it all.",
                CostWords.line("exile which 3 cards from your graveyard", 3, true, 3, false));
        assertEquals("Click the card. Then pay the mana.",
                CostWords.line("discard which card", 1, true, 2, true));
        assertEquals("discard 4 cards", CostWords.chosen("discard which 4 cards", List.of("A", "B", "C", "D")));
        assertEquals("exile Shock and Opt", CostWords.chosen("exile which 2 cards", List.of("Shock", "Opt")));
        assertNull(CostWords.chosen("pay which life", List.of("A")));
    }

    private static Map<String, Integer> from(Object... pairs) {
        Map<String, Integer> out = new LinkedHashMap<>();
        for (int i = 0; i < pairs.length; i += 2) {
            out.put((String) pairs[i], (Integer) pairs[i + 1]);
        }
        return out;
    }

    @Test
    void extraVotesNameWhatGivesThem() {
        assertEquals("Ballot Broker lets you vote an additional time.", VoteWords.extra(from("Ballot Broker", 1), 1));
        assertEquals("Your 2 Ballot Brokers let you vote up to 2 additional times.",
                VoteWords.extra(from("Ballot Broker", 2), 2));
        assertEquals("Ballot Broker and The Valeyard let you vote up to 2 additional times.",
                VoteWords.extra(from("Ballot Broker", 1, "The Valeyard", 1), 2));
        assertEquals("You may vote an additional time.", VoteWords.extra(Map.of(), 1));
    }

    @Test
    void theEnginesWordsReadAsEnglish() {
        assertEquals("another creature", PlainWords.counted(1, "another creature"));
        assertEquals("pay 1 life, sacrifice another creature",
                CostSentences.costInSentence("Pay 1 life, Sacrifice another creature"));
        assertEquals("{1}{B}, {T}, sacrifice a Goat", CostSentences.costInSentence("{1}{B}, {T}, Sacrifice a Goat"));
        assertEquals("Search your library for an Island or Swamp card",
                PlainWords.articles("Search your library for a Island or Swamp card"));
        // Right already, so left alone: by the sound, and the A that is no article.
        for (String right : List.of("a Unicorn", "a unique card", "a one", "a European Forest", "an Island",
                "Enterprise-A or", "a use")) {
            assertEquals(right, PlainWords.articles(right));
        }
    }

    @Test
    void theLabsDealReachesTheGraveyardAndCounters() {
        LabDeal deal = LabDeal.read(JsonParser.parseString(
                "{\"labDeal\":{\"graveyard\":[\"S\"],\"counters\":[\"me:ENERGY:4\"]}}").getAsJsonObject());
        assertEquals(List.of("S1"), deal.takeGraveyard(new ArrayList<>(List.of("I1", "S1", "S2")), s -> s.substring(0, 1)));
        assertEquals(List.of("me:ENERGY:4"), deal.counters);
    }
}
