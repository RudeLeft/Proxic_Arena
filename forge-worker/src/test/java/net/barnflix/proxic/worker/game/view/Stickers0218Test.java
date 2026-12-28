package net.barnflix.proxic.worker.game.view;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import forge.LobbyPlayer;
import forge.StaticData;
import forge.deck.Deck;
import forge.game.Game;
import forge.game.Match;
import forge.game.card.Card;
import forge.game.card.CardFactory;
import forge.game.card.CounterEnumType;
import forge.game.card.sticker.AppliedSticker;
import forge.game.card.sticker.Sticker;
import forge.game.card.sticker.StickerKind;
import forge.game.card.sticker.StickerSheet;
import forge.game.player.IGameEntitiesFactory;
import forge.game.player.Player;
import forge.game.player.PlayerController;
import forge.game.player.RegisteredPlayer;
import forge.game.zone.ZoneType;
import forge.item.PaperCard;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.ForgeRuntime;
import net.barnflix.proxic.worker.game.report.ActionReports;
import net.barnflix.proxic.worker.game.run.GameHost;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Spec 0218 (Phase 12 Decision 92) -- Unfinity's stickers as the worker sends
 * them, read from the engine's own records with forge-2.0.16's sheets: a
 * player's sheets with each sticker's used state (public, both seats); the
 * sticker window's answers, used stickers and the engine's reasons for the
 * rest; a stickered card's stickers, printed name and the size and ability
 * lines naming the sticker; nothing said about a face-down card to the other
 * player (HID-003); the other player's report words.
 */
class Stickers0218Test {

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
        Match match = new Match(GameHost.matchRules(), regs, "spec 0218");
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

    /** A sticker sheet in [owner]'s StickerSheets zone, as the engine deals one (Player's game start). */
    private Card sheet(Player owner, String name) {
        PaperCard paper = StaticData.instance().getVariantCards().getCard(name);
        if (paper == null) {
            paper = StaticData.instance().getCommonCards().getCard(name);
        }
        assertNotNull(paper, name + " is not a sheet in Forge's cards");
        Card card = CardFactory.getCard(paper, owner, game);
        owner.getZone(ZoneType.StickerSheets).add(card);
        return card;
    }

    private static Sticker of(Card sheet, StickerKind kind, int n) {
        return StickerSheet.getStickers(sheet).stream().filter(s -> s.getKind() == kind).skip(n).findFirst()
                .orElseThrow();
    }

    private Card put(Card target, Sticker sticker, int position) {
        target.addSticker(new AppliedSticker(sticker, game.getNextTimestamp(), position));
        return target;
    }

    /** F-0218-C -- the sheets: three, ten stickers each, used once on a card its owner owns; public. */
    @Test
    void sheetsAreSentWithEachStickersUsedState() {
        newGame();
        assertNull(Stickers.sheets(alice), "no sheets, no field (a deck with no sticker card)");
        Card minotaur = sheet(alice, "Ancestral Hot Dog Minotaur");
        sheet(alice, "Spooky Clown Mox");
        sheet(alice, "Weird Angel Flame");
        JsonArray sheets = Stickers.sheets(alice);
        assertEquals(3, sheets.size());
        JsonObject first = sheets.get(0).getAsJsonObject();
        assertEquals("Ancestral Hot Dog Minotaur", first.get("name").getAsString());
        JsonArray stickers = first.getAsJsonArray("stickers");
        assertEquals(10, stickers.size());
        assertEquals(List.of("name", "name", "name", "art", "art", "art", "ability", "ability", "pt", "pt"),
                kinds(stickers).stream().sorted(Stickers0218Test::byPaper).toList());
        assertFalse(stickers.toString().contains("\"used\""), "nothing used yet");
        Card goblin = onBattlefield(alice, "_____ Goblin");
        put(goblin, of(minotaur, StickerKind.NAME, 2), 0);
        JsonArray after = Stickers.sheets(alice).get(0).getAsJsonObject().getAsJsonArray("stickers");
        long used = after.asList().stream().filter(e -> e.getAsJsonObject().has("used")).count();
        assertEquals(1, used, "the one on _____ Goblin is used: " + after);
        // On a card Bob owns it would not be Alice's to count (CR 123.3c reads the owner's own cards).
        assertNull(Stickers.sheets(bob));
    }

