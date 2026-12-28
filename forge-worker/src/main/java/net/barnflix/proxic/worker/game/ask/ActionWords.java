package net.barnflix.proxic.worker.game.ask;

import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.report.PlainWords;

import java.util.List;

/**
 * What an action, a cast or a cost is called in the menu line a player reads, and the words of other small questions.
 */
public final class ActionWords {

    private ActionWords() {
    }

    // --- Spec 0113: the question words, as plain functions -------------------------------

    private static final java.util.regex.Pattern PLAY_LAND_BY =
            java.util.regex.Pattern.compile("^Play land by (.+?)$");
    private static final java.util.regex.Pattern CAST_BY = java.util.regex.Pattern.compile(
            "^(.*?)\\s*\\bby ([A-Z][^()]*?)\\s*(\\((by paying [^)]*?)(?: instead of paying (?:its|this spell's) mana cost)?\\))?"
                    + "\\s*(\\((may [^)]*)\\))?\\s*$");
    static final java.util.regex.Pattern POWER_TOUGHNESS = java.util.regex.Pattern.compile(
            "^(?:(.+?) - )?((?:Legendary |Snow |Artifact |Enchantment |Kindred |Tribal )*Creature)(?: [A-Z][A-Za-z' ]*?)?"
                    + " (\\d+|\\*) / (\\d+|\\*)$");

    /**
     * Spec 0113 (W1-219, W1-262, W1-331, W1-332, W1-350) -- what an action
     * does, in its menu line, from Forge's SpellAbility text with the name
     * taken off: "Creature 3 / 1" is "3/1 creature"; "Play land by Courser of
     * Kruphix" is "Play this land from the top of your library (Courser of
     * Kruphix)"; "... by Bolas's Citadel (by paying 1 life ...)" is "Cast it by
     * paying 1 life (Bolas's Citadel)"; "Creature 4 / 3 by Stomp" for an
     * adventurer in exile is "Cast it from exile (after Stomp)"; "Grizzly
     * Bears - Creature 2 / 2" is "Grizzly Bears, a 2/2 creature". [zone] where
     * the card is now (our word); [adventure] its adventure's name, or null.
     */
    public static String actionWords(String what, String zone, String adventure) {
        if (what == null || what.isBlank()) {
            return what;
        }
        String w = what.replaceAll("(?<=\\S) \\(\\d+\\)", "").replaceAll("\\s{2,}", " ").trim();
        String from = zone == null ? "" : switch (zone) {
            case "library" -> " from the top of your library";
            case "exile" -> " from exile";
            case "graveyard" -> " from your graveyard";
            default -> "";
        };
        java.util.regex.Matcher land = PLAY_LAND_BY.matcher(w);
        if (land.matches()) {
            return "Play this land" + from + " (" + land.group(1).trim() + ")";
        }
        java.util.regex.Matcher by = CAST_BY.matcher(w);
        if (by.matches() && !by.group(2).isBlank()) {
            String source = by.group(2).trim();
            String rest = by.group(1).trim();
            if (by.group(4) != null) {
                return "Cast it " + by.group(4).trim() + " (" + source + ")";
            }
            if (adventure != null && adventure.equals(source)) {
                return "Cast it" + from + " (after " + source + ")";
            }
            java.util.regex.Matcher face = POWER_TOUGHNESS.matcher(rest);
            if (face.matches() && face.group(1) != null) {
                return creatureWords(face) + " (" + source + ")";
            }
            return "Cast it" + from + " (" + source + ")";
        }
        java.util.regex.Matcher pt = POWER_TOUGHNESS.matcher(w);
        if (pt.matches()) {
            return pt.group(1) != null ? creatureWords(pt)
                    : pt.group(3) + "/" + pt.group(4) + " " + pt.group(2).toLowerCase(java.util.Locale.ROOT);
        }
        return w;
    }

    /** "Grizzly Bears, a 2/2 creature". */
    private static String creatureWords(java.util.regex.Matcher m) {
        return m.group(1).trim() + ", a " + m.group(3) + "/" + m.group(4) + " "
                + m.group(2).toLowerCase(java.util.Locale.ROOT);
    }

