package net.barnflix.proxic.worker.game.ask;

import forge.game.player.Player;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.pay.CostPicks;
import net.barnflix.proxic.worker.game.pay.ManaPayment;
import net.barnflix.proxic.worker.game.pay.MatchCostDecision;
import net.barnflix.proxic.worker.game.pay.OneMove;
import net.barnflix.proxic.worker.game.pay.PayingFor;
import net.barnflix.proxic.worker.game.pay.Payments;
import net.barnflix.proxic.worker.game.report.ActionReports;
import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.view.CardNames;

import java.util.List;

/**
 * Paying: mana, a cost while something resolves, attack taxes, assist, convoke, delve, optional costs.
 */
final class Paying {

    private final MatchController seat;
    private final Player player;

    Paying(MatchController seat) {
        this.seat = seat;
        this.player = seat.getPlayer();
    }

    /**
     * The owner's choice: a trigger's own cost, "you may pay
     * {2}{R}" (Skirk Drill Sergeant): asked as a yes/no BEFORE the
     * payment, and not asked at all when Forge's own check says it cannot
     * be paid -- not paying is then the only answer, and the trigger does
     * nothing. Forge's human path went straight to the payment, whose
     * Cancel was the only "no", once per trigger, affordable or not.
     * Returns whether to go on and play it.
     */
    boolean payForTrigger(SpellAbility sa) {
        if (sa == null || !sa.isTrigger() || !sa.hasParam("Cost") || "0".equals(sa.getParam("Cost"))
                || sa.getPayCosts() == null) {
            return true;
        }
        forge.game.cost.Cost cost = sa.getPayCosts();
        // Mana only: a life, sacrifice or other cost part is confirmed by
        // Forge's own payment ("Pay 2 life?" -- Call of the Ring), and
        // asking here too would ask twice.
        if (!cost.hasManaCost()) {
            return true;
        }
        String words = cost.getTotalMana().toString();
        String name = sa.getHostCard() == null ? "this trigger" : sa.getHostCard().getName();
        if (!CanPay.payable(sa, player)) {
            // The owner's choice: the fizzle window, to both players;
            // no grey line.
            ActionReports reports = seat.host.actions();
            if (reports != null) {
                reports.unpaid(sa, words);
            }
            return false;
        }
        seat.host.questionFacts.offerSubject(sa);
        return seat.yesOrNo.askYesNo("confirmPayment", YesNoWords.payment("Pay " + words + " for " + name + "?"), false);
    }

    /**
     * Pay the mana, by Forge's own path and no other.
     *
     * Forge's own human path, which lives in forge-game and takes
     * a plain PlayerController, so it is a delegation rather than
     * a reimplementation. It calls back into this controller for
     * the interactive part.
     *
     * A mana ability played through the wrong path
     * is one of four measured causes of an INFINITE LOOP: Forge's
     * 999-iteration safety valve is AI-only, so a human-shaped
     * controller that fails to pay is re-offered the same action
     * for ever, at full CPU, with no exception and no log line.
     * The worst measured case was 679,963 identical attempts with
     * targeting succeeding every time. That is why this is a
     * delegation to Forge's own path and not something clever.
     */
    public boolean payManaCost(
            forge.card.mana.ManaCost toPay,
            forge.game.cost.CostPartMana costPartMana,
            SpellAbility sa,
            String prompt,
            forge.game.mana.ManaConversionMatrix matrix,
            boolean effect) {
        return forge.game.player.PlaySpellAbility.payManaCost(
                seat, toPay, costPartMana, sa, player, prompt, matrix, effect);
    }

    /**
     * Passed for, with the OTHER player's spell or ability on the stack:
     * send the board first, so both see what was cast (without it
     * a spell nobody could answer resolves before it is ever drawn, and
     * reads as being skipped; the page holds it a moment). Both ways of
     * passing for a player come here (nothing at all to do, and the
     * player's stops) unless the stack rests first (host.restBeforePass). Public: the stack is.
     */
    void showTheirStack() {
        forge.game.zone.MagicStack stack = player.getGame().getStack();
        if (!stack.isEmpty() && stack.peekAbility().getActivatingPlayer() != null
                && !player.equals(stack.peekAbility().getActivatingPlayer())) {
            seat.host.boardSender.publishSnapshots();
        }
    }

