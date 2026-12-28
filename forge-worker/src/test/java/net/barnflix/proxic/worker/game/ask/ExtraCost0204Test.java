package net.barnflix.proxic.worker.game.ask;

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
import net.barnflix.proxic.worker.game.run.DecisionGate;
import net.barnflix.proxic.worker.game.run.GameHost;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Spec 0204 (Phase 12 Decision 73, bullets 2 and 3) -- the extra-cost dial
 * and the clash say what they are.
 *
 * An optional extra cost paid any number of times (Taste of Paradise, the
 * Adversaries, Primitive Justice) is announced through announceRequirements
 * with the engine's own variable name, not X: the worker now says it counts
 * "extra", words each count ("Pay it twice") and prices it (G9-B2-D01). A
 * clash's top-or-bottom (the engine's willPutCardOnTop, asked by ClashEffect
 * after both top cards were revealed to both players) is marked `clash`, a
 * scry of one card is not (G9-B2-D05).
 */
class ExtraCost0204Test {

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
        Match match = new Match(GameHost.matchRules(), regs, "spec 0204");
        game = new Game(regs, GameHost.matchRules(), match);
        alice = game.getPlayers().get(0);
        bob = game.getPlayers().get(1);
        host = new GameHost();
        // Each seat answers its own decisions, as WorkerLobbyPlayer makes them.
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

    private DecisionGate.Pending nextQuestion(long after) throws InterruptedException {
        for (int i = 0; i < 500; i++) {
            DecisionGate.Pending p = host.gate().pending();
            if (p != null && p.decisionId() != after) {
                return p;
            }
            Thread.sleep(10);
        }
        return null;
    }

    private static String option(DecisionGate.Pending q, String label, Map<String, String> labels) {
        return q.options().stream().filter(o -> label.equalsIgnoreCase(labels.get(o))).findFirst()
                .orElseThrow(() -> new AssertionError("no option '" + label + "' in " + labels));
    }

    private record Asked(DecisionGate.Pending q, Map<String, String> labels, JsonObject arrange,
            Map<String, String> costs, java.util.Set<String> unpayable) {
    }

    /** Asks [sa]'s announce on Alice's controller in its own thread; returns the question as published. */
    private Asked ask(SpellAbility sa, int min, int max, String announce, AtomicReference<Integer> answer)
            throws Exception {
        AtomicReference<Asked> seen = new AtomicReference<>();
        host.onDecision((pending, l) -> {
            Map<String, String> costs = new java.util.HashMap<>();
            java.util.Set<String> unpayable = new java.util.HashSet<>();
            for (String id : pending.options()) {
                if (host.questionFacts.costOf(id) != null) {
                    costs.put(id, host.questionFacts.costOf(id));
                }
                if (!host.questionFacts.payable(id)) {
                    unpayable.add(id);
                }
            }
            seen.set(new Asked(pending, l, host.questionFacts.arrange(), costs, unpayable));
        });
        MatchController controller = (MatchController) alice.getController();
        Thread run = new Thread(() -> answer.set(controller.announceRequirements(sa, min, max, announce)),
                "spec-0204-announce");
        run.setDaemon(true);
        run.start();
        DecisionGate.Pending q = nextQuestion(-1);
        assertNotNull(q, "the number is asked");
        for (int i = 0; i < 200 && seen.get() == null; i++) {
            Thread.sleep(10);
        }
        assertNotNull(seen.get());
        return seen.get();
    }

    private void answer(DecisionGate.Pending q, String id) throws Exception {
        assertNull(host.gate().submit(new DecisionGate.Response(q.decisionId(), 1, q.stateVersion(), id)));
    }

