package net.barnflix.proxic.worker.game.hidden;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * No seat is sent a live id for a card in a zone hidden from it -- the
 * round Krark, the Thumbless lost his flip: Alice's (seat 1)
 * Lightning Bolt, card:7, went from the stack back to her hand.
 */
class HiddenIdsTest {

    /** Alice holds the Bolt (7) and a Forest (8); Bob holds Shock (20); libraries 30 and 31. */
    private static final Map<Integer, Map<String, List<Integer>>> ZONES = Map.of(
            1, Map.of("hand", List.of(7, 8), "library", List.of(30)),
            2, Map.of("hand", List.of(20), "library", List.of(31)));

    /** The round as Forge's history has it, before any seat's view is applied. */
    private static JsonObject round(String ownHand) {
        return JsonParser.parseString("""
                {"battlefield": [{"id": "card:39"}],
                 "hand": %s,
                 "otherHands": [],
                 "stack": [],
                 "moves": [{"card": "card:7", "from": {"zone": "stack"}, "to": {"zone": "hand", "seat": 1},
                            "why": "countered"},
                           {"card": "card:50", "from": {"zone": "battlefield", "seat": 2},
                            "to": {"zone": "graveyard", "seat": 2}, "why": "died"}],
                 "payments": [{"n": 21, "for": "card:7", "mana": [{"colour": "R", "from": "card:39"}]}],
                 "rolls": [{"n": 1, "source": "card:7"}],
                 "damage": {"hits": [{"source": "card:7", "target": {"object": "card:39"}}]},
                 "playLog": [{"parts": [{"name": "Lightning Bolt", "id": "card:7"}, " returned"]}],
                 "action": {"source": "card:31", "targets": ["card:31", "card:39"]}}
                """.formatted(ownHand)).getAsJsonObject();
    }

    @Test
    void bobIsToldTheBoltWentHomeButIsGivenNoHandleOnIt() {
        JsonObject bob = round("[{\"id\": \"card:20\"}]");
        int removed = HiddenIds.strip(bob, HiddenIds.hiddenZones(ZONES, 2));
        String sent = bob.toString();
        assertFalse(sent.contains("card:7\""), "no id of Alice's hand card: " + sent);
        assertFalse(sent.contains("card:31\""), "nor of a card in a library: " + sent);
        assertEquals(7, removed);
        JsonObject move = bob.getAsJsonArray("moves").get(0).getAsJsonObject();
        assertFalse(move.has("card"));
        assertFalse(move.has("why"), "what travels only with a card goes with it");
        assertEquals("hand", move.getAsJsonObject("to").get("zone").getAsString(), "where it went is public");
        JsonObject payment = bob.getAsJsonArray("payments").get(0).getAsJsonObject();
        assertFalse(payment.has("for"));
        assertEquals("card:39", payment.getAsJsonArray("mana").get(0).getAsJsonObject().get("from").getAsString(),
                "the land on the table keeps its id");
        JsonObject line = bob.getAsJsonArray("playLog").get(0).getAsJsonObject()
                .getAsJsonArray("parts").get(0).getAsJsonObject();
        assertEquals("Lightning Bolt", line.get("name").getAsString(), "the name is history and stays");
        assertEquals(List.of("card:39").toString(),
                bob.getAsJsonObject("action").getAsJsonArray("targets").toString().replace("\"", ""));
        // A token that died is in no hidden zone: its move keeps its card and its why.
        JsonObject token = bob.getAsJsonArray("moves").get(1).getAsJsonObject();
        assertEquals("card:50", token.get("card").getAsString());
        assertEquals("died", token.get("why").getAsString());
    }

    @Test
    void aliceKeepsEveryHandleOnHerOwnHand() {
        // HID-003: both seats. A guard that blanked the Bolt for Alice too would be wrong.
        JsonObject alice = round("[{\"id\": \"card:7\"}, {\"id\": \"card:8\"}]");
        HiddenIds.strip(alice, HiddenIds.hiddenZones(ZONES, 1));
        JsonObject move = alice.getAsJsonArray("moves").get(0).getAsJsonObject();
        assertEquals("card:7", move.get("card").getAsString());
        assertEquals("countered", move.get("why").getAsString());
        assertEquals("card:7", alice.getAsJsonArray("payments").get(0).getAsJsonObject().get("for").getAsString());
        assertFalse(alice.toString().contains("card:31\""), "a library is hidden from its owner too");
    }

    @Test
    void aHandForgeLetsTheViewerSeeKeepsItsIds() {
        // Mindslaver / Telepathy: Forge put Alice's hand in Bob's otherHands.
        JsonObject bob = round("[{\"id\": \"card:20\"}]");
        bob.add("otherHands", JsonParser.parseString("[{\"id\": \"card:7\"}]"));
        HiddenIds.strip(bob, HiddenIds.hiddenZones(ZONES, 2));
        assertTrue(bob.getAsJsonArray("moves").get(0).getAsJsonObject().has("card"));
    }

