package net.barnflix.proxic.worker.game.pay;

import forge.card.ColorSet;
import forge.card.MagicColor;
import forge.card.mana.ManaAtom;
import forge.game.card.Card;
import forge.game.mana.ManaCostBeingPaid;
import forge.game.player.Player;
import forge.game.player.PlayerController;
import forge.game.player.PlaySpellAbility;
import forge.game.spellability.AbilityManaPart;
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;

import net.barnflix.proxic.worker.game.report.CostSentences;
import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.run.DecisionGate;
import net.barnflix.proxic.worker.game.run.GameHost;
import net.barnflix.proxic.worker.game.view.CardNames;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;

/**
 * Paying for something, one permanent at a time
 *
 * THE PLAYER TAPS THE LANDS. Forge's own human input works this
 * way and its automatic payment is a button the player presses
 * (InputPayMana's Auto, which hands the payment to the AI's
 * ComputerUtilMana.payManaCost). Proxic has no such button and no
 * computer player: the rules enforce what is legal, and the player
 * decides everything the rules leave open.
 *
 * That is not merely cautious. Which land you tap routinely
 * changes the game — a pain land costs life, a creature-land
 * spends the ability you wanted, a dual decides a colour you may
 * need later. Choosing for the player is a silent wrong move, and
 * silent wrong moves are the defect class this project treats as
 * worse than a loud failure.
 *
 * WHAT IS NOT ASKED is equally deliberate. Forge decides which
 * abilities could pay (`isManaAbilityFor`) and, once one is chosen,
 * which colours it may make for this cost (`setManaExpressChoice`,
 * as InputPayMana sets it). Proxic asks which PERMANENT; only when
 * more than one of its abilities could pay does it also ask which
 * ability (chooseAbility) -- it does not port InputPayMana's guess
 * between a card's abilities ("express mana").
 */
public final class ManaPayment {

    /**
     * The loop guard, and it is not decoration.
     *
     * Forge's 999-iteration safety valve is AI-only, so a
     * human-shaped controller that fails to make progress is
     * re-offered the same thing for ever: full CPU, no exception,
     * no log line. Measured: 679,963 identical attempts
     * from exactly this shape of bug. If the remaining cost has
     * not changed after this many answered choices, something is
     * wrong with the payment and the match must say so rather
     * than spin.
     */
    private static final int MAX_STALLED_ROUNDS = 8;

    private final GameHost host;
    private final PlayerController controller;
    private final Player player;
    private final int actedForSeat;
    private final int authorisedSeat;
    /** What this same cost taps ({T}, or a creature picked to tap): no mana from tapping it. */
    private java.util.Set<Card> tappedByCost = java.util.Set.of();

    public ManaPayment(
            GameHost host,
            PlayerController controller,
            Player player,
            int actedForSeat,
            int authorisedSeat) {
        this.host = host;
        this.controller = controller;
        this.player = player;
        this.actedForSeat = actedForSeat;
        this.authorisedSeat = authorisedSeat;
    }

    /**
     * Ask for permanents until the cost is paid, or the player stops.
     *
     * Returning false CANCELS the whole spell, which is a legal
     * answer — a player who starts casting something and changes
     * their mind has not done anything wrong. Forge unwinds it.
     */
    public boolean pay(ManaCostBeingPaid toPay, SpellAbility paidFor) throws InterruptedException {
        return pay(toPay, paidFor, false);
    }

    /** The life id: "pay 2 life" for one Phyrexian symbol. */
    private static final String PHYREXIAN = "mana:life:phyrexian";

    /** Floating mana of one kind: "mana:pool:C". */
    private static final String POOL = "mana:pool:";

    /** The pool's kinds of mana, as ManaAtom codes, and the letters players read. */
    private static final byte[] POOL_KINDS = ManaAtom.MANATYPES;
    private static final String POOL_LETTERS = "WUBRGC";

    public boolean pay(ManaCostBeingPaid toPay, SpellAbility paidFor, boolean effect) throws InterruptedException {
        return pay(toPay, paidFor, effect, null);
    }

