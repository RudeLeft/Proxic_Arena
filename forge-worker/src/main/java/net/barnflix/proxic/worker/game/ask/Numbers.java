package net.barnflix.proxic.worker.game.ask;

import forge.game.player.Player;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.pay.NumberCosts;
import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.run.DecisionGate;
import net.barnflix.proxic.worker.game.view.CardNames;

import java.util.List;

/**
 * Numbers: X, how many times a cost is paid, bids.
 */
final class Numbers {

    private final MatchController seat;
    private final Player player;

    Numbers(MatchController seat) {
        this.seat = seat;
        this.player = seat.getPlayer();
    }

    /**
     * How big is the X (AGENTS FORGE-RULE).
     *
     * Fireball asks it, and so does every other number a spell or
     * ability announces on the way to being cast (Forge's Announce$
     * variables), and ChooseNumberEffect and BidLifeEffect; multikicker
     * goes to chooseNumberForKeywordCost. Forge asks for a NUMBER,
     * and the decision protocol offers a list of actions, so the
     * numbers are offered as actions — one per value.
     *
     * That is not a workaround. FORGE'S OWN HUMAN PATH DOES THIS:
     * getGui().getInteger (AbstractGuiGame) lists min..cutoff and adds a "..." for
     * typing something larger, and returns `min` outright when
     * max <= min because one answer is not a question. Both of
     * those are ported below. What is not ported is the "...", for
     * want of a text box, and {@link #ceilingFor} is the answer to
     * that — see there, because offering too few is the half that
     * would take a decision away from the player.
     *
     * NULL CANCELS THE SPELL, and that is a legal answer rather
     * than an error: PlaySpellAbility returns false and the cast is
     * unwound. So a pass is offered, except where the cost says it
     * is mandatory, which is Forge's own split between chooseNumber
     * and a cancellable prompt.
     */
    public Integer announceRequirements(
            forge.game.spellability.SpellAbility ability, int min, int max, String announce) {
        forge.game.cost.Cost cost = ability.getPayCosts();

        // Forge's clamp: an X paid with something other than mana
        // — sacrificing X creatures, exiling X cards — cannot be
        // bigger than what there is. Forge guards this with a
        // full-control flag that lets an expert start a payment
        // they cannot finish; Proxic has no such mode, so the
        // clamp simply applies.
        if ("X".equals(announce) && cost != null) {
            Integer costX = cost.getMaxForNonManaX(ability, player, false);
            if (costX != null) {
                max = Math.min(max, costX);
            }
        }
        if (min > max) {
            // Forge: there is no announceable value. Cancels.
            return null;
        }
        if (min == max) {
            // One answer is not a question.
            return min;
        }

        // The owner's choice: Pain's Reward's starting bid. Forge's
        // BidLifeEffect asks it while the spell RESOLVES ("You start the
        // bidding with a bid of any number": the caster must open, 0 is a
        // bid) and unboxes the answer into an int, so a null is a
        // NullPointerException that ends the game. Nothing is being cast,
        // so there is nothing for a pass to unwind: no Pass. Only this
        // opening bid -- topping the bid is confirmBidAction (a yes/no,
        // optional as the card says) and then chooseNumber.
        boolean bid = isStartingBid(ability);
        // The owner's choice: an optional extra cost paid
        // any number of times (Taste of Paradise's {1}{G}, the Adversaries'
        // "you may pay {1}{W} any number of times"): the engine's own
        // variable name for it says so. Its words, its price per count, and
        // the dial opening at 0; the Pass stays (the cast can still be
        // taken back).
        String extraEach = isExtraCost(announce) ? extraEach(ability, announce) : null;
        boolean extra = isExtraCost(announce);

        int ceiling = ceilingFor(min, max);
        java.util.LinkedHashMap<String, Integer> byId = new java.util.LinkedHashMap<>();
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        for (int value = min; value <= ceiling; value++) {
            // Typed, so a client can tell a number from a
            // card id that happens to look like one.
            String id = "number:" + value;
            byId.put(id, value);
            labels.put(id, bid ? "Bid " + value + " life"
                    : extra ? extraLabel(value) : announce + " = " + value);
        }
        // The dial: what each X costs, which of
        // them the mana that can be made covers (the rest stay choosable,
        // marked), and the values themselves.
        String manaCost = cost == null ? null : cost.getTotalMana().toString();
        boolean priced = "X".equals(announce) && manaCost != null && manaCost.contains("{X}");
        int canMake = availableMana();
        java.util.Map<String, String> costs = new java.util.HashMap<>();
        java.util.Set<String> unpayable = new java.util.HashSet<>();
        // An extra cost: the spell's own mana (none for a
        // triggered "you may pay", whose whole cost is the extra) plus the
        // extra that many times, and the other extra costs already chosen
        // (Primitive Justice's {1}{R} times, when its {1}{G} is asked).
        String extraBase = extraEach == null ? null : extraBase(ability, announce, manaCost);
        byId.forEach((id, value) -> {
            String whole = priced ? NumberCosts.withX(manaCost, value)
                    : extraEach != null ? NumberCosts.plus(extraBase, extraEach, value) : null;
            if (whole != null) {
                costs.put(id, whole);
                if (NumberCosts.manaValue(whole) > canMake) {
                    unpayable.add(id);
                }
            }
        });
        seat.host.questionFacts.offerSubject(ability);
        seat.host.questionFacts.offerCosts(costs);
        seat.host.questionFacts.offerUnpayable(unpayable);
        String oracle = ability.getHostCard().getOracleText();
        com.google.gson.JsonObject how = numberLayout(byId.values(),
                priced || extraEach != null ? canMake : null, null, extra ? extraEach : null,
                bid ? bidSentence(oracle)
                        : extra ? NumberCosts.sentence(oracle, "\\bany number of times\\b|\\bup to \\w+ times\\b")
                        : NumberCosts.sentence(oracle, "\\b" + java.util.regex.Pattern.quote(announce) + "\\b"));
        if (bid) {
            // What is being counted, for the page's words:
            // "Your starting bid", "Bid N life", opening at 0.
            how.getAsJsonObject("number").addProperty("counts", "bid");
        } else if (extra) {
            // "Pay the extra cost how many times?", opening at 0.
            how.getAsJsonObject("number").addProperty("counts", "extra");
        }

        // Forge's own split: a mandatory cost gets a prompt that
        // cannot be cancelled, anything else can be backed out of.
        // The starting bid is answered while the spell resolves: always.
        boolean mandatory = bid || (cost != null && cost.isMandatory());
        String title = "X".equals(announce)
                ? ability.getParamOrDefault("XAnnounceTitle", announce)
                : ability.getParamOrDefault("AnnounceTitle", announce);
        String prompt = bid
                ? "Your starting bid for " + ability.getHostCard().getName() + "."
                : extra ? "Pay the extra cost for " + ability.getHostCard().getName() + " how many times?"
                : "Choose " + title + " for " + ability.getHostCard().getName() + ".";

        try {
            String choice = seat.askArranged(how, "announceRequirements", new java.util.ArrayList<>(byId.keySet()),
                    mandatory, prompt, labels);
            if (DecisionGate.PASS.equals(choice)) {
                // Only reachable when this was cancellable. Forge
                // unwinds the cast, which is what a player who
                // changed their mind expects.
                return null;
            }
            Integer chosen = byId.get(choice);
            return chosen == null ? min : chosen;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return null;
        }
    }

