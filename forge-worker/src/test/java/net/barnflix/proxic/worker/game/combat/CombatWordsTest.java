package net.barnflix.proxic.worker.game.combat;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import net.barnflix.proxic.worker.game.report.EngineWords;
import net.barnflix.proxic.worker.game.run.GameEnd;
import net.barnflix.proxic.worker.game.run.QuestionFacts;

import java.util.List;
import org.junit.jupiter.api.Test;

/**
 * The worker's part of the battlefield's
 * words: the yes/no roles, the combat
 * lines, the engine-text record, and the failure record's where.
 */
class CombatWordsTest {

    @Test
    void yesAndNoAreRolesNotWords() {
        // Proposal 3d rule 2.
        assertEquals("yes", QuestionFacts.roleOf("confirm:yes"));
        assertEquals("no", QuestionFacts.roleOf("confirm:no"));
        assertNull(QuestionFacts.roleOf("choice:0"));
        assertNull(QuestionFacts.roleOf("target:card:4"));
    }

    @Test
    void combatSaysItsLineOnce() {
        // Proposal 3c row 13.
        assertEquals("Choose attackers, then what they attack.", Attacks.ATTACK_PROMPT);
        assertEquals("Choose blockers, then what they block.", CombatChoices.BLOCK_PROMPT);
        assertEquals("That block isn't allowed: Grizzly Bears can't block alone.",
                CombatChoices.blockRefused("Grizzly Bears (12) can't block alone.", java.util.Set.of()));
        assertEquals("Boggart Brute can't be blocked by just one creature.",
                CombatChoices.blockRefused("Boggart Brute (38) cannot be blocked with 1 creatures you've assigned",
                        java.util.Set.of()));
    }

    @Test
    void engineWordsAreRecordedOnce() {
        // Proposal 3d rule 4.
        String text = "Test words " + System.nanoTime();
        String line = EngineWords.recordFallback("confirmAction", "Mogg Flunkies", text);
        assertEquals("proxic: engine words: kind=confirmAction, card=Mogg Flunkies, text=" + text, line);
        assertNull(EngineWords.recordFallback("confirmAction", "Mogg Flunkies", text));
        assertNull(EngineWords.recordFallback("confirmAction", null, "  "));
        assertTrue(EngineWords.recordFallback("blockRefused", null, text + " again").contains("card=-"));
    }

    @Test
    void theFailureRecordSaysWhere() {
        // The owner's choice: the turn, the step, the card and the whole stack.
        String where = GameEnd.whereWords(7, "RudeLeft", "MAIN1",
                List.of("Boggart Shenanigans's trigger (RudeLeft)", "Shock (Bob)"), true, "Boggart Shenanigans");
        assertEquals(" -- turn 7, RudeLeft's MAIN1, while resolving Boggart Shenanigans's trigger (RudeLeft);"
                + " the stack, top first: Boggart Shenanigans's trigger (RudeLeft); Shock (Bob);"
                + " the last question was about Boggart Shenanigans", where);
        assertEquals(" -- turn 2, Bob's COMBAT_DECLARE_BLOCKERS, the stack empty",
                GameEnd.whereWords(2, "Bob", "COMBAT_DECLARE_BLOCKERS", List.of(), false, null));
    }
}