    /**
     * The same, saying what the mana is FOR when Forge does -- "Echo for
     * Goblin War Buggy: pay it, or pass and Goblin War Buggy is sacrificed."
     * (MatchController#payCostToPreventEffect). Without it
     * a payment no spell was cast for read as bare "tap something for
     * mana".
     */
    public boolean pay(ManaCostBeingPaid toPay, SpellAbility paidFor, boolean effect, String prompt)
            throws InterruptedException {
        String lastRemaining = toPay.toString();
        int stalled = 0;
        tappedByCost = host.questionFacts.takeTappedByCost();
        // Dismember: a Phyrexian symbol may be paid with 2 life
        // instead of its colour -- a port of Forge's own human input,
        // where clicking your life total does it. The life is LOST only
        // when the whole cost is paid (Forge's done()), so cancelling
        // halfway costs nothing.
        int lifeToLose = 0;
        // Each step's mana, told to every seat as it is paid.
        Payments.Payment payment = host.payments().open(paidFor, toPay.toString(), false);
        // Each permanent tapped for this payment, in order: one
        // may be clicked again to take it back.
        List<Tapped> tapped = new ArrayList<>();

        while (!toPay.isPaid()) {
            LinkedHashMap<String, Card> sources = usableSources(toPay, paidFor);
            LinkedHashMap<String, Byte> floating = usableFloating(toPay, paidFor);
            // K'rrik: "for each {B} in a cost, you may pay 2
            // life", as Forge's own input offers it, after Phyrexian symbols.
            boolean lifeForBlack = lifeForBlack(player) && toPay.hasAnyKind(ManaAtom.BLACK);
            boolean lifeForMana = (toPay.containsPhyrexianMana() || lifeForBlack)
                    && player.canPayLife(lifeToLose + 2, effect, paidFor);
            if (sources.isEmpty() && floating.isEmpty() && !lifeForMana) {
                // Nothing left that could pay. Not an error: it is
                // how "you cannot afford this" ends.
                return false;
            }

            LinkedHashMap<String, String> labels = new LinkedHashMap<>();
            // Floating mana first: it is already made, and it empties at the
            // end of the step whether it is spent or not.
            // What is still due is shown on the card (sent as its own field), so
            // the buttons say only what each one does: all of it that fits.
            floating.forEach((id, kind) ->
                    labels.put(id, madeWords(id.substring(POOL.length()), fits(toPay, paidFor, kind))));
            sources.forEach((id, card) -> labels.put(id, CardNames.effectPiece(card)
                    ? abilityLabel(card, manaAbilitiesOf(card).get(0)) : card.getName()));
            if (lifeForMana) {
                labels.put(PHYREXIAN, "Pay 2 life instead (you have " + (player.getLife() - lifeToLose) + ")");
            }

            host.questionFacts.offerSubject(paidFor);
            offerPurpose(paidFor);
            // A tax or an "unless": what the payment is for.
            host.questionFacts.dressPayment(paidFor);
            host.questionFacts.offerOwing(toPay.toString());
            // What was tapped for this payment and can be taken
            // back wears the TAP sign, and a click on it takes it back; a
            // tapped permanent that can't be, says why at the card.
            LinkedHashMap<String, Tapped> backs = new LinkedHashMap<>();
            java.util.Map<String, String> why = new java.util.HashMap<>();
            // A permanent sacrificed for its mana (a Treasure, a Lotus Petal)
            // is gone: nothing to click, nothing to take back.
            tapped.removeIf(one -> !one.card.isInPlay());
            for (Tapped one : tapped) {
                String reason = whyNotBack(one, toPay, paidFor);
                if (reason == null) {
                    backs.put("card:" + one.card.getId(), one);
                } else {
                    why.put("card:" + one.card.getId(), reason);
                }
            }
            tappedBefore(tapped, paidFor, why);
            java.util.Map<String, String> picked = new java.util.LinkedHashMap<>();
            backs.forEach((objectId, one) -> picked.put(objectId, CardNames.nameFor(one.card, player.getView())));
            host.questionFacts.offerPicking(picked.isEmpty() ? null : CostPicks.picking(CostPicks.MANA, picked));
            host.questionFacts.offerUnavailable(why);
            String choice =
                    host.gate().ask(
                            actedForSeat,
                            authorisedSeat,
                            "applyManaToCost",
                            CostPicks.answers(labels.keySet(), backs.keySet()),
                            false,
                            prompt == null || prompt.isBlank() ? null : prompt,
                            pending -> host.publishDecision(pending, labels));

            if (DecisionGate.PASS.equals(choice)) {
                return false;
            }
            Tapped back = backs.get(CostPicks.unpicked(choice));
            if (back != null) {
                if (takeBack(back, toPay, paidFor, payment)) {
                    tapped.remove(back);
                }
                lastRemaining = toPay.toString();
                stalled = 0;
                continue;
            }
            if (floating.containsKey(choice)) {
                // Forge's own "click the mana pool" (InputPayMana.useManaFromPool),
                // as many times as that kind fits: one click is all of them.
                byte kind = floating.get(choice);
                List<Payments.Mana> spent = new ArrayList<>();
                List<String> before = Payments.shards(toPay);
                while (!toPay.isPaid() && player.getManaPool().tryPayCostWithColor(
                        kind, paidFor, toPay, paidFor.getPayingMana())) {
                    List<String> now = Payments.shards(toPay);
                    spent.add(new Payments.Mana(Payments.colour(kind), Payments.shardPaid(before, now), "pool"));
                    before = now;
                }
                if (!spent.isEmpty()) {
                    tell(payment, paidFor, toPay, spent);
                }
                String nowRemaining = toPay.toString();
                stalled = nowRemaining.equals(lastRemaining) ? stalled + 1 : 0;
                lastRemaining = nowRemaining;
                continue;
            }
            if (PHYREXIAN.equals(choice)) {
                List<String> before = Payments.shards(toPay);
                boolean phyrexian = toPay.payPhyrexian();
                if (phyrexian) {
                    paidFor.setSpendPhyrexianMana(true);
                } else if (lifeForBlack) {
                    toPay.decreaseShard(forge.card.mana.ManaCostShard.BLACK, 1);
                }
                if (phyrexian || lifeForBlack) {
                    lifeToLose += 2;
                    lastRemaining = toPay.toString();
                    stalled = 0;
                    // The ball leaves the life total, in the symbol's colour.
                    String shard = Payments.shardPaid(before, Payments.shards(toPay));
                    tell(payment, paidFor, toPay, List.of(Payments.Mana.fitted(
                            Payments.colourOfShard(shard), shard, "life")));
                }
                continue;
            }
            Card source = sources.get(choice);
            if (source == null) {
                return false;
            }
            boolean wasTapped = source.isTapped();
            int hadMana = player.getManaPool().totalMana();
            Tapped made = activate(source, toPay, paidFor, payment);
            if (made == null) {
                // The player declined which ability, or Forge would
                // not activate the one chosen. Their choice, and it
                // waited for them: NOT a stall. Counting it as one
                // ended a match after a player said "never mind" to
                // Aether Hub's ability choice eight times -- the guard
                // treating a person as a runaway loop.
                continue;
            }
            tapped.add(made);

            // An ability really activated: did it change anything? Mana made
            // that cannot pay (Contamination turned it black) did: its
            // permanent is tapped, so this ends by itself.
            String nowRemaining = toPay.toString();
            boolean nothingHappened = nowRemaining.equals(lastRemaining) && source.isTapped() == wasTapped
                    && player.getManaPool().totalMana() == hadMana;
            stalled = nothingHappened ? stalled + 1 : 0;
            lastRemaining = nowRemaining;
            if (stalled >= MAX_STALLED_ROUNDS) {
                host.gameEnd.failRunaway(
                        "mana payment made no progress in " + MAX_STALLED_ROUNDS
                                + " choices; still owing " + nowRemaining);
                throw new IllegalStateException("mana payment is not progressing");
            }
        }
        // The life is paid last. A source that cost life meanwhile (Mana
        // Confluence) can leave too little: then the cost is not paid.
        return lifeToLose == 0 || player.payLife(lifeToLose, paidFor, effect);
    }

