package net.barnflix.proxic.worker.game.lab;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.LobbyPlayer;
import forge.deck.Deck;
import forge.game.Game;
import forge.game.Match;
import forge.game.ability.effects.RollDiceEffect;
import forge.game.player.IGameEntitiesFactory;
import forge.game.player.Player;
import forge.game.player.PlayerController;
import forge.game.player.RegisteredPlayer;
import forge.util.MyRandom;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.ForgeRuntime;
import net.barnflix.proxic.worker.game.run.GameHost;
import net.barnflix.proxic.worker.game.ask.MatchController;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;

/**
 * TEST ONLY -- spec 0219 (Phase 12 Decision 93): the Lab's dice. Forge's own
 * roll (RollDiceEffect, through MyRandom's counting Random) shows the planned
 * results; any other draw is left alone; a roll that is not the planned one
 * stops the game at the next draw.
 */
class LabDiceTest {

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

    @AfterEach
    void fairAgain() {
        // MyRandom is the process's: the next test gets Forge's default back.
        MyRandom.setRandom(new SecureRandom());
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

    private static Player alice() {
        TestSeat aliceSeat = new TestSeat("Alice");
        TestSeat bobSeat = new TestSeat("Bob");
        List<RegisteredPlayer> regs = List.of(
                new RegisteredPlayer(new Deck()).setPlayer(aliceSeat),
                new RegisteredPlayer(new Deck()).setPlayer(bobSeat));
        Match match = new Match(GameHost.matchRules(), regs, "spec 0219");
        Game game = new Game(regs, GameHost.matchRules(), match);
        Player alice = game.getPlayers().get(0);
        // The worker's own controllers, as in a game: Forge tells each player each roll.
        GameHost host = new GameHost();
        alice.setFirstController(new MatchController(game, alice, aliceSeat, host, 1, 1));
        Player bob = game.getPlayers().get(1);
        bob.setFirstController(new MatchController(game, bob, bobSeat, host, 2, 2));
        return alice;
    }

    /** Every result of every die from d2 to d100 (powers of two too), through Forge's own counting Random. */
    @Test
    void theDrawGivesEveryResultThroughForgesCountingRandom() {
        for (int sides = 2; sides <= 100; sides++) {
            for (int result = 1; result <= sides; result++) {
                LabDice.Die die = new LabDice.Die(sides, result);
                MyRandom.setRandom(new Random() {
                    @Override
                    public int nextInt() {
                        return LabDice.draw(die);
                    }
                });
                assertEquals(result, MyRandom.getRandom().nextInt(sides) + 1, die.toString());
            }
        }
    }

    /** Forge's real roll shows the planned dice in order; a draw that is not a die roll takes none. */
    @Test
    void forgesRollShowsThePlannedDice() {
        Player alice = alice();
        LabDice dice = LabDice.install(List.of(LabDice.Die.parse("d6:6"), LabDice.Die.parse("d6:1"),
                LabDice.Die.parse("d20:17"), LabDice.Die.parse("d8:8")));
        // A shuffle, a coin, a random pick: not a die roll, so the plan stands.
        Random forges = MyRandom.getRandom();
        for (int i = 0; i < 200; i++) {
            forges.nextInt(6);
            forges.nextBoolean();
        }
        java.util.Collections.shuffle(new ArrayList<>(List.of(1, 2, 3, 4, 5, 6)), forges);
        assertEquals(4, dice.left().size(), "a draw that is not a die roll took a planned die");

        assertEquals(6, RollDiceEffect.rollDiceForPlayer(null, alice, 1, 6));
        assertNull(dice.check(6, 6));
        assertEquals(1, RollDiceEffect.rollDiceForPlayer(null, alice, 1, 6));
        assertNull(dice.check(6, 1));
        assertEquals(17, RollDiceEffect.rollDiceForPlayer(null, alice, 1, 20));
        assertNull(dice.check(20, 17));
        // Attractions' visit roll goes the same way (Pick-a-Beeble's).
        assertEquals(8, RollDiceEffect.rollDiceForPlayer(null, alice, 1, 8));
        assertNull(dice.check(8, 8));
        assertTrue(dice.left().isEmpty());
        // After the last planned die the dice are fair again: still a d6.
        for (int i = 0; i < 50; i++) {
            int roll = RollDiceEffect.rollDiceForPlayer(null, alice, 1, 6);
            assertTrue(roll >= 1 && roll <= 6, "roll " + roll);
        }
    }

    /** A roll that is not the planned one (Forge changed how a die is rolled) stops the game at the next draw. */
    @Test
    void aRollThatIsNotThePlannedOneStopsTheGame() {
        LabDice dice = new LabDice(List.of(new LabDice.Die(6, 6)));
        MyRandom.setRandom(dice);
        assertEquals(6, RollDiceEffect.rollDiceForPlayer(null, alice(), 1, 6));
        String wrong = dice.check(20, 6);
        assertNotNull(wrong);
        assertTrue(wrong.contains("planned d6:6") && wrong.contains("d20:6"), wrong);
        assertThrows(IllegalStateException.class, () -> MyRandom.getRandom().nextInt(6));
    }

    @Test
    void aDieIsWrittenDsidesColonResult() {
        assertEquals(new LabDice.Die(6, 6), LabDice.Die.parse("d6:6"));
        assertEquals(new LabDice.Die(20, 1), LabDice.Die.parse(" d20:1 "));
        assertThrows(IllegalArgumentException.class, () -> LabDice.Die.parse("6"));
        assertThrows(IllegalArgumentException.class, () -> LabDice.Die.parse("d6:7"));
        assertThrows(IllegalArgumentException.class, () -> LabDice.Die.parse("d6:0"));
        assertThrows(IllegalArgumentException.class, () -> LabDice.Die.parse("d1:1"));
    }
}
