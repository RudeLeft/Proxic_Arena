package net.barnflix.proxic.worker.game;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import org.junit.jupiter.api.Test;

/**
 * Spec 0172 (Phase 12 Standard 3) -- the worker's part of the battlefield's
 * words: the reports' "earlier" count, the yes/no roles, the combat
 * lines, the engine-text record, and the failure record's where.
 */
class Words0172Test {

    @Test
    void theReportWindowCountsTheOnesDropped() {
        assertEquals(3, ReportBook.ROWS);
        assertEquals(List.of("b", "c", "d", "e"), ReportBook.window(List.of("a", "b", "c", "d", "e")));
        assertEquals(1, ReportBook.earlier(5));
    }

    @Test
    void yesAndNoAreRolesNotWords() {
        // Proposal 3d rule 2.
        assertEquals("yes", GameHost.roleOf("confirm:yes"));
        assertEquals("no", GameHost.roleOf("confirm:no"));
        assertNull(GameHost.roleOf("choice:0"));
        assertNull(GameHost.roleOf("target:card:4"));
    }

    @Test
    void combatSaysItsLineOnce() {
        // Proposal 3c row 13.
        assertEquals("Choose attackers, then what they attack.", CombatChoices.ATTACK_PROMPT);
        assertEquals("Choose blockers, then what they block.", CombatChoices.BLOCK_PROMPT);
        assertEquals("That block isn't allowed: Grizzly Bears can't block alone.",
                CombatChoices.blockRefused("Grizzly Bears (12) can't block alone."));
        assertEquals("Boggart Brute can't be blocked by just one creature.",
                CombatChoices.blockRefused("Boggart Brute (38) cannot be blocked with 1 creatures you've assigned"));
    }

    @Test
    void engineWordsAreRecordedOnce() {
        // Proposal 3d rule 4.
        String text = "Spec 0172 test words " + System.nanoTime();
        String line = PlainWords.recordFallback("confirmAction", "Mogg Flunkies", text);
        assertEquals("proxic: engine words: kind=confirmAction, card=Mogg Flunkies, text=" + text, line);
        assertNull(PlainWords.recordFallback("confirmAction", "Mogg Flunkies", text));
        assertNull(PlainWords.recordFallback("confirmAction", null, "  "));
        assertTrue(PlainWords.recordFallback("blockRefused", null, text + " again").contains("card=-"));
    }

    @Test
    void theFailureRecordSaysWhere() {
        // Decision 33: the turn, the step, the card and the whole stack.
        String where = GameHost.whereWords(7, "RudeLeft", "MAIN1",
                List.of("Boggart Shenanigans's trigger (RudeLeft)", "Shock (Bob)"), true, "Boggart Shenanigans");
        assertEquals(" -- turn 7, RudeLeft's MAIN1, while resolving Boggart Shenanigans's trigger (RudeLeft);"
                + " the stack, top first: Boggart Shenanigans's trigger (RudeLeft); Shock (Bob);"
                + " the last question was about Boggart Shenanigans", where);
        assertEquals(" -- turn 2, Bob's COMBAT_DECLARE_BLOCKERS, the stack empty",
                GameHost.whereWords(2, "Bob", "COMBAT_DECLARE_BLOCKERS", List.of(), false, null));
    }
}