    /** K'rrik, Son of Yawgmoth: 2 life for a {B} in a cost (Forge's keyword for it). */
    public static boolean lifeForBlack(Player player) {
        return player.hasKeyword("PayLifeInsteadOf:B");
    }

    /**
     * Where a mana ability may be used from while paying (CR 605.3a): the
     * battlefield first, then a card in hand (Elvish Spirit Guide), a
     * graveyard or exile, and an effect of the player's own in the command
     * zone (Channel). Forge's canPlay says which of them works where.
     */
    private static final List<ZoneType> MANA_FROM = List.of(
            ZoneType.Battlefield, ZoneType.Hand, ZoneType.Graveyard, ZoneType.Exile, ZoneType.Command);

    /**
     * Everything that could pay some part of what is left.
     *
     * FORGE decides "could pay": `isManaAbilityFor` against the
     * colours the remaining cost can accept. Nothing here reasons
     * about lands, colours or types: an adapter
     * that worked out for itself what a permanent can produce
     * would be a second rules engine, and would be wrong first on
     * exactly the cards people build decks around.
     */
    private LinkedHashMap<String, Card> usableSources(
            ManaCostBeingPaid toPay, SpellAbility paidFor) {
        byte canUse = acceptableColors(toPay);
        LinkedHashMap<String, Card> sources = new LinkedHashMap<>();
        if (canUse == 0) {
            return sources;
        }
        for (Card card : player.getCardsIn(MANA_FROM)) {
            for (SpellAbility ability : manaAbilitiesOf(card)) {
                if (ability.isManaAbilityFor(paidFor, canUse)) {
                    // Typed, because a card id and a
                    // player id share a number space.
                    sources.put("mana:" + CardNames.choiceId(card), card);
                    break;
                }
            }
        }
        return sources;
    }

