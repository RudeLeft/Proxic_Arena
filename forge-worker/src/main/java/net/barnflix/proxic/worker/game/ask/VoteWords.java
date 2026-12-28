package net.barnflix.proxic.worker.game.ask;

import net.barnflix.proxic.worker.game.report.ActionReports;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Spec 0243 (Phase 12 Decision 106, S7 A) -- what lets a player vote again, in
 * the window that asks: "Ballot Broker lets you vote an additional time.",
 * "Your two Ballot Brokers let you vote up to two additional times." Words
 * only; who may vote, and how often, is the game's.
 */
public final class VoteWords {

    private static final String[] NUMBER = {"", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
        "ten"};

    private VoteWords() {
    }

    /** [from] each card that gives an extra vote, by name, and how many of it; [most] how many more times they may vote. */
    public static String extra(Map<String, Integer> from, int most) {
        String times = most == 1 ? "an additional time" : "up to " + number(most) + " additional times";
        if (from.isEmpty()) {
            return "You may vote " + times + ".";
        }
        List<String> names = new ArrayList<>();
        int cards = 0;
        for (Map.Entry<String, Integer> one : from.entrySet()) {
            cards += one.getValue();
            // The first of several names, or of one: "your two Ballot Brokers".
            names.add(one.getValue() == 1 ? one.getKey()
                    : "your " + number(one.getValue()) + " " + ActionReports.pluralName(one.getKey()));
        }
        String who = names.size() == 1 ? names.get(0)
                : String.join(", ", names.subList(0, names.size() - 1)) + " and " + names.get(names.size() - 1);
        return Character.toUpperCase(who.charAt(0)) + who.substring(1) + (cards == 1 ? " lets" : " let")
                + " you vote " + times + ".";
    }

    private static String number(int n) {
        return n > 0 && n < NUMBER.length ? NUMBER[n] : String.valueOf(n);
    }
}
