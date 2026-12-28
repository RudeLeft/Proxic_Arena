package net.barnflix.proxic.worker.game.pay;

import forge.game.card.Card;
import forge.game.cost.CostPartMana;
import forge.game.cost.PaymentDecision;
import forge.game.player.Player;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.report.ActionReports;
import net.barnflix.proxic.worker.game.run.DecisionGate;
import net.barnflix.proxic.worker.game.run.GameHost;
import net.barnflix.proxic.worker.game.ask.GeneratedControllerBase;
import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.view.ViewerSnapshot;

/**
 * What a cost decides — PHASE_06 §6.91, §6.105.
 *
 * Forge asks this while paying for something. The generated base
 * refuses every cost type loudly, and this overrides only the ones
 * Proxic genuinely supports; anything else names itself and stops
 * the match rather than being paid by a guess.
 *
 * That looks drastic and is the smaller risk. A cost silently
 * "paid" by picking the first legal option is a game that looks
 * fine and is not Magic — the exact class of defect the old project
 * shipped, and the reason §6.105 lists "do not choose first option"
 * alongside "do not choose randomly".
 */
public final class MatchCostDecision extends GeneratedCostDecisionBase {

    private final GameHost host;
    private final int actedForSeat;
    private final int authorisedSeat;

    public MatchCostDecision(
            Player player,
            boolean effect,
            SpellAbility ability,
            Card source,
            GameHost host,
            int actedForSeat,
            int authorisedSeat) {
        super(player, effect, ability, source);
        this.host = host;
        this.actedForSeat = actedForSeat;
        this.authorisedSeat = authorisedSeat;
    }

    // ---- spec 0243 (Decision 106, S3 C): a cost is one move --------------------------------

    /**
     * What a visit is for. LIVE: one part, asked and paid at once. SCOUT: what
     * would this part ask? Nothing is asked. ASK: the player's answers are
     * taken and kept, nothing is paid. SETTLE: the decisions, from the answers
     * kept, just before the first part is paid; one that no longer works is
     * asked again.
     */
    private enum Phase { LIVE, SCOUT, ASK, SETTLE }

    private Phase phase = Phase.LIVE;
    /** SCOUT: the yes or no a part asks ("pay 1 life"), or null. */
    private String agreed;
    /** SCOUT: the last yes or no met, as it is asked when it is the only one. */
    private String lastConfirm;
    /** SCOUT: [agreed] is asked by nothing of its own ("sacrifice all"): only named with the rest. */
    private boolean quiet;
    /** ASK and SETTLE: the answers kept for the part asked now, in order, and how many are used. */
    private java.util.List<Object> kept = new java.util.ArrayList<>();
    private int used;
    private final java.util.Map<forge.game.cost.CostPart, java.util.List<Object>> answers =
            new java.util.IdentityHashMap<>();
    /** The cards this cost takes away, and the ones it taps, by the parts asked so far. */
    private final java.util.Set<Card> leaving = new java.util.HashSet<>();
    private final java.util.Set<Card> tapping = new java.util.HashSet<>();
    /** The choices still to come, so a card one of them can't do without is refused here. */
    private java.util.List<NeedsChoice> later = java.util.List.of();
    /** The title and line of the choice asked now, when the cost has more than one part to name. */
    private String[] words;

    /** SCOUT: this part is a real choice. Never leaves this class. */
    private static final class NeedsChoice extends RuntimeException {
        private static final long serialVersionUID = 1L;
        private final String which;
        private final int needed;
        private final boolean leaves;
        private final transient java.util.Set<Card> from = new java.util.HashSet<>();

        NeedsChoice(String which, Iterable<Card> from, int needed, boolean leaves) {
            super(which, null, false, false);
            this.which = which;
            this.needed = needed;
            this.leaves = leaves;
            from.forEach(this.from::add);
        }
    }

    /** One part of the cost, and what it asks: a yes or no ([says]), a choice, or nothing. */
    private record Asked(forge.game.cost.CostPart part, String says, NeedsChoice choice, boolean quiet) {
    }

    /**
     * Ask the whole cost. [parts]: in the order Forge pays them; [printed]: in
     * the card's order, for the words; [mana]: some is still to be paid after.
     * False: it can't be paid, or the player backed out -- nothing was paid.
     */
    boolean askAll(java.util.List<forge.game.cost.CostPart> parts, java.util.List<forge.game.cost.CostPart> printed,
            boolean mana) {
        answers.clear();
        startOver(parts);
        chosenType = null;
        chosenColours = null;
        // A type or a colour first: what the rest may be paid with hangs on it
        // (Celestial Reunion's "behold two creatures of that type", Specialize).
        for (forge.game.cost.CostPart part : parts) {
            if (!names(part)) {
                continue;
            }
            java.util.List<Object> mine = new java.util.ArrayList<>();
            PaymentDecision decided = in(Phase.ASK, part, mine);
            if (decided == null) {
                return false;
            }
            answers.put(part, mine);
            chosenType = decided.type == null ? chosenType : decided.type;
            chosenColours = decided.colors == null ? chosenColours : decided.colors;
        }
        java.util.List<Asked> asked = new java.util.ArrayList<>();
        for (forge.game.cost.CostPart part : parts) {
            if (names(part)) {
                continue;
            }
            agreed = null;
            quiet = false;
            try {
                PaymentDecision decided = in(Phase.SCOUT, part, new java.util.ArrayList<>());
                if (decided == null) {
                    return false;
                }
                taken(part, decided);
                asked.add(new Asked(part, agreed, null, quiet));
            } catch (NeedsChoice choice) {
                asked.add(new Asked(part, null, choice, false));
            }
        }
        java.util.List<Asked> choices = asked.stream().filter(one -> one.choice != null).toList();
        java.util.Map<forge.game.cost.CostPart, String> says = new java.util.IdentityHashMap<>();
        for (Asked one : asked) {
            if (one.says != null) {
                says.put(one.part, one.says);
            }
        }
        int named = says.size() + choices.size();
        if (choices.isEmpty()) {
            if (asked.stream().allMatch(one -> one.says == null || one.quiet)) {
                return true;
            }
            return named == 1 ? confirmAsk(lastConfirm)
                    : confirmAsk(CostWords.title(inOrder(printed, says, null), null), CostWords.payAll(named));
        }
        for (int i = 0; i < choices.size(); i++) {
            Asked one = choices.get(i);
            boolean last = i == choices.size() - 1;
            later = choices.subList(i + 1, choices.size()).stream().map(Asked::choice).toList();
            if (named > 1) {
                words = new String[] {
                        CostWords.title(last ? inOrder(printed, says, one.part) : java.util.List.of(), one.choice.which),
                        CostWords.line(one.choice.which, one.choice.needed, last, named, mana)};
            }
            java.util.List<Object> mine = new java.util.ArrayList<>();
            PaymentDecision decided;
            try {
                decided = in(Phase.ASK, one.part, mine);
            } finally {
                later = java.util.List.of();
                words = null;
            }
            if (decided == null) {
                return false;
            }
            answers.put(one.part, mine);
            taken(one.part, decided);
            if (!decided.cards.isEmpty()) {
                java.util.List<String> names = new java.util.ArrayList<>();
                decided.cards.forEach(card -> names.add(ViewerSnapshot.nameFor(card, player.getView())));
                String done = CostWords.chosen(one.choice.which, names);
                if (done != null) {
                    says.put(one.part, done);
                }
            }
        }
        return true;
    }

    /** What each part says, in the card's order, less [but]'s. */
    private static java.util.List<String> inOrder(java.util.List<forge.game.cost.CostPart> printed,
            java.util.Map<forge.game.cost.CostPart, String> says, forge.game.cost.CostPart but) {
        java.util.List<String> out = new java.util.ArrayList<>();
        for (forge.game.cost.CostPart part : printed) {
            if (part != but && says.get(part) != null) {
                out.add(says.get(part));
            }
        }
        return out;
    }

    /** "a land you control", "an artifact you control named Eye of Vecna". */
    private static String controlled(int n, String type) {
        String said = PlainWords.counted(n, type);
        return said.contains("you control") ? said : said + " you control";
    }

    /** Every part's decision, from the answers kept, against the game as it is now. False: not payable, or backed out. */
    boolean settleAll(java.util.List<forge.game.cost.CostPart> parts,
            java.util.Map<forge.game.cost.CostPart, PaymentDecision> out) {
        startOver(parts);
        for (forge.game.cost.CostPart part : parts) {
            PaymentDecision decided = in(Phase.SETTLE, part, answers.getOrDefault(part, new java.util.ArrayList<>()));
            if (decided == null) {
                return false;
            }
            taken(part, decided);
            out.put(part, decided);
        }
        return true;
    }

    private PaymentDecision in(Phase now, forge.game.cost.CostPart part, java.util.List<Object> mine) {
        phase = now;
        kept = mine;
        used = 0;
        offChosen = chosenSoFar();
        try {
            return part.accept(this);
        } finally {
            unchoose();
            phase = Phase.LIVE;
        }
    }

    private Runnable offChosen = () -> { };

    private void unchoose() {
        offChosen.run();
        offChosen = () -> { };
    }

    /** The type and the colours chosen for this cost, before they are paid (its card doesn't have them yet). */
    private String chosenType;
    private forge.card.ColorSet chosenColours;

    private static boolean names(forge.game.cost.CostPart part) {
        return part instanceof forge.game.cost.CostChooseCreatureType || part instanceof forge.game.cost.CostChooseColor;
    }

    /**
     * Give the card the type and colours chosen while the game says what else
     * may pay, and take them off again: a question is asked without them, so
     * the other player isn't shown a choice that can still be cancelled.
     */
    private Runnable chosenSoFar() {
        if (chosenType == null && chosenColours == null) {
            return () -> { };
        }
        String type = source.hasChosenType() ? source.getChosenType() : null;
        java.util.List<String> colours = null;
        if (source.hasChosenColor()) {
            colours = new java.util.ArrayList<>();
            source.getChosenColors().forEach(colours::add);
        }
        java.util.List<String> coloursWere = colours;
        if (chosenType != null) {
            source.setChosenType(chosenType);
        }
        if (chosenColours != null) {
            source.setChosenColors(chosenColours.stream().map(forge.card.MagicColor.Color::getName).toList());
        }
        return () -> {
            if (chosenType != null) {
                source.setChosenType(type);
            }
            if (chosenColours != null) {
                source.setChosenColors(coloursWere);
            }
        };
    }

    /** Forget what the parts take; the card itself is spoken for when a part of the cost takes it away. */
    private void startOver(java.util.List<forge.game.cost.CostPart> parts) {
        leaving.clear();
        tapping.clear();
        for (forge.game.cost.CostPart part : parts) {
            if (part.payCostFromSource() && takesAway(part)) {
                leaving.add(source);
            }
        }
    }