    /**
     * Floating mana that could pay some part of what is left, by kind.
     *
     * Mana already in the pool -- Sol Ring's second {C} after a {1} spell,
     * a Dark Ritual's -- was never offered: a spell Forge called affordable
     * then cancelled itself once every permanent was tapped.
     * Forge's own human input spends it when the player clicks the pool;
     * this is that click, offered. Forge decides whether the mana may pay:
     * its kind, and what it may be spent on (Mishra's Workshop).
     */
    private LinkedHashMap<String, Byte> usableFloating(ManaCostBeingPaid toPay, SpellAbility paidFor) {
        LinkedHashMap<String, Byte> out = new LinkedHashMap<>();
        forge.game.mana.ManaPool pool = player.getManaPool();
        for (int i = 0; i < POOL_KINDS.length; i++) {
            byte kind = POOL_KINDS[i];
            if (toPay.isAnyPartPayableWith(kind, pool) && maySpend(pool, kind, paidFor)) {
                out.put(POOL + POOL_LETTERS.charAt(i), kind);
            }
        }
        return out;
    }

    /** Whether some floating mana of this kind may be spent on [paidFor] (ManaPool.tryPayCostWithColor's own tests). */
    private static boolean maySpend(forge.game.mana.ManaPool pool, byte kind, SpellAbility paidFor) {
        for (forge.game.mana.Mana mana : pool) {
            if (mana.getColor() == kind && mana.meetsManaRestrictions(paidFor)
                    && paidFor.allowsPayingWithShard(mana.getSourceCard(), kind)) {
                return true;
            }
        }
        return false;
    }

    /** How much floating mana of this kind one click spends on what is left: the payment itself, on a copy. */
    private int fits(ManaCostBeingPaid toPay, SpellAbility paidFor, byte kind) {
        forge.game.mana.ManaPool pool = player.getManaPool();
        ManaCostBeingPaid copy = new ManaCostBeingPaid(toPay);
        int fits = 0;
        for (forge.game.mana.Mana mana : pool) {
            if (mana.getColor() == kind && mana.meetsManaRestrictions(paidFor)
                    && paidFor.allowsPayingWithShard(mana.getSourceCard(), kind)
                    && !copy.isPaid() && copy.isNeeded(mana, pool)) {
                copy.payMana(mana, pool);
                fits++;
            }
        }
        return fits;
    }

    /** "Use the {U}{U} you already made"; past four symbols, "Use the 7 {G} you already made". */
    static String madeWords(String letter, int fits) {
        String symbol = "{" + letter + "}";
        return "Use the " + (fits <= 4 ? symbol.repeat(Math.max(1, fits)) : fits + " " + symbol)
                + " you already made";
    }

    /** What the remaining cost will accept, including the pool. */
    private byte acceptableColors(ManaCostBeingPaid toPay) {
        byte canUse = 0;
        for (byte color : ManaAtom.MANATYPES) {
            if (toPay.isAnyPartPayableWith(color, player.getManaPool())) {
                canUse |= color;
            }
        }
        if (toPay.isAnyPartPayableWith((byte) ManaAtom.GENERIC, player.getManaPool())) {
            canUse |= ManaAtom.GENERIC;
        }
        return canUse;
    }

    /** Colours the cost still specifically needs, if any. */
    private byte neededColors(ManaCostBeingPaid toPay) {
        byte needed = 0;
        for (byte color : ManaAtom.MANATYPES) {
            if (toPay.needsColor(color, player.getManaPool())) {
                needed |= color;
            }
        }
        return needed;
    }

    /**
     * The abilities of one card that are playable right now.
     *
     * A port of Forge's own helper: its mana abilities plus any
     * alternative costs, minus the ones `canPlay` rejects.
     */
    private List<SpellAbility> manaAbilitiesOf(Card card) {
        List<SpellAbility> all = new ArrayList<>();
        for (SpellAbility ability : card.getManaAbilities()) {
            all.add(ability);
            all.addAll(forge.game.GameActionUtil.getAlternativeCosts(ability, player, false));
        }
        all.removeIf(ability -> {
            ability.setActivatingPlayer(player);
            return !ability.canPlay(true) || tappedByCost.contains(card) && ability.getPayCosts().hasTapCost();
        });
        return all;
    }

