package net.barnflix.proxic.worker.game.lab;

import com.google.gson.JsonParser;
import com.google.gson.JsonObject;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** TEST ONLY -- the Mechanics Lab's deal (protocol/README.md, "Test-only: the Lab's deal"). */
class LabDealTest {

    private static JsonObject seat(String json) {
        return JsonParser.parseString(json).getAsJsonObject();
    }

    /** A START_GAME seat exactly as the server builds it (WorkerFrames.startGameFrame). */
    private static final String SERVER_SEAT =
            "{\"displayName\":\"Alice\",\"seatNumber\":1,\"stops\":true,"
                    + "\"cards\":[{\"name\":\"Island\",\"quantity\":60}]}";

    @Test
    void aSeatAsTheServerSendsItCarriesNoDeal() {
        // No deal: GameHost subscribes no dealer, so Forge's shuffle stands.
        assertNull(LabDeal.read(seat(SERVER_SEAT)));
        assertNull(LabDeal.read(seat("{\"displayName\":\"A\",\"labDeal\":null,\"cards\":[]}")));
    }

    @Test
    void onlyTheLabsCommandLineSwitchesItOn() {
        // The server starts the worker as: java -jar <jar> <res> (MatchWorker).
        assertFalse(LabDeal.allowed(new String[] {"/app/forge/res"}));
        assertFalse(LabDeal.allowed(new String[] {}));
        assertTrue(LabDeal.allowed(new String[] {"/app/forge/res", "--lab-deal"}));
    }

    @Test
    void anEmptyDealLeavesForgesShuffleAlone() {
        List<String> shuffled = List.of("Island", "Bear", "Island", "Sol Ring", "Bear", "Island", "Bear", "Island", "Bear");
        assertEquals(shuffled, new LabDeal(List.of(), List.of()).arrange(shuffled, s -> s, 7));
    }

    @Test
    void theHandAndTheNextDrawsAreDealtInOrder() {
        List<String> shuffled = List.of("I1", "B1", "I2", "S1", "B2", "I3", "B3", "I4", "B4", "I5");
        LabDeal deal = LabDeal.read(seat(
                "{\"labDeal\":{\"hand\":[\"S\",\"B\"],\"top\":[\"B\"]}}"));
        assertNotNull(deal);
        assertEquals(List.of("S", "B"), deal.hand);
        assertEquals(List.of("B"), deal.top);
        // Here a card's name is its first letter.
        List<String> out = deal.arrange(shuffled, s -> s.substring(0, 1), 4);
        // Hand: S1, B1, then the shuffle's next two (I1, I2); draws: B2; rest as shuffled.
        assertEquals(List.of("S1", "B1", "I1", "I2", "B2", "I3", "B3", "I4", "B4", "I5"), out);
        assertEquals(shuffled.size(), out.size());
    }

    /** Spec 0195 -- a seat whose deal is only a battlefield still carries a deal, so a worker without --lab-deal refuses it. */
    @Test
    void aBattlefieldOnlyDealIsStillADeal() {
        LabDeal deal = LabDeal.read(seat("{\"labDeal\":{\"battlefield\":[\"Grizzly Bears\"]}}"));
        assertNotNull(deal, "a battlefield-only deal must reach WorkerMain's LAB_DEAL_REFUSED check");
        assertEquals(List.of("Grizzly Bears"), deal.battlefield);
        assertEquals(List.of(), deal.hand);
        // A server seat (no labDeal) has no battlefield either.
        assertNull(LabDeal.read(seat(SERVER_SEAT)));
    }

    /** Spec 0195 -- the battlefield cards leave the library before the hand is dealt from it. */
    @Test
    void theBattlefieldCardsLeaveTheLibrary() {
        List<String> shuffled = new java.util.ArrayList<>(List.of("I1", "B1", "I2", "S1", "B2", "I3"));
        LabDeal deal = new LabDeal(List.of("I"), List.of(), List.of("B", "S"));
        List<String> placed = deal.takeBattlefield(shuffled, s -> s.substring(0, 1));
        assertEquals(List.of("B1", "S1"), placed);
        assertEquals(List.of("I1", "I2", "B2", "I3"), shuffled);
        assertEquals(List.of("I1", "I2", "B2"), deal.arrange(shuffled, s -> s.substring(0, 1), 3).subList(0, 3));
        // Counted with the hand and the top: two Bears named, the deck holds one.
        assertNotNull(new LabDeal(List.of("B"), List.of(), List.of("B")).problem(Map.of("B", 1), 7));
        assertNull(new LabDeal(List.of("B"), List.of(), List.of("B")).problem(Map.of("B", 2), 7));
        assertThrows(IllegalArgumentException.class,
                () -> new LabDeal(List.of(), List.of(), List.of("Z")).takeBattlefield(
                        new java.util.ArrayList<>(List.of("I1")), s -> s.substring(0, 1)));
    }