    /**
     * Is this announce the opening bid of a life auction?
     * Forge's BidLifeEffect is the only caller of announceRequirements for
     * a BidLife ability (its StartBidding$ Any; Pain's Reward at the pin),
     * and it asks during resolution, never while casting.
     */
    static boolean isStartingBid(SpellAbility ability) {
        return ability != null && ability.getApi() == forge.game.ability.ApiType.BidLife;
    }

    /**
     * Is this announce an optional extra cost paid any number of
     * times? The engine's own variable names for one, at the pin:
     * PseudoKicker (Taste of Paradise), NumTimes (the Adversaries, Hawkeye,
     * Tranquil Frillback: a mana cost marked "pay any number of times") and
     * AdditionalCostPayTimes* (Primitive Justice, one per colour). The name
     * is the fact; no rules are worked out here.
     */
    static boolean isExtraCost(String announce) {
        return announce != null && ("PseudoKicker".equals(announce) || "NumTimes".equals(announce)
                || announce.startsWith("AdditionalCostPayTimes"));
    }

    /** An extra-cost option's words: "None", "Pay it once", "Pay it twice", "Pay it 3 times". */
    static String extraLabel(int times) {
        return times == 0 ? "None"
                : times == 1 ? "Pay it once"
                : times == 2 ? "Pay it twice"
                : "Pay it " + PlainWords.number(times) + " times";
    }

