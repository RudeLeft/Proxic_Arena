package net.barnflix.proxic.worker.game.pay;

import forge.game.card.Card;
import forge.game.cost.CostPartMana;
import forge.game.cost.PaymentDecision;
import forge.game.player.Player;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.ask.GeneratedControllerBase;
import net.barnflix.proxic.worker.game.report.CostSentences;
import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.run.DecisionGate;
import net.barnflix.proxic.worker.game.run.GameHost;
import net.barnflix.proxic.worker.game.view.CardNames;

/**
 * What a cost decides
 *
 * Forge asks this while paying for something. The generated base
 * refuses every cost type loudly, and this overrides only the ones
 * Proxic genuinely supports; anything else names itself and stops
 * the match rather than being paid by a guess.
 *
 * That looks drastic and is the smaller risk. A cost silently
 * "paid" by picking the first legal option is a game that looks
 * fine and is not Magic — the exact class of defect the old project
 * shipped, and the reason neither the first option nor
 * a random one is ever chosen here.
 */
public final class MatchCostDecision extends GeneratedCostDecisionBase {

    final GameHost host;
    final int actedForSeat;
    final int authorisedSeat;

    final CostTotals costTotals = new CostTotals(this);

    final CounterCosts counterCosts = new CounterCosts(this);

    final CardCosts cardCosts = new CardCosts(this);

    final TapCosts tapCosts = new TapCosts(this);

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

    // ---- the owner's choice: a cost is one move ---------------------------------------------

    /**
     * What a visit is for. LIVE: one part, asked and paid at once. SCOUT: what
     * would this part ask? Nothing is asked. ASK: the player's answers are
     * taken and kept, nothing is paid. SETTLE: the decisions, from the answers
     * kept, just before the first part is paid; one that no longer works is
     * asked again.
     */
    enum Phase { LIVE, SCOUT, ASK, SETTLE }

    Phase phase = Phase.LIVE;
    /** SCOUT: the yes or no a part asks ("pay 1 life"), or null. */
    String agreed;
    /** SCOUT: the last yes or no met, as it is asked when it is the only one. */
    private String lastConfirm;
    /** SCOUT: [agreed] is asked by nothing of its own ("sacrifice all"): only named with the rest. */
    boolean quiet;
    /** ASK and SETTLE: the answers kept for the part asked now, in order, and how many are used. */
    private java.util.List<Object> kept = new java.util.ArrayList<>();

    /** An answer, and the words of the question it was given to. */
    private record Kept(String which, Object given) { }

    private int used;
    private final java.util.Map<forge.game.cost.CostPart, java.util.List<Object>> answers =
            new java.util.IdentityHashMap<>();
    /** The cards this cost takes away, and the ones it taps, by the parts asked so far. */
    private final java.util.Set<Card> leaving = new java.util.HashSet<>();
    final java.util.Set<Card> tapping = new java.util.HashSet<>();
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
                decided.cards.forEach(card -> names.add(CardNames.nameFor(card, player.getView())));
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
    String chosenType;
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
    forge.game.card.CardCollection free(forge.game.card.CardCollectionView cards) {
        return phase == Phase.LIVE || leaving.isEmpty() ? new forge.game.card.CardCollection(cards)
                : forge.game.card.CardLists.filter(cards, c -> !leaving.contains(c));
    }

