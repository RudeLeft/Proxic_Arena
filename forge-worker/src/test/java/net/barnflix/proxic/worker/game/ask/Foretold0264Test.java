package net.barnflix.proxic.worker.game.ask;

import static org.junit.jupiter.api.Assertions.assertEquals;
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
import forge.game.phase.PhaseType;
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

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/**
 * Spec 0264 item 1 (Decision 131 Q1) -- a foretold Saw It Coming is offered
 * when there is a spell to counter, and left out (greyed, "No spell to
 * counter") when there is none. Deep dive 7 saw the reverse in a real game:
 * the face-down card was held to sorcery timing (a face-down card is no
 * instant), and Forge's hasCandidates says "yes" to any stack target.
 * The real click is frontend/e2e/match-foretold.spec.ts.
 */
class Foretold0264Test {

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

    /** Alice foretold Saw It Coming on turn 1 (as Forge's foretell leaves it); it is now turn 3, main phase. */
    private Card foretoldGame(boolean alicesTurn) {
        TestSeat aliceSeat = new TestSeat("Alice");
        TestSeat bobSeat = new TestSeat("Bob");
        List<RegisteredPlayer> regs = List.of(
                new RegisteredPlayer(new Deck()).setPlayer(aliceSeat),
                new RegisteredPlayer(new Deck()).setPlayer(bobSeat));
        Match match = new Match(GameHost.matchRules(), regs, "spec 0264");
        game = new Game(regs, GameHost.matchRules(), match);
        alice = game.getPlayers().get(0);
        bob = game.getPlayers().get(1);
        GameHost host = new GameHost();
        alice.setFirstController(new MatchController(game, alice, aliceSeat, host, 1, 1));
        bob.setFirstController(new MatchController(game, bob, bobSeat, host, 2, 2));
        for (int i = 0; i < 3; i++) {
            put(alice, "Island", ZoneType.Battlefield);
        }
        Card saw = put(alice, "Saw It Coming", ZoneType.Exile);
        // What CardFactoryUtil's foretell ability does on resolving.
        saw.setForetold(true);
        saw.turnFaceDown(true);
        saw.addMayLookFaceDownExile(alice);
        saw.setTurnInZone(1);
        game.getPhaseHandler().devModeSet(PhaseType.MAIN1, alicesTurn ? alice : bob, 3);
        return saw;
    }

    private Card put(Player who, String name, ZoneType zone) {
        PaperCard paper = StaticData.instance().getCommonCards().getCard(name);
        assertNotNull(paper, name + " is not in Forge's cards");
        Card card = CardFactory.getCard(paper, who, game);
        card.setGameTimestamp(game.getNextTimestamp());
        game.getAction().moveTo(who.getZone(zone), card, null, null);
        return game.findById(card.getId());
    }

    /** Bob's Lightning Bolt at Alice, on the stack. */
    private void boltOnTheStack() {
        Card bolt = put(bob, "Lightning Bolt", ZoneType.Hand);
        SpellAbility sa = bolt.getFirstSpellAbility();
        sa.setActivatingPlayer(bob);
        sa.getTargets().add(alice);
        game.getStack().add(sa);
    }

    /** The foretold cast Forge offers Alice (its alternative cost from exile). */
    private SpellAbility foretoldCast(Card saw) {
        return game.findById(saw.getId()).getAllPossibleAbilities(alice, true).stream()
                .filter(SpellAbility::isForetold).findFirst()
                .orElseThrow(() -> new AssertionError("Forge offers no foretold cast"));
    }

    /** F-0264-A -- a spell on the stack: the foretold card can be cast, at instant speed, on Alice's turn or Bob's. */
    @Test
    void aSpellOnTheStackCanBeCountered() {
        for (boolean alicesTurn : new boolean[] {true, false}) {
            Card saw = foretoldGame(alicesTurn);
            boltOnTheStack();
            SpellAbility cast = foretoldCast(saw);
            assertTrue(MatchController.allowedNow(cast, alice),
                    "offered with a spell to counter (" + (alicesTurn ? "Alice's" : "Bob's") + " turn)");
            assertNull(WhyNot.targetless(cast), "it has a spell to target");
        }
    }

    /** F-0264-B -- nothing on the stack: left out for want of a target, with the card's own reason. */
    @Test
    void anEmptyStackHasNothingToCounter() {
        Card saw = foretoldGame(true);
        SpellAbility cast = foretoldCast(saw);
        SpellAbility step = WhyNot.targetless(cast);
        assertNotNull(step, "nothing to counter: not offered live");
        assertEquals("No spell to counter", MatchController.cantChooseWhy(step.getDescription(), true));
        // The same in hand: "Counter target spell" has nothing to target.
        Card inHand = put(alice, "Saw It Coming", ZoneType.Hand);
        SpellAbility fromHand = inHand.getFirstSpellAbility();
        fromHand.setActivatingPlayer(alice);
        assertNotNull(WhyNot.targetless(fromHand), "in hand too");
    }
}
