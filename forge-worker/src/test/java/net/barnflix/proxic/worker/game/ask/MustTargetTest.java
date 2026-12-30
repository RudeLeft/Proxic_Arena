package net.barnflix.proxic.worker.game.ask;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.game.card.Card;
import forge.game.card.CardCollection;
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.game.run.DecisionGate;
import net.barnflix.proxic.worker.game.run.RealCardsTest;

import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Must-target and choose-a-source follow the rules.
 *
 * Must-target: with an opponent's Standard Bearer ("must choose at least one
 * Flagbearer if able"), offering every legal target would be wrong: the engine
 * refuses a target list without the Flagbearer and takes the spell back, and
 * with its message dropped the spell goes back to the hand with no reason.
 * Choose-a-source: the engine's source chooser puts its list
 * headings ("--PERMANENTS:--") in as fake cards, which must never be offered
 * as buttons; the engine re-asks on one, forever for the Lab's default answer.
 */
class MustTargetTest extends RealCardsTest {

    /**
     * Bob's Standard Bearer and Grizzly Bears on the battlefield:
     * Alice's Shock is offered Standard Bearer alone (no Bears, no player, as
     * the engine's own client offers it), a click on the Bears says why, and
     * choosing Standard Bearer goes on.
     */
    @Test
    void onlyTheFlagbearerIsOffered() throws Exception {
        newGameWithControllers();
        Card bearer = put(bob, "Standard Bearer", ZoneType.Battlefield);
        Card bears = put(bob, "Grizzly Bears", ZoneType.Battlefield);
        Card shock = put(alice, "Shock", ZoneType.Hand);
        SpellAbility sa = shock.getFirstSpellAbility();
        sa.setActivatingPlayer(alice);
        AtomicReference<Map<String, String>> labels = new AtomicReference<>();
        AtomicReference<Map<String, String>> why = new AtomicReference<>();
        whenAsked((pending, l) -> {
            labels.set(l);
            why.set(host.questionFacts.unavailable());
        });
        MatchController controller = (MatchController) alice.getController();
        AtomicReference<Boolean> chosen = new AtomicReference<>();
        Thread t = onItsOwnThread(() -> chosen.set(controller.chooseTargetsFor(sa)));

        DecisionGate.Pending q = nextQuestion();
        assertNotNull(q, "Shock asks its target");
        assertEquals("chooseTargetsFor", q.kind());
        java.util.Set<String> targets = new java.util.HashSet<>(q.options());
        targets.remove(Targets.CANCEL_TARGETS);
        targets.removeIf(o -> o.startsWith("unpick:"));
        assertEquals(java.util.Set.of("target:card:" + bearer.getId()), targets,
                "Standard Bearer alone: " + labels.get());
        assertEquals("You must choose Standard Bearer if you can.", why.get().get("card:" + bears.getId()),
                "a click on the Bears says why");
        answer(q, "target:card:" + bearer.getId());
        t.join(5000);
        assertEquals(Boolean.TRUE, chosen.get());
        assertTrue(sa.getTargets().contains(bearer));
    }

    /** Narrow: with no Flagbearer, Shock offers the Bears and both players, as before. */
    @Test
    void withNoFlagbearerEveryTargetIsOffered() throws Exception {
        newGameWithControllers();
        Card bears = put(bob, "Grizzly Bears", ZoneType.Battlefield);
        Card shock = put(alice, "Shock", ZoneType.Hand);
        SpellAbility sa = shock.getFirstSpellAbility();
        sa.setActivatingPlayer(alice);
        MatchController controller = (MatchController) alice.getController();
        Thread t = onItsOwnThread(() -> controller.chooseTargetsFor(sa));
        DecisionGate.Pending q = nextQuestion();
        assertNotNull(q);
        assertTrue(q.options().contains("target:card:" + bears.getId()));
        assertTrue(q.options().contains("target:player:" + alice.getId()));
        assertTrue(q.options().contains("target:player:" + bob.getId()));
        answer(q, Targets.CANCEL_TARGETS);
        t.join(5000);
    }

