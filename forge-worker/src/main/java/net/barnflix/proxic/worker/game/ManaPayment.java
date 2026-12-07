package net.barnflix.proxic.worker.game;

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

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;

/**
 * Paying for something, one permanent at a time — PHASE_06 §6.91,
 * §6.105, §6.189.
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
final class ManaPayment {

    /**
     * §6.189 — the loop guard, and it is not decoration.
     *
     * Forge's 999-iteration safety valve is AI-only, so a
     * human-shaped controller that fails to make progress is
     * re-offered the same thing for ever: full CPU, no exception,
     * no log line. Phase 0A measured 679,963 identical attempts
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

    ManaPayment(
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
    boolean pay(ManaCostBeingPaid toPay, SpellAbility paidFor) throws InterruptedException {
        return pay(toPay, paidFor, false);
    }

    /** The life id: "pay 2 life" for one Phyrexian symbol. */
    private static final String PHYREXIAN = "mana:life:phyrexian";

    /** Floating mana of one kind: "mana:pool:C". */
    private static final String POOL = "mana:pool:";

    /** The pool's kinds of mana, as ManaAtom codes, and the letters players read. */
    private static final byte[] POOL_KINDS = ManaAtom.MANATYPES;
    private static final String POOL_LETTERS = "WUBRGC";

    boolean pay(ManaCostBeingPaid toPay, SpellAbility paidFor, boolean effect) throws InterruptedException {
        return pay(toPay, paidFor, effect, null);
    }

    /**
     * The same, saying what the mana is FOR when Forge does -- "Echo for
     * Goblin War Buggy: pay it, or pass and Goblin War Buggy is sacrificed."
     * (MatchController#payCostToPreventEffect). Without it
     * a payment no spell was cast for read as bare "tap something for
     * mana" (found proving Phase 8's payCostToPreventEffect).
     */
    boolean pay(ManaCostBeingPaid toPay, SpellAbility paidFor, boolean effect, String prompt)
            throws InterruptedException {
        String lastRemaining = toPay.toString();
        int stalled = 0;
        // P6-AN, Dismember: a Phyrexian symbol may be paid with 2 life
        // instead of its colour -- a port of Forge's own human input,
        // where clicking your life total does it. The life is LOST only
        // when the whole cost is paid (Forge's done()), so cancelling
        // halfway costs nothing.
        int lifeToLose = 0;
        // Spec 0062 -- each step's mana, told to every seat as it is paid.
        Payments.Payment payment = host.payments().open(paidFor, toPay.toString(), false);

        while (!toPay.isPaid()) {
            LinkedHashMap<String, Card> sources = usableSources(toPay, paidFor);
            LinkedHashMap<String, Byte> floating = usableFloating(toPay, paidFor);
            boolean lifeForMana = toPay.containsPhyrexianMana()
                    && player.canPayLife(lifeToLose + 2, effect, paidFor);
            if (sources.isEmpty() && floating.isEmpty() && !lifeForMana) {
                // Nothing left that could pay. Not an error: it is
                // how "you cannot afford this" ends.
                return false;
            }

            LinkedHashMap<String, String> labels = new LinkedHashMap<>();
            // Floating mana first: it is already made, and it empties at the
            // end of the step whether it is spent or not.
            // Phase 9 Amendment 13 (item 9, owner-approved words): what is
            // still due is shown on the card (sent as its own field), so the
            // buttons say only what each one does.
            floating.forEach((id, kind) -> labels.put(id, "Use {" + id.substring(POOL.length())
                    + "} you already made (" + PlainWords.number(player.getManaPool().getAmountOfColor(kind)) + " left)"));
            sources.forEach((id, card) -> labels.put(id, card.getName()));
            if (lifeForMana) {
                labels.put(PHYREXIAN, "Pay 2 life instead (you have " + (player.getLife() - lifeToLose) + ")");
            }

            host.offerSubject(paidFor);
            offerPurpose(paidFor);
            host.offerOwing(toPay.toString());
            String choice =
                    host.gate().ask(
                            actedForSeat,
                            authorisedSeat,
                            "applyManaToCost",
                            new ArrayList<>(labels.keySet()),
                            false,
                            prompt == null || prompt.isBlank() ? null : prompt,
                            pending -> host.publishDecision(pending, labels));

            if (DecisionGate.PASS.equals(choice)) {
                return false;
            }
            if (floating.containsKey(choice)) {
                // Forge's own "click the mana pool" (InputPayMana.useManaFromPool).
                List<String> before = Payments.shards(toPay);
                if (player.getManaPool().tryPayCostWithColor(
                        floating.get(choice), paidFor, toPay, paidFor.getPayingMana())) {
                    tell(payment, paidFor, toPay, List.of(new Payments.Mana(
                            Payments.colour(floating.get(choice)),
                            Payments.shardPaid(before, Payments.shards(toPay)), "pool")));
                }
                String nowRemaining = toPay.toString();
                stalled = nowRemaining.equals(lastRemaining) ? stalled + 1 : 0;
                lastRemaining = nowRemaining;
                continue;
            }
            if (PHYREXIAN.equals(choice)) {
                List<String> before = Payments.shards(toPay);
                if (toPay.payPhyrexian()) {
                    paidFor.setSpendPhyrexianMana(true);
                    lifeToLose += 2;
                    lastRemaining = toPay.toString();
                    stalled = 0;
                    // The ball leaves the life total, in the symbol's colour.
                    String shard = Payments.shardPaid(before, Payments.shards(toPay));
                    tell(payment, paidFor, toPay, List.of(new Payments.Mana(
                            Payments.colourOfShard(shard), shard, "life")));
                }
                continue;
            }
            Card tapped = sources.get(choice);
            if (tapped == null) {
                return false;
            }
            if (!activate(tapped, toPay, paidFor, payment)) {
                // The player declined which ability, or Forge would
                // not activate the one chosen. Their choice, and it
                // waited for them: NOT a stall. Counting it as one
                // ended a match after a player said "never mind" to
                // Aether Hub's ability choice eight times -- the guard
                // treating a person as a runaway loop.
                continue;
            }

            // §6.189 — an ability really activated: did it change anything?
            String nowRemaining = toPay.toString();
            stalled = nowRemaining.equals(lastRemaining) ? stalled + 1 : 0;
            lastRemaining = nowRemaining;
            if (stalled >= MAX_STALLED_ROUNDS) {
                host.failRunaway(
                        "mana payment made no progress in " + MAX_STALLED_ROUNDS
                                + " choices; still owing " + nowRemaining);
                throw new IllegalStateException("mana payment is not progressing");
            }
        }
        if (lifeToLose > 0) {
            player.payLife(lifeToLose, paidFor, effect);
        }
        return true;
    }

    /**
     * Every permanent that could pay some part of what is left.
     *
     * FORGE decides "could pay": `isManaAbilityFor` against the
     * colours the remaining cost can accept. Nothing here reasons
     * about lands, colours or types, which is §6.50 — an adapter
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
        for (Card card : player.getCardsIn(ZoneType.Battlefield)) {
            for (SpellAbility ability : manaAbilitiesOf(card)) {
                if (ability.isManaAbilityFor(paidFor, canUse)) {
                    // §6.46 — typed, because a card id and a
                    // player id share a number space.
                    sources.put("mana:card:" + card.getId(), card);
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
     * then cancelled itself once every permanent was tapped (2026-10-22).
     * Forge's own human input spends it when the player clicks the pool;
     * this is that click, offered. Forge decides whether the mana may pay
     * (restrictions, `isAnyPartPayableWith`), as for permanents.
     */
    private LinkedHashMap<String, Byte> usableFloating(ManaCostBeingPaid toPay, SpellAbility paidFor) {
        LinkedHashMap<String, Byte> out = new LinkedHashMap<>();
        forge.game.mana.ManaPool pool = player.getManaPool();
        for (int i = 0; i < POOL_KINDS.length; i++) {
            byte kind = POOL_KINDS[i];
            if (pool.getAmountOfColor(kind) > 0 && toPay.isAnyPartPayableWith(kind, pool)) {
                out.put(POOL + POOL_LETTERS.charAt(i), kind);
            }
        }
        return out;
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
            return !ability.canPlay(true);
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
     * thread, and there is no UI thread here. True when an ability was really activated; false
     * when nothing was.
     */
    private boolean activate(Card card, ManaCostBeingPaid toPay, SpellAbility paidFor, Payments.Payment payment)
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
            return false;
        }

        SpellAbility chosen = usable.size() == 1 ? usable.get(0) : chooseAbility(card, usable, paidFor);
        if (chosen == null) {
            return false;
        }

        // Which colours this ability may produce for this payment.
        // Forge reads this when the ability can make more than one.
        int producible = 0;
        ColorSet wanted = ColorSet.fromMask(needed == 0 ? canUse : needed);
        for (byte color : ManaAtom.MANATYPES) {
            if (chosen.canProduce(MagicColor.toShortString(color)) && wanted.hasAnyColor(color)) {
                producible |= color;
            }
        }
        chosen.setManaExpressChoice(ColorSet.fromMask(producible));

        if (!PlaySpellAbility.playSpellAbility(controller, player, chosen)) {
            return false;
        }

        List<AbilityManaPart> parts = chosen.getAllManaParts();
        for (AbilityManaPart part : parts) {
            if (!part.meetsManaRestrictions(paidFor)) {
                // Produced, but not usable for THIS. It stays in
                // the pool, which is what Forge does too.
                return true;
            }
        }
        tell(payment, paidFor, toPay, payFromAbility(paidFor, toPay, chosen, "card:" + card.getId()));
        return true;
    }

    /**
     * Spec 0062 -- Forge's ManaPool.payManaFromAbility, step for step (the
     * same calls in the same order: the ability is recorded as paying, each
     * mana it just made that may pay is offered to the cost), reading the
     * unpaid symbols around each one mana: so what EACH mana paid is
     * Forge's own answer ({G} paid a generic, {B} the {B}), not a guess
     * afterwards. Only public Forge API, no reflection; on a Forge update
     * compare it with Forge's method (VEND-005's before/after report). The
     * Lab's check-mana-balls fails on a symbol paid wrongly.
     */
    private List<Payments.Mana> payFromAbility(
            SpellAbility paidFor, ManaCostBeingPaid toPay, SpellAbility chosen, String from) {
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
                    paid.add(new Payments.Mana(Payments.colour(mana.getColor()),
                            Payments.shardPaid(before, Payments.shards(toPay)), from));
                }
            }
        }
        return paid;
    }

    /**
     * Spec 0062 -- one step paid, recorded: every seat is told it on the
     * next snapshot, which follows at once -- the next payment question's,
     * or, after the last mana, the one with the spell on the stack (the
     * page keeps the card in place until that last ball lands). Not a
     * snapshot of its own: a board "being cast, nothing on the stack" after
     * the last mana would be a state the game never stops in, and the Lab
     * reads "stack empty" as "done".
     */
    private void tell(Payments.Payment payment, SpellAbility paidFor, ManaCostBeingPaid toPay,
            List<Payments.Mana> mana) {
        if (mana.isEmpty()) {
            return;
        }
        host.paid(actedForSeat, payment, paidFor, toPay.toString(), mana);
    }

    /**
     * Spec 0061, item 5 -- paying for an activated ability: what it is for
     * ("Pay {R} to cycle Forgotten Cave"), read off Forge's ability (its
     * keyword, its words). Spells and triggers keep their windows as they were.
     */
    private void offerPurpose(SpellAbility paidFor) {
        if (paidFor == null || paidFor.isSpell() || paidFor.isTrigger() || paidFor.getHostCard() == null) {
            return;
        }
        Card card = paidFor.getHostCard();
        String way = paidFor.isCycling() ? "cycling" : paidFor.isEquip() ? "equip" : "other";
        String effect = PlainWords.effectWords(
                paidFor.getParamOrDefault("SpellDescription", String.valueOf(paidFor.getDescription())),
                card.getName());
        // Spec 0113 (W1-333) -- a face-down card has no name to say: "the face-down creature".
        String name = card.isFaceDown() || card.getName().isBlank() ? "the face-down creature" : card.getName();
        String[] words = PlainWords.payFor(way, name, effect);
        host.offerPurpose(words[0], words[1]);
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
            String id = "mana:ability:" + byId.size() + ":card:" + card.getId();
            byId.put(id, ability);
            labels.put(id, card.getName() + " · " + ability);
        }
        host.offerSubject(paidFor);
        String choice =
                host.gate().ask(
                        actedForSeat,
                        authorisedSeat,
                        "chooseManaAbility",
                        new ArrayList<>(byId.keySet()),
                        pending -> host.publishDecision(pending, labels));
        return DecisionGate.PASS.equals(choice) ? null : byId.get(choice);
    }
}
