package net.barnflix.proxic.worker.game.pay;

import forge.game.card.Card;
import forge.game.cost.PaymentDecision;
import forge.game.player.Player;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.report.PlainWords;

/**
 * Costs paid with counters.
 */
final class CounterCosts {

    private final MatchCostDecision decision;
    private final SpellAbility ability;
    private final Player player;
    private final Card source;

    CounterCosts(MatchCostDecision decision) {
        this.decision = decision;
        this.ability = decision.getAbility();
        this.player = decision.getPlayer();
        this.source = decision.getSource();
    }

    /**
     * Put a counter on something to pay for it — §6.91, §6.105.
     *
     * Overwhelmingly this is a planeswalker's "+1": the cost of the
     * ability is a loyalty counter on the planeswalker itself. It
     * is also how a handful of spells work (Scarscale Ritual puts a
     * -1/-1 counter on a creature you choose), and those are not
     * the same question, so Forge separates them and so does this.
     *
     * A PORT of Forge's human path, branch for branch.
     * `payCostFromSource` means the cost names its own card and
     * there is nothing to choose. Otherwise the player picks which
     * permanent takes the counter, from the list FORGE builds —
     * valid types, filtered by what can actually receive that
     * counter. Nothing here works out what a legal recipient is.
     */
    public PaymentDecision visit(forge.game.cost.CostPutCounter cost) {
        final int amount = cost.getAbilityAmount(ability);

        if (cost.payCostFromSource()) {
            // Forge asks for confirmation only when this is an
            // optional cost on an effect (Fabricate). A planeswalker
            // ability is neither, and the player has already chosen
            // it by activating the ability -- asking "do you want to
            // pay the loyalty?" after they pressed +1 is a question
            // with one answer.
            if (decision.isEffect() && ability.hasParam("UnlessCost")
                    // Spec 0113 (W1-223) -- "Put 2 charge counters on Pentad Prism?"
                    && !decision.confirm("Put " + PlainWords.counters(amount, cost.getCounter().getName())
                            + " on " + ability.getHostCard().getDisplayName() + "?")) {
                return null;
            }
            return PaymentDecision.card(source);
        }

        // FORGE decides what is a legal recipient.
        forge.game.card.CardCollectionView valid =
                forge.game.card.CardLists.getValidCards(
                        source.getGame().getCardsIn(forge.game.zone.ZoneType.Battlefield),
                        cost.getType().split(";"), player, ability.getHostCard(), ability);
        valid = decision.free(forge.game.card.CardLists.filter(
                valid, forge.game.card.CardPredicates.canReceiveCounters(cost.getCounter())));
        if (valid.isEmpty()) {
            return null;
        }

        Card chosen =
                pickOne(
                        valid,
                        "CostPutCounter",
                        // Spec 0113 (W1-224) -- "Put a +1/+1 counter on which creature?"
                        "Put " + PlainWords.counters(amount, cost.getCounter().getName())
                                + " on which " + PlainWords.lower(PlainWords.humanise(cost.getDescriptiveType())) + "?");
        return chosen == null ? null : PaymentDecision.card(chosen);
    }

    /**
     * Remove counters to pay for it — a planeswalker's "-3".
     *
     * Ported from Forge's human path, including the two early
     * branches that look like special cases and are not: "All"
     * confirms before wiping a pile of counters, and a planeswalker
     * ability is EXEMPT from the confirmation other cards get,
     * because activating the ability already was the decision.
     * Forge's own comment says so in as many words ("ignore
     * Planeswalker abilities for this").
     *
     * The counter TABLE is built by {@link #counterTable}, which is
     * where a card carrying several kinds of counter becomes a real
     * question for the player.
     */
    public PaymentDecision visit(forge.game.cost.CostRemoveCounter cost) {
        final String amount = cost.getAmount();
        final forge.game.card.CounterType counter = cost.counter;
        final boolean anyKind = counter == null;
        final boolean all = "All".equals(amount);

        int toRemove = all ? 1 : cost.getAbilityAmount(ability);

        if (cost.payCostFromSource()) {
            final int available =
                    anyKind ? source.getNumAllCounters() : source.getCounters(counter);
            if (all) {
                // Spec 0113 (W1-225) -- "Remove all charge counters from Pentad Prism?"
                if (!decision.confirm("Remove all "
                        + (anyKind ? "" : PlainWords.counterName(counter.getName()) + " ") + "counters from "
                        + source.getName() + "?")) {
                    return null;
                }
                toRemove = available;
            } else if (ability != null && !ability.isPwAbility()) {
                if (available < toRemove) {
                    return null;
                }
                // Spec 0113 (W1-226) -- "Remove 2 charge counters from Pentad Prism?"
                if (!decision.confirm("Remove " + PlainWords.counters(toRemove, anyKind ? null : counter.getName())
                        + " from " + source.getName() + "?")) {
                    return null;
                }
            }
            if (available < toRemove) {
                return null;
            }
            return decide(counterTable(source, counter, toRemove));
        }

        if ("OriginalHost".equals(cost.getType())) {
            final Card original = ability.getOriginalHost();
            final int available =
                    anyKind ? original.getNumAllCounters() : original.getCounters(counter);
            if (all) {
                toRemove = available;
            }
            if (available < toRemove) {
                return null;
            }
            return decide(counterTable(original, counter, toRemove));
        }

        forge.game.card.CardCollectionView valid =
                forge.game.card.CardLists.getValidCards(
                        player.getCardsIn(cost.zone), cost.getType().split(";"),
                        player, source, ability);
        // One card, N counters -- Forge's own comment, and its own
        // filters for what has enough to give.
        valid = anyKind
                ? forge.game.card.CardLists.filterAnyCounters(valid, toRemove)
                : forge.game.card.CardLists.filter(
                        valid, forge.game.card.CardPredicates.hasCounter(counter, toRemove));
        valid = decision.free(valid);
        if (valid.isEmpty()) {
            return null;
        }

        Card chosen =
                pickOne(
                        valid,
                        "CostRemoveCounter",
                        // Spec 0113 (W1-227) -- "Remove two +1/+1 counters: from which permanent?"
                        "Remove " + PlainWords.counters(toRemove, anyKind ? null : counter.getName())
                                + ": from which permanent?");
        return chosen == null ? null : decide(counterTable(chosen, counter, toRemove));
    }

