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
import forge.card.mana.ManaCost;
import forge.card.mana.ManaCostParser;
import forge.deck.Deck;
import forge.game.Game;
import forge.game.Match;
import forge.game.card.Card;
import forge.game.card.CardFactory;
import forge.game.mana.Mana;
import forge.game.mana.ManaCostBeingPaid;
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
import java.util.Map;

/**
 * Spec 0183 (Phase 12 Decision 54) -- the worker's half of taking back one
 * permanent tapped for mana while paying: the cost goes back to what it was
 * before that mana (F-0183-A), and what can't be taken back says why
 * (F-0183-B). The whole of it, in real games: the Lab's
 * check-mana-take-back.
 */
class Payment0183Test {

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
        Match match = new Match(GameHost.matchRules(), seats, "spec 0183");
        return new Game(seats, GameHost.matchRules(), match);
    }

    private static Card onBattlefield(Game game, Player owner, String name) {
        PaperCard paper = StaticData.instance().getCommonCards().getCard(name);
        assertNotNull(paper, name + " is not in Forge's cards");
        Card card = CardFactory.getCard(paper, owner, game);
        card.setZone(owner.getZone(ZoneType.Battlefield));
        return card;
    }

    private static ManaCostBeingPaid cost(String text) {
        return new ManaCostBeingPaid(new ManaCost(new ManaCostParser(text)));
    }

    /** Pay one mana of [colour] the way Forge's payment does (ManaCostBeingPaid.payMana), recording what it changed. */
    private static ManaPayment.Tapped pay(ManaCostBeingPaid toPay, byte colour, Card card) {
        Map<forge.card.mana.ManaCostShard, Integer> before = ManaPayment.unpaid(toPay);
        Map<String, Integer> xBefore = ManaPayment.xPaid(toPay);
        Player payer = card.getController();
        Mana mana = new Mana(colour, card, card.getManaAbilities().get(0).getManaPart(), payer);
        assertTrue(toPay.payMana(mana, payer.getManaPool()), "the cost took the mana");
        SpellAbility ability = card.getManaAbilities().get(0);
        ManaPayment.Tapped one = new ManaPayment.Tapped(card, ability, new ArrayList<>(), true);
        one.change.putAll(ManaPayment.difference(before, ManaPayment.unpaid(toPay)));
        one.xChange.putAll(ManaPayment.difference(xBefore, ManaPayment.xPaid(toPay)));
        return one;
    }

    /** A land of Alice's, on the battlefield of a new game, to make the mana. */
    private static Card land(String name) {
        Game game = game();
        return onBattlefield(game, game.getPlayers().get(0), name);
    }

    private static void roundTrip(String text, byte colour) {
        ManaCostBeingPaid toPay = cost(text);
        String was = toPay.toString();
        Map<forge.card.mana.ManaCostShard, Integer> shards = ManaPayment.unpaid(toPay);
        ManaPayment.Tapped one = pay(toPay, colour, land("Mountain"));
        assertFalse(was.equals(toPay.toString()), text + ": the mana paid something");
        ManaPayment.undoChange(toPay, one);
        assertEquals(was, toPay.toString(), text + ": owed again as before");
        assertEquals(shards, ManaPayment.unpaid(toPay), text + ": the same symbols");
    }

    /** F-0183-A -- the cost after a take-back is the cost before that mana, symbol for symbol. */
    @Test
    void aTakeBackOwesWhatThatManaPaid() {
        roundTrip("1 R", MagicColor.RED);           // a basic land's red on {R}
        roundTrip("2", MagicColor.RED);             // on generic
        roundTrip("R/G G", MagicColor.RED);         // hybrid paid with one of its colors
        roundTrip("2/R G", MagicColor.GREEN);       // {2/R} with green: one generic left, taken away again
        roundTrip("B/P 1", MagicColor.BLACK);       // phyrexian paid with black
        roundTrip("W U", MagicColor.WHITE);         // a two-color land's white
    }

    /** F-0183-A -- X: what X was paid with goes back too. */
    @Test
    void xGivesBackItsColor() {
        ManaCostBeingPaid toPay = cost("X R");
        toPay.setXManaCostPaid(2, null);
        String was = toPay.toString();
        Card mountain = land("Mountain");
        ManaPayment.Tapped one = pay(toPay, MagicColor.RED, mountain);
        ManaPayment.Tapped two = pay(toPay, MagicColor.RED, mountain);
        assertFalse(was.equals(toPay.toString()));
        ManaPayment.undoChange(toPay, two);
        ManaPayment.undoChange(toPay, one);
        assertEquals(was, toPay.toString());
        Map<String, Integer> x = toPay.getXManaCostPaidByColor();
        assertTrue(x == null || x.isEmpty(), "nothing counted as paid for X: " + x);
    }

    /** F-0183-B -- a Lotus Petal (sacrificed for its mana) can't be taken back, and says why. */
    @Test
    void sacrificedManaCantComeBack() {
        Game game = game();
        Player alice = game.getPlayers().get(0);
        Card petal = onBattlefield(game, alice, "Lotus Petal");
        SpellAbility ability = petal.getManaAbilities().get(0);
        ability.setActivatingPlayer(alice);
        ManaPayment.Tapped one = new ManaPayment.Tapped(petal, ability, new ArrayList<>(), true);
        SpellAbility spell = onBattlefield(game, alice, "Shock").getFirstSpellAbility();
        assertEquals(ManaPayment.NOT_UNDOABLE, ManaPayment.whyNotBack(one, cost("R"), spell));
    }

    /** F-0183-B -- a Shivan Reef's red (it deals 1 damage too): Forge would undo the mana, not the damage. */
    @Test
    void aPainLandsColorCantComeBack() {
        Game game = game();
        Player alice = game.getPlayers().get(0);
        Card reef = onBattlefield(game, alice, "Shivan Reef");
        SpellAbility red = reef.getManaAbilities().stream().filter(a -> a.getSubAbility() != null).findFirst()
                .orElseThrow();
        red.setActivatingPlayer(alice);
        ManaPayment.Tapped one = new ManaPayment.Tapped(reef, red, new ArrayList<>(), true);
        SpellAbility spell = onBattlefield(game, alice, "Shock").getFirstSpellAbility();
        assertEquals(ManaPayment.NOT_UNDOABLE, ManaPayment.whyNotBack(one, cost("R"), spell));
    }

    /** F-0183-B -- a Mountain can; not when Forge said no at the tap, nor when its mana went elsewhere. */
    @Test
    void aMountainCanUnlessItsManaMoved() {
        Game game = game();
        Player alice = game.getPlayers().get(0);
        Card mountain = onBattlefield(game, alice, "Mountain");
        SpellAbility ability = mountain.getManaAbilities().get(0);
        ability.setActivatingPlayer(alice);
        SpellAbility spell = onBattlefield(game, alice, "Shock").getFirstSpellAbility();

        ManaPayment.Tapped clean = new ManaPayment.Tapped(mountain, ability, new ArrayList<>(), true);
        assertNull(ManaPayment.whyNotBack(clean, cost("R"), spell), "a Mountain tapped for this is taken back");

        ManaPayment.Tapped triggered = new ManaPayment.Tapped(mountain, ability, new ArrayList<>(), false);
        assertEquals(ManaPayment.NOT_UNDOABLE, ManaPayment.whyNotBack(triggered, cost("R"), spell));

        Mana red = new Mana(MagicColor.RED, mountain, ability.getManaPart(), alice);
        ManaPayment.Tapped spent = new ManaPayment.Tapped(mountain, ability, new ArrayList<>(List.of(red)), true);
        assertEquals(ManaPayment.MANA_USED, ManaPayment.whyNotBack(spent, cost("R"), spell),
                "its red is neither in this payment nor in the pool");
        alice.getManaPool().addMana(red);
        assertNull(ManaPayment.whyNotBack(spent, cost("R"), spell), "its red still floats: it can be taken back");
    }

    /** F-0183-B -- {2/R} paid with green, then its generic paid by another land: that part is finished. */
    @Test
    void aPartOtherManaFinishedStays() {
        Game game = game();
        Player alice = game.getPlayers().get(0);
        Card forest = onBattlefield(game, alice, "Forest");
        SpellAbility spell = onBattlefield(game, alice, "Shock").getFirstSpellAbility();
        ManaCostBeingPaid toPay = cost("2/R");
        ManaPayment.Tapped green = pay(toPay, MagicColor.GREEN, forest);
        green.ability.setActivatingPlayer(alice);
        assertNull(ManaPayment.whyNotBack(green, toPay, spell));
        // Another land pays the generic the green left behind.
        toPay.decreaseGenericMana(1);
        assertTrue(toPay.isPaid());
        assertEquals(ManaPayment.PART_FINISHED, ManaPayment.whyNotBack(green, toPay, spell));
    }

    /** F-0183-B -- the words: no dashes, a reason each, convoke's own. */
    @Test
    void theWords() {
        assertEquals("It was tapped for convoke. Cancel to start over.", ManaPayment.tappedFor("convoke"));
        for (String why : List.of(ManaPayment.NOT_UNDOABLE, ManaPayment.PAID_WITH_MANA, ManaPayment.MANA_USED,
                ManaPayment.PART_FINISHED, ManaPayment.X_COUNTED, ManaPayment.TAPPED_BEFORE)) {
            assertFalse(why.contains("--") || why.contains("—") || why.contains("colour"), why);
            assertTrue(why.endsWith("."), why);
        }
    }

    /** F-0183-C -- the TAP sign on what can be taken back; a click on it is "unpick:card:N". */
    @Test
    void theSignAndItsAnswer() {
        JsonObject picking = CostPicks.picking(CostPicks.MANA, Map.of("card:7", "Mountain"));
        assertEquals("TAP", picking.get("word").getAsString());
        assertEquals("tap", picking.get("tone").getAsString());
        assertFalse(picking.has("lean"), "a land tapped for mana is tapped already: no lean");
        assertEquals("unpick:card:7",
                picking.getAsJsonArray("picked").get(0).getAsJsonObject().get("actionId").getAsString());
        assertEquals(List.of("mana:card:3", "unpick:card:7"), CostPicks.answers(List.of("mana:card:3"), List.of("card:7")));
    }
}