    @Test
    void aTwoFacedCardIsDealtByItsFrontName() {
        // Spec 0271: the deck lists "Delver of Secrets // Insectile Aberration";
        // the card in the library answers to "Delver of Secrets".
        Map<String, Integer> counts = new java.util.HashMap<>();
        LabDeal.count(counts, "Delver of Secrets // Insectile Aberration", 4);
        LabDeal.count(counts, "Island", 20);
        assertNull(new LabDeal(List.of("Delver of Secrets", "Island"), List.of("Delver of Secrets")).problem(counts, 7));
        assertNotNull(new LabDeal(List.of("Insectile Aberration"), List.of()).problem(counts, 7));
        assertNotNull(new LabDeal(List.of("Delver of Secrets"), List.of()).problem(Map.of("Island", 20), 7));
        assertEquals(20, counts.get("Island"));
        List<String> library = List.of("Island", "Delver of Secrets", "Island");
        assertEquals("Delver of Secrets", new LabDeal(List.of("Delver of Secrets"), List.of())
                .arrange(library, s -> s, 7).get(0));
    }

    @Test
    void aCardTheDeckDoesNotHoldIsRefusedBeforeTheGame() {
        LabDeal deal = new LabDeal(List.of("Sol Ring", "Sol Ring"), List.of("Island"));
        assertNull(deal.problem(Map.of("Sol Ring", 2, "Island", 30), 7));
        assertNotNull(deal.problem(Map.of("Sol Ring", 1, "Island", 30), 7));
        assertNotNull(new LabDeal(List.of("I", "I", "I", "I", "I", "I", "I", "I"), List.of())
                .problem(Map.of("I", 60), 7));
        assertThrows(IllegalArgumentException.class,
                () -> deal.arrange(List.of("Island"), s -> s, 7));
    }
    /** Spec 0219 -- the Contraption and Attraction decks' tops, and the dice, are a deal too (refused without --lab-deal). */
    @Test
    void theRandomPicksAndTheDiceAreADeal() {
        LabDeal deal = LabDeal.read(seat("{\"labDeal\":{\"contraptions\":[\"Goblin Slingshot\"],"
                + "\"attractions\":[\"Pick-a-Beeble\",\"Concession Stand\"],\"dice\":[\"d6:6\",\"d6:6\"]}}"));
        assertNotNull(deal, "a deal of dice alone must reach WorkerMain's LAB_DEAL_REFUSED check");
        assertEquals(List.of("Goblin Slingshot"), deal.contraptions);
        assertEquals(List.of("Pick-a-Beeble", "Concession Stand"), deal.attractions);
        assertEquals(List.of(new LabDice.Die(6, 6), new LabDice.Die(6, 6)), deal.dice);
        assertEquals(List.of(), deal.hand);
        // A server seat carries none of it.
        assertNull(LabDeal.read(seat(SERVER_SEAT)));
        // A die no die shows is refused before the game.
        assertThrows(IllegalArgumentException.class,
                () -> LabDeal.read(seat("{\"labDeal\":{\"dice\":[\"d6:7\"]}}")));
        // Named Contraptions and Attractions are counted against the deck sent.
        assertNull(deal.problem(Map.of("Goblin Slingshot", 1, "Pick-a-Beeble", 1, "Concession Stand", 1), 7));
        assertNotNull(deal.problem(Map.of("Goblin Slingshot", 1, "Pick-a-Beeble", 1), 7));
    }

    /** Spec 0219 -- the named cards go on top of their deck, in order; the rest as shuffled. */
    @Test
    void theNamedPicksGoOnTop() {
        List<String> shuffled = List.of("A1", "G1", "B1", "C1");
        assertEquals(List.of("G1", "C1", "A1", "B1"), LabDeal.onTop(shuffled, List.of("G", "C"), s -> s.substring(0, 1)));
        assertEquals(shuffled, LabDeal.onTop(shuffled, List.of(), s -> s.substring(0, 1)));
        assertThrows(IllegalArgumentException.class,
                () -> LabDeal.onTop(shuffled, List.of("Z"), s -> s.substring(0, 1)));
    }
}