    /**
     * Tap it, and put what it makes toward the cost.
     *
     * Called on Forge's own thread, inside the blocked controller
     * call, so it runs directly rather than through
     * `game.getAction().invoke` — Forge's own input (InputPayMana)
     * goes through it to get from the UI thread onto the game
     * thread, and there is no UI thread here. Returns what was tapped, or null
     * when nothing was.
     */
    private Tapped activate(Card card, ManaCostBeingPaid toPay, SpellAbility paidFor, Payments.Payment payment)
            throws InterruptedException {
        byte canUse = acceptableColors(toPay);
        byte needed = neededColors(toPay);

        List<SpellAbility> usable = new ArrayList<>();
        for (SpellAbility ability : manaAbilitiesOf(card)) {
            if (ability.isManaAbilityFor(paidFor, canUse)) {
                usable.add(ability);
            }
        }
        if (usable.isEmpty()) {
            return null;
        }

        SpellAbility chosen;
        byte only = 0;
        List<ManaWays.Way> ways = ManaWays.colorIsAll(usable)
                ? ManaWays.of(usable, canUse, needed, ManaWays.countsColors(paidFor)) : List.of();
        if (!ways.isEmpty()) {
            ManaWays.Way way = ways.size() == 1 ? ways.get(0) : chooseWay(card, ways);
            chosen = way == null ? null : way.ability();
            only = way == null ? 0 : way.color();
        } else {
            chosen = usable.size() == 1 ? usable.get(0) : chooseAbility(card, usable, paidFor);
        }
        if (chosen == null) {
            return null;
        }

        // Which colours this ability may produce for this payment.
        // Forge reads this when the ability can make more than one.
        int producible = 0;
        ColorSet wanted = ColorSet.fromMask(only != 0 ? only : needed == 0 ? canUse : needed);
        for (byte color : ManaAtom.MANATYPES) {
            if (chosen.canProduce(MagicColor.toShortString(color)) && wanted.hasAnyColor(color)) {
                producible |= color;
            }
        }
        chosen.setManaExpressChoice(ColorSet.fromMask(producible));

        if (!PlaySpellAbility.playSpellAbility(controller, player, chosen)) {
            return null;
        }

        // What it made, and Forge's own word on whether tapping
        // it can be undone, read now: a trigger on the tap says no at once,
        // and a later clean-up of Forge's undo list would say yes again.
        List<forge.game.mana.Mana> made = new ArrayList<>();
        List<AbilityManaPart> parts = chosen.getAllManaParts();
        for (AbilityManaPart part : parts) {
            made.addAll(part.getLastManaProduced());
        }
        Tapped one = new Tapped(card, chosen, made, chosen.isUndoable() && chosen.getSubAbility() == null);
        for (AbilityManaPart part : parts) {
            if (!part.meetsManaRestrictions(paidFor)) {
                // Produced, but not usable for THIS. It stays in
                // the pool, which is what Forge does too.
                return one;
            }
        }
        java.util.Map<forge.card.mana.ManaCostShard, Integer> before = unpaid(toPay);
        java.util.Map<String, Integer> xBefore = xPaid(toPay);
        List<Payments.Mana> paid = payFromAbility(paidFor, toPay, chosen, "card:" + card.getId(), one.paid);
        one.change.putAll(difference(before, unpaid(toPay)));
        one.xChange.putAll(difference(xBefore, xPaid(toPay)));
        one.step = tell(payment, paidFor, toPay, paid);
        return one;
    }

    /**
     * Forge's ManaPool.payManaFromAbility, step for step (the
     * same calls in the same order: the ability is recorded as paying, each
     * mana it just made that may pay is offered to the cost), reading the
     * unpaid symbols around each one mana: so what EACH mana paid is
     * Forge's own answer ({G} paid a generic, {B} the {B}), not a guess
     * afterwards. Only public Forge API, no reflection; on a Forge update
     * compare it with Forge's method (VEND-005's before/after report). The
     * Lab's check-mana-balls fails on a symbol paid wrongly.
     */
    private List<Payments.Mana> payFromAbility(
            SpellAbility paidFor, ManaCostBeingPaid toPay, SpellAbility chosen, String from,
            List<forge.game.mana.Mana> spent) {
        forge.game.mana.ManaPool pool = player.getManaPool();
        paidFor.getPayingManaAbilities().add(chosen);
        List<Payments.Mana> paid = new ArrayList<>();
        for (AbilityManaPart part : chosen.getAllManaParts()) {
            for (forge.game.mana.Mana mana : part.getLastManaProduced()) {
                if (!paidFor.allowsPayingWithShard(part.getSourceCard(), mana.getColor())) {
                    continue;
                }
                List<String> before = Payments.shards(toPay);
                if (pool.tryPayCostWithMana(paidFor, toPay, mana, false)) {
                    paidFor.getPayingMana().add(mana);
                    spent.add(mana);
                    paid.add(new Payments.Mana(Payments.colour(mana.getColor()),
                            Payments.shardPaid(before, Payments.shards(toPay)), from));
                }
            }
        }
        return paid;
    }

