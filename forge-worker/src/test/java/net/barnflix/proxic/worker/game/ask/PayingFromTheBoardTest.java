package net.barnflix.proxic.worker.game.ask;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.game.card.Card;
import forge.card.mana.ManaCost;
import forge.card.mana.ManaCostParser;
import forge.game.mana.ManaCostBeingPaid;
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.game.pay.ManaPayment;
import net.barnflix.proxic.worker.game.run.DecisionGate;
import net.barnflix.proxic.worker.game.run.RealCardsTest;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

/** Paying a cost from real cards: what is offered, what counts as paid, and the numbers offered for it. */
class PayingFromTheBoardTest extends RealCardsTest {

    /** Pays [cost] for [spell], answering each question with the first of [wanted] offered. */
    private boolean pays(String cost, Card spell, List<String> wanted, List<String> asked) throws Exception {
        SpellAbility sa = spell.getFirstSpellAbility();
        sa.setActivatingPlayer(alice);
        CompletableFuture<Boolean> paid = new CompletableFuture<>();
        onItsOwnThread(() -> {
            try {
                paid.complete(new ManaPayment(host, alice.getController(), alice, 1, 1)
                        .pay(new ManaCostBeingPaid(new ManaCost(new ManaCostParser(cost))), sa));
            } catch (Throwable e) {
                paid.completeExceptionally(e);
            }
        });
        long last = -1;
        for (int i = 0; i < 1000 && !paid.isDone(); i++) {
            DecisionGate.Pending q = host.gate().pending();
            if (q == null || q.decisionId() == last) {
                Thread.sleep(10);
                continue;
            }
            last = q.decisionId();
            asked.addAll(q.options());
            answer(q, wanted.stream().filter(q.options()::contains).findFirst().orElse(null));
        }
        return paid.get(1, TimeUnit.SECONDS);
    }

    @Test
    void lifeThatIsGoneByTheEndDoesNotPay() throws Exception {
        newGameWithControllers();
        Card confluence = put(alice, "Mana Confluence", ZoneType.Battlefield);
        Card dismember = put(alice, "Dismember", ZoneType.Hand);
        alice.setLife(2, null);
        // 2 life for the symbol, then 1 for the Confluence's mana: 1 is left, not 2.
        List<String> asked = new ArrayList<>();
        assertFalse(pays("BP B", dismember, List.of("mana:life:phyrexian", "mana:card:" + confluence.getId(), "confirm:yes"), asked),
                "the 2 life could not be paid");
        assertTrue(confluence.isTapped() && alice.getLife() == 1, "the Confluence was used: " + asked + " life " + alice.getLife());
    }

    @Test
    void landsThatMakeTheWrongManaCanAllBeTapped() throws Exception {
        newGameWithControllers();
        put(alice, "Contamination", ZoneType.Battlefield); // every land makes {B} instead
        List<String> islands = new ArrayList<>();
        for (int i = 0; i < 10; i++) {
            islands.add("mana:card:" + put(alice, "Island", ZoneType.Battlefield).getId());
        }
        assertFalse(pays("U", put(alice, "Opt", ZoneType.Hand), islands, new ArrayList<>()), "no {U} was made");
        assertEquals(10, alice.getManaPool().totalMana(), "every Island was tapped, and the match went on");
    }

    @Test
    void manaThatMayNotBeSpentOnItIsNotOffered() throws Exception {
        newGameWithControllers();
        Card workshop = put(alice, "Mishra's Workshop", ZoneType.Battlefield);
        SpellAbility three = workshop.getManaAbilities().get(0);
        three.setActivatingPlayer(alice);
        three.resolve();
        assertEquals(3, alice.getManaPool().totalMana(), "three {C}, for artifact spells only");
        List<String> asked = new ArrayList<>();
        assertFalse(pays("1", put(alice, "Opt", ZoneType.Hand), List.of(), asked));
        assertTrue(asked.isEmpty(), "nothing could pay, so nothing is asked: " + asked);
        assertTrue(pays("1", put(alice, "Sol Ring", ZoneType.Hand), List.of("mana:pool:C"), asked));
    }

    @Test
    void aBigManaMakerCountsForAllItMakes() throws Exception {
        newGameWithControllers();
        put(alice, "Gaea's Cradle", ZoneType.Battlefield);
        for (int i = 0; i < 14; i++) {
            put(alice, "Grizzly Bears", ZoneType.Battlefield);
        }
        Card blaze = put(alice, "Blaze", ZoneType.Hand);
        SpellAbility sa = blaze.getFirstSpellAbility();
        sa.setActivatingPlayer(alice);
        Thread t = onItsOwnThread(() -> alice.getController().announceRequirements(sa, 0, Integer.MAX_VALUE, "X"));
        DecisionGate.Pending q = nextQuestion();
        assertNotNull(q);
        assertTrue(q.options().contains("number:14"), "14 creatures, 14 mana: " + q.options());
        answer(q, null);
        t.join(2000);
    }

    @Test
    void aKnownMostIsOfferedWhole() throws Exception {
        newGameWithControllers();
        Card deluge = put(alice, "Toxic Deluge", ZoneType.Hand);
        SpellAbility sa = deluge.getFirstSpellAbility();
        sa.setActivatingPlayer(alice);
        Thread t = onItsOwnThread(() -> alice.getController().chooseNumber(sa, "Pay how much life?", 0, 70));
        DecisionGate.Pending q = nextQuestion();
        assertNotNull(q);
        assertTrue(q.options().contains("number:64"), "not only 0 to 9: " + q.options());
        answer(q, "number:1");
        t.join(2000);
    }

    @Test
    void aCreatureThatCanPayNothingOwedIsNotOfferedForConvoke() throws Exception {
        newGameWithControllers();
        Card bears = put(alice, "Grizzly Bears", ZoneType.Battlefield);
        Card lions = put(alice, "Savannah Lions", ZoneType.Battlefield);
        SpellAbility sa = put(alice, "Chord of Calling", ZoneType.Hand).getFirstSpellAbility();
        sa.setActivatingPlayer(alice);
        Thread t = onItsOwnThread(() -> alice.getController().chooseCardsForConvokeOrImprovise(sa,
                new ManaCost(new ManaCostParser("G G")), new forge.game.card.CardCollection(List.of(bears, lions)),
                false, true, null));
        DecisionGate.Pending q = nextQuestion();
        assertNotNull(q);
        assertTrue(q.options().contains("card:" + bears.getId()));
        assertFalse(q.options().contains("card:" + lions.getId()), "a white creature pays no {G}");
        answer(q, null);
        t.join(2000);
    }
}
