package net.barnflix.proxic.worker.game.run;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import net.barnflix.proxic.worker.game.combat.CombatDamage;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** How long the game waits for the attacks, and who can end that wait early. */
class FightShowTest {

    private static final JsonObject PLAYER = player();

    private static JsonObject player() {
        JsonObject to = new JsonObject();
        to.addProperty("player", 2);
        return to;
    }

    private static JsonObject card(String id) {
        JsonObject to = new JsonObject();
        to.addProperty("object", id);
        return to;
    }

    private static JsonObject hit(String source, JsonObject target) {
        JsonObject hit = new JsonObject();
        hit.addProperty("source", source);
        hit.add("target", target);
        hit.addProperty("amount", 2);
        return hit;
    }

    private static JsonObject unblocked(int attackers) {
        JsonArray fights = new JsonArray();
        List<JsonObject> hits = new ArrayList<>();
        for (int i = 0; i < attackers; i++) {
            fights.add(CombatDamage.fight("card:" + i, PLAYER, List.of()));
            hits.add(hit("card:" + i, PLAYER));
        }
        return CombatDamage.wave("damage:7", hits, "regular", fights, List.of());
    }

    @Test
    void eachFightTakesItsTimeAndManySpeedUpTogether() {
        assertEquals(1808 + 600, FightShow.lasts(unblocked(1)));
        assertEquals(2 * 1808 + 600, FightShow.lasts(unblocked(2)));
        assertEquals(8000 + 600, FightShow.lasts(unblocked(5)), "past 8 s they speed up together");
        assertEquals(20 * 1808 * 30 / 100 + 600, FightShow.lasts(unblocked(20)), "but only so far");
    }

    @Test
    void aBlockedAttackerTakesLongerAndATramplingOneLongest() {
        JsonArray fights = new JsonArray();
        fights.add(CombatDamage.fight("card:1", PLAYER, List.of("card:9")));
        List<JsonObject> held = List.of(hit("card:1", card("card:9")), hit("card:9", card("card:1")));
        assertEquals(3001 + 600, FightShow.lasts(CombatDamage.wave("damage:7", held, "regular", fights, List.of())));
        List<JsonObject> over = List.of(hit("card:1", card("card:9")), hit("card:1", PLAYER));
        assertEquals(3746 + 600, FightShow.lasts(CombatDamage.wave("damage:7", over, "regular", fights, List.of())));
    }

    @Test
    void aSpellsDamageOrAFightNobodyDealtInIsNotWaitedFor() {
        assertEquals(0, FightShow.lasts(
                CombatDamage.wave("damage:7", List.of(hit("card:1", PLAYER)), null, null, List.of())));
        JsonArray fights = new JsonArray();
        fights.add(CombatDamage.fight("card:1", PLAYER, List.of("card:9")));
        assertEquals(0, FightShow.lasts(
                CombatDamage.wave("damage:7", List.of(hit("card:3", PLAYER)), "regular", fights, List.of())));
    }

    @Test
    void itEndsWhenEveryPersonHasSeenThisOne() {
        FightShow show = new FightShow();
        show.seen(1, 7);
        assertNull(show.showing());
        show.sent(7, unblocked(1));
        assertFalse(show.seenBy(List.of(1)), "a word from before it counts for nothing");
        show.seen(1, 6);
        assertFalse(show.seenBy(List.of(1)), "nor one about an older one");
        show.seen(1, 7);
        assertTrue(show.seenBy(List.of(1)));
        assertFalse(show.seenBy(List.of(1, 2)), "both people");
        show.seen(2, 7);
        assertTrue(show.seenBy(List.of(1, 2)));
        show.sent(9, unblocked(1));
        assertFalse(show.seenBy(List.of(1)), "the next attacks are seen afresh");
    }
}
