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
 * Must-target and choose-a-source follow the rules.
 *
 * Must-target: with an opponent's Standard Bearer ("must choose at least one
 * Flagbearer if able"), offering every legal target would be wrong: the engine
 * refuses a target list without the Flagbearer and takes the spell back, and
 * with its message dropped the spell goes back to the hand with no reason.
 * Choose-a-source: the engine's source chooser puts its list
 * headings ("--PERMANENTS:--") in as fake cards, which must never be offered
 * as buttons; the engine re-asks on one, forever for the Lab's default answer.
 */
class MustTargetTest {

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

    /** The question last told, its labels with it: on a busy machine they come a moment after the question. */
    private volatile long told = -1;

    private DecisionGate.Pending nextQuestion(long after) throws InterruptedException {
        for (int i = 0; i < 500; i++) {
            DecisionGate.Pending p = host.gate().pending();
            if (p != null && p.decisionId() != after && p.decisionId() == told) {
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

    /** Runs [work] on its own thread, as the engine's game thread asks. */
    private static Thread run(String name, Runnable work) {
        Thread t = new Thread(work, name);
        t.setDaemon(true);
        t.start();
        return t;
    }

    /**
     * Bob's Standard Bearer and Grizzly Bears on the battlefield:
     * Alice's Shock is offered Standard Bearer alone (no Bears, no player, as
     * the engine's own client offers it), a click on the Bears says why, and
     * choosing Standard Bearer goes on.
     */
    @Test
    void onlyTheFlagbearerIsOffered() throws Exception {
        newGame();
        Card bearer = put("Standard Bearer", bob, ZoneType.Battlefield);
        Card bears = put("Grizzly Bears", bob, ZoneType.Battlefield);
        Card shock = put("Shock", alice, ZoneType.Hand);
        SpellAbility sa = shock.getFirstSpellAbility();
        sa.setActivatingPlayer(alice);
        AtomicReference<Map<String, String>> labels = new AtomicReference<>();
        AtomicReference<Map<String, String>> why = new AtomicReference<>();
        host.onDecision((pending, l) -> {
            labels.set(l);
            why.set(host.questionFacts.unavailable());
            told = pending.decisionId();
        });
        MatchController controller = (MatchController) alice.getController();
        AtomicReference<Boolean> chosen = new AtomicReference<>();
        Thread t = run("spec-0206-a", () -> chosen.set(controller.chooseTargetsFor(sa)));

        DecisionGate.Pending q = nextQuestion(-1);
        assertNotNull(q, "Shock asks its target");
        assertEquals("chooseTargetsFor", q.kind());
        java.util.Set<String> targets = new java.util.HashSet<>(q.options());
        targets.remove(Targets.CANCEL_TARGETS);
        targets.removeIf(o -> o.startsWith("unpick:"));
        assertEquals(java.util.Set.of("target:card:" + bearer.getId()), targets,
                "Standard Bearer alone: " + labels.get());
        assertEquals("You must choose Standard Bearer if you can.", why.get().get("card:" + bears.getId()),
                "a click on the Bears says why");
        answer(q, "target:card:" + bearer.getId());
        t.join(5000);
        assertEquals(Boolean.TRUE, chosen.get());
        assertTrue(sa.getTargets().contains(bearer));
    }

    /** Narrow: with no Flagbearer, Shock offers the Bears and both players, as before. */
    @Test
    void withNoFlagbearerEveryTargetIsOffered() throws Exception {
        newGame();
        Card bears = put("Grizzly Bears", bob, ZoneType.Battlefield);
        Card shock = put("Shock", alice, ZoneType.Hand);
        SpellAbility sa = shock.getFirstSpellAbility();
        sa.setActivatingPlayer(alice);
        host.onDecision((pending, l) -> told = pending.decisionId());
        MatchController controller = (MatchController) alice.getController();
        Thread t = run("spec-0206-b", () -> controller.chooseTargetsFor(sa));
        DecisionGate.Pending q = nextQuestion(-1);
        assertNotNull(q);
        assertTrue(q.options().contains("target:card:" + bears.getId()));
        assertTrue(q.options().contains("target:player:" + alice.getId()));
        assertTrue(q.options().contains("target:player:" + bob.getId()));
        answer(q, Targets.CANCEL_TARGETS);
        t.join(5000);
    }

    /**
     * A spell the engine's own client does not filter (two
     * targeting parts: Agony Warp), driven through the engine's own
     * SpellAbility.setupTargets: Alice chooses the Bears twice, the engine
     * refuses ("Not all target requirements are met.") and takes the spell
     * back, and the worker keeps that for Alice's next question instead of
     * dropping it.
     */
    @Test
    void aRefusedTargetListIsTold() throws Exception {
        newGame();
        put("Standard Bearer", bob, ZoneType.Battlefield);
        Card bears = put("Grizzly Bears", bob, ZoneType.Battlefield);
        Card warp = put("Agony Warp", alice, ZoneType.Hand);
        SpellAbility sa = warp.getFirstSpellAbility();
        sa.setActivatingPlayer(alice);
        assertFalse(Targets.canFilterMustTarget(sa), "the engine's client does not filter two parts");
        host.onDecision((pending, l) -> told = pending.decisionId());
        AtomicReference<Boolean> setUp = new AtomicReference<>();
        Thread t = run("spec-0206-c", () -> setUp.set(sa.setupTargets()));
        long last = -1;
        for (int part = 0; part < 2; part++) {
            DecisionGate.Pending q = nextQuestion(last);
            assertNotNull(q, "part " + (part + 1) + " asks its target");
            assertTrue(q.options().contains("target:card:" + bears.getId()), "unfiltered: " + q.options());
            answer(q, "target:card:" + bears.getId());
            last = q.decisionId();
        }
        t.join(5000);
        assertEquals(Boolean.FALSE, setUp.get(), "the engine refuses targets without the Flagbearer");
        assertEquals("Agony Warp wasn't cast: you must choose a Flagbearer if you can.", host.questionFacts.takeRefused(1),
                "told on Alice's next question, not dropped");
        assertNull(host.questionFacts.takeRefused(2), "Bob is told nothing");
    }

    /** 's words: a spell, an ability, and no rule found. */
    @Test
    void theRefusalWords() {
        assertEquals("Shock wasn't cast: you must choose a Flagbearer if you can.",
                Targets.mustTargetRefused("Shock", true, List.of("a Flagbearer")));
        assertEquals("Prodigal Sorcerer's ability wasn't used: you must choose a Flagbearer if you can.",
                Targets.mustTargetRefused("Prodigal Sorcerer", false, List.of("a Flagbearer")));
        assertEquals("Shock wasn't cast: not all of its targets were allowed.",
                Targets.mustTargetRefused("Shock", true, List.of()));
        assertEquals("You must choose Standard Bearer or Coalition Honor Guard if you can.",
                Targets.mustChooseWords(List.of("Standard Bearer", "Coalition Honor Guard")));
        assertFalse(ToldValues.isTargetsRefused(null, "Bob chose white."));
    }

    /**
     * The source chooser's headings are never offered: the list
     * the engine's ChooseSourceEffect builds (a "--PERMANENTS:--" fake card
     * before the Bears, "--SPELLS ON THE STACK:--" before a stack card) comes
     * out as the real cards only, and the question stays required.
     */
    @Test
    void theSourceChoosersHeadingsAreNotOffered() throws Exception {
        newGame();
        Card bears = put("Grizzly Bears", bob, ZoneType.Battlefield);
        Card way = put("Harm's Way", alice, ZoneType.Hand);
        Card permanents = new Card(-1, game);
        permanents.setName("--PERMANENTS:--");
        Card spells = new Card(-2, game);
        spells.setName("--SPELLS ON THE STACK:--");
        CardCollection list = new CardCollection();
        list.add(permanents);
        list.add(bears);
        list.add(spells);
        list.add(way);
        assertTrue(OneChoice.isListHeading(permanents));
        assertFalse(OneChoice.isListHeading(bears));
        AtomicReference<Map<String, String>> labels = new AtomicReference<>();
        host.onDecision((pending, l) -> {
            labels.set(l);
            told = pending.decisionId();
        });
        SpellAbility sa = way.getFirstSpellAbility();
        sa.setActivatingPlayer(alice);
        MatchController controller = (MatchController) alice.getController();
        AtomicReference<Card> chosen = new AtomicReference<>();
        Thread t = run("spec-0206-d", () -> chosen.set(
                controller.chooseSingleEntityForEffect(list, sa, "Choose a source", null)));
        DecisionGate.Pending q = nextQuestion(-1);
        assertNotNull(q);
        assertEquals("chooseSingleEntityForEffect", q.kind());
        assertEquals(List.of("card:" + bears.getId(), "card:" + way.getId()), q.options(),
                "the real sources only: " + labels.get());
        assertFalse(labels.get().values().stream().anyMatch(l -> l.startsWith("--")), "no heading: " + labels.get());
        assertTrue(q.mandatory(), "a source must be chosen");
        answer(q, q.options().get(0));
        t.join(5000);
        assertEquals(bears, chosen.get());
    }
}
