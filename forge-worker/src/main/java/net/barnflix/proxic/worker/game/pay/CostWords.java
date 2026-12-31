package net.barnflix.proxic.worker.game.pay;

import net.barnflix.proxic.worker.game.report.PlainWords;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The owner's choice: the words of a cost asked as one
 * move: "Pay 1 life and sacrifice Polluted Delta?", "Pay 1 life and sacrifice
 * which creature?". Built from the questions MatchCostDecision writes for each
 * part, as plain functions. Words only: nothing here knows a game.
 */
final class CostWords {

    private CostWords() {
    }

    /** "Yawgmoth: draw a card" -- a name in front of the act. */
    private static final Pattern NAMED = Pattern.compile("^[^:?]{1,80}: (?=[a-z])");
    /** "Remove 10 oil counters (2 more): from which permanent?" -- one click at a time. */
    private static final Pattern MORE = Pattern.compile("(?: \\([^)]* more\\))?: from which");
    private static final Pattern ONE = Pattern.compile(" (?:an?|another) (?=[^ ])");
    private static final Pattern SEVERAL = Pattern.compile("^(\\w+) (\\d+) ");
    /** Where "the creature" ends in "which creature you control", "which card from your hand". */
    private static final Pattern NOUN_END = Pattern.compile(
            " (?:you|your|from|to|on|with|without|that|at|and|of|in|into|named|an opponent) ?");
    private static final Set<String> VERBS = Set.of("sacrifice", "discard", "exile", "tap", "untap", "return",
            "reveal", "behold");

    /** What a part does, from its yes or no: "Pay 1 life? You have 20." is "pay 1 life". */
    static String clause(String question) {
        String q = question == null ? "" : question.trim();
        int end = q.indexOf('?');
        q = (end >= 0 ? q.substring(0, end) : q).trim();
        q = NAMED.matcher(q).replaceFirst("");
        return lower(q.endsWith(".") ? q.substring(0, q.length() - 1) : q);
    }

    /** What a part asks, from its instruction: "Sacrifice another creature." is "sacrifice which creature". */
    static String which(String instruction) {
        String q = instruction == null ? "" : instruction.trim();
        q = MORE.matcher(q).replaceFirst(" from which");
        q = NAMED.matcher(q).replaceFirst("");
        q = q.endsWith(".") || q.endsWith("?") ? q.substring(0, q.length() - 1) : q;
        q = lower(q);
        if (q.contains(" which ")) {
            return q;
        }
        Matcher several = SEVERAL.matcher(q);
        if (several.find()) {
            return several.group(1) + " which " + q.substring(several.start(2));
        }
        return ONE.matcher(q).replaceFirst(" which ");
    }

    /** One window's title: the other parts in the card's order, then the choice, which pays them all. */
    static String title(List<String> parts, String last) {
        List<String> all = new ArrayList<>(parts);
        if (last != null) {
            all.add(last);
        }
        // "Exile Ox and all 8 cards from your graveyard?": the long part last, or it swallows the other.
        all.sort(java.util.Comparator.comparing(part -> part.matches("(?i)\\w+ all \\d.*")));
        // "Sacrifice Swamp and which creature?": one verb for parts that share it.
        for (int i = all.size() - 1; i > 0; i--) {
            String verb = all.get(i).split(" ", 2)[0];
            if (VERBS.contains(verb) && all.get(i - 1).startsWith(verb + " ")) {
                all.set(i, all.get(i).substring(verb.length() + 1));
            }
        }
        return PlainWords.capital(PlainWords.and(all)) + "?";
    }

    /** The button of a window with [parts] parts and nothing to choose. */
    static String payAll(int parts) {
        return parts == 2 ? "Pay both" : "Pay all";
    }

    /**
     * The line under a choice. [needed] cards are chosen (0: a total, the
     * player says when); [last]: no choice comes after it, so it pays the
     * [parts] parts, after the mana if any is due.
     */
    static String line(String which, int needed, boolean last, int parts, boolean mana) {
        String click;
        if (which != null && which.contains(" counters from which ")) {
            click = "Click a permanent for each counter.";
        } else if (needed == 1) {
            int at = which == null ? -1 : which.indexOf(" which ");
            String noun = at < 0 ? "card" : which.substring(at + " which ".length());
            Matcher end = NOUN_END.matcher(noun);
            click = "Click the " + (end.find() ? noun.substring(0, end.start()) : noun) + ".";
        } else {
            click = needed == 0 ? "Choose them, then Done." : "Choose " + needed + ", then Done.";
        }
        if (!last) {
            return click + " Nothing is paid until everything is chosen.";
        }
        if (mana) {
            return click + " Then pay the mana.";
        }
        return click + (parts == 2 ? " That pays both." : " That pays it all.");
    }

    /**
     * A part whose cards are already chosen, for the next question's title:
     * "discard Swamp", "exile Shock and Bolt", "discard 4 cards".
     */
    static String chosen(String which, List<String> names) {
        String verb = which == null ? "" : which.trim().split(" ", 2)[0].toLowerCase(Locale.ROOT);
        if (!VERBS.contains(verb) || names.isEmpty()) {
            return null;
        }
        return verb + " " + (names.size() > 3 ? PlainWords.count(names.size(), "card") : PlainWords.and(names));
    }

    private static String lower(String text) {
        return text.isEmpty() ? text : Character.toLowerCase(text.charAt(0)) + text.substring(1);
    }
}