    /**
     * THE PLAYER TAPS THE LANDS
     *
     * Forge's human input asks for permanents one at a time and
     * offers automatic payment only as a BUTTON (InputPayMana's Auto,
     * which hands the payment to the AI's ComputerUtilMana.payManaCost).
     * Proxic has no such button, and for a player forge-ai only checks
     * costs in test mode (payable, currentCost): the rules
     * enforce what is legal and the player decides everything the
     * rules leave open.
     *
     * Owner's framing, 2026-10-18: "we don't want to take
     * decisions away from the player, we want the rules to enforce
     * them."
     */
    public boolean applyManaToCost(
            forge.game.mana.ManaCostBeingPaid toPay,
            SpellAbility ability,
            String prompt,
            forge.game.mana.ManaConversionMatrix matrix,
            boolean effect) {
        // Forge's prompt that is only the card's name
        // ("Monitor Monitor (38)\n"): dropped, the pay window says what it is for.
        if (prompt != null && ability != null && ability.getHostCard() != null
                && PlainWords.tidy(prompt).equals(ability.getHostCard().getName())) {
            prompt = null;
        }
        try {
            return new ManaPayment(seat.host, seat, player, seat.actedForSeat, seat.authorisedSeat)
                    .pay(toPay, ability, effect, prompt);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        }
    }

    /**
     * FORGE decides what is affordable, not Proxic.
     *
     * Every cost type is refused loudly by default and the few
     * that are supported are overridden explicitly, so a cost this
     * adapter cannot represent stops the match and names itself
     * instead of being quietly paid.
     */
    public forge.game.cost.CostDecisionMakerBase getCostDecisionMaker(
            Player payer, SpellAbility ability, boolean effect, String prompt) {
        // The host and both seats, because some costs are a real
        // choice -- which permanent a counter goes on -- and a cost
        // maker that cannot ask would have to guess.
        // A payment whose questions were all asked before Forge
        // began it (payWhileResolving) keeps its answers.
        if (seat.paying != null && seat.paying.getPlayer() == payer && payingFor == ability) {
            return seat.paying;
        }
        return seat.host.questionFacts.costMove(new OneMove(new MatchCostDecision(
                payer, effect, ability, ability.getHostCard(),
                seat.host, seat.actedForSeat, seat.authorisedSeat), payer, effect, ability));
    }
    private SpellAbility payingFor;

    /**
     * Pay [cost] while something resolves (PlaySpellAbility
     * #payCostDuringAbilityResolve). A cost of several parts
     * ("unless you sacrifice 3 creatures and pay 3 life") is one move as well.
     * Forge pays each part here as soon as it is decided, the mana last, so
     * every question is asked first, then the mana is paid on its own -- the
     * last thing that can be backed out of -- then Forge pays the rest with
     * the answers given.
     */
    boolean payWhileResolving(forge.game.cost.Cost cost, SpellAbility sa, String prompt) {
        forge.game.cost.CostPartMana mana = cost.getCostMana();
        boolean due = mana != null && !mana.getMana().isZero();
        long others = cost.getCostParts().stream()
                .filter(part -> !(part instanceof forge.game.cost.CostPartMana)).count();
        if (others + (due ? 1 : 0) < 2) {
            return forge.game.player.PlaySpellAbility.payCostDuringAbilityResolve(seat, player, cost, sa, prompt);
        }
        if (!cost.canPay(sa, player, true)) {
            return false;
        }
        forge.game.cost.Cost rest = cost.copyWithNoMana();
        rest.setMandatory(cost.isMandatory());
        OneMove move = new OneMove(new MatchCostDecision(player, true, sa, sa.getHostCard(), seat.host,
                seat.actedForSeat, seat.authorisedSeat), player, true, sa);
        List<forge.game.cost.CostPart> parts = new java.util.ArrayList<>(rest.getCostParts());
        parts.removeIf(part -> part instanceof forge.game.cost.CostPartMana);
        List<forge.game.cost.CostPart> asked = inPayingOrder(parts);
        if (due) {
            asked.add(0, mana);
        }
        if (!move.ask(asked, parts)) {
            return false;
        }
        if (due && !forge.game.player.PlaySpellAbility.payCostDuringAbilityResolve(
                seat, player, new forge.game.cost.Cost(mana.getMana(), false), sa, prompt)) {
            return false;
        }
        if (!move.settle()) {
            if (due) {
                new forge.game.mana.ManaRefundService(sa).refundManaPaid();
            }
            return false;
        }
        rest.getCostParts().clear();
        rest.getCostParts().addAll(inPayingOrder(parts));
        OneMove before = seat.paying;
        SpellAbility beforeFor = payingFor;
        seat.paying = move;
        payingFor = sa;
        try {
            return forge.game.player.PlaySpellAbility.payCostDuringAbilityResolve(seat, player, rest, sa, prompt);
        } finally {
            seat.paying = before;
            payingFor = beforeFor;
        }
    }

