package net.barnflix.proxic.worker.game.ask;

import forge.game.Game;
import forge.game.player.Player;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.pay.ManaPayment;
import net.barnflix.proxic.worker.game.view.CardNames;

import java.util.List;

/**
 * Whether something can be paid for now, and what it costs now.
 */
public final class CanPay {

    private CanPay() {
    }

    // ---- the priority loop ---------------------------------------------

    /**
     * Can [payer] pay for [sa] right now? FORGE's check: its
     * mana solver (ComputerUtilMana, in forge-ai, the module added for
     * this alone; the owner's choice) in test mode, which taps
     * nothing, and forge-game's own check of every other cost part
     * (sacrifice, discard, life, tapping). A land play or a mana ability
     * costs nothing to offer. A check that throws on some unusual card
     * reports payable: hiding a playable option would be a wrong move,
     * dimming one is only a hint.
     */
    static boolean payable(SpellAbility sa, Player payer) {
        if (sa.isLandAbility() || sa.isManaAbility()) {
            return true;
        }
        boolean wasChecking = CHECKING.get();
        CHECKING.set(true);
        try {
            return (forge.ai.ComputerUtilMana.canPayManaCost(sa, payer, 0, false) || payableWithLife(sa, payer))
                    && forge.game.cost.CostPayment.canPayAdditionalCosts(sa.getPayCosts(), sa, false, payer);
        } catch (RuntimeException e) {
            System.err.println("proxic: payment check failed for " + sa + ": " + e);
            return true;
        } finally {
            CHECKING.set(wasChecking);
        }
    }

    /**
     * How much more mana [sa] needs than all of [payer]'s untapped sources
     * make, as the engine counts both; 0 when the amount is there (the
     * colors are not) or it can't be counted.
     */
    static int manaMissing(SpellAbility sa, Player payer) {
        boolean wasChecking = CHECKING.get();
        CHECKING.set(true);
        try {
            int needed = forge.ai.ComputerUtilMana.calculateManaCost(sa.getPayCosts(), sa, payer, true, 0, false)
                    .getConvertedManaCost();
            return Math.max(0, needed - forge.ai.ComputerUtilMana.getAvailableManaEstimate(payer));
        } catch (RuntimeException e) {
            return 0;
        } finally {
            CHECKING.set(wasChecking);
        }
    }

    /**
     * Payable once K'rrik pays some of its {B} with 2 life
     * each, which Forge's test payment leaves out. (Phyrexian symbols it
     * counts itself.)
     */
    private static boolean payableWithLife(SpellAbility sa, Player payer) {
        if (!ManaPayment.lifeForBlack(payer)) {
            return false;
        }
        forge.game.mana.ManaCostBeingPaid cost =
                forge.ai.ComputerUtilMana.calculateManaCost(sa.getPayCosts(), sa, payer, true, 0, false);
        int black = cost.getUnpaidShards(forge.card.mana.ManaCostShard.BLACK);
        for (int n = 1; n <= black && payer.canPayLife(2 * n, false, sa); n++) {
            cost.decreaseShard(forge.card.mana.ManaCostShard.BLACK, 1);
            if (cost.isPaid() || forge.ai.ComputerUtilMana.canPayManaCost(cost, sa, payer, false)) {
                return true;
            }
        }
        return false;
    }

    /**
     * True while this thread is only CHECKING a cost (payable(), the cost
     * shown on a card): nothing asked then is a real question. Forge's
     * assist step asks "who helps pay?" even in its own test mode
     * (CostAdjustment.adjustCostByAssist ignores `test`), so without this
     * an assist card in hand asked both players at every priority (found
     * proving Huddle Up).
     */
    static final ThreadLocal<Boolean> CHECKING = ThreadLocal.withInitial(() -> false);

