package net.barnflix.proxic.worker.game.ask;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import org.junit.jupiter.api.Test;

import java.util.List;

/** Spec 0245 (Decision 107 S10) -- MTG Arena's rebalanced cards by their real name, marked. */
class RebalancedTest {

    private static final List<String> PLAYERS = List.of("A-Team", "Bob");

    private static JsonObject json(String text) {
        return JsonParser.parseString(text).getAsJsonObject();
    }

    private static JsonObject plain(String text) {
        return Rebalanced.plain(json(text), PLAYERS);
    }

    @Test
    void aCardIsNamedByItsRealNameInEveryTextAndMarked() {
        assertEquals(json("""
                {"type":"MATCH_SNAPSHOT","state":{"battlefield":[
                 {"id":"card:7","name":"Cauldron Familiar","rulesText":"Cauldron Familiar can't block.\\nWhen Cauldron Familiar enters, each opponent loses 1 life.","rebalanced":true},
                 {"id":"card:8","name":"Cauldron Familiar","rulesText":"When Cauldron Familiar enters"}],
                 "playLog":[{"text":"A-Team cast Cauldron Familiar."}]}}"""),
                plain("""
                {"type":"MATCH_SNAPSHOT","state":{"battlefield":[
                 {"id":"card:7","name":"A-Cauldron Familiar","rulesText":"A-Cauldron Familiar can't block.\\nWhen A-Cauldron Familiar enters, each opponent loses 1 life."},
                 {"id":"card:8","name":"Cauldron Familiar","rulesText":"When Cauldron Familiar enters"}],
                 "playLog":[{"text":"A-Team cast A-Cauldron Familiar."}]}}"""));
    }

    @Test
    void theTwoStayApartWhereTheirNamesAreChosen() {
        String naming = """
                {"type":"DECISION_REQUEST","kind":"chooseCardName","prompt":"A-Divine Purge asks",
                 "options":[{"actionId":"name:0","label":"A-Cauldron Familiar"},{"actionId":"name:1","label":"Cauldron Familiar"}]}""";
        JsonObject out = plain(naming);
        assertEquals(json(naming).get("options"), out.get("options"));
        assertEquals("Divine Purge asks", out.get("prompt").getAsString());
        String needle = "{\"type\":\"MATCH_SNAPSHOT\",\"states\":{\"chosenNames\":[\"A-Cauldron Familiar\"]}}";
        assertEquals(json(needle), plain(needle));
    }

    @Test
    void aPlayersNameAndOrdinaryWordsStay() {
        String own = "{\"type\":\"MATCH_SNAPSHOT\",\"players\":[{\"name\":\"A-Team\"}],\"x\":\"EXTRA-Large, Half-A-Dozen, a-b\"}";
        assertEquals(json(own), plain(own));
    }

    @Test
    void onlyAGamesFramesThatHoldOneAreRead() {
        assertTrue(Rebalanced.touches("MATCH_SNAPSHOT", "\"A-Budoka Gardener\""));
        assertFalse(Rebalanced.touches("MATCH_SNAPSHOT", "\"Budoka Gardener\""));
        assertFalse(Rebalanced.touches("CARD_POOL", "\"A-Budoka Gardener\""), "decks tell the two apart");
        assertFalse(Rebalanced.touches("GAME_LOG", "\"A-Budoka Gardener\""), "the engine's record stays as it was");
    }
}
