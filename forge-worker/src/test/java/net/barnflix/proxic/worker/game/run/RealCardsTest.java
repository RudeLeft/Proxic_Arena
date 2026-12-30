package net.barnflix.proxic.worker.game.run;

import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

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
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;
import forge.item.PaperCard;
import org.junit.jupiter.api.BeforeAll;

import net.barnflix.proxic.worker.ForgeFiles;
import net.barnflix.proxic.worker.ForgeRuntime;
import net.barnflix.proxic.worker.game.ask.MatchController;
import net.barnflix.proxic.worker.game.view.PlayerStates;
import net.barnflix.proxic.worker.game.view.States;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.BiConsumer;

/**
 * A game of real cards: Alice and Bob, cards put where a test needs them. With no
 * match behind it, or with the worker's own controllers and their questions.
 */
public abstract class RealCardsTest {

    @BeforeAll
    protected static void loadForge() {
        new ForgeRuntime(ForgeFiles.res().toFile()).ensureLoaded();
    }

    protected static final class TestSeat extends LobbyPlayer implements IGameEntitiesFactory {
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

    protected Game game;
    protected Player alice;
    protected Player bob;
    protected Map<Player, Integer> seats;
    /** The worker's side of the game, once {@link #newGameWithControllers} made one. */
    protected GameHost host;
    /** The question last told, its labels with it: on a busy machine they come a moment after the question. */
    private volatile long told;

    protected void newGame() {
        List<RegisteredPlayer> regs = List.of(
                new RegisteredPlayer(new Deck()).setPlayer(new TestSeat("Alice")),
                new RegisteredPlayer(new Deck()).setPlayer(new TestSeat("Bob")));
        Match match = new Match(GameHost.matchRules(), regs, getClass().getSimpleName());
        game = new Game(regs, GameHost.matchRules(), match);
        alice = game.getPlayers().get(0);
        bob = game.getPlayers().get(1);
        seats = new LinkedHashMap<>();
        seats.put(alice, 1);
        seats.put(bob, 2);
    }

    /** A new game in which each player answers their own questions through {@link #host}, as in a match. */
    protected void newGameWithControllers() {
        newGame();
        host = new GameHost();
        alice.setFirstController(new MatchController(game, alice, alice.getRegisteredPlayer().getPlayer(), host, 1, 1));
        bob.setFirstController(new MatchController(game, bob, bob.getRegisteredPlayer().getPlayer(), host, 2, 2));
        whenAsked((question, labels) -> { });
    }

    /** Hands [listen] every question as it is published; {@link #nextQuestion} waits until it has heard it. */
    protected void whenAsked(BiConsumer<DecisionGate.Pending, Map<String, String>> listen) {
        told = -1;
        host.onDecision((question, labels) -> {
            listen.accept(question, labels);
            told = question.decisionId();
        });
    }

    /** The question now asked, or null if none comes in five seconds. */
    protected DecisionGate.Pending nextQuestion() throws InterruptedException {
        return nextQuestion(-1);
    }

    /** The question asked after the one numbered [after], or null if none comes in five seconds. */
    protected DecisionGate.Pending nextQuestion(long after) throws InterruptedException {
        for (int i = 0; i < 500; i++) {
            DecisionGate.Pending p = host.gate().pending();
            if (p != null && p.decisionId() != after && p.decisionId() == told) {
                return p;
            }
            Thread.sleep(10);
        }
        return null;
    }

    /** The asked seat answers [question] with [option]; null passes. */
    protected void answer(DecisionGate.Pending question, String option) {
        assertNull(host.gate().submit(new DecisionGate.Response(question.decisionId(), question.authorisedSeat(),
                question.stateVersion(), option)));
    }

    /** Runs [work] on its own thread, as the engine's game thread asks; the test answers. */
    protected static Thread onItsOwnThread(Runnable work) {
        Thread t = new Thread(work);
        t.setDaemon(true);
        t.start();
        return t;
    }

    protected Card make(Player owner, String name) {
        PaperCard paper = StaticData.instance().getCommonCards().getCard(name);
        assertNotNull(paper, name + " is not in Forge's cards");
        Card card = CardFactory.getCard(paper, owner, game);
        card.setGameTimestamp(game.getNextTimestamp());
        return card;
    }

    protected Card put(Player owner, String name, ZoneType zone) {
        Card card = make(owner, name);
        game.getAction().moveTo(owner.getZone(zone), card, null, null);
        return game.findById(card.getId());
    }

    protected Card onBattlefield(Player owner, String name) {
        Card card = make(owner, name);
        game.getAction().moveTo(owner.getZone(ZoneType.Battlefield), card, null, null);
        game.getAction().checkStaticAbilities();
        return game.findById(card.getId());
    }

    /** [name]'s spell, its card in the graveyard (where it goes as it resolves: a public zone). */
    protected SpellAbility spell(Player owner, String name) {
        Card card = make(owner, name);
        Card there = game.getAction().moveTo(owner.getZone(ZoneType.Graveyard), card, null, null);
        SpellAbility sa = there.getFirstSpellAbility();
        sa.setActivatingPlayer(owner);
        return sa;
    }

    protected JsonObject states(Card card) {
        return States.of(card, seats, true);
    }

    protected static boolean has(JsonObject o, String key) {
        return o != null && o.has(key);
    }

    protected JsonObject player(Player p, String kind) {
        JsonArray all = PlayerStates.of(game, p, seats);
        if (all == null) {
            return null;
        }
        for (var e : all) {
            if (kind.equals(e.getAsJsonObject().get("kind").getAsString())) {
                return e.getAsJsonObject();
            }
        }
        return null;
    }
}