    /**
     * The extra cost paid once, as the engine has it: the card's
     * RaiseCost ability whose amount is this announce (Taste of Paradise's
     * {1}{G}), else the ability's own mana marked "any number of times" (an
     * Adversary's {1}{W}). Words for the page only: the engine prices and
     * pays the real cost. Null when neither is found.
     */
    static String extraEach(SpellAbility ability, String announce) {
        forge.game.staticability.StaticAbility raise = raiseFor(ability, announce);
        if (raise != null) {
            String cost = raise.getParam("Cost");
            try {
                return cost == null ? null : new forge.game.cost.Cost(cost, false).getTotalMana().toString();
            } catch (RuntimeException e) {
                return null; // not a mana cost: unpriced, as before
            }
        }
        forge.game.cost.Cost own = ability.getPayCosts();
        if ("NumTimes".equals(announce) && own != null) {
            return own.getTotalMana().toString();
        }
        return null;
    }

    /**
     * What is paid besides the extra cost asked now: the spell's
     * own mana when the extra is a RaiseCost on top of it (none for an
     * ability whose whole cost is the extra), plus every other extra cost of
     * this ability already chosen, that many times.
     */
    private static String extraBase(SpellAbility ability, String announce, String manaCost) {
        if (raiseFor(ability, announce) == null) {
            return "";
        }
        java.util.List<String> parts = new java.util.ArrayList<>();
        parts.add(manaCost == null || "no cost".equals(manaCost) ? "" : manaCost);
        for (String other : ability.getParamOrDefault("Announce", "").split(",")) {
            String name = other.trim();
            if (name.equals(announce) || !isExtraCost(name) || !ability.hasSVar(name)) {
                continue;
            }
            String each = extraEach(ability, name);
            int times;
            try {
                times = Integer.parseInt(ability.getSVar(name).trim());
            } catch (NumberFormatException e) {
                continue;
            }
            if (each != null) {
                parts.add(NumberCosts.plus("", each, times));
            }
        }
        return NumberCosts.plus(String.join("", parts), null, 0);
    }

    /** The host card's RaiseCost ability counted by [announce] (its Amount$), or null. */
    private static forge.game.staticability.StaticAbility raiseFor(SpellAbility ability, String announce) {
        if (ability == null || ability.getHostCard() == null) {
            return null;
        }
        for (forge.game.staticability.StaticAbility st : ability.getHostCard().getStaticAbilities()) {
            if (st.checkMode(forge.game.staticability.StaticAbilityMode.RaiseCost)
                    && announce.equals(st.getParam("Amount"))) {
                return st;
            }
        }
        return null;
    }

    /**
     * The card's own words about the bid: its sentence that
     * opens the auction and the one about the starting bid ("Each player may
     * bid life. You start the bidding with a bid of any number."), whichever
     * of them the card has; null when it has neither.
     */
    static String bidSentence(String oracle) {
        String opens = NumberCosts.sentence(oracle, "\\bmay bid\\b");
        String start = NumberCosts.sentence(oracle, "\\bstart the bidding\\b");
        if (opens == null) {
            return start;
        }
        return start == null || start.equals(opens) ? opens : opens + " " + start;
    }

