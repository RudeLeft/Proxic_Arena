package net.barnflix.proxic.worker;

import forge.CardStorageReader;
import forge.ImageKeys;
import forge.StaticData;
import forge.card.CardType;
import forge.item.PaperCard;
import forge.util.FileSection;
import forge.util.FileUtil;
import forge.util.Lang;
import forge.util.Localizer;

import java.io.File;
import java.util.Collections;
import java.util.List;
import java.util.Map;

/**
 * Forge's card database, loaded once per worker process.
 *
 * The bootstrap order is not negotiable and was established by
 * measurement, not by reading documentation. Two of
 * these steps fail LATE and confusingly when skipped:
 * {@code ImageKeys.initializeDirs} makes {@code PaperCard.hasImage()}
 * throw a NullPointerException, and a missing {@code tokenscripts}
 * reader makes {@code getAllTokens()} do the same. Both look like
 * Forge bugs rather than missing setup.
 *
 * Loading costs ~2.8 seconds and ~611 MB for 96,916 cards (Forge 2.0.15), so it
 * happens ONCE, lazily, on the first request that needs it. A
 * worker that is only asked for its version never pays it.
 */
public final class ForgeRuntime {

    private final File res;
    private boolean loaded;
    /** An empty custom-editions folder for Forge to read; gone once it has. */
    private File customEditions;

    public ForgeRuntime(File res) {
        this.res = res;
    }

    /** Load the card database if it is not loaded. Idempotent. */
    public synchronized void ensureLoaded() {
        if (loaded) {
            return;
        }
        String root = res.getAbsolutePath();

        Localizer.getInstance().initialize("en-US", root + "/languages");
        Lang.createInstance("en-US");

        // Eight empty strings and an empty map, not null: passing
        // null here is what makes hasImage() fail later.
        ImageKeys.initializeDirs("", Collections.emptyMap(), "", "", "", "", "", "", "");

        // Without the type lists, "Forest" parses with no land subtype
        // meaning and its mana ability never exists.
        Map<String, List<String>> typeLists = FileSection.parseSections(
                FileUtil.readFile(new File(root + "/lists/TypeLists.txt")));
        for (Map.Entry<String, List<String>> section : typeLists.entrySet()) {
            if (section.getKey().endsWith("Types")) {
                CardType.Helper.parseTypes(section.getKey(), section.getValue());
            }
        }

        CardStorageReader cards = new CardStorageReader(root + "/cardsfolder", null, false);
        CardStorageReader tokens = new CardStorageReader(root + "/tokenscripts", null, false);
        // loadNonLegalCards TRUE (the owner's choice):
        // Open Format's pool is unrestricted, joke sets included.
        // Forge otherwise leaves out every silver-bordered card, and
        // Unstable's Contraptions and the cards that assemble them could
        // not even be imported.
        //
        // Custom editions: an empty folder of our own. Forge
        // reads custom editions with their type forced to CUSTOM_SET and
        // lays each over the real edition of the same code, so handing it
        // the editions folder here a second time made every edition a
        // custom set (682 of 682 at 2.0.15, measured), and Forge's "core, expansion,
        // reprint" preference had nothing to sort on. Not a missing path:
        // Forge creates a missing folder, and the resource tree is
        // read-only in production.
        customEditions = noCustomEditions();
        new StaticData(
                cards, tokens, null, null,
                root + "/editions", customEditions.getAbsolutePath(),
                root + "/blockdata", root + "/setlookup",
                "Latest", false, true, false, false);
        // Read once, above, and empty: removed now rather than at exit,
        // because the server ends a worker with destroyForcibly() and
        // deleteOnExit never runs -- one folder a game piled up in /tmp.
        if (!customEditions.delete()) {
            customEditions.deleteOnExit();
        }

        loaded = true;
    }

    /** The custom-editions folder Forge was given (tests: it must be gone). */
    File customEditionsFolder() {
        return customEditions;
    }

    /** A new empty folder for Forge's custom editions; it holds none. */
    private static File noCustomEditions() {
        try {
            return java.nio.file.Files.createTempDirectory("proxic-custom-editions").toFile();
        } catch (java.io.IOException e) {
            throw new IllegalStateException("no temporary folder for Forge's custom editions", e);
        }
    }

