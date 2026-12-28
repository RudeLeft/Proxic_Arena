package net.barnflix.proxic.worker.game.pay;

import forge.game.card.Card;
import forge.game.cost.PaymentDecision;
import forge.game.player.Player;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.report.PlainWords;

/**
 * Costs paid by tapping, untapping or exerting permanents.
 */
final class TapCosts {

    private final MatchCostDecision decision;
    private final SpellAbility ability;
    private final Player player;
    private final Card source;

    TapCosts(MatchCostDecision decision) {
        this.decision = decision;
        this.ability = decision.getAbility();
        this.player = decision.getPlayer();
        this.source = decision.getSource();
    }

    /**
     * "{T}" — tap the thing the cost already names.
     *
     * No choice exists: the permanent is decided by the ability
     * being activated, not by the player. Every mana ability on a
     * land has this, which is why nothing could be paid for until
     * it was here.
     *
     * Forge's two implementations DISAGREE on the number -- the
     * human returns 1 and the AI returns 0 -- and this follows
     * the human, as it does for paysRightAfterDecision. Proxic is
     * modelling a person, and where Forge's own paths differ the
     * human one is the one to copy.
     */
    public PaymentDecision visit(forge.game.cost.CostTap cost) {
        return PaymentDecision.number(1);
    }

    /** The untap symbol {Q}: nothing to choose -- the card untaps (Forge's human path). */
    public PaymentDecision visit(forge.game.cost.CostUntap cost) {
        return PaymentDecision.number(1);
    }

    /**
     * Enlist -- tap a creature you control that isn't attacking (and could
     * attack); the enlisting attacker gets its power. A port of Forge's
     * human path: one click, from Forge's list. Cancelling means the
     * attacker doesn't enlist and, as Forge has it, doesn't attack.
     * Was a loud stub.
     */
    public PaymentDecision visit(forge.game.cost.CostEnlist cost) {
        forge.game.card.CardCollectionView list = forge.game.cost.CostEnlist.getCardsForEnlisting(player);
        if (list.isEmpty()) {
            return null;
        }
        Card chosen = decision.counterCosts.pickOne(list, "CostEnlist", source.getName()
                + " enlists: tap a creature that isn't attacking, and add its power.");
        return chosen == null ? null : PaymentDecision.card(chosen);
    }

    /**
     * Untap permanents as a cost -- Halo Fountain ("untap a tapped creature
     * you control"), Benthic Explorers, Crackleburr. A port of Forge's human
     * path: exactly that many, one click each, from what can untap. Was a
     * loud stub.
     */
    public PaymentDecision visit(forge.game.cost.CostUntapType cost) {
        forge.game.card.CardCollection list = forge.game.card.CardLists.filter(
                forge.game.card.CardLists.getValidCards(
                        player.getGame().getCardsIn(forge.game.zone.ZoneType.Battlefield),
                        cost.getType().split(";"), player, source, ability),
                c -> c.canUntap(null, false) && (c.getCounters(forge.game.card.CounterEnumType.STUN) == 0
                        || c.canRemoveCounters(forge.game.card.CounterEnumType.STUN)));
        int needed = cost.getAbilityAmount(ability);
        if (list.size() < needed) {
            return null;
        }
        java.util.List<Card> chosen = decision.pickCards(CostPicks.UNTAP, list, needed, "CostUntapType", "Untap "
                + PlainWords.counted(needed, cost.getDescriptiveType()) + ".");
        return chosen == null ? null : PaymentDecision.card(chosen);
    }

    /**
     * Unattach as a cost -- Heartseeker, Blinding Powder ("unattach this
     * Equipment"; 9 cards). A port of Forge's human path: one card is a yes
     * or no; several, exactly that many, one click each. Was a loud stub.
     */
    public PaymentDecision visit(forge.game.cost.CostUnattach cost) {
        forge.game.card.CardCollection attached = cost.findCardToUnattach(source, player, ability);
        if (attached.size() == 1) {
            return decision.confirm("Unattach " + attached.getFirst().getName() + "?")
                    ? PaymentDecision.card(attached.getFirst()) : null;
        }
        if (attached.size() > 1) {
            java.util.List<Card> chosen = decision.pickCards(CostPicks.UNATTACH, attached, cost.getAbilityAmount(ability), "CostUnattach",
                    "Unattach " + cost.getDescriptiveType() + ".");
            return chosen == null ? null : PaymentDecision.card(chosen);
        }
        return null;
    }

