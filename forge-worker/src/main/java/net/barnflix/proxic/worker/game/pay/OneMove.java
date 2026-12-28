package net.barnflix.proxic.worker.game.pay;

import forge.game.cost.*;
import forge.game.player.Player;
import forge.game.spellability.SpellAbility;

import java.util.ArrayList;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Map;

/**
 * Spec 0243 (Phase 12 Decision 106, S3 C; CR 601.2b, 601.2h, 602.2b) -- a cost
 * is one move: the player answers every question first, then every part is
 * paid, so backing out at any question has paid nothing.
 *
 * Forge decides and pays part by part (CostPayment#payCost,
 * PlaySpellAbility#payCostDuringAbilityResolve), and it hands the controller
 * the whole list just before the first part ({@code orderCosts}). That is
 * where {@link #ask} asks everything, through MatchCostDecision, which lists
 * what Forge says may be chosen. Forge then pays the mana, the last thing a
 * player can back out of, and asks this for each other part: by then every
 * answer is checked against the game once more ({@link #settle}), before any
 * of them is paid. An answer that no longer works (the creature was used for
 * mana) is asked again; a part that can no longer be paid backs out.
 *
 * A cost with one part never comes to {@link #ask}, and is asked as before.
 */
public final class OneMove extends CostDecisionMakerBase {

    private final MatchCostDecision inner;

    /** The parts in the order Forge pays them, no mana among them; null: one part, asked as it is paid. */
    private List<CostPart> parts;
    private boolean backedOut;
    /** Every part's decision, worked out once the mana is paid. */
    private Map<CostPart, PaymentDecision> settled;
    private boolean exiledCounted;

    public OneMove(MatchCostDecision inner, Player player, boolean effect, SpellAbility ability) {
        super(player, effect, ability, ability.getHostCard());
        this.inner = inner;
    }

    /** Ask everything: [ordered] as Forge will pay them, [all] the same parts as Forge keeps them. */
    public boolean ask(List<CostPart> ordered, List<CostPart> all) {
        boolean mana = false;
        parts = new ArrayList<>();
        for (CostPart part : ordered) {
            if (part instanceof CostPartMana due) {
                mana |= !due.getMana().isZero() || due.shouldPayLast();
            } else {
                parts.add(part);
            }
        }
        backedOut = !inner.askAll(parts, printed(all, ability.getParam("Cost")), mana);
        return !backedOut;
    }

    /**
     * [parts] in the card's order. Forge sorts a cost as it reads it (a mill
     * and a sacrifice last), so each part is found again in the card's own
     * [cost], read one piece at a time. A part it doesn't have (another card's
     * extra cost) comes after, in Forge's order.
     */
    static List<CostPart> printed(List<CostPart> parts, String cost) {
        List<CostPart> left = new ArrayList<>(parts);
        List<CostPart> printed = new ArrayList<>();
        if (cost != null && parts.size() > 1) {
            for (String piece : forge.util.TextUtil.splitWithParenthesis(cost, ' ', '<', '>')) {
                for (CostPart read : new forge.game.cost.Cost(piece, true).getCostParts()) {
                    for (CostPart part : left) {
                        if (part.getClass() == read.getClass() && java.util.Objects.equals(part.getType(), read.getType())
                                && java.util.Objects.equals(part.getAmount(), read.getAmount())) {
                            printed.add(part);
                            left.remove(part);
                            break;
                        }
                    }
                }
            }
        }
        printed.addAll(left);
        return printed;
    }

    /** Check every answer against the game as it is now, and keep the decisions. False: backed out. */
    public boolean settle() {
        if (exiledCounted) {
            ability.resetPaidHash();
            exiledCounted = false;
        }
        if (!backedOut && settled == null) {
            settled = new IdentityHashMap<>();
            backedOut = !inner.settleAll(parts, settled);
        }
        return !backedOut;
    }

    /** Whether [part] was asked with the rest already (its yes or no was answered there). */
    public boolean asked(CostPart part) {
        return settled != null && settled.containsKey(part);
    }

    private PaymentDecision decide(CostPart part) {
        if (parts == null) {
            return part.accept(inner);
        }
        if (!settle()) {
            return null;
        }
        PaymentDecision decision = settled.get(part);
        if (decision != null && part instanceof CostReveal) {
            inner.revealingNow(decision);
        }
        return decision;
    }

    /** The cards chosen for [part], when Forge asks the controller for them instead. */
    public forge.game.card.CardCollectionView cardsFor(CostPart part) {
        PaymentDecision decision = decide(part);
        return decision == null ? null : decision.cards;
    }

    /**
     * The mana: Forge asks for it itself. A cost that is "pay the mana cost
     * of the card you exile" (Back from the Brink) reads that card from the
     * list of what was exiled to pay, so the card chosen is put there for the
     * payment, and taken out before it is really exiled.
     */
    @Override
    public PaymentDecision visit(CostPartMana cost) {
        if (backedOut) {
            return null;
        }
        forge.game.card.Card exiled = parts != null && cost.shouldPayLast() ? inner.chosenToExile(parts) : null;
        if (exiled != null) {
            ability.addCostToHashList(forge.game.card.CardCopyService.getLKICopy(exiled), CostExile.HashLKIListKey, true);
            exiledCounted = true;
        }
        inner.tapsForCost(parts);
        return cost.accept(inner);
    }

    @Override
    public boolean paysRightAfterDecision() {
        return true;
    }

    @Override
    public PaymentDecision visit(CostBehold cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostBeholdExile cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostGainControl cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostChooseColor cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostChooseCreatureType cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostCollectEvidence cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostDiscard cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostDamage cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostDraw cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostExile cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostExileFromStack cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostExiledMoveToGrave cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostExert cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostEnlist cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostFlipCoin cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostForage cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostRollDice cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostMill cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostAddMana cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostPayLife cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostPayEnergy cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostGainLife cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostPromiseGift cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostPutCardToLib cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostTap cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostSacrifice cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostReturn cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostReveal cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostRevealChosen cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostRemoveAnyCounter cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostRemoveCounter cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostPutCounter cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostPutCounterYou cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostUntapType cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostUntap cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostUnattach cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostTapType cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostPayShards cost) {
        return decide(cost);
    }

    @Override
    public PaymentDecision visit(CostBlight cost) {
        return decide(cost);
    }
}