    /**
     * Does a requested set code name the edition Forge returned?
     *
     * Deck Builder writes SCRYFALL set codes; Forge uses its own.
     * They differ more often than one would hope — measured
     * 2026-10-15 on a real export:
     *
     * <pre>
     *   Hellspark Elemental  requested CON/65  Forge returned CFX/65
     * </pre>
     *
     * Both are Conflux. Comparing the raw strings reported a
     * PRINTING_MISMATCH for a card that resolved perfectly, which
     * would have rejected an entirely valid deck.
     *
     * Forge already knows its own aliases, so this asks rather than
     * carrying a mapping table that would rot with every set: an
     * edition has a code, a secondary code, an optional alias and a
     * Scryfall code, and any of them naming the same edition is a
     * match.
     */
    private boolean editionMatches(String requested, String actualCode) {
        if (requested.equalsIgnoreCase(actualCode)) {
            return true;
        }
        forge.card.CardEdition edition = StaticData.instance().getEditions().get(actualCode);
        if (edition == null) {
            return false;
        }
        return requested.equalsIgnoreCase(edition.getCode())
                || requested.equalsIgnoreCase(edition.getCode2())
                || requested.equalsIgnoreCase(edition.getAlias())
                || requested.equalsIgnoreCase(edition.getScryfallCode());
    }

    /**
     * Build a Forge deck and report what Forge actually sees.
     *
     * The proof is deliberately taken from
     * FORGE's side of the boundary: the counts come from
     * `deck.getMain().toFlatList()`, which is the list Forge would
     * shuffle, rather than from the numbers Arena sent. Comparing
     * Arena's numbers to Arena's numbers would prove nothing.
     *
     * A card that cannot be resolved is NOT substituted and NOT
     * skipped silently: it is returned in `unresolved`, and
     * the caller decides.
     */
    public DeckBuild buildDeck(java.util.List<DeckRequest> requested) {
        BuiltDeck built = buildDeckObject(requested, "Proxic import");
        java.util.Map<String, Integer> counts = new java.util.TreeMap<>();
        for (PaperCard card : built.deck.getMain().toFlatList()) {
            counts.merge(card.getName(), 1, Integer::sum);
        }
        // The cards that went to a contraption or attraction deck, by name.
        java.util.Map<String, String> sections = new java.util.TreeMap<>();
        for (forge.deck.DeckSection side : java.util.List.of(
                forge.deck.DeckSection.Contraptions, forge.deck.DeckSection.Attractions)) {
            if (built.deck.has(side)) {
                for (PaperCard card : built.deck.get(side).toFlatList()) {
                    sections.put(card.getName(), side.name().toUpperCase(java.util.Locale.ROOT));
                }
            }
        }
        return new DeckBuild(
                built.deck.getMain().toFlatList().size(), counts, built.unresolved, sections, built.names);
    }

    /**
     * The same construction, returning the DECK rather than a
     * summary of it
     *
     * A match needs the object to hand to Forge. One method does the
     * resolving so the deck a match is played with is the same deck
     * import said was fine, built the same way. Two code paths here
     * would mean "it imported" and "it plays" could disagree.
     */
    public BuiltDeck buildDeckObject(
            java.util.List<DeckRequest> requested, String deckName) {
        ensureLoaded();
        forge.deck.Deck deck = new forge.deck.Deck(deckName);
        forge.deck.CardPool main = deck.getMain();

        java.util.List<String> unresolved = new java.util.ArrayList<>();
        java.util.Map<String, String> names = new java.util.TreeMap<>();
        for (DeckRequest entry : requested) {
            Resolution resolution = resolve(entry.name, entry.setCode, entry.collectorNumber);
            if (!"RESOLVED".equals(resolution.status)) {
                unresolved.add(entry.name + " (" + resolution.status + ")");
                continue;
            }
            String lookupName = entry.name.contains(" // ")
                    ? entry.name.substring(0, entry.name.indexOf(" // ")).trim()
                    : entry.name;
            PaperCard card = lookup(lookupName, resolution.actualSet, resolution.actualNumber);
            if (card == null) {
                unresolved.add(entry.name + " (LOOKUP_FAILED)");
                continue;
            }
            names.put(entry.name, card.getName());
            // The owner's choice: a Contraption or an
            // Attraction goes to its own deck, by Forge's own test of the
            // card, and Forge deals those decks from these sections.
            String section = Resolution.sectionOf(card);
            if (entry.commander()) {
                // It starts in the command zone, never in the library.
                deck.getOrCreate(forge.deck.DeckSection.Commander).add(card, entry.quantity);
            } else if (entry.sideboard()) {
                // The owner's choice: the optional sideboard. The
                // engine deals it to the player's Sideboard zone and offers a
                // companion from it (Match#prepareAllZones, Player#assignCompanion).
                deck.getOrCreate(forge.deck.DeckSection.Sideboard).add(card, entry.quantity);
            } else if (section == null) {
                main.add(card, entry.quantity);
            } else {
                deck.getOrCreate(forge.deck.DeckSection.valueOf(section)).add(card, entry.quantity);
            }
        }

        return new BuiltDeck(deck, unresolved, names);
    }