    /**
     * A spell the engine's own client does not filter (two
     * targeting parts: Agony Warp), driven through the engine's own
     * SpellAbility.setupTargets: Alice chooses the Bears twice, the engine
     * refuses ("Not all target requirements are met.") and takes the spell
     * back, and the worker keeps that for Alice's next question instead of
     * dropping it.
     */
    @Test
    void aRefusedTargetListIsTold() throws Exception {
        newGameWithControllers();
        put(bob, "Standard Bearer", ZoneType.Battlefield);
        Card bears = put(bob, "Grizzly Bears", ZoneType.Battlefield);
        Card warp = put(alice, "Agony Warp", ZoneType.Hand);
        SpellAbility sa = warp.getFirstSpellAbility();
        sa.setActivatingPlayer(alice);
        assertFalse(Targets.canFilterMustTarget(sa), "the engine's client does not filter two parts");
        AtomicReference<Boolean> setUp = new AtomicReference<>();
        Thread t = onItsOwnThread(() -> setUp.set(sa.setupTargets()));
        long last = -1;
        for (int part = 0; part < 2; part++) {
            DecisionGate.Pending q = nextQuestion(last);
            assertNotNull(q, "part " + (part + 1) + " asks its target");
            assertTrue(q.options().contains("target:card:" + bears.getId()), "unfiltered: " + q.options());
            answer(q, "target:card:" + bears.getId());
            last = q.decisionId();
        }
        t.join(5000);
        assertEquals(Boolean.FALSE, setUp.get(), "the engine refuses targets without the Flagbearer");
        assertEquals("Agony Warp wasn't cast: you must choose a Flagbearer if you can.", host.questionFacts.takeRefused(1),
                "told on Alice's next question, not dropped");
        assertNull(host.questionFacts.takeRefused(2), "Bob is told nothing");
    }

    /** The refusal's words: a spell, an ability, and no rule found. */
    @Test
    void theRefusalWords() {
        assertEquals("Shock wasn't cast: you must choose a Flagbearer if you can.",
                Targets.mustTargetRefused("Shock", true, List.of("a Flagbearer")));
        assertEquals("Prodigal Sorcerer's ability wasn't used: you must choose a Flagbearer if you can.",
                Targets.mustTargetRefused("Prodigal Sorcerer", false, List.of("a Flagbearer")));
        assertEquals("Shock wasn't cast: not all of its targets were allowed.",
                Targets.mustTargetRefused("Shock", true, List.of()));
        assertEquals("You must choose Standard Bearer or Coalition Honor Guard if you can.",
                Targets.mustChooseWords(List.of("Standard Bearer", "Coalition Honor Guard")));
        assertFalse(ToldValues.isTargetsRefused(null, "Bob chose white."));
    }

    /**
     * The source chooser's headings are never offered: the list
     * the engine's ChooseSourceEffect builds (a "--PERMANENTS:--" fake card
     * before the Bears, "--SPELLS ON THE STACK:--" before a stack card) comes
     * out as the real cards only, and the question stays required.
     */
    @Test
    void theSourceChoosersHeadingsAreNotOffered() throws Exception {
        newGameWithControllers();
        Card bears = put(bob, "Grizzly Bears", ZoneType.Battlefield);
        Card way = put(alice, "Harm's Way", ZoneType.Hand);
        Card permanents = new Card(-1, game);
        permanents.setName("--PERMANENTS:--");
        Card spells = new Card(-2, game);
        spells.setName("--SPELLS ON THE STACK:--");
        CardCollection list = new CardCollection();
        list.add(permanents);
        list.add(bears);
        list.add(spells);
        list.add(way);
        assertTrue(OneChoice.isListHeading(permanents));
        assertFalse(OneChoice.isListHeading(bears));
        AtomicReference<Map<String, String>> labels = new AtomicReference<>();
        whenAsked((pending, l) -> {
            labels.set(l);
        });
        SpellAbility sa = way.getFirstSpellAbility();
        sa.setActivatingPlayer(alice);
        MatchController controller = (MatchController) alice.getController();
        AtomicReference<Card> chosen = new AtomicReference<>();
        Thread t = onItsOwnThread(() -> chosen.set(
                controller.chooseSingleEntityForEffect(list, sa, "Choose a source", null)));
        DecisionGate.Pending q = nextQuestion();
        assertNotNull(q);
        assertEquals("chooseSingleEntityForEffect", q.kind());
        assertEquals(List.of("card:" + bears.getId(), "card:" + way.getId()), q.options(),
                "the real sources only: " + labels.get());
        assertFalse(labels.get().values().stream().anyMatch(l -> l.startsWith("--")), "no heading: " + labels.get());
        assertTrue(q.mandatory(), "a source must be chosen");
        answer(q, q.options().get(0));
        t.join(5000);
        assertEquals(bears, chosen.get());
    }
}