    /**
     * "Add N mana in any combination of colours" -- 88 cards
     * (Manamorphose, Firebrand Archer...). Forge's human screen spreads N
     * among the colours, each at most once when they must differ; here, one
     * mana at a time: "First of 2 mana: which color?".
     */
    public java.util.Map<Byte, Integer> specifyManaCombo(SpellAbility sa, forge.card.ColorSet colorSet,
            int manaAmount, boolean different) {
        java.util.Map<Byte, Integer> result = new java.util.HashMap<>();
        int most = different ? 1 : manaAmount;
        String source = sa == null || sa.getHostCard() == null ? null : sa.getHostCard().getName();
        for (int n = 1; n <= manaAmount; n++) {
            java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
            for (byte color : forge.card.mana.ManaAtom.MANATYPES) {
                if (color != forge.card.mana.ManaAtom.COLORLESS && colorSet.hasAnyColor(color)
                        && result.getOrDefault(color, 0) < most) {
                    labels.put("color:" + color, forge.card.MagicColor.toLongString(color));
                }
            }
            if (labels.isEmpty()) {
                break;
            }
            // "First of 2 mana: which color?"
            String answer = seat.askOne("specifyManaCombo", ActionWords.manaComboWords(source, n, manaAmount, different), labels, true);
            String id = answer == null ? labels.keySet().iterator().next() : answer;
            result.merge(Byte.parseByte(id.substring("color:".length())), 1, Integer::sum);
        }
        return result;
    }

    /**
     * A cost paid while something resolves -- Harnessed Lightning's
     * "pay any amount of {E}", "unless its controller pays", echo,
     * cumulative upkeep. Forge's human controller hands this to
     * PlaySpellAbility.payCostDuringAbilityResolve, which is in
     * forge-game and takes any PlayerController, so this is the same
     * delegation: every confirm and every choice in it comes back to
     * this controller as a question.
     */
    public boolean payCostToPreventEffect(
            forge.game.cost.Cost cost, SpellAbility sa, boolean alreadyPaid,
            forge.util.collect.FCollectionView<Player> allPayers) {
        // What paying is for, and what passing does -- the mana question
        // shows it (it would otherwise read bare "tap something for mana").
        String prompt = null;
        String card = sa.getHostCard() == null ? "it" : CardNames.nameFor(sa.getHostCard(), player.getView());
        if (sa.isKeyword(forge.game.keyword.Keyword.ECHO)) {
            prompt = "Echo for " + card + ": pay it, or pass and " + card + " is sacrificed.";
        } else if (sa.isKeyword(forge.game.keyword.Keyword.CUMULATIVE_UPKEEP)) {
            prompt = "Cumulative upkeep for " + card + ": pay all of it, or pass and " + card + " is sacrificed.";
        } else if (sa.hasParam("UnlessCost") && cost.isOnlyManaCost()) {
            // The owner's choice: an "unless" (Make Disappear, Mana
            // Leak): the asking ability's sentence, what paying is for, and
            // what passing does. Mana only: a confirm for another kind of
            // cost keeps Forge's own "(or: ...)" words, which a prompt drops.
            PayingFor.Unless unless = PayingFor.unless(sa, cost, player.getView());
            seat.host.questionFacts.payingAbout(sa, unless.facts(), false, player);
            try {
                return payWhileResolving(cost, sa, unless.line());
            } finally {
                seat.host.questionFacts.payingAbout(null, null, false);
            }
        }
        return payWhileResolving(cost, sa, prompt);
    }