    /** The owner's choice: how many sheets Arena brings for a sticker deck. */
    public static final int STICKER_SHEETS = 10;

    /**
     * The owner's choice: a deck with a card that uses
     * stickers ({@link Resolution#usesStickers}, in the deck, the sideboard or
     * a Contraption or Attraction deck) gets {@link #STICKER_SHEETS} of the
     * game's sticker sheets at random, no copies, in Forge's own Stickers
     * section; the engine then deals three of them at random as the game
     * begins (CR 123.2a; RegisteredPlayer#assignStickerSheets, the Player's
     * StickerSheets zone). Without sheets every sticker card would silently
     * do nothing (PutStickerEffect skips an empty list), so a sticker deck
     * never goes without them. A deck with no sticker card gets none. Sheets
     * are not cards of the deck: not in its count, not in its sideboard.
     *
     * <p>[chosen]: TEST ONLY, the Lab's deal ({@code labDeal.stickerSheets},
     * accepted only from a worker started with --lab-deal): exactly these
     * sheets, by name, so a scenario knows its three. Returns the names given.
     */
    public java.util.List<String> giveStickerSheets(forge.deck.Deck deck, java.util.List<String> chosen,
            java.util.Random random) {
        ensureLoaded();
        boolean uses = false;
        for (java.util.Map.Entry<forge.deck.DeckSection, forge.deck.CardPool> part : deck) {
            for (java.util.Map.Entry<PaperCard, Integer> card : part.getValue()) {
                uses |= Resolution.usesStickers(card.getKey().getRules());
            }
        }
        if (!uses && (chosen == null || chosen.isEmpty())) {
            return java.util.List.of();
        }
        java.util.Map<String, PaperCard> sheets = new java.util.TreeMap<>();
        for (forge.card.CardDb db : java.util.List.of(
                StaticData.instance().getVariantCards(), StaticData.instance().getCommonCards())) {
            for (PaperCard card : db.getAllCards()) {
                if (forge.deck.DeckSection.Stickers.validate(card)) {
                    sheets.putIfAbsent(card.getName(), card);
                }
            }
        }
        java.util.List<String> names = new java.util.ArrayList<>();
        if (chosen != null && !chosen.isEmpty()) {
            for (String name : chosen) {
                if (!sheets.containsKey(name)) {
                    throw new IllegalArgumentException("no sticker sheet named " + name);
                }
                names.add(name);
            }
        } else {
            java.util.List<String> all = new java.util.ArrayList<>(sheets.keySet());
            java.util.Collections.shuffle(all, random);
            names.addAll(all.subList(0, Math.min(STICKER_SHEETS, all.size())));
        }
        forge.deck.CardPool section = deck.getOrCreate(forge.deck.DeckSection.Stickers);
        for (String name : names) {
            section.add(sheets.get(name), 1);
        }
        return names;
    }

    /** A real Forge deck, and what could not be put in it. */
    public static final class BuiltDeck {
        public final forge.deck.Deck deck;
        public final java.util.List<String> unresolved;
        /** The name a line was written with, to the card's own name. */
        public final java.util.Map<String, String> names;

