package net.barnflix.proxic.worker.game.hidden;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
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
import net.barnflix.proxic.worker.game.ask.MatchController;
import net.barnflix.proxic.worker.game.report.PlayLog;
import net.barnflix.proxic.worker.game.view.ViewerSnapshot;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Spec 0260 item 5 (deep dive 5, C-01 and C-02) -- on Forge's own game, what
 * each seat is SENT: another player's hand is in no snapshot but its owner's
 * (ViewerSnapshot's otherHands), and a draw is named to the drawer alone, never
 * in the other player's log line or the public one (PlayLog.cardFor). Before
 * this, the snapshot sent every hand to everyone, or the log named every draw,
 * and every worker test still passed. Both seats (HID-003).
 */
class HiddenCards0260Test {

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
        TestSeat aliceSeat = new TestSeat("Alice");
        TestSeat bobSeat = new TestSeat("Bob");
        List<RegisteredPlayer> regs = List.of(
                new RegisteredPlayer(new Deck()).setPlayer(aliceSeat),
                new RegisteredPlayer(new Deck()).setPlayer(bobSeat));
        Match match = new Match(GameHost.matchRules(), regs, "spec 0260");
        game = new Game(regs, GameHost.matchRules(), match);
        alice = game.getPlayers().get(0);
        bob = game.getPlayers().get(1);
        GameHost host = new GameHost();
        alice.setFirstController(new MatchController(game, alice, aliceSeat, host, 1, 1));
        bob.setFirstController(new MatchController(game, bob, bobSeat, host, 2, 2));
        seats = new LinkedHashMap<>();
        seats.put(alice, 1);
        seats.put(bob, 2);
    }

    private Card put(Player owner, String name, ZoneType zone) {
        PaperCard paper = StaticData.instance().getCommonCards().getCard(name);
        assertNotNull(paper, name + " is not in Forge's cards");
        Card card = CardFactory.getCard(paper, owner, game);
        card.setGameTimestamp(game.getNextTimestamp());
        game.getAction().moveTo(owner.getZone(zone), card, null, null);
        return game.findById(card.getId());
    }

    /** The id the wire would carry for [card], quoted, so card:12 is not found in card:123. */
    private static String idOf(Card card) {
        return "\"card:" + card.getId() + "\"";
    }

    private JsonObject boardFor(Player viewer) {
        return ViewerSnapshot.of(game, viewer, seats, 1, List.of(), 1, null);
    }

    /** C-01: Bob's board carries nothing of Alice's hand, Alice's nothing of Bob's; each holds their own. */
    @Test
    void anotherPlayersHandIsInNoBoardButTheirOwn() {
        newGame();
        Card bolt = put(alice, "Lightning Bolt", ZoneType.Hand);
        Card growth = put(bob, "Giant Growth", ZoneType.Hand);
        for (Object[] seat : new Object[][] {{bob, bolt, growth}, {alice, growth, bolt}}) {
            Player viewer = (Player) seat[0];
            Card theirs = (Card) seat[1];
            Card own = (Card) seat[2];
            JsonObject board = boardFor(viewer);
            String sent = board.toString();
            assertEquals(0, board.getAsJsonArray("otherHands").size(),
                    viewer.getName() + " is sent the other hand: " + board.get("otherHands"));
            assertFalse(sent.contains(theirs.getName()), viewer.getName() + "'s board names " + theirs.getName());
            assertFalse(sent.contains(idOf(theirs)), viewer.getName() + "'s board carries its id");
            // Their own hand is there, named: the check above is not of an empty board.
            assertTrue(board.getAsJsonArray("hand").toString().contains(own.getName()),
                    viewer.getName() + "'s own hand: " + board.get("hand"));
        }
        // The public board (spectators) carries neither hand.
        String everyone = boardFor(null).toString();
        assertFalse(everyone.contains("Lightning Bolt") || everyone.contains("Giant Growth"), everyone);
        assertFalse(everyone.contains(idOf(bolt)) || everyone.contains(idOf(growth)), everyone);
    }

    /** C-02: a draw, on Forge's own game and its events, is named to the drawer and nobody else. */
    @Test
    void aDrawIsNamedToTheDrawerOnlyInTheLogEachSeatIsSent() {
        newGame();
        PlayLog log = new PlayLog(game, seats::get);
        game.subscribeToEvents(log.new Listener());
        for (Object[] turn : new Object[][] {{bob, "Giant Growth", 2, 1}, {alice, "Lightning Bolt", 1, 2}}) {
            Player drawer = (Player) turn[0];
            String name = (String) turn[1];
            int drawerSeat = (int) turn[2];
            int otherSeat = (int) turn[3];
            Card card = put(drawer, name, ZoneType.Library);
            log.flush(1);
            drawer.drawCard();
            assertEquals(ZoneType.Hand, game.findById(card.getId()).getZone().getZoneType());
            Map<Integer, JsonArray> lines = log.flush(2);
            String drawers = String.valueOf(lines.get(drawerSeat));
            String others = String.valueOf(lines.get(otherSeat));
            String everyone = String.valueOf(lines.get(PlayLog.PUBLIC_SEAT));
            assertTrue(drawers.contains(name), "the drawer reads what they drew: " + drawers);
            assertTrue(others.contains("drew"), "the other player is told of a draw: " + others);
            assertFalse(others.contains(name), "the other player's line names the draw: " + others);
            assertFalse(others.contains(idOf(card)), "the other player's line carries its id: " + others);
            assertFalse(everyone.contains(name), "the public line names the draw: " + everyone);
            assertFalse(everyone.contains(idOf(card)), "the public line carries its id: " + everyone);
        }
    }
}
