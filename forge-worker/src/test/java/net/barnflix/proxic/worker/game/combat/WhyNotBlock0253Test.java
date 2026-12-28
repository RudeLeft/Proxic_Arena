package net.barnflix.proxic.worker.game.combat;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.game.card.Card;
import forge.game.combat.Combat;
import forge.game.phase.PhaseType;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.game.ask.WhyNot;
import net.barnflix.proxic.worker.game.run.RealCardsTest;

import java.util.List;

/** Spec 0253 -- only a creature that can block an attacker is offered, and the rest say which rule stops them. */
class WhyNotBlock0253Test extends RealCardsTest {

    private Combat combat;

    @BeforeEach
    void aliceAttacks() {
        newGame();
        game.getPhaseHandler().devModeSet(PhaseType.COMBAT_DECLARE_BLOCKERS, alice);
        combat = new Combat(alice);
    }

    private Card attacker(String name) {
        Card card = onBattlefield(alice, name);
        combat.addAttacker(card, bob);
        return card;
    }

    private String why(Card blocker) {
        game.getAction().checkStaticAbilities();
        assertFalse(CombatChoices.offered(blocker, combat), blocker + " is not offered");
        return WhyNot.block(blocker, combat.getAttackers());
    }

    @Test
    void aRingBearerAndAStrongerCreature() {
        Card frodo = attacker("Frodo Baggins");
        alice.createTheRing(null);
        alice.setRingLevel(1);
        alice.setRingBearer(frodo);
        assertEquals("It can't block Frodo Baggins: a Ring-bearer can't be blocked by creatures with greater power.",
                why(onBattlefield(bob, "Hill Giant")));
        assertTrue(CombatChoices.offered(onBattlefield(bob, "Eager Cadet"), combat), "power 1 may block it");
    }

    @Test
    void aKeywordSaysItsRule() {
        attacker("Wind Drake");
        assertEquals("Wind Drake can't be blocked except by creatures with flying or reach.",
                why(onBattlefield(bob, "Grizzly Bears")));
        assertTrue(CombatChoices.offered(onBattlefield(bob, "Giant Spider"), combat), "reach");
    }

    @Test
    void theCardsOwnWords() {
        attacker("Slither Blade");
        assertEquals("Slither Blade can't be blocked.", why(onBattlefield(bob, "Grizzly Bears")));
    }

    @Test
    void twoAttackersEachWithItsReason() {
        Card drake = attacker("Wind Drake");
        Card bears = onBattlefield(bob, "Grizzly Bears");
        attacker("Slither Blade");
        assertEquals("Wind Drake can't be blocked except by creatures with flying or reach. Slither Blade can't be blocked.",
                why(bears));
        attacker("Hill Giant");
        assertTrue(CombatChoices.offered(bears, combat), "it can block the Giant");
        assertEquals("Wind Drake can't be blocked except by creatures with flying or reach.",
                WhyNot.block(bears, List.of(drake)));
    }

    @Test
    void tappedComesFirst() {
        attacker("Wind Drake");
        Card bears = onBattlefield(bob, "Grizzly Bears");
        bears.setTapped(true);
        assertEquals("It's tapped, so it can't block.", why(bears));
    }
}
