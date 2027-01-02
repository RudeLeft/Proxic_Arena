package net.barnflix.proxic.worker.game.report;

import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The engine's own sentences put into ours.
 */
public final class EngineWords {

    private EngineWords() {
    }

    /**
     * A reveal paid as a cost, for the other player:
     * "Pat revealed Llanowar Elves from their hand.".
     */
    public static String revealSaid(String who, List<String> names, String where) {
        String cards = names.isEmpty() ? "a card" : PlainWords.and(names);
        // A full stop, as the report sentences have.
        return who + " revealed " + cards + " from " + where + ".";
    }

    /** What only the looking player saw: "You looked at the top card of your library.", "... at Bob's hand.". */
    public static String lookedSaid(int n, String whose, String zone, boolean top) {
        return "You looked at " + (top ? "the top " + (n == 1 ? "card" : PlainWords.count(n, "card")) + " of " : "")
                + whose + " " + zone + ".";
    }

    /** Forge's English (forge-gui en-US.properties, never edited: VEND-001) as it reaches a question, and ours. */
    private static final Pattern COIN_CALL = Pattern.compile("^(?:(.+?) - )?Call coin flip$");
    private static final Pattern TO_HAND = Pattern.compile("^Choose card\\(s\\) to put into hand\\s*(.*)$", Pattern.DOTALL);
    private static final Pattern CHOOSE_COUNT = Pattern.compile(
            "^(Choose (?:up to |exactly |at least )?)(\\d+) (cards?|creatures?|permanents?|targets?|players?)\\b");
    /** "Choose 1 untapped Island ...", a count before any other noun. */
    private static final Pattern CHOOSE_ONE_NUMBER = Pattern.compile("^Choose (\\d+) (?!of\\b)");
    private static final Pattern COUNTER_TYPE_TO = Pattern.compile("^Select counter type to add to (.+?)\\s*$");
    private static final Pattern DIE_NUDGE = Pattern.compile("^Choose a card to modify die result (\\d+)$");
    private static final Pattern DIE_SWAP =
            Pattern.compile("^Choose a card to swap its Power or Toughness with die result (\\d+)$");
    private static final Pattern CHANGE_TARGETS = Pattern.compile("^Do you want to change targets of (.+?)\\??$");
    private static final Pattern SPEND_COUNTERS =
            Pattern.compile("^Do you want to spend (\\d+) ([A-Za-z]+) counters?\\??$");
    private static final Pattern CANCEL_SEARCH =
            Pattern.compile("^Cancel Search\\? Up to (\\d+) more card\\(s\\) can be selected\\.?$");
    private static final Pattern BECOMES = Pattern.compile("^(.+?) has base power and toughness (\\d+/\\d+)\\s+and "
            + "becomes an? ([a-z]+) creature ([A-Z][A-Za-z]*)\\s+and\\s+gains ([a-z ]+?) until end of turn\\.?$");

    private static final Pattern LEGENDS = Pattern.compile(
            "(?s)You have multiple legendary permanents (?:named \"(.+?)\"|with non legendary creature names) in play\\..*");

    private static final Pattern STAYS_ON_TOP = Pattern.compile("Choose a card to leave on top of (.+) library");

    /**
     * Questions of the engine that need no count after them, asked of [player]: "Proliferate: choose any you
     * want." and "Keep 1 card on top?"; null for any other.
     */
    public static String wholeQuestion(String text, String player) {
        if (text == null) {
            return null;
        }
        if (text.startsWith("Choose any number of permanents and/or players for proliferate")) {
            return "Proliferate: choose any you want.";
        }
        Matcher top = STAYS_ON_TOP.matcher(text);
        if (!top.matches()) {
            return null;
        }
        return top.group(1).equals(player) ? "Keep 1 card on top?" : "Keep 1 card on top of " + top.group(1) + "'s library?";
    }

