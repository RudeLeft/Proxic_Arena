package net.barnflix.proxic.worker.game.pay;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import forge.LobbyPlayer;
import forge.StaticData;
import forge.deck.Deck;
import forge.game.Game;
import forge.game.Match;
import forge.game.card.Card;
import forge.game.card.CardFactory;
import forge.game.combat.Combat;
import forge.game.combat.CombatUtil;
import forge.game.cost.Cost;
import forge.game.player.IGameEntitiesFactory;
import forge.game.player.Player;
import forge.game.player.PlayerCollection;
import forge.game.player.PlayerController;
import forge.game.player.RegisteredPlayer;
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;
import forge.item.PaperCard;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.ForgeRuntime;
import net.barnflix.proxic.worker.game.ask.MatchController;
import net.barnflix.proxic.worker.game.run.DecisionGate;
import net.barnflix.proxic.worker.game.run.GameHost;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.BooleanSupplier;

/**
 * Spec 0203 (Phase 12 Decisions 72 and 73) -- a payment says what it is for.
 *
 * An attack or block tax is paid through Forge's real CombatUtil (an empty
 * ability hosted by the creature): the question's subject names the tax's
 * source(s), points at the creature and says "to attack" / "to block"; its
 * payments say kind "tax". Paying for an "unless" (Make Disappear) through
 * the controller's real payCostToPreventEffect: the asking spell's sentence,
 * what is protected and what passing does, with `cancel` "decline".
 */
class PayingFor0203Test {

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

    /** Alice (seat 1) answers her own questions through the real MatchController. */
    private void newGame() {
        TestSeat aliceSeat = new TestSeat("Alice");
        TestSeat bobSeat = new TestSeat("Bob");
        List<RegisteredPlayer> regs = List.of(
                new RegisteredPlayer(new Deck()).setPlayer(aliceSeat),
                new RegisteredPlayer(new Deck()).setPlayer(bobSeat));
        Match match = new Match(GameHost.matchRules(), regs, "spec 0203");
        game = new Game(regs, GameHost.matchRules(), match);
        alice = game.getPlayers().get(0);
        bob = game.getPlayers().get(1);
        host = new GameHost();
        alice.setFirstController(new MatchController(game, alice, aliceSeat, host, 1, 1));
        bob.setFirstController(new MatchController(game, bob, bobSeat, host, 2, 2));
    }

    private Card put(Player owner, String name, ZoneType zone) {
        PaperCard paper = StaticData.instance().getCommonCards().getCard(name);
        assertNotNull(paper, name + " is not in Forge's cards");
        Card card = CardFactory.getCard(paper, owner, game);
        card.setGameTimestamp(game.getNextTimestamp());
        game.getAction().moveTo(owner.getZone(zone), card, null, null);
        return game.findById(card.getId());
    }

    /** What the asked seat was shown: the question, its subject, its labels. */
    private record Asked(DecisionGate.Pending pending, JsonObject about) {
    }

    private Asked waitForQuestion(AtomicReference<JsonObject> subject) throws InterruptedException {
        for (int i = 0; i < 500; i++) {
            DecisionGate.Pending p = host.gate().pending();
            // The question and what it is about arrive from Forge's thread one
            // after the other: wait for both, or a slow machine reads a null subject.
            JsonObject about = subject.get();
            if (p != null && about != null) {
                return new Asked(p, about);
            }
            Thread.sleep(10);
        }
        return null;
    }

    private static String str(JsonObject about, String key) {
        JsonElement e = about.get(key);
        return e == null || e.isJsonNull() ? null : e.getAsString();
    }

    /** Run [paying] on its own thread, as Forge's game thread pays; the test answers. */
    private static Thread run(BooleanSupplier paying, AtomicBoolean result) {
        Thread t = new Thread(() -> result.set(paying.getAsBoolean()), "spec-0203-payment");
        t.setDaemon(true);
        t.start();
        return t;
    }