    /**
     * F-0204-A -- Taste of Paradise being cast: counts "extra", the card's own
     * sentence, "None" / "Pay it once" / "Pay it twice" / "Pay it three times",
     * each count priced as the card's {3}{G} plus {1}{G} that many times,
     * what six Forests can't make marked, and the Pass kept (it unwinds the
     * cast). The answer reaches the engine as the number.
     */
    @Test
    void tasteOfParadiseSaysItCountsTheExtraCost() throws Exception {
        newGame();
        for (int i = 0; i < 6; i++) {
            put("Forest", alice, ZoneType.Battlefield);
        }
        Card taste = put("Taste of Paradise", alice, ZoneType.Hand);
        SpellAbility sa = taste.getFirstSpellAbility();
        sa.setActivatingPlayer(alice);
        AtomicReference<Integer> answer = new AtomicReference<>(-1);
        Asked a = ask(sa, 0, 9, "PseudoKicker", answer);
        assertEquals("announceRequirements", a.q().kind());
        assertFalse(a.q().mandatory(), "the extra cost is chosen while casting: Pass backs out");
        assertEquals("Pay the extra cost for Taste of Paradise how many times?", a.q().prompt());
        assertEquals("None", a.labels().get("number:0"));
        assertEquals("Pay it once", a.labels().get("number:1"));
        assertEquals("Pay it twice", a.labels().get("number:2"));
        assertEquals("Pay it 3 times", a.labels().get("number:3"));
        JsonObject number = a.arrange().getAsJsonObject("number");
        assertEquals("extra", number.get("counts").getAsString());
        assertEquals("As an additional cost to cast this spell, you may pay {1}{G} any number of times.",
                number.get("says").getAsString());
        assertEquals(6, number.get("canMake").getAsInt());
        assertEquals("{3}{G}", a.costs().get("number:0"));
        assertEquals("{4}{G}{G}", a.costs().get("number:1"));
        assertEquals("{5}{G}{G}{G}", a.costs().get("number:2"));
        assertFalse(a.unpayable().contains("number:1"), "six mana pays the spell and the extra once");
        assertTrue(a.unpayable().contains("number:2"), "eight is more than six Forests make");
        answer(a.q(), "number:2");
        for (int i = 0; i < 200 && answer.get() == -1; i++) {
            Thread.sleep(10);
        }
        assertEquals(2, answer.get());
    }

    /** F-0204-A, the pass: it still reaches the engine as nothing, unwinding the cast. */
    @Test
    void theExtraCostKeepsItsPass() throws Exception {
        newGame();
        Card taste = put("Taste of Paradise", alice, ZoneType.Hand);
        SpellAbility sa = taste.getFirstSpellAbility();
        sa.setActivatingPlayer(alice);
        AtomicReference<Integer> answer = new AtomicReference<>(-1);
        Asked a = ask(sa, 0, 9, "PseudoKicker", answer);
        answer(a.q(), null);
        for (int i = 0; i < 200 && Integer.valueOf(-1).equals(answer.get()); i++) {
            Thread.sleep(10);
        }
        assertNull(answer.get(), "a pass unwinds the cast, as before");
    }

    /**
     * F-0204-B -- an Adversary's "you may pay {1}{W} any number of times": the
     * whole cost is the extra, so 0 costs nothing and each count {1}{W} more;
     * Primitive Justice's second colour adds the first one's chosen count.
     */
    @Test
    void otherExtraCostsArePricedFromTheEngine() throws Exception {
        newGame();
        Card adversary = put("Intrepid Adversary", alice, ZoneType.Battlefield);
        SpellAbility pay = AbilityFactory.getAbility(adversary.getSVar("TrigPay"), adversary);
        pay.setActivatingPlayer(alice);
        assertTrue(Numbers.isExtraCost("NumTimes"));
        assertEquals("{1}{W}", Numbers.extraEach(pay, "NumTimes"));
        AtomicReference<Integer> answer = new AtomicReference<>(-1);
        Asked a = ask(pay, 0, 4, "NumTimes", answer);
        assertEquals("extra", a.arrange().getAsJsonObject("number").get("counts").getAsString());
        assertEquals("{0}", a.costs().get("number:0"));
        assertEquals("{2}{W}{W}", a.costs().get("number:2"));
        assertEquals("When Intrepid Adversary enters, you may pay {1}{W} any number of times.",
                a.arrange().getAsJsonObject("number").get("says").getAsString());
        answer(a.q(), "number:0");

        newGame();
        Card justice = put("Primitive Justice", alice, ZoneType.Hand);
        SpellAbility destroy = justice.getFirstSpellAbility();
        destroy.setActivatingPlayer(alice);
        destroy.setSVar("AdditionalCostPayTimesR", "1");
        assertEquals("{1}{G}", Numbers.extraEach(destroy, "AdditionalCostPayTimesG"));
        Asked g = ask(destroy, 0, 4, "AdditionalCostPayTimesG", answer);
        assertEquals("{3}{R}{R}{G}", g.costs().get("number:1"), "{1}{R}, the {1}{R} once, and {1}{G} once");
        answer(g.q(), "number:1");
    }