    /**
     * The
     * questions Forge words itself (its English file's templates, read as
     * they arrive: "Goblin Bangchuckers - Call coin flip", "Select Mana to
     * Produce", "Do you want to change targets of Lightning Bolt?"), in our
     * words; anything else as it is. Run before the cleanup ({@link #tidy}).
     */
    public static String forgeWords(String text) {
        if (text == null || text.isBlank()) {
            return text;
        }
        String t = brokenEnglish(text.replaceAll("[ \\t]+", " ").trim());
        Matcher m;
        if ((m = LEGENDS.matcher(t)).matches()) {
            return "Keep 1 " + (m.group(1) == null ? "of these legends" : m.group(1))
                    + ". The others go to the graveyard.";
        }
        if ((m = COIN_CALL.matcher(t)).matches()) {
            return (m.group(1) == null ? "Call" : m.group(1) + ": call") + " the coin flip.";
        }
        if ((m = TO_HAND.matcher(t)).matches()) {
            String rest = m.group(1).trim();
            return "Choose a card to put into your hand." + (rest.isEmpty() ? "" : " " + rest);
        }
        switch (t) {
            case "Select Mana to Produce" -> {
                return "Choose which mana to make";
            }
            case "Choose card to meld with" -> {
                return "Choose a card to meld with.";
            }
            case "Choose which creature to be the top" -> {
                return "Which creature goes on top?";
            }
            case "Choose a card", "Choose a source", "Choose a creature", "Choose a player" -> {
                return t + ".";
            }
            default -> {
                // Below.
            }
        }
        // Forge's "Select a card from Bob's hand": our verb is "Choose".
        if (t.matches("^Select (?:a|an|one|two|three|up to|any|\\d+|target|cards?|creatures?|permanents?)\\b.*")
                && !t.startsWith("Select counter type")) {
            t = "Choose" + t.substring("Select".length());
        }
        // Forge's "(or: Sacrifices X)" and "Creature 1 / 2" (its debug form of a creature spell).
        t = t.replace("(or: Sacrifices ", "(or sacrifice ")
                .replaceAll("\\bCreature (\\d+) / (\\d+)\\b", "$1/$2 creature");
        if (!CHOOSE_COUNT.matcher(t).find() && (m = CHOOSE_ONE_NUMBER.matcher(t)).find()
                && Integer.parseInt(m.group(1)) <= 10) {
            t = "Choose " + PlainWords.number(Integer.parseInt(m.group(1))) + " " + t.substring(m.end());
        }
        // Forge's "Choose up to 2 cards from your library": a count in words.
        if ((m = CHOOSE_COUNT.matcher(t)).find()) {
            int n = Integer.parseInt(m.group(2));
            String noun = m.group(3);
            if (n == 1 && noun.endsWith("s")) {
                noun = noun.substring(0, noun.length() - 1);
            } else if (n != 1 && !noun.endsWith("s")) {
                noun = noun + "s";
            }
            t = m.group(1) + PlainWords.number(n) + " " + noun + t.substring(m.end());
        }
        if ((m = COUNTER_TYPE_TO.matcher(t)).matches()) {
            return "Choose a kind of counter to put on " + m.group(1) + ".";
        }
        if ((m = DIE_NUDGE.matcher(t)).matches()) {
            return "Choose a card to change the roll of " + m.group(1) + ".";
        }
        if ((m = DIE_SWAP.matcher(t)).matches()) {
            return "Choose a creature to swap its power or toughness with the roll of " + m.group(1) + ".";
        }
        if ((m = CHANGE_TARGETS.matcher(t)).matches()) {
            return "Change the target of " + m.group(1).trim().replaceFirst("' Paradigm$", "") + "?";
        }
        if ((m = SPEND_COUNTERS.matcher(t)).matches()) {
            return "Spend " + PlainWords.number(Integer.parseInt(m.group(1))) + " " + m.group(2).toLowerCase(Locale.ROOT) + "?";
        }
        if ((m = CANCEL_SEARCH.matcher(t)).matches()) {
            int n = Integer.parseInt(m.group(1));
            return "Stop searching? You can still choose " + PlainWords.number(n) + " more " + (n == 1 ? "card" : "cards") + ".";
        }
        if ((m = BECOMES.matcher(t)).matches()) {
            return "Make " + m.group(1) + " a " + m.group(2) + " " + m.group(4) + " " + m.group(3) + " creature with "
                    + m.group(5) + " until end of turn?";
        }
        return t;
    }

