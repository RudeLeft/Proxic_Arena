package net.barnflix.proxic.worker.game.view;

import com.google.gson.JsonArray;

import forge.game.zone.ZoneType;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Spec 0185 -- a player's states, their source and how long, as sent. */
class PlayerStatesTest {

    @Test
    void howLongIsForgesOwnDurationAndNothingElse() {
        assertEquals("eot", PlayerStates.how(null));
        assertEquals("game", PlayerStates.how("Permanent"));
        assertEquals("nextTurn", PlayerStates.how("UntilYourNextTurn"));
        assertEquals("while", PlayerStates.how("UntilHostLeavesPlay"));
        // A duration the page has no words for is left out, never guessed.
        assertNull(PlayerStates.how("UntilUntaps"));
        assertNull(PlayerStates.how("UntilLoseControlOfHost"));
    }

    @Test
    void aSourceIsNamedOnlyFaceUpInAZoneEveryoneSees() {
        for (ZoneType open : List.of(ZoneType.Battlefield, ZoneType.Graveyard, ZoneType.Exile,
                ZoneType.Command, ZoneType.Stack)) {
            assertTrue(PlayerStates.said(open, false), open.name());
            assertFalse(PlayerStates.said(open, true), open + " face down");
        }
        assertFalse(PlayerStates.said(ZoneType.Hand, false));
        assertFalse(PlayerStates.said(ZoneType.Library, false));
        assertFalse(PlayerStates.said(null, false));
    }

    @Test
    void theKeywordsThePlateShows() {
        assertEquals("hexproof", PlayerStates.keywordKind("Hexproof"));
        assertEquals("hexproof", PlayerStates.keywordKind("Hexproof:Card.Black:black"));
        assertEquals("shroud", PlayerStates.keywordKind("Shroud"));
        assertEquals("protection", PlayerStates.keywordKind("Protection from everything"));
        assertNull(PlayerStates.keywordKind("Flying"));
        assertNull(PlayerStates.keywordKind(null));
        assertEquals("everything", PlayerStates.protectionWhat("Protection from everything"));
        assertEquals("red", PlayerStates.protectionWhat("Protection from red"));
        assertNull(PlayerStates.protectionWhat("Protection:Card.Red:red"));
    }

    @Test
    void theListIsInThePlatesOrderEachSourceOnceAndAbsentWhenEmpty() {
        assertNull(PlayerStates.json(List.of()));
        JsonArray out = PlayerStates.json(List.of(
                new PlayerStates.State("lifeCantChange", null, "Teferi's Protection", "nextTurn", 1),
                new PlayerStates.State("protection", "everything", null, null, null),
                new PlayerStates.State("hexproof", null, "Leyline of Sanctity", "while", null),
                new PlayerStates.State("hexproof", null, "Leyline of Sanctity", "while", null),
                new PlayerStates.State("cantLose", null, "Angel's Grace", "eot", null)));
        assertEquals(4, out.size());
        assertEquals("[{\"kind\":\"hexproof\",\"from\":\"Leyline of Sanctity\",\"how\":\"while\"},"
                + "{\"kind\":\"protection\",\"what\":\"everything\"},"
                + "{\"kind\":\"cantLose\",\"from\":\"Angel's Grace\",\"how\":\"eot\"},"
                + "{\"kind\":\"lifeCantChange\",\"from\":\"Teferi's Protection\",\"how\":\"nextTurn\",\"until\":1}]",
                out.toString());
    }

    @Test
    void noHowLongWithoutASource() {
        // A pump's keyword has no card linked in Forge: no source, so no "how long" either.
        JsonArray out = PlayerStates.json(List.of(new PlayerStates.State("shroud", null, null, "eot", null)));
        assertEquals("[{\"kind\":\"shroud\"}]", out.toString());
    }

    @Test
    void theBytesMeasured() {
        // Measured for the spec: Leyline alone 73 bytes; Teferi's Protection's two 134.
        JsonArray leyline = PlayerStates.json(List.of(
                new PlayerStates.State("hexproof", null, "Leyline of Sanctity", "while", null)));
        JsonArray teferi = PlayerStates.json(List.of(
                new PlayerStates.State("protection", "everything", null, null, null),
                new PlayerStates.State("lifeCantChange", null, "Teferi's Protection", "nextTurn", 1)));
        int a = ("\"states\":" + leyline).getBytes(StandardCharsets.UTF_8).length;
        int b = ("\"states\":" + teferi).getBytes(StandardCharsets.UTF_8).length;
        assertEquals(73, a);
        assertEquals(134, b);
    }
}
