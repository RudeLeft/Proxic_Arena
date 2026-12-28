package net.barnflix.proxic.worker.game.hidden;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.game.run.GameHost;

import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Spec 0070, Amendment 1 -- the "seen" eye (F-0070-G, F-0070-H). Bob (seat
 * 2) revealed card:20 and card:21 from his hand to Alice (seat 1), as
 * Duress does. The game itself is proven by scripts/lab/check-seen-hands.py.
 * Spec 0245 -- and the looker's own list, which must be the same whichever
 * card left unseen (scripts/lab/check-seen-worlds.py plays both games).
 */
class SeenHandsTest {

    private static JsonArray hand(String json) {
        return JsonParser.parseString(json).getAsJsonArray();
    }

    @Test
    void theRevealerSeesTheEyeOnTheCardsTheOtherPlayerSaw() {
        SeenHands seen = new SeenHands();
        seen.saw(1, List.of(20, 21));
        JsonArray bobs = hand("[{\"id\":\"card:20\"},{\"id\":\"card:21\"},{\"id\":\"card:22\"}]");
        seen.markOwnHand(bobs, 2);
        assertTrue(bobs.get(0).getAsJsonObject().get("seen").getAsBoolean());
        assertTrue(bobs.get(1).getAsJsonObject().get("seen").getAsBoolean());
        // A card drawn after the reveal was never seen.
        assertFalse(bobs.get(2).getAsJsonObject().has("seen"));
    }

    /** A made-up table: where each card lies, whether face down, its name. */
    private static final class Made implements SeenHands.Table {
        final Map<Integer, String> zone = new HashMap<>();
        final Set<Integer> down = new HashSet<>();
        final Map<Integer, String> names = new HashMap<>();
        final Set<Integer> casting = new HashSet<>();
        int hand = 4;

        public String publicZone(int card) {
            String at = zone.get(card);
            return "hand".equals(at) || "library".equals(at) ? null : at;
        }

        public boolean faceDown(int card) {
            return down.contains(card);
        }

        public String name(int card) {
            return names.get(card);
        }

        public boolean land(int card) {
            return "Mountain".equals(names.get(card));
        }

        public boolean foretold(int card) {
            return false;
        }

        public boolean beingCast(int card) {
            return casting.contains(card);
        }

        public boolean drawn(int card) {
            return true;
        }

        public int handSize(int seat) {
            return hand;
        }
    }

    private final SeenHands seen = new SeenHands();
    private final WireIds wires = new WireIds(List.of(0, 1, 2));
    private final Made table = new Made();

    private SeenHands.Shown shown(int id, String name) {
        table.names.put(id, name);
        table.zone.put(id, "hand");
        return new SeenHands.Shown(id, name, name, "SET/1", obj("{\"name\":\"" + name + "\",\"known\":true}"));
    }

    /** Bob (seat 2) holds Willbender, Den Protector, Opt, Mountain; Alice looks on turn 4. */
    private void look() {
        seen.look(1, 2, 4, 4, List.of(shown(20, "Willbender"), shown(21, "Den Protector"), shown(22, "Opt"),
                shown(23, "Mountain")), wires);
        table.names.put(30, "Opt");
        table.names.put(31, "Battering Craghorn");
    }

    private void move(int card, String from, String to, boolean down) {
        table.zone.put(card, to);
        if (down) {
            table.down.add(card);
        } else {
            table.down.remove(card);
        }
        boolean sight = !("library".equals(to) || "hand".equals(to)) || !("library".equals(from) || "hand".equals(from));
        String name = down || !sight ? null : table.names.get(card);
        seen.moved(new SeenHands.Fact(card, from, 2, to, 2, down, name, table.names.get(card), "SET/1",
                "library".equals(to) ? "top" : null, false));
        table.hand += ("hand".equals(to) ? 1 : 0) - ("hand".equals(from) ? 1 : 0);
        seen.settle(table);
    }

    private List<String> live() {
        return seen.live(1, 2).values().stream().map(c -> c.get("name").getAsString()).toList();
    }

    private String frozen() {
        return seen.frozenFor(1).toString();
    }

    private String since() {
        return seen.frozenFor(1).get(0).getAsJsonObject().get("since").toString();
    }

    @Test
    void onlyTheSeatThatLookedKnowsIt() {
        look();
        assertEquals(List.of("Willbender", "Den Protector", "Opt", "Mountain"), live());
        assertTrue(seen.seenBy(20, 1));
        assertFalse(seen.seenBy(20, 2));
        assertFalse(seen.seenBy(20, GameHost.PUBLIC_SEAT));
        assertTrue(seen.live(0, 2).isEmpty());
        assertFalse(seen.live(1, 2).toString().contains("card:20"), "never the game's own id");
    }

    @Test
    void theEyeOnYourOwnCardGoesWhenItLeavesAndStaysThroughATakenBackCast() {
        seen.saw(1, List.of(20, 21));
        table.casting.add(20);
        move(20, "hand", "stack", false);
        assertFalse(seen.seenByOther(20, 2));
        table.casting.clear();
        move(20, "stack", "hand", false);
        assertTrue(seen.seenByOther(20, 2), "taken back: it never left");
        move(20, "hand", "graveyard", false);
        assertFalse(seen.seenByOther(20, 2));
        assertTrue(seen.seenByOther(21, 2));
    }