    @Test
    void aSpectatorSeesNoHandAtAll() {
        Set<String> hidden = HiddenIds.hiddenZones(ZONES, null);
        assertEquals(Set.of("card:7", "card:8", "card:20", "card:30", "card:31"), hidden);
        JsonObject everyone = round("[]");
        HiddenIds.strip(everyone, hidden);
        assertFalse(everyone.toString().contains("card:7\""));
    }

    @Test
    void revealedCardsGoneToAHandStayInTheTrayUnderAStandIn() {
        // Goblin Ringleader revealed Alice's top four; a Goblin went to her
        // hand (card:8), a Forest to the bottom of her library (card:30).
        JsonObject bob = JsonParser.parseString("""
                {"hand": [{"id": "card:20"}],
                 "reveal": {"key": "r5", "source": "card:39",
                            "cards": [{"id": "card:8", "name": "Goblin Piker", "seat": 1},
                                      {"id": "card:30", "name": "Forest", "seat": 1},
                                      {"id": "card:39", "name": "Goblin Ringleader", "seat": 1}]}}
                """).getAsJsonObject();
        HiddenIds.strip(bob, HiddenIds.hiddenZones(ZONES, 2));
        com.google.gson.JsonArray cards = bob.getAsJsonObject("reveal").getAsJsonArray("cards");
        assertEquals(3, cards.size(), "every revealed card stays in the tray");
        assertEquals("reveal:r5:0", cards.get(0).getAsJsonObject().get("id").getAsString());
        assertEquals("Goblin Piker", cards.get(0).getAsJsonObject().get("name").getAsString());
        assertEquals("reveal:r5:1", cards.get(1).getAsJsonObject().get("id").getAsString());
        assertEquals("card:39", cards.get(2).getAsJsonObject().get("id").getAsString(), "one on the table keeps its own");
        assertFalse(bob.toString().contains("card:8\""));
    }

    @Test
    void aManaFromACardNowHiddenSaysUnseen() {
        JsonObject bob = JsonParser.parseString("""
                {"payments": [{"n": 3, "mana": [{"colour": "G", "from": "card:8"}]}]}
                """).getAsJsonObject();
        HiddenIds.strip(bob, HiddenIds.hiddenZones(ZONES, 2));
        assertEquals("unseen", bob.getAsJsonArray("payments").get(0).getAsJsonObject()
                .getAsJsonArray("mana").get(0).getAsJsonObject().get("from").getAsString());
    }

    @Test
    void aCopyNamesWhatItCopiedOnlyWhileTheReaderMaySeeIt() {
        // Alice's Clone (card:39) copied Bob's Angel, now back in
        // Bob's hand (card:20). Alice keeps "a copy" and loses the id; Bob,
        // whose hand it is, keeps both. The Bolt it was aimed by keeps its spot.
        String board = """
                {"battlefield": [{"id": "card:39", "copy": true, "copyOf": "card:20", "artOwner": 2}],
                 "hand": %s, "otherHands": [],
                 "stack": [{"id": "stack:4", "source": "card:7", "targets": [{"object": "card:20"}]}]}
                """;
        JsonObject alice = JsonParser.parseString(board.formatted("[{\"id\": \"card:7\"}]")).getAsJsonObject();
        HiddenIds.strip(alice, HiddenIds.hiddenZones(ZONES, 1));
        JsonObject clone = alice.getAsJsonArray("battlefield").get(0).getAsJsonObject();
        assertTrue(clone.get("copy").getAsBoolean());
        assertFalse(clone.has("copyOf"), "no handle on a card in Bob's hand: " + alice);
        assertEquals(2, clone.get("artOwner").getAsInt(), "whose picture it wears is public");
        assertFalse(alice.toString().contains("card:20\""), alice.toString());
        JsonObject bob = JsonParser.parseString(board.formatted("[{\"id\": \"card:20\"}]")).getAsJsonObject();
        HiddenIds.strip(bob, HiddenIds.hiddenZones(ZONES, 2));
        assertEquals("card:20", bob.getAsJsonArray("battlefield").get(0).getAsJsonObject().get("copyOf").getAsString());
    }

    @Test
    void aCopyOnItsWayKeepsItsOwnCardButNoHandleOnAHiddenTarget() {
        // A storm copy on its way (`copying`, card:90) aims at a
        // card now in Bob's hand (card:20). Its own card is on the board for
        // everyone; the target's id goes for Alice and stays for Bob.
        String board = """
                {"battlefield": [], "hand": %s, "otherHands": [], "stack": [],
                 "copying": [{"id": "copying:41", "source": "card:90", "copy": true, "copyOf": "stack:3",
                              "group": "copies:41", "aiming": true, "targets": [{"object": "card:20"}]}]}
                """;
        JsonObject alice = JsonParser.parseString(board.formatted("[{\"id\": \"card:7\"}]")).getAsJsonObject();
        HiddenIds.strip(alice, HiddenIds.hiddenZones(ZONES, 1));
        JsonObject copy = alice.getAsJsonArray("copying").get(0).getAsJsonObject();
        assertEquals("card:90", copy.get("source").getAsString());
        assertEquals("copies:41", copy.get("group").getAsString(), "a batch id is no card id");
        assertFalse(alice.toString().contains("card:20"), alice.toString());
        JsonObject bob = JsonParser.parseString(board.formatted("[{\"id\": \"card:20\"}]")).getAsJsonObject();
        HiddenIds.strip(bob, HiddenIds.hiddenZones(ZONES, 2));
        assertTrue(bob.toString().contains("card:20"), bob.toString());
    }