        BuiltDeck(forge.deck.Deck deck, java.util.List<String> unresolved, java.util.Map<String, String> names) {
            this.deck = deck;
            this.unresolved = unresolved;
            this.names = names;
        }
    }

    /** One requested deck line. */
    public static final class DeckRequest {
        public final String name;
        public final String setCode;
        public final String collectorNumber;
        public final int quantity;
        /** "SIDEBOARD" for a sideboard card, "COMMANDER" for a commander; null for the deck. */
        public final String section;

        public DeckRequest(String name, String setCode, String collectorNumber, int quantity) {
            this(name, setCode, collectorNumber, quantity, null);
        }

        public DeckRequest(String name, String setCode, String collectorNumber, int quantity, String section) {
            this.name = name;
            this.setCode = setCode;
            this.collectorNumber = collectorNumber;
            this.quantity = quantity;
            this.section = section;
        }

        /** A sideboard card (the owner's choice). */
        public boolean sideboard() {
            return SIDEBOARD.equals(section);
        }

        /** One of a Commander deck's commanders. */
        public boolean commander() {
            return COMMANDER.equals(section);
        }

        /** The request's section word for a sideboard card. */
        public static final String SIDEBOARD = "SIDEBOARD";

        /** The request's section word for a commander. */
        public static final String COMMANDER = "COMMANDER";
    }

    /** What Forge's own deck contains. */
    public static final class DeckBuild {
        public final int totalCards;
        public final java.util.Map<String, Integer> countsByName;
        public final java.util.List<String> unresolved;
        /** Cards in a contraption or attraction deck: name to CONTRAPTIONS or ATTRACTIONS. */
        public final java.util.Map<String, String> sections;
        /** The name a line was written with, to the card's own name. */
        public final java.util.Map<String, String> names;

        DeckBuild(int totalCards, java.util.Map<String, Integer> countsByName,
                java.util.List<String> unresolved, java.util.Map<String, String> sections,
                java.util.Map<String, String> names) {
            this.totalCards = totalCards;
            this.countsByName = countsByName;
            this.unresolved = unresolved;
            this.sections = sections;
            this.names = names;
        }
    }

    /** What happened to one requested card. */
    public static final class Resolution {
        /** An unknown card's words, as a player reads them. */
        public static final String NOT_FOUND_WORDS = "Arena doesn't know this card yet.";
        public final String status;
        public final String detail;
        public final String actualSet;
        public final String actualNumber;
        /**
         * LAND, CREATURE or SPELL, so
         * the Deck Depot can band a deck the way a player reads one.
         * Forge's type line decides; null when Forge found no card.
         */
        public final String category;
        /**
         * "Contraptions" or "Attractions" (Forge's
         * section names; WorkerMain upper-cases them for the frame) for a
         * card that goes to its own deck, else null (the main deck).
         */
        public final String section;
        /**
         * The name of the face a card turns over to (Delver of
         * Secrets -> Insectile Aberration), so the Deck Depot can show its
         * picture; null for a card with one face.
         */
        public final String backFace;
        /**
         * The card's colour identity as Forge reads it, in
         * WUBRG order ("WR"; "" for colourless), so the Deck Depot can
         * suggest a deck icon; null when Forge found no card.
         */
        public final String colors;
        /**
         * True when the card's printing changes what it does, so
         * another printing of it would not play the same -- Forge's own
         * functional variants (an Attraction's lights, Everythingamajig's
         * abilities). False when Forge found no card.
         */
        public final boolean printingMatters;
        /**
         * The owner's choice: how the card uses a sideboard, read
         * from Forge's own card script ({@link #sideboardUse}): USES for a card
         * that reaches outside the game or puts a card there (Burning Wish,
         * Learn, Wizened Arbiter), COMPANION for a companion, else null.
         */
        public final String sideboard;
        /**
         * The owner's choice: the printed card's type line as Forge
         * reads it ("Creature - Giant"), for the words the Deck Depot shows when
         * a card's picture fails to load; null when Forge found no card.
         */
        public final String typeLine;
        /**
         * The printed card's rules text (Forge's Oracle text, a split
         * card's two halves together), one paragraph a line; null when Forge
         * found no card or the card has none (a vanilla creature, a basic land).
         */
        public final String rulesText;
        /**
         * The card's own name. Several written names find one card (either
         * face, "Name // anything", "Name|SET"), so the server counts copies
         * by this one; null when Forge found no card.
         */
        public final String cardName;

