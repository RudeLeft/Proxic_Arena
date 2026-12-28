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
import forge.game.cost.CostExile;
import forge.game.mana.Mana;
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
import net.barnflix.proxic.worker.game.ask.GeneratedControllerBase;
import net.barnflix.proxic.worker.game.ask.MatchController;
import net.barnflix.proxic.worker.game.report.ActionReports;
import net.barnflix.proxic.worker.game.report.ReportWords;
import net.barnflix.proxic.worker.game.run.GameHost;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Spec 0208 (Phase 12 Decision 81, safety net A) -- a cost the worker can't
 * pay yet no longer ends the game when it is the player's own spell or
 * ability: the worker answers "not paid" (Forge takes the activation back
 * and refunds its mana, PlaySpellAbility's rollback), the player alone gets
 * the report "Proxic can't do this yet: ...", and the admins still see the
 * loud log line and the REACHED_COSTS record. A cost asked of an effect or a
 * trigger still fails the match loudly (STUB-002): there is nothing to take
 * back there.
 *
 * The cost here is forced the way the Lab and the browser test force it:
 * the test deal's cantPayYet names Royal Herbalist, so its exile-from-library
 * cost goes through the net. The Lab's cost-forms cant-pay-yet plays the
 * whole thing in a real game (lands untapped, nothing exiled, the report to
 * seat 1 only).
 */
class CantPayYet0208Test {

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
        List<RegisteredPlayer> regs = List.of(
                new RegisteredPlayer(new Deck()).setPlayer(aliceSeat),
                new RegisteredPlayer(new Deck()).setPlayer(new TestSeat("Bob")));
        Match match = new Match(GameHost.matchRules(), regs, "spec 0208");
        game = new Game(regs, GameHost.matchRules(), match);
        alice = game.getPlayers().get(0);
        bob = game.getPlayers().get(1);
        host = new GameHost();
        // As the test deal's cantPayYet sets it (LabDeal, behind spec 0098's switch).
        host.labCantPayYet(java.util.Set.of("Royal Herbalist"));
        // A cost that still stops the match reaches the host, as in a real game.
        GeneratedControllerBase.onStubReached(host.gameEnd::failUnsupported);
        alice.setFirstController(new MatchController(game, alice, aliceSeat, host, 1, 1));
    }

    private Card put(String name, ZoneType zone) {
        PaperCard paper = StaticData.instance().getCommonCards().getCard(name);
        assertNotNull(paper, name + " is not in Forge's cards");
        Card card = CardFactory.getCard(paper, alice, game);
        card.setGameTimestamp(game.getNextTimestamp());
        game.getAction().moveTo(alice.getZone(zone), card, null, null);
        return game.findById(card.getId());
    }

    private static SpellAbility exileAbility(Card card) {
        return card.getSpellAbilities().stream()
                .filter(sa -> sa.getPayCosts() != null
                        && sa.getPayCosts().getCostParts().stream().anyMatch(p -> p instanceof CostExile))
                .findFirst().orElseThrow();
    }

    private static CostExile exile(SpellAbility sa) {
        return sa.getPayCosts().getCostParts().stream().filter(CostExile.class::isInstance)
                .map(CostExile.class::cast).findFirst().orElseThrow();
    }

    private static int reached(String kind) {
        synchronized (GeneratedCostDecisionBase.REACHED_COSTS) {
            return GeneratedCostDecisionBase.REACHED_COSTS.getOrDefault(kind, 0);
        }
    }

    /**
     * F-0208-NET-A -- Alice activates Royal Herbalist ({2}, exile the top card
     * of your library) with {W}{W} paid: the cost is not paid (null, so Forge
     * rolls the activation back and refunds the mana), the match is not
     * failed, the record still counts it, and Alice is told -- in game words,
     * with the mana that comes back.
     */
    @Test
    void aPlayersOwnActivationIsTakenBackAndRefunded() {
        newGame();
        Card herbalist = put("Royal Herbalist", ZoneType.Battlefield);
        put("Island", ZoneType.Library);
        SpellAbility sa = exileAbility(herbalist);
        sa.setActivatingPlayer(alice);
        Card plains = put("Plains", ZoneType.Battlefield);
        sa.getPayingMana().add(new Mana(MagicColor.WHITE, plains, null, alice));
        sa.getPayingMana().add(new Mana(MagicColor.WHITE, plains, null, alice));
        String kind = "CostExile (a test deal's cantPayYet)";
        int before = reached(kind);

        MatchCostDecision costs = new MatchCostDecision(alice, false, sa, herbalist, host, 1, 1);
        assertNull(costs.visit(exile(sa)), "not paid: Forge takes the activation back and refunds it");
        assertNull(host.failure(), "the match goes on (before spec 0208 it failed here)");
        assertNull(host.gate().pending(), "nothing is asked");
        assertEquals(before + 1, reached(kind), "admins still see it in the record");
        GameHost.TakenBack t = host.lastTakenBack();
        assertNotNull(t, "the player is told");
        assertEquals(alice, t.player(), "Alice, who activated it -- nobody else");
        assertEquals(herbalist, t.source());
        assertEquals("Proxic can't do this yet: exile the top card of your library. Nothing happened, "
                + "and your {W}{W} is back.", t.said());
        assertEquals("Proxic can't do this yet: exile the top card of your library. Nothing happened.",
                ReportWords.cantPayYetWords("exile the top card of your library", ""));
        assertFalse(t.said().toLowerCase(java.util.Locale.ROOT).contains("forge"), "no engine name in player text");
    }

    /**
     * F-0208-NET-B -- the same cost asked of an effect (isEffect) still fails
     * loudly: there is no activation to take back, so guessing would play a
     * different game (STUB-002). Nobody is told; the match is failed.
     */
    @Test
    void anEffectsCostStillFailsLoudly() {
        newGame();
        Card herbalist = put("Royal Herbalist", ZoneType.Battlefield);
        SpellAbility sa = exileAbility(herbalist);
        sa.setActivatingPlayer(alice);
        MatchCostDecision costs = new MatchCostDecision(alice, true, sa, herbalist, host, 1, 1);
        org.junit.jupiter.api.Assertions.assertThrows(UnsupportedOperationException.class,
                () -> costs.visit(exile(sa)), "refused loudly, as before spec 0208");
        assertNotNull(host.failure(), "an effect's unpayable cost fails the match");
        assertNull(host.lastTakenBack(), "and is not reported to a player as taken back");
    }

    /**
     * F-0208-NET-C -- who gets the net: the player's own spell or activation
     * only. A trigger, an effect, or an ability someone else activated does not.
     */
    @Test
    void onlyThePlayersOwnSpellOrActivationIsTakenBack() {
        newGame();
        Card herbalist = put("Royal Herbalist", ZoneType.Battlefield);
        SpellAbility sa = exileAbility(herbalist);
        sa.setActivatingPlayer(alice);
        assertTrue(MatchCostDecision.takesBack(sa, alice, false));
        assertFalse(MatchCostDecision.takesBack(sa, alice, true), "an effect");
        assertFalse(MatchCostDecision.takesBack(sa, bob, false), "someone else's activation");
        assertFalse(MatchCostDecision.takesBack(null, alice, false), "no ability");
        sa.setTrigger(new forge.game.trigger.TriggerAlways(java.util.Map.of(), herbalist, true));
        assertFalse(MatchCostDecision.takesBack(sa, alice, false), "a trigger");
    }

    /** The report kind is personal: a CANT_PAY_YET report tells no one else (sentence, not tells). */
    @Test
    void theReportIsPersonal() {
        newGame();
        ActionReports reports = new ActionReports(game, new AtomicLong());
        Card herbalist = put("Royal Herbalist", ZoneType.Battlefield);
        reports.cantPayYet(alice, herbalist, "Proxic can't do this yet: x. Nothing happened.");
        JsonObject forAlice = reports.reportReader.reportFor(alice, id -> true, c -> new JsonObject(), p -> p == alice ? 1 : 2);
        JsonObject forBob = reports.reportReader.reportFor(bob, id -> true, c -> new JsonObject(), p -> p == alice ? 1 : 2);
        assertNotNull(forAlice, "Alice gets the report");
        assertTrue(forAlice.toString().contains("can't do this yet"), forAlice.toString());
        assertTrue(forBob == null || !forBob.toString().contains("can't do this yet"),
                "Bob is told nothing: " + forBob);
    }
}