    /**
     * A cost to attack or block -- Propaganda and Ghostly Prison's tax,
     * War Cadence, and exert (an exerted attacker pays it here, with no
     * further question: Forge pays CostExert from the creature itself).
     * The same delegation as payCostToPreventEffect, worded for the page:
     * Forge's own line carries its internal card number. Passing means the
     * creature doesn't attack (or block).
     */
    public boolean payCombatCost(forge.game.card.Card card, forge.game.cost.Cost cost, SpellAbility sa, String prompt) {
        String name = CardNames.nameFor(card, player.getView());
        boolean blocks = prompt != null && prompt.contains("blocker");
        // The owner's choice: a tax (Propaganda, Ghostly Prison, War
        // Cadence) is not the creature's ability: the window comes from its
        // source(s), found by Forge's own getAttackCost / getBlockCost loop.
        List<forge.game.card.Card> sources = PayingFor.taxSources(card, blocks);
        if (!sources.isEmpty()) {
            PayingFor.Tax tax = PayingFor.tax(card, sources, blocks, player.getView());
            seat.host.questionFacts.payingAbout(sa, tax.about(), true);
            try {
                return payWhileResolving(cost, sa, tax.line());
            } finally {
                seat.host.questionFacts.payingAbout(null, null, false);
            }
        }
        String asked = blocks
                ? name + " blocks: pay its cost, or pass and it doesn't block."
                : name + " attacks: pay its cost, or pass and it doesn't attack.";
        return payWhileResolving(cost, sa, asked);
    }

    /**
     * Assist, the caster's side -- Gang Up, Huddle Up: which other player
     * may help pay the generic mana, or none. Forge's human controller
     * asks it as an optional "choose one".
     */
    public Player choosePlayerToAssistPayment(forge.util.collect.FCollectionView<Player> optionList, SpellAbility sa,
            String title, int max) {
        if (CanPay.CHECKING.get()) {
            return null; // a cost being checked, not paid: no one is asked
        }
        String card = sa.getHostCard() == null ? "This spell" : sa.getHostCard().getName();
        return seat.oneChoice.chooseOne(optionList, null, sa,
                card + " has assist: choose a player to help pay up to " + max + " generic mana, or pass.",
                true, false);
    }

    /**
     * Assist, the helper's side: how much of the generic mana to pay (0 is
     * no help, and the spell goes on), then pay it as any mana payment.
     * A port of Forge's human controller -- as there, a payment started
     * and not finished cancels the spell.
     */
    public boolean helpPayForAssistSpell(forge.game.mana.ManaCostBeingPaid cost, SpellAbility sa, int max,
            int requested) {
        String card = sa.getHostCard() == null ? "a spell" : sa.getHostCard().getName();
        String caster = sa.getActivatingPlayer() == null ? "Your opponent" : sa.getActivatingPlayer().getName();
        int willPay = seat.chooseNumber(sa, caster + " is casting " + card + " with assist: how much of its generic mana"
                + " will you pay? (0 is none)", 0, max);
        if (willPay <= 0) {
            return true;
        }
        forge.game.mana.ManaCostBeingPaid assist =
                new forge.game.mana.ManaCostBeingPaid(forge.card.mana.ManaCost.get(willPay));
        try {
            if (new ManaPayment(seat.host, seat, player, seat.actedForSeat, seat.authorisedSeat)
                    .pay(assist, sa, false, "Assist: pay {" + willPay + "} toward " + caster + "'s " + card + ".")) {
                cost.decreaseGenericMana(willPay);
                return true;
            }
            return false;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        }
    }

