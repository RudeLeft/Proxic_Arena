package net.barnflix.proxic.worker.game.pay;

import forge.game.card.Card;
import forge.game.cost.PaymentDecision;
import forge.game.spellability.SpellAbility;

/**
 * Costs that need cards adding up to a number.
 */
final class CostTotals {

    private final MatchCostDecision decision;
    private final Card source;

    CostTotals(MatchCostDecision decision) {
        this.decision = decision;
        this.source = decision.getSource();
    }

    /**
     * A total the cards chosen must reach -- Forge's three counted inputs
     * (InputSelectCardsFromList "CMC", "ManaSymbols", "Types") and the check
     * HumanCostDecision.visit(CostExile) makes once they are chosen
     * (Expressions.compare). Nothing here decides what a card is worth:
     * Forge's own counts (CardLists.getTotalCMC, CardLists.getTotalChroma,
     * AbilityUtils.countCardTypesFromList) measure every choice.
     */
    static final class Total {
        enum Kind { MANA_VALUE, SYMBOLS, TYPES }

        final Kind kind;
        /** Forge's comparison: EQ, GE (LE, LT, GT for the mana symbols' form). */
        final String compare;
        /** The amount, as the card writes it ("X", "30", "15"). */
        final String amount;
        /** The mana symbols' colour, as the card names it ("Black"). */
        final String color;
        /** The amount worked out for this payment. */
        final int target;

        private Total(Kind kind, String compare, String amount, String color, int target) {
            this.kind = kind;
            this.compare = compare;
            this.amount = amount;
            this.color = color;
            this.target = target;
        }

        static Total manaValue(String amount, boolean orMore) {
            return new Total(Kind.MANA_VALUE, orMore ? "GE" : "EQ", amount, null, 0);
        }

        /** "Black", "GE15": fifteen or more black mana symbols. */
        static Total symbols(String color, String compareAndAmount) {
            return new Total(Kind.SYMBOLS, compareAndAmount.substring(0, 2), compareAndAmount.substring(2), color, 0);
        }

        static Total types(int n) {
            return new Total(Kind.TYPES, "GE", String.valueOf(n), null, n);
        }

        /** The amount worked out as Forge works it out (an announced X included). */
        Total resolved(Card source, SpellAbility sa) {
            int n = kind == Kind.TYPES ? target
                    : forge.game.ability.AbilityUtils.calculateAmount(source, amount, sa);
            return new Total(kind, compare, amount, color, n);
        }

        int measure(java.util.Collection<Card> cards) {
            return switch (kind) {
                case MANA_VALUE -> forge.game.card.CardLists.getTotalCMC(cards);
                case SYMBOLS -> forge.game.card.CardLists.getTotalChroma(cards, forge.card.MagicColor.fromName(color));
                case TYPES -> forge.game.ability.AbilityUtils.countCardTypesFromList(cards, false);
            };
        }

        boolean reached(int have) {
            return forge.util.Expressions.compare(have, compare, target);
        }

        /**
         * No card can lower a total, so once over an "exactly" or "at most"
         * total nothing chosen after can reach it: such a choice is refused
         * at the click, where Forge's input would let it through and then
         * not pay.
         */
        boolean overshoots(int have) {
            return switch (compare) {
                case "EQ", "LE" -> have > target;
                case "LT" -> have >= target;
                default -> false;
            };
        }

        /** "total mana value 3", "15 or more black mana symbols among their mana costs". */
        String goal() {
            String more = "GE".equals(compare) ? " or more" : "GT".equals(compare) ? " or more than that" : "";
            return switch (kind) {
                case MANA_VALUE -> "total mana value " + target + more;
                case SYMBOLS -> target + more + " " + color.toLowerCase(java.util.Locale.ROOT)
                        + " mana symbols among their mana costs";
                case TYPES -> target + more + " card types among them";
            };
        }

        /** "Mana value so far: 2 of 3." */
        String soFar(int have) {
            String what = switch (kind) {
                case MANA_VALUE -> "Mana value";
                case SYMBOLS -> capital(color.toLowerCase(java.util.Locale.ROOT)) + " mana symbols";
                case TYPES -> "Card types";
            };
            return what + " so far: " + have + " of " + target + ".";
        }

        /** Why a card is refused: "That would make the total mana value 5; it must be 3." */
        String tooMuch(int then) {
            return switch (kind) {
                case MANA_VALUE -> "That would make the total mana value " + then + "; it must be " + target + ".";
                case SYMBOLS -> "That would make " + then + " " + color.toLowerCase(java.util.Locale.ROOT)
                        + " mana symbols; the most is " + target + ".";
                case TYPES -> "That would make " + then + " card types; the most is " + target + ".";
            };
        }

        private static String capital(String s) {
            return s.isEmpty() ? s : Character.toUpperCase(s.charAt(0)) + s.substring(1);
        }
    }

    /**
     * Picking to a total (Fabrication Foundry, The Capitoline Triad, Baron
     * Helmut Zemo, Nethergoyf's escape): one card at a time, the count kept
     * in the question, a card that would go past an exact total refused with
     * the reason, and Done once Forge's own check holds -- at least [least]
     * cards and the total reached. A pass backs out, as everywhere.
     */
    PaymentDecision exileToTotal(forge.game.card.CardCollection list, int least, Total total) {
        return MatchCostDecision.paid(decision.choice("exile which " + cardsWord(list) + " with " + total.goal(), list, 0, true, () -> {
            PaymentDecision asked = askToTotal(list, least, total);
            return asked == null ? null : new java.util.ArrayList<>(asked.cards);
        }, MatchCostDecision.stillIn(list)));
    }

    private PaymentDecision askToTotal(forge.game.card.CardCollection list, int least, Total total) {
        forge.game.card.CardCollection chosen = new forge.game.card.CardCollection();
        String where = cardsWord(list);
        while (true) {
            int have = total.measure(chosen);
            boolean enough = chosen.size() >= least && total.reached(have);
            forge.game.card.CardCollection open = new forge.game.card.CardCollection();
            java.util.Map<String, String> why = new java.util.LinkedHashMap<>();
            for (Card card : list) {
                if (chosen.contains(card)) {
                    continue;
                }
                java.util.List<Card> with = new java.util.ArrayList<>(chosen);
                with.add(card);
                int then = total.measure(with);
                if (total.overshoots(then)) {
                    why.put("card:" + card.getId(), total.tooMuch(then));
                } else {
                    open.add(card);
                }
            }
            if (open.isEmpty() && chosen.isEmpty()) {
                return null;
            }
            MatchCostDecision.Pick next = decision.pick(open, chosen, CostPicks.EXILE, "CostExile",
                    source.getName() + ": exile " + where + " with " + total.goal() + ". " + total.soFar(have)
                            + (enough ? " Choose Done to pay." : ""),
                    enough, 0, why);
            if (next.back() != null) {
                chosen.remove(next.back());
                continue;
            }
            if (next.done()) {
                return enough ? PaymentDecision.card(chosen) : null;
            }
            if (next.card() == null) {
                return null;
            }
            chosen.add(next.card());
        }
    }

    /** "cards from your graveyard", "permanents you control": where a total's cards come from. */
    private String cardsWord(forge.game.card.CardCollectionView list) {
        boolean field = !list.isEmpty() && list.getFirst().isInZone(forge.game.zone.ZoneType.Battlefield);
        return field ? "permanents you control" : "cards from your graveyard";
    }
}
