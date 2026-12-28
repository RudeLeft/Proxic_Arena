package net.barnflix.proxic.worker.game.view;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import forge.LobbyPlayer;
import forge.StaticData;
import forge.deck.Deck;
import forge.game.Game;
import forge.game.Match;
import forge.game.card.Card;
import forge.game.card.CardFactory;
import forge.game.player.IGameEntitiesFactory;
import forge.game.player.Player;
import forge.game.player.PlayerController;
import forge.game.player.RegisteredPlayer;
import forge.game.zone.ZoneType;
import forge.item.IPaperCard;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.ForgeRuntime;
import net.barnflix.proxic.worker.game.run.GameHost;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Spec 0220 (Phase 12 Decision 95 S4 A) -- a card's rules text travels as
 * {@code rulesText}, Forge's own current text, so a card or token with no
 * picture can show its words in the picture's place. Only for a card the
 * viewer may identify, never for a face-down one (HID-003: both seats).
 */
class RulesText0220Test {

    @BeforeAll
    static void loadForge() {
        List<Path> candidates = new ArrayList<>();
        String given = System.getProperty("forge.res", System.getenv("FORGE_RES"));
        if (given != null) {
            candidates.add(Path.of(given));
        }
        candidates.add(Path.of("..", "spikes", "forge-phase0a", "forge-upstream", "forge-gui", "res"));
        candidates.add(Path.of("/forge/forge-gui/res"));
        Path res = candidates.stream().filter(p -> Files.isDirectory(p.resolve("cardsfolder"))).findFirst()
                .orElseThrow(() -> new AssertionError("Forge's resources not found in " + candidates
                        + " -- set -Dforge.res=<forge-gui/res>"));
        new ForgeRuntime(new File(res.toAbsolutePath().toString())).ensureLoaded();
    }

    private static final class TestSeat extends LobbyPlayer implements IGameEntitiesFactory {
        TestSeat(String name) {
            super(name);
        }

        @Override
        public void hear(LobbyPlayer player, String message) {
        }

        @Override
        public PlayerController createMindSlaveController(Player master, Player slave) {
            return null;
        }

        @Override
        public Player createIngamePlayer(Game game, int id) {
            return new Player(getName(), game, id);
        }
    }

    private Game game;
    private Player alice;
    private Player bob;
    private Map<Player, Integer> seats;

    private void newGame() {
        List<RegisteredPlayer> regs = List.of(
                new RegisteredPlayer(new Deck()).setPlayer(new TestSeat("Alice")),
                new RegisteredPlayer(new Deck()).setPlayer(new TestSeat("Bob")));
        Match match = new Match(GameHost.matchRules(), regs, "spec 0220");
        game = new Game(regs, GameHost.matchRules(), match);
        alice = game.getPlayers().get(0);
        bob = game.getPlayers().get(1);
        seats = new LinkedHashMap<>();
        seats.put(alice, 1);
        seats.put(bob, 2);
    }

    private Card put(Player owner, IPaperCard paper, ZoneType zone) {
        Card card = CardFactory.getCard(paper, owner, game);
        card.setGameTimestamp(game.getNextTimestamp());
        game.getAction().moveTo(owner.getZone(zone), card, null, null);
        return game.findById(card.getId());
    }

    private Card onBattlefield(Player owner, String name) {
        IPaperCard paper = StaticData.instance().getCommonCards().getCard(name);
        assertNotNull(paper, name + " is not in Forge's cards");
        return put(owner, paper, ZoneType.Battlefield);
    }

    /** F-0220-W1 -- a card's abilities travel, mana symbols in Forge's notation, CARDNAME as its name. */
    @Test
    void aCardsRulesTextIsSent() {
        newGame();
        Card elves = onBattlefield(alice, "Llanowar Elves");
        JsonObject seen = ViewerSnapshot.describeFor(elves, bob.getView(), seats);
        assertTrue(seen.has("rulesText"), "Bob may read a card on the table: " + seen);
        assertTrue(seen.get("rulesText").getAsString().contains("{T}: Add {G}."), seen + "");
        // Forge's placeholder never reaches a player (spec 0205).
        Card fire = onBattlefield(alice, "Fire Imp");
        String imp = ViewerSnapshot.describeFor(fire, alice.getView(), seats).get("rulesText").getAsString();
        assertFalse(imp.contains("CARDNAME"), imp);
        assertTrue(imp.contains("Fire Imp"), imp);
        // A vanilla creature has nothing to say: no field at all.
        Card bears = onBattlefield(alice, "Grizzly Bears");
        assertFalse(ViewerSnapshot.describeFor(bears, alice.getView(), seats).has("rulesText"));
    }

