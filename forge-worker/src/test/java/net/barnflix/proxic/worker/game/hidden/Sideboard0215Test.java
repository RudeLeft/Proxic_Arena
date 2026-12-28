package net.barnflix.proxic.worker.game.hidden;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import forge.LobbyPlayer;
import forge.StaticData;
import forge.deck.Deck;
import forge.game.Game;
import forge.game.Match;
import forge.game.ability.AbilityFactory;
import forge.game.card.Card;
import forge.game.card.CardCollection;
import forge.game.card.CardFactory;
import forge.game.player.IGameEntitiesFactory;
import forge.game.player.Player;
import forge.game.player.PlayerController;
import forge.game.player.RegisteredPlayer;
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;
import forge.item.PaperCard;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.ForgeRuntime;
import net.barnflix.proxic.worker.game.report.ActionReports;
import net.barnflix.proxic.worker.game.report.ReportWords;
import net.barnflix.proxic.worker.game.run.GameHost;
import net.barnflix.proxic.worker.game.ask.MatchController;
import net.barnflix.proxic.worker.game.view.ViewerSnapshot;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Map;
import java.util.Set;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Spec 0215 (Phase 12 Decision 90) -- the optional sideboard in a game.
 *
 * R4: a player's sideboard is hidden from the other player (CR 400.11 says
 * nothing makes it public); its cards reach the board only for their owner,
 * and their ids never reach the other seat. A wish that finds nothing in a
 * sideboard says so in its own words (Decision 88's report, kept for decks
 * with no sideboard). S2: a chosen companion is revealed (CR 702.139a): the
 * other player is told, with the card face up, and both see it.
 *
 * The games themselves are scripts/check-sideboard.py (Burning Wish takes a
 * sorcery, Lurrus paid for {3}, Wizened Arbiter puts a card into the
 * sideboard), from both seats.
 */
class Sideboard0215Test {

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
    private GameHost host;
    private MatchController controller;

    private void newGame() {
        TestSeat aliceSeat = new TestSeat("Alice");
        List<RegisteredPlayer> regs = List.of(
                new RegisteredPlayer(new Deck()).setPlayer(aliceSeat),
                new RegisteredPlayer(new Deck()).setPlayer(new TestSeat("Bob")));
        Match match = new Match(GameHost.matchRules(), regs, "spec 0215");
        game = new Game(regs, GameHost.matchRules(), match);
        alice = game.getPlayers().get(0);
        bob = game.getPlayers().get(1);
        host = new GameHost();
        controller = new MatchController(game, alice, aliceSeat, host, 1, 1);
        alice.setFirstController(controller);
    }

    private Card put(Player owner, String name, ZoneType zone) {
        PaperCard paper = StaticData.instance().getCommonCards().getCard(name);
        assertNotNull(paper, name + " is not in Forge's cards");
        Card card = CardFactory.getCard(paper, owner, game);
        card.setGameTimestamp(game.getNextTimestamp());
        game.getAction().moveTo(owner.getZone(zone), card, null, null);
        // The game's lookup skips a sideboard: the card as it is there.
        return owner.getCardsIn(zone).stream().filter(c -> c.getId() == card.getId()).findFirst()
                .orElseGet(() -> game.findById(card.getId()));
    }

    private SpellAbility spell(Card card) {
        SpellAbility sa = card.getFirstSpellAbility();
        sa.setActivatingPlayer(alice);
        return sa;
    }


    private static JsonObject named(Card c) {
        JsonObject o = new JsonObject();
        o.addProperty("name", c.getName());
        o.addProperty("known", true);
        return o;
    }