    /**
     * How many values to put on offer.
     *
     * The hard part, and the reason it is not simply `max`: for an
     * X paid with MANA, Forge's bound is Integer.MAX_VALUE. It can
     * afford to be — its prompt has a text box, and a player who
     * types a number they cannot pay for simply fails the payment
     * afterwards. A list cannot have two billion entries.
     *
     * Forge's desktop client stops at min + 9 and offers "..." for
     * the rest. Copying only the first half of that would quietly
     * cap what a player is allowed to announce, which is exactly
     * the kind of silent narrowing FORGE-RULE exists to prevent.
     *
     * So the ceiling is ASKED OF THE GAME instead: how much mana
     * could be made right now, counting what is already floating
     * and every permanent that has a mana ability Forge says is
     * playable. Nothing here reasons about colours or about what
     * the cost actually needs, which makes it an over-estimate —
     * deliberately, because over-offering is harmless (the payment
     * that follows will refuse, and the player can cancel) while
     * under-offering removes a legal choice.
     */
    private int ceilingFor(int min, int max) {
        if (max != Integer.MAX_VALUE) {
            return Math.min(max, min + OFFER_LIMIT);
        }
        int available = availableMana();
        // AT LEAST Forge's own window of ten, whatever the board
        // looks like. Its desktop client offers min..min+9 and a
        // box for anything larger, and it does not check first
        // whether any of them can be paid for -- a player is
        // allowed to announce a number and then fail to pay, and
        // FORGE-RULE says the rules enforce that, not the client.
        // Offering only what is affordable would be the page
        // deciding, and on turn one with no land in play it came
        // to exactly one value.
        int window = Math.max(available, FORGE_WINDOW);
        return min + Math.min(window, OFFER_LIMIT);
    }

    /**
     * How much mana could be made right now: what is floating, and the most
     * each permanent makes with one mana ability Forge says can be played.
     * An over-estimate (colours, and what the cost needs, are not
     * reasoned about) -- see ceilingFor.
     */
    private int availableMana() {
        int available = player.getManaPool().totalMana();
        for (forge.game.card.Card card
                : player.getCardsIn(forge.game.zone.ZoneType.Battlefield)) {
            int most = 0;
            for (forge.game.spellability.SpellAbility mana : card.getManaAbilities()) {
                mana.setActivatingPlayer(player);
                if (mana.canPlay(true)) {
                    most = Math.max(most, Math.max(1, made(mana)));
                }
            }
            available += most;
        }
        return available;
    }

    /** How much mana one ability and its parts make now (Gaea's Cradle: one for each creature). */
    private static int made(forge.game.spellability.SpellAbility mana) {
        int amount = 0;
        for (SpellAbility part = mana; part != null; part = part.getSubAbility()) {
            amount += part.amountOfManaGenerated(true);
        }
        return amount;
    }

    /**
     * What the page's dial needs besides the
     * options: each option's number in order (the page never reads a
     * number from a label or an id), how much mana can be made (null
     * when no mana is asked), the keyword paid each time and its cost, and
     * the card's own sentence about the number.
     */
    private static com.google.gson.JsonObject numberLayout(java.util.Collection<Integer> values, Integer canMake,
            String keyword, String each, String says) {
        com.google.gson.JsonObject number = new com.google.gson.JsonObject();
        if (says != null) {
            number.addProperty("says", says);
        }
        com.google.gson.JsonArray list = new com.google.gson.JsonArray();
        values.forEach(list::add);
        number.add("values", list);
        if (canMake != null) {
            number.addProperty("canMake", canMake);
        }
        if (keyword != null) {
            number.addProperty("keyword", keyword);
        }
        if (each != null) {
            number.addProperty("each", each);
        }
        com.google.gson.JsonObject how = new com.google.gson.JsonObject();
        how.add("number", number);
        return how;
    }

