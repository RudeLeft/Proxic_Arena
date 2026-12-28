package net.barnflix.proxic.worker.game.view;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonArray;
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
import forge.item.PaperCard;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.ForgeRuntime;
import net.barnflix.proxic.worker.game.run.GameHost;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Spec 0196 (Phase 12 Standard 6; the sigil sheet's "Chosen colour, type or
 * name") -- the card name a permanent named (Pithing Needle, Meddling Mage)
 * is sent as {@code chosenNames}, read from Forge's own {@code getNamedCards},
 * only to a viewer who may identify the card (HID-003).
 */
class States0196Test {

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
        Match match = new Match(GameHost.matchRules(), regs, "spec 0196");
        game = new Game(regs, GameHost.matchRules(), match);
        alice = game.getPlayers().get(0);
        bob = game.getPlayers().get(1);
        seats = new LinkedHashMap<>();
        seats.put(alice, 1);
        seats.put(bob, 2);
    }

    private Card onBattlefield(Player owner, String name) {
        PaperCard paper = StaticData.instance().getCommonCards().getCard(name);
        assertNotNull(paper, name + " is not in Forge's cards");
        Card card = CardFactory.getCard(paper, owner, game);
        card.setGameTimestamp(game.getNextTimestamp());
        game.getAction().moveTo(owner.getZone(ZoneType.Battlefield), card, null, null);
        return game.findById(card.getId());
    }

    private Card attach(Player owner, String aura, Card to) {
        Card a = onBattlefield(owner, aura);
        a.attachToEntity(to, null);
        game.getAction().checkStaticAbilities();
        return a;
    }

    private JsonObject states(Card card) {
        return States.of(card, seats, true);
    }

    private static boolean has(JsonObject o, String key) {
        return o != null && o.has(key);
    }

    /** F-0196-A -- Pithing Needle's named card is sent; nothing when none was named. */
    @Test
    void theNamedCardIsSent() {
        newGame();
        Card needle = onBattlefield(alice, "Pithing Needle");
        assertFalse(has(states(needle), "chosenNames"), "nothing named yet");
        needle.addNamedCard("Grim Lavamancer");
        JsonArray names = states(needle).getAsJsonArray("chosenNames");
        assertEquals(1, names.size());
        assertEquals("Grim Lavamancer", names.get(0).getAsString());
        // Two names (a card naming twice) both travel, once each.
        needle.addNamedCard("Lightning Bolt");
        needle.addNamedCard("Lightning Bolt");
        names = states(needle).getAsJsonArray("chosenNames");
        assertEquals(2, names.size(), names + "");
        assertEquals("Lightning Bolt", names.get(1).getAsString());
        // Not for a viewer who may not identify the card.
        assertFalse(has(States.of(needle, seats, false), "chosenNames"));
    }

    /** F-0196-B -- HID-003: a face-down card's chosen name goes to its controller only, from both seats. */
    @Test
    void aFaceDownCardsNameStaysHidden() {
        newGame();
        Card mage = onBattlefield(alice, "Meddling Mage");
        mage.addNamedCard("Counterspell");
        mage.turnFaceDown(true);
        JsonObject theirs = ViewerSnapshot.describeShown(mage, bob.getView(), seats);
        assertFalse(theirs.toString().contains("Counterspell"), "Bob is not told the name: " + theirs);
        assertFalse(theirs.toString().contains("chosenNames"), theirs + "");
        JsonObject mine = ViewerSnapshot.describeShown(mage, alice.getView(), seats);
        assertTrue(mine.getAsJsonObject("states").has("chosenNames"), "Alice may know it: " + mine);
    }
}
