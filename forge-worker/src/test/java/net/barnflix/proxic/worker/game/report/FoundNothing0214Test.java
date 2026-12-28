package net.barnflix.proxic.worker.game.report;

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
import net.barnflix.proxic.worker.game.run.GameHost;
import net.barnflix.proxic.worker.game.ask.MatchController;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Spec 0214 (Phase 12 Decision 88) -- a card that reaches outside the game
 * and finds nothing says so. An Open Format deck has no sideboard (FMT-002),
 * so the engine offers an empty list when Burning Wish, Research, Mountain
 * Mover or Wizened Arbiter reach there; the worker tells the card's own
 * player, in the standard report window, "Burning Wish found nothing: this
 * deck has no sideboard." The other player is told nothing; nothing in the
 * game changes (the answer is the same empty answer as before). A companion
 * in a deck is told once, at the first turn, to its owner alone.
 *
 * The Lab's check-found-nothing.py plays Burning Wish (and the others) in a
 * real game: the report to seat 1 only, and the game goes on.
 */
class FoundNothing0214Test {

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
        Match match = new Match(GameHost.matchRules(), regs, "spec 0214");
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
        return game.findById(card.getId());
    }

    private SpellAbility spell(Card card) {
        SpellAbility sa = card.getFirstSpellAbility();
        sa.setActivatingPlayer(alice);
        return sa;
    }

    /**
     * F-0214-A -- Burning Wish resolves with no sideboard: the engine offers
     * nothing from outside the game, the answer is nothing (as before), and
     * Alice is told why, about her own card, in Decision 88's words.
     */
    @Test
    void burningWishThatFindsNothingSaysSo() {
        newGame();
        Card wish = put(alice, "Burning Wish", ZoneType.Hand);
        Card got = controller.chooseSingleCardForZoneChange(ZoneType.Hand, List.of(ZoneType.Sideboard), spell(wish),
                new CardCollection(), null, "Select a card from outside the game", true, alice);
        assertNull(got, "nothing to choose: the same answer as before spec 0214");
        GameHost.FoundNothing told = host.lastFoundNothing();
        assertNotNull(told, "Alice is told");
        assertEquals(alice, told.player(), "the card's own player, nobody else");
        assertEquals(wish, told.source());
        assertEquals("Burning Wish found nothing: this deck has no sideboard.", told.said());
        assertFalse(told.said().toLowerCase(java.util.Locale.ROOT).contains("forge"), "no engine name");
        assertNull(host.failure(), "the game goes on");
        assertNull(host.gate().pending(), "nothing is asked");
    }

    /** F-0214-B -- Research's "up to four" (the several-cards offer) and Mountain Mover's trigger. */
    @Test
    void researchAndMountainMoverSaySoToo() {
        newGame();
        Card research = put(alice, "Research // Development", ZoneType.Hand);
        SpellAbility researching = spell(research);
        research.setSplitStateToPlayAbility(researching); // as cast: the card is Research on the stack
        List<Card> got = controller.chooseCardsForZoneChange(ZoneType.Library, List.of(ZoneType.Sideboard),
                researching, new CardCollection(), 0, 4, null, "Select cards", alice);
        assertTrue(got.isEmpty());
        assertEquals("Research found nothing: this deck has no sideboard.", host.lastFoundNothing().said());

        Card mover = put(alice, "Mountain Mover", ZoneType.Battlefield);
        SpellAbility lift = AbilityFactory.getAbility(mover.getSVar("LiftMountain"), mover);
        lift.setActivatingPlayer(alice);
        controller.chooseSingleCardForZoneChange(ZoneType.Exile, List.of(ZoneType.Sideboard), lift,
                new CardCollection(), null, "Select a card", true, alice);
        assertEquals(mover, host.lastFoundNothing().source());
        assertEquals("Mountain Mover found nothing: this deck has no sideboard.", host.lastFoundNothing().said());
    }

    /** F-0214-C -- Wizened Arbiter: a choice (not a search) from ChoiceZone Sideboard. */
    @Test
    void wizenedArbitersChoiceSaysSo() {
        newGame();
        Card arbiter = put(alice, "Wizened Arbiter", ZoneType.Battlefield);
        SpellAbility choose = AbilityFactory.getAbility(arbiter.getSVar("DBChooseSb"), arbiter);
        choose.setActivatingPlayer(alice);
        assertTrue(controller.chooseCardsForEffect(new CardCollection(), choose, "Choose a card", 0, 1, true, null)
                .isEmpty());
        assertEquals("Wizened Arbiter found nothing: this deck has no sideboard.", host.lastFoundNothing().said());
    }

    /**
     * F-0214-D -- not every empty offer: a search of the library that finds
     * nothing (it has its own SEARCH report) says nothing new; a deck that
     * does have a sideboard is told in other words (spec 0215).
     */
    @Test
    void onlyAnEmptyReachOutsideAGameWithNoSideboard() {
        newGame();
        Card wish = put(alice, "Burning Wish", ZoneType.Hand);
        controller.chooseSingleCardForZoneChange(ZoneType.Hand, List.of(ZoneType.Library), spell(wish),
                new CardCollection(), null, "x", true, alice);
        assertNull(host.lastFoundNothing(), "a library search is not outside the game");
        Card shock = put(alice, "Shock", ZoneType.Hand);
        put(alice, "Opt", ZoneType.Sideboard);
        controller.chooseSingleCardForZoneChange(ZoneType.Hand, List.of(ZoneType.Sideboard), spell(wish),
                new CardCollection(), null, "x", true, alice);
        // Spec 0215 (Decision 90): a deck with a sideboard is told in its own words.
        assertEquals("Burning Wish found nothing: your sideboard has no card it can take.",
                host.lastFoundNothing().said(), "a deck with a sideboard is not told it has none");
        assertNotNull(shock);
    }

    /** F-0214-E -- the report is personal: Alice reads it, Bob never does (HID-001). */
    @Test
    void theReportIsAlicesAlone() {
        newGame();
        ActionReports reports = new ActionReports(game, new AtomicLong());
        Card wish = put(alice, "Burning Wish", ZoneType.Exile);
        reports.foundNothing(alice, wish, ReportWords.foundNothingWords("Burning Wish"));
        JsonObject forAlice = reports.reportReader.reportFor(alice, id -> true, c -> {
            JsonObject o = new JsonObject();
            o.addProperty("name", c.getName());
            o.addProperty("known", true);
            return o;
        }, p -> p == alice ? 1 : 2);
        JsonObject forBob = reports.reportReader.reportFor(bob, id -> true, c -> new JsonObject(), p -> p == alice ? 1 : 2);
        assertNotNull(forAlice, "Alice gets the report");
        assertEquals("Burning Wish found nothing: this deck has no sideboard.", forAlice.get("said").getAsString());
        assertEquals("Burning Wish", forAlice.get("source").getAsString());
        assertEquals(1, forAlice.getAsJsonArray("cards").size(), "with the card's picture");
        assertTrue(forBob == null || !forBob.toString().contains("found nothing"), "Bob is told nothing: " + forBob);
    }

    /**
     * F-0214-F -- a companion in a deck with no sideboard: told once, at the
     * first turn, to its owner alone, by its printing (no game id).
     */
    @Test
    void aCompanionIsToldOnceToItsOwner() {
        newGame();
        ActionReports reports = new ActionReports(game, new AtomicLong());
        put(alice, "Lurrus of the Dream-Den", ZoneType.Library);
        put(alice, "Lurrus of the Dream-Den", ZoneType.Library);
        put(bob, "Grizzly Bears", ZoneType.Library);
        reports.turnReports.releaseAnte();
        JsonObject forAlice = reports.reportReader.reportFor(alice, id -> true, c -> new JsonObject(), p -> p == alice ? 1 : 2);
        JsonObject forBob = reports.reportReader.reportFor(bob, id -> true, c -> new JsonObject(), p -> p == alice ? 1 : 2);
        assertNotNull(forAlice);
        assertEquals("Lurrus of the Dream-Den can't be your companion: this deck has no sideboard.",
                forAlice.get("said").getAsString());
        assertEquals(1, forAlice.getAsJsonArray("cards").size(), "one picture of each name");
        assertTrue(forAlice.getAsJsonArray("cards").get(0).getAsJsonObject().get("id").getAsString()
                .startsWith("action:"), "never the card's own id");
        assertFalse(forAlice.getAsJsonArray("cards").get(0).getAsJsonObject().has("to"),
                "still in the deck: never \"out of the game\" as an ante card is");
        assertTrue(forBob == null || !forBob.toString().contains("companion"), "Bob is told nothing: " + forBob);
        int before = forAlice.toString().length();
        reports.turnReports.releaseAnte();
        JsonObject again = reports.reportReader.reportFor(alice, id -> true, c -> new JsonObject(), p -> p == alice ? 1 : 2);
        assertEquals(before, again.toString().length(), "told once a game, not each snapshot");
    }
}
