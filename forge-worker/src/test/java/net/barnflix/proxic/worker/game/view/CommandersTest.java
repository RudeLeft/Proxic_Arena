package net.barnflix.proxic.worker.game.view;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import forge.LobbyPlayer;
import forge.StaticData;
import forge.deck.Deck;
import forge.deck.DeckSection;
import forge.game.Game;
import forge.game.Match;
import forge.game.card.Card;
import forge.game.player.IGameEntitiesFactory;
import forge.game.player.Player;
import forge.game.player.PlayerController;
import forge.game.player.RegisteredPlayer;
import forge.game.zone.ZoneType;
import net.barnflix.proxic.worker.ForgeFiles;
import net.barnflix.proxic.worker.ForgeRuntime;
import net.barnflix.proxic.worker.game.ask.MatchController;
import net.barnflix.proxic.worker.game.run.GameHost;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

/**
 * What each player is told of a commander: which card it is always, where it
 * is only while that is public. The games themselves are
 * scripts/lab/check-commander.py.
 */
class CommandersTest {

    private static final String RAFFINE = "Raffine, Scheming Seer";

    private Game game;
    private Player alice;
    private Player bob;

    @BeforeAll
    static void loadForge() {
        new ForgeRuntime(ForgeFiles.res().toFile()).ensureLoaded();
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

    @BeforeEach
    void newGame() {
        Deck deck = new Deck();
        deck.getOrCreate(DeckSection.Commander).add(StaticData.instance().getCommonCards().getCard(RAFFINE));
        TestSeat aliceSeat = new TestSeat("Alice");
        List<RegisteredPlayer> regs = List.of(
                RegisteredPlayer.forCommander(deck).setPlayer(aliceSeat),
                new RegisteredPlayer(new Deck()).setPlayer(new TestSeat("Bob")));
        game = new Game(regs, GameHost.commanderRules(), new Match(GameHost.commanderRules(), regs, "test"));
        alice = game.getPlayers().get(0);
        bob = game.getPlayers().get(1);
        alice.setFirstController(new MatchController(game, alice, aliceSeat, new GameHost(), 1, 1));
        alice.initVariantsZones(regs.get(0));
    }

    private JsonObject told(Player viewer) {
        return Commanders.of(game, viewer, Map.of(alice, 1, bob, 2)).get(0).getAsJsonObject();
    }

    /** Put there by hand: a real move first asks its owner where it goes. */
    private void move(ZoneType zone) {
        Card commander = game.getCardState(alice.getCommanders().get(0));
        commander.getZone().remove(commander);
        alice.getZone(zone).add(commander);
    }

    @Test
    void bothPlayersAreToldOfACommanderInTheCommandZone() {
        for (Player viewer : List.of(alice, bob)) {
            JsonObject told = told(viewer);
            assertEquals(RAFFINE, told.get("name").getAsString());
            assertEquals(1, told.get("seat").getAsInt());
            assertEquals("command", told.get("place").getAsString());
            assertEquals(0, told.get("casts").getAsInt());
            assertTrue(told.has("id"), "it can be clicked: " + told);
            assertTrue(told.getAsJsonArray("damage").isEmpty());
        }
    }

    /** In a hand its owner is told so; the other player reads the same as for a library, with no id. */
    @Test
    void theOtherPlayerIsNeverToldThatACommanderIsInAHand() {
        move(ZoneType.Hand);
        assertEquals("hand", told(alice).get("place").getAsString());
        JsonObject inHand = told(bob);
        assertEquals("hidden", inHand.get("place").getAsString());
        assertFalse(inHand.has("id"), "no id: " + inHand);
        assertEquals(RAFFINE, inHand.getAsJsonObject("card").get("name").getAsString(), "still readable");
        assertFalse(inHand.getAsJsonObject("card").has("id"), "no id inside either: " + inHand);
        move(ZoneType.Library);
        assertEquals(inHand, told(bob), "a hand and a library read the same");
    }

    @Test
    void damageIsToldForEachPlayerItHit() {
        bob.addCommanderDamage(alice.getCommanders().get(0), 14);
        JsonObject hit = told(bob).getAsJsonArray("damage").get(0).getAsJsonObject();
        assertEquals(2, hit.get("seat").getAsInt());
        assertEquals(14, hit.get("dealt").getAsInt());
    }
}