        private Resolution(String status, String detail, String actualSet, String actualNumber,
                String category, String section, String backFace, String colors, boolean printingMatters) {
            this(status, detail, actualSet, actualNumber, category, section, backFace, colors, printingMatters,
                    null, null);
        }

        private Resolution(String status, String detail, String actualSet, String actualNumber,
                String category, String section, String backFace, String colors, boolean printingMatters,
                String sideboard, PaperCard card) {
            this.status = status;
            this.detail = detail;
            this.actualSet = actualSet;
            this.actualNumber = actualNumber;
            this.category = category;
            this.section = section;
            this.backFace = backFace;
            this.colors = colors;
            this.printingMatters = printingMatters;
            this.sideboard = sideboard;
            this.typeLine = card == null ? null : typeLineOf(card);
            this.rulesText = card == null ? null : rulesTextOf(card);
            this.cardName = card == null ? null : card.getName();
        }

        static Resolution resolved(PaperCard card) {
            return new Resolution("RESOLVED", null, card.getEdition(),
                    card.getCollectorNumber(), categoryOf(card), sectionOf(card), backFaceOf(card),
                    colorsOf(card), printingMatters(card.getRules()), sideboardUse(card.getRules()), card);
        }

        static Resolution notFound(String name) {
            // A player reads this after "Line 12, Foo: ",
            // so it names neither the card again nor the rules engine. The
            // server maps the status to its own fixed words anyway.
            return new Resolution("NOT_FOUND", NOT_FOUND_WORDS,
                    null, null, null, null, null, null, false);
        }

        static Resolution printingMismatch(String requested, PaperCard got) {
            return new Resolution(
                    "PRINTING_MISMATCH",
                    "Arena doesn't have this printing of this card (asked for " + requested
                            + ", found " + got.getEdition() + " " + got.getCollectorNumber() + ").",
                    got.getEdition(), got.getCollectorNumber(), categoryOf(got), sectionOf(got),
                    backFaceOf(got), colorsOf(got), printingMatters(got.getRules()), sideboardUse(got.getRules()), got);
        }

        /** Forge's ability kind that puts a sticker on a card: "DB$ PutSticker". */
        private static final java.util.regex.Pattern PUTS_A_STICKER = java.util.regex.Pattern.compile(
                "\\$\\s*" + forge.game.ability.ApiType.PutSticker.name() + "\\b");
        /** Forge's trigger on a sticker being placed: "Mode$ StickerPlaced". */
        private static final java.util.regex.Pattern ON_A_STICKER = java.util.regex.Pattern.compile(
                "Mode\\$\\s*" + forge.game.trigger.TriggerType.StickerPlaced.name() + "\\b");
        /** Forge's card property for a card with a sticker on it: "Permanent.stickered", "stickeredWith Art". */
        private static final java.util.regex.Pattern ASKS_FOR_A_STICKER =
                java.util.regex.Pattern.compile("[.+]stickered");

        /**
         * Does this card use stickers? Read from Forge's own
         * card script, in Forge's own words for them, never from a list of
         * names: an ability of Forge's sticker kind (ApiType.PutSticker --
         * _____ Goblin, Costume Shop, Aerialephant), a trigger on a sticker
         * being placed (TriggerType.StickerPlaced -- Wee Champion), or a
         * test for a stickered permanent (Forge's "stickered" property --
         * Big Winner). Measured on forge-2.0.16: 45 cards. A card named for
         * stickers that does not use them ("Name Sticker" Goblin rolls a
         * die) is not one; the sticker sheets themselves are never a deck
         * line (lookup). The owner's choice: no longer refused;
         * a deck with one is given sticker sheets ({@link
         * ForgeRuntime#giveStickerSheets}).
         */
        static boolean usesStickers(forge.card.CardRules rules) {
            java.util.List<forge.card.ICardFace> faces = new java.util.ArrayList<>();
            if (rules.getAllFaces() != null) {
                faces.addAll(rules.getAllFaces());
            }
            faces.add(rules.getMainPart());
            if (rules.hasFunctionalVariants()) {
                for (String variant : rules.getSupportedFunctionalVariants()) {
                    faces.add(rules.getMainPart().getFunctionalVariant(variant));
                }
            }
            for (forge.card.ICardFace face : faces) {
                if (face != null && stickerScript(face)) {
                    return true;
                }
            }
            return false;
        }