    /**
     * Which floating mana pays, when Forge's own automatic payment from
     * the pool finds several equally good. Forge's human controller asks
     * only in its full-control mode and otherwise takes the first; the
     * same here. Proxic's own payments ask for the colour (ManaPayment),
     * so only Forge's automatic paths -- a cost being checked -- reach
     * this.
     */
    public forge.game.mana.Mana chooseManaFromPool(List<forge.game.mana.Mana> manaChoices) {
        return manaChoices.get(0);
    }

    /**
     * Optional additional costs (Entwine, Spree, Kicker, Buyback...) --
     * a port of Forge's human controller, which offers any number of
     * them: one at a time here, pass when done.
     */
    public java.util.List<forge.game.spellability.OptionalCostValue> chooseOptionalCosts(
            SpellAbility chosen, java.util.List<forge.game.spellability.OptionalCostValue> values) {
        java.util.List<forge.game.spellability.OptionalCostValue> left = new java.util.ArrayList<>(values);
        java.util.List<forge.game.spellability.OptionalCostValue> taken = new java.util.ArrayList<>();
        while (!left.isEmpty()) {
            java.util.List<String> texts = new java.util.ArrayList<>();
            // "Kicker {2}{R}", never Forge's en dash.
            left.forEach(v -> texts.add(ActionWords.optionalCostWords(String.valueOf(v))));
            ExtraCostWords.Asked ours = left.size() == 1 ? ExtraCostWords.of(chosen, left.get(0)) : null;
            if (ours != null) {
                texts.set(0, ours.yes());
                seat.host.questionFacts.costWords(ours.titleAndLine(), chosen);
            }
            int picked;
            try {
                picked = seat.askIndex("chooseOptionalCosts", texts, false,
                        "Pay any optional costs for " + chosen.getHostCard().getName()
                                + (taken.isEmpty() ? "?" : "? (" + PlainWords.capitalNumber(taken.size())
                                + " chosen; pass when done.)"));
            } finally {
                seat.host.questionFacts.costWords(null, null);
            }
            if (picked < 0) {
                break;
            }
            taken.add(left.remove(picked));
        }
        return taken;
    }

    /**
     * Delve (Treasure Cruise).
     *
     * Each card exiled from the graveyard pays {1} of the generic
     * cost; how many, and which, is the player's. Forge's own human
     * controller asks for "up to" that many from the graveyard; so
     * does this, one at a time, and passing is "no more".
     */
    public forge.game.card.CardCollectionView chooseCardsToDelve(
            int genericAmount, forge.game.card.CardCollection grave) {
        int most = Math.min(genericAmount, grave.size());
        if (most == 0) {
            return forge.game.card.CardCollection.EMPTY;
        }
        if (CanPay.CHECKING.get()) {
            // A cost being checked, not paid (Forge's CostAdjustment.adjust
            // asks for delve even in test mode, and exiles nothing then):
            // no one is asked. The answer is what delve COULD pay -- as
            // many cards as count -- so "can you afford it?" counts the
            // graveyard (the owner's choice). Without this, Treasure Cruise
            // in hand asks about ten delve questions before every
            // priority (Lab costs delve trace).
            return new forge.game.card.CardCollection(grave.subList(0, most));
        }
        // Each card picked shows the exile star, and can be taken back.
        return new forge.game.card.CardCollection(seat.picks.chooseEntities(
                grave, 0, most, null, null,
                "Delve: exile cards from your graveyard, each paying {1}.", CostPicks.EXILE));
    }

