package net.barnflix.proxic.worker.game.ask;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Spec 0245 (Phase 12 Decision 107 S10) -- what becomes of two piles, for a
 * reader who did not cast the card: "Put one pile into your hand and the other
 * into your graveyard." is the caster's text, so Alice, splitting Bob's Fact
 * or Fiction, reads "Bob puts one pile into their hand and the other into their
 * graveyard." Only the sentences known here are said; a card with none of them
 * (Raging River's left and right) gets no line at all, never a wrong one.
 */
final class PileWords {

    private PileWords() {
    }

    /** One known sentence, and how it is said: the caster's name, or "They" once it was said. */
    private record Rule(Pattern printed, Function<Matcher, String> acts, String said, boolean aboutReader) {
    }

    /** [verb]: the caster does it ("puts" / "they put"); null: they may. */
    private static Rule act(String printed, String act) {
        return new Rule(Pattern.compile(printed), m -> theirs(m.replaceFirst(act)), null, false);
    }

    /** A sentence with its own words for the reader. */
    private static Rule said(String printed, String said, boolean aboutReader) {
        return new Rule(Pattern.compile(printed), null, said, aboutReader);
    }

    private static final List<Rule> RULES = List.of(
            // "{put}": "puts" after the name, "put" after "They".
            act("Put ((?:one pile|that pile|the rest|(?:the|all) cards (?:in|from) [a-z ]+?|a card from the chosen pile)"
                    + " (?:into|onto) [^.]+?), then put ([^.]+)\\.", "{put} $1, then {put} $2."),
            act("Put ((?:one pile|that pile|the rest|(?:the|all) cards (?:in|from) [a-z ]+?)"
                    + " (?:into|onto) [^.]+)\\.", "{put} $1."),
            act("Exile one of those piles\\.", "{exile} one of those piles."),
            act("Search the other pile for a card, put it into your hand, then shuffle ([^.]+)\\.",
                    "{search} the other pile for a card, {put} it into your hand, then {shuffle} $1."),
            act("Look at the cards in the other pile\\.", "{look} at the cards in the other pile."),
            act("You may ((?:play lands and cast spells|cast a spell) from [^.]+)\\.", "may $1."),
            said("If you cast a spell this way, you cast it without paying its mana cost\\.",
                    "If they cast a spell this way, they cast it without paying its mana cost.", false),
            // The reader is the one who chooses or loses something: a two-player game's only other player.
            said("Exile the pile of an opponent's choice and return the other to the battlefield\\.",
                    "The pile you choose is exiled and the other returns to the battlefield.", false),
            said("Destroy all creatures in the pile of that player's choice\\.",
                    "All creatures in the pile you choose are destroyed.", false),
            said("They can't be regenerated\\.", "They can't be regenerated.", false),
            said("That player sacrifices all permanents in the pile of their choice\\.",
                    "You sacrifice all permanents in the pile you choose.", true),
            said("Only creatures in the pile of their choice can attack this turn\\.",
                    "Only creatures in the pile you choose can attack this turn.", false),
            said("Only creatures in the chosen piles can block this turn\\.",
                    "Only creatures in the chosen piles can block this turn.", false),
            said("Destroy all lands in the chosen piles\\.", "Destroy all lands in the chosen piles.", false),
            said("Tap all lands in the other piles\\.", "Tap all lands in the other piles.", false),
            said("Each opponent sacrifices the creatures in their chosen pile\\.",
                    "You sacrifice the creatures in the pile {caster} chooses.", true));

    private static final Pattern VERB = Pattern.compile("\\{(put|exile|search|look|shuffle)\\}");
    private static final Pattern STILL_YOURS = Pattern.compile("\\b(?:you|your|yours|opponent|opponents)\\b",
            Pattern.CASE_INSENSITIVE);

    private static String theirs(String text) {
        return text.replaceAll("\\byour\\b", "their");
    }

    /**
     * What becomes of the piles, from the first of [texts] that says it, for a
     * reader other than [caster]; null when none does. [playing]: the reader
     * answers for another player, so nothing here is said of "you" who loses it.
     */
    static String toOthers(List<String> texts, String caster, boolean playing) {
        for (String text : texts) {
            String said = text == null ? null : toOthers(text, caster, playing);
            if (said != null) {
                return said;
            }
        }
        return null;
    }

    private static String toOthers(String text, String caster, boolean playing) {
        List<String> out = new ArrayList<>();
        boolean named = false;
        for (String line : text.replace("\\n", "\n").split("\\R")) {
            if (!line.contains("pile")) {
                continue;
            }
            for (String sentence : line.split("(?<=\\.)\\s+")) {
                for (Rule rule : RULES) {
                    Matcher m = rule.printed().matcher(sentence.trim());
                    if (!m.matches()) {
                        continue;
                    }
                    if (rule.said() != null) {
                        if (rule.aboutReader() && playing) {
                            return null;
                        }
                        out.add(rule.said().replace("{caster}", caster));
                        break;
                    }
                    boolean first = !named;
                    String act = VERB.matcher(rule.acts().apply(m))
                            .replaceAll(v -> v.group(1) + (first ? "search".equals(v.group(1)) ? "es" : "s" : ""));
                    if (STILL_YOURS.matcher(act).find()) {
                        return null;
                    }
                    out.add((first ? caster : "They") + " " + act);
                    named = true;
                    break;
                }
            }
        }
        // "They can't be regenerated" alone says nothing of the piles.
        return out.isEmpty() || out.get(0).startsWith("They can't") ? null : String.join(" ", out);
    }
}
