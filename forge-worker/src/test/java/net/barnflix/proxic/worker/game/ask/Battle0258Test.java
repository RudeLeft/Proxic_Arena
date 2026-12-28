package net.barnflix.proxic.worker.game.ask;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.game.card.Card;
import forge.game.replacement.ReplacementEffect;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.game.run.RealCardsTest;

import java.util.ArrayList;
import java.util.List;

/**
 * Spec 0258 item 16 (Phase 12 Decision 125) -- a battle entering asks no
 * "which effect applies": its protector and its defense counters both happen.
 * The game itself is scripts/check-battles.py (Invasion of Zendikar cast).
 */
class Battle0258Test extends RealCardsTest {

    @Test
    void invasionOfZendikarsTwoEffectsAreNotAskedTheProtectorComesFirst() {
        newGame();
        Card invasion = make(alice, "Invasion of Zendikar");
        List<ReplacementEffect> own = new ArrayList<>(invasion.getReplacementEffects());
        assertEquals(2, own.size(), "the protector and the defense counters: " + own);
        ReplacementEffect protector = MatchController.battleProtectorOfPair(own);
        assertTrue(protector != null && protector.hasParam("BattleProtector"), "the protector: " + protector);
        // Either order Forge lists them in.
        assertEquals(protector, MatchController.battleProtectorOfPair(List.of(own.get(1), own.get(0))));
    }

    @Test
    void anyOtherPairStillAsks() {
        newGame();
        Card invasion = make(alice, "Invasion of Zendikar");
        Card leyline = make(bob, "Leyline of the Void");
        ReplacementEffect counters = invasion.getReplacementEffects().stream()
                .filter(re -> !re.hasParam("BattleProtector")).findFirst().orElseThrow();
        ReplacementEffect protector = invasion.getReplacementEffects().stream()
                .filter(re -> re.hasParam("BattleProtector")).findFirst().orElseThrow();
        ReplacementEffect other = leyline.getReplacementEffects().get(0);
        assertNull(MatchController.battleProtectorOfPair(List.of(protector, other)));
        assertNull(MatchController.battleProtectorOfPair(List.of(counters, other)));
        assertNull(MatchController.battleProtectorOfPair(List.of(protector)));
    }
}
