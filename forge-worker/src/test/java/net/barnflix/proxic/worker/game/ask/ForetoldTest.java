package net.barnflix.proxic.worker.game.ask;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.game.card.Card;
import forge.game.phase.PhaseType;
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.game.run.RealCardsTest;

/**
 * The owner's choice: a foretold Saw It Coming is offered
 * when there is a spell to counter, and left out (greyed, "No spell to
 * counter") when there is none. Once a real game did the reverse:
 * the face-down card was held to sorcery timing (a face-down card is no
 * instant), and Forge's hasCandidates says "yes" to any stack target.
 * The real click is frontend/e2e/match-deep-dive-7.spec.ts.
 */
class ForetoldTest extends RealCardsTest {

    /** Alice foretold Saw It Coming on turn 1 (as Forge's foretell leaves it); it is now turn 3, main phase. */
    private Card foretoldGame(boolean alicesTurn) {
        newGameWithControllers();
        for (int i = 0; i < 3; i++) {
            put(alice, "Island", ZoneType.Battlefield);
        }
        Card saw = put(alice, "Saw It Coming", ZoneType.Exile);
        // What CardFactoryUtil's foretell ability does on resolving.
        saw.setForetold(true);
        saw.turnFaceDown(true);
        saw.addMayLookFaceDownExile(alice);
        saw.setTurnInZone(1);
        game.getPhaseHandler().devModeSet(PhaseType.MAIN1, alicesTurn ? alice : bob, 3);
        return saw;
    }

    /** Bob's Lightning Bolt at Alice, on the stack. */
    private void boltOnTheStack() {
        Card bolt = put(bob, "Lightning Bolt", ZoneType.Hand);
        SpellAbility sa = bolt.getFirstSpellAbility();
        sa.setActivatingPlayer(bob);
        sa.getTargets().add(alice);
        game.getStack().add(sa);
    }

    /** The foretold cast Forge offers Alice (its alternative cost from exile). */
    private SpellAbility foretoldCast(Card saw) {
        return game.findById(saw.getId()).getAllPossibleAbilities(alice, true).stream()
                .filter(SpellAbility::isForetold).findFirst()
                .orElseThrow(() -> new AssertionError("Forge offers no foretold cast"));
    }

    /** A spell on the stack: the foretold card can be cast, at instant speed, on Alice's turn or Bob's. */
    @Test
    void aSpellOnTheStackCanBeCountered() {
        for (boolean alicesTurn : new boolean[] {true, false}) {
            Card saw = foretoldGame(alicesTurn);
            boltOnTheStack();
            SpellAbility cast = foretoldCast(saw);
            assertTrue(CanPay.allowedNow(cast, alice),
                    "offered with a spell to counter (" + (alicesTurn ? "Alice's" : "Bob's") + " turn)");
            assertNull(WhyNot.targetless(cast), "it has a spell to target");
        }
    }

    /** Nothing on the stack: left out for want of a target, with the card's own reason. */
    @Test
    void anEmptyStackHasNothingToCounter() {
        Card saw = foretoldGame(true);
        SpellAbility cast = foretoldCast(saw);
        SpellAbility step = WhyNot.targetless(cast);
        assertNotNull(step, "nothing to counter: not offered live");
        assertEquals("No spell to counter", Modes.cantChooseWhy(step.getDescription(), true));
        // The same in hand: "Counter target spell" has nothing to target.
        Card inHand = put(alice, "Saw It Coming", ZoneType.Hand);
        SpellAbility fromHand = inHand.getFirstSpellAbility();
        fromHand.setActivatingPlayer(alice);
        assertNotNull(WhyNot.targetless(fromHand), "in hand too");
    }
}