        private static boolean stickerScript(forge.card.ICardFace face) {
            java.util.List<String> lines = new java.util.ArrayList<>();
            face.getAbilities().forEach(lines::add);
            face.getTriggers().forEach(lines::add);
            face.getStaticAbilities().forEach(lines::add);
            face.getReplacements().forEach(lines::add);
            face.getKeywords().forEach(lines::add);
            face.getVariables().forEach(v -> lines.add(v.getValue()));
            for (String line : lines) {
                if (line != null && (PUTS_A_STICKER.matcher(line).find() || ON_A_STICKER.matcher(line).find()
                        || ASKS_FOR_A_STICKER.matcher(line).find())) {
                    return true;
                }
            }
            return false;
        }

        /** A script part naming the sideboard as a zone: "Origin$ Sideboard", "ChoiceZone$ Sideboard". */
        private static final java.util.regex.Pattern NAMES_THE_SIDEBOARD =
                java.util.regex.Pattern.compile("\\$\\s*[A-Za-z,]*" + forge.game.zone.ZoneType.Sideboard.name());
        /** Forge's learn ability kind: "DB$ Learn" (a Lesson from outside the game). */
        private static final java.util.regex.Pattern LEARNS = java.util.regex.Pattern.compile(
                "\\$\\s*" + forge.game.ability.ApiType.Learn.name() + "\\b");
        /** The companion keyword, "Companion:..." in Forge's script. */
        private static final String COMPANION = forge.game.keyword.Keyword.COMPANION.toString();

        /**
         * The owner's choice ("Leave them out"): how this card
         * uses a sideboard, read from Forge's own card script, in Forge's own
         * words for it, never from a list of names (as {@link #usesStickers}):
         * "COMPANION" for a card with the companion keyword (it waits in the
         * sideboard, CR 702.139a); "USES" for a card whose script names the
         * Sideboard zone (a wish's Origin, Wizened Arbiter's ChoiceZone and
         * Destination, Spawnsire's ValidZone, Karn's Origin) or learns (Forge's
         * Learn ability: a Lesson from outside the game); else null. A deck
         * keeps its sideboard only when a main-deck card USES it or a sideboard
         * card is a COMPANION; otherwise the server leaves it out.
         */
        static String sideboardUse(forge.card.CardRules rules) {
            java.util.List<forge.card.ICardFace> faces = new java.util.ArrayList<>();
            if (rules.getAllFaces() != null) {
                faces.addAll(rules.getAllFaces());
            }
            faces.add(rules.getMainPart());
            boolean uses = false;
            for (forge.card.ICardFace face : faces) {
                if (face == null) {
                    continue;
                }
                for (String keyword : face.getKeywords()) {
                    if (keyword != null && keyword.startsWith(COMPANION)) {
                        return "COMPANION";
                    }
                }
                java.util.List<String> lines = new java.util.ArrayList<>();
                face.getAbilities().forEach(lines::add);
                face.getTriggers().forEach(lines::add);
                face.getStaticAbilities().forEach(lines::add);
                face.getReplacements().forEach(lines::add);
                face.getVariables().forEach(v -> lines.add(v.getValue()));
                for (String line : lines) {
                    if (line != null && (NAMES_THE_SIDEBOARD.matcher(line).find() || LEARNS.matcher(line).find())) {
                        uses = true;
                    }
                }
            }
            return uses ? "USES" : null;
        }