    /**
     * Blight N -- put N -1/-1 counters on a creature you control (23 cards,
     * Lorwyn Eclipsed). Forge pays it as its put-a-counter cost; this
     * asks it in blight's own words. Was a loud stub.
     */
    public PaymentDecision visit(forge.game.cost.CostBlight cost) {
        int amount = cost.getAbilityAmount(ability);
        forge.game.card.CardCollectionView valid = forge.game.card.CardLists.filter(
                forge.game.card.CardLists.getValidCards(
                        source.getGame().getCardsIn(forge.game.zone.ZoneType.Battlefield),
                        cost.getType().split(";"), player, ability.getHostCard(), ability),
                forge.game.card.CardPredicates.canReceiveCounters(cost.getCounter()));
        valid = decision.free(valid);
        if (valid.isEmpty()) {
            return null;
        }
        Card chosen = pickOne(valid, "CostBlight", "Blight " + amount + ": put "
                + PlainWords.some(amount, "-1/-1 counter") + " on a creature you control.",
                "put " + PlainWords.some(amount, "-1/-1 counter") + " on which creature you control");
        return chosen == null ? null : PaymentDecision.card(chosen);
    }

    /**
     * Remove counters of any kind as a cost -- "remove a counter from this
     * creature" (Moonlit Lamenter, Glen Elendra Guardian), "from a creature
     * you control" (Fain, the Broker); 39 cards. A port of Forge's human
     * path, one counter at a time: which permanent, then which kind when it
     * has several. The card itself with one kind of counter is a yes or
     * no, as for the planeswalker-style counter cost. Was a loud stub.
     */
    public PaymentDecision visit(forge.game.cost.CostRemoveAnyCounter cost) {
        int needed = cost.getAbilityAmount(ability);
        forge.game.card.CardCollectionView list = cost.payCostFromSource()
                ? new forge.game.card.CardCollection(ability.getHostCard())
                : forge.game.card.CardLists.getValidCards(player.getCardsIn(forge.game.zone.ZoneType.Battlefield),
                        cost.getType().split(";"), player, source, ability);
        final forge.game.GameEntityCounterTable table = new forge.game.GameEntityCounterTable();
        String what = PlainWords.counters(needed, cost.counter == null ? null : cost.counter.getName());
        for (int left = needed; left > 0; left--) {
            forge.game.card.CardCollection holding = forge.game.card.CardLists.filter(list,
                    c -> !removable(table, c, cost.counter).isEmpty());
            if (holding.isEmpty()) {
                return null;
            }
            final Card card;
            if (cost.payCostFromSource()) {
                card = holding.get(0);
                if (left == needed && removable(table, card, cost.counter).elementSet().size() == 1
                        && !decision.confirm("Remove " + what + " from " + card.getName() + "?")) {
                    return null;
                }
            } else {
                card = pickOne(holding, "CostRemoveAnyCounter", "Remove " + what
                        + (left == needed ? "" : " (" + PlainWords.number(left) + " more)") + ": from which permanent?");
                if (card == null) {
                    return null;
                }
            }
            java.util.List<forge.game.card.CounterType> kinds =
                    new java.util.ArrayList<>(removable(table, card, cost.counter).elementSet());
            forge.game.card.CounterType kind = kinds.size() == 1 ? kinds.get(0)
                    : decision.choice("remove which counter from " + card.getName(),
                            () -> card.getController().getController().chooseCounterType(kinds, ability,
                                    "Which kind of counter do you remove from " + card.getName() + "?", null));
            if (kind == null) {
                return null;
            }
            table.put(null, card, kind, 1);
        }
        return decide(table);
    }