    /**
     * What a card in [player]'s hand would cost to
     * cast right now, when that is not its printed cost: Forge's own
     * reckoning, the same test-mode call the "what will you play" costs
     * use (ComputerUtilMana.calculateManaCost, in
     * chooseSpellAbilityToPlay), for the card's ordinary cast. Returns {cost, why} or
     * null when it costs what it says. Nothing here decides anything.
     *
     * `why` is plain words: "Costs {1} less (Goblin Warchief)". The cards
     * named are those whose cost-changing static abilities Forge itself
     * says apply to this spell (CostAdjustment.checkRequirement, see
     * COST_APPLIES); when that cannot be asked the change is stated
     * without names. An X cost is skipped: test mode reads X as 0.
     */
    public static com.google.gson.JsonObject currentCost(forge.game.card.Card card, Player player) {
        SpellAbility sa = card.getFirstSpellAbility();
        forge.card.mana.ManaCost printed = card.getManaCost();
        if (sa == null || !sa.isSpell() || sa.getPayCosts() == null || printed == null || printed.isNoCost()
                || printed.getShardCount(forge.card.mana.ManaCostShard.X) > 0) {
            return null;
        }
        // Not while a cost is already being checked: a check can ask a
        // question, which sends a snapshot, which would check again -- a
        // convoke card in hand did that until the stack overflowed (Lab
        // costs convoke/improvise/delve). And not for costs paid
        // partly by chosen cards (convoke, improvise, delve): what they cost
        // depends on the choice, so there is no one cost to show.
        if (CHECKING.get()
                || card.hasKeyword(forge.game.keyword.Keyword.CONVOKE)
                || card.hasKeyword(forge.game.keyword.Keyword.IMPROVISE)
                || card.hasKeyword(forge.game.keyword.Keyword.DELVE)) {
            return null;
        }
        boolean wasChecking = CHECKING.get();
        CHECKING.set(true);
        try {
            if (sa.getActivatingPlayer() != player) {
                // As Forge's own "what can be played" does for every card.
                sa.setActivatingPlayer(player);
            }
            forge.card.mana.ManaCost now = forge.ai.ComputerUtilMana.calculateManaCost(
                    sa.getPayCosts(), sa, player, true, 0, false).toManaCost();
            if (now.toString().equals(printed.toString())) {
                return null;
            }
            com.google.gson.JsonObject out = new com.google.gson.JsonObject();
            out.addProperty("cost", now.toString());
            int less = printed.getCMC() - now.getCMC();
            boolean onlyGeneric = printed.getGenericCost() - now.getGenericCost() == less;
            String change = less > 0
                    ? (onlyGeneric ? "Costs {" + less + "} less" : "Costs less")
                    : less < 0
                            ? (onlyGeneric ? "Costs {" + -less + "} more" : "Costs more")
                            : "Costs something different";
            java.util.List<String> by = costChangers(sa, player, less > 0);
            // "Costs {1} less (Goblin Electromancer and Baral)".
            out.addProperty("why", ActionWords.costWhyWords(change, by));
            return out;
        } catch (RuntimeException e) {
            System.err.println("proxic: current cost failed for " + card + ": " + e);
            return null;
        } finally {
            CHECKING.set(wasChecking);
        }
    }

    /**
     * VEND-004 -- reflective: forge.game.cost.CostAdjustment's private
     * static {@code checkRequirement(SpellAbility, StaticAbility)}, the
     * test Forge applies before a ReduceCost or RaiseCost ability changes
     * a spell's cost. Why: to NAME the cards changing a cost
     * by Forge's own test rather than a rival one. If Forge
     * renames or changes it, this is null and the words say the change
     * without names ("Costs {1} less") -- nothing else depends on it.
     * Covered by scripts/lab/check-costs.py's "warchief" scenario (the names)
     * and TargetWordsTest.forgeStillHasTheCostTest (that it is found).
     */
    static final java.lang.reflect.Method COST_APPLIES = costApplies();

    private static java.lang.reflect.Method costApplies() {
        try {
            java.lang.reflect.Method m = forge.game.cost.CostAdjustment.class.getDeclaredMethod(
                    "checkRequirement", SpellAbility.class, forge.game.staticability.StaticAbility.class);
            m.setAccessible(true);
            return m;
        } catch (ReflectiveOperationException | RuntimeException e) {
            System.err.println("proxic: CostAdjustment.checkRequirement not found; cost changes go unnamed: " + e);
            return null;
        }
    }

    /**
     * How many targets, of at most [most], [payer]'s mana pays for when each after the first adds
     * [perTarget]: the engine's cost for the [chosen] so far, and its test payment with more added.
     */
    static int targetsPaidFor(SpellAbility ability, Player payer, String perTarget, int chosen, int most) {
        SpellAbility root = ability.getRootAbility();
        forge.card.mana.ManaCost each = new forge.card.mana.ManaCost(
                new forge.card.mana.ManaCostParser(perTarget.replace("}{", " ").replaceAll("[{}]", "")));
        boolean wasChecking = CHECKING.get();
        CHECKING.set(true);
        try {
            int paid = 0;
            for (int n = Math.max(1, chosen); n <= most; n++) {
                forge.game.mana.ManaCostBeingPaid cost = forge.ai.ComputerUtilMana.calculateManaCost(
                        root.getPayCosts(), root, payer, true, 0, false);
                for (int more = Math.max(1, chosen); more < n; more++) {
                    cost.addManaCost(each);
                }
                if (!cost.isPaid() && !forge.ai.ComputerUtilMana.canPayManaCost(cost, root, payer, false)) {
                    break;
                }
                paid = n;
            }
            return paid;
        } catch (RuntimeException e) {
            System.err.println("proxic: target payment check failed for " + ability + ": " + e);
            return most;
        } finally {
            CHECKING.set(wasChecking);
        }
    }

