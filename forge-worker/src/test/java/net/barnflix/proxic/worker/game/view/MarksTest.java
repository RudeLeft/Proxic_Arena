package net.barnflix.proxic.worker.game.view;

import org.junit.jupiter.api.Test;

import com.google.gson.JsonArray;
import forge.game.zone.ZoneType;

import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Spec 0085 -- gained keywords and the cards a permanent holds, as sent. */
class MarksTest {

    @Test
    void hasteMattersOnlyOnTheTurnItCameUnderControlOnTheBattlefield() {
        // Spec 0178: a hasty creature cast this turn.
        assertTrue(Marks.hasteMatters(true, true, false));
        // Without haste it is sick: the zZz, not haste.
        assertFalse(Marks.hasteMatters(true, true, true));
        // A turn later haste no longer matters.
        assertFalse(Marks.hasteMatters(true, false, false));
        // In the hand Forge still says "first turn": never.
        assertFalse(Marks.hasteMatters(false, true, false));
    }

    @Test
    void onlyWhatTheFaceDoesNotPrintIsGained() {
        // Run Amok on Grizzly Bears: trample is gained.
        assertEquals(List.of("Trample"), Marks.gainedTitles(List.of("Trample"), Set.of()));
        // A printed flyer given flying again and vigilance: only vigilance is new.
        assertEquals(List.of("Vigilance"),
                Marks.gainedTitles(List.of("Flying", "Vigilance"), Set.of("Flying")));
        // Twice from two sources: once.
        assertEquals(List.of("Hexproof"),
                Marks.gainedTitles(List.of("Hexproof", "Hexproof", "Flying"), Set.of("Flying")));
        assertEquals(List.of(), Marks.gainedTitles(List.of("Flying"), Set.of("Flying")));
    }

    @Test
    void banishingLightAndFiendHunterHoldTheirCards() {
        Set<Integer> table = Set.of(10, 11, 12, 13);
        Map<Integer, List<Integer>> held = Marks.holdersOf(List.of(
                // Banishing Light (10): exiled until it leaves.
                new Marks.Link(50, 10, true, false, true),
                // Fiend Hunter (11): its own ability moved it from the battlefield.
                new Marks.Link(51, 11, false, false, true),
                // Chrome Mox (12): imprinted.
                new Marks.Link(52, 12, false, true, true),
                // Bojuka Bog (13): a graveyard eaten, not held.
                new Marks.Link(53, 13, false, false, false),
                // A holder gone from the table holds nothing on it.
                new Marks.Link(54, 99, true, false, true)), table);
        assertEquals(List.of(50), held.get(10));
        assertEquals(List.of(51), held.get(11));
        assertEquals(List.of(52), held.get(12));
        assertFalse(held.containsKey(13), "a graveyard exiled with a land is not held");
        assertFalse(held.containsKey(99));
    }

    @Test
    void aHolderKeepsItsCardsInExileOrder() {
        Map<Integer, List<Integer>> held = Marks.holdersOf(List.of(
                new Marks.Link(61, 20, false, false, true),
                new Marks.Link(60, 20, false, false, true)), Set.of(20));
        assertEquals(List.of(61, 60), held.get(20));
        assertTrue(Marks.holdersOf(List.of(), Set.of(20)).isEmpty());
    }
    @Test
    void aGivingCardIsNamedOnlyFromAPublicZoneAndAFaceDownOneNever() {
        assertEquals("card:7", Marks.shownAs(7, "Rancor", ZoneType.Battlefield, false)[0]);
        assertEquals("Rancor", Marks.shownAs(7, "Rancor", ZoneType.Battlefield, false)[1]);
        assertEquals("Anger", Marks.shownAs(9, "Anger", ZoneType.Graveyard, false)[1]);
        // A face-down source: its back is on the board, its name is not said.
        assertEquals("card:8", Marks.shownAs(8, "Secret", ZoneType.Battlefield, true)[0]);
        assertNull(Marks.shownAs(8, "Secret", ZoneType.Battlefield, true)[1]);
        // A hand or a library: no entry at all, so nothing names a hidden card.
        assertNull(Marks.shownAs(5, "Hidden", ZoneType.Hand, false));
        assertNull(Marks.shownAs(5, "Hidden", ZoneType.Library, false));
        assertNull(Marks.shownAs(5, "Hidden", null, false));
    }

    @Test
    void givenEntriesLeaveOutEmptyPartsAndKeepTheirOrder() {
        JsonArray out = Marks.givenJson(List.of(
                new Marks.Given("card:7", "Rancor", true, List.of("Trample"), 2, 0),
                new Marks.Given("card:3", "Goblin King", false, List.of("Mountainwalk"), 1, 1),
                new Marks.Given("card:4", null, false, List.of(), 0, 0)));
        assertEquals(2, out.size(), "a source that gives nothing is not sent");
        assertEquals("{\"id\":\"card:7\",\"name\":\"Rancor\",\"attached\":true,"
                + "\"keywords\":[\"Trample\"],\"power\":2}", out.get(0).toString());
        assertEquals("{\"id\":\"card:3\",\"name\":\"Goblin King\",\"keywords\":[\"Mountainwalk\"],"
                + "\"power\":1,\"toughness\":1}", out.get(1).toString());
        // Bonesplitter's +2/+0, no keyword; a face-down source, no name.
        assertEquals("{\"id\":\"card:9\",\"attached\":true,\"power\":2}",
                Marks.givenJson(List.of(new Marks.Given("card:9", null, true, List.of(), 2, 0))).get(0).toString());
    }

    @Test
    void aResolvedChangeSaysHowLongOnlyForTheKindsItCanSayPlainly() {
        // Spec 0187 -- Forge's addUntilCommand: no Duration is end of turn.
        assertEquals("until end of turn", Marks.untilWords(null, "Pat", "Giant Growth"));
        assertEquals("until end of combat", Marks.untilWords("UntilEndOfCombat", "Pat", null));
        assertEquals("until Pat's next turn", Marks.untilWords("UntilYourNextTurn", "Pat", null));
        assertEquals("until the end of Pat's next turn", Marks.untilWords("UntilTheEndOfYourNextTurn", "Pat", null));
        assertEquals("for as long as Mirror Entity stays on the battlefield",
                Marks.untilWords("UntilHostLeavesPlay", "Pat", "Mirror Entity"));
        // Lasting, or a kind not said plainly: left out, never guessed.
        assertNull(Marks.untilWords("Permanent", "Pat", "Giant Growth"));
        assertNull(Marks.untilWords("Perpetual", "Pat", "Giant Growth"));
        assertNull(Marks.untilWords("UntilYourNextUpkeep", "Pat", "Giant Growth"));
        // A name it would need but may not say (a face-down host): nothing.
        assertNull(Marks.untilWords("UntilHostLeavesPlay", "Pat", null));
        assertNull(Marks.untilWords("UntilYourNextTurn", null, "X"));
    }
}