    /** What [part] does to its cards, so no later part of the same cost is offered them. */
    private void taken(forge.game.cost.CostPart part, PaymentDecision decided) {
        if (part instanceof forge.game.cost.CostTap) {
            tapping.add(source);
        } else if (part instanceof forge.game.cost.CostTapType) {
            decided.cards.forEach(tapping::add);
        } else if (takesAway(part)) {
            decided.cards.forEach(leaving::add);
        }
    }

    /** The parts whose cards change zones. */
    private static boolean takesAway(forge.game.cost.CostPart part) {
        return part instanceof forge.game.cost.CostSacrifice || part instanceof forge.game.cost.CostDiscard
                || part instanceof forge.game.cost.CostExile || part instanceof forge.game.cost.CostReturn
                || part instanceof forge.game.cost.CostPutCardToLib || part instanceof forge.game.cost.CostForage
                || part instanceof forge.game.cost.CostCollectEvidence
                || part instanceof forge.game.cost.CostBeholdExile
                || part instanceof forge.game.cost.CostExiledMoveToGrave;
    }

    /** [cards] less those another part of this cost takes away. */
    private forge.game.card.CardCollection free(forge.game.card.CardCollectionView cards) {
        return phase == Phase.LIVE || leaving.isEmpty() ? new forge.game.card.CardCollection(cards)
                : forge.game.card.CardLists.filter(cards, c -> !leaving.contains(c));
    }

    /**
     * A real choice of this part: [which] its words, [live] the question, and
     * [works] whether an answer kept still does. [needed] of [from] are
     * chosen (0: until a total), and go somewhere else when [leaves].
     */
    @SuppressWarnings("unchecked")
    private <T> T choice(String which, Iterable<Card> from, int needed, boolean leaves,
            java.util.function.Supplier<T> live, java.util.function.Predicate<T> works) {
        if (phase == Phase.SCOUT) {
            throw new NeedsChoice(which, from, needed, leaves);
        }
        if (phase == Phase.SETTLE && used < kept.size()) {
            T answer = (T) kept.get(used++);
            if (works.test(answer)) {
                return answer;
            }
            // The rest of this part was answered for what is gone.
            used = kept.size();
        }
        if (phase != Phase.ASK) {
            return live.get();
        }
        host.questionFacts.costWords(words, ability);
        unchoose();
        try {
            T answer = live.get();
            kept.add(answer);
            return answer;
        } finally {
            host.questionFacts.costWords(null, null);
        }
    }

    /** A choice that isn't of cards (a colour, a kind of counter, how many): its own words say it. */
    private <T> T choice(String which, java.util.function.Supplier<T> live) {
        String[] title = words;
        words = null;
        try {
            return choice(which, java.util.List.of(), 1, false, live, answer -> true);
        } finally {
            words = title;
        }
    }

    /** Every one of the cards chosen is still in [cards]. */
    private static java.util.function.Predicate<java.util.List<Card>> stillIn(
            forge.game.card.CardCollectionView cards) {
        return chosen -> chosen.stream().allMatch(cards::contains);
    }

    /** Why [card] may not pay this part: a choice still to come can't do without it. Null: it may. */
    private String neededLater(java.util.List<Card> chosen, Card card) {
        for (NeedsChoice next : later) {
            if (!next.leaves || !next.from.contains(card)) {
                continue;
            }
            long left = next.from.stream()
                    .filter(c -> c != card && !chosen.contains(c) && !leaving.contains(c)).count();
            if (left < Math.max(1, next.needed)) {
                return "You need it for another part of this cost.";
            }
        }
        return null;
    }

    /** Whether a later choice wants any of [cards], so picking here must look ahead. */
    private boolean wantedLater(forge.game.card.CardCollectionView cards) {
        for (NeedsChoice next : later) {
            for (Card card : cards) {
                if (next.leaves && next.from.contains(card)) {
                    return true;
                }
            }
        }
        return false;
    }

    /** Tell the mana payment what this cost taps. [parts]: those asked already, or null (one part). */
    void tapsForCost(java.util.List<forge.game.cost.CostPart> parts) {
        java.util.Set<Card> cards = new java.util.HashSet<>(parts == null ? java.util.Set.of() : tapping);
        if (ability.getPayCosts() != null && ability.getPayCosts().hasTapCost()) {
            cards.add(source);
        }
        host.questionFacts.tappedByCost(cards);
    }

    /** The card chosen to be exiled for this cost, for a mana cost that is that card's own. */
    Card chosenToExile(java.util.List<forge.game.cost.CostPart> parts) {
        for (forge.game.cost.CostPart part : parts) {
            if (part instanceof forge.game.cost.CostExile) {
                for (Object answer : answers.getOrDefault(part, java.util.List.of())) {
                    if (answer instanceof java.util.List<?> cards && !cards.isEmpty()
                            && cards.get(0) instanceof Card card) {
                        return card;
                    }
                }
            }
        }
        return null;
    }

    /** Spec 0057, item 7 -- Forge reveals these to the other players next: who revealed what, and for what. */
    void revealingNow(PaymentDecision decided) {
        if (!decided.cards.isEmpty()) {
            host.questionFacts.payingByReveal(decided.cards, player, ability);
        }
    }