    @Test
    void aPreparedCreatureNamesItsSpellInExileToBoth() {
        // Studious First-Year (card:39) is prepared with Rampant
        // Growth (card:121), face up in exile: public, kept for both seats.
        String board = """
                {"battlefield": [{"id": "card:39", "prepared": "card:121"}], "hand": [], "otherHands": [],
                 "exile": [{"id": "card:121", "copy": true, "copyOf": "card:39"}], "stack": []}
                """;
        for (int seat : new int[] {1, 2}) {
            JsonObject seen = JsonParser.parseString(board).getAsJsonObject();
            assertEquals(0, HiddenIds.strip(seen, HiddenIds.hiddenZones(ZONES, seat)));
            assertEquals("card:121", seen.getAsJsonArray("battlefield").get(0).getAsJsonObject()
                    .get("prepared").getAsString());
        }
    }

    /**
     * A real game (scripts/traces/check-hidden-tops.py): Alice's Sensei's
     * Divining Top (card:30) drew her a card and went on top of her library,
     * under two of its own "look at the top three" still on the stack.
     */
    private static JsonObject topWentHome(String libraryTop) {
        return JsonParser.parseString("""
                {"hand": [], "libraryTop": %s,
                 "stack": [{"id": "stack:24", "name": "Sensei's Divining Top", "kind": "ability",
                            "description": "Sensei's Divining Top (30) - Look at the top 3 cards of Alice's library.",
                            "source": "card:30", "owner": 1, "controller": 1, "targets": []},
                           {"id": "stack:22", "name": "Sensei's Divining Top", "kind": "ability",
                            "source": "card:30", "owner": 1, "controller": 1, "targets": []},
                           {"id": "stack:25", "name": "Shock", "kind": "spell",
                            "description": "Shock (40) - Shock deals 2 damage to any target. (3)",
                            "source": "card:40", "owner": 2, "controller": 2, "targets": []}],
                 "payments": [{"n": 5, "for": "card:30", "mana": [{"colour": "C", "from": "card:39"}]}]}
                """.formatted(libraryTop)).getAsJsonObject();
    }

    @Test
    void anAbilityOnTheStackIsNoHandleOnItsCardNowInALibrary() {
        JsonObject bob = topWentHome("[]");
        HiddenIds.strip(bob, HiddenIds.hiddenZones(ZONES, 2));
        assertFalse(bob.toString().contains("card:30\""), "no id of Alice's library top card: " + bob);
        JsonObject look = bob.getAsJsonArray("stack").get(0).getAsJsonObject();
        assertFalse(look.has("source"));
        assertEquals("Sensei's Divining Top", look.get("name").getAsString(), "what it is stays public");
        assertEquals("stack:24", look.get("id").getAsString());
        assertFalse(bob.getAsJsonArray("payments").get(0).getAsJsonObject().has("for"));
        assertEquals("card:40", bob.getAsJsonArray("stack").get(2).getAsJsonObject().get("source").getAsString(),
                "a spell's card is on the stack, hidden from no one");
        assertEquals("Sensei's Divining Top - Look at the top 3 cards of Alice's library.",
                look.get("description").getAsString(), "nor its id in Forge's own words");
        assertEquals("Shock (40) - Shock deals 2 damage to any target. (3)",
                bob.getAsJsonArray("stack").get(2).getAsJsonObject().get("description").getAsString(),
                "a card on view, and a number that is no hidden card's, keep their words");
    }

    @Test
    void theOwnerShownHerTopKeepsTheHandle() {
        // HID-003: Forge shows Alice her own top card; her board keeps every id of it.
        JsonObject alice = topWentHome("[{\"id\": \"card:30\", \"known\": true, \"owner\": 1}]");
        HiddenIds.strip(alice, HiddenIds.hiddenZones(ZONES, 1));
        assertEquals("card:30", alice.getAsJsonArray("stack").get(0).getAsJsonObject().get("source").getAsString());
        assertEquals("card:30", alice.getAsJsonArray("payments").get(0).getAsJsonObject().get("for").getAsString());
        assertTrue(alice.getAsJsonArray("stack").get(0).getAsJsonObject().get("description").getAsString()
                .contains("(30)"));
    }

    @Test
    void aPlayersNameIsNeverTakenForACard() {
        // Bob is called "card:8", the number of a card in Alice's hand.
        JsonObject bob = JsonParser.parseString("""
                {"players": [{"name": "card:8", "seat": 2}], "stack": [{"source": "card:8"}]}
                """).getAsJsonObject();
        HiddenIds.strip(bob, HiddenIds.hiddenZones(ZONES, 2));
        assertEquals("card:8", bob.getAsJsonArray("players").get(0).getAsJsonObject().get("name").getAsString());
        assertFalse(bob.getAsJsonArray("stack").get(0).getAsJsonObject().has("source"), "the card itself is hidden");
    }
}