        /**
         * Does a printing of this card change what it does?
         * Forge files a card that differs by printing as "functional
         * variants". It also files a printing that only shows another name
         * (Godzilla series, Universes Within) that way, with a flavour name
         * on the variant's face; that one plays the same, so it does not
         * count. Measured on forge-2.0.15: 24 cards -- 21 Attractions,
         * Everythingamajig, Garbage Elemental, Sly Spy; forge-2.0.16 adds
         * Costume Shop (25), an Attraction that uses stickers.
         */
        static boolean printingMatters(forge.card.CardRules rules) {
            if (!rules.hasFunctionalVariants()) {
                return false;
            }
            for (String variant : rules.getSupportedFunctionalVariants()) {
                forge.card.ICardFace face = rules.getMainPart().getFunctionalVariant(variant);
                if (face != null && face.getFlavorName() == null) {
                    return true;
                }
            }
            return false;
        }

        /**
         * Forge's own set of cards with two faces (transform, modal
         * double-faced, meld): the other face's name. A split or
         * adventure card is one face with two halves, and keeps null.
         */
        static String backFaceOf(PaperCard card) {
            forge.card.CardRules rules = card.getRules();
            if (!forge.card.CardSplitType.DUAL_FACED_CARDS.contains(rules.getSplitType())
                    || rules.getOtherPart() == null) {
                return null;
            }
            return rules.getOtherPart().getName();
        }

        /** The cards whose other half is printed on the same side as the first. */
        private static final java.util.EnumSet<forge.card.CardSplitType> ONE_SIDE_HALVES = java.util.EnumSet.of(
                forge.card.CardSplitType.Adventure, forge.card.CardSplitType.Omen,
                forge.card.CardSplitType.Vengeance, forge.card.CardSplitType.Prepare,
                forge.card.CardSplitType.Flip);

        /** The printed card's type line, as the game's own card shows it. */
        static String typeLineOf(PaperCard card) {
            String type = String.valueOf(card.getRules().getType()).trim();
            return type.isEmpty() ? null : type;
        }

        /**
         * The printed card's rules text: Forge's Oracle text for
         * the whole printed side, one half after the other as Forge joins a
         * split card's (an adventure's, an omen's, a prepare spell's or a flip
         * card's other half is printed on the same side, so it follows), its
         * "\\n" escapes made line breaks, blank lines dropped. A card with two
         * sides (transform, modal, meld) is its front's words. The words are
         * the card's own (UI-011): never rewritten here.
         */
        static String rulesTextOf(PaperCard card) {
            forge.card.CardRules rules = card.getRules();
            String oracle = rules.getOracleText();
            forge.card.ICardFace other = rules.getOtherPart();
            if (ONE_SIDE_HALVES.contains(rules.getSplitType()) && other != null
                    && other.getOracleText() != null && !other.getOracleText().isBlank()) {
                oracle = (oracle == null ? "" : oracle) + "\n" + other.getOracleText();
            }
            if (oracle == null) {
                return null;
            }
            String words = oracle.replace("\\n", "\n")
                    .replace("\r\n", "\n")
                    .replaceAll(" *\n *", "\n")
                    .replaceAll("\n{2,}", "\n")
                    .trim();
            return words.isEmpty() ? null : words;
        }

        /** Forge's colour identity of the card, as "WUBRG" letters in that order. */
        static String colorsOf(PaperCard card) {
            forge.card.ColorSet identity = card.getRules().getColorIdentity();
            StringBuilder letters = new StringBuilder(5);
            if (identity.hasWhite()) {
                letters.append('W');
            }
            if (identity.hasBlue()) {
                letters.append('U');
            }
            if (identity.hasBlack()) {
                letters.append('B');
            }
            if (identity.hasRed()) {
                letters.append('R');
            }
            if (identity.hasGreen()) {
                letters.append('G');
            }
            return letters.toString();
        }

        /** Forge's own test: the deck a Contraption or an Attraction belongs in, else null. */
        static String sectionOf(PaperCard card) {
            if (forge.deck.DeckSection.Contraptions.validate(card)) {
                return "Contraptions";
            }
            return forge.deck.DeckSection.Attractions.validate(card) ? "Attractions" : null;
        }

