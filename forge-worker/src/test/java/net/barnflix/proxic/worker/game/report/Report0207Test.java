package net.barnflix.proxic.worker.game.report;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import forge.LobbyPlayer;
import forge.StaticData;
import forge.deck.Deck;
import forge.game.Game;
import forge.game.Match;
import forge.game.card.Card;
import forge.game.card.CardCollection;
import forge.game.card.CardFactory;
import forge.game.event.GameEventTurnBegan;
import forge.game.player.IGameEntitiesFactory;
import forge.game.player.Player;
import forge.game.player.PlayerController;
import forge.game.player.RegisteredPlayer;
import forge.game.trigger.TriggerType;
import forge.game.zone.ZoneType;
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

/**
 * Spec 0207 (Phase 12 Decisions 74 and 76).
 *
 * Decision 74: a trigger's words never carry the engine's note after them
 * ("[Number Attackers: [Raffine, Scheming Seer, Grizzly Bears]]"), cut in the
 * worker where the words are made; and the trigger's cause is never said
 * for a card that moved out of sight (the open point of the research).
 *
 * Decision 76: a card that specialized, flipped or was turned face up is told
 * to the other player as the standard report -- "Skanos, Dragon Vassal
 * specialized into Skanos, White Dragon Vassal.", the chosen colour's plate,
 * no "where it went" -- and the player who did it gets no window.
 */
class Report0207Test {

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

    // ---- Decision 74: the note ---------------------------------------------------------

    private static final String RAFFINE = "Raffine, Scheming Seer (12) - Whenever you attack, target attacking"
            + " creature connives X, where X is the number of attacking creatures."
            + " [Number Attackers: [Raffine, Scheming Seer (12), Grizzly Bears (14)]]";

    /** F-0207-A -- the note goes, a list inside it too; the card's own words stay. */
    @Test
    void theEnginesNoteIsCutWhereTheWordsAreMade() {
        String words = PlainWords.stackDescription(PlainWords.stackText(RAFFINE), "Raffine, Scheming Seer");
        assertEquals("Whenever you attack, target attacking creature connives X, where X is the number of"
                + " attacking creatures.", words);
        assertEquals("Extort (Whenever you cast a spell, you may pay {W/B}.)",
                PlainWords.withoutNote("Extort (Whenever you cast a spell, you may pay {W/B}.)"
                        + " [Card: Battlegrowth, Activator: Alice, SpellAbility: Put a +1/+1 counter on target"
                        + " creature.]"));
        assertEquals("When Goblin Arsonist dies, it deals 1 damage to any target.",
                PlainWords.withoutNote("When Goblin Arsonist dies, it deals 1 damage to any target."
                        + " [Zone Changer: Goblin Arsonist (65)]"));
        // A room's label is still folded into its words first (spec 0113, W1-197).
        assertEquals("Lost Well: Scry 2.", PlainWords.stackDescription("Lost Well — Scry 2. [Room: Lost Well]", null));
    }

    /** F-0207-A -- a card's own brackets are its words, never a note. */
    @Test
    void aCardsOwnBracketsStay() {
        for (String own : List.of("Hazmat Suit (Used) enters the battlefield.", "[+1]: Draw a card.",
                "Search for a card named [Hidden Name]", "Gain 3 life. [x]", "Ends in [3]")) {
            assertEquals(own, PlainWords.withoutNote(own));
        }
        assertNull(PlainWords.withoutNote(null));
    }

    // ---- Decision 74's open point: a hidden card is never named as the cause ------------

    private Game game;
    private Player alice;
    private Player bob;
    private GameHost host;
    private Causes causes;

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

