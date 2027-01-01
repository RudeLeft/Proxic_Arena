package net.barnflix.proxic.worker.game.ask;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.game.GameActionUtil;
import forge.game.card.Card;
import forge.game.card.CardCollection;
import forge.game.cost.Cost;
import forge.game.keyword.Keyword;
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.game.pay.CostPicks;
import net.barnflix.proxic.worker.game.report.EngineWords;
import net.barnflix.proxic.worker.game.run.DecisionGate;
import net.barnflix.proxic.worker.game.run.RealCardsTest;

import java.util.List;
import java.util.concurrent.atomic.AtomicReference;

/** An extra cost is asked by what it does, once, beside its card. */
class ExtraCostWordsTest extends RealCardsTest {

    private SpellAbility spell(String name, ZoneType from) {
        SpellAbility sa = put(alice, name, from).getFirstSpellAbility();
        sa.setActivatingPlayer(alice);
        return sa;
    }

    private String[] optional(String name, ZoneType from) {
        SpellAbility sa = spell(name, from);
        ExtraCostWords.Asked asked = ExtraCostWords.of(sa, GameActionUtil.getOptionalCostValues(sa).get(0));
        return asked == null ? null : new String[] {asked.title(), asked.line(), asked.yes()};
    }

    @Test
    void anOptionalCostSaysWhatItDoes() {
        newGameWithControllers();
        assertEquals(List.of("Promise a gift?", "Your opponent draws a card.", "Promise it"),
                List.of(optional("Kitnap", ZoneType.Hand)));
        assertEquals("Discard a card to cast it?", optional("Radical Idea", ZoneType.Graveyard)[0]);
        assertEquals("Discard a land to cast it?", optional("Flame Jab", ZoneType.Graveyard)[0]);
        assertEquals(List.of("Bargain?", "Sacrifice an artifact, enchantment or token.", "Bargain"),
                List.of(optional("Archon's Glory", ZoneType.Hand)));
        assertEquals(List.of("Use teamwork?", "Tap other creatures with 4 power in all.", "Use teamwork"),
                List.of(optional("HULK SMASH!", ZoneType.Hand)));
        assertNull(optional("Burst Lightning", ZoneType.Hand), "kicker is a word players know");
    }

    @Test
    void aGiftOnTheStackNamesWhoGetsIt() {
        newGameWithControllers();
        Card kitnap = put(alice, "Kitnap", ZoneType.Battlefield);
        assertEquals("Gift a card to your opponent", EngineWords.promised("Gift a a card to null", kitnap));
        kitnap.setPromisedGift(bob);
        assertEquals("Gift a card to " + bob.getName(), EngineWords.promised("Gift a a card to null", kitnap));
    }

    @Test
    void casualtySaysTheCopyAndItsTarget() {
        newGameWithControllers();
        SpellAbility sa = spell("Make Disappear", ZoneType.Hand);
        ExtraCostWords.Asked asked = ExtraCostWords.once(sa, sa.getHostCard().getKeywords(Keyword.CASUALTY).iterator().next(),
                new Cost("Sac<1/Creature>", false));
        assertEquals("Sacrifice a creature to copy it?", asked.title());
        assertEquals("The copy can have a new target.", asked.line());
        assertEquals("Sacrifice", asked.yes());
    }

    @Test
    void energyIsSaidOnce() throws Exception {
        newGameWithControllers();
        SpellAbility sa = spell("Harnessed Lightning", ZoneType.Hand);
        MatchController seat = (MatchController) alice.getController();
        for (int pays : new int[] {0, 3}) {
            AtomicReference<Integer> said = new AtomicReference<>();
            Thread asks = onItsOwnThread(() -> said.set(seat.chooseNumber(sa, "Choose amount of energy to pay", 0, 3)));
            DecisionGate.Pending q = nextQuestion();
            answer(q, q.options().stream().filter(id -> id.endsWith(":" + pays)).findFirst().orElseThrow());
            asks.join(5000);
            assertEquals(pays, said.get());
            assertTrue(seat.energyAgreed(sa, pays), "its payment asks nothing more");
            assertFalse(seat.energyAgreed(sa, pays), "the next payment asks");
        }
    }

    @Test
    void fireballStopsAtWhatCanBePaid() throws Exception {
        newGameWithControllers();
        for (int i = 0; i < 5; i++) {
            put(alice, "Mountain", ZoneType.Battlefield);
        }
        Card bears = put(bob, "Grizzly Bears", ZoneType.Battlefield);
        SpellAbility sa = spell("Fireball", ZoneType.Hand);
        sa.setXManaCostPaid(4);
        MatchController seat = (MatchController) alice.getController();
        AtomicReference<Boolean> chosen = new AtomicReference<>();
        Thread cast = onItsOwnThread(() -> chosen.set(seat.chooseTargetsFor(sa)));
        DecisionGate.Pending first = nextQuestion();
        assertTrue(first.options().contains("target:player:1"));
        answer(first, "target:card:" + bears.getId());
        // 4 for X and 1 for {R}: a second target would cost 1 more.
        DecisionGate.Pending then = nextQuestion(first.decisionId());
        assertFalse(then.options().stream().anyMatch(id -> id.startsWith("target:player:")), then.options().toString());
        answer(then, CostPicks.DONE);
        cast.join(5000);
        assertTrue(chosen.get());
        assertEquals(1, sa.getTargets().size());
    }

    @Test
    void harmonizeIsOneClickOnACreature() throws Exception {
        newGameWithControllers();
        Card bears = put(alice, "Grizzly Bears", ZoneType.Battlefield);
        Card wall = put(alice, "Wall of Wood", ZoneType.Battlefield);
        SpellAbility sa = GameActionUtil.getAlternativeCosts(spell("Roamer's Routine", ZoneType.Graveyard), alice, false)
                .stream().filter(SpellAbility::isHarmonize).findFirst().orElseThrow();
        MatchController seat = (MatchController) alice.getController();
        AtomicReference<Integer> power = new AtomicReference<>();
        Thread cast = onItsOwnThread(() -> power.set(seat.chooseNumber(sa, "Choose power of creature to tap", 0, 2)));
        DecisionGate.Pending q = nextQuestion();
        assertNotNull(q);
        assertEquals("Tap a creature to pay less? You pay 1 less for each power it has.", q.prompt());
        assertEquals(List.of("card:" + bears.getId()), List.copyOf(q.options()), "a Wall with no power pays nothing");
        answer(q, "card:" + bears.getId());
        cast.join(5000);
        assertEquals(2, power.get());
        assertSame(bears, seat.harmonizeTap(sa, new CardCollection(List.of(wall, bears))), "not asked again");
        assertNull(seat.harmonizeTap(sa, new CardCollection(wall)), "gone meanwhile: the cost asks");
    }
}