    /** F-0215-D -- a wish with a sideboard it can take nothing from: the words say so (not "no sideboard"). */
    @Test
    void aWishThatFindsNothingInASideboardSaysSo() {
        newGame();
        Card wish = put(alice, "Burning Wish", ZoneType.Hand);
        put(alice, "Grizzly Bears", ZoneType.Sideboard);
        Card got = controller.chooseSingleCardForZoneChange(ZoneType.Hand, List.of(ZoneType.Sideboard), spell(wish),
                new CardCollection(), null, "Select a card from outside the game", true, alice);
        assertNull(got);
        assertNotNull(host.lastFoundNothing(), "Alice is told");
        assertEquals("Burning Wish found nothing: your sideboard has no card it can take.",
                host.lastFoundNothing().said());
        assertEquals("Burning Wish found nothing: this deck has no sideboard.",
                ReportWords.foundNothingWords("Burning Wish", false), "Decision 88's words stay for no sideboard");
    }

    /** F-0215-E -- the sideboard's ids are hidden from the other seat, shown to the owner (R4). */
    @Test
    void theSideboardIsTheOwnersAlone() {
        newGame();
        Card axe = put(alice, "Lava Axe", ZoneType.Sideboard);
        Map<Player, Integer> seats = Map.of(alice, 1, bob, 2);
        Map<Integer, Map<String, List<Integer>>> zones = HiddenIds.zonesOf(game, seats);
        assertEquals(List.of(axe.getId()), zones.get(1).get("sideboard"));
        Set<String> hiddenForBob = HiddenIds.hiddenZones(zones, 2);
        Set<String> hiddenForAlice = HiddenIds.hiddenZones(zones, 1);
        assertTrue(hiddenForBob.contains("card:" + axe.getId()), "Bob may not hold its id");
        assertFalse(hiddenForAlice.contains("card:" + axe.getId()), "Alice may");
        // The engine shows it to its owner (CardView#canBeShownTo); to an
        // opponent only once the game has made them opponents -- the Lab's
        // check-sideboard.py reads the other seat's real boards for that.
        assertTrue(axe.getView().canBeShownTo(alice.getView()), "the engine shows it to its owner");
    }

    /**
     * F-0215-F -- a chosen companion: the other player is told, with the card
     * face up (it is revealed, CR 702.139a); its owner is not (they chose it),
     * nor told "can't be your companion".
     */
    @Test
    void aChosenCompanionIsToldToTheOtherPlayerFaceUp() {
        newGame();
        ActionReports reports = new ActionReports(game, new AtomicLong());
        Card lurrus = put(alice, "Lurrus of the Dream-Den", ZoneType.Command);
        assertTrue(ViewerSnapshot.isCompanion(lurrus));
        reports.turnReports.releaseAnte();
        JsonObject forBob = reports.reportReader.reportFor(bob, id -> false, Sideboard0215Test::named, p -> p == alice ? 1 : 2);
        JsonObject forAlice = reports.reportReader.reportFor(alice, id -> false, Sideboard0215Test::named, p -> p == alice ? 1 : 2);
        assertNotNull(forBob, "Bob is told");
        assertEquals("Alice's companion is Lurrus of the Dream-Den.", forBob.get("said").getAsString());
        JsonObject card = forBob.getAsJsonArray("cards").get(0).getAsJsonObject();
        assertEquals("Lurrus of the Dream-Den", card.get("name").getAsString(), "face up: " + card);
        assertFalse(card.has("faceDown"), "never a back: " + card);
        assertTrue(card.get("id").getAsString().startsWith("action:"), "never the card's own id");
        assertTrue(forAlice == null || !forAlice.toString().contains("companion"),
                "Alice chose it; she is told nothing: " + forAlice);
    }

    /** F-0215-G -- a deck with a sideboard but no companion chosen is not told "no sideboard". */
    @Test
    void aCompanionLeftInTheSideboardIsNotToldNoSideboard() {
        newGame();
        ActionReports reports = new ActionReports(game, new AtomicLong());
        put(alice, "Lurrus of the Dream-Den", ZoneType.Sideboard);
        reports.turnReports.releaseAnte();
        JsonObject forAlice = reports.reportReader.reportFor(alice, id -> true, Sideboard0215Test::named, p -> p == alice ? 1 : 2);
        assertTrue(forAlice == null || !forAlice.toString().contains("no sideboard"), String.valueOf(forAlice));
    }
}
