package net.barnflix.proxic.worker.game.hidden;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** (HID-001) a card out of a hidden zone goes by a number that names nothing. */
class WireIdsTest {

    private static final WireIds.Marks AT = new WireIds.Marks(5, 2, 7);

    private final WireIds wires = new WireIds(List.of(0, 1, 2));

    private static JsonObject obj(String json) {
        return JsonParser.parseString(json).getAsJsonObject();
    }

    /** Bob (seat 2) plays card 61 face down from his hand. */
    private void faceDown() {
        wires.moved(61, "hand", 2, "battlefield", 2, AT);
        wires.settle((viewer, card) -> viewer == 2, List.of());
    }

    @Test
    void faceDownItHasAFreshNumberForAllButItsController() {
        faceDown();
        assertEquals("card:" + WireIds.FIRST, wires.name(1, "card:61"));
        assertEquals("card:" + WireIds.FIRST, wires.name(0, "card:61"));
        assertEquals("card:61", wires.name(2, "card:61"));
        assertEquals("card:6", wires.name(1, "card:6"));
        // Back in the hand it is hidden again, and played again it is another.
        wires.moved(61, "battlefield", 2, "hand", 2, AT);
        assertEquals("card:61", wires.name(1, "card:61"));
        faceDown();
        assertEquals("card:" + (WireIds.FIRST + 1), wires.name(1, "card:61"));
    }

    @Test
    void faceUpFromAHandNobodyLookedAtKeepsTheGamesId() {
        wires.moved(61, "hand", 2, "stack", null, AT);
        wires.settle((viewer, card) -> true, List.of());
        assertEquals("card:61", wires.name(1, "card:61"));
        wires.moved(62, "hand", 2, "stack", null, AT);
        wires.settle((viewer, card) -> true, List.of(new SeenHands.Left(1, 62, null)));
        assertEquals("card:" + WireIds.FIRST, wires.name(1, "card:62"));
        assertEquals("card:62", wires.name(0, "card:62"));
    }

    @Test
    void aCardWatchedIntoAHandComesOutUnderAnotherNumber() {
        wires.moved(61, "battlefield", 2, "hand", 2, AT);
        wires.moved(61, "hand", 2, "stack", null, AT);
        wires.settle((viewer, card) -> true, List.of());
        assertEquals("card:" + WireIds.FIRST, wires.name(1, "card:61"), "this Bears, or the one drawn since?");
        assertEquals("card:61", wires.name(2, "card:61"));
    }

    @Test
    void outOfAHandTheGameShowsThemItKeepsItsId() {
        wires.shows(1, java.util.Set.of(61));
        faceDown();
        assertEquals("card:61", wires.name(1, "card:61"), "Telepathy: they watch it go");
        assertEquals("card:" + WireIds.FIRST, wires.name(0, "card:61"));
        wires.shows(1, java.util.Set.of(62));
        wires.shows(1, java.util.Set.of());
        wires.moved(62, "hand", 2, "stack", null, AT);
        wires.settle((viewer, card) -> true, List.of());
        assertEquals("card:" + WireIds.FIRST, wires.name(1, "card:62"), "the hand was closed again");
    }