    /**
     * MANA IS NOT PAID HERE.
     *
     * The one cost every spell has, and the visitor has nothing to
     * decide about it: Forge pays mana through its own payment
     * flow, which asks the controller separately. Both of Forge's
     * own implementations say exactly this — the AI returns
     * `PaymentDecision.number(0)` and the human controller
     * `new PaymentDecision(0)` ("only interactive payment possible").
     *
     * So this is a faithful port and not a shortcut. Returning
     * anything else here would be inventing an answer to a question
     * Forge did not ask.
     */
    @Override
    public PaymentDecision visit(CostPartMana cost) {
        return PaymentDecision.number(0);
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
    @Override
    public PaymentDecision visit(forge.game.cost.CostTap cost) {
        return PaymentDecision.number(1);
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
    @Override
    public PaymentDecision visit(forge.game.cost.CostPutCounter cost) {
        final int amount = cost.getAbilityAmount(ability);

        if (cost.payCostFromSource()) {
            // Forge asks for confirmation only when this is an
            // optional cost on an effect (Fabricate). A planeswalker
            // ability is neither, and the player has already chosen
            // it by activating the ability -- asking "do you want to
            // pay the loyalty?" after they pressed +1 is a question
            // with one answer.
            if (isEffect() && ability.hasParam("UnlessCost")
                    // Spec 0113 (W1-223) -- "Put 2 charge counters on Pentad Prism?"
                    && !confirm("Put " + PlainWords.counters(amount, cost.getCounter().getName())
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
        valid = free(forge.game.card.CardLists.filter(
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
    @Override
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
                if (!confirm("Remove all "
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
                if (!confirm("Remove " + PlainWords.counters(toRemove, anyKind ? null : counter.getName())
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
        valid = free(valid);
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
     * Exile something to pay for it — §6.91, §6.105.
     *
     * A graveyard ability whose cost is "exile this card", flashback-style
     * self-exile, "exile a card from your hand", "exile two cards
     * from your graveyard". A PORT of Forge's human path for the
     * branches that cover those; Forge builds every list, and the
     * player chooses from it.
     *
     * The rarer variants — a total mana value, a count of mana
     * symbols or card types, cards that share a type, the top of a
     * graveyard or library, any player's zone — are refused LOUDLY,
     * by name. Each is its own selection rule in Forge, and paying
     * one with the plain chooser would accept selections Forge
     * would refuse.
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostExile cost) {
        String type = cost.getType();
        Card onlyPayable = cost.payCostFromSource() ? source : null;
        if ("OriginalHost".equals(type)) {
            onlyPayable = ability.getOriginalHost();
        }
        if (onlyPayable != null) {
            // Forge asks even here: the human path confirms before
            // exiling the card the cost names.
            if (onlyPayable.canExiledBy(ability, isEffect())
                    && onlyPayable.getZone() == player.getZone(cost.from.get(0))
                    && confirm("Exile " + onlyPayable.getName() + "?")) {
                return PaymentDecision.card(onlyPayable);
            }
            return null;
        }

        // TEST ONLY (spec 0208) -- the Lab's or a browser test's deal may name
        // a card whose cost the safety net then takes back, so the net can be
        // seen in a real game while no real card reaches it (LabDeal, behind
        // spec 0098's switch; never set in a real game).
        if (host.labCantPayYet(source)) {
            return refuse("CostExile (a test deal's cantPayYet)");
        }

        // Spec 0208 (Decision 81) -- the rarer selection rules, each as
        // Forge's human path (HumanCostDecision.visit(CostExile)) strips it
        // from the type before building the list, and asks it afterwards.
        boolean fromTopGrave = false;
        if (type.contains("FromTopGrave")) {
            type = type.replace("FromTopGrave", "");
            fromTopGrave = true;
        }
        Total total = null;
        if (type.contains("+withTotalCMCEQ")) {
            String n = type.split("withTotalCMCEQ")[1];
            type = type.replace("+withTotalCMCEQ" + n, "");
            total = Total.manaValue(n, false);
        }
        if (type.contains("+withTotalCMCGE")) {
            String n = type.split("withTotalCMCGE")[1];
            type = type.replace("+withTotalCMCGE" + n, "");
            total = Total.manaValue(n, true);
        }
        if (type.contains("+withTotalManaSymbols_")) {
            String[] details = type.split("withTotalManaSymbols_")[1].split("_");
            type = type.replace("+withTotalManaSymbols_" + details[0] + "_" + details[1], "");
            total = Total.symbols(details[0], details[1]);
        }
        boolean sharedType = false;
        if (type.contains("+withSharedCardType")) {
            type = type.replace("+withSharedCardType", "");
            sharedType = true;
        }
        if (type.contains("+withTypesGE")) {
            String n = type.split("withTypesGE")[1];
            type = type.replace("+withTypesGE" + n, "");
            total = Total.types(Integer.parseInt(n));
        }

        final forge.game.Game game = player.getGame();
        forge.game.card.CardCollection list =
                new forge.game.card.CardCollection(
                        cost.zoneRestriction != 1 ? game.getCardsIn(cost.from) : player.getCardsIn(cost.from));

        if ("All".equals(type)) {
            // Spec 0113 (W1-228) -- "Exile all 5 cards from your graveyard?"
            if (confirm("Exile all " + PlainWords.count(list.size(), "card") + " from "
                    + PlainWords.yourZone(ActionReports.zoneWords(cost.from.get(0))) + "?")) {
                return PaymentDecision.card(list);
            }
            return null;
        }
        list = new forge.game.card.CardCollection(
                forge.game.card.CardLists.getValidCards(list, type.split(";"), player, source, ability));
        list = new forge.game.card.CardCollection(
                forge.game.card.CardLists.filter(
                        list, forge.game.card.CardPredicates.canExiledBy(ability, isEffect())));
        list = free(list);

        if (total != null) {
            // Forge: at least the amount's leading number of cards (types:
            // at least one), then the total is checked once they are chosen.
            int least = total.kind == Total.Kind.TYPES ? 1 : Integer.parseInt(cost.getAmount().split("\\+")[0]);
            return exileToTotal(list, least, total.resolved(source, ability));
        }

        final int needed = cost.getAbilityAmount(ability);
        if (list.size() < needed) {
            return null;
        }
        if (needed == 0) {
            return PaymentDecision.number(0);
        }

        if (cost.from.size() == 1) {
            forge.game.zone.ZoneType zone = cost.from.get(0);
            if (zone == forge.game.zone.ZoneType.Battlefield || zone == forge.game.zone.ZoneType.Hand) {
                java.util.List<Card> chosen =
                        // Spec 0113 (W1-229) -- "Exile 2 cards from your hand.", "Exile 2 permanents you control."
                        pickCards(CostPicks.EXILE, list, needed, "CostExile", zone == forge.game.zone.ZoneType.Hand
                                ? "Exile " + PlainWords.counted(needed, "card") + " from your hand."
                                : "Exile " + controlled(needed, cost.getDescriptiveType()) + ".");
                return chosen == null ? null : PaymentDecision.card(chosen);
            }
            if (zone == forge.game.zone.ZoneType.Library) {
                // Spec 0208 -- Forge's exileFromTop: a yes or no, then the top
                // N cards of the library, whatever they are (Arc-Slogger).
                if (!confirm("Exile the top " + (needed == 1 ? "card" : PlainWords.number(needed) + " cards")
                        + " of your library?")) {
                    return null;
                }
                return PaymentDecision.card(player.getCardsIn(forge.game.zone.ZoneType.Library, needed));
            }
        }
        if (fromTopGrave) {
            // Spec 0208 -- Forge's exileFromTopGraveType: the topmost cards of
            // the kind, nothing asked (Spinning Darkness, chosen as the
            // alternative cost when it was cast).
            java.util.List<Card> top = new java.util.ArrayList<>(list);
            java.util.Collections.reverse(top);
            return PaymentDecision.card(top.subList(0, needed));
        }

        if (cost.zoneRestriction == 0) {
            // Spec 0208 -- Forge's exileFromSame (Night Soil): first WHOSE
            // graveyard, among those holding enough, then exactly that many
            // cards from it.
            java.util.List<forge.game.player.Player> payable = new java.util.ArrayList<>();
            for (forge.game.player.Player p : game.getPlayers()) {
                if (forge.game.card.CardLists.filter(list, forge.game.card.CardPredicates.isOwner(p)).size() >= needed) {
                    payable.add(p);
                }
            }
            String zoneWords = ActionReports.zoneWords(cost.from.get(0));
            String kindWord = cost.getDescriptiveType();
            // In a graveyard they are cards: "2 creature cards".
            if (!kindWord.toLowerCase(java.util.Locale.ROOT).contains("card")) {
                kindWord = kindWord + " card";
            }
            String what = PlainWords.counted(needed, kindWord);
            forge.game.player.Player whose = pickPlayer(payable, "CostExile",
                    source.getName() + ": exile " + what + " from whose " + zoneWords + "?");
            if (whose == null) {
                return null;
            }
            forge.game.card.CardCollection theirs =
                    forge.game.card.CardLists.filter(list, forge.game.card.CardPredicates.isOwner(whose));
            java.util.List<Card> chosen = pickCards(CostPicks.EXILE, theirs, needed, "CostExile",
                    "Exile " + what + " from " + (whose == player ? "your" : whose.getName() + "'s") + " "
                            + zoneWords + ".");
            return chosen == null ? null : PaymentDecision.card(chosen);
        }

        // exileFromMiscZone: a triggered ability exiling its one
        // card confirms rather than offering a list of one.
        if (cost.zoneRestriction == -1 && ability.isTrigger() && needed == 1 && list.size() == 1) {
            return confirm("Exile " + list.getFirst().getName() + "?")
                    ? PaymentDecision.card(list.getFirst())
                    : null;
        }
        if (sharedType) {
            // Spec 0208 -- Eye of Ojer Taq's craft: Forge's input refuses a
            // card that shares no card type with the first one chosen.
            return exileSharingAType(list, needed);
        }
        String said = "Exile " + PlainWords.counted(needed, cost.getDescriptiveType());
        if (cost.from.size() == 1 && !said.contains(" from ")) {
            said += " from " + PlainWords.yourZone(ActionReports.zoneWords(cost.from.get(0)));
        }
        // Spec 0243 -- picked as every cost is: Cancel stays through Done (the
        // window for an effect's picks takes a pass there as "that's all").
        return paid(pickCards(CostPicks.EXILE, list, needed, "CostExile", said + "."));
    }

    /**
     * Sacrifice something to pay for it.
     *
     * Village Rites, Evolving Wilds, Deadly Dispute. A port of
     * Forge's human path: a cost that names its own card confirms
     * (Forge asks "sacrifice this?" even after the ability was
     * chosen); otherwise the player chooses which permanents, from
     * the list FORGE builds of what may legally be sacrificed.
     * "+WithDifferentNames" is refused loudly — it is a different
     * selection rule.
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostSacrifice cost) {
        final String amount = cost.getAmount();
        final String type = cost.getType();

        if (cost.payCostFromSource()) {
            if (source.getController() == ability.getActivatingPlayer()
                    && source.canBeSacrificedBy(ability, isEffect())
                    && confirm("Sacrifice " + source.getName() + "?")) {
                return PaymentDecision.card(source);
            }
            return null;
        }
        if ("OriginalHost".equals(type)) {
            Card original = ability.getOriginalHost();
            if (original.getController() == ability.getActivatingPlayer()
                    && original.canBeSacrificedBy(ability, isEffect())
                    && confirm("Sacrifice " + original.getName() + "?")) {
                return PaymentDecision.card(original);
            }
            return null;
        }
        boolean differentNames = type.contains("+WithDifferentNames");
        String validType = type.replace("+WithDifferentNames", "");

        forge.game.card.CardCollectionView list =
                forge.game.card.CardLists.filter(
                        player.getCardsIn(forge.game.zone.ZoneType.Battlefield),
                        forge.game.card.CardPredicates.canBeSacrificedBy(ability, isEffect()));
        list = free(forge.game.card.CardLists.getValidCards(list, validType.split(";"), player, source, ability));

        if ("All".equals(amount)) {
            if (phase == Phase.SCOUT) {
                // Spec 0243 -- nothing asked, as before, but named with the rest of the cost.
                agreed = "sacrifice all " + many(cost.getDescriptiveType()) + " you control";
                quiet = true;
            }
            return PaymentDecision.card(list);
        }
        final int needed = cost.getAbilityAmount(ability);
        if (needed == 0) {
            return PaymentDecision.number(0);
        }
        if (differentNames) {
            // Spec 0208 (Decision 81) -- Transmutation Font: as Forge's human
            // path, one at a time, each later choice among the names not yet
            // chosen; the rest are refused with the reason.
            return paid(oneNameEach(list, needed, CostPicks.SACRIFICE, "CostSacrifice",
                    "Sacrifice " + PlainWords.counted(needed, cost.getDescriptiveType())));
        }
        if (list.size() < needed) {
            return null;
        }
        java.util.List<Card> chosen =
                pickCards(CostPicks.SACRIFICE, list, needed, "CostSacrifice",
                        // Spec 0113 (W1-230) -- "Sacrifice 2 creatures."
                        "Sacrifice " + PlainWords.counted(needed, cost.getDescriptiveType()) + ".");
        return chosen == null ? null : PaymentDecision.card(chosen);
    }

    /**
     * Draw cards as a cost -- Phase 8, 52 cards (Academy Wall, Daring
     * Saboteur's loot, Baral). A port of Forge's human path: a yes or no,
     * "Academy Wall: draw a card?". Was a loud stub.
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostDraw cost) {
        if (!cost.canPay(ability, player, isEffect())) {
            return null;
        }
        int needed = cost.getAbilityAmount(ability);
        java.util.List<forge.game.player.Player> who = cost.getPotentialPlayers(player, ability);
        String card = source == null ? "" : source.getName() + ": ";
        String draw = who.contains(player) && who.size() == 1 ? "draw " : "have that player draw ";
        if (!confirm(card + draw + PlainWords.some(needed, "card") + "?")) {
            return null;
        }
        PaymentDecision decision = PaymentDecision.players(who);
        decision.c = needed;
        return decision;
    }

    /**
     * Reveal cards from your hand as a cost -- Phase 8, 76 cards (Charge of
     * the Forever-Beast, Draconic Roar, the reveal-a-Dragon cards). A port
     * of Forge's human path: the card itself, or the whole hand, without
     * asking; exactly as many as qualify, revealed without asking (Forge's
     * own shortcut); otherwise the player picks -- for "the same colour",
     * each pick sharing a colour with the first. Forge reveals them to the
     * other player. Was a loud stub.
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostReveal cost) {
        PaymentDecision decided = revealing(cost);
        if (decided != null && phase == Phase.LIVE) {
            revealingNow(decided);
        }
        return decided;
    }

    private PaymentDecision revealing(forge.game.cost.CostReveal cost) {
        if (cost.payCostFromSource()) {
            return PaymentDecision.card(source);
        }
        if ("Hand".equals(cost.getType())) {
            return PaymentDecision.card(player.getCardsIn(forge.game.zone.ZoneType.Hand));
        }
        int needed = cost.getAbilityAmount(ability);
        if (needed == 0) {
            return PaymentDecision.number(0);
        }
        forge.game.card.CardCollectionView from = player.getCardsIn(cost.getRevealFrom());
        if ("SameColor".equals(cost.getType())) {
            return paid(choice("reveal which " + needed + " cards that share a color", from, needed, false,
                    () -> sharingAColour(from, needed), stillIn(from)));
        }
        forge.game.card.CardCollectionView valid = forge.game.card.CardLists.getValidCards(
                from, cost.getType().split(";"), player, source, ability);
        if (valid.size() < needed) {
            return null;
        }
        if (!ability.isCastFromPlayEffect() && valid.size() == needed) {
            return PaymentDecision.card(valid);
        }
        java.util.List<Card> chosen = pickCards(CostPicks.REVEAL, valid, needed, "CostReveal",
                "Reveal " + PlainWords.counted(needed, cost.getDescriptiveType()) + ".");
        return chosen == null ? null : PaymentDecision.card(chosen);
    }

    /** Cards that share a colour, each with every one chosen before it. */
    private java.util.List<Card> sharingAColour(forge.game.card.CardCollectionView from, int needed) {
        final forge.game.card.CardCollectionView all = from;
        forge.game.card.CardCollection left = forge.game.card.CardLists.filter(all, c -> {
            for (Card other : all) {
                if (!other.equals(c) && other.sharesColorWith(c)) {
                    return true;
                }
            }
            return false;
        });
        final forge.game.card.CardCollection colours = left;
        forge.game.card.CardCollection shown = new forge.game.card.CardCollection();
        String said = "Reveal " + PlainWords.count(needed, "card") + " that share a color";
        while (true) {
            Pick next;
            if (shown.size() < needed) {
                // Spec 0113 (W1-231) -- "Reveal 2 cards that share a color." Spec 0267 (A-06):
                // the window shows its own count ("0 of 2"), so no "(1 of 2)" here.
                next = pick(left, shown, CostPicks.REVEAL, "CostReveal", said + ".", false, needed);
            } else if (CostPicks.waitsForDone(needed, shown.size(), true)) {
                // Spec 0176 (Decision 37) -- Done at the count, as every cost of several cards.
                next = pick(new forge.game.card.CardCollection(), shown, CostPicks.REVEAL, "CostReveal",
                        said + ".", true, needed);
                if (next.done()) {
                    return shown;
                }
            } else {
                return shown;
            }
            if (next.back() != null) {
                shown.remove(next.back());
            } else if (next.card() == null) {
                return null;
            } else {
                shown.add(next.card());
            }
            left = colours;
            for (Card one : shown) {
                left = forge.game.card.CardLists.filter(left, c -> c != one && c.sharesColorWith(one));
            }
        }
    }

    /** "Reveal the chosen card" -- the choice was made already; nothing to ask (Forge's human path). */
    @Override
    public PaymentDecision visit(forge.game.cost.CostRevealChosen cost) {
        if (phase == Phase.SCOUT) {
            // Spec 0243 -- A Killer Among Us, Stalking Leonin: named with the rest.
            agreed = "Player".equals(cost.getType()) ? "reveal the player you chose"
                    : "reveal the " + cost.getDescriptiveType().toLowerCase(java.util.Locale.ROOT) + " you chose";
            quiet = true;
        }
        return PaymentDecision.number(1);
    }

    /**
     * Exert as a cost -- Arena of Glory's "Exert this land", Steward of
     * Solidarity. Every exert cost there is exerts the card itself (36 of
     * 36), so this is Forge's human path for that: a yes or no. Any other
     * form stays the loud stub, so a new card is noticed. (Exerting as a
     * creature attacks is not asked here: Forge pays that from the creature
     * after "Exert which attackers?".) Was a loud stub.
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostExert cost) {
        if (cost.payCostFromSource()) {
            Card card = ability.getHostCard();
            if (card.getController() == ability.getActivatingPlayer() && card.isInPlay()
                    && confirm("Exert " + card.getName() + "? It doesn't untap during your next untap step.")) {
                return PaymentDecision.card(card);
            }
            return null;
        }
        return super.visit(cost);
    }

    /**
     * Behold as a cost -- "behold a Dragon": choose one you control or
     * reveal one from your hand (25 cards, Lorwyn Eclipsed); the champions'
     * "behold a Kithkin and exile it" is the same choice, then exiled. A
     * port of Forge's human path: exactly that many, one click each, from
     * your battlefield and hand together. Was a loud stub.
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostBehold cost) {
        int needed = cost.getAbilityAmount(ability);
        forge.game.card.CardCollectionView valid = forge.game.card.CardLists.getValidCards(
                player.getCardsIn(cost.getRevealFrom()), cost.getType().split(";"), player, source, ability);
        valid = free(valid);
        if (valid.size() < needed) {
            return null;
        }
        // Celestial Reunion's "ChosenType creature": the type chosen just before, by its name.
        String kind = cost.getDescriptiveType();
        String what = PlainWords.counted(needed, chosenType == null ? kind : kind.replace("ChosenType", chosenType));
        java.util.List<Card> chosen = pickCards((cost instanceof forge.game.cost.CostBeholdExile ? CostPicks.EXILE : CostPicks.BEHOLD), valid, needed, "CostBehold",
                (cost instanceof forge.game.cost.CostBeholdExile ? "Behold and exile " : "Behold ") + what
                        + ": one you control, or one from your hand.");
        return chosen == null ? null : PaymentDecision.card(chosen);
    }

    /** Behold, then exile what was beheld: the same choice. */
    @Override
    public PaymentDecision visit(forge.game.cost.CostBeholdExile cost) {
        return visit((forge.game.cost.CostBehold) cost);
    }

    /**
     * Collect evidence N -- exile cards from your graveyard with total mana
     * value N or more (25 cards, Murders at Karlov Manor). A port of
     * Forge's human path, in the crew form: one card at a time until the
     * total is enough, then more or Done. Cancelling, before it is enough,
     * cancels the spell or ability. Was a loud stub.
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostCollectEvidence cost) {
        forge.game.card.CardCollection left = free(forge.game.card.CardLists.filter(
                player.getCardsIn(forge.game.zone.ZoneType.Graveyard),
                forge.game.card.CardPredicates.canExiledBy(ability, isEffect())));
        int total = forge.game.ability.AbilityUtils.calculateAmount(source, cost.getAmount(), ability);
        return paid(pickUntilDone("collect evidence " + total, left, CostPicks.EXILE, "CostCollectEvidence",
                chosen -> forge.game.card.CardLists.getTotalCMC(chosen) >= total,
                (chosen, enough) -> "Collect evidence " + total
                        + ": exile cards from your graveyard with total mana value " + total + " or more ("
                        + forge.game.card.CardLists.getTotalCMC(chosen) + " so far)"
                        + (enough ? ", or choose Done." : ".")));
    }

    /**
     * Blight N -- put N -1/-1 counters on a creature you control (23 cards,
     * Lorwyn Eclipsed). Forge pays it as its put-a-counter cost; this
     * asks it in blight's own words. Was a loud stub.
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostBlight cost) {
        int amount = cost.getAbilityAmount(ability);
        forge.game.card.CardCollectionView valid = forge.game.card.CardLists.filter(
                forge.game.card.CardLists.getValidCards(
                        source.getGame().getCardsIn(forge.game.zone.ZoneType.Battlefield),
                        cost.getType().split(";"), player, ability.getHostCard(), ability),
                forge.game.card.CardPredicates.canReceiveCounters(cost.getCounter()));
        valid = free(valid);
        if (valid.isEmpty()) {
            return null;
        }
        Card chosen = pickOne(valid, "CostBlight", "Blight " + amount + ": put "
                + PlainWords.some(amount, "-1/-1 counter") + " on a creature you control.",
                "put " + PlainWords.some(amount, "-1/-1 counter") + " on which creature you control");
        return chosen == null ? null : PaymentDecision.card(chosen);
    }

    /**
     * Take damage as a cost -- Blazing Salvo, Browbeat, Book Burning: "unless
     * that player has it deal 5 damage to them". A port of Forge's human
     * path: a yes or no, asked of whoever may pay. Was a loud stub.
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostDamage cost) {
        int amount = cost.getAbilityAmount(ability);
        return confirm("Have " + source.getName() + " deal " + amount + " damage to you?")
                ? PaymentDecision.number(amount) : null;
    }

    /** The untap symbol {Q}: nothing to choose -- the card untaps (Forge's human path). */
    @Override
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
    @Override
    public PaymentDecision visit(forge.game.cost.CostEnlist cost) {
        forge.game.card.CardCollectionView list = forge.game.cost.CostEnlist.getCardsForEnlisting(player);
        if (list.isEmpty()) {
            return null;
        }
        Card chosen = pickOne(list, "CostEnlist", source.getName()
                + " enlists: tap a creature that isn't attacking, and add its power.");
        return chosen == null ? null : PaymentDecision.card(chosen);
    }

    /**
     * Mill as a cost -- Sinister Concoction, Deranged Assistant: a yes or no
     * (Forge's human path). Was a loud stub.
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostMill cost) {
        int amount = cost.getAbilityAmount(ability);
        return confirm("Mill " + PlainWords.some(amount, "card") + "?")
                ? PaymentDecision.number(amount) : null;
    }

    /**
     * Forage -- sacrifice a Food, or exile three cards from your graveyard
     * (Bloomburrow). A port of Forge's human path: with a Food, "sacrifice
     * a Food?" first (no means the graveyard instead); then which Food, or
     * which three cards. Was a loud stub.
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostForage cost) {
        forge.game.card.CardCollection food = forge.game.card.CardLists.filter(
                player.getCardsIn(forge.game.zone.ZoneType.Battlefield),
                forge.game.card.CardPredicates.isType("Food"),
                forge.game.card.CardPredicates.canBeSacrificedBy(ability, isEffect()));
        forge.game.card.CardCollection grave = forge.game.card.CardLists.filter(
                player.getCardsIn(forge.game.zone.ZoneType.Graveyard),
                forge.game.card.CardPredicates.canExiledBy(ability, isEffect()));
        if (!food.isEmpty() && choice("forage", () -> confirm("Forage by sacrificing a Food? (Or pass to exile"
                + " 3 cards from your graveyard.)"))) {
            Card one = pickOne(food, "CostForage", "Forage: sacrifice a Food.");
            return one == null ? null : PaymentDecision.card(one);
        }
        if (grave.size() >= 3) {
            java.util.List<Card> chosen = pickCards(CostPicks.EXILE, grave, 3, "CostForage",
                    "Forage: exile 3 cards from your graveyard.");
            return chosen == null ? null : PaymentDecision.card(chosen);
        }
        return null;
    }

    /**
     * "Have an opponent gain 3 life" as a cost -- Invigorate, Skyshroud
     * Cutter. A port of Forge's human path: which opponent, or none to
     * cancel; "each other player" needs no choice. Was a loud stub.
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostGainLife cost) {
        int amount = cost.getAbilityAmount(ability);
        java.util.List<forge.game.player.Player> can = new java.util.ArrayList<>();
        for (forge.game.player.Player opp : cost.getPotentialTargets(player, ability)) {
            if (opp.canGainLife()) {
                can.add(opp);
            }
        }
        if (cost.getCntPlayers() == Integer.MAX_VALUE) {
            return PaymentDecision.players(can);
        }
        forge.game.player.Player chosen = pickPlayer(can, "CostGainLife",
                source.getName() + ": choose an opponent to gain " + amount + " life.");
        return chosen == null ? null : PaymentDecision.players(java.util.List.of(chosen));
    }

    /**
     * Promise a gift (Bloomburrow, 27 cards) -- which opponent receives it.
     * Forge's human path asks a "choose one" that needs no question with a
     * single opponent, so a two-player game asks nothing. Was a loud stub.
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostPromiseGift cost) {
        java.util.List<forge.game.player.Player> opponents = new java.util.ArrayList<>();
        cost.getPotentialPlayers(player, ability).forEach(opponents::add);
        if (opponents.size() == 1) {
            return PaymentDecision.players(opponents);
        }
        forge.game.player.Player chosen = pickPlayer(opponents, "CostPromiseGift",
                source.getName() + ": choose an opponent to promise the gift to.");
        return chosen == null ? null : PaymentDecision.players(java.util.List.of(chosen));
    }

    /** One of these players, by name, or none (cancels the cost). */
    private forge.game.player.Player pickPlayer(java.util.List<forge.game.player.Player> players, String kind,
            String prompt) {
        java.util.LinkedHashMap<String, forge.game.player.Player> byId = new java.util.LinkedHashMap<>();
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        for (forge.game.player.Player p : players) {
            byId.put("player:" + p.getId(), p);
            labels.put("player:" + p.getId(), p.getName());
        }
        try {
            String choice = host.gate().ask(actedForSeat, authorisedSeat, kind,
                    new java.util.ArrayList<>(byId.keySet()), false, prompt,
                    pending -> host.publishDecision(pending, labels));
            return choice == null ? null : byId.get(choice);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return null;
        }
    }

    /**
     * Put cards on top of your library as a cost -- Leashling and Hidden
     * Retreat (from hand), the graveyard ones (Reito Lantern-style). A port
     * of Forge's human path for the card itself (a yes or no), the hand and
     * your graveyard: exactly that many, one click each. Was a loud stub.
     *
     * Spec 0208 (Decision 81) -- "from a single graveyard" (Jotun Grunt) is
     * Forge's putFromSame: whose graveyard, among those holding enough, then
     * that many cards from it. Jotun Grunt's only such cost is its cumulative
     * upkeep, which Forge pays in PlaySpellAbility.payCostDuringAbilityResolve
     * with its own two questions (chooseSingleEntityForEffect, then
     * chooseCardsForCost) and never through here; this branch is for a card
     * that would pay it as an activation.
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostPutCardToLib cost) {
        if (cost.payCostFromSource()) {
            return source.getZone() == player.getZone(cost.getFrom())
                    && confirm("Put " + source.getName() + " on top of your library?")
                    ? PaymentDecision.card(source) : null;
        }
        if (cost.isSameZone()) {
            int needed = cost.getAbilityAmount(ability);
            if (needed == 0) {
                return PaymentDecision.number(0);
            }
            forge.game.card.CardCollection all = forge.game.card.CardLists.getValidCards(
                    player.getGame().getCardsIn(cost.getFrom()), cost.getType().split(";"), player, source, ability);
            java.util.List<forge.game.player.Player> payable = new java.util.ArrayList<>();
            for (forge.game.player.Player p : player.getGame().getPlayers()) {
                if (forge.game.card.CardLists.filter(all, forge.game.card.CardPredicates.isOwner(p)).size() >= needed) {
                    payable.add(p);
                }
            }
            String place = "-1".equals(cost.getLibPos()) ? "on the bottom of" : "on top of";
            forge.game.player.Player whose = pickPlayer(payable, "CostPutCardToLib", source.getName() + ": put "
                    + PlainWords.some(needed, "card") + " from whose graveyard " + place + " their owner's library?");
            if (whose == null) {
                return null;
            }
            java.util.List<Card> chosen = pickCards(CostPicks.TO_LIBRARY,
                    forge.game.card.CardLists.filter(all, forge.game.card.CardPredicates.isOwner(whose)), needed,
                    "CostPutCardToLib", "Put " + PlainWords.some(needed, "card") + " from "
                            + (whose == player ? "your" : whose.getName() + "'s") + " graveyard " + place + " "
                            + (whose == player ? "your" : "their") + " library.");
            return chosen == null ? null : PaymentDecision.card(chosen);
        }
        int needed = cost.getAbilityAmount(ability);
        forge.game.card.CardCollection list = forge.game.card.CardLists.getValidCards(
                player.getCardsIn(cost.getFrom()), cost.getType().split(";"), player, source, ability);
        list = free(list);
        if (list.size() < needed) {
            return null;
        }
        String from = cost.getFrom() == forge.game.zone.ZoneType.Hand ? "hand" : "graveyard";
        java.util.List<Card> chosen = pickCards(CostPicks.TO_LIBRARY, list, needed, "CostPutCardToLib", "Put "
                + PlainWords.some(needed, "card") + " from your " + from
                + " on top of your library.");
        return chosen == null ? null : PaymentDecision.card(chosen);
    }

    /**
     * Untap permanents as a cost -- Halo Fountain ("untap a tapped creature
     * you control"), Benthic Explorers, Crackleburr. A port of Forge's human
     * path: exactly that many, one click each, from what can untap. Was a
     * loud stub.
     */
    @Override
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
        java.util.List<Card> chosen = pickCards(CostPicks.UNTAP, list, needed, "CostUntapType", "Untap "
                + PlainWords.counted(needed, cost.getDescriptiveType()) + ".");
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
    @Override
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
                        && !confirm("Remove " + what + " from " + card.getName() + "?")) {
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
                    : choice("remove which counter from " + card.getName(),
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
     * Put cards from exile into their owners' graveyards as a cost -- the
     * processors (Wasteland Strangler, Blight Herder; 16 cards). A port of
     * Forge's human path: exactly that many, one click each; a card whose
     * face its chooser cannot see is offered as "Face-down". Was a loud
     * stub.
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostExiledMoveToGrave cost) {
        int needed = cost.getAbilityAmount(ability);
        forge.game.player.Player activator = ability.getActivatingPlayer();
        forge.game.card.CardCollection list = forge.game.card.CardLists.getValidCards(
                activator.getGame().getCardsIn(forge.game.zone.ZoneType.Exile), cost.getType().split(";"),
                activator, source, ability);
        if (list.size() < needed) {
            return null;
        }
        java.util.List<Card> chosen = pickCards(CostPicks.TO_GRAVEYARD, list, needed, "CostExiledMoveToGrave", "Put "
                + PlainWords.counted(needed, cost.getDescriptiveType())
                + " from exile into " + (needed == 1 ? "its owner's graveyard." : "their owners' graveyards."));
        return chosen == null ? null : PaymentDecision.card(chosen);
    }

    /**
     * Unattach as a cost -- Heartseeker, Blinding Powder ("unattach this
     * Equipment"; 9 cards). A port of Forge's human path: one card is a yes
     * or no; several, exactly that many, one click each. Was a loud stub.
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostUnattach cost) {
        forge.game.card.CardCollection attached = cost.findCardToUnattach(source, player, ability);
        if (attached.size() == 1) {
            return confirm("Unattach " + attached.getFirst().getName() + "?")
                    ? PaymentDecision.card(attached.getFirst()) : null;
        }
        if (attached.size() > 1) {
            java.util.List<Card> chosen = pickCards(CostPicks.UNATTACH, attached, cost.getAbilityAmount(ability), "CostUnattach",
                    "Unattach " + cost.getDescriptiveType() + ".");
            return chosen == null ? null : PaymentDecision.card(chosen);
        }
        return null;
    }

    /**
     * Exile spells from the stack as a cost -- Nivmagus Elemental, Dragon's
     * Approach (4 cards). A port of Forge's human path: one spell at a time,
     * named by Forge's own stack description; "All" needs no choice. Was a
     * loud stub.
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostExileFromStack cost) {
        java.util.List<SpellAbility> spells = new java.util.ArrayList<>();
        java.util.List<String> texts = new java.util.ArrayList<>();
        for (forge.game.spellability.SpellAbilityStackInstance si : player.getGame().getStack()) {
            Card card = si.getSourceCard();
            SpellAbility root = si.getSpellAbility().getRootAbility();
            if (card.isValid(cost.getType().split(";"), ability.getActivatingPlayer(), source, ability)
                    && root.isSpell()) {
                spells.add(root);
                texts.add(root.getStackDescription().replaceAll(" \\(\\d+\\)", "")
                        + (card.isCopiedSpell() ? " (a copy)" : ""));
            }
        }
        if ("All".equals(cost.getType())) {
            return PaymentDecision.spellabilities(spells);
        }
        int needed = cost.getAbilityAmount(ability);
        if (spells.size() < needed) {
            return null;
        }
        if (needed == 1 && spells.size() == 1 && "Card.Self".equals(cost.getType())) {
            // Spec 0243 -- the spell itself (Dragon's Approach): no choice, only named with the rest.
            agreed = "exile " + ViewerSnapshot.nameFor(source, player.getView());
            quiet = true;
            return PaymentDecision.spellabilities(spells);
        }
        java.util.List<SpellAbility> exiled = new java.util.ArrayList<>();
        for (int i = 0; i < needed; i++) {
            final int more = needed - i;
            Integer picked = choice("exile which spell from the stack", () -> {
                int one = pickText(texts, "CostExileFromStack", "Exile a spell from the stack ("
                        + PlainWords.number(more) + " more): which one?");
                return one < 0 ? null : one;
            });
            if (picked == null || picked >= spells.size()) {
                return null;
            }
            exiled.add(spells.remove(picked.intValue()));
            texts.remove(picked.intValue());
        }
        return PaymentDecision.spellabilities(exiled);
    }

    /** Choose a creature type as a cost -- Caller of the Hunt, Celestial Reunion (Forge's type question). */
    @Override
    public PaymentDecision visit(forge.game.cost.CostChooseCreatureType cost) {
        String choice = choice("choose a creature type", () -> player.getController().chooseSomeType("Creature",
                ability, forge.card.CardType.getAllCreatureTypes(), true));
        return choice == null ? null : PaymentDecision.type(choice);
    }

    /**
     * Spec 0199 -- choose a colour as a cost: Specialize (Skanos, Dragon
     * Vassal and the other 18 Alchemy Baldur's Gate cards). Forge builds
     * the cost from the keyword (CardFactoryUtil, "ChooseColor<1>"), not
     * from a card script. Asked as Forge's own human path asks it
     * (HumanCostDecision): exactly N of the five colours, through the
     * controller's colour question, the same window effect colour choices
     * use. The discard that follows is the ordinary CostDiscard; with no
     * card of that colour in hand it returns null and Forge cancels the
     * activation and refunds it (CostChooseColor#refund clears the colour).
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostChooseColor cost) {
        int n = cost.getAbilityAmount(ability);
        forge.card.ColorSet picked = choice("choose a color", () -> {
            // The window points at the card being specialized (spec 0173).
            host.questionFacts.offerSubject(ability);
            return player.getController().chooseColors(
                    source.getName() + ": choose a color.", ability, n, n, forge.card.ColorSet.WUBRG);
        });
        return picked == null || picked.countColors() < n ? null : PaymentDecision.colors(picked);
    }

    // --- spec 0208 (Phase 12 Decision 81): the selection rules ---------------------------

    /** Cards chosen, or null (the cost backed out of) as Forge's "could not pay". */
    private static PaymentDecision paid(java.util.List<Card> chosen) {
        return chosen == null ? null : PaymentDecision.card(chosen);
    }

    /**
     * Exactly [needed] cards out of [cards], one at a time; [whyNot] says,
     * given the cards chosen so far, why a card may not be chosen next (null:
     * it may). Those it refuses are not offered and carry their reason (a
     * click on one shakes and says it, spec 0176); a card taken back is
     * offered again; several wait for Done at the count (Decision 37).
     */
    private java.util.List<Card> pickByRule(forge.game.card.CardCollectionView cards, int needed,
            CostPicks.Pay pay, String kind, String said,
            java.util.function.BiFunction<java.util.List<Card>, Card, String> whyNot) {
        return choice(CostWords.which(said), cards, needed, leaves(pay),
                () -> askByRule(cards, needed, pay, kind, said, whyNot), stillIn(cards));
    }

    /** Whether a card picked for [pay] goes somewhere else. */
    private static boolean leaves(CostPicks.Pay pay) {
        return pay != CostPicks.TAP && pay != CostPicks.UNTAP && pay != CostPicks.REVEAL && pay != CostPicks.BEHOLD
                && pay != CostPicks.UNATTACH && pay != CostPicks.GAIN_CONTROL;
    }

    private java.util.List<Card> askByRule(forge.game.card.CardCollectionView cards, int needed,
            CostPicks.Pay pay, String kind, String said,
            java.util.function.BiFunction<java.util.List<Card>, Card, String> whyNot) {
        String prompt = costPrompt(said);
        java.util.List<Card> chosen = new java.util.ArrayList<>();
        while (true) {
            if (chosen.size() >= needed) {
                if (!CostPicks.waitsForDone(needed, chosen.size(), true)) {
                    return chosen;
                }
                Pick last = pick(new forge.game.card.CardCollection(), chosen, pay, kind, prompt, true, needed,
                        java.util.Map.of());
                if (last.back() != null) {
                    chosen.remove(last.back());
                    continue;
                }
                return last.done() ? chosen : null;
            }
            forge.game.card.CardCollection open = new forge.game.card.CardCollection();
            java.util.Map<String, String> why = new java.util.LinkedHashMap<>();
            for (Card card : cards) {
                if (chosen.contains(card)) {
                    continue;
                }
                String no = whyNot.apply(chosen, card);
                if (no == null) {
                    open.add(card);
                } else {
                    why.put("card:" + card.getId(), no);
                }
            }
            // Spec 0267 (A-06) -- the window shows its own count: no "(1 of 2)" here.
            Pick next = pick(open, chosen, pay, kind, prompt, false, needed, why);
            if (next.back() != null) {
                chosen.remove(next.back());
                continue;
            }
            if (next.card() == null) {
                return null;
            }
            chosen.add(next.card());
        }
    }

    /** Transmutation Font -- each card's name differs from every one chosen before it. */
    private java.util.List<Card> oneNameEach(forge.game.card.CardCollectionView cards, int needed, CostPicks.Pay pay,
            String kind, String said) {
        return pickByRule(cards, needed, pay, kind, said, (chosen, card) -> {
            for (Card one : chosen) {
                if (one.sharesNameWith(card)) {
                    return "You already chose " + ViewerSnapshot.nameFor(one, player.getView())
                            + ": the names must be different.";
                }
            }
            return null;
        });
    }

    /** Sphinx of the Chimes -- every card has the first one's name ([cards]: those with a namesake). */
    private java.util.List<Card> sameName(forge.game.card.CardCollectionView cards, int needed, String said) {
        return pickByRule(cards, needed, CostPicks.DISCARD, "CostDiscard", said, (chosen, card) ->
                chosen.isEmpty() || chosen.get(0).getName().equals(card.getName()) ? null
                        : "It doesn't have the same name as " + ViewerSnapshot.nameFor(chosen.get(0), player.getView())
                                + ".");
    }

    /** Eye of Ojer Taq's craft -- every card shares a card type with the first one chosen. */
    private PaymentDecision exileSharingAType(forge.game.card.CardCollectionView cards, int needed) {
        if (cards.size() < needed) {
            return null;
        }
        return paid(pickByRule(cards, needed, CostPicks.EXILE, "CostExile",
                "Exile " + PlainWords.counted(needed, "card") + " that share a card type",
                (chosen, card) -> chosen.isEmpty() || chosen.get(0).sharesCardTypeWith(card) ? null
                        : "It shares no card type with " + ViewerSnapshot.nameFor(chosen.get(0), player.getView())
                                + "."));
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
    private PaymentDecision exileToTotal(forge.game.card.CardCollection list, int least, Total total) {
        return paid(choice("exile which " + cardsWord(list) + " with " + total.goal(), list, 0, true, () -> {
            PaymentDecision asked = askToTotal(list, least, total);
            return asked == null ? null : new java.util.ArrayList<>(asked.cards);
        }, stillIn(list)));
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
            Pick next = pick(open, chosen, CostPicks.EXILE, "CostExile",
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

    /**
     * Phase 9 Amendment 13 (item 3) -- the question names whose cost it is:
     * "Wirewood Symbiote: return an Elf to its owner's hand to pay its cost."
     */
    private String costPrompt(String prompt) {
        Card host = ability == null ? null : ability.getHostCard();
        if (host == null || prompt == null || prompt.isBlank()) {
            return prompt;
        }
        String said = prompt.endsWith(".") ? prompt.substring(0, prompt.length() - 1) : prompt;
        // Forge's "Forage: exile three cards ..." -- the card's name
        // takes the keyword's place, so no "Bushy Bodyguard: forage: ...".
        said = said.replaceFirst("^[A-Z][a-z]+( [a-z]+)?: (?=.)", "");
        return host.getName() + ": " + Character.toLowerCase(said.charAt(0)) + said.substring(1) + " to pay its cost.";
    }

    /**
     * Spec 0208 (Phase 12 Decision 81, safety net A) -- a cost this adapter
     * cannot answer yet. On a player's own spell or ability (not an effect,
     * not a trigger) not paying is always a legal answer: it returns null,
     * as a Cancel does, so Forge takes the spell or ability back and refunds
     * what was paid (PlaySpellAbility.playAbility, GameActionUtil
     * .rollbackAbility). The player is told in the standard report window;
     * the other player is told nothing; admins get the loud line and the
     * REACHED_COSTS record. A cost paid as an effect or a trigger (an
     * "unless", cumulative upkeep) still stops the match loudly: there, not
     * paying has consequences the player did not choose (§6.105, STUB-002).
     */
    @Override
    protected PaymentDecision refuse(String costType) {
        if (!takesBack(ability, player, isEffect())) {
            return loud(costType, source);
        }
        REACHED_COSTS.merge(costType, 1, Integer::sum);
        System.err.println("[COST TAKEN BACK] " + costType + GeneratedControllerBase.about(source)
                + " -- not built yet; the player's spell or ability was taken back and refunded"
                + " (spec 0208), the match goes on");
        host.cantPayYet(player, ability, source, cantPayWords(ability, costType));
        return null;
    }

    /** Whether a refused cost is taken back (the safety net) rather than stopping the match. */
    static boolean takesBack(SpellAbility ability, Player player, boolean effect) {
        return ability != null && !effect && !ability.isTrigger() && ability.getActivatingPlayer() == player;
    }

    /** The cost in plain words, from Forge's own description of it, else "pay this cost". */
    static String cantPayWords(SpellAbility ability, String costType) {
        if (ability != null && ability.getPayCosts() != null) {
            for (forge.game.cost.CostPart part : ability.getPayCosts().getCostParts()) {
                if (costType.startsWith(part.getClass().getSimpleName())) {
                    if (part instanceof forge.game.cost.CostExile exile && exile.from.size() == 1 && exile.zoneRestriction == 1
                            && exile.from.get(0) == forge.game.zone.ZoneType.Library) {
                        // Forge's own words say "a card from your library"; it is the top one(s).
                        Integer n = exile.convertAmount();
                        return "exile the top " + (n == null || n == 1 ? "card" : PlainWords.number(n) + " cards")
                                + " of your library";
                    }
                    String said = PlainWords.tidy(String.valueOf(part));
                    if (!said.isBlank()) {
                        return Character.toLowerCase(said.charAt(0)) + said.substring(1);
                    }
                }
            }
        }
        return "pay this cost";
    }

    /** One of these texts, by index, or -1 when passed (cancels the cost). */
    private int pickText(java.util.List<String> texts, String kind, String prompt) {
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        for (int i = 0; i < texts.size(); i++) {
            labels.put(kind + ":" + i, texts.get(i));
        }
        try {
            String choice = host.gate().ask(actedForSeat, authorisedSeat, kind,
                    new java.util.ArrayList<>(labels.keySet()), false, prompt,
                    pending -> host.publishDecision(pending, labels));
            return DecisionGate.index(choice, kind);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return -1;
        }
    }

    /** Add mana as a cost -- Braid of Fire's cumulative upkeep: nothing to choose (Forge's human path). */
    @Override
    public PaymentDecision visit(forge.game.cost.CostAddMana cost) {
        return PaymentDecision.number(cost.getAbilityAmount(ability));
    }

    /** Flip coins as a cost -- Karplusan Minotaur's cumulative upkeep: a yes or no (Forge's human path). */
    @Override
    public PaymentDecision visit(forge.game.cost.CostFlipCoin cost) {
        int amount = cost.getAbilityAmount(ability);
        return confirm("Flip " + PlainWords.some(amount, "coin") + " for " + source.getName() + "?")
                ? PaymentDecision.number(amount) : null;
    }

    /** Roll dice as a cost -- Clay Golem: a yes or no (Forge's human path). */
    @Override
    public PaymentDecision visit(forge.game.cost.CostRollDice cost) {
        int amount = cost.getAbilityAmount(ability);
        // Spec 0113 (W1-238) -- "Roll a six-sided die for Clay Golem?", "Roll 2 six-sided dice ..."
        return confirm("Roll " + diceWords(amount, cost.getType()) + " for "
                + source.getName() + "?") ? PaymentDecision.number(amount) : null;
    }

    /**
     * Spec 0113 (W1-238) -- "a 6-sided die", "2 dice with 6 sides" ([sides] Forge's "6"); spec 0232:
     * digits, and two numbers never side by side ("2 6-sided dice").
     */
    public static String diceWords(int amount, String sides) {
        int faces;
        try {
            faces = Integer.parseInt(sides.trim());
        } catch (RuntimeException e) {
            return amount == 1 ? "a d" + sides + " die" : PlainWords.number(amount) + " d" + sides + " dice";
        }
        // "an 8-sided die": the article by the number's sound (PlainWords.article).
        return amount == 1 ? PlainWords.withArticle(faces + "-sided die")
                : PlainWords.number(amount) + " dice with " + faces + " sides";
    }

    /**
     * Gain control of permanents as a cost. Its only card, Herald of
     * Leshrac, pays it in cumulative upkeep, where Forge asks
     * chooseCardsForCost; this asks the same question, so there is one way
     * it reads. Was a loud stub.
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostGainControl cost) {
        int needed = cost.getAbilityAmount(ability);
        forge.game.card.CardCollectionView valid = forge.game.card.CardLists.filter(
                forge.game.card.CardLists.getValidCards(player.getCardsIn(forge.game.zone.ZoneType.Battlefield),
                        cost.getType().split(";"), player, source, ability),
                c -> c.canBeControlledBy(player));
        if (valid.size() < needed) {
            return null;
        }
        String desc = cost.getTypeDescription() == null ? cost.getType() : cost.getTypeDescription();
        String said = "Gain control of " + PlainWords.counted(needed, desc) + ".";
        forge.game.card.CardCollectionView chosen = choice(CostWords.which(said), valid, needed, false,
                () -> player.getController().chooseCardsForCost(valid, ability, cost, needed, false, said),
                cards -> true);
        return chosen == null || chosen.size() < needed ? null : PaymentDecision.card(chosen);
    }

    /**
     * Counters on yourself as a cost -- The Serpent Society's ward, "get five
     * poison counters" (CostPutCounterYou). A port of Forge's human path: a
     * yes or no. Was a loud stub.
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostPutCounterYou cost) {
        int amount = cost.getAbilityAmount(ability);
        return confirm(source.getName() + ": get " + PlainWords.counters(amount, cost.getCounter().getName()) + "?")
                ? PaymentDecision.number(amount) : null;
    }

    /**
     * Return permanents you control to their owner's hand as a cost --
     * Phase 8, 94 cards: Daze and Gush (instead of their mana), the
     * bounce lands. A port of Forge's human path: the card itself is a yes
     * or no; otherwise exactly that many of Forge's list, one click each.
     * Was a loud stub.
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostReturn cost) {
        int needed = cost.getAbilityAmount(ability);
        if (cost.payCostFromSource()) {
            Card card = ability.getHostCard();
            if (card.getController() == player && card.isInPlay()
                    && confirm("Return " + card.getName() + " to its owner's hand?")) {
                return PaymentDecision.card(card);
            }
            return null;
        }
        forge.game.card.CardCollectionView valid = forge.game.card.CardLists.getValidCards(
                ability.getActivatingPlayer().getCardsIn(forge.game.zone.ZoneType.Battlefield),
                cost.getType().split(";"), player, source, ability);
        valid = free(valid);
        if (valid.size() < needed) {
            return null;
        }
        java.util.List<Card> chosen = pickCards(CostPicks.TO_HAND, valid, needed, "CostReturn",
                // Spec 0113 (W1-239) -- "... to their owners' hands."
                "Return " + PlainWords.counted(needed, cost.getDescriptiveType())
                        + (needed == 1 ? " to its owner's hand." : " to their owners' hands."));
        return chosen == null ? null : PaymentDecision.card(chosen);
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
    @Override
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
        if (phase != Phase.LIVE) {
            // Tapped by another part of this cost ("{T}, tap a creature you control").
            list = forge.game.card.CardLists.filter(list, c -> !tapping.contains(c));
        }
        Integer needed = "Any".equals(amount) ? null : cost.getAbilityAmount(ability);
        if (needed != null && needed == 0) {
            return PaymentDecision.number(0);
        }
        String what = cost.getDescriptiveType();

        if (power != null) {
            // Crew and its kin: any of them, until their power is enough.
            final int least = power;
            return paid(pickUntilDone("tap which creatures with total power " + least + " or more", list,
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
            return paid(choice("tap which " + count + " " + many(what) + " that share a creature type", list, count,
                    false, () -> sharingACreatureType(from, count, what), stillIn(list)));
        }
        if (needed == null) {
            return paid(pickUntilDone("tap which " + many(what), list,
                    CostPicks.TAP, "CostTapType", chosen -> true,
                    (chosen, enough) -> "Tap any number of " + many(what)
                            + " (" + chosen.size() + " so far), or choose Done."));
        }
        if (needed > list.size()) {
            return null;
        }
        java.util.List<Card> chosen = pickCards(CostPicks.TAP, list, needed, "CostTapType",
                "Tap " + PlainWords.counted(needed, what) + "."); // spec 0113: "tap 2 creatures"
        return chosen == null ? null : PaymentDecision.card(chosen);
    }

    /** "untapped creatures you control": the plural alone. */
    private static String many(String what) {
        return PlainWords.counted(2, what).replaceFirst("^(two|2) ", "");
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
            Pick next;
            if (tapped.size() < count) {
                // Spec 0113 (W1-241) -- "Tap 2 creatures that share a creature type." Spec 0267
                // (A-06): the window shows its own count, so no "(1 of 2)" here.
                next = pick(left, tapped, CostPicks.TAP, "CostTapType", said + ".", false, count);
            } else if (CostPicks.waitsForDone(count, tapped.size(), true)) {
                // Spec 0176 (Decision 37) -- Done at the count, as every cost of several cards.
                next = pick(new forge.game.card.CardCollection(), tapped, CostPicks.TAP, "CostTapType",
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

    /**
     * Spec 0070 -- one pick of a cost paid card by card: a card, a card
     * picked before taken back ([back]), or neither (a pass, or Done).
     */
    private record Pick(Card card, Card back, boolean done) {
        Pick(Card card, Card back) {
            this(card, back, false);
        }
    }

    /**
     * Spec 0236 (E7, Decision 37) -- cards of [list] one at a time until they
     * are [enough], then more or Done (crew, collect evidence, "tap any
     * number"). Null when the player backs out, at any point: Cancel never
     * pays. The last card left is no Done either: several picked wait for it,
     * and only the one card there ever was is answered by its click.
     */
    private java.util.List<Card> pickUntilDone(String which, forge.game.card.CardCollectionView list,
            CostPicks.Pay pay, String kind, java.util.function.Predicate<java.util.List<Card>> enough,
            java.util.function.BiFunction<java.util.List<Card>, Boolean, String> prompt) {
        return choice(which, list, 0, leaves(pay), () -> askUntilDone(list, pay, kind, enough, prompt),
                chosen -> stillIn(list).test(chosen) && enough.test(chosen));
    }

    private java.util.List<Card> askUntilDone(forge.game.card.CardCollectionView list, CostPicks.Pay pay,
            String kind, java.util.function.Predicate<java.util.List<Card>> enough,
            java.util.function.BiFunction<java.util.List<Card>, Boolean, String> prompt) {
        java.util.List<Card> chosen = new java.util.ArrayList<>();
        while (true) {
            forge.game.card.CardCollection left = notPicked(list, chosen);
            boolean pays = enough.test(chosen);
            if (left.isEmpty() && !(pays && CostPicks.waitsForDone(list.size(), chosen.size(), true))) {
                return pays ? chosen : null;
            }
            Pick next = pick(left, chosen, pay, kind, prompt.apply(chosen, pays), pays);
            if (next.back() != null) {
                chosen.remove(next.back());
            } else if (next.card() != null) {
                chosen.add(next.card());
            } else {
                return next.done() ? chosen : null;
            }
        }
    }

    /** [cards] less those in [chosen], in Forge's order. */
    private static forge.game.card.CardCollection notPicked(
            forge.game.card.CardCollectionView cards, java.util.Collection<Card> chosen) {
        return forge.game.card.CardLists.filter(cards, c -> !chosen.contains(c));
    }

    /**
     * One card out of a list Forge built, for a cost that does [pay] to the
     * cards picked for it ([chosen] so far; [pay] null: a single pick with
     * nothing picked before it). With [done], "Done" may end the picking.
     *
     * Spec 0070 -- the question carries the cards picked so far and what
     * the cost does to them (GameHost.offerPicking; to this seat only, as
     * the whole question goes), and accepts a take-back of any of them.
     */
    private Pick pick(forge.game.card.CardCollectionView cards, java.util.List<Card> chosen, CostPicks.Pay pay,
            String kind, String prompt, boolean done) {
        return pick(cards, chosen, pay, kind, prompt, done, 0);
    }

    /**
     * The same; spec 0175 (Decision 36): with [needed] above zero the
     * picking says how many the cost needs ("1 of 2" in the window).
     */
    private Pick pick(forge.game.card.CardCollectionView cards, java.util.List<Card> chosen, CostPicks.Pay pay,
            String kind, String prompt, boolean done, int needed) {
        return pick(cards, chosen, pay, kind, prompt, done, needed, java.util.Map.of());
    }

    /**
     * The same; spec 0208 -- [why]: the cards a selection rule refuses now,
     * by object id, with the reason (a click on one shakes and says it).
     */
    private Pick pick(forge.game.card.CardCollectionView cards, java.util.List<Card> chosen, CostPicks.Pay pay,
            String kind, String prompt, boolean done, int needed, java.util.Map<String, String> why) {
        java.util.LinkedHashMap<String, Card> byId = new java.util.LinkedHashMap<>();
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        for (Card card : cards) {
            // §6.46 -- typed, like every other object id.
            String id = "cost:card:" + card.getId();
            byId.put(id, card);
            labels.put(id, ViewerSnapshot.nameFor(card, player.getView()));
        }
        if (done) {
            labels.put("cost:done", "Done");
        }
        java.util.List<String> picked = new java.util.ArrayList<>();
        chosen.forEach(card -> picked.add("card:" + card.getId()));
        // What backing out of this cost undoes (owner 2026-10-22).
        host.questionFacts.offerSubject(ability);
        if (pay != null) {
            host.questionFacts.offerPicking(needed > 0 ? CostPicks.picking(pay, chosen, player.getView(), needed, needed)
                    : CostPicks.picking(pay, chosen, player.getView()));
        }
        if (!why.isEmpty()) {
            host.questionFacts.offerUnavailable(why);
        }
        try {
            String choice = host.gate().ask(
                    actedForSeat, authorisedSeat, kind, CostPicks.answers(labels.keySet(), picked),
                    // Forge allows a cancel here, and cancelling a cost
                    // cancels the spell, which is a legal answer -- but not
                    // of a cost that must be paid (Cost#isMandatory).
                    mandatory() && !labels.isEmpty(), prompt, pending -> host.publishDecision(pending, labels));
            Card back = CostPicks.taken(choice, chosen);
            if (back != null) {
                return new Pick(null, back);
            }
            return new Pick(DecisionGate.PASS.equals(choice) || "cost:done".equals(choice)
                    ? null : byId.get(choice), null, "cost:done".equals(choice));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return new Pick(null, null);
        }
    }

    /**
     * Pay energy — Aether Hub's "{T}, Pay {E}: Add one mana of any
     * colour", Aetherworks Marvel. A port of Forge's human path: if
     * the player has the energy, confirm, and pay. It was a loud stub,
     * so the first time a player tapped Aether Hub for a colour the
     * match ended (found by the P6-AO check).
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostPayEnergy cost) {
        int amount = cost.getAbilityAmount(ability);
        int have = player.getCounters(forge.game.card.CounterEnumType.ENERGY);
        if (player.canPayEnergy(amount)
                && confirm("Pay " + amount + " energy? You have " + have + ".")) {
            return PaymentDecision.number(amount);
        }
        return null;
    }

    /**
     * Pay life — every fetch land, Dismember's Phyrexian cousins
     * outside the mana cost, Toxic Deluge. A port of Forge's human
     * path: a mandatory cost is simply paid; otherwise, if the player
     * can pay it, they confirm.
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostPayLife cost) {
        int amount = cost.getAbilityAmount(ability);
        if (mandatory()) {
            return PaymentDecision.number(amount);
        }
        if (player.canPayLife(amount, isEffect(), ability)
                && confirm("Pay " + amount + " life? You have " + player.getLife() + ".")) {
            return PaymentDecision.number(amount);
        }
        return null;
    }

    /**
     * Exactly N cards out of a list Forge built, one question each.
     *
     * One at a time for the same reason every multi-select is
     * (§6.105): each answer is one option the gate can check. A
     * pass at any point cancels the cost, as Forge's own input
     * allows.
     */
    private java.util.List<Card> pickCards(CostPicks.Pay pay,
            forge.game.card.CardCollectionView cards, int needed, String kind, String prompt) {
        return choice(CostWords.which(prompt), cards, needed, leaves(pay),
                // Spec 0243 -- a card another part of this cost can't do without is refused, with the reason.
                () -> leaves(pay) && wantedLater(cards)
                        ? askByRule(cards, needed, pay, kind, prompt, this::neededLater)
                        : askCards(pay, cards, needed, kind, prompt),
                stillIn(cards));
    }

    private java.util.List<Card> askCards(CostPicks.Pay pay,
            forge.game.card.CardCollectionView cards, int needed, String kind, String prompt) {
        // Phase 9 Amendment 13 (item 3) -- say whose cost this is and that it
        // is one: "Wirewood Symbiote: return an Elf to its owner's hand to
        // pay its cost." A target asked just before was for something else.
        prompt = costPrompt(prompt);
        java.util.List<Card> chosen = new java.util.ArrayList<>();
        while (true) {
            while (chosen.size() < needed) {
                // Spec 0070 -- what is left is the list less what is picked: a
                // card taken back is offered again. Spec 0267 (Decision 138, A-06):
                // the window shows its own count ("0 of 2"), so the line says no
                // "(1 of 2)" of its own.
                Pick next = pick(notPicked(cards, chosen), chosen, pay, kind, prompt, false, needed);
                if (next.back() != null) {
                    chosen.remove(next.back());
                    continue;
                }
                if (next.card() == null) {
                    return null;
                }
                chosen.add(next.card());
            }
            // Spec 0175 (Decision 37) -- several cards: never paid at the count by
            // themselves. "Done" pays; a click on a picked card takes it back; a
            // pass still backs out of the cost, as on every question before it.
            if (!CostPicks.waitsForDone(needed, chosen.size(), true)) {
                return chosen;
            }
            Pick last = pick(new forge.game.card.CardCollection(), chosen, pay, kind, prompt, true, needed);
            if (last.back() != null) {
                chosen.remove(last.back());
                continue;
            }
            return last.done() ? chosen : null;
        }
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
            forge.game.card.CounterType chosen = choice("remove which counters from " + card.getName(),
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
            int chosenAmount = choice("remove how many counters", () ->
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
    private Card pickOne(
            forge.game.card.CardCollectionView cards, String kind, String prompt) {
        return pickOne(cards, kind, prompt, CostWords.which(prompt));
    }

    /** The same, with the words of the choice when [prompt] is not one to make them from. */
    private Card pickOne(forge.game.card.CardCollectionView cards, String kind, String prompt, String which) {
        return choice(which, cards, 1, false,
                () -> pick(cards, java.util.List.of(), null, kind, prompt, false).card(), cards::contains);
    }

    /**
     * "Discard a card" as a cost -- escalate (Collective Brutality),
     * looting, rummaging. A port of Forge's own HumanCostDecision:
     * the card itself; the whole hand (confirmed); the last drawn;
     * at random (Forge's randomness, not the player's); cards with
     * different names; or N of a type, chosen one at a time. Was a
     * loud stub: Collective Brutality's second mode stopped the match.
     * "+WithSameName" still refuses loudly, by name.
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostDiscard cost) {
        final forge.game.card.CardCollection hand = cost.payCostFromSource()
                ? new forge.game.card.CardCollection(player.getCardsIn(forge.game.zone.ZoneType.Hand))
                : free(player.getCardsIn(forge.game.zone.ZoneType.Hand));
        String type = cost.getType();
        if (cost.payCostFromSource()) {
            return hand.contains(source) ? PaymentDecision.card(source) : null;
        }
        if (type.equals("Hand")) {
            return confirm("Discard your hand (" + PlainWords.count(hand.size(), "card") + ")?")
                    ? PaymentDecision.card(inGraveyardOrder(hand)) : null;
        }
        if (type.equals("LastDrawn")) {
            Card last = player.getLastDrawnCard();
            return hand.contains(last) ? PaymentDecision.card(last) : null;
        }
        int count = cost.getAbilityAmount(ability);
        if (type.equals("Random")) {
            if (phase == Phase.SCOUT) {
                // Forge picks them, and only once the cost is paid.
                agreed = "discard " + PlainWords.some(count, "card") + " at random";
                quiet = true;
                return hand.size() < count ? null : PaymentDecision.number(count);
            }
            return PaymentDecision.card(inGraveyardOrder(
                    new forge.game.card.CardCollection(forge.util.Aggregates.random(hand, count))));
        }
        if (type.contains("+WithSameName")) {
            // Spec 0208 (Decision 81) -- Sphinx of the Chimes: Forge's human
            // path offers the hand's cards of the kind that have a namesake,
            // then only the first one's namesakes; the rest are refused with
            // the reason.
            forge.game.card.CardCollectionView valid = forge.game.card.CardLists.getValidCards(
                    hand, type.replace("+WithSameName", "").split(";"), player, source, ability);
            final forge.game.card.CardCollectionView kind = valid;
            forge.game.card.CardCollectionView paired = forge.game.card.CardLists.filter(valid, c1 -> {
                for (Card card : kind) {
                    if (!card.equals(c1) && card.getName().equals(c1.getName())) {
                        return true;
                    }
                }
                return false;
            });
            if (count == 0) {
                return PaymentDecision.card(new forge.game.card.CardCollection());
            }
            return paid(sameName(paired, count, "Discard " + PlainWords.counted(count, cost.getDescriptiveType())));
        }
        if (type.contains("+WithDifferentNames")) {
            return paid(choice("discard which " + PlainWords.count(count, "card") + " with different names", hand,
                    count, true, () -> ofDifferentNames(hand, count), stillIn(hand)));
        }
        forge.game.card.CardCollectionView valid =
                forge.game.card.CardLists.getValidCards(hand, type.split(";"), player, source, ability);
        if (valid.isEmpty()) {
            return null;
        }
        java.util.List<Card> picked = pickCards(CostPicks.DISCARD, valid, count, "CostDiscard",
                // Spec 0113 (W1-242, W1-243) -- "Goblin Lore: discard 2 cards to pay its cost." (pickCards adds the rest)
                "Discard " + PlainWords.counted(count, cost.getDescriptiveType()) + ".");
        return picked == null ? null : PaymentDecision.card(picked);
    }

    /** Cards of the hand, no two with one name. */
    private java.util.List<Card> ofDifferentNames(forge.game.card.CardCollectionView hand, int count) {
        forge.game.card.CardCollection chosen = new forge.game.card.CardCollection();
        forge.game.card.CardCollectionView left = hand;
        while (chosen.size() < count) {
            Pick next = pick(left, chosen, CostPicks.DISCARD, "CostDiscard",
                    "Discard a card with a name not yet discarded (" + (chosen.size() + 1) + " of " + count
                            + ").", false);
            if (next.back() != null) {
                chosen.remove(next.back());
            } else if (next.card() == null) {
                return null;
            } else {
                chosen.add(next.card());
            }
            left = hand;
            for (Card one : chosen) {
                left = forge.game.card.CardLists.filter(left,
                        forge.game.card.CardPredicates.sharesNameWith(one).negate());
            }
        }
        return chosen;
    }

    /**
     * Spec 0236 (E6) -- a cost that must be paid: "When you cast a spell,
     * sacrifice Standstill. If you do, ..." (CR 118.12; Forge's
     * Cost#isMandatory, as its own human path reads it). Nothing to agree to,
     * and no Cancel on which card pays it.
     */
    private boolean mandatory() {
        return ability != null && ability.getPayCosts() != null && ability.getPayCosts().isMandatory();
    }

    /**
     * Cards about to be discarded together, in the order their owner puts them
     * into the graveyard (CR 404.3; spec 0236, E10): asked only in a game where
     * the order matters (orderMoveToZoneList), as Forge's human path does.
     */
    private forge.game.card.CardCollectionView inGraveyardOrder(forge.game.card.CardCollectionView cards) {
        // Spec 0243 -- asked once everything is agreed to, just before it is paid.
        return cards.size() < 2 || phase == Phase.SCOUT ? cards : player.getController().orderMoveToZoneList(
                cards, forge.game.zone.ZoneType.Graveyard, ability);
    }

    /**
     * A yes/no the player actually answers.
     *
     * Spec 0057, item 3 -- by the card, with what the ability does as its
     * line and the cost's own action as the yes ("Sacrifice"); the pass is
     * the page's "Cancel".
     */
    private boolean confirm(String prompt) {
        if (mandatory() || phase == Phase.SETTLE) {
            return true;
        }
        if (phase == Phase.SCOUT) {
            agreed = CostWords.clause(prompt);
            lastConfirm = prompt;
            return true;
        }
        return confirmAsk(prompt);
    }

    private boolean confirmAsk(String prompt) {
        return confirmAsk(prompt, PlainWords.costAct(prompt));
    }

    /** The question of [confirm], with [act] on its button ("Pay both"). */
    private boolean confirmAsk(String prompt, String act) {
        host.questionFacts.offerSubject(ability);
        Card card = ability == null ? null : ability.getHostCard();
        host.questionFacts.offerCostChoice(act, ability == null || ability.isSpell() ? null
                : PlainWords.effectWords(ability.getParamOrDefault("SpellDescription",
                        String.valueOf(ability.getDescription())), card == null ? null : card.getName()));
        try {
            String choice =
                    host.gate().ask(
                            actedForSeat, authorisedSeat, "confirmPayment",
                            java.util.List.of("confirm:yes"), false, prompt,
                            pending -> host.publishDecision(
                                    // The option keeps its label (the scripted
                                    // games read it); the button says about.act.
                                    pending, java.util.Map.of("confirm:yes", "Pay the cost")));
            return "confirm:yes".equals(choice);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        }
    }

    /**
     * Pay each cost as it is decided, like a human and unlike the AI.
     *
     * Forge's human controller returns true and the AI returns
     * false. The difference matters when a cost is refused partway
     * through: paying as you go leaves the game in the state a
     * player would expect, which is what Proxic is modelling.
     */
    @Override
    public boolean paysRightAfterDecision() {
        return true;
    }

    /** What is paid for, for the files this class is split into: the engine keeps it to its subclasses. */
    SpellAbility getAbility() {
        return ability;
    }

    /** The card it is of; as {@link #getAbility}. */
    Card getSource() {
        return source;
    }
}
