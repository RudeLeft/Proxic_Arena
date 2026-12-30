package net.barnflix.proxic.worker.game.ask;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import forge.game.ability.ApiType;
import forge.game.card.Card;
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.game.run.DecisionGate;
import net.barnflix.proxic.worker.game.run.RealCardsTest;

import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

/**
 * The owner's choice: Pain's Reward's starting bid can't be
 * passed.
 *
 * Forge's BidLifeEffect asks the caster's opening bid with
 * announceRequirements while the spell resolves, and unboxes the answer into
 * an int: a pass (null) was a NullPointerException that failed the match.
 * The question is mandatory, worded as a bid;
 * topping the bid stays an optional yes/no for each player.
 */
class StartingBidTest extends RealCardsTest {

    private static String option(DecisionGate.Pending q, String label, Map<String, String> labels) {
        return q.options().stream().filter(o -> label.equalsIgnoreCase(labels.get(o))).findFirst()
                .orElseThrow(() -> new AssertionError("no option '" + label + "' in " + labels));
    }

    /**
     * The crash path, resolved by Forge's own BidLifeEffect: the
     * opening bid is asked of Alice only, mandatory (a pass is refused, so it
     * never reaches the int), worded as a bid with the card's own line and
     * opening at 0; Bob may not answer it. Her bid of 3 stands when both
     * decline to top it -- each asked an optional yes/no -- and she loses 3
     * life and draws.
     */
    @Test
    void theStartingBidHasNoPassAndTheGameGoesOn() throws Exception {
        newGameWithControllers();
        for (int i = 0; i < 6; i++) {
            put(alice, "Swamp", ZoneType.Library);
        }
        Card reward = put(alice, "Pain's Reward", ZoneType.Hand);
        SpellAbility sa = reward.getFirstSpellAbility();
        assertEquals(ApiType.BidLife, sa.getApi());
        sa.setActivatingPlayer(alice);

        AtomicReference<Map<String, String>> labels = new AtomicReference<>();
        AtomicReference<JsonObject> arranged = new AtomicReference<>();
        whenAsked((pending, l) -> {
            labels.set(l);
            arranged.set(host.questionFacts.arrange());
        });
        AtomicReference<Throwable> failed = new AtomicReference<>();
        Thread run = new Thread(() -> sa.getApi().getSpellEffect().resolve(sa));
        run.setDaemon(true);
        run.setUncaughtExceptionHandler((t, e) -> failed.set(e));
        run.start();

        DecisionGate.Pending q = nextQuestion();
        assertNotNull(q, "the starting bid is asked");
        assertEquals("announceRequirements", q.kind());
        assertEquals(1, q.authorisedSeat());
        assertEquals(1, q.actedForSeat());
        assertTrue(q.mandatory(), "no Pass: the spell is resolving and the caster must open");
        assertEquals("Your starting bid for Pain's Reward.", q.prompt());
        assertEquals("number:0", q.options().get(0), "a bid of 0 is allowed and comes first");
        assertEquals("Bid 3 life", labels.get().get("number:3"));
        JsonObject number = arranged.get().getAsJsonObject("number");
        assertEquals("bid", number.get("counts").getAsString());
        assertEquals("Each player may bid life. You start the bidding with a bid of any number.",
                number.get("says").getAsString());
        assertFalse(number.has("canMake"), "a bid has no mana and no 'most you can pay'");

        // The crash path: a pass is refused, not handed to Forge as null.
        assertNotNull(host.gate().submit(new DecisionGate.Response(q.decisionId(), 1, q.stateVersion(), null)),
                "a pass on the starting bid is refused");
        assertNotNull(host.gate().submit(new DecisionGate.Response(q.decisionId(), 2, q.stateVersion(), "number:3")),
                "Bob may not answer Alice's bid");
        assertNull(host.gate().submit(new DecisionGate.Response(q.decisionId(), 1, q.stateVersion(), "number:3")));

        // Topping the bid stays optional, for each player in turn: both decline.
        java.util.Set<Integer> askedToTop = new java.util.HashSet<>();
        long last = q.decisionId();
        while (run.isAlive()) {
            DecisionGate.Pending top = nextQuestion(last);
            if (top == null) {
                break;
            }
            assertEquals("confirmBidAction", top.kind());
            // A yes/no: answered either way. The buttons say what happens,
            // "Top the bid" / "Don't top it", and the question is the prompt.
            assertEquals("Top the bid", labels.get().get("confirm:yes"), "topping the bid is offered");
            assertTrue(top.prompt().startsWith("Top the bid? "), top.prompt());
            askedToTop.add(top.authorisedSeat());
            assertNull(host.gate().submit(new DecisionGate.Response(top.decisionId(), top.authorisedSeat(),
                    top.stateVersion(), option(top, "Don't top it", labels.get()))));
            last = top.decisionId();
        }
        run.join(5000);
        assertFalse(run.isAlive(), "the spell finished resolving");
        assertNull(failed.get(), "the resolution did not fail: " + failed.get());
        assertEquals(java.util.Set.of(1, 2), askedToTop, "each player was asked whether to top the bid");
        assertEquals(17, alice.getLife(), "Alice's bid of 3 stood");
        // Pain's Reward itself never left the hand here (resolved directly), so 1 + 4.
        assertEquals(5, alice.getCardsIn(ZoneType.Hand).size(), "and she drew four");
    }

    /**
     * Narrow: a real X while being cast (Fireball) still offers
     * its pass, which backs out of the cast, and keeps its X words.
     */
    @Test
    void anXBeingCastKeepsItsPass() throws Exception {
        newGameWithControllers();
        Card fireball = put(alice, "Fireball", ZoneType.Hand);
        SpellAbility sa = fireball.getFirstSpellAbility();
        sa.setActivatingPlayer(alice);
        assertFalse(Numbers.isStartingBid(sa));
        AtomicReference<Map<String, String>> labels = new AtomicReference<>();
        AtomicReference<JsonObject> arranged = new AtomicReference<>();
        whenAsked((pending, l) -> {
            labels.set(l);
            arranged.set(host.questionFacts.arrange());
        });
        AtomicReference<Integer> answer = new AtomicReference<>(-1);
        MatchController controller = (MatchController) alice.getController();
        Thread run = onItsOwnThread(() -> answer.set(controller.announceRequirements(sa, 0, 5, "X")));
        DecisionGate.Pending q = nextQuestion();
        assertNotNull(q);
        assertFalse(q.mandatory(), "an X being cast can be backed out of");
        assertEquals("X = 2", labels.get().get("number:2"));
        assertFalse(arranged.get().getAsJsonObject("number").has("counts"), "an X sends no 'counts'");
        assertNull(host.gate().submit(new DecisionGate.Response(q.decisionId(), 1, q.stateVersion(), null)));
        run.join(5000);
        assertNull(answer.get(), "the pass reaches Forge as null: the cast is unwound");
    }

    /** The bid's words: the card's own sentences, whichever it has. */
    @Test
    void theBidSentenceIsTheCardsOwn() {
        String oracle = "Each player may bid life. You start the bidding with a bid of any number. In turn order, "
                + "each player may top the high bid.";
        assertEquals("Each player may bid life. You start the bidding with a bid of any number.",
                Numbers.bidSentence(oracle));
        assertEquals("You start the bidding with a bid of any number.",
                Numbers.bidSentence("You start the bidding with a bid of any number."));
        assertNull(Numbers.bidSentence("Draw a card."));
    }
}
