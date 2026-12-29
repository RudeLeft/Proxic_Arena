package net.barnflix.proxic.worker.game.pay;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import forge.LobbyPlayer;
import forge.StaticData;
import forge.card.MagicColor;
import forge.deck.Deck;
import forge.game.Game;
import forge.game.Match;
import forge.game.card.Card;
import forge.game.card.CardFactory;
import forge.game.cost.CostChooseColor;
import forge.game.cost.CostDiscard;
import forge.game.cost.CostPart;
import forge.game.cost.PaymentDecision;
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
import net.barnflix.proxic.worker.game.ask.MatchController;
import net.barnflix.proxic.worker.game.run.DecisionGate;
import net.barnflix.proxic.worker.game.run.GameHost;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Specialize no longer ends the game.
 *
 * Forge builds Specialize's cost in Java from the keyword ("ChooseColor<1>
 * Discard<1/Card.ChosenColor;...>", CardFactoryUtil), so no card script
 * holds it: the old proof (UnreachableQuestionsTest's script search) called
 * the cost unreachable while 19 cards pay it. Here the cost is found where
 * it really comes from, and the worker's cost adapter asks it through the
 * colour question -- to the activating seat only -- instead of failing the
 * match.
 */
class SpecializeTest {

    private static Path cardsFolder;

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
        cardsFolder = res.resolve("cardsfolder");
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
    private GameHost host;

    private void newGame() {
        TestSeat aliceSeat = new TestSeat("Alice");
        List<RegisteredPlayer> regs = List.of(
                new RegisteredPlayer(new Deck()).setPlayer(aliceSeat),
                new RegisteredPlayer(new Deck()).setPlayer(new TestSeat("Bob")));
        Match match = new Match(GameHost.matchRules(), regs, "test");
        game = new Game(regs, GameHost.matchRules(), match);
        alice = game.getPlayers().get(0);
        host = new GameHost();
        // Alice is seat 1, answering her own decisions, as WorkerLobbyPlayer makes her.
        alice.setFirstController(new MatchController(game, alice, aliceSeat, host, 1, 1));
    }

    private Card make(String name) {
        PaperCard paper = StaticData.instance().getCommonCards().getCard(name);
        assertNotNull(paper, name + " is not in Forge's cards");
        Card card = CardFactory.getCard(paper, alice, game);
        card.setGameTimestamp(game.getNextTimestamp());
        return card;
    }

    private Card put(String name, ZoneType zone) {
        Card card = make(name);
        game.getAction().moveTo(alice.getZone(zone), card, null, null);
        return game.findById(card.getId());
    }

    private static SpellAbility specialize(Card card) {
        return card.getSpellAbilities().stream()
                .filter(sa -> sa.getPayCosts() != null
                        && sa.getPayCosts().getCostParts().stream().anyMatch(p -> p instanceof CostChooseColor))
                .findFirst().orElse(null);
    }

    private static <T extends CostPart> T part(SpellAbility sa, Class<T> kind) {
        return sa.getPayCosts().getCostParts().stream().filter(kind::isInstance).map(kind::cast).findFirst()
                .orElseThrow();
    }

    /** The question last told, its labels with it: on a busy machine they come a moment after the question. */
    private volatile long told = -1;

    private DecisionGate.Pending waitForQuestion() throws InterruptedException {
        for (int i = 0; i < 500; i++) {
            DecisionGate.Pending p = host.gate().pending();
            if (p != null && p.decisionId() == told) {
                return p;
            }
            Thread.sleep(10);
        }
        return null;
    }

    /**
     * The real source: every card Forge gives the Specialize keyword
     * (19 at the pin), no card script spelling the cost, and Skanos's Specialize
     * ability holding a choose-a-colour cost that Forge built.
     */
    @Test
    void specializeIsWhereTheChooseAColourCostComesFrom() throws Exception {
        List<String> scripts = cardsWith("ChooseColor<");
        assertTrue(scripts.isEmpty(), "no card script spells the cost (it comes from the keyword): " + scripts);
        List<String> specialize = cardsWith("K:Specialize");
        assertEquals(19, specialize.size(), "every Specialize card at the pin: " + specialize);
        newGame();
        Card skanos = put("Skanos, Dragon Vassal", ZoneType.Battlefield);
        SpellAbility sa = specialize(skanos);
        assertNotNull(sa, "Skanos's Specialize pays a choose-a-colour cost");
        assertTrue(sa.getPayCosts().getCostParts().stream().anyMatch(p -> p instanceof CostDiscard),
                "and then a discard of that colour");
    }

    /**
     * The cost is asked, not a stopped match: the colour question
     * (chooseColors, the window effect colour choices use) with the five
     * colours, one required, about Skanos, to seat 1 only -- seat 2's answer is
     * refused (HID-003, both seats) -- and the colour picked is the one paid.
     */
    @Test
    void theColourIsAskedOfTheActivatingSeatOnly() throws Exception {
        newGame();
        Card skanos = put("Skanos, Dragon Vassal", ZoneType.Battlefield);
        SpellAbility sa = specialize(skanos);
        sa.setActivatingPlayer(alice);
        AtomicReference<Map<String, String>> labels = new AtomicReference<>();
        AtomicReference<JsonObject> subject = new AtomicReference<>();
        host.onDecision((pending, l) -> {
            labels.set(l);
            subject.set(host.questionFacts.subject());
            told = pending.decisionId();
        });
        MatchCostDecision costs = new MatchCostDecision(alice, false, sa, skanos, host, 1, 1);
        CostChooseColor colour = part(sa, CostChooseColor.class);
        // Paid on its own thread, as Forge's thread pays it; the test answers.
        AtomicReference<PaymentDecision> paid = new AtomicReference<>();
        Thread run = new Thread(() -> paid.set(costs.visit(colour)), "spec-0199-payment");
        run.setDaemon(true);
        run.start();
        DecisionGate.Pending q = waitForQuestion();
        assertNotNull(q, "the colour was asked");
        assertEquals("chooseColors", q.kind());
        assertEquals(1, q.authorisedSeat());
        assertEquals(1, q.actedForSeat());
        assertTrue(q.mandatory(), "one colour is required, as Forge's own screen asks it");
        assertEquals("Skanos, Dragon Vassal: choose a color.", q.prompt());
        assertEquals(List.of("white", "blue", "black", "red", "green"), new ArrayList<>(labels.get().values()));
        assertNotNull(subject.get(), "the window points at its card");
        assertEquals("card:" + skanos.getId(), subject.get().get("card").getAsString());
        String white = "color:" + MagicColor.WHITE;
        assertNotNull(host.gate().submit(new DecisionGate.Response(q.decisionId(), 2, q.stateVersion(), white)),
                "seat 2 may not answer seat 1's colour");
        assertNull(host.gate().submit(new DecisionGate.Response(q.decisionId(), 1, q.stateVersion(), white)));
        run.join(5000);
        assertFalse(run.isAlive());
        PaymentDecision pd = paid.get();
        assertNotNull(pd, "a colour was paid");
        assertEquals(1, pd.colors.countColors());
        assertTrue(pd.colors.hasWhite());
        colour.payAsDecided(alice, pd, sa, false);
        assertEquals(List.of("white"), java.util.stream.StreamSupport
                .stream(skanos.getChosenColors().spliterator(), false)
                .map(c -> c.toLowerCase(java.util.Locale.ROOT)).collect(Collectors.toList()));
    }

    /**
     * The discard that follows: with White chosen the pick offers
     * the Plains and not the Island; with no card of the colour in hand the
     * cost answers "not paid" at once (Forge then cancels the activation and
     * refunds it -- the Lab's FACE-SPECIALIZE plays that), and nothing is asked.
     */
    @Test
    void theDiscardIsOfTheChosenColour() throws Exception {
        newGame();
        Card skanos = put("Skanos, Dragon Vassal", ZoneType.Battlefield);
        SpellAbility sa = specialize(skanos);
        sa.setActivatingPlayer(alice);
        Card island = put("Island", ZoneType.Hand);
        skanos.setChosenColors(List.of(MagicColor.Color.WHITE.getName()));
        CostDiscard discard = part(sa, CostDiscard.class);
        MatchCostDecision costs = new MatchCostDecision(alice, false, sa, skanos, host, 1, 1);
        assertNull(costs.visit(discard), "no white card or Plains in hand: not paid");
        assertNull(host.gate().pending(), "and nothing asked");

        Card plains = put("Plains", ZoneType.Hand);
        AtomicReference<Map<String, String>> labels = new AtomicReference<>();
        host.onDecision((pending, l) -> {
            labels.set(l);
            told = pending.decisionId();
        });
        AtomicReference<PaymentDecision> result = new AtomicReference<>();
        Thread t = new Thread(() -> result.set(costs.visit(discard)));
        t.setDaemon(true);
        t.start();
        DecisionGate.Pending q = waitForQuestion();
        assertNotNull(q, "the discard is asked");
        assertEquals(1, q.authorisedSeat());
        String plainsId = "cost:card:" + plains.getId();
        assertTrue(labels.get().containsKey(plainsId), "the Plains is offered: " + labels.get());
        assertFalse(labels.get().containsKey("cost:card:" + island.getId()), "the Island is not");
        assertNull(host.gate().submit(new DecisionGate.Response(q.decisionId(), 1, q.stateVersion(),
                q.options().stream().filter(o -> o.endsWith(plainsId)).findFirst().orElseThrow())));
        // One card to pick: the pick may ask for Done; answer what is asked until it ends.
        for (int i = 0; i < 3 && t.isAlive(); i++) {
            DecisionGate.Pending next = waitForQuestion();
            if (next == null || next.decisionId() == q.decisionId()) {
                continue;
            }
            String done = next.options().stream().filter(o -> o.endsWith("done")).findFirst()
                    .orElse(next.options().get(0));
            host.gate().submit(new DecisionGate.Response(next.decisionId(), 1, next.stateVersion(), done));
            q = next;
        }
        t.join(5000);
        assertFalse(t.isAlive());
        assertNotNull(result.get(), "the Plains pays the discard");
        assertEquals(List.of(plains.getId()), result.get().cards.stream().map(Card::getId).collect(Collectors.toList()));
    }

    private static List<String> cardsWith(String text) throws Exception {
        try (Stream<Path> files = Files.walk(cardsFolder)) {
            List<String> found = new ArrayList<>();
            for (Path file : files.filter(f -> f.toString().endsWith(".txt")).collect(Collectors.toList())) {
                if (Files.readString(file).contains(text)) {
                    found.add(file.getFileName().toString());
                }
            }
            return found;
        }
    }
}