        /**
         * The front face's type line. A land first, so Dryad Arbor is
         * a land, as it is in every decklist; then a creature, so an
         * artifact creature is a creature; everything else a spell.
         */
        static String categoryOf(PaperCard card) {
            CardType type = card.getRules().getType();
            if (type.isLand()) {
                return "LAND";
            }
            return type.isCreature() ? "CREATURE" : "SPELL";
        }
    }

    /**
     * A card by name, and set and number when given. Forge files
     * Contraptions and Attractions with its "variant" cards (planes,
     * schemes...), so those two -- and only those, are looked up there too; a plane or a scheme stays not found.
     */
    private static PaperCard lookup(String name, String setCode, String collectorNumber) {
        StaticData data = StaticData.instance();
        PaperCard card = find(data.getCommonCards(), name, setCode, collectorNumber);
        if (card != null) {
            return card;
        }
        PaperCard variant = find(data.getVariantCards(), name, setCode, collectorNumber);
        return variant != null && Resolution.sectionOf(variant) != null ? variant : null;
    }

    private static PaperCard find(forge.card.CardDb db, String name, String setCode, String collectorNumber) {
        if (setCode == null || setCode.isBlank()) {
            return db.getCard(name);
        }
        return collectorNumber == null || collectorNumber.isBlank()
                ? db.getCard(name, setCode)
                : db.getCard(name, setCode, collectorNumber);
    }

    /**
     * Resolve one deck entry.
     *
     * <p><b>The printing check is the point of this method.</b> Phase
     * 0A measured that Forge's lookup does NOT return null for a bad
     * set or collector number — it quietly returns some other
     * printing of the same name:
     *
     * <pre>
     *   Forest + KTK + 261  ->  TRK/325   different set
     *   Lightning Bolt + ZZZ + 999  ->  SLZ/63   set does not exist
     * </pre>
     *
     * For gameplay that substitution is harmless; one Lightning Bolt
     * plays like another. For Proxic it is not: the printing is what
     * the player chose and what their artwork is keyed to. So the
     * returned card is CHECKED against what was asked for, and a
     * mismatch is an import outcome rather than a silent success.
     */
    public Resolution resolve(String requestedName, String setCode, String collectorNumber) {
        ensureLoaded();
        StaticData data = StaticData.instance();

        // A double-faced card is written by Deck Builder with BOTH
        // faces -- "Reckless Stormseeker // Storm-Charged Slasher" --
        // and Forge does not know that string at all. It knows the
        // front face.
        //
        // Measured 2026-10-15, because the first version of this
        // method reported NOT_FOUND and would have rejected every
        // deck containing a transforming card:
        //
        //   "Reckless Stormseeker // Storm-Charged Slasher"  NOT_FOUND
        //   "Reckless Stormseeker"                           RESOLVED
        //   "Storm-Charged Slasher"                          RESOLVED
        //
        // Both faces resolve separately, but the FRONT is the deck
        // entry's identity -- it is the card you put in the deck and
        // the name the artwork is filed under.
        String name = requestedName.contains(" // ")
                ? requestedName.substring(0, requestedName.indexOf(" // ")).trim()
                : requestedName;

        // A name-only entry resolves by name, which is well defined.
        if (setCode == null || setCode.isBlank()) {
            PaperCard byName = lookup(name, null, null);
            return byName == null ? Resolution.notFound(name) : Resolution.resolved(byName);
        }

        PaperCard card = lookup(name, setCode, collectorNumber);

        if (card == null) {
            // Fall back to name alone, so a card Forge knows under a
            // printing we cannot match is NOT_FOUND only when the
            // name itself is unknown.
            PaperCard byName = lookup(name, null, null);
            if (byName == null) {
                return Resolution.notFound(name);
            }
            return Resolution.printingMismatch(
                    setCode + "/" + (collectorNumber == null ? "?" : collectorNumber), byName);
        }

        boolean setMatches = editionMatches(setCode, card.getEdition());
        boolean numberMatches = collectorNumber == null
                || collectorNumber.isBlank()
                || collectorNumber.equalsIgnoreCase(card.getCollectorNumber());

        if (!setMatches || !numberMatches) {
            return Resolution.printingMismatch(
                    setCode + "/" + (collectorNumber == null ? "?" : collectorNumber), card);
        }
        return Resolution.resolved(card);
    }
}