    /**
     * One step paid, recorded: every seat is told it on the
     * next snapshot, which follows at once -- the next payment question's,
     * or, after the last mana, the one with the spell on the stack (the
     * page keeps the card in place until that last ball lands). Not a
     * snapshot of its own: a board "being cast, nothing on the stack" after
     * the last mana would be a state the game never stops in, and the Lab
     * reads "stack empty" as "done".
     */
    private int tell(Payments.Payment payment, SpellAbility paidFor, ManaCostBeingPaid toPay,
            List<Payments.Mana> mana) {
        if (mana.isEmpty()) {
            return 0;
        }
        return host.paid(actedForSeat, payment, paidFor, toPay.toString(), mana);
    }

    /**
     * Paying for an activated ability: what it is for
     * ("Pay {R} to cycle Forgotten Cave"), read off Forge's ability (its
     * keyword, its words). Spells and triggers keep their windows as they were.
     */
    private void offerPurpose(SpellAbility paidFor) {
        if (paidFor == null || paidFor.isSpell() || paidFor.isTrigger() || paidFor.getHostCard() == null) {
            return;
        }
        Card card = paidFor.getHostCard();
        String way = paidFor.isCycling() ? "cycling" : paidFor.isEquip() ? "equip"
                : paidFor.isForetelling() ? "foretell" : "other";
        String effect = PlainWords.effectWords(
                paidFor.getParamOrDefault("SpellDescription", String.valueOf(paidFor.getDescription())),
                card.getName());
        // A face-down card has no name to say: "the face-down creature".
        String name = card.isFaceDown() || card.getName().isBlank() ? "the face-down creature" : card.getName();
        String[] words = CostSentences.payFor(way, name, effect);
        host.questionFacts.offerPurpose(words[0], words[1]);
    }

    /** "Channel · Pay 1 life: Add {C}." */
    private String abilityLabel(Card card, SpellAbility ability) {
        return CardNames.nameFor(card, player.getView()) + " · " + ability;
    }

    /** Which color a source makes, each shown as its symbol; Cancel leaves the source alone. */
    private ManaWays.Way chooseWay(Card card, List<ManaWays.Way> ways) throws InterruptedException {
        LinkedHashMap<String, ManaWays.Way> byId = new LinkedHashMap<>();
        LinkedHashMap<String, String> labels = new LinkedHashMap<>();
        java.util.Map<String, String> symbols = new java.util.HashMap<>();
        for (ManaWays.Way way : ways) {
            String id = "mana:ability:" + byId.size() + ":" + CardNames.choiceId(card);
            byId.put(id, way);
            labels.put(id, way.words());
            symbols.put(id, "{" + MagicColor.toShortString(way.color()) + "}");
        }
        host.questionFacts.offerCosts(symbols);
        host.questionFacts.offerSubject(card);
        String choice = askAbility(labels);
        return DecisionGate.PASS.equals(choice) ? null : byId.get(choice);
    }

    private String askAbility(LinkedHashMap<String, String> labels) throws InterruptedException {
        return host.gate().ask(actedForSeat, authorisedSeat, "chooseManaAbility", new ArrayList<>(labels.keySet()),
                pending -> host.publishDecision(pending, labels));
    }

    /**
     * Which of this card's abilities — asked, never guessed.
     *
     * Reached only when more than one of one permanent's abilities
     * could pay (Forge's `isManaAbilityFor`); a single one is used
     * without asking. Pass cancels, because
     * a player who taps the wrong permanent should be able to back
     * out rather than being forced to spend it.
     */
    private SpellAbility chooseAbility(Card card, List<SpellAbility> usable, SpellAbility paidFor)
            throws InterruptedException {
        LinkedHashMap<String, SpellAbility> byId = new LinkedHashMap<>();
        LinkedHashMap<String, String> labels = new LinkedHashMap<>();
        for (SpellAbility ability : usable) {
            String id = "mana:ability:" + byId.size() + ":" + CardNames.choiceId(card);
            byId.put(id, ability);
            labels.put(id, abilityLabel(card, ability));
        }
        host.questionFacts.offerSubject(paidFor);
        host.questionFacts.dressPayment(paidFor);
        String choice = askAbility(labels);
        return DecisionGate.PASS.equals(choice) ? null : byId.get(choice);
    }