    /** CR 708.5 -- the same board whichever card went face down: one seen, the other seen, one drawn since. */
    @Test
    void aCardPlayedFaceDownFreezesTheListWhicheverItWas() {
        Set<String> told = new HashSet<>();
        for (int which : new int[] {20, 21, 31}) {
            SeenHandsTest one = new SeenHandsTest();
            one.look();
            one.move(31, "library", "hand", false);
            one.move(which, "hand", "battlefield", true);
            assertTrue(one.live().isEmpty());
            assertEquals(4, one.seen.frozenFor(1).get(0).getAsJsonObject().getAsJsonArray("cards").size());
            assertEquals("[{\"what\":\"faceDown\",\"count\":1},{\"what\":\"drawn\",\"count\":1}]", one.since());
            told.add(one.frozen());
        }
        assertEquals(1, told.size(), told.toString());
    }

    @Test
    void theCanvasesLaterLine() {
        look();
        move(20, "hand", "battlefield", true);
        move(22, "hand", "stack", false);
        table.down.remove(20);
        move(31, "library", "hand", false);
        assertEquals("[{\"what\":\"cast\",\"count\":1,\"name\":\"Opt\"},"
                + "{\"what\":\"faceDown\",\"count\":1,\"name\":\"Willbender\",\"then\":\"up\"},"
                + "{\"what\":\"drawn\",\"count\":1}]", since());
    }

    @Test
    void aSecondCopyDrawnSinceLeavesItOpenWhichWasCast() {
        Set<String> told = new HashSet<>();
        for (int which : new int[] {22, 30}) {
            SeenHandsTest one = new SeenHandsTest();
            one.look();
            one.move(30, "library", "hand", false);
            one.move(which, "hand", "stack", false);
            assertTrue(one.live().isEmpty());
            told.add(one.frozen());
        }
        assertEquals(1, told.size());
    }

    @Test
    void aCardThatLeavesInSightAndCanOnlyBeThatOneComesOffTheList() {
        look();
        move(22, "hand", "stack", false);
        assertEquals(List.of("Willbender", "Den Protector", "Mountain"), live());
        // One drawn since, and not on the list: the list stands.
        move(31, "library", "hand", false);
        move(31, "hand", "stack", false);
        assertEquals(List.of("Willbender", "Den Protector", "Mountain"), live());
        assertEquals("[]", frozen());
    }

    @Test
    void intoTheLibraryFreezesIt() {
        look();
        move(21, "hand", "library", false);
        assertEquals("[{\"what\":\"onLibrary\",\"count\":1}]", since());
    }

    @Test
    void whatBecameOfTheFaceDownOne() {
        look();
        move(20, "hand", "battlefield", true);
        move(20, "battlefield", "graveyard", false);
        assertEquals("[{\"what\":\"faceDown\",\"count\":1,\"name\":\"Willbender\",\"then\":\"graveyard\"}]", since());
        SeenHandsTest back = new SeenHandsTest();
        back.look();
        back.move(20, "hand", "battlefield", true);
        back.move(20, "battlefield", "hand", false);
        assertEquals("[{\"what\":\"faceDown\",\"count\":1,\"then\":\"hand\"}]", back.since());
    }

    @Test
    void aCastTakenBackNeverHappenedAndASecondLookStartsAfresh() {
        look();
        table.casting.add(20);
        move(20, "hand", "stack", true);
        // Being cast face down: backs at once, as the table sees it.
        assertTrue(live().isEmpty());
        assertEquals("[{\"what\":\"faceDown\",\"count\":1}]", since());
        seen.settle(table);
        assertEquals("[{\"what\":\"faceDown\",\"count\":1}]", since());
        table.casting.clear();
        move(20, "stack", "hand", false);
        assertEquals(4, live().size());
        assertEquals("[]", frozen());
        move(20, "hand", "battlefield", true);
        assertTrue(live().isEmpty());
        seen.look(1, 2, 6, 3, List.of(shown(21, "Den Protector"), shown(22, "Opt"), shown(23, "Mountain")), wires);
        assertEquals(3, live().size());
        assertEquals("[]", frozen());
    }

    @Test
    void oneCardShownLaterJoinsTheListOnlyWhenItIsNew() {
        look();
        move(30, "library", "hand", false);
        // An Opt is shown: it may be the one seen before, and the list can't say.
        seen.look(1, 2, 5, 5, List.of(shown(30, "Opt")), wires);
        assertEquals(4, live().size());
        seen.look(1, 2, 5, 5, List.of(shown(31, "Battering Craghorn")), wires);
        assertEquals(5, live().size());
    }

    @Test
    void anIdIsReadOnlyFromACardId() {
        assertEquals(12, SeenHands.idOf(obj("{\"id\":\"card:12\"}")));
        assertNull(SeenHands.idOf(obj("{\"id\":\"stack:12\"}")));
        assertNull(SeenHands.idOf(obj("{}")));
    }

    private static JsonObject obj(String json) {
        return JsonParser.parseString(json).getAsJsonObject();
    }
}
