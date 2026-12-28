package net.barnflix.proxic.worker.game.view;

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
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Spec 0197 (Phase 12 Decision 69, Canvas 23) -- a solved Case, a harnessed
 * card, a battle's protector and the used exhaust / power-up abilities, read
 * from Forge's own state with 2.0.16's cards, only for a viewer who may
 * identify the card (HID-003).
 */
class States0197Test {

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
    private Map<Player, Integer> seats;

    private void newGame() {
        List<RegisteredPlayer> regs = List.of(
                new RegisteredPlayer(new Deck()).setPlayer(new TestSeat("Alice")),
                new RegisteredPlayer(new Deck()).setPlayer(new TestSeat("Bob")));
        Match match = new Match(GameHost.matchRules(), regs, "spec 0197");
        game = new Game(regs, GameHost.matchRules(), match);
        alice = game.getPlayers().get(0);
        bob = game.getPlayers().get(1);
        seats = new LinkedHashMap<>();
        seats.put(alice, 1);
        seats.put(bob, 2);
    }

    private Card onBattlefield(Player owner, String name) {
        PaperCard paper = StaticData.instance().getCommonCards().getCard(name);
        assertNotNull(paper, name + " is not in Forge's cards");
        Card card = CardFactory.getCard(paper, owner, game);
        card.setGameTimestamp(game.getNextTimestamp());
        game.getAction().moveTo(owner.getZone(ZoneType.Battlefield), card, null, null);
        return game.findById(card.getId());
    }

    private Card attach(Player owner, String aura, Card to) {
        Card a = onBattlefield(owner, aura);
        a.attachToEntity(to, null);
        game.getAction().checkStaticAbilities();
        return a;
    }

    private JsonObject states(Card card) {
        return States.of(card, seats, true);
    }

    private static boolean has(JsonObject o, String key) {
        return o != null && o.has(key);
    }

    private static SpellAbility once(Card card) {
        return card.getSpellAbilities().stream().filter(sa -> sa.isExhaust() || sa.isPowerUp()).findFirst()
                .orElseThrow();
    }

    /** F-0197-A -- Case solved, harnessed; nothing before. */
    @Test
    void solvedAndHarnessed() {
        newGame();
        Card hothouse = onBattlefield(alice, "Case of the Locked Hothouse");
        assertFalse(has(states(hothouse), "solved"));
        hothouse.setSolved(true);
        assertTrue(states(hothouse).get("solved").getAsBoolean());
        Card stone = onBattlefield(alice, "The Mind Stone");
        assertFalse(has(states(stone), "harnessed"));
        stone.setHarnessed(true);
        assertTrue(states(stone).get("harnessed").getAsBoolean());
        assertFalse(has(States.of(stone, seats, false), "harnessed"), "known cards only");
        assertFalse(has(States.of(hothouse, seats, false), "solved"), "known cards only");
    }

    /** F-0197-B -- a battle's protector, as a seat; none on a card that is not a battle. */
    @Test
    void protector() {
        newGame();
        Card battle = onBattlefield(alice, "Invasion of Ravnica");
        battle.setProtectingPlayer(bob);
        assertEquals(2, states(battle).get("protector").getAsInt());
        battle.setProtectingPlayer(alice);
        assertEquals(1, states(battle).get("protector").getAsInt());
        assertFalse(has(States.of(battle, seats, false), "protector"));
    }

    /** F-0197-C -- exhaust and power-up: sent once used, with the ability's words; per game, not per turn. */
    @Test
    void onceOnlyUsed() {
        newGame();
        Card goblin = onBattlefield(alice, "Greasewrench Goblin");
        assertFalse(has(states(goblin), "onceOnly"), "nothing until it is used");
        SpellAbility exhaust = once(goblin);
        goblin.addAbilityActivated(exhaust);
        JsonArray once = states(goblin).getAsJsonArray("onceOnly");
        assertEquals(1, once.size());
        JsonObject one = once.get(0).getAsJsonObject();
        assertEquals("exhaust", one.get("kind").getAsString());
        assertTrue(one.get("used").getAsBoolean());
        String text = one.get("text").getAsString();
        assertTrue(text.startsWith("{2}{R}: Discard up to two cards"), text);
        assertFalse(text.contains("Activate each") || text.contains("Exhaust"), text);
        // A new turn does not give it back (Forge counts it for the game).
        goblin.resetActivationsPerTurn();
        assertTrue(states(goblin).getAsJsonArray("onceOnly").get(0).getAsJsonObject().get("used").getAsBoolean());
        assertFalse(has(States.of(goblin, seats, false), "onceOnly"), "known cards only");

        Card doombot = onBattlefield(alice, "Aerial Doombot");
        doombot.addAbilityActivated(once(doombot));
        JsonObject up = states(doombot).getAsJsonArray("onceOnly").get(0).getAsJsonObject();
        assertEquals("powerUp", up.get("kind").getAsString());
        assertTrue(up.get("text").getAsString().startsWith("{5}{U}: Put three +1/+1 counters"), up + "");
    }

    /** F-0197-C -- a static that lets it be used again (Elvish Refueler, on Alice's turn) means not used. */
    @Test
    void usableAgainIsNotUsed() {
        newGame();
        Card goblin = onBattlefield(alice, "Greasewrench Goblin");
        goblin.addAbilityActivated(once(goblin));
        onBattlefield(alice, "Elvish Refueler");
        game.getPhaseHandler().setPlayerTurn(alice);
        game.getAction().checkStaticAbilities();
        assertFalse(has(states(goblin), "onceOnly"), "Refueler lets it go again: " + states(goblin));
    }
}