    /** Whether tapping [card] would pay some part of what is still owed. */
    private static boolean paysSome(forge.game.mana.ManaCostBeingPaid owed, forge.game.card.Card card, boolean artifacts) {
        if (artifacts || card.getColor().isColorless()) {
            return new forge.game.mana.ManaCostBeingPaid(owed)
                    .payManaViaConvoke(forge.card.mana.ManaCostShard.COLORLESS.getColorMask()) != null;
        }
        for (forge.card.MagicColor.Color colour : card.getColor()) {
            if (new forge.game.mana.ManaCostBeingPaid(owed).payManaViaConvoke(colour.getColorMask()) != null) {
                return true;
            }
        }
        return false;
    }

    /**
     * Convoke and Improvise.
     *
     * A port of Forge's own InputSelectCardsForConvokeOrImprovise:
     * tap creatures (Convoke), artifacts (Improvise) or either
     * (Waterbend) to pay, one at a time, pass when done. What each tap
     * pays is Forge's ManaCostBeingPaid: an artifact -- or anything
     * tapped for Waterbend -- pays generic; a creature pays a
     * colour it has, and only a creature that could pay more than one
     * remaining colour asks which. A permanent that cannot pay anything
     * still owed is not offered.
     */
    public java.util.Map<forge.game.card.Card, forge.card.mana.ManaCostShard> chooseCardsForConvokeOrImprovise(
            SpellAbility sa,
            forge.card.mana.ManaCost manaCost,
            forge.game.card.CardCollectionView untappedCards,
            boolean artifacts,
            boolean creatures,
            Integer maxReduction) {
        if (CanPay.CHECKING.get()) {
            return couldConvoke(manaCost, untappedCards, artifacts, creatures, maxReduction);
        }
        java.util.Map<forge.game.card.Card, forge.card.mana.ManaCostShard> chosen = new java.util.LinkedHashMap<>();
        // The colour each pick paid, so a take-back can work the
        // cost out again from the picks left.
        java.util.Map<forge.game.card.Card, Byte> colourOf = new java.util.LinkedHashMap<>();
        forge.game.mana.ManaCostBeingPaid remaining = new forge.game.mana.ManaCostBeingPaid(manaCost);
        java.util.List<forge.game.card.Card> left = new java.util.ArrayList<>();
        untappedCards.forEach(left::add);
        int most = Math.min(manaCost.getCMC(), left.size());
        if (maxReduction != null) {
            most = Math.min(most, maxReduction);
        }
        String what = artifacts && creatures ? "an artifact or creature" : creatures ? "a creature" : "an artifact";
        String keyword = artifacts && creatures ? "Waterbend" : creatures ? "Convoke" : "Improvise";

        while (chosen.size() < most && !left.isEmpty() && !remaining.isPaid()) {
            java.util.LinkedHashMap<String, forge.game.card.Card> byId = new java.util.LinkedHashMap<>();
            java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
            for (forge.game.card.Card card : left) {
                if (!paysSome(remaining, card, artifacts)) {
                    continue;
                }
                String id = "card:" + card.getId();
                byId.put(id, card);
                labels.put(id, CardNames.nameFor(card, player.getView()));
            }
            if (byId.isEmpty()) {
                break;
            }
            String choice;
            java.util.List<String> pickedIds = new java.util.ArrayList<>();
            chosen.keySet().forEach(card -> pickedIds.add("card:" + card.getId()));
            seat.host.questionFacts.offerPicking(CostPicks.picking(CostPicks.TAP, chosen.keySet(), player.getView()));
            try {
                choice = seat.host.gate().ask(
                        seat.actedForSeat,
                        seat.authorisedSeat,
                        "chooseCardsForConvokeOrImprovise",
                        CostPicks.answers(byId.keySet(), pickedIds),
                        false,
                        "Choose " + what + " to tap for " + keyword + ". Still owed: " + remaining
                                + " (or pass when done).",
                        pending -> seat.host.publishDecision(pending, labels));
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                break;
            }
            forge.game.card.Card back = CostPicks.taken(choice, chosen.keySet());
            if (back != null) {
                // Taken back: the cost again from the picks that are left,
                // and every card not picked offered again.
                colourOf.remove(back);
                chosen.clear();
                remaining = new forge.game.mana.ManaCostBeingPaid(manaCost);
                for (java.util.Map.Entry<forge.game.card.Card, Byte> one : colourOf.entrySet()) {
                    forge.card.mana.ManaCostShard again = remaining.payManaViaConvoke(one.getValue());
                    if (again != null) {
                        chosen.put(one.getKey(), again);
                    }
                }
                colourOf.keySet().retainAll(chosen.keySet());
                left.clear();
                untappedCards.forEach(card -> {
                    if (!chosen.containsKey(card)) {
                        left.add(card);
                    }
                });
                continue;
            }
            forge.game.card.Card picked = byId.get(choice);
            if (picked == null) {
                break;
            }
            left.remove(picked);
            byte colour;
            if (artifacts) {
                colour = forge.card.mana.ManaCostShard.COLORLESS.getColorMask();
            } else {
                forge.card.ColorSet colours = picked.getColor();
                if (colours.isMulticolor()) {
                    colours = forge.card.ColorSet.fromMask(colours.getColor() & remaining.getUnpaidColors());
                }
                colour = colours.isMulticolor()
                        ? seat.chooseColorAllowColorless("Which color does " + CardNames.nameFor(picked, player.getView())
                                + " pay for " + keyword.toLowerCase(java.util.Locale.ROOT) + "?", picked, colours)
                        : colours.getColor();
            }
            forge.card.mana.ManaCostShard shard = remaining.payManaViaConvoke(colour);
            if (shard != null) {
                chosen.put(picked, shard);
                colourOf.put(picked, colour);
            }
        }
        // A ball from each tapped creature (or artifact) to the
        // symbol it paid; the mana payment after it is the same payment.
        // Once the picking is over, not as each is picked: a
        // pick may be taken back, and the other player is shown nothing
        // until the cost is paid.
        if (!CanPay.CHECKING.get() && !chosen.isEmpty()) {
            // So the mana payment after it can say why these stay tapped.
            seat.host.questionFacts.noteConvoked(sa, keyword.toLowerCase(java.util.Locale.ROOT), chosen.keySet());
            Payments.Payment payment = seat.host.payments().open(sa, manaCost.toString(), true);
            forge.game.mana.ManaCostBeingPaid owing = new forge.game.mana.ManaCostBeingPaid(manaCost);
            for (java.util.Map.Entry<forge.game.card.Card, forge.card.mana.ManaCostShard> one : chosen.entrySet()) {
                byte colour = colourOf.get(one.getKey());
                owing.payManaViaConvoke(colour);
                String paidIn = Payments.colour(colour);
                String symbol = one.getValue().toShortString();
                String from = "card:" + one.getKey().getId();
                seat.host.paid(seat.actedForSeat, payment, sa, owing.toString(), java.util.List.of(
                        one.getKey().getColor().isMulticolor() ? Payments.Mana.fitted(paidIn, symbol, from)
                                : new Payments.Mana(paidIn, symbol, from)));
            }
        }
        return chosen;
    }