    /** The fallbacks already recorded in this worker's log, so each is written once. */
    private static final java.util.Set<String> RECORDED = java.util.concurrent.ConcurrentHashMap.newKeySet();

    /** At most this many distinct fallbacks are written per worker (a runaway card can't fill the log). */
    static final int RECORD_MOST = 500;

    /**
     * (proposal 3d rule 4) the engine's own
     * words reached a player because no pattern of ours fits them: written to
     * the worker's log (stderr, the admins' match record) as one line,
     * "proxic: engine words: kind=..., card=..., text=...", once per distinct
     * text, so it joins the discovery list. Nothing is invented to fill the
     * gap. Returns the line written, or null when it was already recorded.
     */
    public static String recordFallback(String kind, String card, String text) {
        if (text == null || text.isBlank()) {
            return null;
        }
        String line = "proxic: engine words: kind=" + kind + ", card=" + (card == null ? "-" : card)
                + ", text=" + text.replaceAll("\\s+", " ").trim();
        if (RECORDED.size() >= RECORD_MOST || !RECORDED.add(line)) {
            return null;
        }
        System.err.println(line);
        return line;
    }

    private static final Pattern GIFT = Pattern.compile(
            "\\bGift (?:a )?(a card|an? (?:tapped )?(?:Fish|Food|Treasure|Octopus|Rhystic Study)|an extra turn) to ([^.]+)(?:\\.|$)");

    /**
     * The English Forge's cost and mode
     * text gets wrong as it builds it ("five untapped Elfs", "creaturess", "a
     * this creature", "a other blue card", "a instant", "from stack"), put
     * right. The card's own name is never one of these.
     */
    public static String brokenEnglish(String text) {
        if (text == null) {
            return null;
        }
        Matcher gift = GIFT.matcher(text);
        if (gift.find()) {
            return brokenEnglish(text.substring(0, gift.start())
                    + PlainWords.gift("null".equals(gift.group(2)) ? null : gift.group(2), gift.group(1))
                    + text.substring(gift.end()));
        }
        return text.replaceAll("\\bElfs\\b", "Elves").replaceAll("\\belfs\\b", "elves")
                .replaceAll("\\b(creature|card|permanent|artifact|land|token|enchantment|spell)ss\\b", "$1s")
                .replaceAll("\\b([Aa]) this\\b", "this").replaceAll("\\b([Aa]) other\\b", "$1nother")
                .replaceAll("\\bspell from stack\\b", "spell from the stack")
                .replaceAll("\\bChosenTypes? creatures?\\b", "creatures of that type")
                .replaceAll(PlainWords.ARTICLE, "$1n ");
    }

    /**
     * A promised gift in the words of its trigger, which the engine writes
     * before anyone is promised it ("Gift a a card to null"): who gets it now.
     */
    public static String promised(String text, forge.game.card.Card source) {
        if (text == null || source == null || !text.contains(" to null")) {
            return text;
        }
        forge.game.player.Player gets = source.getPromisedGift();
        return text.replaceAll("\\bGift a (an? )", "Gift $1")
                .replace(" to null", " to " + (gets == null ? "your opponent" : gets.getName()));
    }

    /** Whether [card] makes its player lose for a cost they did not pay (the Pacts). */
    public static boolean losesUnlessPaid(String card) {
        forge.item.PaperCard paper = forge.StaticData.instance().getCommonCards().getCard(card);
        if (paper != null) {
            for (java.util.Map.Entry<String, String> part : paper.getRules().getMainPart().getVariables()) {
                if (part.getValue().contains("LosesGame") && part.getValue().contains("UnlessCost$")) {
                    return true;
                }
            }
        }
        return false;
    }