    private void pass(DecisionGate.Pending q) {
        assertNull(host.gate().submit(new DecisionGate.Response(q.decisionId(), 1, q.stateVersion(), null)));
    }

    /**
     * F-0203-A -- Propaganda's tax: the window comes from Propaganda (its
     * picture and light), points at the attacking Grizzly Bears, says "Pay
     * {2} for Grizzly Bears to attack" and the line; no "'s ability"
     * anywhere. A Forest tapped for it is a "tax" payment, about the Bears.
     * Passing: the Bears don't attack.
     */
    @Test
    void propagandaNamesItselfAndTheAttack() throws Exception {
        newGame();
        Card propaganda = put(bob, "Propaganda", ZoneType.Battlefield);
        Card bears = put(alice, "Grizzly Bears", ZoneType.Battlefield);
        Card forest = put(alice, "Forest", ZoneType.Battlefield);
        put(alice, "Forest", ZoneType.Battlefield);
        Combat combat = new Combat(alice);
        combat.addAttacker(bears, bob);
        game.getPhaseHandler().setCombat(combat);

        assertEquals(List.of(propaganda), PayingFor.taxSources(bears, false), "Forge's own loop finds Propaganda");

        AtomicReference<JsonObject> subject = new AtomicReference<>();
        host.onDecision((pending, labels) -> subject.set(host.questionFacts.subject() == null ? null : host.questionFacts.subject().deepCopy()));
        AtomicBoolean paid = new AtomicBoolean(true);
        Thread t = run(() -> CombatUtil.checkPropagandaEffects(game, bears, combat, List.of()), paid);
        Asked q = waitForQuestion(subject);
        assertNotNull(q, "the tax is asked");
        assertEquals("applyManaToCost", q.pending().kind());
        assertEquals("Propaganda: pay it, or pass and Grizzly Bears doesn't attack.", q.pending().prompt());
        JsonObject about = q.about();
        assertEquals("Propaganda", str(about, "name"), "the from-line is the tax's source: " + about);
        assertEquals("tax", str(about, "kind"));
        assertEquals("attack", str(about, "tax"));
        assertEquals("Grizzly Bears", str(about, "creature"));
        assertEquals("card:" + bears.getId(), str(about, "card"), "the window points at the Bears");
        assertEquals("card:" + bears.getId(), str(about, "seen"), "the other seat's ring is on the Bears");
        assertEquals("card:" + propaganda.getId(), str(about, "source"), "Propaganda's picture");
        assertEquals("card:" + propaganda.getId(), str(about, "sources"), "Propaganda lit");
        assertEquals("for Grizzly Bears to attack", str(about, "pay"));
        assertFalse(about.toString().contains("'s ability"), about.toString());

        // One Forest: the payment step is a tax, about the Bears.
        String tap = "mana:card:" + forest.getId();
        assertTrue(q.pending().options().contains(tap), q.pending().options().toString());
        assertNull(host.gate().submit(new DecisionGate.Response(q.pending().decisionId(), 1,
                q.pending().stateVersion(), tap)));
        DecisionGate.Pending next = null;
        for (int i = 0; i < 500 && next == null; i++) {
            DecisionGate.Pending p = host.gate().pending();
            if (p != null && p.decisionId() != q.pending().decisionId()) {
                next = p;
            }
            Thread.sleep(10);
        }
        assertNotNull(next, "the second {1} is asked");
        JsonArray payments = host.payments().forViewer(2);
        assertTrue(payments.size() > 0, "the other seat is told the step");
        JsonObject step = payments.get(payments.size() - 1).getAsJsonObject();
        assertEquals("tax", step.get("kind").getAsString(), step.toString());
        assertEquals("card:" + bears.getId(), step.get("for").getAsString());

        pass(next);
        t.join(5000);
        assertFalse(t.isAlive());
        assertFalse(paid.get(), "passed: the Bears don't attack");
    }

