package net.barnflix.proxic.worker.game.ask;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;

import forge.game.GameActionUtil;
import forge.game.card.Card;
import forge.game.card.CardCollection;
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;
import org.junit.jupiter.api.Test;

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
        assertNull(optional("Burst Lightning", ZoneType.Hand), "kicker is a word players know");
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
