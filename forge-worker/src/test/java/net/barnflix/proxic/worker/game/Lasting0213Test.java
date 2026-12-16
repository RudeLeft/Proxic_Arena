package net.barnflix.proxic.worker.game;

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
import forge.game.ability.AbilityUtils;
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
import net.barnflix.proxic.worker.ForgeRuntime;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Spec 0213 (Phase 12 Decision 87, Canvas 36 Q4-Q5) -- must block, perpetual
 * changes, a changed text, speed, extra land plays, no maximum hand size and a
 * skipped step, read from Forge's own state with 2.0.16's cards; the card that
 * did it only when the worker saw it resolve (never guessed); perpetual and
 * changed text only for a viewer who may identify the card (HID-003).
 */
class Lasting0213Test {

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
        Match match = new Match(GameHost.matchRules(), regs, "spec 0213");
        game = new Game(regs, GameHost.matchRules(), match);
        alice = game.getPlayers().get(0);
        bob = game.getPlayers().get(1);
        seats = new LinkedHashMap<>();
        seats.put(alice, 1);
        seats.put(bob, 2);
    }

    private Card make(Player owner, String name) {
        PaperCard paper = StaticData.instance().getCommonCards().getCard(name);
        assertNotNull(paper, name + " is not in Forge's cards");
        Card card = CardFactory.getCard(paper, owner, game);
        card.setGameTimestamp(game.getNextTimestamp());
        return card;
    }

    private Card onBattlefield(Player owner, String name) {
        Card card = make(owner, name);
        game.getAction().moveTo(owner.getZone(ZoneType.Battlefield), card, null, null);
        game.getAction().checkStaticAbilities();
        return game.findById(card.getId());
    }

    /** [name]'s spell, its card in the graveyard (where it goes as it resolves: a public zone). */
    private SpellAbility spell(Player owner, String name) {
        Card card = make(owner, name);
        Card there = game.getAction().moveTo(owner.getZone(ZoneType.Graveyard), card, null, null);
        SpellAbility sa = there.getFirstSpellAbility();
        sa.setActivatingPlayer(owner);
        return sa;
    }

    private JsonObject states(Card card) {
        return States.of(card, seats, true);
    }

    private static boolean has(JsonObject o, String key) {
        return o != null && o.has(key);
    }

    private JsonObject player(Player p, String kind) {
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

    /** F-0213-A -- Hunt Down: the Drake must block the Bears, from Hunt Down; public; gone at cleanup. */
    @Test
    void mustBlockFromHuntDown() {
        newGame();
        Card bears = onBattlefield(alice, "Grizzly Bears");
        Card drake = onBattlefield(bob, "Wind Drake");
        assertFalse(has(states(drake), "mustBlock"), "nothing before");
        SpellAbility hunt = spell(alice, "Hunt Down");
        hunt.getTargets().add(bears);
        hunt.getSubAbility().getTargets().add(drake);
        AbilityUtils.resolve(hunt);
        Lasting.resolved(game, hunt);
        JsonObject must = states(drake).getAsJsonObject("mustBlock");
        assertEquals("[\"card:" + bears.getId() + "\"]", must.getAsJsonArray("attackers").toString());
        assertEquals("Hunt Down", must.get("from").getAsString());
        assertFalse(has(states(bears), "mustBlock"), "the attacker carries nothing");
        // Public: the face-down branch sends it too (Hunt Down's targets were announced).
        assertTrue(has(States.of(drake, seats, false), "mustBlock"));
        // Forge clears it at cleanup; nothing stale after.
        drake.onCleanupPhase(alice);
        assertFalse(has(states(drake), "mustBlock"));
    }

    /** F-0213-A -- the card is never guessed: a spell that makes no must-block names nothing. */
    @Test
    void mustBlockSourceNeverGuessed() {
        newGame();
        Card bears = onBattlefield(alice, "Grizzly Bears");
        Card drake = onBattlefield(bob, "Wind Drake");
        drake.addMustBlockCard(game.getNextTimestamp(), bears);
        Lasting.resolved(game, spell(alice, "Lightning Bolt"));
        JsonObject must = states(drake).getAsJsonObject("mustBlock");
        assertEquals(1, must.getAsJsonArray("attackers").size());
        assertFalse(must.has("from"), "Lightning Bolt made no must-block: " + must);
        // A card that moved is a new object: what was recorded for it goes.
        Lasting.of(game).mustBlockFrom.put(drake.getId(), "Hunt Down");
        Lasting.moved(game, drake.getId());
        assertFalse(states(drake).getAsJsonObject("mustBlock").has("from"));
    }

    /** F-0213-A -- "blocks each combat if able" (Spirespine's static, Forge's own test). */
    @Test
    void blocksEachCombat() {
        newGame();
        Card spine = onBattlefield(alice, "Spirespine");
        assertTrue(states(spine).getAsJsonObject("mustBlock").get("each").getAsBoolean());
        Card bears = onBattlefield(alice, "Grizzly Bears");
        assertFalse(has(states(bears), "mustBlock"));
    }

    /** F-0213-B -- Davriel's Withering: perpetually -1/-2, from it; known cards only. */
    @Test
    void perpetualFromDavrielsWithering() {
        newGame();
        Card giant = onBattlefield(bob, "Hill Giant");
        assertFalse(has(states(giant), "perpetual"));
        SpellAbility withering = spell(alice, "Davriel's Withering");
        withering.getTargets().add(giant);
        AbilityUtils.resolve(withering);
        Lasting.resolved(game, withering);
        JsonArray perpetual = states(giant).getAsJsonArray("perpetual");
        assertEquals(1, perpetual.size());
        JsonObject one = perpetual.get(0).getAsJsonObject();
        assertEquals("pt", one.get("kind").getAsString());
        assertEquals(-1, one.get("power").getAsInt());
        assertEquals(-2, one.get("toughness").getAsInt());
        assertEquals("Davriel's Withering", one.get("from").getAsString());
        assertEquals(2, giant.getNetPower());
        assertEquals(1, giant.getNetToughness());
        assertFalse(has(States.of(giant, seats, false), "perpetual"), "known cards only");
        // A later spell that changes nothing perpetually does not take it over.
        Lasting.resolved(game, spell(bob, "Lightning Bolt"));
        assertEquals("Davriel's Withering",
                states(giant).getAsJsonArray("perpetual").get(0).getAsJsonObject().get("from").getAsString());
    }

    /** F-0213-B -- the change's words: keywords a player can read only, types, colours. */
    @Test
    void perpetualKinds() {
        JsonObject kw = Lasting.perpetualOne(new forge.game.card.perpetual.PerpetualKeywords(1L,
                List.of("Flying", "Protection:Card.Red:red"), List.of(), false));
        assertEquals("{\"kind\":\"keywords\",\"add\":[\"Flying\"],\"remove\":[]}", kw.toString());
        JsonObject colours = Lasting.perpetualOne(new forge.game.card.perpetual.PerpetualColors(2L,
                forge.card.ColorSet.fromNames("red"), false));
        assertEquals("{\"kind\":\"colors\",\"colors\":[\"red\"],\"also\":true}", colours.toString());
    }

    /** F-0213-C -- Mind Bend: White became Green on Black Knight, for the rest of the game; known cards only. */
    @Test
    void changedTextFromMindBend() {
        newGame();
        Card knight = onBattlefield(bob, "Black Knight");
        assertFalse(has(states(knight), "changed"));
        knight.addChangedTextColorWord("White", "Green", game.getNextTimestamp(), 0);
        SpellAbility bend = spell(alice, "Mind Bend");
        Lasting.resolved(game, bend);
        JsonObject changed = states(knight).getAsJsonObject("changed");
        assertEquals("[{\"was\":\"White\",\"now\":\"Green\"}]", changed.getAsJsonArray("words").toString());
        assertEquals("Mind Bend", changed.get("from").getAsString());
        assertEquals("game", changed.get("how").getAsString(), "Mind Bend's Duration$ Permanent");
        assertFalse(has(States.of(knight, seats, false), "changed"), "known cards only");
    }

    /** F-0213-C -- a text change no resolving text change made: the words, no card, no how long. */
    @Test
    void changedTextNeverGuessed() {
        newGame();
        Card knight = onBattlefield(bob, "Black Knight");
        knight.addChangedTextColorWord("White", "Blue", game.getNextTimestamp(), 0);
        Lasting.resolved(game, spell(alice, "Lightning Bolt"));
        JsonObject changed = states(knight).getAsJsonObject("changed");
        assertFalse(changed.has("from") || changed.has("how"), changed + "");
        assertEquals("Blue", changed.getAsJsonArray("words").get(0).getAsJsonObject().get("now").getAsString());
    }

    /** F-0213-C -- a text change on a card whose text has no such word (Mind Bend on Wind Drake): nothing to show. */
    @Test
    void changedTextOnlyWordsTheCardSays() {
        newGame();
        Card drake = onBattlefield(bob, "Wind Drake");
        drake.addChangedTextColorWord("Blue", "Red", game.getNextTimestamp(), 0);
        assertFalse(has(states(drake), "changed"), states(drake) + "");
    }

    /** F-0213-D -- speed: absent until a player has some; its number. */
    @Test
    void speed() {
        newGame();
        assertNull(player(alice, "speed"));
        alice.setSpeed(2);
        assertEquals(2, player(alice, "speed").get("n").getAsInt());
        assertNull(player(bob, "speed"));
        assertFalse(player(alice, "speed").has("from"), "speed has no card");
    }

    /** F-0213-E -- Dryad: one more land each turn, from it; Reliquary Tower: no maximum hand size. */
    @Test
    void extraLandAndNoMaxHand() {
        newGame();
        assertNull(player(alice, "extraLand"));
        assertNull(player(alice, "noMaxHand"));
        onBattlefield(alice, "Dryad of the Ilysian Grove");
        JsonObject land = player(alice, "extraLand");
        assertEquals(1, land.get("n").getAsInt());
        assertEquals("Dryad of the Ilysian Grove", land.get("from").getAsString());
        assertEquals("while", land.get("how").getAsString());
        assertNull(player(bob, "extraLand"), "Dryad is its controller's");
        onBattlefield(alice, "Reliquary Tower");
        JsonObject hand = player(alice, "noMaxHand");
        assertEquals("Reliquary Tower", hand.get("from").getAsString());
        assertNull(player(bob, "noMaxHand"));
        // In the plate's order: extra land before no maximum hand size, after speed.
        alice.setSpeed(1);
        JsonArray all = PlayerStates.of(game, alice, seats);
        assertEquals("speed", all.get(0).getAsJsonObject().get("kind").getAsString());
        assertEquals("extraLand", all.get(1).getAsJsonObject().get("kind").getAsString());
        assertEquals("noMaxHand", all.get(2).getAsJsonObject().get("kind").getAsString());
    }

    /** F-0213-F -- Eon Hub: the upkeep skipped this turn, from Eon Hub; taken back if it begins; a new turn clears. */
    @Test
    void skippedStep() {
        newGame();
        Card hub = onBattlefield(alice, "Eon Hub");
        assertNull(Lasting.skipped(game));
        game.getPhaseHandler().devModeSet(PhaseType.UPKEEP, alice, 3);
        Lasting.replaced(game, hub.getReplacementEffects().iterator().next());
        assertEquals("[{\"step\":\"UPKEEP\",\"from\":\"Eon Hub\",\"says\":\"Players skip their upkeep steps.\"}]",
                Lasting.skipped(game).toString());
        // Once only, however often it is asked.
        Lasting.replaced(game, hub.getReplacementEffects().iterator().next());
        assertEquals(1, Lasting.skipped(game).size());
        // The next turn has its own.
        game.getPhaseHandler().devModeSet(PhaseType.DRAW, bob, 4);
        assertNull(Lasting.skipped(game));
        // A step that begins after all was not skipped.
        game.getPhaseHandler().devModeSet(PhaseType.UPKEEP, bob, 4);
        Lasting.replaced(game, hub.getReplacementEffects().iterator().next());
        Lasting.began(game, PhaseType.UPKEEP, 4);
        assertNull(Lasting.skipped(game));
    }

    /** The bytes, measured (Phase 11: new per-snapshot data on change only, and small). */
    @Test
    void theBytesMeasured() {
        newGame();
        Card bears = onBattlefield(alice, "Grizzly Bears");
        Card drake = onBattlefield(bob, "Wind Drake");
        SpellAbility hunt = spell(alice, "Hunt Down");
        hunt.getTargets().add(bears);
        hunt.getSubAbility().getTargets().add(drake);
        AbilityUtils.resolve(hunt);
        Lasting.resolved(game, hunt);
        int must = ("\"mustBlock\":" + states(drake).getAsJsonObject("mustBlock"))
                .getBytes(StandardCharsets.UTF_8).length;
        assertTrue(must < 64, must + " bytes");
        alice.setSpeed(2);
        int speed = PlayerStates.of(game, alice, seats).toString().getBytes(StandardCharsets.UTF_8).length;
        assertEquals(24, speed, PlayerStates.of(game, alice, seats).toString());
    }
}
