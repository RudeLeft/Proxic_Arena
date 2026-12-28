package net.barnflix.proxic.worker.game.report;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Spec 0236 (E16) -- wording slips, one sentence each. The games that show them: scripts/check-deep-dive-3.py e16_*. */
class Words0236Test {

    @Test
    void aDieTakesTheRightArticle() {
        assertEquals(" rolled 4 on an 8-sided die", PlayLog.rolledWords(List.of(4), 8));
        assertEquals(" rolled 4 on a 12-sided die", PlayLog.rolledWords(List.of(4), 12));
        assertEquals(" rolled 4 and 5 on 8-sided dice", PlayLog.rolledWords(List.of(4, 5), 8));
    }

    private static String bounced(String names, int hidden) {
        List<String[]> parts = new ArrayList<>();
        parts.add(new String[] {"returned", "your", "to your hand", names, String.valueOf(hidden)});
        return ActionReports.bouncedWords("Bob", parts);
    }

    @Test
    void noArticleAfterWhose() {
        assertEquals("Bob returned your Island to your hand.", bounced("Island", 0));
        assertEquals("Bob returned your Grizzly Bears and Island to your hand.", bounced("Grizzly Bears\u0000Island", 0));
        assertEquals("Bob returned your 2 Islands to your hand.", bounced("Island\u0000Island", 0));
        assertEquals("Island", ActionReports.owned("an Island"));
        assertEquals("card", ActionReports.owned("a card"));
        // A name that only begins with the letter is left alone.
        assertEquals("Ancestral Recall", ActionReports.owned("Ancestral Recall"));
    }
}
