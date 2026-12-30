package net.barnflix.proxic.worker.game.ask;

import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.report.ReportWords;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * The owner's choice: what lets a player vote again, in
 * the window that asks: "Ballot Broker lets you vote an additional time.",
 * "Your 2 Ballot Brokers let you vote up to 2 additional times." Words
 * only; who may vote, and how often, is the game's.
 */
public final class VoteWords {

    private VoteWords() {
    }

    /** [from] each card that gives an extra vote, by name, and how many of it; [most] how many more times they may vote. */
    public static String extra(Map<String, Integer> from, int most) {
        String times = most == 1 ? "an additional time" : "up to " + PlainWords.number(most) + " additional times";
        if (from.isEmpty()) {
            return "You may vote " + times + ".";
        }
        List<String> names = new ArrayList<>();
        int cards = 0;
        for (Map.Entry<String, Integer> one : from.entrySet()) {
            cards += one.getValue();
            // The first of several names, or of one: "your 2 Ballot Brokers".
            names.add(one.getValue() == 1 ? one.getKey()
                    : "your " + PlainWords.number(one.getValue()) + " " + ReportWords.pluralName(one.getKey()));
        }
        String who = names.size() == 1 ? names.get(0)
                : String.join(", ", names.subList(0, names.size() - 1)) + " and " + names.get(names.size() - 1);
        return Character.toUpperCase(who.charAt(0)) + who.substring(1) + (cards == 1 ? " lets" : " let")
                + " you vote " + times + ".";
    }
}