    /**
     * Convoke, improvise or waterbend while a cost is only being CHECKED
     * (payable(), the cost shown on a card): no one is asked. Forge's
     * CostAdjustment.adjustCostByConvokeOrImprovise asks the controller
     * even in test mode (it only skips the tapping), so a convoke card in
     * hand asked "Choose a creature to tap for Convoke" twice before every
     * priority with nothing being cast (Lab costs convoke trace,
     * The assist step's problem again (CHECKING).
     *
     * The answer is what the cards COULD pay, so "can you afford it?"
     * counts them (the owner's choice): Forge's AI's own test-mode answer
     * (PlayerControllerAi.chooseCardsForConvokeOrImprovise), less its
     * combat tactics (creatures held back before it attacks, likely
     * blockers held back otherwise) -- the matcher
     * ComputerUtilMana.getConvokeOrImproviseFromList over the cards with
     * no mana ability of their own (as the AI filters them: a Llanowar
     * Elves is already counted as mana, and counting it twice would say
     * a spell is payable when it is not). Waterbend's limit is kept.
     */
    static java.util.Map<forge.game.card.Card, forge.card.mana.ManaCostShard> couldConvoke(
            forge.card.mana.ManaCost manaCost,
            forge.game.card.CardCollectionView untappedCards,
            boolean artifacts,
            boolean creatures,
            Integer maxReduction) {
        java.util.List<forge.game.card.Card> usable = new java.util.ArrayList<>();
        for (forge.game.card.Card card : untappedCards) {
            if (card.getManaAbilities().isEmpty()) {
                usable.add(card);
            }
        }
        java.util.Map<forge.game.card.Card, forge.card.mana.ManaCostShard> could =
                forge.ai.ComputerUtilMana.getConvokeOrImproviseFromList(manaCost, usable, artifacts, creatures);
        if (maxReduction != null && could.size() > maxReduction) {
            java.util.Map<forge.game.card.Card, forge.card.mana.ManaCostShard> kept = new java.util.LinkedHashMap<>();
            for (java.util.Map.Entry<forge.game.card.Card, forge.card.mana.ManaCostShard> e : could.entrySet()) {
                if (kept.size() == maxReduction) {
                    break;
                }
                kept.put(e.getKey(), e.getValue());
            }
            return kept;
        }
        return could;
    }