    /** A spell's own "copy it" trigger has no words in the engine (Make Disappear's casualty): what it does. */
    public static String copiesItself(String text, forge.game.spellability.SpellAbility sa) {
        if (sa == null || sa.getTrigger() == null || sa.getApi() != forge.game.ability.ApiType.CopySpellAbility
                || !sa.getTrigger().getParamOrDefault("TriggerDescription", "").isBlank()) {
            return text;
        }
        return "Copy " + PlainWords.said(sa.getHostCard()) + "."
                + (sa.hasParam("MayChooseTarget") ? " You may choose new targets for the copy." : "");
    }

    /** What not paying costs [player], said to them: "(or: Bree loses 2 life.)" is "(or you lose 2 life.)". */
    public static String orYouLose(String text, String player) {
        return text.replaceAll("\\(or: " + Pattern.quote(player) + " loses (\\d+) life", "(or you lose $1 life");
    }

    private static final Pattern ATTACH_TO = Pattern.compile("^(.+) - Select a card to attach to\\.$");

    /** "Hyena Umbra - Select a card to attach to.": what an Aura enchants, or anything else is attached to. */
    public static String attachWords(String title, java.util.function.Predicate<String> isAura) {
        Matcher m = title == null ? null : ATTACH_TO.matcher(title);
        if (m == null || !m.matches()) {
            return title;
        }
        return "Choose what " + m.group(1) + (isAura.test(m.group(1)) ? " enchants" : " is attached to");
    }

    /** The engine's "Choose card(s) to put into Battlefield", by how many and [type] ("Creature", or null). */
    public static String ontoBattlefield(String title, int max, String type) {
        if (!"Choose card(s) to put into Battlefield".equals(title)) {
            return title;
        }
        String one = type != null && type.matches("Artifact|Creature|Enchantment|Land|Permanent|Planeswalker")
                ? type.toLowerCase(Locale.ROOT) : "card";
        return "Put " + (max == 1 ? PlainWords.withArticle(one) : one + "s") + " onto the battlefield";
    }

    private static final Pattern REVEALING = Pattern.compile("^(.+?) - Revealing cards? from\\s+(.+?):?\\s*$");
    private static final Pattern PICKED = Pattern.compile("^(.+?) picked card\\(s\\) from\\s+(.+?):?\\s*$");
    private static final Pattern TRANSFORMED = Pattern.compile("^Transformed cards in\\s*$", Pattern.CASE_INSENSITIVE);
    private static final Pattern LEAVES = Pattern.compile(
            "^(.+?) leaves (?:the )?(.+?)'s ([A-Za-z]+):\\s*(.+?)\\s*$");
    private static final Pattern SUSPENDED = Pattern.compile(
            "^(.+?) is suspended with (\\d+) time counters? in\\s*(.*?)\\s*$");

    /** "Suspended with 1 time counter." for the engine's suspend reveal; null for any other. */
    public static String suspendedSaid(String message) {
        Matcher m = SUSPENDED.matcher(message == null ? "" : message.replaceAll("\\s+", " ").trim());
        return m.matches() ? "Suspended with " + m.group(2) + " time counter" + ("1".equals(m.group(2)) ? "" : "s") + "."
                : null;
    }

    /** Whether a reveal is the engine's "Transformed cards in" (a card changed in place). */
    public static boolean changedReveal(String message, boolean addSuffix) {
        return addSuffix && message != null && TRANSFORMED.matcher(message.replaceAll("\\s+", " ").trim()).matches();
    }

    /** The owner's choice: "Skanos, Dragon Vassal specialized into Skanos, White Dragon Vassal." */
    public static String specializedInto(String before, String now) {
        return before + " specialized into " + now + ".";
    }

    private static final Pattern PICKED_VALUE = Pattern.compile("^(.+?) picked (.+)$");