    /** Forge's own cutoff past min (min..min+9, ten values), and the floor for ours. */
    private static final int FORGE_WINDOW = 9;

    /**
     * The most values one question will ever offer.
     *
     * A guard against a list nobody can read, not a rule. Nothing
     * in Magic needs an X of more than this from a board that
     * could pay for it, and a question with a thousand buttons is
     * not a question either.
     */
    private static final int OFFER_LIMIT = 64;

    /**
     * How many times to pay a keyword's extra cost (104 cards):
     * Multikicker (Everflowing Chalice), Replicate, Squad; and, for "up to
     * once" (Offspring, Casualty, Conspire -- Forge's addKeywordCost
     * routes here with max 1), yes or no. A port of Forge's human
     * controller: a pass is none. The counts offered grow with what the
     * board can pay, as for X (ceilingFor).
     */
    public int chooseNumberForKeywordCost(SpellAbility sa, forge.game.cost.Cost cost,
            forge.game.keyword.KeywordInterface keyword, String prompt, int max) {
        if (max <= 0) {
            return 0;
        }
        seat.host.questionFacts.offerSubject(sa);
        String what = prompt == null || prompt.isBlank() ? keyword.getTitle() : prompt;
        if (max == 1) {
            // The creature was already clicked (chooseNumber, Harmonize).
            if (sa.isHarmonize()) {
                return harmonizeTap != null ? 1 : 0;
            }
            ExtraCostWords.Asked ours = ExtraCostWords.once(sa, keyword, cost);
            if (ours == null) {
                return seat.yesOrNo.askYesNo("chooseNumberForKeywordCost", what, false) ? 1 : 0;
            }
            seat.host.questionFacts.costWords(ours.titleAndLine(), sa);
            seat.host.questionFacts.offerSubject(sa);
            try {
                return seat.yesOrNo.askYesNo("chooseNumberForKeywordCost",
                        new YesNoWords.Words(null, ours.yes(), "No"), false) ? 1 : 0;
            } finally {
                seat.host.questionFacts.costWords(null, null);
            }
        }
        int ceiling = ceilingFor(0, max);
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        java.util.List<Integer> values = new java.util.ArrayList<>();
        // Each count's whole cost (the spell's own
        // plus the keyword's, that many times), and which of them the mana
        // that can be made covers.
        String base = sa.getPayCosts() == null ? "" : sa.getPayCosts().getTotalMana().toString();
        String each = cost == null ? null : cost.getTotalMana().toString();
        int canMake = availableMana();
        java.util.Map<String, String> costs = new java.util.HashMap<>();
        java.util.Set<String> unpayable = new java.util.HashSet<>();
        for (int value = 0; value <= ceiling; value++) {
            String id = "number:" + value;
            labels.put(id, String.valueOf(value));
            values.add(value);
            if (each != null) {
                String whole = NumberCosts.plus("no cost".equals(base) ? "" : base, each, value);
                costs.put(id, whole);
                if (NumberCosts.manaValue(whole) > canMake) {
                    unpayable.add(id);
                }
            }
        }
        seat.host.questionFacts.offerCosts(costs);
        seat.host.questionFacts.offerUnpayable(unpayable);
        com.google.gson.JsonObject how = numberLayout(values, each == null ? null : canMake,
                keyword.getKeyword() == null ? null : keyword.getKeyword().toString(), each,
                NumberCosts.sentence(sa.getHostCard().getOracleText(), "kicked|for each time"));
        try {
            String choice = seat.askArranged(how, "chooseNumberForKeywordCost", new java.util.ArrayList<>(labels.keySet()),
                    false, what + ": how many times?", labels);
            return choice == null || !choice.startsWith("number:") ? 0 : Integer.parseInt(choice.substring(7));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return 0;
        }
    }