    /** F-0220-W2 -- a token's words: Food's ability (the case no picture covered). */
    @Test
    void aTokensRulesTextIsSent() {
        newGame();
        IPaperCard food = StaticData.instance().getAllTokens().getToken("c_a_food_sac");
        assertNotNull(food, "Forge's Food token script");
        Card token = put(alice, food, ZoneType.Battlefield);
        JsonObject seen = ViewerSnapshot.describeFor(token, alice.getView(), seats);
        String text = seen.get("rulesText").getAsString();
        assertTrue(text.contains("{2}, {T}, Sacrifice"), text);
        assertTrue(text.contains("You gain 3 life."), text);
    }

    /** F-0220-W3 -- the text is the card's NOW: a keyword an effect gave it is in it. */
    @Test
    void theTextIsTheCardsNow() {
        newGame();
        Card bears = onBattlefield(alice, "Grizzly Bears");
        Card rancor = onBattlefield(alice, "Rancor");
        rancor.attachToEntity(bears, null);
        game.getAction().checkStaticAbilities();
        String text = ViewerSnapshot.describeFor(bears, alice.getView(), seats).get("rulesText").getAsString();
        assertTrue(text.contains("Trample"), text);
    }

    /**
     * F-0220-W5 (S1 A) -- the keyword titles the page reads what a sigil holds
     * from, as Forge names them: a colour after "Hexproof from", and
     * "creature", "artifact" (singular, as Forge says it) and everything
     * after "Protection from".
     */
    @Test
    void theTitlesNameWhatTheSigilsHold() {
        newGame();
        String[][] cases = {
            {"Knight of Grace", "Hexproof from black"},
            {"Beloved Chaplain", "Protection from creature"},
            {"Tel-Jilad Chosen", "Protection from artifact"},
            {"Progenitus", "Protection from everything"},
        };
        for (String[] each : cases) {
            Card card = onBattlefield(alice, each[0]);
            JsonObject seen = ViewerSnapshot.describeFor(card, bob.getView(), seats);
            assertTrue(seen.getAsJsonArray("keywords").toString().contains("\"" + each[1] + "\""),
                    each[0] + ": " + seen.getAsJsonArray("keywords"));
        }
    }

    /** F-0220-W4 -- HID-003: a face-down card's words go to nobody, from both seats. */
    @Test
    void aFaceDownCardsWordsStayHidden() {
        newGame();
        Card elves = onBattlefield(alice, "Llanowar Elves");
        assertTrue(elves.turnFaceDown(true));
        JsonObject theirs = ViewerSnapshot.describeFor(elves, bob.getView(), seats);
        assertFalse(theirs.has("rulesText"), "Bob may not know it: " + theirs);
        assertFalse(theirs.toString().contains("Add {G}"), theirs + "");
        JsonObject mine = ViewerSnapshot.describeFor(elves, alice.getView(), seats);
        assertEquals("Llanowar Elves", mine.get("name").getAsString(), "Alice may know it: " + mine);
        assertFalse(mine.has("rulesText"), "its back is all the table shows: " + mine);
    }

    /**
     * CI 50076178219 (the first full run after spec 0220) -- the words are a
     * player's (check-wording): no developer's note from Forge's script, no
     * double space or line-end space where Forge joins a card's parts, and
     * Forge's built cost English put right ("creaturess").
     */
    @Test
    void theWordsAreCleanedOfForgesLeftovers() {
        newGame();
        String[][] cases = {
            {"Mountain Mover", "Whenever Mountain Mover enters or attacks"},
            {"Harness Infinity", "Exchange your hand and graveyard. Exile Harness Infinity."},
            {"Halo Fountain", "Untap two tapped creatures you control"},
            {"Ephemerate", "under its owner's control.\nRebound"},
        };
        for (String[] each : cases) {
            Card card = onBattlefield(alice, each[0]);
            JsonObject seen = ViewerSnapshot.describeFor(card, alice.getView(), seats);
            String text = seen.get("rulesText").getAsString();
            assertTrue(text.contains(each[1]), each[0] + ": " + text);
            assertFalse(text.contains("Developer's note"), each[0] + ": " + text);
            assertFalse(text.contains("  "), each[0] + ": " + text);
            assertFalse(text.contains(" \n"), each[0] + ": " + text);
            assertFalse(text.contains("creaturess"), each[0] + ": " + text);
        }
    }
}
