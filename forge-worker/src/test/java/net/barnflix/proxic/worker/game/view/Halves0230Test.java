package net.barnflix.proxic.worker.game.view;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import forge.LobbyPlayer;
import forge.StaticData;
import forge.card.CardStateName;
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
import forge.item.IPaperCard;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.ForgeRuntime;
import net.barnflix.proxic.worker.game.run.GameHost;
import net.barnflix.proxic.worker.game.ask.MatchController;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Spec 0230 (Phase 12 Decision 100) -- a card half (an adventure's spell, a
 * split card's half, a prepared spell) and a flipped Kamigawa card carry the
 * whole printed card's name as {@code whole}, which their picture is filed
 * under, and a flipped card {@code flipped}; a spell on the stack carries its
 * words ({@code rulesText}) as any card does. A transformed back face, a
 * whole card and a face-down card carry neither (HID-003: both seats).
 */
class Halves0230Test {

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
        TestSeat aliceSeat = new TestSeat("Alice");
        TestSeat bobSeat = new TestSeat("Bob");
        List<RegisteredPlayer> regs = List.of(
                new RegisteredPlayer(new Deck()).setPlayer(aliceSeat),
                new RegisteredPlayer(new Deck()).setPlayer(bobSeat));
        Match match = new Match(GameHost.matchRules(), regs, "spec 0230");
        game = new Game(regs, GameHost.matchRules(), match);
        alice = game.getPlayers().get(0);
        bob = game.getPlayers().get(1);
        GameHost host = new GameHost();
        alice.setFirstController(new MatchController(game, alice, aliceSeat, host, 1, 1));
        bob.setFirstController(new MatchController(game, bob, bobSeat, host, 2, 2));
        seats = new LinkedHashMap<>();
        seats.put(alice, 1);
        seats.put(bob, 2);
    }

    private Card put(Player owner, String name, ZoneType zone) {
        IPaperCard paper = StaticData.instance().getCommonCards().getCard(name);
        assertNotNull(paper, name + " is not in Forge's cards");
        Card card = CardFactory.getCard(paper, owner, game);
        card.setGameTimestamp(game.getNextTimestamp());
        game.getAction().moveTo(owner.getZone(zone), card, null, null);
        return game.findById(card.getId());
    }

    /** Both seats' view of [card]: Alice's, then Bob's. */
    private List<JsonObject> bothSeats(Card card) {
        return List.of(ViewerSnapshot.describeFor(card, alice.getView(), seats),
                ViewerSnapshot.describeFor(card, bob.getView(), seats));
    }

    /** [name] cast from Alice's hand as the spell whose state is [state], left on the stack. */
    private JsonObject castOntoStack(String name, CardStateName state, Player viewer) {
        Card card = put(alice, name, ZoneType.Hand);
        SpellAbility spell = null;
        for (SpellAbility sa : card.getAllSpellAbilities()) {
            if (sa.isSpell() && sa.getCardStateName() == state) {
                spell = sa;
            }
        }
        assertNotNull(spell, name + ": no spell of " + state);
        spell.setActivatingPlayer(alice);
        Card bears = put(bob, "Grizzly Bears", ZoneType.Battlefield);
        for (SpellAbility part = spell; part != null; part = part.getSubAbility()) {
            if (part.usesTargeting()) {
                part.getTargets().add(bears);
            }
        }
        card.setSplitStateToPlayAbility(spell);
        game.getStack().addAndUnfreeze(spell);
        JsonObject board = ViewerSnapshot.of(game, viewer, seats, 1, List.of(), 1, null);
        JsonArray stack = board.getAsJsonArray("stack");
        assertEquals(1, stack.size(), board + "");
        return stack.get(0).getAsJsonObject();
    }

    /** F-0230-W1 -- an adventure's spell and a split card's right half name their whole card, to both seats. */
    @Test
    void aCardHalfNamesItsWholeCard() {
        newGame();
        Card giant = put(alice, "Bonecrusher Giant", ZoneType.Exile);
        giant.setState(CardStateName.Secondary, true);
        for (JsonObject seen : bothSeats(giant)) {
            assertEquals("Stomp", seen.get("name").getAsString(), seen + "");
            assertEquals("Bonecrusher Giant", seen.get("whole").getAsString(), seen + "");
            assertFalse(seen.has("flipped"), seen + "");
        }
        Card fireIce = put(alice, "Fire // Ice", ZoneType.Exile);
        fireIce.setState(CardStateName.RightSplit, true);
        for (JsonObject seen : bothSeats(fireIce)) {
            assertEquals("Ice", seen.get("name").getAsString(), seen + "");
            assertEquals("Fire // Ice", seen.get("whole").getAsString(), seen + "");
        }
        // The whole card itself: nothing to add.
        Card whole = put(alice, "Bonecrusher Giant", ZoneType.Battlefield);
        for (JsonObject seen : bothSeats(whole)) {
            assertFalse(seen.has("whole"), seen + "");
        }
    }

    /** F-0230-W2 -- on the stack: Stomp and Ice name their whole card and carry their words. */
    @Test
    void aHalfOnTheStackNamesItsWholeCard() {
        newGame();
        JsonObject stomp = castOntoStack("Bonecrusher Giant", CardStateName.Secondary, bob);
        assertEquals("Stomp", stomp.get("name").getAsString(), stomp + "");
        assertEquals("Bonecrusher Giant", stomp.get("whole").getAsString(), stomp + "");
        assertTrue(stomp.get("rulesText").getAsString().contains("Damage can't be prevented this turn."),
                stomp + "");
        newGame();
        JsonObject ice = castOntoStack("Fire // Ice", CardStateName.RightSplit, alice);
        assertEquals("Ice", ice.get("name").getAsString(), ice + "");
        assertEquals("Fire // Ice", ice.get("whole").getAsString(), ice + "");
        assertTrue(ice.get("rulesText").getAsString().contains("Draw a card."), ice + "");
    }

    /** F-0230-W3 -- a flipped card: its own card's name and `flipped`, public to both seats (CR 710.2). */
    @Test
    void aFlippedCardIsItsOwnCardUpsideDown() {
        newGame();
        Card akki = put(alice, "Akki Lavarunner", ZoneType.Battlefield);
        for (JsonObject seen : bothSeats(akki)) {
            assertFalse(seen.has("whole"), "not flipped yet: " + seen);
            assertFalse(seen.has("flipped"), "not flipped yet: " + seen);
        }
        akki.setState(CardStateName.Flipped, true);
        akki.setFlipped(true);
        for (JsonObject seen : bothSeats(akki)) {
            assertEquals("Tok-Tok, Volcano Born", seen.get("name").getAsString(), seen + "");
            assertEquals("Akki Lavarunner", seen.get("whole").getAsString(), seen + "");
            assertTrue(seen.get("flipped").getAsBoolean(), seen + "");
        }
    }

    /** F-0230-W4 -- a transformed back face is a face of its own: never its front's picture. */
    @Test
    void aTransformedBackFaceIsNotAHalf() {
        newGame();
        Card delver = put(alice, "Delver of Secrets", ZoneType.Battlefield);
        delver.setState(CardStateName.Backside, true);
        delver.setBackSide(true);
        for (JsonObject seen : bothSeats(delver)) {
            assertEquals("Insectile Aberration", seen.get("name").getAsString(), seen + "");
            assertFalse(seen.has("whole"), seen + "");
            assertFalse(seen.has("flipped"), seen + "");
        }
    }

    /** F-0230-W5 -- HID-003: a face-down card names no whole card to either seat. */
    @Test
    void aFaceDownCardNamesNoWholeCard() {
        newGame();
        Card giant = put(alice, "Bonecrusher Giant", ZoneType.Battlefield);
        assertTrue(giant.turnFaceDown(true));
        for (JsonObject seen : bothSeats(giant)) {
            assertFalse(seen.has("whole"), seen + "");
            assertFalse(seen.has("flipped"), seen + "");
        }
        assertFalse(ViewerSnapshot.describeFor(giant, bob.getView(), seats).toString().contains("Bonecrusher"));
    }
}
