package net.barnflix.proxic.worker.game.report;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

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
import net.barnflix.proxic.worker.game.ask.MatchController;
import net.barnflix.proxic.worker.game.run.GameHost;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/** Cards a shuffle mixed into a library have no place anyone may be told. */
class ShuffledTest {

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

    private void newGame() {
        TestSeat aliceSeat = new TestSeat("Alice");
        TestSeat bobSeat = new TestSeat("Bob");
        List<RegisteredPlayer> regs = List.of(
                new RegisteredPlayer(new Deck()).setPlayer(aliceSeat),
                new RegisteredPlayer(new Deck()).setPlayer(bobSeat));
        Match match = new Match(GameHost.matchRules(), regs, "test");
        game = new Game(regs, GameHost.matchRules(), match);
        alice = game.getPlayers().get(0);
        bob = game.getPlayers().get(1);
        host = new GameHost();
        alice.setFirstController(new MatchController(game, alice, aliceSeat, host, 1, 1));
        bob.setFirstController(new MatchController(game, bob, bobSeat, host, 2, 2));
    }

    private Card put(String name, Player owner, ZoneType zone) {
        PaperCard paper = StaticData.instance().getCommonCards().getCard(name);
        assertNotNull(paper, name + " is not in Forge's cards");
        Card card = CardFactory.getCard(paper, owner, game);
        card.setGameTimestamp(game.getNextTimestamp());
        game.getAction().moveTo(owner.getZone(zone), card, null, null);
        return game.findById(card.getId());
    }

    @Test
    void whatAShuffleMixedInHasNoPlaceAndWhatIsPutOnTopAfterItHasOne() {
        newGame();
        Shuffled mixed = new Shuffled(game);
        game.subscribeToEvents(new Object() {
            @com.google.common.eventbus.Subscribe
            public void on(forge.game.event.GameEvent event) {
                mixed.on(event);
            }
        });
        Card bolt = put("Lightning Bolt", alice, ZoneType.Library);
        assertFalse(mixed.holds(bolt.getId()), "put there, and nothing shuffled yet");
        alice.shuffle(null);
        assertTrue(mixed.holds(bolt.getId()));
        // Worldly Tutor: shuffle, then the card on top.
        Card elf = put("Llanowar Elves", alice, ZoneType.Library);
        assertFalse(mixed.holds(elf.getId()), "put on top after the shuffle");
        Card bobs = put("Island", bob, ZoneType.Library);
        alice.shuffle(null);
        assertFalse(mixed.holds(bobs.getId()), "another player's library was not shuffled");
        mixed.clear();
        assertFalse(mixed.holds(bolt.getId()));
    }

    @Test
    void theReportSaysShuffledIn() {
        assertEquals("Bob shuffled Lightning Bolt into their library.", ReportWords.returnedWords("Bob",
                List.of(new ReportWords.Went("Lightning Bolt", ReportWords.SHUFFLED + "into their library", false))));
    }

    /** Field of Ruin with its target gone: nobody searched, so nobody is told of a search. */
    @Test
    void anAbilityThatDidNothingHasNoReport() {
        newGame();
        java.util.concurrent.atomic.AtomicLong keys = new java.util.concurrent.atomic.AtomicLong();
        ActionReports reports = new ActionReports(game, keys);
        game.subscribeToEvents(reports.new Listener());
        Card field = put("Field of Ruin", alice, ZoneType.Battlefield);
        Card target = put("Mutavault", bob, ZoneType.Battlefield);
        forge.game.spellability.SpellAbility ruin = field.getSpellAbilities().stream()
                .filter(sa -> !sa.isManaAbility() && sa.usesTargeting()).findFirst().orElseThrow();
        ruin.setActivatingPlayer(alice);
        ruin.getTargets().add(target);
        game.getStack().add(ruin);
        game.getAction().moveToGraveyard(target, null, null);
        game.getStack().resolveStack();
        for (Player reader : List.of(alice, bob)) {
            assertEquals(null, reports.reportReader.reportFor(reader, id -> true,
                    c -> new com.google.gson.JsonObject(), p -> p == alice ? 1 : 2));
        }
    }
}