    private void newGame() {
        TestSeat aliceSeat = new TestSeat("Alice");
        TestSeat bobSeat = new TestSeat("Bob");
        List<RegisteredPlayer> regs = List.of(
                new RegisteredPlayer(new Deck()).setPlayer(aliceSeat),
                new RegisteredPlayer(new Deck()).setPlayer(bobSeat));
        Match match = new Match(GameHost.matchRules(), regs, "spec 0207");
        game = new Game(regs, GameHost.matchRules(), match);
        alice = game.getPlayers().get(0);
        bob = game.getPlayers().get(1);
        host = new GameHost();
        alice.setFirstController(new MatchController(game, alice, aliceSeat, host, 1, 1));
        bob.setFirstController(new MatchController(game, bob, bobSeat, host, 2, 2));
        // The reveals and reports, as GameHost#start watches a real game, with its seats.
        causes = host.watchCauses(game);
        try {
            java.lang.reflect.Field seats = GameHost.class.getDeclaredField("seatOf");
            seats.setAccessible(true);
            @SuppressWarnings("unchecked")
            java.util.Map<LobbyPlayer, Integer> bySeat = (java.util.Map<LobbyPlayer, Integer>) seats.get(host);
            bySeat.put(aliceSeat, 1);
            bySeat.put(bobSeat, 2);
        } catch (ReflectiveOperationException e) {
            throw new AssertionError(e);
        }
    }

    private Card put(String name, ZoneType zone) {
        PaperCard paper = StaticData.instance().getCommonCards().getCard(name);
        assertNotNull(paper, name + " is not in Forge's cards");
        Card card = CardFactory.getCard(paper, alice, game);
        card.setGameTimestamp(game.getNextTimestamp());
        game.getAction().moveTo(alice.getZone(zone), card, null, null);
        return game.findById(card.getId());
    }

    /**
     * F-0207-B (HID-003, both halves) -- a card drawn or tutored into a hand,
     * or face down, is a hidden move: its trigger's cause names nothing. A
     * card that came from the table, a graveyard or the stack was public.
     */
    @Test
    void aHiddenMoveNamesNoCard() {
        newGame();
        Card drawn = put("Grizzly Bears", ZoneType.Hand);
        assertTrue(causes.hiddenMove(TriggerType.ChangesZone, "Hand", drawn, "Library"),
                "a card from a library into a hand is no one else's to read");
        assertTrue(causes.hiddenMove(TriggerType.ChangesZone, null, drawn, null),
                "nor with no origin given");
        Card bounced = put("Llanowar Elves", ZoneType.Hand);
        assertFalse(causes.hiddenMove(TriggerType.ChangesZone, "Hand", bounced, "Battlefield"),
                "a card bounced from the battlefield was public");
        Card arrived = put("Savannah Lions", ZoneType.Battlefield);
        assertFalse(causes.hiddenMove(TriggerType.ChangesZone, "Battlefield", arrived, "Hand"),
                "a card that entered the battlefield is public");
        Card faceDown = put("Gray Ogre", ZoneType.Exile);
        faceDown.turnFaceDown(true);
        assertTrue(causes.hiddenMove(TriggerType.ChangesZone, "Exile", faceDown, "Hand"),
                "a card exiled face down is hidden");
        assertTrue(causes.hiddenMove(TriggerType.ChangesZoneAll, "Hand", null, null));
        assertTrue(causes.hiddenMove(TriggerType.ChangesZoneAll, null, null, null));
        assertFalse(causes.hiddenMove(TriggerType.ChangesZoneAll, "Graveyard", null, null));
        assertFalse(causes.hiddenMove(TriggerType.Attacks, null, drawn, null), "only a zone change");
    }

    // ---- Decision 76: the report when a card changes in place ----------------------------

    private static JsonObject shown(Card card) {
        JsonObject out = new JsonObject();
        out.addProperty("name", card.getName());
        return out;
    }

    /** As SetStateEffect ends: the changed cards shown to everyone but the player who changed them. */
    private JsonObject[] reportsAfterChange(Card card) {
        game.getAction().reveal(new CardCollection(card), alice, true, "Transformed cards in ");
        // The effect resolved: where each revealed card is now is settled (the old "-> battlefield").
        game.fireEvent(new GameEventTurnBegan(alice.getView(), 2));
        return new JsonObject[] {causes.revealFor(1, Report0207Test::shown), causes.revealFor(2, Report0207Test::shown)};
    }