    /**
     * A number during resolution -- Harnessed Lightning's "pay any
     * amount of energy". A port of Forge's human controller: min when
     * there is only one answer, otherwise every value from min to max,
     * with the same ceiling as an announced X when max is unbounded
     * (see {@link #ceilingFor}). Forge's prompt cannot be cancelled,
     * so neither can this one.
     */
    public int chooseNumber(SpellAbility sa, String title, int min, int max) {
        if (sa != null && sa.isHarmonize() && "Choose power of creature to tap".equals(title)) {
            return harmonize(sa);
        }
        if (min >= max) {
            return min;
        }
        java.util.List<Integer> values = new java.util.ArrayList<>();
        for (int value = min, ceiling = ceilingFor(min, max); value <= ceiling; value++) {
            values.add(value);
        }
        return pickNumber(sa, title, values);
    }

    /** The creature chosen to tap for the Harmonize spell being cast; null: none. */
    private forge.game.card.Card harmonizeTap;

    /** The creature the player already chose for this Harmonize spell, when the cost can still tap it. */
    public forge.game.card.Card harmonizeTap(SpellAbility sa, forge.game.card.CardCollectionView canTap) {
        return sa.isHarmonize() && harmonizeTap != null && canTap.contains(harmonizeTap) ? harmonizeTap : null;
    }

    /** Which creature to tap for [sa]: its power, which the engine takes off the cost; 0 for none. */
    private int harmonize(SpellAbility sa) {
        forge.game.card.CardCollection able = forge.game.card.CardLists.filter(player.getCreaturesInPlay(),
                card -> card.getNetPower() > 0 && forge.game.card.CardPredicates.CAN_TAP.test(card));
        harmonizeTap = null;
        if (!able.isEmpty()) {
            seat.host.questionFacts.offerSubject(sa);
            harmonizeTap = seat.oneChoice.chooseOne(able, null, sa, ExtraCostWords.HARMONIZE, true, false);
        }
        return harmonizeTap == null ? 0 : harmonizeTap.getNetPower();
    }

    /**
     * The owner's choice: a vote's extra votes (VoteEffect names
     * its "Voter"; Ballot Broker, Tivit): one is a yes or no, two or more a
     * number, each saying which cards let them.
     */
    public int chooseNumber(SpellAbility sa, String title, int min, int max, java.util.Map<String, Object> params) {
        if (params == null || !params.containsKey("Voter") || max <= min) {
            return chooseNumber(sa, title, min, max);
        }
        // Forge keeps these in no order of its own (it changed from run to run): oldest card first.
        java.util.List<forge.game.card.Card> sources = new java.util.ArrayList<>();
        for (forge.game.StaticEffect effect : player.getGame().getStaticEffects().getEffects()) {
            if (effect.hasParam("AdditionalOptionalVote") && effect.getAffectedPlayers().contains(player)) {
                sources.add(effect.getSource());
            }
        }
        sources.sort(java.util.Comparator.comparingInt(forge.game.card.Card::getId));
        java.util.Map<String, Integer> from = new java.util.LinkedHashMap<>();
        sources.forEach(card -> from.merge(CardNames.nameFor(card, player.getView()), 1, Integer::sum));
        String lets = VoteWords.extra(from, max);
        if (min == 0 && max == 1) {
            seat.host.questionFacts.offerSubject(sa, player.getView());
            return seat.yesOrNo.askYesNo("confirmAction", new YesNoWords.Words("Vote one more time? " + lets, "Vote again", "No"), false)
                    ? 1 : 0;
        }
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        java.util.List<Integer> values = new java.util.ArrayList<>();
        for (int value = min; value <= max; value++) {
            values.add(value);
            labels.put("number:" + value, String.valueOf(value));
        }
        com.google.gson.JsonObject how = numberLayout(values, null, null, null, lets);
        how.getAsJsonObject("number").addProperty("counts", "votes");
        seat.host.questionFacts.offerSubject(sa, player.getView());
        String answer = seat.looking.arranged(how, () -> seat.askOne("chooseNumber", "How many extra votes?", labels, true));
        return answer == null ? min : Integer.parseInt(answer.substring("number:".length()));
    }