    /** W1-178 -- "Keep this hand of 7 cards, or mulligan?" */
    public static String keepWords(int cards) {
        return "Keep this hand of " + PlainWords.count(cards, "card") + ", or mulligan?";
    }

    /** W1-179 -- "Choose a card to put on the bottom (2 to go)." */
    public static String tuckWords(int toGo) {
        return "Choose a card to put on the bottom (" + PlainWords.number(toGo) + " to go).";
    }

    /** W1-220 -- "Costs {1} less (Goblin Electromancer and Baral)"; no cards named: the change alone. */
    public static String costWhyWords(String change, java.util.List<String> by) {
        return by == null || by.isEmpty() ? change : change + " (" + PlainWords.and(by) + ")";
    }

    /**
     * W1-182 -- "New target for the copy of Lightning Bolt (now targeting
     * Bob). Or pass to keep its targets." ([copy] a copy's; [now] its targets
     * by name; [optional] a pass keeps them.)
     */
    public static String newTargetWords(String card, boolean copy, java.util.List<String> now, boolean optional) {
        return "New target for " + (copy ? "the copy of " : "") + card
                + (now.isEmpty() ? "" : " (now targeting " + PlainWords.and(now) + ")") + "."
                + (optional ? " Or pass to keep its targets." : "");
    }

    /** W1-003 -- a spell or an ability on the stack, as a target: "Lightning Bolt on the stack", "Prodigal Pyromancer's ability". */
    public static String onStackWords(String card, boolean spell) {
        if (card == null || card.isBlank()) {
            return spell ? "A spell on the stack" : "An ability on the stack";
        }
        return spell ? card + " on the stack" : card + "'s ability";
    }

    /** W1-184 -- "How much damage goes to Bob? (Five left to divide.)", by the ability's kind (Forge's ApiType). */
    public static String divideWords(String api, String target, int left) {
        String asked = switch (api) {
            case "DealDamage" -> "How much damage goes to " + target + "?";
            case "PreventDamage" -> "How much damage do you prevent for " + target + "?";
            case "PutCounter" -> "How many counters go on " + target + "?";
            default -> "How much goes to " + target + "?";
        };
        return asked + " (" + PlainWords.capitalNumber(left) + " left to divide.)";
    }

    /** W1-193 -- "First of 2 mana from Manamorphose: which color?" ([source] null: no card). */
    public static String manaComboWords(String source, int n, int of, boolean different) {
        String from = source == null || source.isBlank() ? "" : " from " + source;
        if (of == 1) {
            return "Which color" + (from.isEmpty() ? "" : " of mana" + from) + "?";
        }
        String nth = n >= 1 && n <= 10 ? ORDINALS[n - 1] : "Number " + n;
        return nth + " of " + PlainWords.number(of) + " mana" + from
                + (different ? ", each a different color" : "") + ": which color?";
    }

    private static final String[] ORDINALS = {"First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh",
        "Eighth", "Ninth", "Tenth"};

    /** W1-212, W1-260 -- Forge's "Kicker – {2}{R}" (OptionalCostValue's en dash) as "Kicker {2}{R}". */
    public static String optionalCostWords(String forge) {
        return forge == null ? null : forge.replaceAll("\\s*[–—]\\s*", " ").replaceAll("\\s+-\\s+", " ").trim();
    }

    /** W1-198 -- "Fact or Fiction: choose a pile."; no card: "Choose a pile.", never "Choose: choose ...". */
    public static String asked(String card, String question) {
        return card == null || card.isBlank() ? PlainWords.capital(question) : card + ": " + question;
    }

    /** Spec 0113 (W1-218) -- "Ante isn't played, so every copy of A and B was taken out of your deck." */
    public static String anteWords(java.util.List<String> names) {
        return "Ante isn't played, so every copy of " + PlainWords.and(names) + " was taken out of your deck.";
    }
}
