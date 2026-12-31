package net.barnflix.proxic.worker.game.pay;

import forge.card.MagicColor;
import forge.card.mana.ManaAtom;
import forge.game.cost.CostTap;
import forge.game.spellability.SpellAbility;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Which mana a source is worth asking about while something is being paid (the owner's choice): only
 * the colors the cost can still use, each once, by the ability that costs the player nothing if there
 * is one. With 1 left there is nothing to ask.
 */
final class ManaWays {

    /** One color [ability] can make for this payment. */
    record Way(SpellAbility ability, byte color) {
        /** "Red", and what it costs besides tapping: "Red: Pay 1 energy". */
        String words() {
            String extra = extra(ability);
            return PlainName.of(color) + (extra.isEmpty() ? "" : ": " + extra);
        }
    }

    /** Cards that look at which mana was spent on them: there every color stays a choice. */
    private static final Pattern COUNTS = Pattern.compile("(?i)\\bspent\\b|sunburst|converge");

    private ManaWays() {
    }

    static boolean countsColors(SpellAbility paidFor) {
        return paidFor != null && paidFor.getHostCard() != null
                && COUNTS.matcher(paidFor.getHostCard().getOracleText()).find();
    }

    /** Whether choosing the color chooses everything: each makes 1 mana, and none of several does more with it. */
    static boolean colorIsAll(List<SpellAbility> usable) {
        return usable.stream().allMatch(ManaWays::makesOne)
                && (usable.size() == 1 || usable.stream().noneMatch(ManaWays::helpsTheSpell));
    }

    /** Mana that does something for the spell it pays for (Cavern of Souls: it can't be countered). */
    private static boolean helpsTheSpell(SpellAbility ability) {
        return ability.getAllManaParts().stream().anyMatch(mana -> mana.isCannotCounterPaidWith()
                || mana.addKeywords(null) || mana.addsCounters(null) || mana.getTriggersWhenSpent());
    }

    private static boolean makesOne(SpellAbility ability) {
        return ability.getAllManaParts().size() == 1 && ability.amountOfManaGenerated(true) == 1;
    }

    /**
     * [canUse]: the colors that can pay any part; [needed]: those the cost asks for by name. A color
     * that only pays the generic part is worth no more than another, unless the card [counts] them.
     */
    static List<Way> of(List<SpellAbility> usable, byte canUse, byte needed, boolean counts) {
        List<Way> named = new ArrayList<>();
        List<Way> generic = new ArrayList<>();
        for (boolean free : new boolean[] {true, false}) {
            for (SpellAbility ability : usable) {
                if (isFree(ability) != free) {
                    continue;
                }
                for (byte color : ManaAtom.MANATYPES) {
                    if ((canUse & color) == 0 || !ability.canProduce(MagicColor.toShortString(color))) {
                        continue;
                    }
                    List<Way> into = counts || (needed & color) != 0 ? named : generic;
                    if (into.stream().noneMatch(way -> way.color() == color)) {
                        into.add(new Way(ability, color));
                    }
                }
            }
        }
        // Generic mana is worth offering only where it is free and a named color is not.
        boolean namedIsFree = named.stream().anyMatch(way -> isFree(way.ability()));
        if (!generic.isEmpty() && (named.isEmpty() || !namedIsFree && isFree(generic.get(0).ability()))) {
            named.add(generic.get(0));
        }
        return named;
    }

    /** Only tapping it: no life, no energy, no damage. */
    private static boolean isFree(SpellAbility ability) {
        return ability.getSubAbility() == null
                && (ability.getPayCosts() == null || ability.getPayCosts().hasOnlySpecificCostType(CostTap.class));
    }

    /** What an ability asks or does besides tapping for the mana, in the card's words. */
    static String extra(SpellAbility ability) {
        String words = String.valueOf(ability);
        int colon = words.indexOf(": ");
        String cost = colon < 0 ? "" : words.substring(0, colon).replaceFirst("^\\{T}(, )?", "");
        int energy = cost.split("\\{E}", -1).length - 1;
        cost = cost.replaceFirst("(\\{E})+", energy + " energy");
        int stop = words.indexOf(". ", Math.max(colon, 0));
        String then = stop < 0 ? "" : words.substring(stop + 2).trim();
        return cost + (cost.isEmpty() || then.isEmpty() ? "" : ". ") + then;
    }

    /** "Red", "Colorless". */
    private static final class PlainName {
        static String of(byte color) {
            String name = color == (byte) ManaAtom.COLORLESS ? "colorless" : MagicColor.toLongString(color);
            return Character.toUpperCase(name.charAt(0)) + name.substring(1);
        }
    }
}
