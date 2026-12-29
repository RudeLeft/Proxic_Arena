package net.barnflix.proxic.worker;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * CARD_POOL lists exactly what Forge resolves (B).
 *
 * The pool is only worth sending if a printing it lists is one this very
 * worker accepts and one it leaves out is refused. So the check asks
 * {@link ForgeRuntime#resolve} — import's own path — rather than restating
 * what Forge should do. Forge's resources are required, never skipped,
 * as {@code UnreachableQuestionsTest} requires them.
 */
class CardPoolTest {

    private static ForgeRuntime runtime;
    private static JsonObject pool;
    private static final Map<String, JsonObject> BY_NAME = new HashMap<>();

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
        runtime = new ForgeRuntime(new File(res.toAbsolutePath().toString()));
        pool = CardPool.describe(runtime);
        for (JsonElement card : pool.getAsJsonArray("cards")) {
            BY_NAME.put(card.getAsJsonObject().get("name").getAsString(), card.getAsJsonObject());
        }
    }

    private static List<String> printings(String name) {
        List<String> found = new ArrayList<>();
        BY_NAME.get(name).getAsJsonArray("printings").forEach(p -> found.add(p.getAsString()));
        return found;
    }

    /**
     * The empty custom-editions folder is gone once Forge has read
     * it: a worker is ended with destroyForcibly(), so
     * deleteOnExit never ran and every game left one in /tmp.
     */
    @Test
    void theCustomEditionsFolderIsNotLeftBehind() {
        File folder = runtime.customEditionsFolder();
        assertNotNull(folder, "Forge was not loaded");
        assertFalse(folder.exists(), "left behind: " + folder);
    }

    /** A sample of every listed printing, asked back by set and number, resolves. */
    @Test
    void everyListedPrintingResolves() {
        int asked = 0;
        int step = 0;
        for (JsonObject card : BY_NAME.values()) {
            for (JsonElement printing : card.getAsJsonArray("printings")) {
                // Every 25th, so the whole pool is crossed in seconds.
                if (step++ % 25 != 0) {
                    continue;
                }
                String[] parts = printing.getAsString().split(" ", 2);
                ForgeRuntime.Resolution answer = runtime.resolve(card.get("name").getAsString(), parts[0], parts[1]);
                assertEquals("RESOLVED", answer.status,
                        card.get("name").getAsString() + " " + printing.getAsString() + ": " + answer.detail);
                asked++;
            }
        }
        assertTrue(asked > 3000, "the sample covered the pool: " + asked);
    }

    /**
     * And a printing it leaves out is refused. Until forge-2.0.15 this was
     * one of the 2026-10-23 refusals, Island MDD 294; forge-2.0.16 added the
     * MDD set and lists it now, so the unlisted printing is one
     * no set has: Island M21 999.
     */
    @Test
    void anUnlistedPrintingIsRefused() {
        assertTrue(printings("Island").contains("MDD 294"), "forge-2.0.16 has MDD");
        assertFalse(printings("Island").contains("M21 999"));
        assertEquals("PRINTING_MISMATCH", runtime.resolve("Island", "M21", "999").status);
        assertTrue(printings("Island").contains("M21 263"));
        assertTrue(printings("Space Beleren").contains("UNF 178"));
    }

    /** However a line writes it, the answer carries the card's own name, which copies are counted by. */
    @Test
    void severalWrittenNamesAreOneCard() {
        for (String written : List.of("Lightning Bolt", "lightning bolt", "Lightning Bolt // a", "Lightning Bolt|M10",
                "Lightning Bolt+")) {
            assertEquals("Lightning Bolt", runtime.resolve(written, null, null).cardName, written);
            assertEquals(Map.of(written, "Lightning Bolt"),
                    runtime.buildDeck(List.of(new ForgeRuntime.DeckRequest(written, null, null, 1))).names);
        }
        assertEquals(runtime.resolve("Reckless Stormseeker", null, null).cardName,
                runtime.resolve("Storm-Charged Slasher", null, null).cardName, "either face");
        assertNull(runtime.resolve("Foo the Unprinted", null, null).cardName);
    }

    /**
     * An unknown card reads "Arena doesn't know this card
     * yet."; no resolver reason names the rules engine.
     */
    @Test
    void resolverWordsNeverSayForge() {
        ForgeRuntime.Resolution unknown = runtime.resolve("Foo the Unprinted", null, null);
        assertEquals("NOT_FOUND", unknown.status);
        assertEquals("Arena doesn't know this card yet.", unknown.detail);
        ForgeRuntime.Resolution other = runtime.resolve("Island", "M21", "999");
        assertEquals("PRINTING_MISMATCH", other.status);
        for (ForgeRuntime.Resolution r : List.of(unknown, other)) {
            assertFalse(r.detail.toLowerCase(java.util.Locale.ROOT).contains("forge"), r.detail);
        }
    }

    /** Set codes are Forge's own lookup -- a second code finds its edition, a Scryfall code alone does not. */
    @Test
    void setCodesAreForgesLookup() {
        JsonObject codes = pool.getAsJsonObject("setCodes");
        assertEquals("CFX", codes.get("CON").getAsString());
        assertEquals("M21", codes.get("M21").getAsString());
        assertNull(codes.get("UGIN"), "Ugin's Fate answers to UGF, not its Scryfall code");
        assertEquals("RESOLVED", runtime.resolve("Hellspark Elemental", "CON", "65").status);
        assertEquals("PRINTING_MISMATCH", runtime.resolve("Ugin, the Spirit Dragon", "UGIN", "1").status);
    }

    /** The playable pool only: Contraptions in, with their deck; planes and schemes out, as import has it. */
    @Test
    void sideDeckCardsAreMarkedAndOtherVariantsLeftOut() {
        boolean contraption = false;
        for (JsonObject card : BY_NAME.values()) {
            JsonElement section = card.get("section");
            if (section != null && "CONTRAPTIONS".equals(section.getAsString())) {
                contraption = true;
            }
        }
        assertTrue(contraption, "Unstable's Contraptions are listed, marked");
        assertNull(BY_NAME.get("Esper"), "a plane is not a card a deck can hold");
        assertEquals("NOT_FOUND", runtime.resolve("Esper", null, null).status);
    }

    /** A face's name is not a card's: Emeritus of Conflict's other face is Lightning Bolt. */
    @Test
    void facesAreListedUnderTheirCard() {
        JsonObject emeritus = BY_NAME.get("Emeritus of Conflict");
        assertNotNull(emeritus);
        JsonArray faces = emeritus.getAsJsonArray("faces");
        assertTrue(faces.toString().contains("Lightning Bolt"));
        assertTrue(printings("Lightning Bolt").contains("M10 146"), "Lightning Bolt keeps its own printings");
    }

    /**
     * Printings come in Forge's own order: the first
     * listed is the edition Forge picks under that preference.
     */
    @Test
    void printingsComeInForgesOrder() {
        for (String name : List.of("Lightning Bolt", "Llanowar Elves", "Counterspell", "Island", "Sol Ring")) {
            forge.item.PaperCard pick = forge.StaticData.instance().getCommonCards()
                    .getCardFromEditions(name, CardPool.ORDER, 1, null);
            assertNotNull(pick, name);
            String first = printings(name).get(0);
            assertEquals(pick.getEdition(), first.substring(0, first.indexOf(' ')),
                    name + ": first listed " + first + ", Forge picks " + pick.getEdition());
        }
    }

    private static Map<String, String> editionTypes() {
        Map<String, String> types = new HashMap<>();
        for (JsonElement edition : pool.getAsJsonArray("editions")) {
            JsonObject one = edition.getAsJsonObject();
            types.put(one.get("code").getAsString(), one.get("type").getAsString());
        }
        return types;
    }

    /**
     * Each edition has the type its own file gives
     * it. Forge was once handed the editions folder a second time as custom
     * editions, and every edition read as a custom set (682 of 682), so
     * 's order had nothing to sort on. Only Forge's own bucket for
     * custom cards, USER, is a custom set.
     */
    @Test
    void editionsHaveTheirOwnType() {
        Map<String, String> types = editionTypes();
        List<String> custom = new ArrayList<>();
        types.forEach((code, type) -> {
            if ("CUSTOM_SET".equals(type)) {
                custom.add(code);
            }
        });
        assertEquals(List.of("USER"), custom, "custom sets");
        assertEquals("CORE", types.get("M10"));
        assertEquals("EXPANSION", types.get("ZEN"));
        assertEquals("REPRINT", types.get("DMR"));
        assertEquals("COLLECTOR_EDITION", types.get("SLZ"));
        assertEquals("PROMO", types.get("PF26"));
    }

    /**
     * (worker half) the cards whose printing changes
     * what they do are marked, and only those: 24 at forge-2.0.15. A
     * printing that only shows another name (Adeline's Godzilla-style
     * flavour name) plays the same and is not marked.
     *
     * Forge-2.0.16 marks 25 -- Costume Shop is new.
     * Costume Shop uses stickers, which play now, so it is in the pool too.
     */
    @Test
    void cardsWhosePrintingMattersAreMarked() {
        List<String> marked = new ArrayList<>();
        for (JsonObject card : BY_NAME.values()) {
            JsonElement flag = card.get("printingMatters");
            if (flag != null && flag.getAsBoolean()) {
                marked.add(card.get("name").getAsString());
            }
        }
        assertEquals(25, marked.size(), "marked: " + marked);
        java.util.Set<String> forgeMarks = new java.util.TreeSet<>();
        for (forge.item.PaperCard card : allPlayableKinds()) {
            if (ForgeRuntime.Resolution.printingMatters(card.getRules())) {
                forgeMarks.add(card.getName());
            }
        }
        assertEquals(25, forgeMarks.size(), "Forge marks: " + forgeMarks);
        assertTrue(forgeMarks.contains("Costume Shop"), "new at forge-2.0.16");
        assertNotNull(BY_NAME.get("Costume Shop"), "Costume Shop uses stickers, which Arena plays");
        assertTrue(marked.contains("Everythingamajig"));
        assertTrue(marked.contains("Balloon Stand"), "an Attraction's lights differ by printing");
        assertFalse(marked.contains("Lightning Bolt"));
        assertFalse(marked.contains("Adeline, Resplendent Cathar"), "a flavour name only");

        ForgeRuntime.Resolution attraction = runtime.resolve("Balloon Stand", "ZZZ", "1");
        assertEquals("PRINTING_MISMATCH", attraction.status);
        assertTrue(attraction.printingMatters);
        assertFalse(runtime.resolve("Lightning Bolt", "ZZZ", "1").printingMatters);
    }

    /** Forge's main cards, and the Contraptions and Attractions it files with its variant cards. */
    private static List<forge.item.PaperCard> allPlayableKinds() {
        List<forge.item.PaperCard> cards = new ArrayList<>();
        for (forge.item.PaperCard card : forge.StaticData.instance().getCommonCards().getUniqueCards()) {
            cards.add(card);
        }
        for (forge.item.PaperCard card : forge.StaticData.instance().getVariantCards().getUniqueCards()) {
            if (ForgeRuntime.Resolution.sectionOf(card) != null) {
                cards.add(card);
            }
        }
        return cards;
    }

    /**
     * The owner's choice: a card that uses stickers is found from Forge's own card script (its
     * PutSticker abilities, StickerPlaced triggers and "stickered" tests),
     * and is RESOLVED like any card and in the pool the Deck Builder
     * reads. A card that only has stickers in its name is not one.
     */
    @Test
    void cardsThatUseStickersPlay() {
        java.util.Set<String> sticker = new java.util.TreeSet<>();
        for (forge.item.PaperCard card : allPlayableKinds()) {
            if (ForgeRuntime.Resolution.usesStickers(card.getRules())) {
                sticker.add(card.getName());
            }
        }
        assertEquals(45, sticker.size(), "the cards that use stickers at forge-2.0.16: " + sticker);
        for (String name : List.of("_____ Goblin", "Costume Shop", "Aerialephant", "Wee Champion", "Big Winner")) {
            assertTrue(sticker.contains(name), name + " uses stickers");
            assertNotNull(BY_NAME.get(name), name + " is in the pool");
            ForgeRuntime.Resolution answer = runtime.resolve(name, null, null);
            assertEquals("RESOLVED", answer.status, name);
        }
        assertEquals("PRINTING_MISMATCH", runtime.resolve("_____ Goblin", "ZZZ", "1").status,
                "a wrong printing is only a wrong printing");
        assertFalse(sticker.contains("\"Name Sticker\" Goblin"), "a name, not a sticker: it rolls a die");
        assertEquals("RESOLVED", runtime.resolve("\"Name Sticker\" Goblin", null, null).status);
        assertNotNull(BY_NAME.get("\"Name Sticker\" Goblin"));
        assertEquals("RESOLVED", runtime.resolve("Lightning Bolt", null, null).status);
    }

    /**
     * The owner's choice: a sticker card goes in the deck, a sticker sheet is
     * never a deck line, and a deck with a sticker card is given ten of the
     * game's sheets at random, no copies, in Forge's Stickers section (the
     * only place a player's sheets come from, RegisteredPlayer
     * #getStickerSheets), outside the deck's count. A deck with no sticker
     * card gets none; the Lab's deal may name the exact sheets.
     */
    @Test
    void aStickerDeckIsGivenTenSheets() {
        ForgeRuntime.BuiltDeck built = runtime.buildDeckObject(List.of(
                new ForgeRuntime.DeckRequest("Mountain", null, null, 58),
                new ForgeRuntime.DeckRequest("_____ Goblin", null, null, 1),
                new ForgeRuntime.DeckRequest("Ancestral Hot Dog Minotaur", null, null, 1)), "stickers");
        assertEquals(List.of("Ancestral Hot Dog Minotaur (NOT_FOUND)"), built.unresolved);
        assertEquals(59, built.deck.getMain().countAll());
        assertFalse(built.deck.has(forge.deck.DeckSection.Stickers), "import alone gives no sheets");
        List<String> given = runtime.giveStickerSheets(built.deck, null, new java.util.Random(7));
        assertEquals(ForgeRuntime.STICKER_SHEETS, given.size());
        assertEquals(given.size(), new java.util.HashSet<>(given).size(), "no copies");
        forge.deck.CardPool sheets = built.deck.get(forge.deck.DeckSection.Stickers);
        assertEquals(10, sheets.countAll());
        for (java.util.Map.Entry<forge.item.PaperCard, Integer> sheet : sheets) {
            assertTrue(sheet.getKey().getRules().getType().isStickers(), sheet.getKey().getName());
            assertEquals(1, sheet.getValue());
        }
        assertEquals(59, built.deck.getMain().countAll(), "sheets are not in the deck's count");
        List<String> other = runtime.giveStickerSheets(runtime.buildDeckObject(List.of(
                new ForgeRuntime.DeckRequest("Mountain", null, null, 59),
                new ForgeRuntime.DeckRequest("_____ Goblin", null, null, 1)), "again").deck,
                null, new java.util.Random(8));
        assertNotEquals(given, other, "at random");

        ForgeRuntime.BuiltDeck plain = runtime.buildDeckObject(List.of(
                new ForgeRuntime.DeckRequest("Mountain", null, null, 60)), "plain");
        assertEquals(List.of(), runtime.giveStickerSheets(plain.deck, null, new java.util.Random(7)));
        assertFalse(plain.deck.has(forge.deck.DeckSection.Stickers), "no sticker card, no sheets");

        ForgeRuntime.BuiltDeck lab = runtime.buildDeckObject(List.of(
                new ForgeRuntime.DeckRequest("Mountain", null, null, 59),
                new ForgeRuntime.DeckRequest("_____ Goblin", null, null, 1)), "lab");
        List<String> named = List.of("Ancestral Hot Dog Minotaur", "Spooky Clown Mox", "Weird Angel Flame");
        assertEquals(named, runtime.giveStickerSheets(lab.deck, named, new java.util.Random(7)));
        assertEquals(3, lab.deck.get(forge.deck.DeckSection.Stickers).countAll());
    }

    /**
     * compares the list with Forge, which
     * read the same wrong types, so it passed either way. This asks what the
     * first printing IS: a core, expansion or reprint set, not the newest
     * special printing (Lightning Bolt was SLZ 184, a collector edition).
     */
    @Test
    void firstPrintingIsFromAnOrdinarySet() {
        Map<String, String> types = editionTypes();
        for (String name : List.of("Lightning Bolt", "Counterspell", "Llanowar Elves", "Sol Ring")) {
            String first = printings(name).get(0);
            String type = types.get(first.substring(0, first.indexOf(' ')));
            assertTrue(List.of("CORE", "EXPANSION", "REPRINT").contains(type),
                    name + ": first listed " + first + " is " + type);
        }
    }
}
