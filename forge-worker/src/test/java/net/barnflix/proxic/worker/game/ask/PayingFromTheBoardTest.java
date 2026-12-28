package net.barnflix.proxic.worker.game.ask;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.LobbyPlayer;
import forge.StaticData;
import forge.deck.Deck;
import forge.game.Game;
import forge.game.Match;
import forge.game.card.Card;
import forge.game.card.CardFactory;
import forge.card.mana.ManaCost;
import forge.card.mana.ManaCostParser;
import forge.game.mana.ManaCostBeingPaid;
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
import net.barnflix.proxic.worker.game.pay.ManaPayment;
import net.barnflix.proxic.worker.game.run.DecisionGate;
import net.barnflix.proxic.worker.game.run.GameHost;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

/** Paying a cost from real cards: what is offered, what counts as paid, and the numbers offered for it. */
class PayingFromTheBoardTest {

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

    private DecisionGate.Pending nextQuestion() throws InterruptedException {
        for (int i = 0; i < 500; i++) {
            DecisionGate.Pending p = host.gate().pending();
            if (p != null) {
                return p;
            }
            Thread.sleep(10);
        }
        return null;
    }

    private void answer(DecisionGate.Pending q, String option) {
        assertNull(host.gate().submit(new DecisionGate.Response(q.decisionId(), q.authorisedSeat(),
                q.stateVersion(), option)));
    }

    /** Pays [cost] for [spell], answering each question with the first of [wanted] offered. */
    private boolean pays(String cost, Card spell, List<String> wanted, List<String> asked) throws Exception {
        SpellAbility sa = spell.getFirstSpellAbility();
        sa.setActivatingPlayer(alice);
        CompletableFuture<Boolean> paid = new CompletableFuture<>();
        Thread t = new Thread(() -> {
            try {
                paid.complete(new ManaPayment(host, alice.getController(), alice, 1, 1)
                        .pay(new ManaCostBeingPaid(new ManaCost(new ManaCostParser(cost))), sa));
            } catch (Throwable e) {
                paid.completeExceptionally(e);
            }
        });
        t.setDaemon(true);
        t.start();
        long last = -1;
        for (int i = 0; i < 1000 && !paid.isDone(); i++) {
            DecisionGate.Pending q = host.gate().pending();
            if (q == null || q.decisionId() == last) {
                Thread.sleep(10);
                continue;
            }
            last = q.decisionId();
            asked.addAll(q.options());
            answer(q, wanted.stream().filter(q.options()::contains).findFirst().orElse(null));
        }
        return paid.get(1, TimeUnit.SECONDS);
    }

    @Test
    void lifeThatIsGoneByTheEndDoesNotPay() throws Exception {
        newGame();
        Card confluence = put("Mana Confluence", alice, ZoneType.Battlefield);
        Card dismember = put("Dismember", alice, ZoneType.Hand);
        alice.setLife(2, null);
        // 2 life for the symbol, then 1 for the Confluence's mana: 1 is left, not 2.
        List<String> asked = new ArrayList<>();
        assertFalse(pays("BP B", dismember, List.of("mana:life:phyrexian", "mana:card:" + confluence.getId(), "confirm:yes"), asked),
                "the 2 life could not be paid");
        assertTrue(confluence.isTapped() && alice.getLife() == 1, "the Confluence was used: " + asked + " life " + alice.getLife());
    }

    @Test
    void landsThatMakeTheWrongManaCanAllBeTapped() throws Exception {
        newGame();
        put("Contamination", alice, ZoneType.Battlefield); // every land makes {B} instead
        List<String> islands = new ArrayList<>();
        for (int i = 0; i < 10; i++) {
            islands.add("mana:card:" + put("Island", alice, ZoneType.Battlefield).getId());
        }
        assertFalse(pays("U", put("Opt", alice, ZoneType.Hand), islands, new ArrayList<>()), "no {U} was made");
        assertEquals(10, alice.getManaPool().totalMana(), "every Island was tapped, and the match went on");
    }

    @Test
    void manaThatMayNotBeSpentOnItIsNotOffered() throws Exception {
        newGame();
        Card workshop = put("Mishra's Workshop", alice, ZoneType.Battlefield);
        SpellAbility three = workshop.getManaAbilities().get(0);
        three.setActivatingPlayer(alice);
        three.resolve();
        assertEquals(3, alice.getManaPool().totalMana(), "three {C}, for artifact spells only");
        List<String> asked = new ArrayList<>();
        assertFalse(pays("1", put("Opt", alice, ZoneType.Hand), List.of(), asked));
        assertTrue(asked.isEmpty(), "nothing could pay, so nothing is asked: " + asked);
        assertTrue(pays("1", put("Sol Ring", alice, ZoneType.Hand), List.of("mana:pool:C"), asked));
    }

    @Test
    void aBigManaMakerCountsForAllItMakes() throws Exception {
        newGame();
        put("Gaea's Cradle", alice, ZoneType.Battlefield);
        for (int i = 0; i < 14; i++) {
            put("Grizzly Bears", alice, ZoneType.Battlefield);
        }
        Card blaze = put("Blaze", alice, ZoneType.Hand);
        SpellAbility sa = blaze.getFirstSpellAbility();
        sa.setActivatingPlayer(alice);
        Thread t = new Thread(() -> alice.getController().announceRequirements(sa, 0, Integer.MAX_VALUE, "X"));
        t.setDaemon(true);
        t.start();
        DecisionGate.Pending q = nextQuestion();
        assertNotNull(q);
        assertTrue(q.options().contains("number:14"), "14 creatures, 14 mana: " + q.options());
        answer(q, null);
        t.join(2000);
    }

    @Test
    void aKnownMostIsOfferedWhole() throws Exception {
        newGame();
        Card deluge = put("Toxic Deluge", alice, ZoneType.Hand);
        SpellAbility sa = deluge.getFirstSpellAbility();
        sa.setActivatingPlayer(alice);
        Thread t = new Thread(() -> alice.getController().chooseNumber(sa, "Pay how much life?", 0, 70));
        t.setDaemon(true);
        t.start();
        DecisionGate.Pending q = nextQuestion();
        assertNotNull(q);
        assertTrue(q.options().contains("number:64"), "not only 0 to 9: " + q.options());
        answer(q, "number:1");
        t.join(2000);
    }

    @Test
    void aCreatureThatCanPayNothingOwedIsNotOfferedForConvoke() throws Exception {
        newGame();
        Card bears = put("Grizzly Bears", alice, ZoneType.Battlefield);
        Card lions = put("Savannah Lions", alice, ZoneType.Battlefield);
        SpellAbility sa = put("Chord of Calling", alice, ZoneType.Hand).getFirstSpellAbility();
        sa.setActivatingPlayer(alice);
        Thread t = new Thread(() -> alice.getController().chooseCardsForConvokeOrImprovise(sa,
                new ManaCost(new ManaCostParser("G G")), new forge.game.card.CardCollection(List.of(bears, lions)),
                false, true, null));
        t.setDaemon(true);
        t.start();
        DecisionGate.Pending q = nextQuestion();
        assertNotNull(q);
        assertTrue(q.options().contains("card:" + bears.getId()));
        assertFalse(q.options().contains("card:" + lions.getId()), "a white creature pays no {G}");
        answer(q, null);
        t.join(2000);
    }
}
