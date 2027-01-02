package net.barnflix.proxic.worker.game.combat;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.game.card.Card;
import forge.game.combat.Combat;
import forge.game.combat.CombatUtil;
import forge.game.phase.PhaseType;
import forge.game.zone.ZoneType;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.game.run.RealCardsTest;

/** An attack the engine would refuse for ever, because it still counts a creature that is gone. */
class AttackRefreshTest extends RealCardsTest {

    @Test
    void aCreatureThatIsGoneNeedNotAttack() {
        newGameWithControllers();
        put(bob, "Grand Melee", ZoneType.Battlefield); // all creatures attack each combat if able
        Card stays = put(alice, "Grizzly Bears", ZoneType.Battlefield);
        Card goes = put(alice, "Hill Giant", ZoneType.Battlefield);
        stays.setSickness(false);
        goes.setSickness(false);
        game.getAction().checkStaticAbilities();
        game.getPhaseHandler().devModeSet(PhaseType.COMBAT_DECLARE_ATTACKERS, alice);
        Combat combat = new Combat(alice);
        game.getPhaseHandler().setCombat(combat);
        alice.getZone(ZoneType.Battlefield).remove(goes);
        combat.addAttacker(stays, bob);
        assertFalse(CombatUtil.validateAttackers(combat), "the Giant is still counted");

        Attacks.refresh(combat);

        assertTrue(CombatUtil.validateAttackers(combat), "everyone who can attack does");
        assertTrue(combat.isAttacking(stays), "and still attacks");
    }
}
