package net.barnflix.proxic.worker.game.ask;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import forge.game.card.Card;
import forge.game.cost.CostDiscard;
import forge.game.player.DelayedReveal;
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.game.pay.MatchCostDecision;
import net.barnflix.proxic.worker.game.report.PlayLog;
import net.barnflix.proxic.worker.game.run.DecisionGate;
import net.barnflix.proxic.worker.game.run.RealCardsTest;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

/**
 * The owner's choice: the worker's half of
 * four things: one count on a cost of several cards, the per-target
 * cost a spell's own card adds, the search's sentence not sent
 * past what is shown and the play log's overflow line.
 */
class CostsAndCountsTest extends RealCardsTest {

    /**
     * Anurid Brushhopper's "Discard two cards": the
     * question says whose cost it is and what, and no "(1 of 2)": the window has
     * its own count ("0 of 2", from the picking sent with it).
     */
    @Test
    void aCostOfTwoCardsSaysOneCount() throws Exception {
        newGameWithControllers();
        Card hopper = put(alice, "Anurid Brushhopper", ZoneType.Battlefield);
        put(alice, "Island", ZoneType.Hand);
        put(alice, "Forest", ZoneType.Hand);
        put(alice, "Plains", ZoneType.Hand);
        SpellAbility sa = hopper.getSpellAbilities().stream()
                .filter(a -> a.getPayCosts() != null && a.getPayCosts().getCostParts().stream()
                        .anyMatch(CostDiscard.class::isInstance))
                .findFirst().orElseThrow();
        sa.setActivatingPlayer(alice);
        CostDiscard discard = sa.getPayCosts().getCostParts().stream().filter(CostDiscard.class::isInstance)
                .map(CostDiscard.class::cast).findFirst().orElseThrow();
        AtomicReference<JsonObject> picking = new AtomicReference<>();
        whenAsked((pending, labels) -> picking.set(host.questionFacts.picking()));
        MatchCostDecision costs = new MatchCostDecision(alice, false, sa, hopper, host, 1, 1);
        Thread t = onItsOwnThread(() -> costs.visit(discard));
        DecisionGate.Pending q = nextQuestion();
        assertNotNull(q, "the discard is asked");
        assertEquals("Anurid Brushhopper: discard 2 cards to pay its cost.", q.prompt());
        assertNotNull(picking.get(), "the window's own count is sent");
        assertEquals(2, picking.get().get("least").getAsInt());
        assertEquals(2, picking.get().get("most").getAsInt());
        answer(q, null);
        t.join(5000);
    }

    /** Asks [sa]'s targets on its caster's thread; returns the target window as published. */
    private JsonObject targetWindow(SpellAbility sa) throws Exception {
        AtomicReference<JsonObject> arrange = new AtomicReference<>();
        whenAsked((pending, labels) -> arrange.set(host.questionFacts.arrange()));
        MatchController controller = (MatchController) sa.getActivatingPlayer().getController();
        Thread t = onItsOwnThread(() -> controller.chooseTargetsFor(sa));
        DecisionGate.Pending q = nextQuestion();
        assertNotNull(q, "the targets are asked");
        answer(q, Targets.CANCEL_TARGETS);
        t.join(5000);
        assertNotNull(arrange.get());
        return arrange.get().getAsJsonObject("targets");
    }

    /**
     * The cost of each target after the first, from
     * the spell's own cost rule: Fireball {1}, Officious Interrogation {W}{U},
     * a strive spell its strive cost; Lightning Bolt none.
     */
    @Test
    void eachExtraTargetsCostIsSentFromTheCardsOwnRule() throws Exception {
        newGameWithControllers();
        put(bob, "Grizzly Bears", ZoneType.Battlefield);
        Map<String, String> want = new java.util.LinkedHashMap<>();
        want.put("Fireball", "{1}");
        want.put("Officious Interrogation", "{W}{U}");
        want.put("Lightning Bolt", null);
        for (Map.Entry<String, String> e : want.entrySet()) {
            Card spell = put(alice, e.getKey(), ZoneType.Hand);
            SpellAbility sa = spell.getFirstSpellAbility();
            sa.setActivatingPlayer(alice);
            JsonObject targets = targetWindow(sa);
            if (e.getValue() == null) {
                assertFalse(targets.has("perTarget"), e.getKey() + ": " + targets);
            } else {
                assertEquals(e.getValue(), targets.get("perTarget").getAsString(), e.getKey());
            }
        }
        // Strive (a keyword Forge turns into the same rule): Launch the Fleet, "{1}".
        Card strive = put(alice, "Launch the Fleet", ZoneType.Hand);
        assertEquals("{1}", Targets.perTargetCost(strive.getFirstSpellAbility()));
    }

    /**
     * A reveal past what is shown (a library
     * search) says nothing: never "and 44 more"; a short one names every card.
     */
    @Test
    void aSearchOfTheWholeLibrarySaysNoCount() {
        newGameWithControllers();
        List<Card> library = new ArrayList<>();
        for (int i = 0; i < 20; i++) {
            library.add(put(alice, "Island", ZoneType.Library));
        }
        assertEquals("", Looking.revealed(new DelayedReveal(library, ZoneType.Library, alice.getView())));
        assertEquals("You are looking at Island, Island and Island.",
                Looking.revealed(new DelayedReveal(library.subList(0, 3), ZoneType.Library,
                        alice.getView())));
    }

    /**
     * A round past the log's limit ends on one line
     * with no count: "Lots more happened this round, too much to list here."
     */
    @Test
    void anOverfullRoundEndsOnOneLineWithNoCount() {
        newGameWithControllers();
        PlayLog log = new PlayLog(game, p -> p == alice ? 1 : p == bob ? 2 : null);
        for (int i = 0; i < PlayLog.ROUND_LIMIT + 12; i++) {
            log.rolled(i % 2 == 0 ? 1 : 2, null, 20, List.of(i % 20 + 1));
        }
        JsonArray lines = log.flush(1).get(1);
        assertNotNull(lines);
        String last = lines.get(lines.size() - 1).toString();
        assertTrue(last.contains("Lots more happened this round, too much to list here."), last);
        assertFalse(last.matches(".*\\d+ more.*"), last);
    }
}
