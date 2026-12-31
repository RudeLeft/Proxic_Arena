package net.barnflix.proxic.worker.game.run;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The stack always shows: which pass rests, and for how long.
 * The rule as plain state; driven against Forge by the Mechanics Lab
 * (scripts/lab/check-stack-rests.py).
 */
class StackRestsTest {

    private static StackRests ruled() {
        // Both seats follow the stops rule (PriorityStops#active).
        return new StackRests(() -> true);
    }

    @Test
    void theOwnersNumbers() {
        assertEquals(2500, StackRests.REST_MS);
        assertEquals(800, StackRests.REST_NEXT_MS);
        assertEquals(3400, StackRests.ARRIVE_SPELL_MS);
        assertEquals(700, StackRests.ARRIVE_ABILITY_MS);
    }

    @Test
    void theSecondPassRestsASpellNobodyWasAskedAbout() {
        StackRests rests = ruled();
        assertNull(rests.passing(1, 7, 2, true, false), "the caster's own pass: the other seat has not passed yet");
        StackRests.Rest rest = rests.passing(2, 7, 2, true, false);
        assertNotNull(rest);
        assertEquals(new StackRests.Rest(7, 5900, 3400, false), rest);
        assertNull(rests.passing(1, 7, 2, true, false), "it rests once");
    }

    @Test
    void anAbilityOrTriggerRestsItsOwnAllowance() {
        StackRests rests = ruled();
        rests.passing(1, 3, 2, false, false);
        assertEquals(new StackRests.Rest(3, 3200, 700, false), rests.passing(2, 3, 2, false, false));
    }

    @Test
    void anyQuestionWhileItIsOnTopMeansNoRest() {
        StackRests rests = ruled();
        rests.passing(1, 7, 2, true, false);
        rests.asked(7);
        assertNull(rests.passing(2, 7, 2, true, false));
    }

    @Test
    void aQuestionAboutAnEarlierTopDoesNotCountForTheNext() {
        StackRests rests = ruled();
        rests.asked(5);
        rests.see(-1);
        rests.passing(1, 6, 2, true, false);
        assertNotNull(rests.passing(2, 6, 2, true, false));
    }

    @Test
    void severalInARowRestTheFullTimeFirstThenEightTenths() {
        StackRests rests = ruled();
        rests.passing(1, 9, 2, false, false);
        assertEquals(3200, rests.passing(2, 9, 2, false, false).ms());
        rests.passing(1, 8, 2, false, false);
        StackRests.Rest second = rests.passing(2, 8, 2, false, false);
        assertEquals(new StackRests.Rest(8, 800, 0, false), second);
        rests.passing(1, 7, 2, false, false);
        assertEquals(800, rests.passing(2, 7, 2, false, false).ms());
    }

    @Test
    void aQuestionOrAnEmptyStackEndsTheRun() {
        StackRests rests = ruled();
        rests.passing(1, 9, 2, false, false);
        rests.passing(2, 9, 2, false, false);
        rests.asked(-1);
        rests.passing(1, 8, 2, false, false);
        assertEquals(3200, rests.passing(2, 8, 2, false, false).ms(), "a question between: the full rest");
        rests.see(-1);
        rests.passing(1, 4, 2, true, false);
        assertEquals(5900, rests.passing(2, 4, 2, true, false).ms(), "the stack emptied between: the full rest");
    }

    @Test
    void playingSomethingStartsTheCountAgain() {
        StackRests rests = ruled();
        rests.passing(1, 7, 2, true, false);
        rests.acted(7); // seat 2 tapped a land for mana: Forge resets who has passed
        assertNull(rests.passing(2, 7, 2, true, false));
        assertNotNull(rests.passing(1, 7, 2, true, false));
    }

    @Test
    void noRestWithoutTheStopsRuleOrWithAnEmptyStack() {
        StackRests off = new StackRests(() -> false);
        off.passing(1, 7, 2, true, false);
        assertNull(off.passing(2, 7, 2, true, false), "a Lab game with no stops never rests");
        StackRests rests = ruled();
        assertNull(rests.passing(1, -1, 2, false, false));
        assertNull(rests.passing(2, -1, 2, false, false));
    }

    @Test
    void aClickEndsOnlyTheRestItWasFor() {
        StackRests rests = ruled();
        rests.passing(1, 7, 2, false, true);
        StackRests.Rest rest = rests.passing(2, 7, 2, false, true);
        assertEquals(new StackRests.Rest(7, 3200, 700, true), rest);
        rests.show(rest);
        rests.goOn(6);
        assertFalse(rests.wentOn(), "a late click for the spell before it");
        rests.goOn(7);
        assertTrue(rests.wentOn());
        rests.show(null);
        assertFalse(rests.wentOn(), "the next rest starts whole");
    }

    @Test
    void betweenTwoPeopleAClickEndsNothing() {
        StackRests rests = ruled();
        rests.show(new StackRests.Rest(7, 5900, 3400, false));
        rests.goOn(7);
        assertFalse(rests.wentOn());
    }

    @Test
    void theBoardSaysOnlyHowLong() {
        StackRests rests = ruled();
        JsonObject board = new JsonObject();
        JsonArray stack = new JsonArray();
        JsonObject top = new JsonObject();
        top.addProperty("id", "stack:7");
        JsonObject under = new JsonObject();
        under.addProperty("id", "stack:6");
        stack.add(top);
        stack.add(under);
        board.add("stack", stack);
        rests.mark(board);
        assertFalse(top.has("rest"), "nothing resting: nothing said");
        rests.show(new StackRests.Rest(7, 5900, 3400, false));
        rests.mark(board);
        JsonObject rest = top.getAsJsonObject("rest");
        assertEquals(5900, rest.get("ms").getAsLong());
        assertEquals(3400, rest.get("arriveMs").getAsLong());
        assertEquals(2, rest.size(), "no reason, no seat, no card");
        assertFalse(under.has("rest"));
    }

    @Test
    void theGameEndingEndsTheRest() {
        StackRests rests = ruled();
        boolean[] conceded = {false};
        long start = System.nanoTime();
        rests.piece(5000, () -> conceded[0] = true, () -> conceded[0]);
        assertTrue((System.nanoTime() - start) / 1_000_000L < 1000);
    }
}