    // --- Taking back one permanent tapped for this payment ---------

    /**
     * The owner's choice: one permanent tapped for this
     * payment: the ability used, every mana it made, the mana of it that paid
     * this cost, and how that changed the cost (Forge's unpaid symbols after
     * less before; what X was paid with). Taking it back is that change, the
     * other way round, and Forge's own undo of the ability.
     */
    static final class Tapped {
        final Card card;
        final SpellAbility ability;
        final List<forge.game.mana.Mana> made;
        final List<forge.game.mana.Mana> paid = new ArrayList<>();
        final java.util.Map<forge.card.mana.ManaCostShard, Integer> change = new java.util.HashMap<>();
        final java.util.Map<String, Integer> xChange = new java.util.HashMap<>();
        final boolean undoable;
        /** Its Payments step (0: it paid nothing this cost could use). */
        int step;

        Tapped(Card card, SpellAbility ability, List<forge.game.mana.Mana> made, boolean undoable) {
            this.card = card;
            this.ability = ability;
            this.made = made;
            this.undoable = undoable;
        }
    }

    /** The reasons a tapped permanent can't be taken back: plain words, at the card. */
    static final String NOT_UNDOABLE = "Its mana can't be taken back: tapping it did more than make mana.";
    static final String PAID_WITH_MANA = "Its mana can't be taken back: it was paid for with other mana.";
    static final String MANA_USED = "Its mana can't be taken back: some of it was already used.";
    static final String PART_FINISHED = "Its mana can't be taken back: other mana finished the part it paid.";
    static final String X_COUNTED = "Its mana can't be taken back: this spell counts the colors spent on X.";
    static final String TAPPED_BEFORE = "It was tapped before you started paying for this.";

    /** "It was tapped for convoke. Cancel to start over." (improvise, waterbend the same). */
    static String tappedFor(String how) {
        return "It was tapped for " + how + ". Cancel to start over.";
    }

    /**
     * Why [one] can't be taken back now, or null when it can.
     * Forge's facts only: its undo (CR 733's reversible mana abilities), the
     * mana it made still in the pool or in this payment, the cost's symbols.
     */
    static String whyNotBack(Tapped one, ManaCostBeingPaid toPay, SpellAbility paidFor) {
        // Forge undoes a pain land's mana as any other (ManaEffect marks it
        // undoable) but not its damage: whatever else the ability did
        // (a SubAbility) can't be taken back, so neither can its mana.
        if (!one.undoable || !one.ability.isUndoable() || one.ability.getSubAbility() != null) {
            return NOT_UNDOABLE;
        }
        if (!one.ability.getPayingMana().isEmpty()) {
            return PAID_WITH_MANA;
        }
        Player owner = one.ability.getActivatingPlayer();
        for (forge.game.mana.Mana mana : one.made) {
            boolean inPayment = contains(one.paid, mana) && contains(paidFor.getPayingMana(), mana);
            if (!inPayment && !inPool(owner, mana)) {
                return MANA_USED;
            }
        }
        for (java.util.Map.Entry<forge.card.mana.ManaCostShard, Integer> e : one.change.entrySet()) {
            // A symbol this mana left behind (the {1} of a {2/R} paid with
            // green) must still be unpaid to be taken away again.
            if (e.getValue() > 0 && toPay.getUnpaidShards(e.getKey()) < e.getValue()) {
                return PART_FINISHED;
            }
        }
        if (!one.xChange.isEmpty() && countsXColors(toPay, paidFor)) {
            return X_COUNTED;
        }
        return null;
    }

    /**
     * X paid by color matters only where the cost says which
     * color X takes (a colored X) or the card counts it (xColorPaid): there
     * Forge keeps a count a take-back can't give back.
     */
    private static boolean countsXColors(ManaCostBeingPaid toPay, SpellAbility paidFor) {
        for (forge.card.mana.ManaCostShard shard : toPay.getDistinctShards()) {
            if (shard == forge.card.mana.ManaCostShard.COLORED_X) {
                return true;
            }
        }
        Card host = paidFor == null ? null : paidFor.getHostCard();
        if (host == null) {
            return false;
        }
        for (String value : host.getSVars().values()) {
            if (value != null && value.contains("xColorPaid")) {
                return true;
            }
        }
        return false;
    }

