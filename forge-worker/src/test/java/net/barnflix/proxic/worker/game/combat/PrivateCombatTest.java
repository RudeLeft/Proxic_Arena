package net.barnflix.proxic.worker.game.combat;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import org.junit.jupiter.api.Test;

import java.util.Set;

/**
 * Spec 0177 (Decision 39) -- attackers or blockers still being chosen are
 * drawn as not declared on every other board (F-0177-F). The game itself:
 * the Mechanics Lab scenario private-combat and the browser's match-order
 * spec.
 */
class PrivateCombatTest {

    private static JsonObject board() {
        return JsonParser.parseString("""
                {"battlefield": [
                   {"id": "card:1", "attacking": true, "blocking": false},
                   {"id": "card:2", "attacking": true, "blocking": false},
                   {"id": "card:3", "attacking": false, "blocking": true}],
                 "combat": {
                   "attackers": [{"id": "card:1", "target": {"player": 2}},
                                 {"id": "card:2", "target": {"player": 2}}],
                   "blocks": [{"blocker": "card:3", "attacker": "card:1"}]}}
                """).getAsJsonObject();
    }

    @Test
    void attackersBeingChosenAreNotShown() {
        JsonObject b = board();
        PrivateCombat.hide(b, Set.of("card:1", "card:2"), false);
        assertFalse(b.has("combat"), "no attacker declared yet, so no combat");
        assertFalse(b.getAsJsonArray("battlefield").get(0).getAsJsonObject().get("attacking").getAsBoolean());
        assertFalse(b.getAsJsonArray("battlefield").get(1).getAsJsonObject().get("attacking").getAsBoolean());
    }

    @Test
    void onlyTheOnesBeingChosen() {
        JsonObject b = board();
        PrivateCombat.hide(b, Set.of("card:2"), false);
        assertEquals(1, b.getAsJsonObject("combat").getAsJsonArray("attackers").size());
        assertTrue(b.getAsJsonArray("battlefield").get(0).getAsJsonObject().get("attacking").getAsBoolean());
        assertEquals(1, b.getAsJsonObject("combat").getAsJsonArray("blocks").size());
    }

    @Test
    void blockersBeingChosenAreNotShownTheAttackStays() {
        JsonObject b = board();
        PrivateCombat.hide(b, Set.of("card:3"), true);
        assertEquals(2, b.getAsJsonObject("combat").getAsJsonArray("attackers").size());
        assertEquals(0, b.getAsJsonObject("combat").getAsJsonArray("blocks").size());
        assertFalse(b.getAsJsonArray("battlefield").get(2).getAsJsonObject().get("blocking").getAsBoolean());
        assertTrue(b.getAsJsonArray("battlefield").get(0).getAsJsonObject().get("attacking").getAsBoolean());
    }

    @Test
    void nothingBeingChosenNothingChanges() {
        JsonObject b = board();
        String before = b.toString();
        PrivateCombat.hide(b, Set.of(), false);
        assertEquals(before, b.toString());
    }
}