    /** F-0203-B -- two taxes at once: both named, the first's picture, both lit, {4} owed. */
    @Test
    void twoTaxesAreBothNamed() throws Exception {
        newGame();
        Card propaganda = put(bob, "Propaganda", ZoneType.Battlefield);
        Card prison = put(bob, "Ghostly Prison", ZoneType.Battlefield);
        Card bears = put(alice, "Grizzly Bears", ZoneType.Battlefield);
        for (int i = 0; i < 4; i++) {
            put(alice, "Forest", ZoneType.Battlefield);
        }
        Combat combat = new Combat(alice);
        combat.addAttacker(bears, bob);
        game.getPhaseHandler().setCombat(combat);

        AtomicReference<JsonObject> subject = new AtomicReference<>();
        AtomicReference<String> owing = new AtomicReference<>();
        host.onDecision((pending, labels) -> {
            subject.set(host.questionFacts.subject() == null ? null : host.questionFacts.subject().deepCopy());
            owing.set(host.questionFacts.owing());
        });
        AtomicBoolean paid = new AtomicBoolean(true);
        Thread t = run(() -> CombatUtil.checkPropagandaEffects(game, bears, combat, List.of()), paid);
        Asked q = waitForQuestion(subject);
        assertNotNull(q);
        assertEquals("Propaganda and Ghostly Prison", str(q.about(), "name"));
        assertEquals("Propaganda and Ghostly Prison: pay it, or pass and Grizzly Bears doesn't attack.",
                q.pending().prompt());
        assertEquals("card:" + propaganda.getId(), str(q.about(), "source"));
        assertEquals("card:" + propaganda.getId() + "\ncard:" + prison.getId(), str(q.about(), "sources"));
        assertEquals("{4}", owing.get());
        pass(q.pending());
        t.join(5000);
        assertFalse(paid.get());
    }

    /**
     * F-0203-C -- a block tax (Archangel of Tithes attacking: "creatures
     * can't block unless their controller pays {1}"): "to block", the
     * blocker pointed at, Archangel named.
     */
    @Test
    void aBlockTaxSaysToBlock() throws Exception {
        newGame();
        Card archangel = put(bob, "Archangel of Tithes", ZoneType.Battlefield);
        Card wall = put(alice, "Wall of Wood", ZoneType.Battlefield);
        put(alice, "Forest", ZoneType.Battlefield);
        Combat combat = new Combat(bob);
        combat.addAttacker(archangel, alice);
        combat.addBlocker(archangel, wall);
        game.getPhaseHandler().setCombat(combat);
        assertEquals(List.of(archangel), PayingFor.taxSources(wall, true));

        AtomicReference<JsonObject> subject = new AtomicReference<>();
        host.onDecision((pending, labels) -> subject.set(host.questionFacts.subject() == null ? null : host.questionFacts.subject().deepCopy()));
        AtomicBoolean paid = new AtomicBoolean(true);
        Thread t = run(() -> CombatUtil.payRequiredBlockCosts(game, wall, archangel), paid);
        Asked q = waitForQuestion(subject);
        assertNotNull(q);
        assertEquals("Archangel of Tithes: pay it, or pass and Wall of Wood doesn't block.", q.pending().prompt());
        assertEquals("Archangel of Tithes", str(q.about(), "name"));
        assertEquals("block", str(q.about(), "tax"));
        assertEquals("Wall of Wood", str(q.about(), "creature"));
        assertEquals("card:" + wall.getId(), str(q.about(), "card"));
        assertEquals("for Wall of Wood to block", str(q.about(), "pay"));
        pass(q.pending());
        t.join(5000);
        assertFalse(paid.get());
    }