    /**
     * (AGENTS UI-011, the word list) Forge's
     * own sentence for a choice it tells the players ("Alice picked Goblin",
     * its MessageUtil's lblPlayerPickedChosen, for a creature type chosen
     * and the like) with our verb: "Alice chose Goblin". Anything else as it is.
     */
    public static String chose(String forgeWords) {
        if (forgeWords == null) {
            return null;
        }
        Matcher m = PICKED_VALUE.matcher(forgeWords);
        return m.matches() ? m.group(1) + " chose " + m.group(2) : forgeWords;
    }

    /** The owner's choice: "Bushi Tenderfoot flipped into Kenzo the Hardhearted." */
    public static String flippedInto(String before, String now) {
        return before + " flipped into " + now + ".";
    }

    /** The owner's choice: "A face-down card was turned face up: Grizzly Bears." */
    public static String turnedFaceUp(String now) {
        return "A face-down card was turned face up: " + now + ".";
    }

    /**
     * The title of a
     * reveal (its tray and its play-log line), from Forge's message:
     * [message] Forge's words (null or blank: none), [addSuffix] Forge's "add
     * where" flag, [whose] "your" / "Alice's", [zone] our zone word
     * ("battlefield"). "Looking at Alice's hand", "Alice's transformed
     * cards", "A face-down card left Alice's battlefield for their
     * graveyard", "Ancestral Vision is suspended in Alice's exile with four
     * time counters", "Goblin Ringleader revealed cards from your library",
     * "Alice chose cards from Bob's library" (Forge says "picked"; the
     * word list says "Choose", the owner's choice); anything else: Forge's words (and
     * where), tidied.
     */
    public static String revealTitle(String message, boolean addSuffix, String whose, String zone) {
        String where = whose + " " + zone;
        if (message == null || message.isBlank()) {
            return "Looking at " + where;
        }
        String m = message.replaceAll("\\s+", " ").trim();
        if (addSuffix && TRANSFORMED.matcher(m).matches()) {
            return PlainWords.capital(whose) + " transformed cards";
        }
        String full = addSuffix ? m + " " + where : m;
        Matcher revealing = REVEALING.matcher(full);
        if (revealing.matches()) {
            return revealing.group(1).trim() + " revealed cards from " + revealing.group(2).trim();
        }
        Matcher picked = PICKED.matcher(full);
        if (picked.matches()) {
            return picked.group(1).trim() + " chose cards from " + picked.group(2).trim();
        }
        Matcher leaves = LEAVES.matcher(full);
        if (leaves.matches()) {
            String card = leaves.group(1).trim();
            String owner = leaves.group(2).trim();
            String to = leaves.group(4).trim();
            if (to.startsWith(owner + "'s ")) {
                to = "their " + to.substring(owner.length() + 3);
            }
            return (card.toLowerCase(Locale.ROOT).startsWith("face-down") ? "A " + Character.toLowerCase(card.charAt(0)) + card.substring(1) : card) + " left "
                    + owner + "'s " + leaves.group(3).toLowerCase(Locale.ROOT) + " for " + to;
        }
        Matcher suspended = SUSPENDED.matcher(full);
        if (suspended.matches()) {
            int n = Integer.parseInt(suspended.group(2));
            String in = suspended.group(3).trim();
            return suspended.group(1).trim() + " is suspended" + (in.isEmpty() ? "" : " in " + in) + " with "
                    + PlainWords.count(n, "time counter");
        }
        return PlainWords.tidy(full.replace(" the " + whose + " ", " " + whose + " "));
    }

    /**
     * Why: "to cast Wren's Run Vanquisher for {1}{G}
     * instead of {4}{G}", or, with no cheaper price to name, "to pay for
     * Wren's Run Vanquisher".
     */
    public static String revealWhy(String card, boolean spell, String paid, String instead) {
        if (spell && paid != null && instead != null && !paid.isBlank() && !instead.isBlank()
                && !paid.equals(instead)) {
            return "to cast " + card + " for " + paid + " instead of " + instead;
        }
        return "to pay for " + card;
    }
}
