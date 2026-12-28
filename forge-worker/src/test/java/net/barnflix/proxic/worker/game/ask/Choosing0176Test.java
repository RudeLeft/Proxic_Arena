package net.barnflix.proxic.worker.game.ask;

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
import net.barnflix.proxic.worker.game.pay.CostPicks;
import net.barnflix.proxic.worker.game.run.GameHost;
import net.barnflix.proxic.worker.game.run.QuestionFacts;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/**
 * Spec 0176 (Phase 12 Standard 4, Decisions 36, 37, 40 and 53) -- the
 * worker's half: a "may" trigger's target step has no "no" (F-0176-D), the
 * reason a card can't be targeted (F-0176-A), the other one-at-a-time
 * questions held and signed so Done comes at the count (F-0176-F), and what
 * backing out gives back (F-0176-E). The game itself: the Mechanics Lab and
 * the browser's match-clicks spec.
 */
class Choosing0176Test {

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
        Match match = new Match(GameHost.matchRules(), seats, "spec 0176");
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

    private static Card onTable(Game game, Player owner, String name) {
        Card card = card(game, owner, name);
        game.getAction().moveToPlay(card, owner, null, null);
        return game.getCardState(card);
    }

    /** F-0176-D (Decision 53, rule 603.3d) -- no trigger's target step has a "no": a "may" is asked when it resolves. */
    @Test
    void aMayTriggerHasNoNoAtItsTargets() {
        Game game = game();
        Player alice = game.getPlayers().get(0);
        WrappedAbility boggart = triggered(card(game, alice, "Boggart Shenanigans"), alice);
        assertTrue(Targets.optionalTrigger(boggart), "Boggart Shenanigans' trigger is a may");
        assertFalse(Targets.targetsCancellable(boggart), "its targets are chosen, its may asked later");
        WrappedAbility kavu = triggered(card(game, alice, "Flametongue Kavu"), alice);
        assertFalse(Targets.targetsCancellable(kavu));
        SpellAbility shock = card(game, alice, "Shock").getFirstSpellAbility();
        assertTrue(Targets.targetsCancellable(shock), "a spell you started can still be cancelled");
        assertTrue(Targets.targetsCancellable(null));
    }

    /** F-0176-A (Decision 40) -- the game's reason a card on the table can't be its target, by Forge's own facts. */
    @Test
    void theReasonACardCantBeTargeted() {
        Game game = game();
        Player alice = game.getPlayers().get(0);
        Player bob = game.getPlayers().get(1);
        SpellAbility shock = card(game, alice, "Shock").getFirstSpellAbility();
        shock.setActivatingPlayer(alice);
        Card scout = onTable(game, bob, "Gladecover Scout");
        assertEquals("Hexproof: your spells and abilities can't target it.", WhyNot.target(shock, scout, alice));
        Card enchantress = onTable(game, bob, "Argothian Enchantress");
        assertEquals("Shroud: nothing can target it.", WhyNot.target(shock, enchantress, alice));
        SpellAbility blade = card(game, alice, "Doom Blade").getFirstSpellAbility();
        blade.setActivatingPlayer(alice);
        Card knight = onTable(game, bob, "White Knight");
        assertEquals("Protection: Doom Blade can't target it.", WhyNot.target(blade, knight, alice));
        // Nothing stops it: the spell's own restriction (Doom Blade: a nonblack creature).
        Card zombie = onTable(game, bob, "Walking Corpse");
        assertEquals("Doom Blade can't target it.", WhyNot.target(blade, zombie, alice));
        assertEquals("Shock can't target you.", WhyNot.target(shock, alice, alice));
        assertEquals("Shock can't target Bob.", WhyNot.target(shock, bob, alice));
    }

    /** F-0176-F (Decision 37) -- enlist, exert, splice, crank and reveal hold their picks and sign them. */
    @Test
    void theOtherPickingQuestionsAreSigned() {
        assertEquals("ENLIST", CostPicks.ENLIST.word());
        assertEquals("EXERT", CostPicks.EXERT.word());
        assertEquals("reveal", CostPicks.SPLICE.tone());
        assertEquals("CRANK", CostPicks.CRANK.word());
        assertFalse(CostPicks.ENLIST.lean(), "an enlisting attacker is not tapped by the pick");
    }

    /** F-0176-E (Standard 4 item 3) -- with nothing paid, backing out names nothing kept or untapped. */
    @Test
    void nothingPaidNothingToSay() {
        Game game = game();
        Player alice = game.getPlayers().get(0);
        JsonObject about = new JsonObject();
        SpellAbility shock = card(game, alice, "Shock").getFirstSpellAbility();
        QuestionFacts.refundFacts(about, shock, null);
        assertFalse(about.has("untap"));
        assertFalse(about.has("kept"));
        // Another player's question names nothing of the asker's payment.
        QuestionFacts.refundFacts(about, shock, alice.getView());
        assertFalse(about.has("kept"));
        QuestionFacts.refundFacts(about, null, null);
        assertFalse(about.has("untap"));
    }
}