    /** A number from Forge's own list of allowed ones. */
    public int chooseNumber(SpellAbility sa, String title, java.util.List<Integer> choices, Player relatedPlayer) {
        return pickNumber(sa, title, choices);
    }

    /** The card whose "how much energy" the player just answered, and how much; its payment asks nothing more. */
    private forge.game.card.Card energyFor;
    private int energySaid;

    /** Whether the player already said to pay this much energy for [sa] (Harnessed Lightning). */
    public boolean energyAgreed(SpellAbility sa, int amount) {
        boolean agreed = sa != null && energyFor != null && energyFor.equals(sa.getHostCard()) && energySaid == amount;
        energyFor = null;
        return agreed;
    }

    private int pickNumber(SpellAbility sa, String title, java.util.List<Integer> values) {
        // Forge's own title for it, on every card that asks how much energy to pay.
        boolean energy = title != null && title.contains("energy to pay");
        int said = askNumber(sa, title, values, energy);
        energyFor = energy && sa != null ? sa.getHostCard() : null;
        energySaid = said;
        return said;
    }

    /** What the energy does to the one thing it is for ("Chapel Geist takes that much damage."), or null. */
    private String energyDamage(SpellAbility sa) {
        for (SpellAbility part = sa; part != null; part = part.getSubAbility()) {
            if (part.getApi() == forge.game.ability.ApiType.DealDamage && part.usesTargeting()
                    && part.getTargets().size() == 1 && part.getTargets().getFirstTargetedCard() != null) {
                return CardNames.nameFor(part.getTargets().getFirstTargetedCard(), player.getView())
                        + " takes that much damage.";
            }
        }
        return null;
    }

    private int askNumber(SpellAbility sa, String title, java.util.List<Integer> values, boolean energy) {
        if (values.size() == 1) {
            return values.get(0);
        }
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        values.forEach(value -> labels.put("number:" + value, String.valueOf(value)));
        // Named by its card, and its values for the dial.
        seat.host.questionFacts.offerSubject(sa);
        String damage = energy ? energyDamage(sa) : null;
        String says = damage != null ? damage : sa == null || sa.getHostCard() == null ? null
                : NumberCosts.sentence(sa.getHostCard().getOracleText(), "that much|that many|the amount|\\bX\\b");
        com.google.gson.JsonObject how = numberLayout(values, null, null, null, says);
        if (energy) {
            how.getAsJsonObject("number").addProperty("counts", "energy");
        }
        String answer = seat.looking.arranged(how,
                () -> seat.askOne("chooseNumber", title, labels, true));
        return answer == null ? values.get(0) : Integer.parseInt(answer.substring("number:".length()));
    }

    /**
     * A cost reduction of "up to" an amount: a static ReduceCost with UpTo,
     * or an "unless" cost with UnlessUpTo (CostAdjustment, AbilityUtils). No
     * card script in Forge 2.0.16 uses either (Urza's Filter, Mana Matrix
     * and Planar Gate are a flat {2} less), so no card reaches this today.
     * Forge's human controller asks only in its full-control mode;
     * otherwise the whole reduction, no question. The same here.
     */
    public int chooseNumberForCostReduction(SpellAbility sa, int min, int max) {
        return max;
    }

    /**
     * Bid life -- Mages' Contest: top the bid, or let it stand. A port of
     * Forge's human controller: a yes or no, naming the highest bid and
     * bidder; yes is followed by "by how much" (chooseNumber).
     */
    public boolean confirmBidAction(SpellAbility sa, forge.game.player.PlayerActionConfirmMode bidlife, String string,
            int bid, Player winner) {
        // "Top the bid? Bob's bid is 5 life."
        // The owner's choice: "Top the bid?" over its line; the buttons say what happens.
        return seat.yesOrNo.askYesNo("confirmBidAction", new YesNoWords.Words("Top the bid? "
                + (winner == player ? "Your" : winner.getName() + "'s") + " bid is " + bid + " life.",
                "Top the bid", "Don't top it"), false);
    }
}