    private static int byPaper(String a, String b) {
        List<String> order = List.of("name", "art", "ability", "pt");
        return Integer.compare(order.indexOf(a), order.indexOf(b));
    }

    private static List<String> kinds(JsonArray stickers) {
        List<String> out = new ArrayList<>();
        stickers.forEach(e -> out.add(e.getAsJsonObject().get("kind").getAsString()));
        return out;
    }

    /**
     * F-0218-D -- the window: the engine's options are answers in its order,
     * a used sticker says so, and the rest carry the engine's reason (too
     * dear, the wrong kind, over the card's ticket limit). Never the page's
     * own sum: each reason is read from the PutSticker ability's parameters.
     */
    @Test
    void theWindowMarksAnswersUsedAndWhyNot() {
        newGame();
        Card minotaur = sheet(alice, "Ancestral Hot Dog Minotaur");
        Card goblin = onBattlefield(alice, "_____ Goblin");
        Card bears = onBattlefield(alice, "Grizzly Bears");
        put(bears, of(minotaur, StickerKind.NAME, 0), 0);
        alice.setCounters(CounterEnumType.TICKET, 3);
        forge.game.spellability.SpellAbility any = new forge.game.spellability.SpellAbility.EmptySa(goblin, alice);
        List<Sticker> offered = forge.game.ability.effects.PutStickerEffect.availableStickers(any, alice);
        JsonObject window = Stickers.window(alice, offered, goblin, null);
        assertEquals("card:" + goblin.getId(), window.get("target").getAsString());
        assertEquals(3, window.get("tickets").getAsInt());
        JsonArray stickers = window.getAsJsonArray("sheets").get(0).getAsJsonObject().getAsJsonArray("stickers");
        int answers = 0;
        for (JsonElement e : stickers) {
            JsonObject st = e.getAsJsonObject();
            int cost = st.has("tickets") ? st.get("tickets").getAsInt() : 0;
            if (st.has("option")) {
                answers++;
                assertTrue(cost <= 3, "an answer the player can afford: " + st);
                int i = Integer.parseInt(st.get("option").getAsString().substring("chooseSticker:".length()));
                assertEquals(Stickers.identity(offered.get(i)).split("/")[1], st.get("slot").getAsString(),
                        "the answer is that sticker's own option (PROTO-001)");
            } else if (st.has("used")) {
                assertEquals("name", st.get("kind").getAsString());
            } else {
                assertTrue(cost > 3, "only a sticker too dear is dimmed here: " + st);
                assertEquals("Needs " + cost + " tickets. You have 3.", st.get("why").getAsString());
            }
        }
        assertEquals(offered.size(), answers);
        // The wrong kind and the card's own ticket limit, from its parameters (pure).
        Sticker pt = of(minotaur, StickerKind.PT, 0);
        assertEquals("_____ Goblin puts only a name sticker.",
                Stickers.whyNot(pt, StickerKind.NAME, 9, false, null, "_____ Goblin"));
        assertEquals("Pin Collection allows a ticket cost of 1 or less.",
                Stickers.whyNot(of(minotaur, StickerKind.ABILITY, 0), StickerKind.ABILITY, 0, true, 1,
                        "Pin Collection"));
        assertEquals("Lineprancers puts only a size sticker.",
                Stickers.whyNot(of(minotaur, StickerKind.ART, 0), StickerKind.PT, 9, false, null, "Lineprancers"));
    }

