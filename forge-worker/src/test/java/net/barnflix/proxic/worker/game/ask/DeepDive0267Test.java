package net.barnflix.proxic.worker.game.ask;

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
import forge.game.cost.CostDiscard;
import forge.game.player.DelayedReveal;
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
import net.barnflix.proxic.worker.game.run.DecisionGate;
import net.barnflix.proxic.worker.game.run.GameHost;
import net.barnflix.proxic.worker.game.pay.MatchCostDecision;
import net.barnflix.proxic.worker.game.report.PlayLog;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Spec 0267 (Phase 12 Decision 138) -- the worker's half of deep dive 8's
 * fixes: one count on a cost of several cards (item 3, A-06), the per-target
 * cost a spell's own card adds (item 5, A-07), the search's sentence not sent
 * past what is shown (item 14, B-03) and the play log's overflow line (item 8,
 * B-04).
 */
class DeepDive0267Test {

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
        Match match = new Match(GameHost.matchRules(), regs, "spec 0267");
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

    private static Thread run(String name, Runnable work) {
        Thread t = new Thread(work, name);
        t.setDaemon(true);
        t.start();
        return t;
    }

    /**
     * F-0267-W1 (item 3, A-06) -- Anurid Brushhopper's "Discard two cards": the
     * question says whose cost it is and what, and no "(1 of 2)": the window has
     * its own count ("0 of 2", from the picking sent with it).
     */
    @Test
    void aCostOfTwoCardsSaysOneCount() throws Exception {
        newGame();
        Card hopper = put("Anurid Brushhopper", alice, ZoneType.Battlefield);
        put("Island", alice, ZoneType.Hand);
        put("Forest", alice, ZoneType.Hand);
        put("Plains", alice, ZoneType.Hand);
        SpellAbility sa = hopper.getSpellAbilities().stream()
                .filter(a -> a.getPayCosts() != null && a.getPayCosts().getCostParts().stream()
                        .anyMatch(CostDiscard.class::isInstance))
                .findFirst().orElseThrow();
        sa.setActivatingPlayer(alice);
        CostDiscard discard = sa.getPayCosts().getCostParts().stream().filter(CostDiscard.class::isInstance)
                .map(CostDiscard.class::cast).findFirst().orElseThrow();
        AtomicReference<JsonObject> picking = new AtomicReference<>();
        host.onDecision((pending, labels) -> picking.set(host.picking()));
        MatchCostDecision costs = new MatchCostDecision(alice, false, sa, hopper, host, 1, 1);
        Thread t = run("spec-0267-discard", () -> costs.visit(discard));
        DecisionGate.Pending q = nextQuestion();
        assertNotNull(q, "the discard is asked");
        assertEquals("Anurid Brushhopper: discard 2 cards to pay its cost.", q.prompt());
        assertFalse(q.prompt().contains(" of 2)"), q.prompt());
        for (int i = 0; i < 100 && picking.get() == null; i++) {
            Thread.sleep(10);
        }
        assertNotNull(picking.get(), "the window's own count is sent");
        assertTrue(picking.get().toString().contains("2"), picking.get().toString());
        answer(q, null);
        t.join(5000);
    }

    /** Asks [sa]'s targets on its caster's thread; returns the target window as published. */
    private JsonObject targetWindow(SpellAbility sa) throws Exception {
        AtomicReference<JsonObject> arrange = new AtomicReference<>();
        host.onDecision((pending, labels) -> arrange.set(host.arrange()));
        MatchController controller = (MatchController) sa.getActivatingPlayer().getController();
        Thread t = run("spec-0267-targets", () -> controller.chooseTargetsFor(sa));
        DecisionGate.Pending q = nextQuestion();
        assertNotNull(q, "the targets are asked");
        for (int i = 0; i < 100 && arrange.get() == null; i++) {
            Thread.sleep(10);
        }
        answer(q, MatchController.CANCEL_TARGETS);
        t.join(5000);
        assertNotNull(arrange.get());
        return arrange.get().getAsJsonObject("targets");
    }

    /**
     * F-0267-W2 (item 5, A-07) -- the cost of each target after the first, from
     * the spell's own cost rule: Fireball {1}, Officious Interrogation {W}{U},
     * a strive spell its strive cost; Lightning Bolt none.
     */
    @Test
    void eachExtraTargetsCostIsSentFromTheCardsOwnRule() throws Exception {
        newGame();
        put("Grizzly Bears", bob, ZoneType.Battlefield);
        Map<String, String> want = new java.util.LinkedHashMap<>();
        want.put("Fireball", "{1}");
        want.put("Officious Interrogation", "{W}{U}");
        want.put("Lightning Bolt", null);
        for (Map.Entry<String, String> e : want.entrySet()) {
            Card spell = put(e.getKey(), alice, ZoneType.Hand);
            SpellAbility sa = spell.getFirstSpellAbility();
            sa.setActivatingPlayer(alice);
            JsonObject targets = targetWindow(sa);
            if (e.getValue() == null) {
                assertFalse(targets.has("perTarget"), e.getKey() + ": " + targets);
            } else {
                assertEquals(e.getValue(), targets.get("perTarget").getAsString(), e.getKey());
            }
        }
        // Strive (a keyword Forge turns into the same rule): Launch the Fleet, "{1}".
        Card strive = put("Launch the Fleet", alice, ZoneType.Hand);
        assertEquals("{1}", MatchController.perTargetCost(strive.getFirstSpellAbility()));
    }

    /**
     * F-0267-W3 (item 14, B-03) -- a reveal past what is shown (a library
     * search) says nothing: never "and 44 more"; a short one names every card.
     */
    @Test
    void aSearchOfTheWholeLibrarySaysNoCount() {
        newGame();
        List<Card> library = new ArrayList<>();
        for (int i = 0; i < 20; i++) {
            library.add(put("Island", alice, ZoneType.Library));
        }
        assertEquals("", MatchController.revealed(new DelayedReveal(library, ZoneType.Library, alice.getView())));
        assertEquals("You are looking at Island, Island and Island.",
                MatchController.revealed(new DelayedReveal(library.subList(0, 3), ZoneType.Library,
                        alice.getView())));
    }

    /**
     * F-0267-W4 (item 8, B-04) -- a round past the log's limit ends on one line
     * with no count: "Lots more happened this round, too much to list here."
     */
    @Test
    void anOverfullRoundEndsOnOneLineWithNoCount() {
        newGame();
        PlayLog log = new PlayLog(game, p -> p == alice ? 1 : p == bob ? 2 : null);
        for (int i = 0; i < PlayLog.ROUND_LIMIT + 12; i++) {
            log.rolled(i % 2 == 0 ? 1 : 2, null, 20, List.of(i % 20 + 1));
        }
        JsonArray lines = log.flush(1).get(1);
        assertNotNull(lines);
        String last = lines.get(lines.size() - 1).toString();
        assertTrue(last.contains("Lots more happened this round, too much to list here."), last);
        assertFalse(last.matches(".*\\d+ more.*"), last);
    }
}