    /**
     * Tap untapped permanents you control as a cost -- Phase 8, 239 cards
     * (Springleaf Drum, Hecatomb, Glare of Subdual) and every Vehicle's
     * crew. A port of Forge's human path, three forms:
     *   a number of them      exactly that many, one click each
     *   sharing a type        one at a time, each narrowing the next
     *   total power (crew)    until the power is enough, then Done (more
     *                         may be tapped; Forge allows it)
     * Cancelling, where Forge allows it, cancels the spell or ability.
     * Was a loud stub.
     */
    public PaymentDecision visit(forge.game.cost.CostTapType cost) {
        String type = cost.getType();
        final String amount = cost.getAmount();
        if ("OriginalHost".equals(type)) {
            Card original = ability.getOriginalHost();
            return original.canTap() ? PaymentDecision.card(original) : null;
        }
        boolean sameType = type.contains(".sharesCreatureTypeWith");
        if (sameType) {
            type = type.replace(".sharesCreatureTypeWith", "");
        }
        Integer power = null;
        if (type.contains("+withTotalPowerGE")) {
            String p = type.split("withTotalPowerGE")[1];
            power = Integer.parseInt(p);
            type = type.replace("+withTotalPowerGE" + p, "");
        }
        forge.game.card.CardCollection list = forge.game.card.CardLists.getValidCards(
                player.getCardsIn(forge.game.zone.ZoneType.Battlefield), type.split(";"), player, source, ability);
        list = forge.game.card.CardLists.filter(list, ability.isCrew()
                ? forge.game.card.CardPredicates.CAN_CREW : forge.game.card.CardPredicates.CAN_TAP);
        if (decision.phase != MatchCostDecision.Phase.LIVE) {
            // Tapped by another part of this cost ("{T}, tap a creature you control").
            list = forge.game.card.CardLists.filter(list, c -> !decision.tapping.contains(c));
        }
        Integer needed = "Any".equals(amount) ? null : cost.getAbilityAmount(ability);
        if (needed != null && needed == 0) {
            return PaymentDecision.number(0);
        }
        String what = cost.getDescriptiveType();

        if (power != null) {
            // Crew and its kin: any of them, until their power is enough.
            final int least = power;
            return MatchCostDecision.paid(decision.pickUntilDone("tap which creatures with total power " + least + " or more", list,
                    CostPicks.TAP, "CostTapType",
                    chosen -> forge.game.card.CardLists.getTotalPower(chosen, ability) >= least,
                    // Spec 0113 (W1-240) -- "Crew 3: tap creatures with total power 3 or more (2 so far), or choose Done."
                    (chosen, enough) -> (ability.isCrew() ? "Crew " + least + ": tap" : "Tap")
                            + " creatures with total power " + least + " or more ("
                            + forge.game.card.CardLists.getTotalPower(chosen, ability) + " so far)"
                            + (enough ? ", or choose Done." : ".")));
        }
        if (sameType) {
            int count = needed == null ? 0 : needed;
            final forge.game.card.CardCollection from = list;
            return MatchCostDecision.paid(decision.choice("tap which " + count + " " + MatchCostDecision.many(what) + " that share a creature type", list, count,
                    false, () -> sharingACreatureType(from, count, what), MatchCostDecision.stillIn(list)));
        }
        if (needed == null) {
            return MatchCostDecision.paid(decision.pickUntilDone("tap which " + MatchCostDecision.many(what), list,
                    CostPicks.TAP, "CostTapType", chosen -> true,
                    (chosen, enough) -> "Tap any number of " + MatchCostDecision.many(what)
                            + " (" + chosen.size() + " so far), or choose Done."));
        }
        if (needed > list.size()) {
            return null;
        }
        java.util.List<Card> chosen = decision.pickCards(CostPicks.TAP, list, needed, "CostTapType",
                "Tap " + PlainWords.counted(needed, what) + "."); // spec 0113: "tap 2 creatures"
        return chosen == null ? null : PaymentDecision.card(chosen);
    }

    /** Creatures that share a creature type, each with every one chosen before it. */
    private java.util.List<Card> sharingACreatureType(forge.game.card.CardCollection candidates, int count,
            String what) {

        forge.game.card.CardCollection left = forge.game.card.CardLists.filter(candidates, c12 -> {
            for (Card other : candidates) {
                if (!other.equals(c12) && other.sharesCreatureTypeWith(c12)) {
                    return true;
                }
            }
            return false;
        });
        final forge.game.card.CardCollection sharing = left;
        forge.game.card.CardCollection tapped = new forge.game.card.CardCollection();
        String said = "Tap " + PlainWords.counted(count, what) + " that share a creature type";
        while (true) {
            MatchCostDecision.Pick next;
            if (tapped.size() < count) {
                // Spec 0113 (W1-241) -- "Tap 2 creatures that share a creature type." Spec 0267
                // (A-06): the window shows its own count, so no "(1 of 2)" here.
                next = decision.pick(left, tapped, CostPicks.TAP, "CostTapType", said + ".", false, count);
            } else if (CostPicks.waitsForDone(count, tapped.size(), true)) {
                // Spec 0176 (Decision 37) -- Done at the count, as every cost of several cards.
                next = decision.pick(new forge.game.card.CardCollection(), tapped, CostPicks.TAP, "CostTapType",
                        said + ".", true, count);
                if (next.done()) {
                    return tapped;
                }
            } else {
                return tapped;
            }
            if (next.back() != null) {
                tapped.remove(next.back());
            } else if (next.card() == null) {
                return null;
            } else {
                tapped.add(next.card());
            }
            left = sharing;
            for (Card one : tapped) {
                left = forge.game.card.CardLists.filter(left, c1 -> c1 != one && c1.sharesCreatureTypeWith(one));
            }
        }
    }
}