    /**
     * F-0218-E -- a stickered card: its stickers (oldest first, with their
     * sheet), its printed name under the new one, the size sticker as the
     * "set" power and toughness and the ability sticker's keyword, each
     * naming the sticker as its source.
     */
    @Test
    void aStickeredCardNamesItsStickers() {
        newGame();
        Card minotaur = sheet(alice, "Ancestral Hot Dog Minotaur");
        Card goblin = onBattlefield(alice, "_____ Goblin");
        Sticker word = StickerSheet.getStickers(minotaur).stream()
                .filter(s -> s.getKind() == StickerKind.NAME && "Minotaur".equals(s.getWord())).findFirst()
                .orElseThrow();
        put(goblin, word, 0);
        assertEquals("Minotaur Goblin", goblin.getName(), "the engine renames it");
        Sticker size = of(minotaur, StickerKind.PT, 0);
        put(goblin, size, 0);
        Sticker ability = StickerSheet.getStickers(minotaur).stream()
                .filter(s -> s.getKind() == StickerKind.ABILITY && s.getKeywords() != null).findFirst()
                .orElseThrow();
        put(goblin, ability, 0);
        game.getAction().checkStateEffects(true);
        JsonObject mine = ViewerSnapshot.describeShown(goblin, alice.getView(), seats);
        assertEquals("Minotaur Goblin", mine.get("name").getAsString());
        assertEquals("_____ Goblin", mine.get("printedName").getAsString());
        JsonArray on = mine.getAsJsonObject("states").getAsJsonArray("stickers");
        assertEquals(List.of("name", "pt", "ability"), kinds(on));
        assertEquals("Minotaur", on.get(0).getAsJsonObject().get("word").getAsString());
        assertEquals("Ancestral Hot Dog Minotaur", on.get(1).getAsJsonObject().get("sheet").getAsString());
        JsonObject pt = Marks.pt(goblin, null);
        JsonObject set = pt.getAsJsonObject("set");
        assertEquals(size.getPower(), set.get("power").getAsInt());
        assertEquals(size.getToughness(), set.get("toughness").getAsInt());
        assertTrue(set.get("sticker").getAsBoolean());
        assertEquals("a sticker (Ancestral Hot Dog Minotaur)", set.get("from").getAsString());
        boolean named = false;
        for (JsonElement e : pt.has("pumps") ? pt.getAsJsonArray("pumps") : new JsonArray()) {
            named |= e.getAsJsonObject().has("sticker")
                    && "a sticker (Ancestral Hot Dog Minotaur)".equals(e.getAsJsonObject().get("from").getAsString());
        }
        assertTrue(named, "the ability sticker's keyword names the sticker: " + pt);
        // Both seats: stickers are public on a face-up permanent (CR 123.3).
        JsonObject theirs = ViewerSnapshot.describeShown(goblin, bob.getView(), seats);
        assertEquals(on, theirs.getAsJsonObject("states").getAsJsonArray("stickers"));
    }

    /** F-0218-F (HID-003) -- a face-down stickered card: its owner sees its stickers, the other player nothing. */
    @Test
    void aFaceDownStickeredCardSaysNothingToTheOtherPlayer() {
        newGame();
        Card minotaur = sheet(alice, "Ancestral Hot Dog Minotaur");
        Card goblin = onBattlefield(alice, "_____ Goblin");
        put(goblin, StickerSheet.getStickers(minotaur).stream()
                .filter(s -> s.getKind() == StickerKind.NAME && "Minotaur".equals(s.getWord())).findFirst()
                .orElseThrow(), 0);
        assertTrue(goblin.turnFaceDown(true));
        JsonObject theirs = ViewerSnapshot.describeShown(goblin, bob.getView(), seats);
        String json = theirs.toString();
        assertFalse(json.contains("Minotaur") || json.contains("Goblin") || json.contains("sticker"),
                "Bob is told nothing about it: " + json);
        JsonObject mine = ViewerSnapshot.describeShown(goblin, alice.getView(), seats);
        assertTrue(mine.toString().contains("Goblin"), "Alice may look at her own (CR 708.5): " + mine);
    }

