package net.barnflix.proxic.worker.game.report;

import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * A cost in words.
 */
public final class CostSentences {

    private CostSentences() {
    }

    /**
     * Spec 0057, item 3 -- the button for a cost the player chooses to pay,
     * from the question the worker itself wrote ("Sacrifice Elvish
     * Eulogist?" -> "Sacrifice"; "Pay 2 life? You have 20." -> "Pay 2 life").
     * The worker owns these questions, so reading them is not the page
     * parsing a prompt (PROTO-006).
     */
    public static String costAct(String question) {
        String q = question == null ? "" : question.trim();
        Matcher pay = Pattern.compile("^Pay (\\d+|X) (life|energy)\\b").matcher(q);
        if (pay.find()) {
            return "Pay " + pay.group(1) + " " + pay.group(2);
        }
        // Spec 0208 (Canvas 32 v2) -- "Exile the top ten cards of your library?": "Exile ten".
        Matcher top = Pattern.compile("^Exile the top (\\w+) cards of your library\\?").matcher(q);
        if (top.find()) {
            return "Exile " + top.group(1);
        }
        Matcher damage = Pattern.compile("^Have .+ deal (\\d+|X) damage to you\\?").matcher(q);
        if (damage.find()) {
            return "Take " + damage.group(1) + " damage";
        }
        int space = q.indexOf(' ');
        String first = (space < 0 ? q : q.substring(0, space)).replace("?", "");
        return ACTS.contains(first) ? first : "Pay";
    }

    private static final Set<String> ACTS = Set.of(
            "Sacrifice", "Discard", "Exile", "Tap", "Untap", "Put", "Remove", "Return", "Exert", "Mill", "Flip",
            "Roll", "Unattach", "Reveal", "Forage");

    /**
     * Spec 0243 -- the engine's list of a cost's parts inside a sentence:
     * "Pay 1 life, Sacrifice another creature" is "pay 1 life, sacrifice
     * another creature". Only the word that begins a part is lowered.
     */
    public static String costInSentence(String cost) {
        Matcher part = COST_PART.matcher(cost == null ? "" : cost.trim());
        StringBuilder out = new StringBuilder();
        while (part.find()) {
            part.appendReplacement(out, Matcher.quoteReplacement(part.group().toLowerCase(Locale.ROOT)));
        }
        return part.appendTail(out).toString();
    }

    private static final Pattern COST_PART = Pattern.compile("(?:^|(?<=, )|(?<=, and ))(?:" + String.join("|", ACTS)
            + "|Pay|Blight|Behold|Collect|Choose|Reveal|Gain|Draw|You|Have|Add|Promise|Any|Cast)\\b");

    /**
     * Spec 0057, item 5 -- what discarding a card for its cycling, landcycling
     * or channel ability means, and what is lost: "Discard Forgotten Cave and
     * draw a card. You won't have it as a land."
     */
    public static String discardLine(String cardName, String effect, boolean land) {
        String does = effect == null ? "" : effect.trim();
        String lost = land ? "You won't have it as a land." : "You won't cast it.";
        if (does.isEmpty()) {
            return "Discard " + cardName + ". " + lost;
        }
        if (!does.endsWith(".")) {
            does = does + ".";
        }
        String lowered = PlainWords.lower(does);
        String line = lowered.equals(does)
                // Spec 0113 (W1-244) -- "Then {effect}", no colon.
                ? "Discard " + cardName + ". Then " + does
                : "Discard " + cardName + " and " + lowered;
        return line + " " + lost;
    }

    private static final Pattern WHERE_X = Pattern.compile(",? where X is the number of ([^.]+?)\\s*(\\.|$)");
    private static final Pattern BARE_X = Pattern.compile("(?<![{\\w])X(?![}\\w])");

    /**
     * Spec 0058, item 3 -- an X the game has counted, filled in: "deal X
     * damage to target creature, where X is the number of Goblins on the
     * battlefield." with 3 becomes "deal 3 damage to target creature (3
     * Goblins on the battlefield)." -- or, {@code brief}, "(3 Goblins)".
     * Text without "where X is the number of ..." comes back unchanged:
     * then nothing says what was counted.
     */
    public static String countedX(String text, int x, boolean brief) {
        if (text == null) {
            return null;
        }
        Matcher m = WHERE_X.matcher(text);
        if (!m.find()) {
            return text;
        }
        String what = m.group(1).trim();
        if (brief) {
            what = what.replaceFirst("\\s+on the battlefield$", "");
        }
        if (x == 1) {
            // "1 Goblin", "1 card in your hand": the first word, singular.
            what = what.replaceFirst("^(\\w+?)s\\b", "$1");
        }
        String before = BARE_X.matcher(text.substring(0, m.start())).replaceAll(String.valueOf(x));
        return before + " (" + x + " " + what + ")" + m.group(2) + text.substring(m.end());
    }

