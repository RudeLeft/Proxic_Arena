package net.barnflix.proxic.worker.game.pay;

import forge.game.card.Card;
import forge.game.cost.PaymentDecision;
import forge.game.player.Player;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.report.ReportWords;
import net.barnflix.proxic.worker.game.run.DecisionGate;
import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.view.ViewerSnapshot;

/**
 * Costs paid with cards: sacrificed, exiled, discarded, revealed, returned, put back.
 */
final class CardCosts {

    private final MatchCostDecision decision;
    private final SpellAbility ability;
    private final Player player;
    private final Card source;

    CardCosts(MatchCostDecision decision) {
        this.decision = decision;
        this.ability = decision.getAbility();
        this.player = decision.getPlayer();
        this.source = decision.getSource();
    }

    /** "a land you control", "an artifact you control named Eye of Vecna". */
    private static String controlled(int n, String type) {
        String said = PlainWords.counted(n, type);
        return said.contains("you control") ? said : said + " you control";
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
    public PaymentDecision visit(forge.game.cost.CostExile cost) {
        String type = cost.getType();
        Card onlyPayable = cost.payCostFromSource() ? source : null;
        if ("OriginalHost".equals(type)) {
            onlyPayable = ability.getOriginalHost();
        }
        if (onlyPayable != null) {
            // Forge asks even here: the human path confirms before
            // exiling the card the cost names.
            if (onlyPayable.canExiledBy(ability, decision.isEffect())
                    && onlyPayable.getZone() == player.getZone(cost.from.get(0))
                    && decision.confirm("Exile " + onlyPayable.getName() + "?")) {
                return PaymentDecision.card(onlyPayable);
            }
            return null;
        }

        // TEST ONLY (spec 0208) -- the Lab's or a browser test's deal may name
        // a card whose cost the safety net then takes back, so the net can be
        // seen in a real game while no real card reaches it (LabDeal, behind
        // spec 0098's switch; never set in a real game).
        if (decision.host.labCantPayYet(source)) {
            return decision.refuse("CostExile (a test deal's cantPayYet)");
        }

        // Spec 0208 (Decision 81) -- the rarer selection rules, each as
        // Forge's human path (HumanCostDecision.visit(CostExile)) strips it
        // from the type before building the list, and asks it afterwards.
        boolean fromTopGrave = false;
        if (type.contains("FromTopGrave")) {
            type = type.replace("FromTopGrave", "");
            fromTopGrave = true;
        }
        CostTotals.Total total = null;
        if (type.contains("+withTotalCMCEQ")) {
            String n = type.split("withTotalCMCEQ")[1];
            type = type.replace("+withTotalCMCEQ" + n, "");
            total = CostTotals.Total.manaValue(n, false);
        }
        if (type.contains("+withTotalCMCGE")) {
            String n = type.split("withTotalCMCGE")[1];
            type = type.replace("+withTotalCMCGE" + n, "");
            total = CostTotals.Total.manaValue(n, true);
        }
        if (type.contains("+withTotalManaSymbols_")) {
            String[] details = type.split("withTotalManaSymbols_")[1].split("_");
            type = type.replace("+withTotalManaSymbols_" + details[0] + "_" + details[1], "");
            total = CostTotals.Total.symbols(details[0], details[1]);
        }
        boolean sharedType = false;
        if (type.contains("+withSharedCardType")) {
            type = type.replace("+withSharedCardType", "");
            sharedType = true;
        }
        if (type.contains("+withTypesGE")) {
            String n = type.split("withTypesGE")[1];
            type = type.replace("+withTypesGE" + n, "");
            total = CostTotals.Total.types(Integer.parseInt(n));
        }

        final forge.game.Game game = player.getGame();
        forge.game.card.CardCollection list =
                new forge.game.card.CardCollection(
                        cost.zoneRestriction != 1 ? game.getCardsIn(cost.from) : player.getCardsIn(cost.from));

        if ("All".equals(type)) {
            // Spec 0113 (W1-228) -- "Exile all 5 cards from your graveyard?"
            if (decision.confirm("Exile all " + PlainWords.count(list.size(), "card") + " from "
                    + PlainWords.yourZone(ReportWords.zoneWords(cost.from.get(0))) + "?")) {
                return PaymentDecision.card(list);
            }
            return null;
        }
        list = new forge.game.card.CardCollection(
                forge.game.card.CardLists.getValidCards(list, type.split(";"), player, source, ability));
        list = new forge.game.card.CardCollection(
                forge.game.card.CardLists.filter(
                        list, forge.game.card.CardPredicates.canExiledBy(ability, decision.isEffect())));
        list = decision.free(list);

        if (total != null) {
            // Forge: at least the amount's leading number of cards (types:
            // at least one), then the total is checked once they are chosen.
            int least = total.kind == CostTotals.Total.Kind.TYPES ? 1 : Integer.parseInt(cost.getAmount().split("\\+")[0]);
            return decision.costTotals.exileToTotal(list, least, total.resolved(source, ability));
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
                        decision.pickCards(CostPicks.EXILE, list, needed, "CostExile", zone == forge.game.zone.ZoneType.Hand
                                ? "Exile " + PlainWords.counted(needed, "card") + " from your hand."
                                : "Exile " + controlled(needed, cost.getDescriptiveType()) + ".");
                return chosen == null ? null : PaymentDecision.card(chosen);
            }
            if (zone == forge.game.zone.ZoneType.Library) {
                // Spec 0208 -- Forge's exileFromTop: a yes or no, then the top
                // N cards of the library, whatever they are (Arc-Slogger).
                if (!decision.confirm("Exile the top " + (needed == 1 ? "card" : PlainWords.number(needed) + " cards")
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
            String zoneWords = ReportWords.zoneWords(cost.from.get(0));
            String kindWord = cost.getDescriptiveType();
            // In a graveyard they are cards: "2 creature cards".
            if (!kindWord.toLowerCase(java.util.Locale.ROOT).contains("card")) {
                kindWord = kindWord + " card";
            }
            String what = PlainWords.counted(needed, kindWord);
            forge.game.player.Player whose = decision.pickPlayer(payable, "CostExile",
                    source.getName() + ": exile " + what + " from whose " + zoneWords + "?");
            if (whose == null) {
                return null;
            }
            forge.game.card.CardCollection theirs =
                    forge.game.card.CardLists.filter(list, forge.game.card.CardPredicates.isOwner(whose));
            java.util.List<Card> chosen = decision.pickCards(CostPicks.EXILE, theirs, needed, "CostExile",
                    "Exile " + what + " from " + (whose == player ? "your" : whose.getName() + "'s") + " "
                            + zoneWords + ".");
            return chosen == null ? null : PaymentDecision.card(chosen);
        }

        // exileFromMiscZone: a triggered ability exiling its one
        // card confirms rather than offering a list of one.
        if (cost.zoneRestriction == -1 && ability.isTrigger() && needed == 1 && list.size() == 1) {
            return decision.confirm("Exile " + list.getFirst().getName() + "?")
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
            said += " from " + PlainWords.yourZone(ReportWords.zoneWords(cost.from.get(0)));
        }
        // Spec 0243 -- picked as every cost is: Cancel stays through Done (the
        // window for an effect's picks takes a pass there as "that's all").
        return MatchCostDecision.paid(decision.pickCards(CostPicks.EXILE, list, needed, "CostExile", said + "."));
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
    public PaymentDecision visit(forge.game.cost.CostSacrifice cost) {
        final String amount = cost.getAmount();
        final String type = cost.getType();

        if (cost.payCostFromSource()) {
            if (source.getController() == ability.getActivatingPlayer()
                    && source.canBeSacrificedBy(ability, decision.isEffect())
                    && decision.confirm("Sacrifice " + source.getName() + "?")) {
                return PaymentDecision.card(source);
            }
            return null;
        }
        if ("OriginalHost".equals(type)) {
            Card original = ability.getOriginalHost();
            if (original.getController() == ability.getActivatingPlayer()
                    && original.canBeSacrificedBy(ability, decision.isEffect())
                    && decision.confirm("Sacrifice " + original.getName() + "?")) {
                return PaymentDecision.card(original);
            }
            return null;
        }
        boolean differentNames = type.contains("+WithDifferentNames");
        String validType = type.replace("+WithDifferentNames", "");

        forge.game.card.CardCollectionView list =
                forge.game.card.CardLists.filter(
                        player.getCardsIn(forge.game.zone.ZoneType.Battlefield),
                        forge.game.card.CardPredicates.canBeSacrificedBy(ability, decision.isEffect()));
        list = decision.free(forge.game.card.CardLists.getValidCards(list, validType.split(";"), player, source, ability));

        if ("All".equals(amount)) {
            if (decision.phase == MatchCostDecision.Phase.SCOUT) {
                // Spec 0243 -- nothing asked, as before, but named with the rest of the cost.
                decision.agreed = "sacrifice all " + MatchCostDecision.many(cost.getDescriptiveType()) + " you control";
                decision.quiet = true;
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
            return MatchCostDecision.paid(oneNameEach(list, needed, CostPicks.SACRIFICE, "CostSacrifice",
                    "Sacrifice " + PlainWords.counted(needed, cost.getDescriptiveType())));
        }
        if (list.size() < needed) {
            return null;
        }
        java.util.List<Card> chosen =
                decision.pickCards(CostPicks.SACRIFICE, list, needed, "CostSacrifice",
                        // Spec 0113 (W1-230) -- "Sacrifice 2 creatures."
                        "Sacrifice " + PlainWords.counted(needed, cost.getDescriptiveType()) + ".");
        return chosen == null ? null : PaymentDecision.card(chosen);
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
    public PaymentDecision visit(forge.game.cost.CostReveal cost) {
        PaymentDecision decided = revealing(cost);
        if (decided != null && decision.phase == MatchCostDecision.Phase.LIVE) {
            decision.revealingNow(decided);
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
            return MatchCostDecision.paid(decision.choice("reveal which " + needed + " cards that share a color", from, needed, false,
                    () -> sharingAColour(from, needed), MatchCostDecision.stillIn(from)));
        }
        forge.game.card.CardCollectionView valid = forge.game.card.CardLists.getValidCards(
                from, cost.getType().split(";"), player, source, ability);
        if (valid.size() < needed) {
            return null;
        }
        if (!ability.isCastFromPlayEffect() && valid.size() == needed) {
            return PaymentDecision.card(valid);
        }
        java.util.List<Card> chosen = decision.pickCards(CostPicks.REVEAL, valid, needed, "CostReveal",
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
            MatchCostDecision.Pick next;
            if (shown.size() < needed) {
                // Spec 0113 (W1-231) -- "Reveal 2 cards that share a color." Spec 0267 (A-06):
                // the window shows its own count ("0 of 2"), so no "(1 of 2)" here.
                next = decision.pick(left, shown, CostPicks.REVEAL, "CostReveal", said + ".", false, needed);
            } else if (CostPicks.waitsForDone(needed, shown.size(), true)) {
                // Spec 0176 (Decision 37) -- Done at the count, as every cost of several cards.
                next = decision.pick(new forge.game.card.CardCollection(), shown, CostPicks.REVEAL, "CostReveal",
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
    public PaymentDecision visit(forge.game.cost.CostRevealChosen cost) {
        if (decision.phase == MatchCostDecision.Phase.SCOUT) {
            // Spec 0243 -- A Killer Among Us, Stalking Leonin: named with the rest.
            decision.agreed = "Player".equals(cost.getType()) ? "reveal the player you chose"
                    : "reveal the " + cost.getDescriptiveType().toLowerCase(java.util.Locale.ROOT) + " you chose";
            decision.quiet = true;
        }
        return PaymentDecision.number(1);
    }

    /**
     * Behold as a cost -- "behold a Dragon": choose one you control or
     * reveal one from your hand (25 cards, Lorwyn Eclipsed); the champions'
     * "behold a Kithkin and exile it" is the same choice, then exiled. A
     * port of Forge's human path: exactly that many, one click each, from
     * your battlefield and hand together. Was a loud stub.
     */
    public PaymentDecision visit(forge.game.cost.CostBehold cost) {
        int needed = cost.getAbilityAmount(ability);
        forge.game.card.CardCollectionView valid = forge.game.card.CardLists.getValidCards(
                player.getCardsIn(cost.getRevealFrom()), cost.getType().split(";"), player, source, ability);
        valid = decision.free(valid);
        if (valid.size() < needed) {
            return null;
        }
        // Celestial Reunion's "ChosenType creature": the type chosen just before, by its name.
        String kind = cost.getDescriptiveType();
        String what = PlainWords.counted(needed, decision.chosenType == null ? kind : kind.replace("ChosenType", decision.chosenType));
        java.util.List<Card> chosen = decision.pickCards((cost instanceof forge.game.cost.CostBeholdExile ? CostPicks.EXILE : CostPicks.BEHOLD), valid, needed, "CostBehold",
                (cost instanceof forge.game.cost.CostBeholdExile ? "Behold and exile " : "Behold ") + what
                        + ": one you control, or one from your hand.");
        return chosen == null ? null : PaymentDecision.card(chosen);
    }

    /** Behold, then exile what was beheld: the same choice. */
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
    public PaymentDecision visit(forge.game.cost.CostCollectEvidence cost) {
        forge.game.card.CardCollection left = decision.free(forge.game.card.CardLists.filter(
                player.getCardsIn(forge.game.zone.ZoneType.Graveyard),
                forge.game.card.CardPredicates.canExiledBy(ability, decision.isEffect())));
        int total = forge.game.ability.AbilityUtils.calculateAmount(source, cost.getAmount(), ability);
        return MatchCostDecision.paid(decision.pickUntilDone("collect evidence " + total, left, CostPicks.EXILE, "CostCollectEvidence",
                chosen -> forge.game.card.CardLists.getTotalCMC(chosen) >= total,
                (chosen, enough) -> "Collect evidence " + total
                        + ": exile cards from your graveyard with total mana value " + total + " or more ("
                        + forge.game.card.CardLists.getTotalCMC(chosen) + " so far)"
                        + (enough ? ", or choose Done." : ".")));
    }

    /**
     * Forage -- sacrifice a Food, or exile three cards from your graveyard
     * (Bloomburrow). A port of Forge's human path: with a Food, "sacrifice
     * a Food?" first (no means the graveyard instead); then which Food, or
     * which three cards. Was a loud stub.
     */
    public PaymentDecision visit(forge.game.cost.CostForage cost) {
        forge.game.card.CardCollection food = forge.game.card.CardLists.filter(
                player.getCardsIn(forge.game.zone.ZoneType.Battlefield),
                forge.game.card.CardPredicates.isType("Food"),
                forge.game.card.CardPredicates.canBeSacrificedBy(ability, decision.isEffect()));
        forge.game.card.CardCollection grave = forge.game.card.CardLists.filter(
                player.getCardsIn(forge.game.zone.ZoneType.Graveyard),
                forge.game.card.CardPredicates.canExiledBy(ability, decision.isEffect()));
        if (!food.isEmpty() && decision.choice("forage", () -> decision.confirm("Forage by sacrificing a Food? (Or pass to exile"
                + " 3 cards from your graveyard.)"))) {
            Card one = decision.counterCosts.pickOne(food, "CostForage", "Forage: sacrifice a Food.");
            return one == null ? null : PaymentDecision.card(one);
        }
        if (grave.size() >= 3) {
            java.util.List<Card> chosen = decision.pickCards(CostPicks.EXILE, grave, 3, "CostForage",
                    "Forage: exile 3 cards from your graveyard.");
            return chosen == null ? null : PaymentDecision.card(chosen);
        }
        return null;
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
    public PaymentDecision visit(forge.game.cost.CostPutCardToLib cost) {
        if (cost.payCostFromSource()) {
            return source.getZone() == player.getZone(cost.getFrom())
                    && decision.confirm("Put " + source.getName() + " on top of your library?")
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
            forge.game.player.Player whose = decision.pickPlayer(payable, "CostPutCardToLib", source.getName() + ": put "
                    + PlainWords.some(needed, "card") + " from whose graveyard " + place + " their owner's library?");
            if (whose == null) {
                return null;
            }
            java.util.List<Card> chosen = decision.pickCards(CostPicks.TO_LIBRARY,
                    forge.game.card.CardLists.filter(all, forge.game.card.CardPredicates.isOwner(whose)), needed,
                    "CostPutCardToLib", "Put " + PlainWords.some(needed, "card") + " from "
                            + (whose == player ? "your" : whose.getName() + "'s") + " graveyard " + place + " "
                            + (whose == player ? "your" : "their") + " library.");
            return chosen == null ? null : PaymentDecision.card(chosen);
        }
        int needed = cost.getAbilityAmount(ability);
        forge.game.card.CardCollection list = forge.game.card.CardLists.getValidCards(
                player.getCardsIn(cost.getFrom()), cost.getType().split(";"), player, source, ability);
        list = decision.free(list);
        if (list.size() < needed) {
            return null;
        }
        String from = cost.getFrom() == forge.game.zone.ZoneType.Hand ? "hand" : "graveyard";
        java.util.List<Card> chosen = decision.pickCards(CostPicks.TO_LIBRARY, list, needed, "CostPutCardToLib", "Put "
                + PlainWords.some(needed, "card") + " from your " + from
                + " on top of your library.");
        return chosen == null ? null : PaymentDecision.card(chosen);
    }

    /**
     * Put cards from exile into their owners' graveyards as a cost -- the
     * processors (Wasteland Strangler, Blight Herder; 16 cards). A port of
     * Forge's human path: exactly that many, one click each; a card whose
     * face its chooser cannot see is offered as "Face-down". Was a loud
     * stub.
     */
    public PaymentDecision visit(forge.game.cost.CostExiledMoveToGrave cost) {
        int needed = cost.getAbilityAmount(ability);
        forge.game.player.Player activator = ability.getActivatingPlayer();
        forge.game.card.CardCollection list = forge.game.card.CardLists.getValidCards(
                activator.getGame().getCardsIn(forge.game.zone.ZoneType.Exile), cost.getType().split(";"),
                activator, source, ability);
        if (list.size() < needed) {
            return null;
        }
        java.util.List<Card> chosen = decision.pickCards(CostPicks.TO_GRAVEYARD, list, needed, "CostExiledMoveToGrave", "Put "
                + PlainWords.counted(needed, cost.getDescriptiveType())
                + " from exile into " + (needed == 1 ? "its owner's graveyard." : "their owners' graveyards."));
        return chosen == null ? null : PaymentDecision.card(chosen);
    }

    /**
     * Exile spells from the stack as a cost -- Nivmagus Elemental, Dragon's
     * Approach (4 cards). A port of Forge's human path: one spell at a time,
     * named by Forge's own stack description; "All" needs no choice. Was a
     * loud stub.
     */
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
            decision.agreed = "exile " + ViewerSnapshot.nameFor(source, player.getView());
            decision.quiet = true;
            return PaymentDecision.spellabilities(spells);
        }
        java.util.List<SpellAbility> exiled = new java.util.ArrayList<>();
        for (int i = 0; i < needed; i++) {
            final int more = needed - i;
            Integer picked = decision.choice("exile which spell from the stack", () -> {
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
        return decision.choice(CostWords.which(said), cards, needed, MatchCostDecision.leaves(pay),
                () -> askByRule(cards, needed, pay, kind, said, whyNot), MatchCostDecision.stillIn(cards));
    }

    java.util.List<Card> askByRule(forge.game.card.CardCollectionView cards, int needed,
            CostPicks.Pay pay, String kind, String said,
            java.util.function.BiFunction<java.util.List<Card>, Card, String> whyNot) {
        String prompt = decision.costPrompt(said);
        java.util.List<Card> chosen = new java.util.ArrayList<>();
        while (true) {
            if (chosen.size() >= needed) {
                if (!CostPicks.waitsForDone(needed, chosen.size(), true)) {
                    return chosen;
                }
                MatchCostDecision.Pick last = decision.pick(new forge.game.card.CardCollection(), chosen, pay, kind, prompt, true, needed,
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
            MatchCostDecision.Pick next = decision.pick(open, chosen, pay, kind, prompt, false, needed, why);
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
        return MatchCostDecision.paid(pickByRule(cards, needed, CostPicks.EXILE, "CostExile",
                "Exile " + PlainWords.counted(needed, "card") + " that share a card type",
                (chosen, card) -> chosen.isEmpty() || chosen.get(0).sharesCardTypeWith(card) ? null
                        : "It shares no card type with " + ViewerSnapshot.nameFor(chosen.get(0), player.getView())
                                + "."));
    }

    /** One of these texts, by index, or -1 when passed (cancels the cost). */
    private int pickText(java.util.List<String> texts, String kind, String prompt) {
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        for (int i = 0; i < texts.size(); i++) {
            labels.put(kind + ":" + i, texts.get(i));
        }
        try {
            String choice = decision.host.gate().ask(decision.actedForSeat, decision.authorisedSeat, kind,
                    new java.util.ArrayList<>(labels.keySet()), false, prompt,
                    pending -> decision.host.publishDecision(pending, labels));
            return DecisionGate.index(choice, kind);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return -1;
        }
    }

    /**
     * Return permanents you control to their owner's hand as a cost --
     * Phase 8, 94 cards: Daze and Gush (instead of their mana), the
     * bounce lands. A port of Forge's human path: the card itself is a yes
     * or no; otherwise exactly that many of Forge's list, one click each.
     * Was a loud stub.
     */
    public PaymentDecision visit(forge.game.cost.CostReturn cost) {
        int needed = cost.getAbilityAmount(ability);
        if (cost.payCostFromSource()) {
            Card card = ability.getHostCard();
            if (card.getController() == player && card.isInPlay()
                    && decision.confirm("Return " + card.getName() + " to its owner's hand?")) {
                return PaymentDecision.card(card);
            }
            return null;
        }
        forge.game.card.CardCollectionView valid = forge.game.card.CardLists.getValidCards(
                ability.getActivatingPlayer().getCardsIn(forge.game.zone.ZoneType.Battlefield),
                cost.getType().split(";"), player, source, ability);
        valid = decision.free(valid);
        if (valid.size() < needed) {
            return null;
        }
        java.util.List<Card> chosen = decision.pickCards(CostPicks.TO_HAND, valid, needed, "CostReturn",
                // Spec 0113 (W1-239) -- "... to their owners' hands."
                "Return " + PlainWords.counted(needed, cost.getDescriptiveType())
                        + (needed == 1 ? " to its owner's hand." : " to their owners' hands."));
        return chosen == null ? null : PaymentDecision.card(chosen);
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
    public PaymentDecision visit(forge.game.cost.CostDiscard cost) {
        final forge.game.card.CardCollection hand = cost.payCostFromSource()
                ? new forge.game.card.CardCollection(player.getCardsIn(forge.game.zone.ZoneType.Hand))
                : decision.free(player.getCardsIn(forge.game.zone.ZoneType.Hand));
        String type = cost.getType();
        if (cost.payCostFromSource()) {
            return hand.contains(source) ? PaymentDecision.card(source) : null;
        }
        if (type.equals("Hand")) {
            return decision.confirm("Discard your hand (" + PlainWords.count(hand.size(), "card") + ")?")
                    ? PaymentDecision.card(inGraveyardOrder(hand)) : null;
        }
        if (type.equals("LastDrawn")) {
            Card last = player.getLastDrawnCard();
            return hand.contains(last) ? PaymentDecision.card(last) : null;
        }
        int count = cost.getAbilityAmount(ability);
        if (type.equals("Random")) {
            if (decision.phase == MatchCostDecision.Phase.SCOUT) {
                // Forge picks them, and only once the cost is paid.
                decision.agreed = "discard " + PlainWords.some(count, "card") + " at random";
                decision.quiet = true;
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
            return MatchCostDecision.paid(sameName(paired, count, "Discard " + PlainWords.counted(count, cost.getDescriptiveType())));
        }
        if (type.contains("+WithDifferentNames")) {
            return MatchCostDecision.paid(decision.choice("discard which " + PlainWords.count(count, "card") + " with different names", hand,
                    count, true, () -> ofDifferentNames(hand, count), MatchCostDecision.stillIn(hand)));
        }
        forge.game.card.CardCollectionView valid =
                forge.game.card.CardLists.getValidCards(hand, type.split(";"), player, source, ability);
        if (valid.isEmpty()) {
            return null;
        }
        java.util.List<Card> picked = decision.pickCards(CostPicks.DISCARD, valid, count, "CostDiscard",
                // Spec 0113 (W1-242, W1-243) -- "Goblin Lore: discard 2 cards to pay its cost." (pickCards adds the rest)
                "Discard " + PlainWords.counted(count, cost.getDescriptiveType()) + ".");
        return picked == null ? null : PaymentDecision.card(picked);
    }

    /** Cards of the hand, no two with one name. */
    private java.util.List<Card> ofDifferentNames(forge.game.card.CardCollectionView hand, int count) {
        forge.game.card.CardCollection chosen = new forge.game.card.CardCollection();
        forge.game.card.CardCollectionView left = hand;
        while (chosen.size() < count) {
            MatchCostDecision.Pick next = decision.pick(left, chosen, CostPicks.DISCARD, "CostDiscard",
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
     * Cards about to be discarded together, in the order their owner puts them
     * into the graveyard (CR 404.3; spec 0236, E10): asked only in a game where
     * the order matters (orderMoveToZoneList), as Forge's human path does.
     */
    private forge.game.card.CardCollectionView inGraveyardOrder(forge.game.card.CardCollectionView cards) {
        // Spec 0243 -- asked once everything is agreed to, just before it is paid.
        return cards.size() < 2 || decision.phase == MatchCostDecision.Phase.SCOUT ? cards : player.getController().orderMoveToZoneList(
                cards, forge.game.zone.ZoneType.Graveyard, ability);
    }
}