    /** The counters still on [card] after [table], of [type] if given, that can be removed. */
    private static com.google.common.collect.Multiset<forge.game.card.CounterType> removable(
            forge.game.GameEntityCounterTable table, Card card, forge.game.card.CounterType type) {
        com.google.common.collect.Multiset<forge.game.card.CounterType> kinds = table.filterToRemove(card);
        kinds.elementSet().removeIf(k -> (type != null && !k.equals(type)) || !card.canRemoveCounters(k));
        return kinds;
    }

    /**
     * Counters on yourself as a cost -- The Serpent Society's ward, "get five
     * poison counters" (CostPutCounterYou). A port of Forge's human path: a
     * yes or no. Was a loud stub.
     */
    public PaymentDecision visit(forge.game.cost.CostPutCounterYou cost) {
        int amount = cost.getAbilityAmount(ability);
        return decision.confirm(source.getName() + ": get " + PlainWords.counters(amount, cost.getCounter().getName()) + "?")
                ? PaymentDecision.number(amount) : null;
    }

    /** An empty table is "could not pay", not "paid nothing". */
    private static PaymentDecision decide(forge.game.GameEntityCounterTable table) {
        return table.isEmpty() ? null : PaymentDecision.counters(table);
    }

    /**
     * Which counters, exactly — a port of Forge's own helper.
     *
     * A named counter type is no question. Unnamed ("remove a
     * counter", no kind given) with more than one kind present and
     * the PLAYER chooses the kind and how many, one pass at a time,
     * which is Forge's loop and is a real decision: removing a
     * +1/+1 and removing a loyalty counter are not interchangeable.
     */
    private forge.game.GameEntityCounterTable counterTable(
            Card card, forge.game.card.CounterType type, int toRemove) {
        final forge.game.GameEntityCounterTable table = new forge.game.GameEntityCounterTable();
        if (type != null) {
            table.put(null, card, type, toRemove);
            return table;
        }

        com.google.common.collect.Multiset<forge.game.card.CounterType> kinds =
                table.filterToRemove(card);
        for (forge.game.card.CounterType kind
                : com.google.common.collect.ImmutableList.copyOf(kinds.elementSet())) {
            if (!card.canRemoveCounters(kind)) {
                kinds.remove(kind);
            }
        }
        if (kinds.isEmpty()) {
            return table;
        }
        if (kinds.size() == 1) {
            table.put(null, card, kinds.elementSet().iterator().next(), toRemove);
            return table;
        }

        forge.game.player.PlayerController controller = card.getController().getController();
        while (toRemove > 0) {
            java.util.List<forge.game.card.CounterType> offered = new java.util.ArrayList<>(kinds.elementSet());
            forge.game.card.CounterType chosen = decision.choice("remove which counters from " + card.getName(),
                    () -> controller.chooseCounterType(
                            offered,
                            ability,
                            "Which kind of counter do you remove?",
                            null));
            if (chosen == null) {
                break;
            }
            int max = Math.min(toRemove, kinds.count(chosen));
            int min = Math.max(1, max - kinds.size());
            int chosenAmount = decision.choice("remove how many counters", () ->
                    controller.chooseNumber(
                            ability,
                            // Spec 0113 (W1-235) -- "How many charge counters do you remove?"
                            "How many " + PlainWords.counterName(chosen.getName()) + " counters do you remove?",
                            min, max, null));
            if (chosenAmount > 0) {
                table.put(null, card, chosen, chosenAmount);
                kinds = table.filterToRemove(card);
            }
            toRemove -= chosenAmount;
        }
        return table;
    }

    /**
     * One card out of a list Forge built.
     *
     * Always asked, even for a single candidate. Unlike a counter
     * TYPE, which is a property of the effect, which permanent pays
     * a cost is a commitment: Forge's own human input shows the
     * list and lets the player cancel, and a cost silently paid off
     * the only legal permanent is a cost the player never agreed
     * to.
     */
    Card pickOne(
            forge.game.card.CardCollectionView cards, String kind, String prompt) {
        return pickOne(cards, kind, prompt, CostWords.which(prompt));
    }

    /** The same, with the words of the choice when [prompt] is not one to make them from. */
    private Card pickOne(forge.game.card.CardCollectionView cards, String kind, String prompt, String which) {
        return decision.choice(which, cards, 1, false,
                () -> decision.pick(cards, java.util.List.of(), null, kind, prompt, false).card(), cards::contains);
    }
}