    /**
     * Spec 0058, item 3 -- an effect after "then", as the discard line says
     * it: "Gempalm Incinerator may deal 3 damage to target creature (3
     * Goblins)." becomes "deal 3 damage to a creature (3 Goblins)".
     */
    public static String thenWords(String effect, String cardName) {
        String t = effect == null ? "" : effect.trim();
        if (cardName != null) {
            t = t.replaceFirst("^" + Pattern.quote(cardName) + "\\s+(may\\s+)?", "");
        }
        t = t.replaceFirst("^(you may have it|you may|it)\\s+", "");
        // Only "target" before a thing: "a target of target spell" keeps its
        // noun (owner walk-through 2026-11-21, Spellskite).
        String noun = "(?<!\\b(?:any|a|an|the|new|another|each|its|their|one|that|this|same) )";
        String notNoun = "(?!(?:of|to|for|with|and|or)\\b)";
        t = t.replaceAll(noun + "\\btarget " + notNoun + "(?=[aeiouAEIOU])", "an ")
                .replaceAll(noun + "\\btarget " + notNoun, "a ");
        if (t.endsWith(".")) {
            t = t.substring(0, t.length() - 1);
        }
        return PlainWords.lower(t);
    }

    /**
     * Spec 0057, item 5 -- the title of the option that discards the card:
     * "Cycle it instead", "Swampcycle it instead", "Channel instead".
     */
    public static String discardTitle(String way, String keyword) {
        if ("cycling".equals(way)) {
            return "Cycle it instead";
        }
        if ("landcycling".equals(way)) {
            String k = keyword == null ? "" : keyword.trim();
            if (k.toLowerCase(Locale.ROOT).endsWith("cycling")) {
                return PlainWords.capital(k.substring(0, k.length() - "cycling".length()) + "cycle it instead");
            }
            return "Cycle it for a card instead";
        }
        String k = keyword == null ? "" : keyword.replaceAll("\\s*[—–-]\\s*$", "").trim();
        return (k.isEmpty() ? "Use this" : k) + " instead";
    }

    /**
     * Spec 0061, item 5 -- what the mana paid for an ability is for, after
     * "Pay {R}": {"to cycle Forgotten Cave", "Then Forgotten Cave goes to
     * your graveyard and you draw a card."}. `way`: "cycling" (cycling and
     * landcycling), "equip", "foretell", or anything else; `effect` the ability's words
     * (effectWords). An ability whose words read on after "to" ("Draw a
     * card.") is "to draw a card with Jayemdae Tome"; any other is "for
     * Prodigal Sorcerer's ability", its words the line under it. Index 1 is
     * null when there is no line.
     */
    public static String[] payFor(String way, String card, String effect) {
        String does = effect == null ? "" : effect.trim();
        if ("cycling".equals(way)) {
            String then = "Then " + card + " goes to your graveyard";
            if (!does.isEmpty()) {
                String lowered = PlainWords.lower(does);
                // Spec 0113 (W1-222) -- never "Then ... Then:".
                then = lowered.equals(does) ? card + " goes to your graveyard, then: " + does
                        : then + " and you " + lowered;
                if (!then.endsWith(".")) {
                    then += ".";
                }
            } else {
                then += ".";
            }
            return new String[] {"to cycle " + card, then};
        }
        if ("equip".equals(way)) {
            return new String[] {"to equip a creature with " + card, null};
        }
        // Spec 0258 item 19 -- "Pay {2} to foretell Saw It Coming".
        if ("foretell".equals(way)) {
            return new String[] {"to foretell " + card, null};
        }
        int stop = does.indexOf(". ");
        String first = stop < 0 ? does : does.substring(0, stop + 1);
        String bare = first.endsWith(".") ? first.substring(0, first.length() - 1) : first;
        String lowered = PlainWords.lower(bare);
        // Spec 0113 (W1-334) -- "You control target player ..." is no verb to follow "to": "to use Mindslaver".
        if (lowered.startsWith("you ")) {
            return new String[] {"to use " + card, does.isEmpty() ? null : does};
        }
        if (stop < 0 && !bare.isEmpty() && !lowered.equals(bare) && bare.length() <= 60) {
            // Spec 0113 (W1-335) -- "to regenerate River Boa", never "... River Boa with River Boa".
            return new String[] {"to " + lowered + (lowered.contains(card) ? "" : " with " + card), null};
        }
        return new String[] {"for " + card + "'s ability", does.isEmpty() ? null : does};
    }

    /**
     * Spec 0208 -- the engine's selection rules left inside a cost's words
     * ("Exile 1+ black cardwithTotalManaSymbols_Black_GE15 cards", "three
     * black FromTopGrave cards"): taken out, "1+" said as "one or more",
     * and the "card cards" they leave made one word. The question that pays
     * the cost says the rule in full ("... with 15 or more black mana symbols").
     */
    static String costFilters(String s) {
        if (s == null || !COST_FILTER.matcher(s).find()) {
            return s;
        }
        String out = COST_FILTER.matcher(s).replaceAll("");
        out = out.replaceAll("\\bcard cards\\b", "cards").replaceAll("\\b1\\+ ", "one or more ");
        return out;
    }

    private static final Pattern COST_FILTER = Pattern.compile(
            "\\s?(?:with(?:TotalManaSymbols_[A-Za-z]+_(?:GE|LE|EQ|GT|LT)\\d+|TotalCMC(?:EQ|GE|LE|GT|LT)[A-Za-z0-9]+"
                    + "|SharedCardType|TypesGE\\d+)|FromTopGrave|WithDifferentNames|WithSameName)(?![A-Za-z])");
}