    @Test
    void theBoardLosesWhatJoinedItToItsEarlierLife() {
        faceDown();
        JsonObject board = obj("""
                {"battlefield":[{"id":"card:61","known":false}],
                 "payments":[{"n":5,"for":"card:61","mana":[{"from":"card:61"}]},{"n":6,"for":"card:61","mana":[]}],
                 "rolls":[{"n":2,"source":"card:61"}],
                 "action":{"stamp":7,"cards":[{"name":"Craghorn","table":"card:61"}],
                           "gathered":[{"stamp":8,"cards":[{"table":"card:61"}]}]},
                 "moves":[{"card":"card:61","why":"x","from":{"zone":"battlefield"},"to":{"zone":"hand"}},
                          {"card":"card:61","from":{"zone":"hand"},"to":{"zone":"battlefield"}}],
                 "playLog":[{"parts":[{"name":"Craghorn","id":"card:61"}]}],
                 "stack":[{"source":"card:61","description":"Face-down (61) - cast (7)"}]}""");
        wires.board(1, board);
        assertFalse(board.toString().contains("card:61"), board.toString());
        assertFalse(board.toString().contains("(61)"));
        assertEquals("Face-down - cast (7)",
                board.getAsJsonArray("stack").get(0).getAsJsonObject().get("description").getAsString());
        assertFalse(board.getAsJsonArray("payments").get(0).getAsJsonObject().has("for"));
        assertTrue(board.getAsJsonArray("payments").get(1).getAsJsonObject().has("for"));
        assertFalse(board.getAsJsonArray("rolls").get(0).getAsJsonObject().has("source"));
        assertFalse(board.getAsJsonArray("moves").get(0).getAsJsonObject().has("card"));
        assertTrue(board.getAsJsonArray("moves").get(1).getAsJsonObject().has("card"));
        assertFalse(board.getAsJsonArray("playLog").toString().contains("card:"));
        assertFalse(board.getAsJsonObject("action").getAsJsonArray("cards").toString().contains("table"));
        assertTrue(board.getAsJsonObject("action").getAsJsonArray("gathered").toString().contains("table"));
    }

    @Test
    void aQuestionAndItsAnswerUseTheSameNumberAndTheGamesOwnIsRefused() {
        faceDown();
        JsonObject ask = obj("{\"options\":[{\"actionId\":\"target:card:61\",\"objectId\":\"card:61\"}],"
                + "\"unavailable\":{\"card:61\":\"no\"}}");
        JsonObject sent = wires.question(1, ask, Map.of());
        assertFalse(sent.toString().contains("card:61"));
        assertEquals("target:card:61", wires.answer(1, "target:card:" + WireIds.FIRST, Map.of()));
        assertEquals("target:card:unknown", wires.answer(1, "target:card:61", Map.of()));
        assertEquals("target:card:61", wires.answer(2, "target:card:61", Map.of()));
        assertTrue(ask.toString().contains("card:61"), "the worker's own question is untouched");
    }

    @Test
    void aPlayersNameIsNeverTakenForACard() {
        faceDown();
        JsonObject board = obj("{\"players\":[{\"name\":\"card:61\"}],\"battlefield\":[{\"id\":\"card:61\"}]}");
        wires.board(1, board);
        assertEquals("card:61", board.getAsJsonArray("players").get(0).getAsJsonObject().get("name").getAsString());
        assertEquals("card:" + WireIds.FIRST,
                board.getAsJsonArray("battlefield").get(0).getAsJsonObject().get("id").getAsString());
    }

    @Test
    void aLibraryCardTheySawIsAnotherNumberOnceDrawnAndPlayed() {
        // A top card shown (Future Sight), or one named in a search, went out by the game's own number.
        wires.sentFromHidden(1, WireIds.cardsIn("{\"libraryTop\":[{\"id\":\"card:61\"}]}"));
        wires.moved(61, "library", 2, "hand", 2, AT);
        wires.moved(61, "hand", 2, "stack", null, AT);
        wires.settle((viewer, card) -> true, List.of());
        assertEquals("card:" + WireIds.FIRST, wires.name(1, "card:61"));
        assertEquals("card:61", wires.name(0, "card:61"), "nobody else was shown it");
    }

    @Test
    void aSentenceWithAPlayersNameInItIsLeftAlone() {
        faceDown();
        JsonObject board = obj("{\"action\":{\"said\":\"card:61 countered your spell.\"},"
                + "\"battlefield\":[{\"id\":\"card:61\"}]}");
        wires.board(1, board);
        assertEquals("card:61 countered your spell.", board.getAsJsonObject("action").get("said").getAsString());
        assertEquals("card:" + WireIds.FIRST,
                board.getAsJsonArray("battlefield").get(0).getAsJsonObject().get("id").getAsString());
    }
}