    /**
     * The player's other tapped permanents: tapped for convoke
     * (or improvise, waterbend) for this, or before this payment began.
     */
    private void tappedBefore(List<Tapped> tapped, SpellAbility paidFor, java.util.Map<String, String> why) {
        java.util.Map<Integer, String> convoked = host.questionFacts.convoked(paidFor);
        for (Card card : player.getCardsIn(ZoneType.Battlefield)) {
            if (!card.isTapped() || tapped.stream().anyMatch(one -> one.card == card)) {
                continue;
            }
            String how = convoked.get(card.getId());
            why.put("card:" + card.getId(), how != null ? tappedFor(how) : TAPPED_BEFORE);
        }
    }

    /**
     * Take [one] back: its mana out of this payment and back
     * where it was made, Forge's own undo of the ability (the mana leaves the
     * pool, the permanent untaps: SpellAbility.undo, as Forge's refund does
     * for a cancelled spell), and the cost's symbols as they were before it.
     * True when it was taken back; false, with nothing changed, when Forge's
     * undo said no.
     */
    private boolean takeBack(Tapped one, ManaCostBeingPaid toPay, SpellAbility paidFor, Payments.Payment payment) {
        forge.game.mana.ManaPool pool = player.getManaPool();
        paidFor.getPayingMana().removeIf(mana -> contains(one.paid, mana));
        pool.addMana(one.paid);
        if (!one.ability.undo()) {
            pool.removeMana(one.paid);
            paidFor.getPayingMana().addAll(one.paid);
            return false;
        }
        paidFor.getPayingManaAbilities().removeIf(ability -> ability == one.ability);
        player.getGame().getStack().clearUndoStack(one.ability);
        undoChange(toPay, one);
        player.getGame().fireEvent(new forge.game.event.GameEventZone(ZoneType.Battlefield, player,
                forge.game.event.EventValueChangeType.ComplexUpdate, null));
        if (one.step > 0) {
            host.takenBack(actedForSeat, payment, paidFor, toPay.toString(), one.step);
        }
        return true;
    }

    /** The cost's symbols, and X's colors, as they were before [one] paid. */
    static void undoChange(ManaCostBeingPaid toPay, Tapped one) {
        one.change.forEach((shard, n) -> {
            if (n < 0) {
                toPay.increaseShard(shard, -n);
            } else if (n > 0) {
                toPay.decreaseShard(shard, n);
            }
        });
        java.util.Map<String, Integer> x = toPay.getXManaCostPaidByColor();
        if (x != null) {
            one.xChange.forEach((colour, n) -> {
                x.merge(colour, -n, Integer::sum);
                if (x.getOrDefault(colour, 0) <= 0) {
                    x.remove(colour);
                }
            });
        }
    }

    /** Forge's unpaid symbols, counted. */
    static java.util.Map<forge.card.mana.ManaCostShard, Integer> unpaid(ManaCostBeingPaid toPay) {
        java.util.Map<forge.card.mana.ManaCostShard, Integer> out = new java.util.HashMap<>();
        for (forge.card.mana.ManaCostShard shard : toPay.getUnpaidShards()) {
            out.merge(shard, 1, Integer::sum);
        }
        return out;
    }

    /** What X has been paid with so far, by color (a copy). */
    static java.util.Map<String, Integer> xPaid(ManaCostBeingPaid toPay) {
        java.util.Map<String, Integer> x = toPay.getXManaCostPaidByColor();
        return x == null ? new java.util.HashMap<>() : new java.util.HashMap<>(x);
    }

    /** After less before, by key; keys that did not change are left out. */
    static <K> java.util.Map<K, Integer> difference(java.util.Map<K, Integer> before, java.util.Map<K, Integer> after) {
        java.util.Map<K, Integer> out = new java.util.HashMap<>();
        java.util.Set<K> keys = new java.util.HashSet<>(before.keySet());
        keys.addAll(after.keySet());
        for (K key : keys) {
            int d = after.getOrDefault(key, 0) - before.getOrDefault(key, 0);
            if (d != 0) {
                out.put(key, d);
            }
        }
        return out;
    }

    /** By identity: two mana of one color are equal objects to Forge's lists. */
    private static boolean contains(java.util.Collection<forge.game.mana.Mana> list, forge.game.mana.Mana mana) {
        for (forge.game.mana.Mana each : list) {
            if (each == mana) {
                return true;
            }
        }
        return false;
    }

    private static boolean inPool(Player owner, forge.game.mana.Mana mana) {
        if (owner == null) {
            return false;
        }
        for (forge.game.mana.Mana each : owner.getManaPool()) {
            if (each == mana) {
                return true;
            }
        }
        return false;
    }
}
