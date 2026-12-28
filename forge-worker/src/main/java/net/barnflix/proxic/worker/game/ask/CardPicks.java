package net.barnflix.proxic.worker.game.ask;

import forge.game.player.Player;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.run.DecisionGate;
import net.barnflix.proxic.worker.game.pay.CostPicks;
import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.view.ViewerSnapshot;

import java.util.List;

/**
 * Choosing several cards: to discard, sacrifice, exile, reveal or put somewhere.
 */
final class CardPicks {

    private final MatchController seat;
    private final Player player;

    CardPicks(MatchController seat) {
        this.seat = seat;
        this.player = seat.getPlayer();
    }

    /**
     * Discarding down to hand size — §6.105, AGENTS FORGE-RULE.
     *
     * The rules say discard; the only question is WHICH, and that
     * is entirely the player's. Forge's own human input sets
     * min = max = nDiscard and `setCancelAllowed(false)`, so
     * there is no "no" to offer and the decision is marked
     * mandatory.
     *
     * Asked ONE CARD AT A TIME rather than as a multi-select.
     * That is how a person does it, it needs no new protocol
     * shape, and a half-finished selection cannot be submitted:
     * each answer is final on its own and the next question
     * reflects it. Forge's desktop client selects them all in one
     * InputSelectCardsFromList (its mobile port, a multi-select
     * list); the outcome is identical.
     *
     * Interruption returns what has been chosen so far rather
     * than nothing. The worker is shutting down at that point,
     * and a partial honest answer beats a confident empty one.
     */
    public forge.game.card.CardCollectionView chooseCardsToDiscardToMaximumHandSize(int nDiscard) {
        forge.game.card.CardCollection chosen = new forge.game.card.CardCollection();
        if (nDiscard <= 0) {
            return chosen;
        }

        try {
            while (chosen.size() < nDiscard) {
                java.util.LinkedHashMap<String, forge.game.card.Card> byId =
                        new java.util.LinkedHashMap<>();
                java.util.LinkedHashMap<String, String> labels =
                        new java.util.LinkedHashMap<>();
                for (forge.game.card.Card card
                        : player.getCardsIn(forge.game.zone.ZoneType.Hand)) {
                    if (chosen.contains(card)) {
                        continue;
                    }
                    String id = "discard:card:" + card.getId();
                    byId.put(id, card);
                    labels.put(id, card.getName());
                }
                if (byId.isEmpty()) {
                    // Fewer cards in hand than Forge asked for.
                    // Nothing to invent; give back what there is.
                    return chosen;
                }

                // Spec 0061, item 3 -- how many cards are still to go, so the
                // page can let the player pick them all, then confirm.
                com.google.gson.JsonObject how = new com.google.gson.JsonObject();
                how.addProperty("discard", nDiscard - chosen.size());
                String choice = arrangedAsk(how, () ->
                        seat.host.gate().ask(
                                seat.actedForSeat,
                                seat.authorisedSeat,
                                "chooseCardsToDiscardToMaximumHandSize",
                                new java.util.ArrayList<>(byId.keySet()),
                                true,
                                pending -> seat.host.publishDecision(pending, labels)));

                forge.game.card.Card card = byId.get(choice);
                if (card == null && seat.host.gate().closed()) {
                    // A concession ended the game while this was asked
                    // (§7.55): the gate now answers every question "no"
                    // at once, and asking again would spin Forge's thread
                    // for ever -- the game never reached its end (CI
                    // 2026-11-09, a spectator never told the result).
                    return chosen;
                }
                if (card == null) {
                    // The gate refuses a pass on a mandatory
                    // decision, so this means the answer named
                    // something that is no longer in hand. Ask
                    // again with a fresh list.
                    continue;
                }
                chosen.add(card);
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        return chosen;
    }

    /**
     * Choose SEVERAL things for an effect — §6.90, §6.93.
     *
     * The plural of chooseSingleEntityForEffect, and not a rare one: it is
     * what Elspeth Resplendent's -3 asks, and what every "choose up
     * to N" and "put any number of them" ends in. Reached by a
     * perfectly ordinary card, and until now it failed the match
     * loudly — correctly, but a planeswalker whose second ability
     * stops the game is not a game.
     *
     * ONE AT A TIME, like combat and like modes. It needs no new
     * protocol shape, every answer is final on its own, and a
     * half-made selection cannot be submitted. The first `min` are
     * compulsory and the rest are not, so the question stops
     * refusing a pass once the minimum is met — "that is all I
     * want" is the ordinary answer to "up to three".
     *
     * Forge's own human path allows a cancel exactly when min is
     * zero, which is the same rule stated from the other end.
     */
    public <T extends forge.game.GameEntity> java.util.List<T> chooseEntitiesForEffect(
            forge.util.collect.FCollectionView<T> optionList,
            int min,
            int max,
            forge.game.player.DelayedReveal delayedReveal,
            SpellAbility sa,
            String title,
            Player targetedPlayer,
            java.util.Map<String, Object> params) {
        return chooseEntities(optionList, min, max, delayedReveal, sa, title, CostPicks.PICK);
    }

    /**
     * {@link #chooseEntitiesForEffect}, with what happens to the cards picked
     * (spec 0071: the sign each pick shows while the window is open --
     * Escape's and Delve's exile star, a search's "to your hand").
     */
    <T extends forge.game.GameEntity> java.util.List<T> chooseEntities(
            forge.util.collect.FCollectionView<T> optionList,
            int min,
            int max,
            forge.game.player.DelayedReveal delayedReveal,
            SpellAbility sa,
            String title,
            CostPicks.Pay pay) {
        if (optionList == null || optionList.isEmpty()) {
            return new java.util.ArrayList<>();
        }
        if (optionList.anyMatch(seat.oneChoice::outsideTheirGame)) {
            forge.util.collect.FCollection<T> inside = new forge.util.collect.FCollection<>();
            optionList.forEach(one -> {
                if (!seat.oneChoice.outsideTheirGame(one)) {
                    inside.add(one);
                }
            });
            return chooseEntities(inside, Math.min(min, inside.size()), max, delayedReveal, sa, title, pay);
        }
        // Shown with the first question only. Repeating seven card
        // names above every pick is noise, and the player has
        // already read them.
        String context = Looking.revealed(delayedReveal);
        // Phase 9 W-10 -- Fact or Fiction's split: the cards are picked
        // for pile 1 one at a time; the page shows both piles. W-09 -- a
        // search, the top few, another player's hand: the cards as
        // pictures in the tray.
        java.util.List<T> list = new java.util.ArrayList<>();
        optionList.forEach(list::add);
        com.google.gson.JsonObject how = null;
        if (sa != null && sa.getApi() == forge.game.ability.ApiType.TwoPiles) {
            how = MatchController.layout("split", "piles");
            seat.ordering.pilesSay(sa, how);
        } else {
            String zone = seat.looking.zoneToShow(list);
            if (zone != null) {
                how = MatchController.layout("zone", zone);
                seat.looking.whoseLibrary(zone, list, how);
            }
        }
        // Spec 0071 -- the picks so far stay in the window, signed, and can
        // be taken back; not where that would be wrong (CostPicks.takesBack).
        com.google.gson.JsonObject outer = how != null ? how : seat.host.questionFacts.arrange();
        boolean split = outer != null && outer.has("split");
        String to = outer != null && outer.has("to") ? outer.get("to").getAsString() : null;
        CostPicks.Pay signed = CostPicks.takesBack(
                Math.min(max, list.size()), Looking.cardsAmong(list).size() == list.size(),
                split ? "split" : to != null ? "to" : null, to) ? pay : null;
        if (how == null) {
            // Spec 0264 item 3 -- Brainstorm's put-back says its count itself ("Put 2 cards ...").
            return pickSeveral("chooseEntitiesForEffect", optionList, min, max, title, context,
                    "top".equals(to) ? null : "or pass", signed);
        }
        return seat.looking.shownNow(Looking.cardsAmong(list), how,
                () -> pickSeveral("chooseEntitiesForEffect", list, min, max, title, context, "or pass", signed));
    }

    /**
     * Several of `options`, one question per pick, between min and max --
     * the loop chooseEntitiesForEffect, sacrifice, destroy, enlist, exert,
     * reveal, splice, discard-unless-type and others share. Each
     * pick is its own question of `kind`, so the board answers it with a
     * click and the record sees which question it was.
     */
    <T extends forge.game.GameEntity> java.util.List<T> pickSeveral(
            String kind, Iterable<T> options, int min, int max, String title, String context) {
        return pickSeveral(kind, options, min, max, title, context, "or pass");
    }

    /** The same, with what ends the picking named as the page names it ("then Done"). */
    <T extends forge.game.GameEntity> java.util.List<T> pickSeveral(
            String kind, Iterable<T> options, int min, int max, String title, String context, String stop) {
        return pickSeveral(kind, options, min, max, title, context, stop, null);
    }

    /**
     * The same; with [pay] (spec 0071) each question carries the cards
     * picked so far and what happens to them (`picking`, to the asking
     * seat only), and accepts a take-back of any of them, which offers the
     * card again in Forge's order. Forge is handed the list only when the
     * picking is over, so a take-back undoes nothing in the game.
     */
    <T extends forge.game.GameEntity> java.util.List<T> pickSeveral(
            String kind, Iterable<T> options, int min, int max, String title, String context, String stop,
            CostPicks.Pay pay) {
        java.util.List<T> chosen = new java.util.ArrayList<>();
        java.util.List<T> remaining = new java.util.ArrayList<>();
        options.forEach(remaining::add);
        // Spec 0175 (Decision 37) -- a pass, or an unanswerable question, ends
        // the picking; reaching the count does not (Done, below).
        boolean stopped = false;

        while (true) {
            while (!stopped && chosen.size() < max && !remaining.isEmpty()) {
                java.util.LinkedHashMap<String, T> byId = new java.util.LinkedHashMap<>();
                java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
                for (T candidate : remaining) {
                    // §6.46 — typed, because a card id and a player id
                    // share a number space.
                    String id = (candidate instanceof forge.game.card.Card card)
                            ? "card:" + card.getId()
                            : "player:" + candidate.getId();
                    byId.put(id, candidate);
                    // The name as this player sees it: Forge's toString adds
                    // its internal number ("Grizzly Bears (62)"), and a list
                    // of cards off the board shows the label as it is.
                    labels.put(id, candidate instanceof forge.game.card.Card card
                            ? ViewerSnapshot.nameFor(card, player.getView())
                            : String.valueOf(candidate));
                }

                boolean mandatory = chosen.size() < min;
                // A lone required pick needs no count: the title says it; nor a
                // question that says its own (stop null, spec 0264 item 3).
                String prompt = min == 1 && max == 1 || stop == null
                        ? title
                        : title + (mandatory
                            ? " (" + PlainWords.number(min - chosen.size()) + " more needed)"
                            : " (up to " + (chosen.isEmpty() ? PlainWords.number(max)
                                    : PlainWords.number(max - chosen.size()) + " more") + ", " + stop + ")");
                if (chosen.isEmpty() && !context.isEmpty()) {
                    prompt = prompt + " " + context;
                }

                T picked;
                java.util.List<String> answers = new java.util.ArrayList<>(byId.keySet());
                java.util.List<forge.game.card.Card> pickedCards = new java.util.ArrayList<>();
                if (pay != null) {
                    chosen.forEach(one -> pickedCards.add((forge.game.card.Card) one));
                    java.util.List<String> pickedIds = new java.util.ArrayList<>();
                    pickedCards.forEach(card -> pickedIds.add("card:" + card.getId()));
                    answers = CostPicks.answers(byId.keySet(), pickedIds);
                    seat.host.questionFacts.offerPicking(CostPicks.picking(pay, pickedCards, player.getView(), min, max));
                }
                try {
                    String choice =
                            seat.host.gate().ask(
                                    seat.actedForSeat,
                                    seat.authorisedSeat,
                                    kind,
                                    answers,
                                    mandatory,
                                    prompt,
                                    pending -> seat.host.publishDecision(pending, labels));
                    if (DecisionGate.PASS.equals(choice)) {
                        // Only reachable once the minimum is met; the
                        // gate refuses a pass before that.
                        stopped = true;
                        break;
                    }
                    forge.game.card.Card back = pay == null ? null : CostPicks.taken(choice, pickedCards);
                    if (back != null) {
                        // Spec 0071 -- taken back: offered again where it was.
                        chosen.remove(back);
                        remaining = CostPicks.left(options, chosen);
                        continue;
                    }
                    picked = byId.get(choice);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    picked = null;
                }

                if (picked == null) {
                    if (!mandatory) {
                        stopped = true;
                        break;
                    }
                    // Required and unanswerable: the first remaining
                    // candidate is the only answer certainly still
                    // valid, and returning short of the minimum would
                    // strand the effect.
                    picked = remaining.get(0);
                }
                remaining.remove(picked);
                chosen.add(picked);
            }
            // Spec 0175 (Decision 37) -- several picks, nothing more to pick: never
            // sent by themselves. Done, or a click on a picked card takes it back
            // (only where picks are held and signed, [pay]: spec 0071's windows).
            if (stopped || pay == null
                    || !CostPicks.waitsForDone(max, chosen.size(), chosen.size() >= max || remaining.isEmpty())) {
                break;
            }
            T back = askDone(kind, title, chosen, pay, min, max);
            if (back == null) {
                break;
            }
            chosen.remove(back);
            remaining = CostPicks.left(options, chosen);
        }
        return chosen;
    }

    /**
     * Spec 0175 (Decision 37) -- the last question of several picks: "Done"
     * (or a pass, the same), or a take-back of one picked card, which is
     * returned. Asked with the picks so far, as every pick question is.
     */
    private <T extends forge.game.GameEntity> T askDone(
            String kind, String title, java.util.List<T> chosen, CostPicks.Pay pay, int min, int max) {
        java.util.List<forge.game.card.Card> pickedCards = new java.util.ArrayList<>();
        chosen.forEach(one -> pickedCards.add((forge.game.card.Card) one));
        java.util.List<String> pickedIds = new java.util.ArrayList<>();
        pickedCards.forEach(card -> pickedIds.add("card:" + card.getId()));
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        labels.put(CostPicks.DONE, "Done");
        seat.host.questionFacts.offerPicking(CostPicks.picking(pay, pickedCards, player.getView(), min, max));
        try {
            String choice = seat.host.gate().ask(seat.actedForSeat, seat.authorisedSeat, kind,
                    CostPicks.answers(labels.keySet(), pickedIds), false, title,
                    pending -> seat.host.publishDecision(pending, labels));
            forge.game.card.Card back = CostPicks.taken(choice, pickedCards);
            if (back == null) {
                return null;
            }
            for (T one : chosen) {
                if (one == back) {
                    return one;
                }
            }
            return null;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return null;
        }
    }

    /**
     * "Sacrifice a creature" as an EFFECT -- Eldrazi Monument, Diabolic
     * Edict, Innocent Blood, Emerge, Balance (Phase 8 Part 1, spec 0001).
     * Was a loud stub: Eldrazi Monument stopped the owner's game at turn
     * 10 (2026-10-22). A port of Forge's own human controller
     * (choosePermanentsTo): never more than there are; asked even when
     * only one is legal (owner, 0001 D2) -- you see what you lose; a pass
     * only when Forge allows none (an optional Emerge).
     */
    public forge.game.card.CardCollectionView choosePermanentsToSacrifice(
            SpellAbility sa, int min, int max, forge.game.card.CardCollectionView valid, String message) {
        return choosePermanents("choosePermanentsToSacrifice", "Sacrifice", sa, min, max, valid, message);
    }

    /** Destroying your own permanents of your choice -- the same question (0001 D1). */
    public forge.game.card.CardCollectionView choosePermanentsToDestroy(
            SpellAbility sa, int min, int max, forge.game.card.CardCollectionView valid, String message) {
        return choosePermanents("choosePermanentsToDestroy", "Destroy", sa, min, max, valid, message);
    }

    private forge.game.card.CardCollectionView choosePermanents(
            String kind, String verb, SpellAbility sa, int min, int max,
            forge.game.card.CardCollectionView valid, String message) {
        int most = Math.min(max, valid == null ? 0 : valid.size());
        if (most <= 0) {
            return forge.game.card.CardCollection.EMPTY;
        }
        int least = Math.min(min, most);
        seat.host.questionFacts.offerSubject(sa, player.getView());
        // Forge's own English, and what is asking -- often the other
        // player's card: "Diabolic Edict: sacrifice a creature".
        String what = message == null || message.isBlank() ? "permanent" : message;
        String count = least == most
                ? PlainWords.some(most, what)
                : (least == 0 ? "up to " : PlainWords.number(least) + " to ")
                        + PlainWords.number(most) + " " + PlainWords.plural(what);
        forge.game.card.Card source = sa == null ? null : sa.getHostCard();
        String title = source == null
                ? verb + " " + count
                : ViewerSnapshot.nameFor(source, player.getView()) + ": "
                        + verb.toLowerCase(java.util.Locale.ROOT) + " " + count;
        // Spec 0112 -- an "each player" sacrifice: who chooses after this
        // player (for the server's waiting line) and what the players before
        // them sacrificed (for this player's window), on every question of it.
        boolean sacrifice = "choosePermanentsToSacrifice".equals(kind);
        if (sacrifice) {
            seat.host.questionFacts.offerSacrificeTurns(SacrificeTurns.facts(player.getGame(), sa, player,
                    each -> each.getController() instanceof MatchController asked
                            ? asked.authorisedSeat : seat.host.seatOf(each.getOriginalLobbyPlayer()),
                    each -> seat.host.seatOf(each.getOriginalLobbyPlayer())));
        }
        forge.game.card.CardCollection chosen;
        try {
            chosen = new forge.game.card.CardCollection(pickSeveral(kind, valid, least, most, title, ""));
        } finally {
            if (sacrifice) {
                seat.host.questionFacts.offerSacrificeTurns(null);
            }
        }
        if (sacrifice) {
            SacrificeTurns.chose(player.getGame(), sa, player, chosen);
        }
        return chosen;
    }

    /**
     * Pay with cards, while something resolves -- Phase 8, ~200 cards: "...
     * unless you return an untapped Island" (Coral Atoll and the karoos),
     * "unless you sacrifice a creature" (Bellowing Mauler), discard,
     * reveal, put into a library, tap. A port of Forge's human controller:
     * exactly [amount] of Forge's list, one click each; a pass, where the
     * payment is optional, declines the whole payment. Was a loud stub.
     */
    public forge.game.card.CardCollectionView chooseCardsForCost(
            forge.game.card.CardCollectionView options, SpellAbility sa,
            forge.game.cost.CostPartWithList cost, int amount, boolean isOptional, String prompt) {
        if (amount <= 0) {
            return forge.game.card.CardCollection.EMPTY;
        }
        if (seat.paying != null && seat.paying.asked(cost)) {
            return seat.paying.cardsFor(cost); // spec 0243: chosen before any part was paid
        }
        if (options == null || options.size() < amount) {
            return null;
        }
        seat.host.questionFacts.offerSubject(sa, player.getView());
        // Spec 0208 -- Jotun Grunt's cumulative upkeep (two cards from a
        // single graveyard): the player says no at "from whose graveyard?",
        // which Forge asks first. Here Forge's own code cannot take a pass
        // (PlaySpellAbility hands the null straight to
        // GameActionUtil.orderCardsByTheirOwners -- a NullPointerException
        // that ended the match, Lab cost-forms cumulative, 2026-12-14), so
        // once a graveyard is chosen the cards are required.
        boolean mayPass = isOptional
                && !(cost instanceof forge.game.cost.CostPutCardToLib put && put.isSameZone());
        // Forge's template leaves "%d" for its own screen to fill, and names
        // cards with their ids ("Coral Atoll (7)"): filled, and taken out.
        String what = prompt == null || prompt.isBlank() ? "Choose cards to pay with"
                : prompt.replaceAll(" \\(\\d+\\)", "").replace("( ", "(").replace(" )", ")")
                        // Phase 9 Amendment 20: Forge's "card(s)" as plain words.
                        .replace(" card(s)", amount == 1 ? "" : " cards");
        boolean saysOr = what.contains("(or:");
        // Spec 0070 -- what the cost does to the cards picked for it.
        CostPicks.Pay pay = CostPicks.of(cost == null ? null : cost.getClass().getSimpleName());
        forge.game.card.CardCollection chosen = new forge.game.card.CardCollection();
        while (chosen.size() < amount) {
            // A card taken back is offered again, in Forge's order.
            java.util.List<forge.game.card.Card> left = new java.util.ArrayList<>();
            options.forEach(card -> {
                if (!chosen.contains(card)) {
                    left.add(card);
                }
            });
            java.util.LinkedHashMap<String, forge.game.card.Card> byId = new java.util.LinkedHashMap<>();
            java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
            for (forge.game.card.Card card : left) {
                String id = "card:" + card.getId();
                byId.put(id, card);
                labels.put(id, ViewerSnapshot.nameFor(card, player.getView()));
            }
            String count = amount > 1 && !what.contains("%d") ? " (" + (chosen.size() + 1) + " of " + amount + ")" : "";
            String line = what.replace("%d", String.valueOf(amount - chosen.size()));
            java.util.List<String> picked = new java.util.ArrayList<>();
            chosen.forEach(card -> picked.add("card:" + card.getId()));
            seat.host.questionFacts.offerPicking(CostPicks.picking(pay, chosen, player.getView()));
            try {
                String choice = seat.host.gate().ask(seat.actedForSeat, seat.authorisedSeat, "chooseCardsForCost",
                        CostPicks.answers(byId.keySet(), picked), !mayPass,
                        line + count + (mayPass && !saysOr ? " Or pass and don't pay." : ""),
                        pending -> seat.host.publishDecision(pending, labels));
                forge.game.card.Card back = CostPicks.taken(choice, chosen);
                if (back != null) {
                    chosen.remove(back);
                    continue;
                }
                forge.game.card.Card one = byId.get(choice);
                if (one == null) {
                    return null; // passed: the payment is declined
                }
                chosen.add(one);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return null;
            }
        }
        return chosen;
    }

    /**
     * Which attackers enlist, as they attack -- Benalish Faithbonder and the
     * other enlist creatures. Any number, none included, one click each,
     * then Pass; each then picks the creature it taps (CostEnlist, paid
     * through payCombatCost). Was a loud stub.
     */
    public List<forge.game.card.Card> enlistAttackers(List<forge.game.card.Card> attackers) {
        return pickSeveral("enlistAttackers", attackers, 0, attackers.size(), "Enlist with which attackers?",
                "Each taps a creature you control that isn't attacking and adds its power until end of turn.",
                "or pass", CostPicks.ENLIST);
    }

    /**
     * Which attackers to exert, as they attack -- Glorybringer, the
     * Amonkhet exert creatures (CR 508.1g). Any number, none included,
     * one click each, then Pass; Forge's human controller asks the same
     * (any of them, in one list). Was a loud stub.
     */
    public List<forge.game.card.Card> exertAttackers(List<forge.game.card.Card> attackers) {
        return pickSeveral("exertAttackers", attackers, 0, attackers.size(), "Exert which attackers?",
                "An exerted creature doesn't untap during your next untap step.", "or pass", CostPicks.EXERT);
    }

    /**
     * Which cards to reveal from your own hand -- Blackmail ("reveals three
     * cards"), Ivy Seer and the "reveal any number" cards. A port of Forge's
     * human controller: between min and max of the cards Forge offers, one
     * click each. Asked of the hand's owner alone; what is revealed is
     * told to everyone by Forge's own reveal. Was a loud stub.
     */
    public forge.game.card.CardCollectionView chooseCardsToRevealFromHand(
            int min, int max, forge.game.card.CardCollectionView valid) {
        int most = Math.min(max, valid.size());
        int least = Math.min(min, most);
        return new forge.game.card.CardCollection(pickSeveral("chooseCardsToRevealFromHand", valid, least, most,
                most == 1 ? "Reveal a card from your hand." : "Reveal cards from your hand.", "", "or pass",
                CostPicks.REVEAL));
    }

    /**
     * Which cards in hand to splice onto the Arcane spell being cast --
     * Glacial Ray, Desperate Ritual. A port of Forge's human controller:
     * any of them, none included, one click each, then Pass. Each one's
     * splice cost is added to the spell's and its effect follows it; the
     * spliced card stays in hand. Was a loud stub.
     */
    public List<forge.game.card.Card> chooseCardsForSplice(SpellAbility sa, List<forge.game.card.Card> cards) {
        String spell = sa.getHostCard() == null ? "the spell" : sa.getHostCard().getName();
        return pickSeveral("chooseCardsForSplice", cards, 0, cards.size(), "Splice onto " + spell + "?",
                "You pay each card's splice cost, and its effect is added; the card stays in your hand.",
                "or pass", CostPicks.SPLICE);
    }

    /**
     * "Discard two cards unless you discard an artifact card" -- Thirst for
     * Knowledge, Wrench Mind. A port of Forge's human controller: one card
     * at a time, and the first card of that type ends it. Was a loud stub.
     */
    public forge.game.card.CardCollectionView chooseCardsToDiscardUnlessType(
            int num, forge.game.card.CardCollectionView hand, String[] uTypes, SpellAbility sa) {
        String type = String.join(" or ", java.util.Arrays.stream(uTypes).map(String::toLowerCase).toList());
        forge.game.card.CardCollection chosen = new forge.game.card.CardCollection();
        java.util.List<forge.game.card.Card> left = new java.util.ArrayList<>();
        hand.forEach(left::add);
        while (chosen.size() < num && !left.isEmpty()) {
            java.util.List<forge.game.card.Card> one = pickSeveral("chooseCardsToDiscardUnlessType", left, 1, 1,
                    "Discard " + PlainWords.count(num, "card") + ", or one " + type + " card"
                            + (chosen.isEmpty() ? "." : " (" + PlainWords.number(num - chosen.size()) + " more, or one "
                            + type + ")."), "");
            if (one.isEmpty()) {
                break;
            }
            forge.game.card.Card card = one.get(0);
            chosen.add(card);
            left.remove(card);
            if (card.isValid(uTypes, sa.getActivatingPlayer(), sa.getHostCard(), sa)) {
                break;
            }
        }
        return chosen;
    }

    /**
     * "You may take a creature card and/or a land card from among them" --
     * Gift of the Gargantuan, Harper Recruiter, Kiora. A port of Forge's
     * human controller: one "up to one" question per kind of card, each
     * naming its kind. Was a loud stub.
     */
    public forge.game.card.CardCollection chooseCardsForEffectMultiple(
            java.util.Map<String, forge.game.card.CardCollection> validMap, SpellAbility sa, String title,
            boolean isOptional) {
        String card = sa.getHostCard() == null ? null : sa.getHostCard().getName();
        forge.game.card.CardCollection result = new forge.game.card.CardCollection();
        for (java.util.Map.Entry<String, forge.game.card.CardCollection> e : validMap.entrySet()) {
            // "Creature", "Card.Cleric", "Card.withFlying": Forge's filter, in words ("creature card").
            // Spec 0113 (W1-199) -- Forge's filter through humanise, never "matching".
            String kind = PlainWords.humanise(e.getKey() + " card").replaceAll("(?i)\\bcard card$", "card");
            result.addAll(chooseCardsForEffect(e.getValue(), sa, (card == null ? "Choose" : card + ": choose")
                    + " up to one " + PlainWords.lowerType(kind) + ".",
                    0, 1, isOptional, null));
        }
        return result;
    }

    /**
     * Some cards for an effect, between min and max -- the Undercity's
     * rooms, "choose up to two". A port of Forge's human controller:
     * exactly one is the single-card question; otherwise one at a time
     * through chooseEntitiesForEffect, and an optional choice may be
     * none at all (Forge's cancel returns an empty selection). Was a
     * loud stub (found by White Plume Adventurer, 2026-10-20).
     */
    public forge.game.card.CardCollectionView chooseCardsForEffect(
            forge.game.card.CardCollectionView sourceList, SpellAbility sa, String title,
            int min, int max, boolean isOptional, java.util.Map<String, Object> params) {
        // Spec 0214 -- Wizened Arbiter: a white card from outside the game, and there is no sideboard.
        seat.oneChoice.foundNothingOutside(sa, choiceZones(sa), sourceList);
        if (min == 1 && max == 1) {
            forge.game.card.Card one = seat.chooseSingleEntityForEffect(sourceList, sa, title, isOptional, params);
            return one == null ? forge.game.card.CardCollection.EMPTY : new forge.game.card.CardCollection(one);
        }
        if (sourceList.isEmpty()) {
            return new forge.game.card.CardCollection();
        }
        return new forge.game.card.CardCollection(chooseEntitiesForEffect(
                sourceList, isOptional ? 0 : min, max, null, sa, title, null, params));
    }

    /** As [#arranged], for a gate question asked directly (spec 0061, item 3). */
    private String arrangedAsk(com.google.gson.JsonObject how, Looking.Asking<String> ask) throws InterruptedException {
        com.google.gson.JsonObject before = seat.host.questionFacts.arrange();
        seat.host.questionFacts.arranging(how);
        try {
            return ask.ask();
        } finally {
            seat.host.questionFacts.arranging(before);
        }
    }

    /**
     * Discard from a hand (Three Steps Ahead's "then discard a card") --
     * a port of Forge's human controller: from `valid`, between min
     * and max, one at a time. From another player's hand the chooser
     * is choosing among cards Forge has shown them. Was a loud stub.
     */
    public forge.game.card.CardCollectionView chooseCardsToDiscardFrom(
            Player discarder,
            SpellAbility sa,
            forge.game.card.CardCollection valid,
            int min,
            int max,
            forge.game.card.CardCollectionView visibleToChooser) {
        String whose = discarder == player ? "your hand" : discarder.getName() + "'s hand";
        // Spec 0113 (W1-211) -- "Discard 2 cards from your hand.", "Discard up to one card from Bob's hand."
        String title = (min == max ? "Discard " : "Discard up to ") + PlainWords.count(max, "card") + " from " + whose
                + ".";
        return new forge.game.card.CardCollection(
                chooseEntitiesForEffect(valid, min, max, null, sa, title, discarder, null));
    }

    /**
     * Searching for SEVERAL cards — the plural of
     * {@link #chooseSingleCardForZoneChange}.
     *
     * Forge's own human controller hands it straight to
     * chooseEntitiesForEffect; this asks the same question, each pick
     * signed with where it goes (spec 0071) -- except Brainstorm's
     * put-back from the hand to the top, laid out in draw order
     * (Phase 9 W-07).
     */
    public java.util.List<forge.game.card.Card> chooseCardsForZoneChange(
            forge.game.zone.ZoneType destination,
            List<forge.game.zone.ZoneType> origin,
            SpellAbility sa,
            forge.game.card.CardCollection fetchList,
            int min,
            int max,
            forge.game.player.DelayedReveal delayedReveal,
            String selectPrompt,
            Player decider) {
        // Spec 0214 -- Research: up to four from outside the game, and there is no sideboard.
        seat.oneChoice.foundNothingOutside(sa, origin, fetchList);
        // Phase 9 W-07 -- Brainstorm's two from the hand go on top. Spec 0264
        // item 3 (Decision 131 Q4 A): said as it is ("Put 2 cards from your
        // hand on top of your library", never Forge's "up to" with "2 more
        // needed"), picked with gems and Done, and then the order question
        // (orderMoveToZoneList) asked of the player (CR 401.4).
        if (destination == forge.game.zone.ZoneType.Library && origin != null
                && origin.contains(forge.game.zone.ZoneType.Hand)
                && seat.toTopOfOwnLibrary(destination, sa)) {
            return seat.looking.arranged(MatchController.layout("to", "top"), () -> chooseEntitiesForEffect(
                    fetchList, min, max, delayedReveal, sa, putBackWords(max), decider, null));
        }
        // Spec 0071 -- each pick signed with where it goes (Escape: exile).
        return chooseEntities(fetchList, min, max, delayedReveal, sa, selectPrompt,
                CostPicks.toZone(destination == null ? null : destination.name()));
    }

    /**
     * Spec 0264 item 3 -- Brainstorm's put-back question: "Put 2 cards from
     * your hand on top of your library. Choose 2 cards in your hand. You
     * choose their order next." (the window's title is the first sentence).
     */
    static String putBackWords(int n) {
        String cards = PlainWords.some(n, "card");
        return "Put " + cards + " from your hand on top of your library. Choose " + cards + " in your hand."
                + (n > 1 ? " You choose their order next." : "");
    }

    /** Spec 0214 -- the zones an effect's ChoiceZone names (ChooseCardEffect: Wizened Arbiter's Sideboard). */
    private static java.util.List<forge.game.zone.ZoneType> choiceZones(SpellAbility sa) {
        if (sa == null || !sa.hasParam("ChoiceZone")) {
            return java.util.List.of();
        }
        try {
            return forge.game.zone.ZoneType.listValueOf(sa.getParam("ChoiceZone"));
        } catch (RuntimeException e) {
            return java.util.List.of();
        }
    }
}