    /**
     * In what order are the parts of a cost paid
     *
     * NOT ASKED: the order is chosen for the player, and the rules let
     * them pay in any order (CR 601.2h). The owner's choice: every
     * question of the cost is asked here, before Forge pays any part
     * (OneMove), so backing out has paid nothing. Then the mana, which can
     * still be backed out of and is given back; what Forge can give back;
     * life and the like; the cards that leave; sacrifices; and a draw last,
     * so "discard your hand, draw 2 cards" discards the hand it was asked
     * about. Forge's own order holds within each group.
     */
    public List<forge.game.cost.CostPart> orderCosts(List<forge.game.cost.CostPart> costs) {
        List<forge.game.cost.CostPart> ordered = inPayingOrder(costs);
        OneMove move = seat.host.questionFacts.costMove(null);
        if (move != null) {
            // Backed out: Forge's first part, the mana, is then "can't be paid".
            move.ask(ordered, costs);
        }
        return ordered;
    }

    private static List<forge.game.cost.CostPart> inPayingOrder(List<forge.game.cost.CostPart> costs) {
        List<forge.game.cost.CostPart> ordered = new java.util.ArrayList<>(costs);
        ordered.sort(java.util.Comparator.comparingInt(Paying::pointOfNoReturn));
        return ordered;
    }

    /** -1 mana; 0 can be given back; 1 spends a resource on a yes or no; 2 picks cards to lose; 3 sacrifices; 4 draws. */
    static int pointOfNoReturn(forge.game.cost.CostPart part) {
        if (part instanceof forge.game.cost.CostPartMana) {
            return -1;
        }
        if (part instanceof forge.game.cost.CostDraw) {
            return 4;
        }
        if (part instanceof forge.game.cost.CostTap
                || part instanceof forge.game.cost.CostTapType || part instanceof forge.game.cost.CostUntap
                || part instanceof forge.game.cost.CostUntapType || part instanceof forge.game.cost.CostPutCounter
                || part instanceof forge.game.cost.CostPayEnergy) {
            return 0;
        }
        if (part instanceof forge.game.cost.CostPayLife || part instanceof forge.game.cost.CostMill
                || part instanceof forge.game.cost.CostDamage
                || part instanceof forge.game.cost.CostFlipCoin || part instanceof forge.game.cost.CostRollDice
                || part instanceof forge.game.cost.CostGainLife || part instanceof forge.game.cost.CostAddMana) {
            return 1;
        }
        if (part instanceof forge.game.cost.CostSacrifice) {
            return 3;
        }
        return 2;
    }
}
