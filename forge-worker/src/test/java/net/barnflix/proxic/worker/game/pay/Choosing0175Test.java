package net.barnflix.proxic.worker.game.pay;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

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
import forge.game.trigger.Trigger;
import forge.game.trigger.WrappedAbility;
import forge.item.PaperCard;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.ForgeRuntime;
import net.barnflix.proxic.worker.game.run.GameHost;
import net.barnflix.proxic.worker.game.ask.MatchController;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Spec 0175 (Phase 12 Standard 4, Decisions 36, 37) -- the worker's half of
 * the choosing rules: several picks wait for Done at the count, the picking
 * says how many are needed, and a trigger that must happen offers no Cancel
 * (F-0175-C, F-0175-D). The game itself: scripts/check-pay-picks.py,
 * check-numbers.py and the browser's match-choosing spec.
 */
class Choosing0175Test {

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

    private static Game game() {
        List<RegisteredPlayer> seats = List.of(
                new RegisteredPlayer(new Deck()).setPlayer(new TestSeat("Alice")),
                new RegisteredPlayer(new Deck()).setPlayer(new TestSeat("Bob")));
        Match match = new Match(GameHost.matchRules(), seats, "spec 0175");
        return new Game(seats, GameHost.matchRules(), match);
    }

    private static Card card(Game game, Player owner, String name) {
        PaperCard paper = StaticData.instance().getCommonCards().getCard(name);
        assertNotNull(paper, name + " is not in Forge's cards");
        return CardFactory.getCard(paper, owner, game);
    }

    /**
     * A card's first trigger as Forge puts it on the stack (TriggerHandler
     * runSingleTriggerInternal): its ability copied, tied to the trigger,
     * "may" when the trigger names an OptionalDecider, then wrapped.
     */
    private static WrappedAbility triggered(Card host, Player controller) {
        Trigger trigger = host.getTriggers().iterator().next();
        SpellAbility sa = trigger.ensureAbility().copy(host, controller, false, true);
        sa.setTrigger(trigger);
        if (trigger.hasParam("OptionalDecider")) {
            sa.setOptionalTrigger(true);
        }
        return new WrappedAbility(trigger, sa, sa.isOptionalTrigger() ? controller : null);
    }

    /** F-0175-D (Decision 37, Gate 6 I-5) -- no Cancel on a trigger that must happen; a "may" and a spell keep theirs. */
    @Test
    void cancelOnlyWhereBackingOutIsLegal() {
        Game game = game();
        Player alice = game.getPlayers().get(0);
        WrappedAbility kavu = triggered(card(game, alice, "Flametongue Kavu"), alice);
        assertTrue(kavu.isTrigger());
        assertFalse(MatchController.targetsCancellable(kavu), "Flametongue Kavu's trigger must happen");
        assertFalse(MatchController.optionalTrigger(kavu));

        WrappedAbility boggart = triggered(card(game, alice, "Boggart Shenanigans"), alice);
        // Spec 0176 (Decision 53): a may's targets are chosen, its "no" asked when it resolves.
        assertFalse(MatchController.targetsCancellable(boggart), "Boggart Shenanigans' trigger: no no at its targets");
        assertTrue(MatchController.optionalTrigger(boggart));

        SpellAbility shock = card(game, alice, "Shock").getFirstSpellAbility();
        assertTrue(MatchController.targetsCancellable(shock), "a spell you started can be cancelled");
        assertFalse(MatchController.optionalTrigger(shock), "a spell is never a may trigger");
        assertTrue(MatchController.targetsCancellable(null));
    }

    /** F-0175-C (Decision 37) -- several picks wait for Done at the count; one pick is its click. */
    @Test
    void severalPicksWaitForDoneAtTheCount() {
        // One pick needed: the click answers.
        assertFalse(CostPicks.waitsForDone(1, 1, true));
        // Several, the count reached: Done.
        assertTrue(CostPicks.waitsForDone(2, 2, true));
        // "Up to three", nothing more to choose after one: Done too.
        assertTrue(CostPicks.waitsForDone(3, 1, true));
        // Not yet at the count: another pick is asked, not Done.
        assertFalse(CostPicks.waitsForDone(3, 1, false));
        // Nothing chosen: nothing to send (the question's own pass or cancel).
        assertFalse(CostPicks.waitsForDone(2, 0, true));
        assertEquals("picks:done", CostPicks.DONE);
    }

    /** F-0175-B (Decision 36) -- the picking says how many are needed ("1 of 2" in the window). */
    @Test
    void thePickingSaysHowManyAreNeeded() {
        Game game = game();
        Player alice = game.getPlayers().get(0);
        Card elf = card(game, alice, "Llanowar Elves");
        JsonObject out = CostPicks.picking(CostPicks.TAP, List.of(elf), alice.getView(), 2, 2);
        assertEquals(2, out.get("least").getAsInt());
        assertEquals(2, out.get("most").getAsInt());
        assertEquals("card:" + elf.getId(),
                out.getAsJsonArray("picked").get(0).getAsJsonObject().get("objectId").getAsString());
        // Without the count, as before (spec 0070's windows that say none).
        assertFalse(CostPicks.picking(CostPicks.TAP, Map.of()).has("most"));
        assertEquals(0, CostPicks.counted(new JsonObject(), -1, 0).get("least").getAsInt());
    }
}