    /**
     * F-0218-G2 -- the report goes to the other player alone (no window for
     * the one who put it on), with the card's picture, never its own id; a
     * face-down permanent is never named in it (HID-001).
     */
    @Test
    void theReportIsTheOtherPlayers() {
        newGame();
        ActionReports reports = new ActionReports(game, new java.util.concurrent.atomic.AtomicLong());
        Card aerialephant = onBattlefield(alice, "Aerialephant");
        reports.stickerPut(alice, aerialephant, "Alice put a size sticker on Aerialephant. It's now 5/4.");
        java.util.function.Function<Card, JsonObject> shown = c -> {
            JsonObject o = new JsonObject();
            o.addProperty("name", c.getName());
            o.addProperty("known", true);
            return o;
        };
        JsonObject forBob = reports.reportReader.reportFor(bob, id -> true, shown, p -> p == alice ? 1 : 2);
        JsonObject forAlice = reports.reportReader.reportFor(alice, id -> true, shown, p -> p == alice ? 1 : 2);
        assertNotNull(forBob, "Bob gets the report");
        assertEquals("Alice put a size sticker on Aerialephant. It's now 5/4.", forBob.get("said").getAsString());
        assertEquals(1, forBob.getAsJsonArray("cards").size(), "with the card's picture");
        assertTrue(forBob.getAsJsonArray("cards").get(0).getAsJsonObject().get("id").getAsString()
                .startsWith("action:"), "never the card's own id");
        assertTrue(forAlice == null || !forAlice.toString().contains("sticker"), "Alice is told nothing: " + forAlice);
        Card hidden = onBattlefield(alice, "Grizzly Bears");
        assertTrue(hidden.turnFaceDown(true));
        reports.stickerPut(alice, hidden, "Alice put an art sticker on a face-down permanent.");
        JsonObject again = reports.reportReader.reportFor(bob, id -> true, c -> new JsonObject(), p -> p == alice ? 1 : 2);
        assertFalse(again.toString().contains("Grizzly"), "never named: " + again);
        // A mutated permanent's cards are other cards' ids: never in a report card (spec 0045).
        JsonObject merged = com.google.gson.JsonParser.parseString(
                "{\"name\":\"Minotaur Gemrazer\",\"merged\":[{\"id\":\"card:3\"}],\"attachedTo\":\"card:9\","
                        + "\"states\":{\"stickers\":[{\"kind\":\"name\",\"word\":\"Minotaur\"}]}}").getAsJsonObject();
        ActionReports.withoutCardIds(merged);
        assertEquals(java.util.Set.of("name", "states"), merged.keySet());
    }

    /** F-0218-G -- the other player's report words (Canvas 39 Q6 A), one per kind, art included. */
    @Test
    void theReportWords() {
        assertEquals("Pat put a size sticker on Aerialephant. It's now 5/4.",
                Stickers.reportWords("Pat", "Aerialephant", StickerKind.PT, null, null, 5, 4, null));
        assertEquals("Pat put a name sticker on _____ Goblin. It's now Minotaur Goblin.",
                Stickers.reportWords("Pat", "_____ Goblin", StickerKind.NAME, "Minotaur", null, 0, 0,
                        "Minotaur Goblin"));
        assertEquals("Pat put an ability sticker on Aerialephant. It now has flying.",
                Stickers.reportWords("Pat", "Aerialephant", StickerKind.ABILITY, null, "Flying", 0, 0, null));
        assertEquals("Pat put an art sticker on Aerialephant.",
                Stickers.reportWords("Pat", "Aerialephant", StickerKind.ART, null, null, 0, 0, null));
        assertEquals("\"Whenever this creature attacks, draw a card\"",
                Stickers.abilityWords("Whenever this creature attacks, draw a card."));
        assertFalse(Stickers.reportWords("Pat", "X", StickerKind.PT, null, null, 1, 1, null).toLowerCase()
                .contains("forge"));
    }
}