    /**
     * F-0207-C -- Skanos specializes (white): Bob's report says so, with the
     * new card, the white plate, no tag; Alice, who did it, gets none.
     */
    @Test
    void aSpecializedCardIsTheStandardReportForTheOtherPlayer() {
        newGame();
        Card skanos = put("Skanos, Dragon Vassal", ZoneType.Battlefield);
        assertTrue(skanos.changeCardState("Specialize", "white", null), "the engine's own state change");
        skanos.setSpecialized(true);
        JsonObject[] reports = reportsAfterChange(skanos);
        assertNull(reports[0], "Alice, who specialized it, gets no window: " + reports[0]);
        JsonObject bobs = reports[1];
        assertNotNull(bobs, "Bob is told");
        assertEquals("Skanos, Dragon Vassal specialized into Skanos, White Dragon Vassal.",
                bobs.get("said").getAsString());
        assertEquals(bobs.get("said").getAsString(), bobs.get("title").getAsString(), "never \"Revealed by ...\"");
        assertEquals(1, bobs.get("by").getAsInt(), "Alice's medallion");
        assertEquals("Skanos, Dragon Vassal", bobs.get("source").getAsString());
        assertEquals(1, bobs.getAsJsonArray("cards").size());
        JsonObject card = bobs.getAsJsonArray("cards").get(0).getAsJsonObject();
        assertEquals("Skanos, White Dragon Vassal", card.get("name").getAsString(), "the new card");
        assertFalse(card.has("to"), "nothing moved, so no \"-> battlefield\": " + card);
        assertEquals("[{\"kind\":\"color\",\"color\":\"white\"}]", String.valueOf(bobs.get("marks")),
                "the chosen colour's plate");
    }

    /** F-0207-D -- a flip card: "Bushi Tenderfoot flipped into Kenzo the Hardhearted.", no plate, no tag. */
    @Test
    void aFlippedCardIsTheSameReport() {
        newGame();
        Card bushi = put("Bushi Tenderfoot", ZoneType.Battlefield);
        assertTrue(bushi.changeCardState("Flip", null, null));
        JsonObject[] reports = reportsAfterChange(bushi);
        assertNull(reports[0]);
        assertEquals("Bushi Tenderfoot flipped into Kenzo the Hardhearted.", reports[1].get("said").getAsString());
        assertEquals("Bushi Tenderfoot", reports[1].get("source").getAsString());
        assertFalse(reports[1].has("marks"));
        assertFalse(reports[1].getAsJsonArray("cards").get(0).getAsJsonObject().has("to"));
    }

    /** F-0207-D -- a face-down card turned face up by an effect. */
    @Test
    void aCardTurnedFaceUpIsTheSameReport() {
        newGame();
        Card bears = put("Grizzly Bears", ZoneType.Battlefield);
        assertTrue(bears.turnFaceDown(true));
        assertTrue(bears.turnFaceUp(null));
        JsonObject[] reports = reportsAfterChange(bears);
        assertNull(reports[0]);
        assertEquals("A face-down card was turned face up: Grizzly Bears.", reports[1].get("said").getAsString());
        assertEquals("Grizzly Bears", reports[1].get("source").getAsString());
        assertFalse(reports[1].getAsJsonArray("cards").get(0).getAsJsonObject().has("to"));
    }

    /** Any other reveal is as it was: a card shown from a library keeps its title and its place. */
    @Test
    void anOrdinaryRevealIsUnchanged() {
        newGame();
        Card bears = put("Grizzly Bears", ZoneType.Library);
        game.getAction().reveal(new CardCollection(bears), alice, true, null);
        game.fireEvent(new GameEventTurnBegan(alice.getView(), 2));
        JsonObject bobs = causes.revealFor(2, Report0207Test::shown);
        assertNotNull(bobs);
        assertFalse(bobs.has("said"), "no report sentence: " + bobs);
        assertTrue(bobs.getAsJsonArray("cards").get(0).getAsJsonObject().has("to"), "where it went: " + bobs);
    }
}
