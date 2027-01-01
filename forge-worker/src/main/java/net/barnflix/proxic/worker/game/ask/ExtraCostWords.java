package net.barnflix.proxic.worker.game.ask;

import forge.game.cost.Cost;
import forge.game.keyword.Keyword;
import forge.game.keyword.KeywordInterface;
import forge.game.spellability.OptionalCostValue;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.report.PlainWords;

/**
 * An extra cost offered while a spell is cast, asked by what it does ("Promise a gift? Your opponent
 * draws a card.") where the engine names only the keyword ("Promise Gift Gift something").
 */
final class ExtraCostWords {

    private static final java.util.regex.Pattern POWER = java.util.regex.Pattern.compile("[pP]owerGE(\\d+)");

    private ExtraCostWords() {
    }

    /** A cost's question, the line under it and its yes button. */
    record Asked(String title, String line, String yes) {
        String[] titleAndLine() {
            return new String[] {title, line};
        }
    }

    /** The question for one optional cost of [sa]; null where the engine's words say it (Kicker, Buyback). */
    static Asked of(SpellAbility sa, OptionalCostValue value) {
        String card = sa.getHostCard().getName();
        return switch (value.getType()) {
            case PromiseGift -> {
                SpellAbility gift = sa.getAdditionalAbility("GiftAbility");
                String what = gift == null ? null : gift.getParam("GiftDescription");
                yield new Asked("Promise a gift?", what == null ? "" : PlainWords.gift(null, what), "Promise it");
            }
            case Retrace -> new Asked("Discard a land to cast it?",
                    "That is how " + card + " is cast from your graveyard.", "Discard a land");
            case Jumpstart -> new Asked("Discard a card to cast it?",
                    card + " is cast from your graveyard, then exiled.", "Discard a card");
            case Bargain -> new Asked("Bargain?", "Sacrifice an artifact, enchantment or token.", "Bargain");
            case Teamwork -> {
                java.util.regex.Matcher power = POWER.matcher(String.valueOf(value.getCost().getCostParts().get(0).getType()));
                yield new Asked("Use teamwork?", power.find()
                        ? "Tap other creatures with " + power.group(1) + " power in all." : "", "Use teamwork");
            }
            default -> null;
        };
    }

    /** The question for a keyword's cost paid once or not at all; null where the engine's words are kept. */
    static Asked once(SpellAbility sa, KeywordInterface keyword, Cost cost) {
        if (cost == null || keyword.getKeyword() == null) {
            return null;
        }
        if (keyword.getKeyword() == Keyword.OFFSPRING) {
            String mana = cost.getTotalMana().toString().replaceFirst("^\\{(\\d+)}$", "$1");
            return new Asked("Pay " + mana + " more for offspring?", "You also get a 1/1 copy of it.",
                    "Pay " + mana + " more");
        }
        if (keyword.getKeyword() == Keyword.CONSPIRE) {
            return new Asked("Tap 2 creatures to copy it?",
                    "Each must share a color with " + sa.getHostCard().getName() + ".", "Tap 2 creatures");
        }
        if (keyword.getKeyword() == Keyword.CASUALTY) {
            return new Asked("Sacrifice a creature to copy it?",
                    sa.usesTargeting() ? "The copy can have a new target." : "", "Sacrifice");
        }
        return null;
    }

    /** Harmonize, asked as 1 click on the creature: the engine asks for a power, then yes or no, then the creature. */
    static final String HARMONIZE = "Tap a creature to pay less? You pay 1 less for each power it has.";
}