    /** F-0204-C -- narrow: a real X keeps its words; the other announces are not extra costs. */
    @Test
    void aRealXIsNotAnExtraCost() throws Exception {
        assertFalse(Numbers.isExtraCost("X"));
        assertFalse(Numbers.isExtraCost("Exiled"));
        assertFalse(Numbers.isExtraCost("TgtNum"));
        assertFalse(Numbers.isExtraCost(null));
        newGame();
        Card fireball = put("Fireball", alice, ZoneType.Hand);
        SpellAbility sa = fireball.getFirstSpellAbility();
        sa.setActivatingPlayer(alice);
        AtomicReference<Integer> answer = new AtomicReference<>(-1);
        Asked a = ask(sa, 0, 5, "X", answer);
        assertEquals("X = 2", a.labels().get("number:2"));
        assertEquals("Choose X for Fireball.", a.q().prompt());
        assertFalse(a.arrange().getAsJsonObject("number").has("counts"));
        answer(a.q(), null);
    }

    /**
     * F-0204-D -- the engine's own top-or-bottom (ClashEffect's question) is
     * marked a clash with the game's own line; a scry of one card asks the
     * same two rows with no clash mark.
     */
    @Test
    void aClashIsMarkedAndAScryOfOneIsNot() throws Exception {
        newGame();
        Card top = put("Grizzly Bears", alice, ZoneType.Library);
        MatchController controller = (MatchController) alice.getController();
        AtomicReference<JsonObject> arranged = new AtomicReference<>();
        host.onDecision((pending, l) -> arranged.set(host.questionFacts.arrange()));

        Thread clash = new Thread(() -> controller.willPutCardOnTop(top), "spec-0204-clash");
        clash.setDaemon(true);
        clash.start();
        DecisionGate.Pending q = nextQuestion(-1);
        assertNotNull(q);
        assertEquals("willPutCardOnTop", q.kind());
        assertEquals("Put Grizzly Bears on the top or the bottom of your library?", q.prompt());
        for (int i = 0; i < 200 && arranged.get() == null; i++) {
            Thread.sleep(10);
        }
        assertTrue(arranged.get().has("clash") && arranged.get().get("clash").getAsBoolean(), "a clash says so");
        assertEquals("bottom", arranged.get().get("to").getAsString());
        assertNull(host.gate().submit(new DecisionGate.Response(q.decisionId(), 1, q.stateVersion(), q.options().get(0))));
        clash.join(5000);

        arranged.set(null);
        Thread scry = new Thread(() -> controller.arrangeForScry(new forge.game.card.CardCollection(List.of(top))),
                "spec-0204-scry");
        scry.setDaemon(true);
        scry.start();
        DecisionGate.Pending s = nextQuestion(q.decisionId());
        assertNotNull(s);
        assertEquals("willPutCardOnTop", s.kind());
        for (int i = 0; i < 200 && arranged.get() == null; i++) {
            Thread.sleep(10);
        }
        assertFalse(arranged.get().has("clash"), "a scry of one is not a clash");
        assertNull(host.gate().submit(new DecisionGate.Response(s.decisionId(), 1, s.stateVersion(), s.options().get(0))));
        scry.join(5000);
    }
}