    /**
     * F-0203-D -- Make Disappear's "unless": Alice pays for her Giant Growth.
     * The line is the asking spell's sentence with the target named; Giant
     * Growth is what is paid for; passing counters it; Esc is "decline". The
     * subject stays Make Disappear (the from-line; the window points at its
     * stack card).
     */
    @Test
    void anUnlessSaysWhatPassingDoes() throws Exception {
        newGame();
        Card growth = put(alice, "Giant Growth", ZoneType.Hand);
        SpellAbility growthSpell = growth.getFirstSpellAbility();
        growthSpell.setActivatingPlayer(alice);
        Card disappear = put(bob, "Make Disappear", ZoneType.Hand);
        SpellAbility counter = disappear.getFirstSpellAbility();
        counter.setActivatingPlayer(bob);
        assertTrue(counter.getTargets().add(growthSpell), "Make Disappear targets Giant Growth");
        put(alice, "Forest", ZoneType.Battlefield);
        put(alice, "Forest", ZoneType.Battlefield);
        // Bob's Island paid for Make Disappear: on the same ability, but
        // not Alice's to untap -- her "Don't pay" must not say it untaps.
        Card island = put(bob, "Island", ZoneType.Battlefield);
        SpellAbility islandMana = island.getManaAbilities().getFirst();
        islandMana.setActivatingPlayer(bob);
        counter.getPayingManaAbilities().add(islandMana);
        assertTrue(islandMana.isUndoable(), "the Island's mana could be undone (by Bob)");
        Cost cost = new Cost(counter.getParam("UnlessCost"), true);

        PayingFor.Unless unless = PayingFor.unless(counter, cost, alice.getView());
        assertEquals("Make Disappear: counter Giant Growth unless its controller pays {2}.", unless.line());
        assertEquals("decline", str(unless.facts(), "cancel"));
        assertEquals("Giant Growth", str(unless.facts(), "unless"));
        assertEquals("Giant Growth is countered.", str(unless.facts(), "decline"));

        AtomicReference<JsonObject> subject = new AtomicReference<>();
        host.onDecision((pending, labels) -> subject.set(host.questionFacts.subject() == null ? null : host.questionFacts.subject().deepCopy()));
        AtomicBoolean paid = new AtomicBoolean(true);
        Thread t = run(() -> alice.getController().payCostToPreventEffect(cost, counter, false,
                new PlayerCollection(alice)), paid);
        Asked q = waitForQuestion(subject);
        assertNotNull(q, "the payment is asked");
        assertEquals("applyManaToCost", q.pending().kind());
        assertEquals("Make Disappear: counter Giant Growth unless its controller pays {2}.", q.pending().prompt());
        assertEquals("Make Disappear", str(q.about(), "name"), "the from-line is the asking spell");
        assertEquals("spell", str(q.about(), "kind"));
        assertEquals("decline", str(q.about(), "cancel"));
        assertEquals("Giant Growth", str(q.about(), "unless"));
        assertEquals("Giant Growth is countered.", str(q.about(), "decline"));
        assertNull(str(q.about(), "untap"), "nothing of Alice's untaps: " + q.about());
        pass(q.pending());
        t.join(5000);
        assertFalse(t.isAlive());
        assertFalse(paid.get(), "passed: not paid, so the counter happens");
        // Ended: the next payment is not dressed.
        host.questionFacts.offerSubject(counter);
        host.questionFacts.dressPayment(counter);
        assertNull(host.questionFacts.subject().get("cancel"), "the dress lasts only for its payment");
    }

    /**
     * F-0203-E -- an "unless" that is not a counter says its own effect:
     * Rhystic Study's draw ("you may draw a card"), no title target.
     */
    @Test
    void anotherUnlessSaysItsEffect() {
        newGame();
        Card study = put(bob, "Rhystic Study", ZoneType.Battlefield);
        SpellAbility draw = study.getTriggers().iterator().next().ensureAbility();
        draw.setActivatingPlayer(bob);
        Cost cost = new Cost(draw.getParam("UnlessCost"), true);
        PayingFor.Unless unless = PayingFor.unless(draw, cost, alice.getView());
        assertNull(str(unless.facts(), "unless"), unless.facts().toString());
        assertEquals("Rhystic Study: Whenever an opponent casts a spell, you may draw a card unless that player"
                + " pays {1}.", unless.line(), "the card's own sentence, which says unless");
        assertEquals("Rhystic Study: Bob draws a card.", str(unless.facts(), "decline"),
                "what resolves when nobody pays");
    }
}