    /** How much mana [ability]'s spell costs with the targets chosen so far. */
    static int manaFor(SpellAbility ability, Player payer) {
        SpellAbility root = ability.getRootAbility();
        boolean wasChecking = CHECKING.get();
        CHECKING.set(true);
        try {
            return forge.ai.ComputerUtilMana.calculateManaCost(root.getPayCosts(), root, payer, true, 0, false)
                    .getConvertedManaCost();
        } finally {
            CHECKING.set(wasChecking);
        }
    }

    /** The cards whose cost changes Forge applies to [sa], in table order. */
    private static java.util.List<String> costChangers(SpellAbility sa, Player player, boolean reducing) {
        java.util.List<String> names = new java.util.ArrayList<>();
        if (COST_APPLIES == null) {
            return names;
        }
        forge.game.Game game = player.getGame();
        forge.game.staticability.StaticAbilityMode mode = reducing
                ? forge.game.staticability.StaticAbilityMode.ReduceCost
                : forge.game.staticability.StaticAbilityMode.RaiseCost;
        // The zones CostAdjustment reads, in its order.
        java.util.List<forge.game.card.Card> sources = new java.util.ArrayList<>();
        for (forge.game.zone.ZoneType zone : java.util.List.of(forge.game.zone.ZoneType.Battlefield,
                forge.game.zone.ZoneType.Stack, forge.game.zone.ZoneType.Command)) {
            game.getCardsIn(zone).forEach(sources::add);
        }
        if (!sources.contains(sa.getHostCard())) {
            sources.add(sa.getHostCard()); // "this spell costs {1} less if ..."
        }
        for (forge.game.card.Card source : sources) {
            for (forge.game.staticability.StaticAbility st : source.getStaticAbilities()) {
                if (!st.checkMode(mode)) {
                    continue;
                }
                try {
                    if (Boolean.TRUE.equals(COST_APPLIES.invoke(null, sa, st))) {
                        String name = CardNames.nameFor(source, player.getView());
                        if (!names.contains(name)) {
                            names.add(name);
                        }
                    }
                } catch (ReflectiveOperationException | RuntimeException e) {
                    return new java.util.ArrayList<>(); // unnamed rather than half-named
                }
            }
        }
        return names;
    }

    /** An activated ability of this permanent names somebody besides its controller ("Activator$ Player"). */
    static boolean forOthers(forge.game.card.Card card) {
        for (SpellAbility sa : card.getSpellAbilities()) {
            // "Ignore this effect" is Forge's own ability, whose canPlay holds the
            // players it is for (StaticAbilityContinuous.buildIgnoreEffectAbility).
            if (sa.getApi() == forge.game.ability.ApiType.InternalIgnoreEffect
                    || sa.isActivatedAbility() && sa.getRestrictions() != null
                    && !"You".equals(sa.getRestrictions().getActivator())) {
                return true;
            }
        }
        return false;
    }

    /**
     * The two checks Forge makes the moment an action is chosen
     * (PlaySpellAbility.playAbility): "can't be cast / activated" effects and
     * casting timing, asked of the card as it will be cast.
     *
     * Asked of the face-down card in exile, a foretold Saw
     * It Coming was no instant (a face-down card has no types), so it was
     * kept to sorcery timing: offered with an empty stack in your main phase,
     * never in answer to a spell. Forge casts it face up (playAbility moves it
     * to the stack first), and its own Spell#canPlay asks of the card as cast
     * ({@link SpellAbility#getAlternateHost}); so does this. The same host
     * covers an adventure's or a back face's spell.
     */
    static boolean allowedNow(SpellAbility sa, Player player) {
        forge.game.card.Card host = sa.getHostCard();
        forge.game.card.Card asCast = host == null ? null : sa.getAlternateHost(host);
        forge.game.card.Card card = asCast != null ? asCast : host;
        return sa.checkRestrictions(card, player) && sa.canCastTiming(card, player);
    }
}