    /**
     * A real choice of this part: [which] its words, [live] the question, and
     * [works] whether an answer kept still does. [needed] of [from] are
     * chosen (0: until a total), and go somewhere else when [leaves].
     */
    @SuppressWarnings("unchecked")
    <T> T choice(String which, Iterable<Card> from, int needed, boolean leaves,
            java.util.function.Supplier<T> live, java.util.function.Predicate<T> works) {
        if (phase == Phase.SCOUT) {
            throw new NeedsChoice(which, from, needed, leaves);
        }
        if (phase == Phase.SETTLE && used < kept.size()) {
            Kept answer = (Kept) kept.get(used++);
            // Only to the question it was given to: one skipped now leaves its answer behind.
            if (answer.which.equals(which) && works.test((T) answer.given)) {
                return (T) answer.given;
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
            kept.add(new Kept(which, answer));
            return answer;
        } finally {
            host.questionFacts.costWords(null, null);
        }
    }

    /** A choice that isn't of cards (a colour, a kind of counter, how many): its own words say it. */
    <T> T choice(String which, java.util.function.Supplier<T> live) {
        return choice(which, live, answer -> true);
    }

    /** The same, and [works] says whether an answer kept still does. */
    <T> T choice(String which, java.util.function.Supplier<T> live, java.util.function.Predicate<T> works) {
        String[] title = words;
        words = null;
        try {
            return choice(which, java.util.List.of(), 1, false, live, works);
        } finally {
            words = title;
        }
    }

    /** Every one of the cards chosen is still in [cards]. */
    static java.util.function.Predicate<java.util.List<Card>> stillIn(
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
                    if (answer instanceof Kept one && one.given instanceof java.util.List<?> cards && !cards.isEmpty()
                            && cards.get(0) instanceof Card card) {
                        return card;
                    }
                }
            }
        }
        return null;
    }

    /** Forge reveals these to the other players next: who revealed what, and for what. */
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

    @Override
    public PaymentDecision visit(forge.game.cost.CostTap cost) {
        return tapCosts.visit(cost);
    }

    @Override
    public PaymentDecision visit(forge.game.cost.CostPutCounter cost) {
        return counterCosts.visit(cost);
    }

    @Override
    public PaymentDecision visit(forge.game.cost.CostRemoveCounter cost) {
        return counterCosts.visit(cost);
    }

    @Override
    public PaymentDecision visit(forge.game.cost.CostExile cost) {
        return cardCosts.visit(cost);
    }

    @Override
    public PaymentDecision visit(forge.game.cost.CostSacrifice cost) {
        return cardCosts.visit(cost);
    }

    /**
     * Draw cards as a cost -- 52 cards (Academy Wall, Daring
     * Saboteur's loot, Baral). A port of Forge's human path: a yes or no,
     * "Academy Wall: draw a card?".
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

    @Override
    public PaymentDecision visit(forge.game.cost.CostReveal cost) {
        return cardCosts.visit(cost);
    }

    @Override
    public PaymentDecision visit(forge.game.cost.CostRevealChosen cost) {
        return cardCosts.visit(cost);
    }

    /**
     * Exert as a cost -- Arena of Glory's "Exert this land", Steward of
     * Solidarity. Every exert cost there is exerts the card itself (36 of
     * 36), so this is Forge's human path for that: a yes or no. Any other
     * form stays the loud stub, so a new card is noticed. (Exerting as a
     * creature attacks is not asked here: Forge pays that from the creature
     * after "Exert which attackers?".)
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

    @Override
    public PaymentDecision visit(forge.game.cost.CostBehold cost) {
        return cardCosts.visit(cost);
    }

    @Override
    public PaymentDecision visit(forge.game.cost.CostBeholdExile cost) {
        return cardCosts.visit(cost);
    }

    @Override
    public PaymentDecision visit(forge.game.cost.CostCollectEvidence cost) {
        return cardCosts.visit(cost);
    }

    @Override
    public PaymentDecision visit(forge.game.cost.CostBlight cost) {
        return counterCosts.visit(cost);
    }

    /**
     * Take damage as a cost -- Blazing Salvo, Browbeat, Book Burning: "unless
     * that player has it deal 5 damage to them". A port of Forge's human
     * path: a yes or no, asked of whoever may pay.
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostDamage cost) {
        int amount = cost.getAbilityAmount(ability);
        return confirm("Have " + source.getName() + " deal " + amount + " damage to you?")
                ? PaymentDecision.number(amount) : null;
    }

    @Override
    public PaymentDecision visit(forge.game.cost.CostUntap cost) {
        return tapCosts.visit(cost);
    }

    @Override
    public PaymentDecision visit(forge.game.cost.CostEnlist cost) {
        return tapCosts.visit(cost);
    }

    /**
     * Mill as a cost -- Sinister Concoction, Deranged Assistant: a yes or no
     * (Forge's human path).
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostMill cost) {
        int amount = cost.getAbilityAmount(ability);
        return confirm("Mill " + PlainWords.some(amount, "card") + "?")
                ? PaymentDecision.number(amount) : null;
    }

    @Override
    public PaymentDecision visit(forge.game.cost.CostForage cost) {
        return cardCosts.visit(cost);
    }

    /**
     * "Have an opponent gain 3 life" as a cost -- Invigorate, Skyshroud
     * Cutter. A port of Forge's human path: which opponent, or none to
     * cancel; "each other player" needs no choice.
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
     * single opponent, so a two-player game asks nothing.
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
    forge.game.player.Player pickPlayer(java.util.List<forge.game.player.Player> players, String kind,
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

    @Override
    public PaymentDecision visit(forge.game.cost.CostPutCardToLib cost) {
        return cardCosts.visit(cost);
    }

    @Override
    public PaymentDecision visit(forge.game.cost.CostUntapType cost) {
        return tapCosts.visit(cost);
    }

    @Override
    public PaymentDecision visit(forge.game.cost.CostRemoveAnyCounter cost) {
        return counterCosts.visit(cost);
    }

    @Override
    public PaymentDecision visit(forge.game.cost.CostExiledMoveToGrave cost) {
        return cardCosts.visit(cost);
    }

    @Override
    public PaymentDecision visit(forge.game.cost.CostUnattach cost) {
        return tapCosts.visit(cost);
    }

    @Override
    public PaymentDecision visit(forge.game.cost.CostExileFromStack cost) {
        return cardCosts.visit(cost);
    }

    /** Choose a creature type as a cost -- Caller of the Hunt, Celestial Reunion (Forge's type question). */
    @Override
    public PaymentDecision visit(forge.game.cost.CostChooseCreatureType cost) {
        String choice = choice("choose a creature type", () -> player.getController().chooseSomeType("Creature",
                ability, forge.card.CardType.getAllCreatureTypes(), true));
        return choice == null ? null : PaymentDecision.type(choice);
    }

    /**
     * Choose a colour as a cost: Specialize (Skanos, Dragon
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
            // The window points at the card being specialized.
            host.questionFacts.offerSubject(ability);
            return player.getController().chooseColors(
                    source.getName() + ": choose a color.", ability, n, n, forge.card.ColorSet.WUBRG);
        });
        return picked == null || picked.countColors() < n ? null : PaymentDecision.colors(picked);
    }

    // --- The owner's choice: the selection rules ---------------------------

    /** Cards chosen, or null (the cost backed out of) as Forge's "could not pay". */
    static PaymentDecision paid(java.util.List<Card> chosen) {
        return chosen == null ? null : PaymentDecision.card(chosen);
    }

    /** Whether a card picked for [pay] goes somewhere else. */
    static boolean leaves(CostPicks.Pay pay) {
        return pay != CostPicks.TAP && pay != CostPicks.UNTAP && pay != CostPicks.REVEAL && pay != CostPicks.BEHOLD
                && pay != CostPicks.UNATTACH && pay != CostPicks.GAIN_CONTROL;
    }

    /**
     * The question names whose cost it is:
     * "Wirewood Symbiote: return an Elf to its owner's hand to pay its cost."
     */
    String costPrompt(String prompt) {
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
     * The owner's choice (safety net A): a cost this adapter
     * cannot answer yet. On a player's own spell or ability (not an effect,
     * not a trigger) not paying is always a legal answer: it returns null,
     * as a Cancel does, so Forge takes the spell or ability back and refunds
     * what was paid (PlaySpellAbility.playAbility, GameActionUtil
     * .rollbackAbility). The player is told in the standard report window;
     * the other player is told nothing; admins get the loud line and the
     * REACHED_COSTS record. A cost paid as an effect or a trigger (an
     * "unless", cumulative upkeep) still stops the match loudly: there, not
     * paying has consequences the player did not choose (STUB-002).
     */
    @Override
    protected PaymentDecision refuse(String costType) {
        if (!takesBack(ability, player, isEffect())) {
            return loud(costType, source);
        }
        REACHED_COSTS.merge(costType, 1, Integer::sum);
        System.err.println("[COST TAKEN BACK] " + costType + GeneratedControllerBase.about(source)
                + " -- not built yet; the player's spell or ability was taken back and refunded"
                + ", the match goes on");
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
        // "Roll a six-sided die for Clay Golem?", "Roll 2 six-sided dice ..."
        return confirm("Roll " + diceWords(amount, cost.getType()) + " for "
                + source.getName() + "?") ? PaymentDecision.number(amount) : null;
    }

    /**
     * "a 6-sided die", "2 dice with 6 sides" ([sides] Forge's "6"); digits, and two numbers never side by side ("2 6-sided dice").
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
     * it reads.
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

    @Override
    public PaymentDecision visit(forge.game.cost.CostPutCounterYou cost) {
        return counterCosts.visit(cost);
    }

    @Override
    public PaymentDecision visit(forge.game.cost.CostReturn cost) {
        return cardCosts.visit(cost);
    }

    @Override
    public PaymentDecision visit(forge.game.cost.CostTapType cost) {
        return tapCosts.visit(cost);
    }

    /** "untapped creatures you control": the plural alone. */
    static String many(String what) {
        return PlainWords.counted(2, what).replaceFirst("^(two|2) ", "");
    }

    /**
     * One pick of a cost paid card by card: a card, a card
     * picked before taken back ([back]), or neither (a pass, or Done).
     */
    record Pick(Card card, Card back, boolean done) {
        Pick(Card card, Card back) {
            this(card, back, false);
        }
    }

    /**
     * The owner's choice: cards of [list] one at a time until they
     * are [enough], then more or Done (collect evidence, "tap any
     * number"). Null when the player backs out, at any point: Cancel never
     * pays. The last card left is no Done either: several picked wait for it,
     * and only the one card there ever was is answered by its click.
     */
    java.util.List<Card> pickUntilDone(String which, forge.game.card.CardCollectionView list,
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

    /**
     * Crew and its kin: creatures of [list] tapped one at a time until their
     * [power] is [least]; the question carries both numbers ("2 of 3 power").
     */
    java.util.List<Card> pickPower(forge.game.card.CardCollectionView list, int least,
            java.util.function.ToIntFunction<java.util.List<Card>> power) {
        return choice("tap which creatures with total power " + least + " or more", list, 0,
                leaves(CostPicks.TAP), () -> askPower(list, least, power),
                chosen -> stillIn(list).test(chosen) && power.applyAsInt(chosen) >= least);
    }

    private java.util.List<Card> askPower(forge.game.card.CardCollectionView list, int least,
            java.util.function.ToIntFunction<java.util.List<Card>> power) {
        java.util.List<Card> chosen = new java.util.ArrayList<>();
        while (power.applyAsInt(chosen) < least) {
            forge.game.card.CardCollection left = notPicked(list, chosen);
            if (left.isEmpty()) {
                return null;
            }
            com.google.gson.JsonObject picking = CostPicks.picking(CostPicks.TAP, chosen, player.getView());
            picking.addProperty("power", power.applyAsInt(chosen));
            picking.addProperty("powerNeeded", least);
            Pick next = pick(left, chosen, picking, "CostTapType",
                    "Tap creatures with " + least + " power in all.", false, java.util.Map.of());
            if (next.back() != null) {
                chosen.remove(next.back());
            } else if (next.card() != null) {
                chosen.add(next.card());
            } else {
                return null;
            }
        }
        return chosen;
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
     * The question carries the cards picked so far and what
     * the cost does to them (QuestionFacts.offerPicking; to this seat only, as
     * the whole question goes), and accepts a take-back of any of them.
     */
    Pick pick(forge.game.card.CardCollectionView cards, java.util.List<Card> chosen, CostPicks.Pay pay,
            String kind, String prompt, boolean done) {
        return pick(cards, chosen, pay, kind, prompt, done, 0);
    }

    /**
     * The same (the owner's choice): with [needed] above zero the
     * picking says how many the cost needs ("1 of 2" in the window).
     */
    Pick pick(forge.game.card.CardCollectionView cards, java.util.List<Card> chosen, CostPicks.Pay pay,
            String kind, String prompt, boolean done, int needed) {
        return pick(cards, chosen, pay, kind, prompt, done, needed, java.util.Map.of());
    }

    /**
     * The same; [why]: the cards a selection rule refuses now,
     * by object id, with the reason (a click on one shakes and says it).
     */
    Pick pick(forge.game.card.CardCollectionView cards, java.util.List<Card> chosen, CostPicks.Pay pay,
            String kind, String prompt, boolean done, int needed, java.util.Map<String, String> why) {
        com.google.gson.JsonObject picking = pay == null ? null
                : needed > 0 ? CostPicks.picking(pay, chosen, player.getView(), needed, needed)
                : CostPicks.picking(pay, chosen, player.getView());
        return pick(cards, chosen, picking, kind, prompt, done, why);
    }

    /** The same, with the question's [picking] already made (null: none). */
    private Pick pick(forge.game.card.CardCollectionView cards, java.util.List<Card> chosen,
            com.google.gson.JsonObject picking, String kind, String prompt, boolean done,
            java.util.Map<String, String> why) {
        java.util.LinkedHashMap<String, Card> byId = new java.util.LinkedHashMap<>();
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        for (Card card : cards) {
            // Typed, like every other object id.
            String id = "cost:card:" + card.getId();
            byId.put(id, card);
            labels.put(id, CardNames.nameFor(card, player.getView()));
        }
        if (done) {
            labels.put("cost:done", "Done");
        }
        java.util.List<String> picked = new java.util.ArrayList<>();
        chosen.forEach(card -> picked.add("card:" + card.getId()));
        // What backing out of this cost undoes (the owner's choice).
        host.questionFacts.offerSubject(ability);
        if (picking != null) {
            host.questionFacts.offerPicking(picking);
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
     * the player has the energy, confirm, and pay. An amount the player
     * just chose for it (Harnessed Lightning) is not asked about again.
     */
    @Override
    public PaymentDecision visit(forge.game.cost.CostPayEnergy cost) {
        int amount = cost.getAbilityAmount(ability);
        int have = player.getCounters(forge.game.card.CounterEnumType.ENERGY);
        boolean agreed = player.getController() instanceof net.barnflix.proxic.worker.game.ask.MatchController seat
                && seat.energyAgreed(ability, amount);
        if (player.canPayEnergy(amount)
                && (agreed || confirm("Pay " + amount + " energy? You have " + have + "."))) {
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
     * One at a time for the same reason every multi-select is:
     * each answer is one option the gate can check. A
     * pass at any point cancels the cost, as Forge's own input
     * allows.
     */
    java.util.List<Card> pickCards(CostPicks.Pay pay,
            forge.game.card.CardCollectionView cards, int needed, String kind, String prompt) {
        return choice(CostWords.which(prompt), cards, needed, leaves(pay),
                // A card another part of this cost can't do without is refused, with the reason.
                () -> leaves(pay) && wantedLater(cards)
                        ? cardCosts.askByRule(cards, needed, pay, kind, prompt, this::neededLater)
                        : askCards(pay, cards, needed, kind, prompt),
                stillIn(cards));
    }

    private java.util.List<Card> askCards(CostPicks.Pay pay,
            forge.game.card.CardCollectionView cards, int needed, String kind, String prompt) {
        // Say whose cost this is and that it
        // is one: "Wirewood Symbiote: return an Elf to its owner's hand to
        // pay its cost." A target asked just before was for something else.
        prompt = costPrompt(prompt);
        java.util.List<Card> chosen = new java.util.ArrayList<>();
        while (true) {
            while (chosen.size() < needed) {
                // What is left is the list less what is picked: a
                // card taken back is offered again.
                // The owner's choice: the window shows its own count ("0 of 2"), so the line says no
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
            // The owner's choice: several cards: never paid at the count by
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

    @Override
    public PaymentDecision visit(forge.game.cost.CostDiscard cost) {
        return cardCosts.visit(cost);
    }

    /**
     * A cost that must be paid: "When you cast a spell,
     * sacrifice Standstill. If you do, ..." (CR 118.12; Forge's
     * Cost#isMandatory, as its own human path reads it). Nothing to agree to,
     * and no Cancel on which card pays it.
     */
    private boolean mandatory() {
        return ability != null && ability.getPayCosts() != null && ability.getPayCosts().isMandatory();
    }

    /**
     * A yes/no the player actually answers.
     *
     * By the card, with what the ability does as its
     * line and the cost's own action as the yes ("Sacrifice"); the pass is
     * the page's "Cancel".
     */
    boolean confirm(String prompt) {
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
        return confirmAsk(prompt, CostSentences.costAct(prompt));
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
