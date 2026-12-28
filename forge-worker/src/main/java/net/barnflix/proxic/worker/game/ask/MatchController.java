package net.barnflix.proxic.worker.game.ask;

import forge.LobbyPlayer;
import forge.game.Game;
import forge.game.player.Player;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.run.DecisionGate;
import net.barnflix.proxic.worker.game.run.GameHost;
import net.barnflix.proxic.worker.game.run.PriorityStops;
import net.barnflix.proxic.worker.game.run.StackRests;
import net.barnflix.proxic.worker.game.combat.CombatChoices;
import net.barnflix.proxic.worker.game.lab.Timing;
import net.barnflix.proxic.worker.game.pay.CostPicks;
import net.barnflix.proxic.worker.game.pay.ManaPayment;
import net.barnflix.proxic.worker.game.pay.MatchCostDecision;
import net.barnflix.proxic.worker.game.pay.NumberCosts;
import net.barnflix.proxic.worker.game.pay.OneMove;
import net.barnflix.proxic.worker.game.pay.PayingFor;
import net.barnflix.proxic.worker.game.pay.Payments;
import net.barnflix.proxic.worker.game.report.ActionReports;
import net.barnflix.proxic.worker.game.report.Causes;
import net.barnflix.proxic.worker.game.report.Copies;
import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.view.LibraryTops;
import net.barnflix.proxic.worker.game.view.PileUses;
import net.barnflix.proxic.worker.game.view.Stickers;
import net.barnflix.proxic.worker.game.view.ViewerSnapshot;

import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * One seat's decisions — PHASE_06 §6.20, §6.105.
 *
 * Every decision Forge asks of this seat goes to the player through
 * the gate (host.gate().ask) and the page; nothing here chooses for
 * them. The first priority window marks the match RUNNING
 * (host.markRunning, in chooseSpellAbilityToPlay), §6.17's "Forge is
 * alive and authoritative; viewer state exists and gameplay input may
 * occur". Forge ends the game and says who lost (§6.149).
 *
 * EVERYTHING ELSE INHERITS THE LOUD FAILURE from the generated
 * base, and that is the design rather than an omission. §6.105
 * requires an unsupported required decision to be visible; a
 * controller that guessed would produce a game that looks fine and
 * is subtly not Magic, which is the class of defect the old
 * project shipped.
 */
public final class MatchController extends GeneratedControllerBase {
    /**
     * Far more than a real game needs, far less than forever.
     *
     * §6.191 measured ~240 priority windows in a twelve-turn game.
     * A deck-out game is ~60 turns, so a few thousand is generous;
     * 50,000 means something is wrong rather than long.
     */
    private static final int MAX_PRIORITY_WINDOWS = 50_000;

    private final GameHost host;
    private final AtomicInteger priorityWindows = new AtomicInteger();

    /** §6.189 — what was tried at the current state and achieved nothing. */
    private final java.util.Set<String> declined = new java.util.HashSet<>();

    private String lastSignature = "";
    private String lastOffered;
    /** Spec 0243 -- the ability the player last began. */
    private SpellAbility lastBegun;
    /** The gate's count of player "no"s when lastOffered was chosen. */
    private long passesWhenOffered;

    /** §6.38 — the Forge player this controller decides for. */
    private final int actedForSeat;

    /** §6.38 — the seat whose human is allowed to answer. */
    private final int authorisedSeat;

    public MatchController(Game game, Player player, LobbyPlayer lobbyPlayer, GameHost host,
                           int actedForSeat, int authorisedSeat) {
        super(game, player, lobbyPlayer);
        this.host = host;
        this.actedForSeat = actedForSeat;
        this.authorisedSeat = authorisedSeat;
    }

    // ---- pregame ------------------------------------------------------

    /**
     * Keep this hand, or mulligan — §6.105, FORGE-RULE.
     *
     * The first decision of every game, and it used to answer
     * itself: this method returned `true` unconditionally, so both
     * players kept whatever they were dealt and neither was ever
     * asked. A one-land hand was kept. A seven-land hand was kept.
     *
     * It is worth saying how that survived so long. The survey
     * measures decisions the adapter does NOT implement, because
     * an unimplemented one records itself and throws. A method
     * implemented as "return a sensible default" is invisible to
     * it — nothing throws, nothing is recorded, and the run looks
     * clean. The Phase 6 acceptance audit found this by reading,
     * not by measuring.
     *
     * Keeping is the answer when nobody can be asked, because a
     * mulligan taken on a player's behalf cannot be given back.
     */
    @Override
    public boolean mulliganKeepHand(Player firstPlayer, int alreadyPutBack) {
        // BOTH ARGUMENTS ARE MISLEADINGLY NAMED IN FORGE, and the
        // call site in MulliganService settles it:
        //
        //   mulliganKeepHand(firstPlayer, mulligan.tuckCardsDuringMulligan())
        //
        // The first is whoever goes FIRST, not whoever is
        // mulliganing. The second is how many cards were already
        // put back to produce the hand being looked at -- London
        // tucks during the redraw (LondonMulligan.mulliganDraw),
        // not on keep. An earlier version of this label read
        // "Keep, and put 1 card back" and had it backwards.
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        labels.put("mulligan:keep", "Keep this hand");
        labels.put("mulligan:again", "Mulligan");

        try {
            String choice =
                    host.gate().ask(
                            actedForSeat,
                            authorisedSeat,
                            "mulliganKeepHand",
                            new java.util.ArrayList<>(labels.keySet()),
                            // Mandatory: there is no third answer.
                            true,
                            // Spec 0113 (W1-178) -- "Keep this hand of 7 cards, or mulligan?"
                            keepWords(player.getCardsIn(forge.game.zone.ZoneType.Hand).size()),
                            pending -> host.publishDecision(pending, labels));
            return !"mulligan:again".equals(choice);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return true;
        }
    }

    /**
     * Which cards go back — the London mulligan.
     *
     * You draw seven however many times you mulligan, and put that
     * many back. WHICH ones is the whole of the modern mulligan,
     * and this was a loud stub: asking the question above without
     * implementing this would have turned "always keeps" into
     * "fails the match the moment anybody mulligans".
     *
     * One at a time, like every other several-of-something in this
     * adapter.
     */
    @Override
    public forge.game.card.CardCollectionView tuckCardsViaMulligan(
            forge.game.card.CardCollectionView hand, int cardsToReturn) {
        forge.game.card.CardCollection back = new forge.game.card.CardCollection();
        if (hand == null || cardsToReturn <= 0) {
            return back;
        }
        java.util.List<forge.game.card.Card> remaining = new java.util.ArrayList<>();
        hand.forEach(remaining::add);

        while (back.size() < cardsToReturn && !remaining.isEmpty()) {
            java.util.LinkedHashMap<String, forge.game.card.Card> byId =
                    new java.util.LinkedHashMap<>();
            java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
            for (forge.game.card.Card card : remaining) {
                // §6.46 — typed, like every other object id.
                String id = "tuck:card:" + card.getId();
                byId.put(id, card);
                labels.put(id, card.getName());
            }

            forge.game.card.Card picked;
            try {
                String choice =
                        host.gate().ask(
                                actedForSeat,
                                authorisedSeat,
                                "tuckCardsViaMulligan",
                                new java.util.ArrayList<>(byId.keySet()),
                                true,
                                // Spec 0113 (W1-179) -- it goes to the bottom (London mulligan).
                                tuckWords(cardsToReturn - back.size()),
                                pending -> host.publishDecision(pending, labels));
                picked = byId.get(choice);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                picked = null;
            }

            if (picked == null) {
                // Mandatory and unanswerable. The hand has to end
                // up the right size or the game cannot continue,
                // so the first remaining card goes back.
                picked = remaining.get(0);
            }
            remaining.remove(picked);
            back.add(picked);
        }
        return back;
    }

    /**
     * Begin the game with it on the battlefield — §6.68, P6-AC.
     *
     * Leyline of the Void, Gemstone Caverns, Chancellor of the
     * Annex: "if this is in your opening hand, you MAY...". Forge
     * gathers every such effect in the hand and asks the player which
     * to use AND IN WHAT ORDER (rule 103.5); then it performs them
     * itself, without the stack -- the card is not cast.
     *
     * A port of Forge's human path, asked one card at a time as every
     * multi-pick here is: each question offers the cards not yet
     * chosen, and a pass means "no more". Choosing none is a legal
     * answer to a "may", so the first question can be passed too.
     *
     * This was a loud stub, so any deck with a Leyline stopped the
     * match before turn one.
     */
    @Override
    public java.util.List<SpellAbility> chooseSaToActivateFromOpeningHand(
            java.util.List<SpellAbility> usable) {
        java.util.List<SpellAbility> chosen = new java.util.ArrayList<>();
        java.util.List<SpellAbility> remaining = new java.util.ArrayList<>(usable);
        while (!remaining.isEmpty()) {
            java.util.LinkedHashMap<String, SpellAbility> byId = new java.util.LinkedHashMap<>();
            java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
            for (SpellAbility sa : remaining) {
                // §6.46 — typed. One effect per card, as Forge's own
                // chooser assumes (it maps each card to its first).
                String id = "opening:card:" + sa.getHostCard().getId();
                if (byId.containsKey(id)) {
                    continue;
                }
                byId.put(id, sa);
                labels.put(id, sa.getHostCard().getName() + " · "
                        + PlainWords.named(String.valueOf(sa.getDescription()), sa.getHostCard().getName()));
            }
            String prompt = chosen.isEmpty()
                    ? "Begin the game with any of these on the battlefield? Choose them in the order they happen."
                    : "Any more? " + PlainWords.capitalNumber(chosen.size()) + " chosen so far.";
            String choice;
            try {
                choice = host.gate().ask(
                        actedForSeat, authorisedSeat, "chooseSaToActivateFromOpeningHand",
                        new java.util.ArrayList<>(byId.keySet()), false, prompt,
                        pending -> host.publishDecision(pending, labels));
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                break;
            }
            SpellAbility picked = byId.get(choice);
            if (picked == null) {
                break;
            }
            chosen.add(picked);
            remaining.removeIf(sa -> sa.getHostCard() == picked.getHostCard());
        }
        return chosen;
    }

    /**
     * Play first, or draw first — §6.105, FORGE-RULE.
     *
     * Won the die roll, and the choice that follows it is a real
     * one: on the play you are a turn ahead, on the draw you are a
     * card ahead. This returned `player` unconditionally, so every
     * game in this project so far has been on the play for
     * whoever Forge asked, without anybody choosing it.
     *
     * Two seats is the Open Format case and gets the question
     * Forge's own client asks — play or draw. More than two is
     * representable (FMT-005) and gets the general one: which
     * player starts.
     */
    @Override
    public Player chooseStartingPlayer(boolean isFirstGame) {
        java.util.List<Player> players = new java.util.ArrayList<>();
        player.getGame().getPlayersInTurnOrder().forEach(players::add);
        if (players.size() <= 1) {
            return player;
        }

        String why = isFirstGame
                ? "You won the die roll."
                : "You lost the last game.";

        if (players.size() == 2) {
            Player opponent = player.getOpponents().get(0);
            java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
            labels.put("start:play", "Play first");
            labels.put("start:draw", "Draw first");
            try {
                String choice =
                        host.gate().ask(
                                actedForSeat,
                                authorisedSeat,
                                "chooseStartingPlayer",
                                new java.util.ArrayList<>(labels.keySet()),
                                true,
                                // Spec 0221 (Decision 95 S6) -- the window's title asks it now.
                                why,
                                pending -> host.publishDecision(pending, labels));
                return "start:draw".equals(choice) ? opponent : player;
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return player;
            }
        }

        java.util.LinkedHashMap<String, Player> byId = new java.util.LinkedHashMap<>();
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        for (Player candidate : players) {
            String id = "start:player:" + candidate.getId();
            byId.put(id, candidate);
            labels.put(id, String.valueOf(candidate));
        }
        try {
            String choice =
                    host.gate().ask(
                            actedForSeat,
                            authorisedSeat,
                            "chooseStartingPlayer",
                            new java.util.ArrayList<>(byId.keySet()),
                            true,
                            why + " Who starts this game?",
                            pending -> host.publishDecision(pending, labels));
            Player chosen = byId.get(choice);
            return chosen == null ? player : chosen;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return player;
        }
    }

    @Override
    public List<forge.item.PaperCard> sideboard(
            forge.deck.Deck deck, forge.game.GameType gameType, String message) {
        // Sideboarding between games: a match is one game, and a
        // sideboard is never swapped (spec 0215, Decision 90 R5).
        return null;
    }

    // ---- the priority loop ---------------------------------------------

    /**
     * §7.61 B8 -- can [payer] pay for [sa] right now? FORGE's check: its
     * mana solver (ComputerUtilMana, in forge-ai, the module added for
     * this alone -- owner decision 2026-10-21) in test mode, which taps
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
     * Spec 0236 (E9) -- payable once K'rrik pays some of its {B} with 2 life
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
     * proving Huddle Up, 2026-10-23).
     */
    private static final ThreadLocal<Boolean> CHECKING = ThreadLocal.withInitial(() -> false);

    /**
     * Spec 0058, item 2 -- what a card in [player]'s hand would cost to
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
        // costs convoke/improvise/delve, 2026-11-07). And not for costs paid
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
            // Spec 0113 (W1-220) -- "Costs {1} less (Goblin Electromancer and Baral)".
            out.addProperty("why", costWhyWords(change, by));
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
     * a spell's cost. Why: to NAME the cards changing a cost (spec 0058,
     * item 2) by Forge's own test rather than a rival one. If Forge
     * renames or changes it, this is null and the words say the change
     * without names ("Costs {1} less") -- nothing else depends on it.
     * Covered by scripts/check-costs.py's "warchief" scenario (the names)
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

    /** Spec 0058, item 2 -- the cards whose cost changes Forge applies to [sa], in table order. */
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
                        String name = ViewerSnapshot.nameFor(source, player.getView());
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

    /** Spec 0236 -- an activated ability of this permanent names somebody besides its controller ("Activator$ Player"). */
    private static boolean forOthers(forge.game.card.Card card) {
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
     * Spec 0264 item 1 -- asked of the face-down card in exile, a foretold Saw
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

    @Override
    public List<SpellAbility> chooseSpellAbilityToPlay() {
        // THE RUNNING MILESTONE. Reaching this means the game is
        // constructed, started, past mulligans and asking a player
        // what they want to do — which is as alive as a game gets.
        //
        // Signalled on the FIRST window only. §6.191 measured ~240
        // of these in a twelve-turn game, so anything done here
        // unconditionally is done 240 times.
        if (priorityWindows.incrementAndGet() == 1) {
            host.markRunning();
        }
        // §6.189 — THE WORKER'S OWN LOOP GUARD.
        //
        // Phase 0A added that section because Forge's safety valve
        // is AI-only: PhaseHandler's priority loop ends with
        //
        //     } while (loopCount < 999 || !pPlayerPriority.getController().isAI());
        //
        // so for a non-AI controller the condition is permanently
        // true. A controller that never makes progress spins at
        // full CPU with no error and no log line. This match had
        // exactly that, for four minutes, stuck on turn 1.
        if (priorityWindows.get() > MAX_PRIORITY_WINDOWS) {
            host.failRunaway(
                    player.getName() + " was offered priority "
                            + priorityWindows.get() + " times; the game is not progressing");
            throw new IllegalStateException("priority loop guard tripped");
        }

        // §6.189 — AND NOT THE ONES THAT JUST FAILED.
        //
        // "The adapter must never offer an action it cannot
        // perform, and never fail to perform one it offered."
        // That cannot be done by screening for affordability:
        // Forge has no such test outside its AI --
        // CostPartMana.canPay returns true unconditionally, with
        // the comment "this should probably be checked at some
        // point" -- and writing one here would mean deciding what
        // a board can pay, which is §6.50's second rules engine
        // and would hide legal plays the moment anything reduces
        // a cost.
        //
        // So this learns from Forge instead. If the player chose
        // something and the game did not move, that action did
        // not work HERE AND NOW, and is not offered again until
        // something changes. Nothing about the rules is assumed;
        // the only claim is "we tried it and nothing happened".
        //
        // Measured: without this, a Staggershock offered on turn
        // one with no lands was chosen, targeted and cancelled
        // 50,000 times -- Forge's own loop guard is AI-only, so
        // it re-offered for ever. The counters named it exactly
        // as §6.189 predicted: chooseSpellAbilityToPlay=50000
        // against chooseTargetsFor=50000, with mana payment never
        // reached at all.
        String signature = stateSignature();
        if (!signature.equals(lastSignature)) {
            lastSignature = signature;
            declined.clear();
        } else if (lastOffered != null && host.gate().playerPasses() == passesWhenOffered) {
            // Spec 0042: only an action that went nowhere WITHOUT the
            // player backing out. Cancel on its target or its payment
            // also leaves the game unchanged, and that card stays on
            // offer: they may cast it again at once.
            declined.add(lastOffered);
            host.noteDeclinedAction();
        }
        lastOffered = null;
        // Spec 0243 -- what was begun and backed out of still holds the targets
        // it was given, and Forge counts a target already chosen as no
        // candidate (TargetRestrictions#hasCandidates): with a single creature
        // to target, the ability was "nothing it can target" after one Cancel.
        if (lastBegun != null && !onStack(lastBegun)) {
            lastBegun.clearTargets();
        }
        lastBegun = null;

        // §6.50 — THE OPTIONS COME FROM FORGE. Not from card type,
        // not from zone, not from mana cost, not from card text.
        // Whatever Forge says is playable right now is what the
        // player may do; nothing here reorders it, and the only
        // filter is Forge's own (below).
        java.util.LinkedHashMap<String, SpellAbility> byId = new java.util.LinkedHashMap<>();
        // Spec 0108, item 11 -- left out for want of a target, by ability id.
        java.util.Map<Integer, SpellAbility> noTarget = new java.util.HashMap<>();
        // Spec 0087, Amendment 1 (FMT-003) -- and the other players' cards
        // this player may use where they lie (Gonti's, Hostage Taker's card
        // in the other player's exile): Forge's own list of cards activatable
        // outside the player's zones. getAllCards() is the player's own
        // zones only, so such a card was never offered.
        java.util.List<forge.game.card.Card> cards = new java.util.ArrayList<>(player.getAllCards());
        for (forge.game.card.Card alien : player.getCardsActivatableInExternalZones(false)) {
            if (alien.getOwner() != player && PileUses.inPile(alien) && !cards.contains(alien)) {
                cards.add(alien);
            }
        }
        // Spec 0236 (IGNORE) -- and the other players' permanents, and their
        // spells on the stack (Lightning Storm), with an ability this player may activate (CR 602.2: "any player may
        // activate", "that player may sacrifice a permanent to ignore this
        // effect"). Forge's script says who may; its canPlay decides.
        for (forge.game.card.Card theirs : player.getGame().getCardsIn(java.util.List.of(
                forge.game.zone.ZoneType.Battlefield, forge.game.zone.ZoneType.Stack))) {
            if (theirs.getController() != player && forOthers(theirs) && !cards.contains(theirs)) {
                cards.add(theirs);
            }
        }
        for (forge.game.card.Card card : cards) {
            for (SpellAbility sa : card.getAllPossibleAbilities(player, true)) {
                // Owner decision 2026-10-20: do not offer what the RULES
                // forbid right now. These are the two checks Forge itself
                // makes the moment an action is chosen
                // (PlaySpellAbility.playAbility), and refuses it on: "can't be
                // cast / activated" effects -- Pithing Needle, Silence --
                // and casting timing. getAllPossibleAbilities consults
                // neither, so a Needled ability was offered, clicked,
                // and rolled back. Still Forge's answer, asked earlier.
                // COST is deliberately not screened (see describe()).
                if (!allowedNow(sa, player)) {
                    continue;
                }
                // Spec 0108, item 11 -- nor what has nothing it could target:
                // Forge's own answer (TargetRestrictions.hasCandidates), asked
                // before the click, where its casting would roll it back
                // without a word (Rebuke with nothing attacking). Charms and
                // "up to" targets stay offered (WhyNot#targetless).
                if (WhyNot.targetless(sa) != null) {
                    noTarget.put(sa.getId(), sa);
                    continue;
                }
                // §6.46 — TYPED ids, because card ids and
                // stack-instance ids share a number space and a bare
                // integer cannot say which it means. The index keeps
                // two abilities of ONE card distinct, which is
                // §6.51's invariant: an object can expose zero, one
                // or several actions.
                // The ability's own id, Forge's: one action keeps one id
                // across questions, and two never share one. A position in
                // this list did both by chance -- a card's ability from the
                // graveyard could land where its cast from hand had been
                // (a Mechanics Lab check, CI 2026-10-21).
                // (The card stays last: the board reads the object from it.)
                String key = "action:" + sa.getId() + ":" + ViewerSnapshot.choiceId(card);
                if (byId.containsKey(key)) {
                    key = "action:" + sa.getId() + "-" + byId.size() + ":" + ViewerSnapshot.choiceId(card);
                }
                byId.put(key, sa);
            }
        }

        // Whatever did not work at this exact state is dropped.
        byId.keySet().removeAll(declined);
        // Spec 0107 -- "Change split", one per blocked trampler that can
        // trample over, on the attacker's own turn at declare blockers: the
        // split is otherwise made for them at damage. Not a game action
        // (nothing goes to Forge), so it is offered beside Forge's.
        java.util.LinkedHashMap<String, forge.game.card.Card> splits = new java.util.LinkedHashMap<>();
        for (forge.game.card.Card trampler : CombatChoices.trampleSplits(player, player.getGame())) {
            splits.put(CombatChoices.SPLIT + trampler.getId(), trampler);
        }
        if (byId.isEmpty() && splits.isEmpty()) {
            // Everything Forge offered has already failed here.
            // Passing is the honest answer and ends the window.
            // Spec 0105: the pass that lets an unanswered top resolve rests first.
            if (!host.restBeforePass(actedForSeat)) {
                showTheirStack();
            }
            // Spec 0120 (G2) -- the game is paused (a player's connection
            // dropped): the pass Arena makes for this seat waits for GO.
            host.holdThePass();
            return null;
        }

        // §7.61 B8 -- which of these Forge says cannot be paid right now,
        // so the board can dim them (§7.54: dimmed, still clickable). Not a
        // filter: COST stays unscreened (see describe()), and choosing an
        // unpayable option still goes to Forge, which refuses it.
        java.util.Set<String> unpayable = new java.util.HashSet<>();
        for (java.util.Map.Entry<String, SpellAbility> option : byId.entrySet()) {
            if (!payable(option.getValue(), player)) {
                unpayable.add(option.getKey());
            }
        }
        host.offerUnpayable(unpayable);

        // Owner 2026-10-21 — what each spell costs RIGHT NOW: Forge's own
        // reckoning (the AI's, in test mode -- what payable() above
        // already relies on), so a cost reduction (Goblin Electromancer)
        // or an increase (Thalia) shows on the card before it is cast.
        // Spells only; nothing here decides anything.
        java.util.Map<String, String> costs = new java.util.HashMap<>();
        for (java.util.Map.Entry<String, SpellAbility> option : byId.entrySet()) {
            SpellAbility sa = option.getValue();
            if (!sa.isSpell() || sa.getPayCosts() == null) {
                continue;
            }
            boolean wasChecking = CHECKING.get();
            CHECKING.set(true);
            try {
                forge.game.mana.ManaCostBeingPaid now = forge.ai.ComputerUtilMana.calculateManaCost(
                        sa.getPayCosts(), sa, player, true, 0, false);
                costs.put(option.getKey(), now.toManaCost().toString());
            } catch (RuntimeException e) {
                System.err.println("proxic: cost check failed for " + sa + ": " + e);
            } finally {
                CHECKING.set(wasChecking);
            }
        }
        host.offerCosts(costs);
        // Spec 0057, item 5 -- a card in hand that can be played OR thrown
        // away for something (cycling, landcycling, channel): which option is
        // which, so the menu can make the play the main choice and mark the
        // one that discards the card.
        java.util.Map<String, com.google.gson.JsonObject> uses = usesFor(byId);
        // Spec 0258 item 20 (Decision 125) -- casting it face down (morph,
        // disguise): said as a choice, never the reminder in brackets.
        byId.forEach((id, sa) -> {
            com.google.gson.JsonObject down = faceDownUse(sa);
            if (down != null) {
                uses.put(id, down);
            }
        });
        host.offerUses(uses);

        // B7 (owner 2026-10-21) -- a card in hand with nothing offered:
        // why, read off Forge's facts, for when the player clicks it.
        java.util.Set<Integer> offeredCards = new java.util.HashSet<>();
        for (SpellAbility sa : byId.values()) {
            if (sa.getHostCard() != null) {
                offeredCards.add(sa.getHostCard().getId());
            }
        }
        java.util.Map<String, String> why = new java.util.HashMap<>();
        for (forge.game.card.Card card : player.getCardsIn(forge.game.zone.ZoneType.Hand)) {
            if (!offeredCards.contains(card.getId())) {
                why.put("card:" + card.getId(), WhyNot.play(card, player, noTarget.values()));
            }
        }
        host.offerUnavailable(why);

        // Phase 9 W-16 -- the abilities of the player's permanents that are
        // NOT offered now, each with why ("Needs 7 loyalty"), so the menu
        // can show them greyed. Words only: nothing here offers anything.
        java.util.Set<Integer> offeredAbilities = new java.util.HashSet<>();
        java.util.Set<String> offeredLabels = new java.util.HashSet<>();
        for (SpellAbility sa : byId.values()) {
            offeredAbilities.add(sa.getId());
            offeredLabels.add(describe(sa));
        }
        java.util.Map<String, java.util.List<String[]>> notNow = new java.util.LinkedHashMap<>();
        for (forge.game.card.Card card : player.getCardsIn(forge.game.zone.ZoneType.Battlefield)) {
            for (SpellAbility sa : card.getSpellAbilities()) {
                if (!sa.isActivatedAbility() || sa.isManaAbility()
                        || offeredAbilities.contains(sa.getId())) {
                    continue;
                }
                String label = describe(sa);
                if (offeredLabels.contains(label)) {
                    continue;
                }
                // Spec 0108, item 11: one left out for want of a target says so.
                String reason = noTarget.containsKey(sa.getId())
                        ? WhyNot.noTarget(WhyNot.targetless(sa)) : WhyNot.ability(sa, card, player);
                notNow.computeIfAbsent("card:" + card.getId(), k -> new java.util.ArrayList<>())
                        .add(new String[] {label, reason});
            }
        }
        // Spec 0264 item 1 -- a spell left out for want of a target (Saw It
        // Coming with nothing on the stack, in hand or foretold in exile) keeps
        // its place, greyed, with why in the card's own words ("No spell to
        // counter"), as Cryptic Command's mode does. A hand card with nothing
        // offered says why on its own (`why` above).
        for (SpellAbility sa : noTarget.values()) {
            forge.game.card.Card card = sa.getHostCard();
            if (card == null || card.getOwner() != player || !sa.isSpell()
                    || !card.isInZone(forge.game.zone.ZoneType.Exile) && !offeredCards.contains(card.getId())) {
                continue;
            }
            SpellAbility step = WhyNot.targetless(sa);
            notNow.computeIfAbsent("card:" + card.getId(), k -> new java.util.ArrayList<>())
                    .add(new String[] {describe(sa), cantChooseWhy(step.getDescription(), true)});
        }
        // Spec 0061, item 1 -- a card in hand whose ONLY options throw it away
        // (Forgotten Cave after the land drop: cycling alone): its play, greyed,
        // with why ("You've already played a land this turn"), so its menu says
        // what it can't do now. Words only, read off Forge's facts (WhyNot).
        missingPlays(byId, uses).forEach((objectId, row) ->
                notNow.computeIfAbsent(objectId, k -> new java.util.ArrayList<>()).add(0, row));
        host.offerNotNow(notNow);

        // PHASE_07 §7.53, AMENDMENT 13 -- a step this player does not stop
        // at, with nothing on the stack they could answer: passed for, as
        // MTG Arena does. Only ever a priority pass, and only with the
        // player's own settings; a seat without any is asked as before.
        if (!host.stops().shouldAsk(actedForSeat, player, player.getGame(),
                actedForSeat != authorisedSeat, byId, unpayable, !splits.isEmpty())) {
            // Not asked: nothing set for this question may ride on the next.
            host.offerUnavailable(java.util.Map.of());
            host.offerNotNow(java.util.Map.of());
            // Spec 0061, item 2 -- your own turn passed because nothing could
            // be played: its steps then move where the player can see them
            // (a short pause at each). Spec 0097, item 2: said on the act
            // button (the boards carry it, PriorityStops#passingFor), never
            // as a grey notice. Spec 0124 (Q1 "Every step"): re-checked at
            // each such point; the boards are sent whenever it changed (on,
            // a fresh reason, or gone: something to play that is not a stop).
            if (host.stops().passedTurn(actedForSeat, player, player.getGame(),
                    actedForSeat != authorisedSeat, byId, unpayable)) {
                host.publishSnapshots();
            }
            if (host.stops().pausing(actedForSeat, player, player.getGame())) {
                long paused = Timing.now();
                // Spec 0120 (G2, D10) -- held while the game is paused, then whole again.
                host.stepPause(PriorityStops.STEP_PAUSE_MS);
                // P11-D0 (test only): a deliberate wait (spec 0061), not Forge deciding.
                Timing.markAt("paced", paused, "why", "step", "dur", Timing.now() - paused);
            }
            // Spec 0105 -- the stack always shows: when this pass lets the
            // top resolve and nobody was asked about it, it rests there first
            // (StackRests), every board marking it; otherwise the other
            // player's top is shown before the pass, as before.
            if (!host.restBeforePass(actedForSeat)) {
                showTheirStack();
            }
            // Spec 0120 (G2) -- the game is paused (a player's connection
            // dropped): the pass Arena makes for this seat waits for GO.
            host.holdThePass();
            return null;
        }
        // Spec 0124 (Q1 "Every step") -- asked: something to play, so this
        // seat's turn is no longer passed for it. The boards the question
        // brings (publishDecision) say so; nothing else about it changes.
        host.stops().asked(actedForSeat);
        // Spec 0005 -- your own spell or trigger on top: the page counts down.
        host.offerResponseWindow(host.stops().responseWindow(actedForSeat, player, player.getGame(),
                actedForSeat != authorisedSeat));

        // Spec 0107 -- each "Change split" carries its fight (the page's button and window).
        java.util.LinkedHashMap<String, String> labels = labelsFor(byId);
        java.util.Map<String, com.google.gson.JsonObject> splitFights = new java.util.HashMap<>();
        java.util.List<String> offered = new java.util.ArrayList<>(byId.keySet());
        splits.forEach((id, trampler) -> {
            labels.put(id, "Change split");
            splitFights.put(id, CombatChoices.splitFight(trampler, player.getGame().getCombat()));
            offered.add(id);
        });
        host.offerFights(splitFights);

        try {
            String choice =
                    host.gate().ask(
                            actedForSeat,
                            authorisedSeat,
                            "chooseSpellAbilityToPlay",
                            offered,
                            pending -> host.publishDecision(pending, labels));

            if (splits.containsKey(choice)) {
                // Spec 0107 -- today's damage window, now; its answer kept for
                // damage (DamagePlans). Then the same priority question again.
                new CombatChoices(host, actedForSeat, authorisedSeat, player.getView())
                        .changeSplit(splits.get(choice), player.getGame().getCombat());
                return chooseSpellAbilityToPlay();
            }
            if (DecisionGate.PASS.equals(choice)) {
                // PASS IS `null`, NOT AN EMPTY LIST.
                //
                // An empty list is "here are zero abilities I am
                // playing", which Forge answers by offering the same
                // window again -- forever, per the guard above.
                // `null` is the pass. One character between a game
                // and a hang, and the hang is silent.
                // Spec 0105: a pass counts (as Forge counts it); asked, it never rests.
                host.passedWhenAsked(actedForSeat);
                // Spec 0124, owner 2026-11-28 ("Ordinary button"): passing up
                // something playable on your own turn keeps "Passing" away
                // for the rest of it. Words and pauses only.
                host.stops().passedWhenAsked(actedForSeat, player, player.getGame(),
                        actedForSeat != authorisedSeat, byId, unpayable);
                return null;
            }
            lastOffered = choice;
            passesWhenOffered = host.gate().playerPasses();
            // Spec 0105 -- a seat played something: Forge counts passes afresh (CR 117.3c).
            host.rests().acted(StackRests.topOf(player.getGame()));
            SpellAbility chosen = byId.get(choice);
            lastBegun = chosen;
            // The gate already refused a choice that was not on the
            // list, so null here means the list changed underneath
            // us. Passing is the safe answer; inventing one is not.
            return chosen == null ? null : java.util.List.of(chosen);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return null;
        }
    }

    /**
     * Actually play what the player chose — §6.50, §6.91.
     *
     * `chooseSpellAbilityToPlay` only NAMES an ability; Forge then
     * calls this to play it, and until now the adapter refused
     * loudly here. That is why a real game stopped the moment
     * somebody did anything: picking was implemented and doing
     * was not.
     *
     * FORGE'S OWN HUMAN PATH, deliberately, and not the AI one.
     * `PlayerControllerAi.playChosenSpellAbility` resolves lands
     * directly and hands everything else to
     * `ComputerUtil.handlePlayingSpellAbility`, which CHOOSES
     * TARGETS for the player. That is the engine inventing
     * answers, which is what §6.105 forbids and what Phase 0A
     * called a second rules engine.
     *
     * This path instead calls back into this controller for
     * every sub-decision -- targets, modes, costs, mana -- so
     * each one arrives as a decision the player answers, or as a
     * loud failure naming the next thing to implement. Both are
     * correct outcomes; neither is a guess.
     *
     * It takes a plain PlayerController and lives in forge-game
     * rather than the GUI module, so nothing about it is tied to
     * Forge's desktop interface.
     */
    @Override
    public boolean playChosenSpellAbility(SpellAbility sa) {
        // Spec 0061, item 4 -- a cycling ability: its card's discard (the
        // cost) is told as "Cycled", not "Discarded".
        boolean cycling = sa != null && sa.isCycling() && sa.getHostCard() != null;
        if (cycling) {
            host.cycling(sa.getHostCard().getId());
        }
        // Spec 0180 (Decision 55) -- the card cast from priority, so its first
        // "Choose one" may be backed out of. Not a face-down card: Forge turns
        // it face up before the modes and only its own exit turns it back.
        int was = castingAtPriority;
        castingAtPriority = sa != null && sa.getHostCard() != null && !sa.getHostCard().isFaceDown()
                ? sa.getHostCard().getId() : -1;
        try {
            return forge.game.player.PlaySpellAbility.playSpellAbility(this, player, sa);
        } catch (ModeCancelled backedOut) {
            // Spec 0180 -- Cancel at the first "Choose one": Forge asked the
            // mode (CharmEffect.makeChoices, from PlaySpellAbility.playAbility)
            // before the card moved, anything was paid or the stack was
            // frozen. What Forge's own exit there does is done here: the top
            // of each library is no longer held for the cast (CR 401.5).
            player.getGame().clearTopLibsCast(sa);
            return false;
        } finally {
            castingAtPriority = was;
            if (cycling) {
                host.cycling(-1);
            }
        }
    }

    /**
     * Spec 0180 (Decision 55) -- the card id of the spell or ability being
     * cast from priority (playChosenSpellAbility), or -1. Only its own first
     * "Choose one" may be cancelled.
     */
    private int castingAtPriority = -1;

    /**
     * Spec 0180 -- the player cancelled at a spell's first "Choose one".
     * Thrown from chooseModeForAbility and caught in playChosenSpellAbility;
     * between them run only CharmEffect.makeChoices,
     * PlaySpellAbility.playAbility and PlaySpellAbility.playSpellAbility,
     * none of which catches (Forge 2.0.16; the Lab's check-modes "cancel"
     * scenarios guard it on every Forge update).
     */
    static final class ModeCancelled extends RuntimeException {
        ModeCancelled() {
            super("cancelled at the mode step", null, false, false);
        }
    }

    /**
     * Spec 0180b -- [chooser] controls [card]: a mode question about it is
     * its own (the card named, its id, what was paid).
     */
    static boolean choosesOwn(forge.game.card.Card card, Player chooser) {
        return card != null && chooser != null && chooser.equals(card.getController());
    }

    /**
     * Spec 0180b -- a mode option's id: "mode:N:card:ID" when the chooser may
     * know the card's id, else "mode:N". A card in a hand or library is never
     * named to anyone but its controller (HiddenIds); one face up in a public
     * zone is everyone's.
     */
    static String modeId(int index, forge.game.card.Card card, Player chooser) {
        boolean known = card != null && (choosesOwn(card, chooser)
                || (!card.isFaceDown() && card.getZone() != null
                        && namesInZone(card.getZone().getZoneType())));
        return "mode:" + index + (known ? ":card:" + card.getId() : "");
    }

    /**
     * Spec 0180b -- the zones whose face-up cards anyone may be told the id
     * of. Not the stack zone: a spell being cast is still drawn in its
     * caster's hand until it reaches the stack (spec 0173).
     */
    static boolean namesInZone(forge.game.zone.ZoneType zone) {
        return zone == forge.game.zone.ZoneType.Battlefield
                || zone == forge.game.zone.ZoneType.Graveyard
                || zone == forge.game.zone.ZoneType.Exile
                || zone == forge.game.zone.ZoneType.Command;
    }

    /**
     * Spec 0180 (Decision 55) -- may this mode question be backed out of?
     * Only the caster's first, required pick of a spell or ability they are
     * casting from priority ([castCardId], -1 when none). Never a triggered
     * ability (a modal trigger, even one put on the stack while the spell is
     * cast), a copy, modes another player chooses, or a "choose up to"
     * spell's pick (there a pass means no mode).
     */
    static boolean cancelsAtModes(forge.game.spellability.SpellAbility sa, Player asker,
                                  int castCardId, int round, int min) {
        return castCardId >= 0
                && round == 0
                && min >= 1
                && sa != null
                && !sa.isTrigger()
                && !sa.isCopied()
                && sa.getActivatingPlayer() == asker
                && sa.getHostCard() != null
                && sa.getHostCard().getId() == castCardId;
    }

    /**
     * WHICH ability of this card — §6.50, §6.51.
     *
     * Forge asks this while playing something, when the object
     * the player pointed at can do more than one thing. §6.51's
     * invariant is exactly that: an object may expose zero, one
     * or several actions.
     *
     * Zero is nothing to play, and one is not a choice -- it is
     * the only thing Forge offers, and returning it is not
     * "choose the first option" in §6.105's sense, which forbids
     * picking one of SEVERAL to avoid asking. Several is a real
     * decision and goes to the player through the gate like any
     * other.
     */
    @Override
    public SpellAbility getAbilityToPlay(
            forge.game.card.Card hostCard,
            List<SpellAbility> abilities,
            forge.util.ITriggerEvent triggerEvent) {
        if (abilities == null || abilities.isEmpty()) {
            return null;
        }
        // Spec 0104 (owner 2026-11-19, "Ask her too") -- one exception: a free
        // cast (Forge's Play effect: cascade, "you may cast it without paying")
        // of an adventure card asks for the half even when only one can be
        // cast. Everywhere else one ability is the card the player clicked.
        if (abilities.size() == 1 && !freeCastOfAdventure(hostCard)) {
            return abilities.get(0);
        }

        java.util.LinkedHashMap<String, SpellAbility> byId = new java.util.LinkedHashMap<>();
        for (SpellAbility sa : abilities) {
            byId.put("action:" + byId.size() + ":card:" + hostCard.getId(), sa);
        }
        host.offerSubject(hostCard);
        try {
            String choice =
                    host.gate().ask(
                            actedForSeat,
                            authorisedSeat,
                            "getAbilityToPlay",
                            new java.util.ArrayList<>(byId.keySet()),
                            pending -> host.publishDecision(pending, labelsFor(byId)));
            // A pass here means "do not play it after all", which
            // Forge expresses as null. Not an error.
            return DecisionGate.PASS.equals(choice) ? null : byId.get(choice);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return null;
        }
    }

    /**
     * Spec 0104 -- [hostCard] is an adventure card offered by a Play effect
     * resolving now (PlayEffect asks getAbilityToPlay for the half to cast).
     */
    private boolean freeCastOfAdventure(forge.game.card.Card hostCard) {
        if (hostCard == null || !hostCard.isAdventureCard()) {
            return false;
        }
        forge.game.Game game = player.getGame();
        if (!game.getStack().isResolving() || game.getStack().isEmpty()) {
            return false;
        }
        java.util.List<forge.game.ability.ApiType> chain = new java.util.ArrayList<>();
        for (SpellAbility each = game.getStack().peekAbility(); each != null; each = each.getSubAbility()) {
            chain.add(each.getApi());
        }
        return asksForTheHalf(true, chain);
    }

    /** Spec 0104 -- the pure rule: an adventure card, and a Play effect in what resolves. */
    static boolean asksForTheHalf(boolean adventure, java.util.List<forge.game.ability.ApiType> resolving) {
        return adventure && resolving.contains(forge.game.ability.ApiType.Play);
    }

    /**
     * Play something that does not use the stack.
     *
     * A faithful port of Forge's own human path and nothing
     * more: no choice is made here, so there is nothing for a
     * player to answer. Any decision inside it comes back
     * through this controller as usual.
     */
    @Override
    public void playSpellAbilityNoStack(SpellAbility effectSA, boolean canSetupTargets) {
        if (!payForTrigger(effectSA)) {
            return;
        }
        forge.game.player.PlaySpellAbility.playSpellAbilityNoStack(
                this, player, effectSA, !canSetupTargets);
    }

    /**
     * Spec 0043 (owner 2026-10-31) -- a trigger's own cost, "you may pay
     * {2}{R}" (Skirk Drill Sergeant): asked as a yes/no BEFORE the
     * payment, and not asked at all when Forge's own check says it cannot
     * be paid -- not paying is then the only answer, and the trigger does
     * nothing. Forge's human path went straight to the payment, whose
     * Cancel was the only "no", once per trigger, affordable or not.
     * Returns whether to go on and play it.
     */
    private boolean payForTrigger(SpellAbility sa) {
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
        if (!payable(sa, player)) {
            // Spec 0097, item 3 (owner) -- the fizzle window, to both players;
            // no grey line.
            ActionReports reports = host.actions();
            if (reports != null) {
                reports.unpaid(sa, words);
            }
            return false;
        }
        host.offerSubject(sa);
        return askYesNo("confirmPayment", YesNoWords.payment("Pay " + words + " for " + name + "?"), false);
    }

    /**
     * WHO OR WHAT this is aimed at — §6.93, §6.50.
     *
     * "Legal targets come from Forge." Every candidate here is
     * `TargetRestrictions.getAllCandidates`, unreordered, plus the
     * spells on the stack Forge's canTargetSpellAbility accepts; the
     * only ones left out are targets already chosen, those the
     * caller's `filter` refuses, and a card on the stack, offered as
     * its spell instead (spec 0116). This method decides nothing
     * about legality and could not, because deciding it would make
     * Proxic a second rules engine (§6.50).
     *
     * Forge's own human path is TargetSelection, which lives in
     * forge-gui and takes a PlayerControllerHuman, so it cannot be
     * delegated to. This is the same shape driven by the gate
     * instead: ask, one target at a time, from the candidates
     * Forge supplied, until the ability has as many as it needs.
     *
     * Returns false to CANCEL — "I do not want to play this after
     * all" — which is a legal answer and not an error.
     */
    @Override
    public boolean chooseTargetsFor(SpellAbility ability) {
        return selectTargets(ability, null, targetPrompt(ability));
    }

    /**
     * Phase 9 Amendment 13 (item 3) -- what a target is FOR, in the card's
     * own words, and that a cost choice follows: "Wirewood Symbiote: Untap
     * target creature. Next, you'll pay its cost: return an Elf you control
     * to its owner's hand." Without it the banner said only "Choose a
     * target", and the player clicked the Elf they meant to return.
     */
    static String targetPrompt(SpellAbility ability) {
        if (ability == null || ability.getHostCard() == null) {
            return null;
        }
        String description = ability.getDescription() == null ? "" : ability.getDescription().trim();
        // Spec 0266 item 3 (Decision 134 Q3) -- an Aura's spell has no words of
        // its own: what it enchants, as the card says it ("Enchant creature").
        String enchant = enchantWords(ability);
        if (enchant != null) {
            return ability.getHostCard().getName() + ": " + enchant;
        }
        // Spec 0172 (Decision 31) -- a spell's later part has no words of its
        // own (Arc Trail's "1 damage to any other target"): the spell's own
        // sentence, so its window says what it is for (the part's amount and
        // "other" come from the ability's facts, `targetsSoFar`).
        SpellAbility root = ability.getRootAbility();
        if (description.isEmpty() && root != null && root != ability && root.getDescription() != null) {
            description = root.getDescription().trim();
        }
        // Spec 0055 (owner 2026-11-06): a trigger's own words are its
        // trigger description, not its ability's (empty for most: Boggart
        // Shenanigans' target window said only "Choose a target").
        if (ability.isTrigger() && ability.getTrigger() != null) {
            String said = triggerEffect(ability.getTrigger().toString(), ability.getHostCard().getName());
            if (!said.isEmpty()) {
                // Spec 0058, item 3: "deal 3 damage ... (3 Goblins on the
                // battlefield)", the X counted now (and again on resolving).
                Integer x = countedX(ability);
                return x == null ? said : PlainWords.countedX(said, x, false);
            }
        }
        String cost = "";
        String effect = description;
        int colon = description.indexOf(": ");
        if (ability.isAbility() && colon > 0) {
            cost = description.substring(0, colon).trim();
            effect = description.substring(colon + 2).trim();
        }
        int stop = effect.indexOf(". ");
        if (stop > 0) {
            effect = effect.substring(0, stop + 1);
        }
        if (effect.isEmpty()) {
            return null;
        }
        // Amendment 17: Forge's "CARDNAME" is the card's own name. A
        // sentence that now starts with it needs no "Name: " before it.
        String name = ability.getHostCard().getName();
        effect = plainSubject(PlainWords.named(effect, name), name);
        String prompt = effect.startsWith(name) ? effect : name + ": " + effect;
        Integer x = countedX(ability);
        if (x != null) {
            prompt = PlainWords.countedX(prompt, x, false); // Spec 0058, item 3
        }
        if (!cost.isEmpty() && choosesForCost(ability)) {
            cost = PlainWords.named(cost, name); // Spec 0205: "Sacrifice CARDNAME" (Sinister Concoction)
            prompt += " Next, you'll pay its cost: " + PlainWords.costInSentence(cost) + ".";
        }
        return prompt;
    }

    /** Spec 0266 item 3 -- an Aura spell's "Enchant creature", from its Enchant keyword; null for anything else. */
    static String enchantWords(SpellAbility ability) {
        forge.game.card.Card host = ability.getHostCard();
        if (!ability.isSpell() || !host.isAura()) {
            return null;
        }
        for (forge.game.keyword.KeywordInterface k : host.getKeywords(forge.game.keyword.Keyword.ENCHANT)) {
            if (k instanceof forge.game.keyword.KeywordWithType typed && typed.getTypeDescription() != null) {
                return "Enchant " + typed.getTypeDescription();
            }
        }
        return null;
    }

    /**
     * Spec 0055 -- a trigger's effect, from its trigger description, as a
     * sentence about the card: "Whenever another Goblin you control is put
     * into a graveyard from the battlefield, you may have CARDNAME deal 1
     * damage to target player or planeswalker." becomes "Boggart Shenanigans
     * may deal 1 damage to target player or planeswalker." Empty when there
     * is nothing to say.
     */
    public static String triggerEffect(String description, String name) {
        if (description == null) {
            return "";
        }
        String text = description.trim();
        // The condition goes: "When ..., ", "Whenever ..., ", "At ..., ".
        if (text.matches("(?s)^(When|Whenever|At)\\b.*")) {
            int comma = text.indexOf(", ");
            if (comma < 0) {
                return "";
            }
            text = text.substring(comma + 2).trim();
        }
        int stop = text.indexOf(". ");
        if (stop > 0) {
            text = text.substring(0, stop + 1);
        }
        text = PlainWords.named(text, name);
        text = text.replaceFirst("^you may have " + java.util.regex.Pattern.quote(name) + " ", name + " may ");
        // Spec 0058, item 3: Gempalm Incinerator's "you may have it deal ...".
        text = text.replaceFirst("^you may have it ", java.util.regex.Matcher.quoteReplacement(name) + " may ");
        text = plainSubject(text, name);
        if (text.isEmpty()) {
            return "";
        }
        text = Character.toUpperCase(text.charAt(0)) + text.substring(1);
        return text.endsWith(".") ? text : text + ".";
    }

    /**
     * Spec 0058, item 3 -- the X of an ability that is a count the game can
     * make right now ("SVar:X:Count$Valid Goblin", the Gempalms and the
     * like), worked out by Forge (AbilityUtils.calculateAmount); null when
     * the ability has no X, or its X is paid, chosen, or read off what
     * caused it or what it targets -- those are not known in advance.
     * Shown only: the rules count it again when it resolves.
     */
    static Integer countedX(SpellAbility ability) {
        for (SpellAbility part = ability; part != null; part = part.getSubAbility()) {
            if (!part.hasSVar("X")) {
                continue;
            }
            String how = part.getSVar("X");
            if (how == null || !how.startsWith("Count$") || how.contains("xPaid") || how.contains("Triggered")
                    || how.contains("Remembered") || how.contains("Targeted") || how.contains("Chosen")
                    || how.contains("Imprinted") || how.contains("Paid")) {
                return null;
            }
            try {
                return forge.game.ability.AbilityUtils.calculateAmount(part.getHostCard(), "X", part);
            } catch (RuntimeException e) {
                return null;
            }
        }
        return null;
    }

    /**
     * Spec 0058, item 3 -- what cycling a card also does, when it has a
     * "when you cycle this" trigger whose X the game can count now: the
     * trigger's effect after "then", X filled in ("deal 3 damage to a
     * creature (3 Goblins)"). Null otherwise.
     */
    static String whenCycled(forge.game.card.Card card) {
        for (forge.game.trigger.Trigger trigger : card.getTriggers()) {
            if (trigger.getMode() != forge.game.trigger.TriggerType.Cycled
                    || !"Card.Self".equals(trigger.getParamOrDefault("ValidCard", ""))) {
                continue;
            }
            SpellAbility effect;
            try {
                effect = trigger.ensureAbility();
            } catch (RuntimeException e) {
                continue;
            }
            Integer x = countedX(effect);
            if (x == null) {
                continue;
            }
            String said = triggerEffect(trigger.toString(), card.getName());
            String counted = PlainWords.countedX(said, x, true);
            if (said.isEmpty() || counted.equals(said)) {
                continue;
            }
            return PlainWords.thenWords(counted, card.getName());
        }
        return null;
    }

    /** "It deals 1 damage" -- Forge's "It" for the card itself -- becomes its name. */
    static String plainSubject(String text, String name) {
        return text.replaceFirst("^(It|it) ", java.util.regex.Matcher.quoteReplacement(name) + " ");
    }

    /**
     * Spec 0116 -- a card Forge offers as a target is left out of the list
     * when it is in the stack zone and the target zone includes the stack:
     * that card is a spell, offered once as itself ("Lightning Bolt on the
     * stack", {@code target:stack:<id>}) when Forge's canTargetSpellAbility
     * accepts it -- as Forge's own TargetSelection.chooseCardFromList turns
     * such a pick into the spell. A card in any other zone (Unsubstantiate's
     * creatures, Venser's permanents) stays.
     */
    static boolean offeredAsItsSpell(java.util.List<forge.game.zone.ZoneType> targetZones,
                                     forge.game.zone.ZoneType cardZone) {
        return targetZones != null && targetZones.contains(forge.game.zone.ZoneType.Stack)
                && cardZone == forge.game.zone.ZoneType.Stack;
    }

    /**
     * Spec 0055 -- a target's name for the list, never Forge's internal
     * number ("Glistener Elf (46)"); the same name twice is told apart by
     * order: "Storm-Charged Slasher (first)", "(second)".
     */
    public static java.util.List<String> targetLabels(java.util.List<String> names) {
        java.util.Map<String, Integer> total = new java.util.HashMap<>();
        for (String n : names) {
            total.merge(n, 1, Integer::sum);
        }
        String[] order = {"first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"};
        java.util.Map<String, Integer> seen = new java.util.HashMap<>();
        java.util.List<String> out = new java.util.ArrayList<>();
        for (String n : names) {
            if (total.get(n) == 1) {
                out.add(n);
                continue;
            }
            int k = seen.merge(n, 1, Integer::sum);
            out.add(n + " (" + (k <= order.length ? order[k - 1] : String.valueOf(k)) + ")");
        }
        return out;
    }

    /** A cost the player will choose cards for (return, sacrifice, discard, exile, tap others). */
    private static boolean choosesForCost(SpellAbility ability) {
        forge.game.cost.Cost cost = ability.getPayCosts();
        if (cost == null) {
            return false;
        }
        for (forge.game.cost.CostPart part : cost.getCostParts()) {
            if (part instanceof forge.game.cost.CostPartWithList && !part.payCostFromSource()) {
                return true;
            }
            if (part instanceof forge.game.cost.CostTapType) {
                return true;
            }
        }
        return false;
    }

    /**
     * New targets for a copy -- Krark, the Thumbless's "you may choose
     * new targets for the copy" (rule 707.10c). A port of Forge's human
     * controller: the targets are cleared and chosen again through the
     * same question as casting, from Forge's candidates and its
     * `filter`; passing before enough are chosen keeps the OLD targets
     * (Forge returns null for "unchanged"). Was a loud stub: the first
     * copy Krark made stopped the match (found 2026-10-20).
     *
     * Known limit (STUB-005): a DIVIDED copy keeps its targets and its
     * division -- Forge carries the old division over, and re-dividing
     * it here would be a second, different question. No required card
     * reaches it.
     */
    @Override
    public forge.game.spellability.TargetChoices chooseNewTargetsFor(
            SpellAbility ability, java.util.function.Predicate<forge.game.GameObject> filter, boolean optional) {
        SpellAbility sa = ability.isWrapper()
                ? ((forge.game.trigger.WrappedAbility) ability).getWrappedAbility() : ability;
        if (!sa.usesTargeting() || sa.isDividedAsYouChoose()) {
            return null;
        }
        forge.game.spellability.TargetChoices old = sa.getTargets();
        sa.clearTargets();
        // Spec 0113 (W1-182, W1-270) -- the targets by their names, never Forge's TargetChoices text.
        java.util.List<String> now = new java.util.ArrayList<>();
        for (forge.game.GameObject target : old) {
            now.add(target instanceof forge.game.card.Card card ? ViewerSnapshot.nameFor(card, player.getView())
                    : target instanceof Player p ? (p == player ? "you" : p.getName())
                    : target instanceof SpellAbility spell && spell.getHostCard() != null
                    ? ViewerSnapshot.nameFor(spell.getHostCard(), player.getView()) : String.valueOf(target));
        }
        String prompt = newTargetWords(sa.getHostCard().getName(), sa.isCopied(), now, optional);
        boolean was = choosingNewTargets;
        choosingNewTargets = true;
        try {
            if (selectTargets(sa, filter, prompt)) {
                return sa.getTargets();
            }
        } finally {
            choosingNewTargets = was;
        }
        sa.setTargets(old);
        return null;
    }

    /**
     * Spec 0176 (Standard 4 item 3, "Cancel ... saying what comes back") --
     * while new targets are chosen for a spell already on the stack (a copy,
     * a change of targets), backing out stops only the choosing: the spell
     * keeps the targets it had. The window says so ("Stop choosing").
     */
    private boolean choosingNewTargets = false;

    private void subjectStops() {
        if (choosingNewTargets) {
            host.subjectSays("cancel", "stop");
        }
    }

    private boolean selectTargets(SpellAbility ability,
                                  java.util.function.Predicate<forge.game.GameObject> filter,
                                  String prompt) {
        if (!ability.usesTargeting()) {
            return true;
        }
        lastTargeted = ability.getRootAbility();
        forge.game.spellability.TargetRestrictions restrictions =
                ability.getTargetRestrictions();
        int min = ability.getMinTargets();
        int max = ability.getMaxTargets();
        if (max == 0 && min == 0) {
            return true;
        }

        // Divided as you choose (Fire // Ice, P6-AJ): every target first,
        // then how much each one gets (rule 601.2d's order; Phase 9
        // Amendment 14, owner 2026-11-03: one split window). Every target
        // gets at least 1, so there are never more targets than there is
        // to divide.
        boolean divided = ability.isDividedAsYouChoose();
        int toDivide = divided ? ability.getStillToDivide() : 0;
        int most = toDivide > 0 ? Math.min(max, toDivide) : max;
        // Spec 0175 (Decision 37, Gate 6 I-5) -- Cancel only where backing out
        // is legal: never on a trigger that must happen (rule 603.3d: its
        // targets are chosen as it goes on the stack, and only a "may" can be
        // declined). Forge's own fact, never read from the words.
        boolean cancellable = targetsCancellable(ability);
        boolean full = false;

        while (true) {
            int count = ability.getTargets().size();
            if (count >= most || full) {
                if (count >= min && CostPicks.waitsForDone(most, count, true)) {
                    // Spec 0175 (Decision 37) -- several targets are never sent at
                    // the count by themselves: Done goes on, Cancel (where legal)
                    // backs out. Spec 0176 (Decision 36) -- and a chosen target
                    // clicked again is taken back: the loop goes round again.
                    String done = askTargetsDone(ability, min, most, cancellable, prompt);
                    if (TAKEN_BACK.equals(done)) {
                        full = false;
                        continue;
                    }
                    if (!CostPicks.DONE.equals(done)) {
                        return false;
                    }
                }
                return count >= min && divideAll(ability);
            }
            java.util.List<forge.game.GameEntity> candidates =
                    restrictions.getAllCandidates(ability);
            // Already chosen ones are not offered again: a target
            // list is a set, and Forge rejects a repeat anyway.
            candidates.removeIf(entity -> ability.getTargets().contains(entity)
                    || (filter != null && !filter.test(entity)));

            // SPELLS ON THE STACK (Counterspell, Force of Will). Forge's
            // getAllCandidates covers players and the cards in the target
            // zone -- the stack's CARDS too, when the zone includes the
            // stack (Counterspell, Remand, Spellskite) -- but never the
            // spells themselves. Its own human client asks of the spells
            // separately (TargetSelection.chooseCardFromStack, asking
            // canTargetSpellAbility of each stack instance), and when a
            // card on the stack is picked from a mixed list it adds that
            // card's SPELL instead (TargetSelection.chooseCardFromList).
            // The spells are ported here; until then no counterspell
            // could be cast at all -- the target list was empty and the
            // cast rolled back silently (found by check-costs.py,
            // 2026-10-20). Spec 0116: and a card on the stack is not
            // offered as well, so a spell is offered once, as
            // "Lightning Bolt on the stack" -- its card entry did nothing
            // (counter, change-target, copy and control effects act on
            // getTargetSpells, and a card is not a spell).
            java.util.List<forge.game.zone.ZoneType> zones = restrictions.getZone();
            candidates.removeIf(entity -> entity instanceof forge.game.card.Card card
                    && offeredAsItsSpell(zones, player.getGame().getZoneOf(card) == null ? null
                    : player.getGame().getZoneOf(card).getZoneType()));
            java.util.LinkedHashMap<String, SpellAbility> onStack = new java.util.LinkedHashMap<>();
            if (zones != null && zones.contains(forge.game.zone.ZoneType.Stack)) {
                for (forge.game.spellability.SpellAbilityStackInstance instance : player.getGame().getStack()) {
                    SpellAbility there = instance.getSpellAbility();
                    if (ability.canTargetSpellAbility(there) && !ability.getTargets().contains(there)
                            && (filter == null || filter.test(there))) {
                        // The snapshot's own id for it, so a page can match them.
                        onStack.put("target:stack:" + instance.getId(), there);
                    }
                }
            }
            // Spec 0206 (Gate 9 B4-D4) -- "must target a Flagbearer if able"
            // (Standard Bearer, Coalition Flag, Coalition Honor Guard): the
            // engine's own filter, under the engine's own client's condition
            // (PlayerControllerHuman.chooseTargetsForStep), so only the cards it
            // allows are offered. When it filtered, its client offers no player
            // and no spell either (InputSelectTargets with mustTargetFiltered).
            java.util.List<forge.game.GameEntity> leftOut = mustTargetFilter(ability, candidates);
            if (leftOut != null) {
                onStack.clear();
                if (candidates.isEmpty() && ability.getTargets().size() < min) {
                    // The engine's client cancels here (TargetSelection: "the spell
                    // can't be cast"); the player is told why, never left guessing.
                    host.offerRefused(actedForSeat, mustTargetRefused(ability));
                    return false;
                }
            }
            if (candidates.isEmpty() && onStack.isEmpty()) {
                full = true;
                continue;
            }

            boolean enough = ability.getTargets().size() >= min;
            java.util.LinkedHashMap<String, forge.game.GameEntity> byId =
                    new java.util.LinkedHashMap<>();
            java.util.LinkedHashMap<String, String> labels =
                    new java.util.LinkedHashMap<>();
            java.util.List<String> names = new java.util.ArrayList<>();
            for (forge.game.GameEntity candidate : candidates) {
                // §6.46 — TYPED ids. A card id and a player id
                // share a number space, and a bare integer cannot
                // say which it means.
                String id = (candidate instanceof forge.game.card.Card card)
                        ? "target:card:" + card.getId()
                        : "target:player:" + candidate.getId();
                byId.put(id, candidate);
                // Spec 0055: the card's name, not Forge's "Name (46)".
                names.add(candidate instanceof forge.game.card.Card card
                        ? ViewerSnapshot.nameFor(card, player.getView()) : candidate.toString());
            }
            java.util.List<String> shown = targetLabels(names);
            int at = 0;
            for (String id : byId.keySet()) {
                labels.put(id, shown.get(at++));
            }
            // Spec 0113 (W1-003, W1-183, W1-250) -- the spell or ability by its card's name.
            java.util.List<String> stackWords = new java.util.ArrayList<>();
            onStack.forEach((id, spell) -> stackWords.add(onStackWords(spell.getHostCard() == null ? null
                    : ViewerSnapshot.nameFor(spell.getHostCard(), player.getView()), spell.isSpell())));
            java.util.List<String> stackShown = targetLabels(stackWords);
            int on = 0;
            for (String id : onStack.keySet()) {
                labels.put(id, stackShown.get(on++));
            }
            // Phase 9 Amendment 17 -- backing out is its own answer, last
            // (a pass with enough chosen means "no more", so it cannot
            // also mean "cancel"), and the page is told what is chosen
            // and whether that is enough, never reading it from words.
            if (cancellable) {
                labels.put(CANCEL_TARGETS, "Cancel");
            }
            com.google.gson.JsonObject how = new com.google.gson.JsonObject();
            how.add("targets", targetsSoFar(ability, enough, min, most, cancellable));

            host.offerSubject(ability);
            subjectStops();
            // Phase 9 W-06: one of several copies going on the stack
            // together -- "2 of 7", so one answer can serve them all.
            if (copiesTotal > 1 && ability.isTrigger()) {
                host.offerCopies(copyNumber, copiesTotal);
            }
            // Spec 0176 (Decision 40) -- why each card on the battlefield and
            // each player not offered can't be chosen, for a wrong click's note.
            java.util.Map<String, String> why = targetWhy(ability, byId.values());
            // Spec 0206 -- a card or player left out only by the must-target rule
            // says so at a wrong click (Decision 40's note), not "can't target it".
            if (leftOut != null && !leftOut.isEmpty()) {
                why = new java.util.HashMap<>(why);
                String must = mustChooseNote(candidates);
                for (forge.game.GameEntity entity : leftOut) {
                    String id = entity instanceof forge.game.card.Card card ? "card:" + card.getId()
                            : host.objectIdOf("target:player:" + entity.getId());
                    if (id != null && why.containsKey(id)) {
                        why.put(id, must);
                    }
                }
            }
            host.offerUnavailable(why);
            com.google.gson.JsonObject before = host.arrange();
            host.arranging(how);
            try {
                String choice =
                        host.gate().ask(
                                actedForSeat,
                                authorisedSeat,
                                "chooseTargetsFor",
                                // Spec 0176 (Decision 36) -- and a take-back of each target
                                // chosen so far ("unpick:" + its id, never listed).
                                CostPicks.answers(labels.keySet(), chosenIds(ability)),
                                // Spec 0175 -- a trigger that must happen: no pass
                                // until enough are chosen (a pass was its cancel).
                                !cancellable && !enough,
                                prompt,
                                pending -> host.publishDecision(pending, labels));

                if (takeBack(ability, choice)) {
                    continue;
                }
                if (CANCEL_TARGETS.equals(choice)) {
                    // Back out, however many are chosen: Forge reads
                    // false as the player changing their mind.
                    // Spec 0058, item 1: and it is the player's own "no",
                    // so the loop guard keeps the card on offer (before,
                    // only a null answer counted, and a Cancel here hid
                    // the card until the game changed).
                    host.gate().notePlayerBackedOut();
                    return false;
                }
                if (DecisionGate.PASS.equals(choice)) {
                    // Stop. With enough targets that is "no more";
                    // without them it is "cancel", and Forge reads
                    // false as the player changing their mind.
                    return enough && divideAll(ability);
                }
                SpellAbility spell = onStack.get(choice);
                if (spell != null) {
                    ability.getTargets().add(spell);
                    continue;
                }
                forge.game.GameEntity chosen = byId.get(choice);
                if (chosen == null) {
                    return enough && divideAll(ability);
                }
                ability.getTargets().add(chosen);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return false;
            } finally {
                host.arranging(before);
            }
        }

    }

    /** Spec 0176 -- what askTargetsDone returns when a target was taken back. */
    private static final String TAKEN_BACK = "taken back";

    /**
     * Spec 0175 (Decision 37) -- the last question of several targets: Done
     * (or a pass, the same) returns CostPicks.DONE, the target question's own
     * Cancel or an unanswerable question null. Spec 0176 (Decision 36): a
     * click on a chosen target takes it back and returns TAKEN_BACK.
     */
    private String askTargetsDone(SpellAbility ability, int min, int most, boolean cancellable, String prompt) {
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        labels.put(CostPicks.DONE, "Done");
        if (cancellable) {
            labels.put(CANCEL_TARGETS, "Cancel");
        }
        com.google.gson.JsonObject how = new com.google.gson.JsonObject();
        how.add("targets", targetsSoFar(ability, true, min, most, cancellable));
        host.offerSubject(ability);
        subjectStops();
        if (copiesTotal > 1 && ability.isTrigger()) {
            host.offerCopies(copyNumber, copiesTotal);
        }
        com.google.gson.JsonObject before = host.arrange();
        host.arranging(how);
        try {
            String choice = host.gate().ask(actedForSeat, authorisedSeat, "chooseTargetsFor",
                    CostPicks.answers(labels.keySet(), chosenIds(ability)), false, prompt,
                    pending -> host.publishDecision(pending, labels));
            if (takeBack(ability, choice)) {
                return TAKEN_BACK;
            }
            if (CANCEL_TARGETS.equals(choice)) {
                host.gate().notePlayerBackedOut();
                return null;
            }
            return CostPicks.DONE;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return null;
        } finally {
            host.arranging(before);
        }
    }

    /**
     * Spec 0176 (Decision 36) -- the snapshot id of each target chosen so far,
     * in the order chosen: "card:N", "player:SEAT" or "stack:N" (the ids the
     * page draws the gems on), each with the target itself.
     */
    private java.util.LinkedHashMap<String, forge.game.GameObject> chosenById(SpellAbility ability) {
        java.util.LinkedHashMap<String, forge.game.GameObject> out = new java.util.LinkedHashMap<>();
        for (forge.game.GameObject target : ability.getTargets()) {
            String id = null;
            if (target instanceof forge.game.card.Card card) {
                id = "card:" + card.getId();
            } else if (target instanceof Player who) {
                id = host.objectIdOf("target:player:" + who.getId());
            } else if (target instanceof SpellAbility spell) {
                for (forge.game.spellability.SpellAbilityStackInstance instance : player.getGame().getStack()) {
                    if (instance.getSpellAbility() == spell) {
                        id = "stack:" + instance.getId();
                    }
                }
            }
            if (id != null) {
                out.put(id, target);
            }
        }
        return out;
    }

    private java.util.List<String> chosenIds(SpellAbility ability) {
        return new java.util.ArrayList<>(chosenById(ability).keySet());
    }

    /**
     * Spec 0176 (Decision 36, Standard 4 item 2) -- [choice] takes back one of
     * [ability]'s chosen targets ("unpick:card:12"): it is removed, as Forge's
     * own target selection removes a target clicked again while choosing
     * (rule 601.2c: the targets are not final until the choosing is done).
     */
    private boolean takeBack(SpellAbility ability, String choice) {
        String objectId = CostPicks.unpicked(choice);
        if (objectId == null) {
            return false;
        }
        forge.game.GameObject target = chosenById(ability).get(objectId);
        return target != null && ability.getTargets().remove(target);
    }

    /**
     * Spec 0176 (Decision 40) -- the reason for each card on the battlefield,
     * and each player, that is not offered as a target of [ability] now
     * ([offered]) and not chosen already: the page shows it at the card when
     * it is clicked. Words read off Forge's facts (WhyNot.target).
     */
    private java.util.Map<String, String> targetWhy(SpellAbility ability,
            java.util.Collection<forge.game.GameEntity> offered) {
        java.util.Map<String, String> why = new java.util.HashMap<>();
        java.util.Set<forge.game.GameObject> chosen = new java.util.HashSet<>();
        ability.getTargets().forEach(chosen::add);
        for (forge.game.card.Card card : player.getGame().getCardsIn(forge.game.zone.ZoneType.Battlefield)) {
            if (!offered.contains(card) && !chosen.contains(card)) {
                why.put("card:" + card.getId(), WhyNot.target(ability, card, player));
            }
        }
        for (Player each : player.getGame().getPlayers()) {
            String id = host.objectIdOf("target:player:" + each.getId());
            if (id != null && !offered.contains(each) && !chosen.contains(each)) {
                why.put(id, WhyNot.target(ability, each, player));
            }
        }
        return why;
    }

    /**
     * Spec 0206 (Gate 9 B4-D4) -- the last spell or ability whose targets this
     * controller chose (its root): the engine's "Not all target requirements
     * are met." names no ability ({@link #notifyOfValue}), and this is the one
     * it checked (SpellAbility.setupTargets runs right after the choosing).
     */
    private SpellAbility lastTargeted;

    /**
     * Spec 0206 -- whether the engine's own client applies the must-target
     * filter to [ability]'s choosing: not when a parent or a sub-ability also
     * targets (PlayerControllerHuman.chooseTargetsForStep's condition, copied
     * as a condition and nothing more: the filter itself is the engine's).
     */
    static boolean canFilterMustTarget(SpellAbility ability) {
        for (SpellAbility up = ability.getParent(); up != null; up = up.getParent()) {
            if (up.usesTargeting()) {
                return false;
            }
        }
        for (SpellAbility down = ability.getSubAbility(); down != null; down = down.getSubAbility()) {
            if (down.usesTargeting()) {
                return false;
            }
        }
        return true;
    }

    /**
     * Spec 0206 (Gate 9 B4-D4) -- applies the engine's
     * StaticAbilityMustTarget.filterMustTargetCards to [candidates] (cards
     * the engine does not allow, and every player and spell, are removed, as
     * its own client offers them); returns what was left out, or null when
     * the engine did not filter.
     */
    java.util.List<forge.game.GameEntity> mustTargetFilter(SpellAbility ability,
            java.util.List<forge.game.GameEntity> candidates) {
        if (ability.getHostCard() == null || !canFilterMustTarget(ability)) {
            return null;
        }
        java.util.List<forge.game.card.Card> cards = new java.util.ArrayList<>();
        for (forge.game.GameEntity entity : candidates) {
            if (entity instanceof forge.game.card.Card card) {
                cards.add(card);
            }
        }
        if (!forge.game.staticability.StaticAbilityMustTarget.filterMustTargetCards(player, cards, ability)) {
            return null;
        }
        java.util.List<forge.game.GameEntity> leftOut = new java.util.ArrayList<>();
        candidates.removeIf(entity -> {
            boolean out = !(entity instanceof forge.game.card.Card card && cards.contains(card));
            if (out) {
                leftOut.add(entity);
            }
            return out;
        });
        return leftOut;
    }

    /** Spec 0206 -- a wrong click's note: "You must choose Standard Bearer if you can." */
    private String mustChooseNote(java.util.List<forge.game.GameEntity> offered) {
        java.util.List<String> names = new java.util.ArrayList<>();
        for (forge.game.GameEntity entity : offered) {
            if (entity instanceof forge.game.card.Card card) {
                String name = ViewerSnapshot.nameFor(card, player.getView());
                if (!names.contains(name)) {
                    names.add(name);
                }
            }
        }
        return names.isEmpty() ? "Not all of the targets are allowed." : mustChooseWords(names);
    }

    static String mustChooseWords(java.util.List<String> names) {
        return "You must choose " + PlainWords.or(names) + " if you can.";
    }

    /**
     * Spec 0206 (Gate 9 B4-D4) -- why [ability] was not cast or used: a
     * must-target rule it broke. The kinds the rule names are read off the
     * engine's own MustTarget statics that apply to it ("Flagbearer"):
     * "Shock wasn't cast: you must choose a Flagbearer if you can."
     */
    String mustTargetRefused(SpellAbility ability) {
        java.util.List<String> kinds = new java.util.ArrayList<>();
        if (ability != null) {
            for (forge.game.card.Card card : player.getGame().getCardsIn(
                    forge.game.zone.ZoneType.STATIC_ABILITIES_SOURCE_ZONES)) {
                for (forge.game.staticability.StaticAbility st : card.getStaticAbilities()) {
                    if (st.checkConditions(forge.game.staticability.StaticAbilityMode.MustTarget)
                            && st.matchesValidParam("ValidSA", ability) && st.hasParam("ValidTarget")) {
                        String kind = PlainWords.withArticle(st.getParam("ValidTarget"));
                        if (!kinds.contains(kind)) {
                            kinds.add(kind);
                        }
                    }
                }
            }
        }
        return mustTargetRefused(ability == null || ability.getHostCard() == null ? null
                : ViewerSnapshot.nameFor(ability.getHostCard(), player.getView()),
                ability != null && ability.isSpell(), kinds);
    }

    static String mustTargetRefused(String card, boolean spell, java.util.List<String> kinds) {
        String what = card == null ? "That spell" : spell ? card + " wasn't cast" : card + "'s ability wasn't used";
        return kinds.isEmpty() ? what + ": not all of its targets were allowed."
                : what + ": you must choose " + PlainWords.or(kinds) + " if you can.";
    }

    /**
     * Spec 0175 (Decision 37, Gate 6 I-5) -- whether the player may back out
     * of choosing [ability]'s targets: yes for a spell or ability they
     * started and a copy's new targets; no for a trigger, a "may" trigger
     * included since spec 0176.
     */
    public static boolean targetsCancellable(SpellAbility ability) {
        // Spec 0176 (Decision 53, rule 603.3d) -- a trigger's targets are chosen
        // as it goes on the stack, a "may" trigger's too: no "no" here. Its one
        // "no" is asked when it resolves (confirmTrigger, rule 603.5).
        return ability == null || !ability.isTrigger() || ability.isCopied();
    }

    /** Spec 0175 -- a "may" trigger: Forge's own flag, on the ability or the trigger it is part of. */
    public static boolean optionalTrigger(SpellAbility ability) {
        if (ability == null || !ability.isTrigger()) {
            return false;
        }
        SpellAbility root = ability.getRootAbility();
        return ability.isOptionalTrigger() || (root != null && root.isOptionalTrigger());
    }

    /** Phase 9 Amendment 17 -- the target question's own "cancel" answer. */
    static final String CANCEL_TARGETS = "target:cancel";

    /**
     * Phase 9 Amendment 17 -- what a target question has chosen so far:
     * chosen (the snapshot's ids, in the order chosen), enough (stopping
     * now goes on with them), more (how many more may be chosen) and
     * cancel (the answer that backs out). The page shows Done only when
     * enough is true, and never works this out from the prompt. Spec 0266
     * item 3 (Decision 134 Q3): least and most, the game's own counts, so
     * the window says "Choose up to 8 targets" and "2 chosen".
     */
    private com.google.gson.JsonObject targetsSoFar(SpellAbility ability, boolean enough, int min, int most,
                                                    boolean cancellable) {
        com.google.gson.JsonArray chosen = new com.google.gson.JsonArray();
        for (forge.game.GameObject target : ability.getTargets()) {
            String id = null;
            if (target instanceof forge.game.card.Card card) {
                id = "card:" + card.getId();
            } else if (target instanceof Player who) {
                id = host.objectIdOf("target:player:" + who.getId());
            } else if (target instanceof SpellAbility spell) {
                for (forge.game.spellability.SpellAbilityStackInstance instance : player.getGame().getStack()) {
                    if (instance.getSpellAbility() == spell) {
                        id = "stack:" + instance.getId();
                    }
                }
            }
            if (id != null) {
                chosen.add(id);
            }
        }
        com.google.gson.JsonObject targets = new com.google.gson.JsonObject();
        targets.add("chosen", chosen);
        // Spec 0176 (Decision 36) -- each chosen one's take-back answer, in the
        // same order: a second click on it sends this (never listed).
        com.google.gson.JsonArray back = new com.google.gson.JsonArray();
        chosen.forEach(id -> back.add(CostPicks.unpickId(id.getAsString())));
        targets.add("back", back);
        targets.addProperty("enough", enough);
        targets.addProperty("more", Math.max(0, most - ability.getTargets().size()));
        targets.addProperty("least", min);
        targets.addProperty("most", most);
        // Spec 0267 item 5 (Decision 138 Q4 B) -- what each target after the
        // first adds to the cost, when the spell's own card says so.
        String perTarget = perTargetCost(ability);
        if (perTarget != null) {
            targets.addProperty("perTarget", perTarget);
        }
        // Spec 0175 (Decision 37) -- the cancel answer only where backing out is
        // legal, and "may" for a trigger the player may decline (its one "no").
        if (cancellable) {
            targets.addProperty("cancel", CANCEL_TARGETS);
        }
        if (optionalTrigger(ability)) {
            targets.addProperty("may", true);
        }
        // Spec 0109, item 5 -- a target for one mode of a modal spell (a
        // charm, escalate: Forge's Charm root, CharmEffect#chainAbilities):
        // the big card shows every mode, so the page's short window keeps
        // the line naming this one. A fact from Forge, not from the words.
        SpellAbility root = ability.getRootAbility();
        if (root != null && root != ability && root.getApi() == forge.game.ability.ApiType.Charm) {
            targets.addProperty("mode", true);
        }
        // Spec 0172 (Decision 31) -- each of two differently-sized targets names
        // its own amount (Arc Trail: 2 damage, then 1 to "any other target"):
        // the damage this part deals when it is a fixed number (Forge's NumDmg),
        // and whether it must be another target (Forge's TargetUnique). Facts
        // from the ability, never read from the words.
        Integer damage = fixedDamage(ability);
        if (damage != null) {
            targets.addProperty("damage", damage);
        }
        if (ability.hasParam("TargetUnique")) {
            targets.addProperty("other", true);
        }
        return targets;
    }

    /** Spec 0172 -- a DealDamage ability's fixed amount ("NumDmg$ 2"), or null (X, a count, divided, not damage). */
    static Integer fixedDamage(SpellAbility ability) {
        if (ability == null || ability.getApi() != forge.game.ability.ApiType.DealDamage
                || ability.isDividedAsYouChoose()) {
            return null;
        }
        String amount = ability.getParam("NumDmg");
        if (amount == null || !amount.matches("\\d+")) {
            return null;
        }
        return Integer.valueOf(amount);
    }

    /**
     * Phase 9 Amendment 14 -- the split, once every target is chosen: each
     * target but the last is asked its share in the order chosen, from 1
     * up to what leaves 1 for each target after it; the last takes the
     * rest (finishDivision). Every question carries the whole split
     * (arrange.divide) so the page can show it as one window and answer
     * them all from it. One target takes it all, unasked.
     */
    private boolean divideAll(SpellAbility ability) {
        if (!ability.isDividedAsYouChoose() || ability.getStillToDivide() <= 0) {
            return true;
        }
        java.util.List<forge.game.GameObject> chosen = new java.util.ArrayList<>(ability.getTargets());
        int total = ability.getStillToDivide();
        com.google.gson.JsonArray targets = new com.google.gson.JsonArray();
        for (forge.game.GameObject target : chosen) {
            com.google.gson.JsonObject one = new com.google.gson.JsonObject();
            if (target instanceof forge.game.card.Card card) {
                one.addProperty("object", "card:" + card.getId());
                if (card.isPlaneswalker()) {
                    one.addProperty("lethal", card.getCurrentLoyalty());
                } else if (card.isCreature()) {
                    one.addProperty("lethal", Math.max(0, card.getLethalDamage()));
                }
            } else if (target instanceof Player who) {
                one.addProperty("object", host.objectIdOf("target:player:" + who.getId()));
            }
            targets.add(one);
        }
        for (int i = 0; i < chosen.size() - 1; i++) {
            int after = chosen.size() - 1 - i;
            if (!divide(ability, chosen.get(i), ability.getStillToDivide() - after, total, targets, i)) {
                return false;
            }
        }
        return finishDivision(ability);
    }

    /**
     * How much of a divided amount goes to `target` -- Forge's own
     * question (InputSelectTargets' "Select how much damage to deal
     * to ..."), in divideWords' words (spec 0113 W1-184): 1 up to [most].
     * One possible answer is not asked. Returns false if the player
     * backs out.
     */
    private boolean divide(SpellAbility ability, forge.game.GameObject target, int most, int total,
            com.google.gson.JsonArray targets, int at) {
        int left = ability.getStillToDivide();
        if (left <= 0) {
            return true;
        }
        if (most <= 1) {
            ability.addDividedAllocation(target, 1);
            return true;
        }
        String verb = switch (String.valueOf(ability.getApi())) {
            case "DealDamage" -> "damage to deal to ";
            case "PreventDamage" -> "damage to prevent to ";
            case "PutCounter" -> "counters to put on ";
            default -> "to distribute to ";
        };
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        com.google.gson.JsonArray values = new com.google.gson.JsonArray();
        for (int amount = 1; amount <= most; amount++) {
            labels.put("divide:" + amount, String.valueOf(amount));
            values.add(amount);
        }
        com.google.gson.JsonObject split = new com.google.gson.JsonObject();
        split.addProperty("total", total);
        split.addProperty("what", verb.startsWith("damage") ? "damage"
                : verb.startsWith("counters") ? "counters" : "amount");
        split.add("targets", targets);
        split.addProperty("at", at);
        split.add("values", values);
        com.google.gson.JsonObject how = new com.google.gson.JsonObject();
        how.add("divide", split);
        host.offerSubject(ability);
        // Spec 0113 (W1-184) -- "How much damage goes to Bob? (Five left to divide.)"
        String prompt = divideWords(String.valueOf(ability.getApi()), target instanceof forge.game.card.Card card
                ? ViewerSnapshot.nameFor(card, player.getView()) : String.valueOf(target), left);
        try {
            String choice = askArranged(how, "divideAsYouChoose", new java.util.ArrayList<>(labels.keySet()),
                    true, prompt, labels);
            if (DecisionGate.PASS.equals(choice)) {
                return false; // the game is over
            }
            ability.addDividedAllocation(target, Integer.parseInt(choice.substring("divide:".length())));
            return true;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        }
    }

    /**
     * Whatever is still undivided when targeting stops goes to the last
     * target chosen: all of it must be assigned (rule 601.2d), and with
     * no more targets there is nowhere else for it.
     */
    private static boolean finishDivision(SpellAbility ability) {
        if (!ability.isDividedAsYouChoose() || ability.getStillToDivide() <= 0) {
            return true;
        }
        java.util.List<forge.game.GameObject> chosen = new java.util.ArrayList<>(ability.getTargets());
        if (chosen.isEmpty()) {
            return true;
        }
        forge.game.GameObject last = chosen.get(chosen.size() - 1);
        Integer already = ability.getDividedValue(last);
        ability.addDividedAllocation(last, (already == null ? 0 : already) + ability.getStillToDivide());
        return true;
    }

    /**
     * Pay the mana — §6.91, and §6.189's warning.
     *
     * Forge's own human path, which lives in forge-game and takes
     * a plain PlayerController, so it is a delegation rather than
     * a reimplementation. It calls back into this controller for
     * the interactive part.
     *
     * §6.189 names "a mana ability played through the wrong path"
     * as one of four measured causes of an INFINITE LOOP: Forge's
     * 999-iteration safety valve is AI-only, so a human-shaped
     * controller that fails to pay is re-offered the same action
     * for ever, at full CPU, with no exception and no log line.
     * The worst measured case was 679,963 identical attempts with
     * targeting succeeding every time. That is why this is a
     * delegation to Forge's own path and not something clever.
     */
    @Override
    public boolean payManaCost(
            forge.card.mana.ManaCost toPay,
            forge.game.cost.CostPartMana costPartMana,
            SpellAbility sa,
            String prompt,
            forge.game.mana.ManaConversionMatrix matrix,
            boolean effect) {
        return forge.game.player.PlaySpellAbility.payManaCost(
                this, toPay, costPartMana, sa, player, prompt, matrix, effect);
    }

    /**
     * Passed for, with the OTHER player's spell or ability on the stack:
     * send the board first, so both see what was cast (owner 2026-10-22 --
     * a spell nobody could answer resolved before it was ever drawn, and
     * read as being skipped; the page holds it a moment). Both ways of
     * passing for a player come here (nothing at all to do, and the
     * player's stops) unless the stack rests first (spec 0105,
     * host.restBeforePass). Public: the stack is.
     */
    private void showTheirStack() {
        forge.game.zone.MagicStack stack = player.getGame().getStack();
        if (!stack.isEmpty() && stack.peekAbility().getActivatingPlayer() != null
                && !player.equals(stack.peekAbility().getActivatingPlayer())) {
            host.publishSnapshots();
        }
    }

    /**
     * THE PLAYER TAPS THE LANDS — §6.91, §6.105.
     *
     * Forge's human input asks for permanents one at a time and
     * offers automatic payment only as a BUTTON (InputPayMana's Auto,
     * which hands the payment to the AI's ComputerUtilMana.payManaCost).
     * Proxic has no such button and no computer player (forge-ai only
     * checks costs in test mode: payable, currentCost): the rules
     * enforce what is legal and the player decides everything the
     * rules leave open.
     *
     * Owner's framing, 2026-10-18: "we don't want to take
     * decisions away from the player, we want the rules to enforce
     * them."
     */
    @Override
    public boolean applyManaToCost(
            forge.game.mana.ManaCostBeingPaid toPay,
            SpellAbility ability,
            String prompt,
            forge.game.mana.ManaConversionMatrix matrix,
            boolean effect) {
        // Spec 0113 (W1-312) -- Forge's prompt that is only the card's name
        // ("Monitor Monitor (38)\n"): dropped, the pay window says what it is for.
        if (prompt != null && ability != null && ability.getHostCard() != null
                && PlainWords.tidy(prompt).equals(ability.getHostCard().getName())) {
            prompt = null;
        }
        try {
            return new ManaPayment(host, this, player, actedForSeat, authorisedSeat)
                    .pay(toPay, ability, effect, prompt);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        }
    }

    /**
     * §6.91 — FORGE decides what is affordable, not Proxic.
     *
     * Every cost type is refused loudly by default and the few
     * that are supported are overridden explicitly, so a cost this
     * adapter cannot represent stops the match and names itself
     * instead of being quietly paid.
     */
    @Override
    public forge.game.cost.CostDecisionMakerBase getCostDecisionMaker(
            Player payer, SpellAbility ability, boolean effect, String prompt) {
        // The host and both seats, because some costs are a real
        // choice -- which permanent a counter goes on -- and a cost
        // maker that cannot ask would have to guess.
        // Spec 0243 -- a payment whose questions were all asked before Forge
        // began it (payWhileResolving) keeps its answers.
        if (paying != null && paying.getPlayer() == payer && payingFor == ability) {
            return paying;
        }
        return host.costMove(new OneMove(new MatchCostDecision(
                payer, effect, ability, ability.getHostCard(),
                host, actedForSeat, authorisedSeat), payer, effect, ability));
    }

    /** Spec 0243 -- the payment being made while something resolves, its questions answered; null otherwise. */
    private OneMove paying;
    private SpellAbility payingFor;

    /**
     * Pay [cost] while something resolves (PlaySpellAbility
     * #payCostDuringAbilityResolve). Spec 0243: a cost of several parts
     * ("unless you sacrifice 3 creatures and pay 3 life") is one move as well.
     * Forge pays each part here as soon as it is decided, the mana last, so
     * every question is asked first, then the mana is paid on its own -- the
     * last thing that can be backed out of -- then Forge pays the rest with
     * the answers given.
     */
    private boolean payWhileResolving(forge.game.cost.Cost cost, SpellAbility sa, String prompt) {
        forge.game.cost.CostPartMana mana = cost.getCostMana();
        boolean due = mana != null && !mana.getMana().isZero();
        long others = cost.getCostParts().stream()
                .filter(part -> !(part instanceof forge.game.cost.CostPartMana)).count();
        if (others + (due ? 1 : 0) < 2) {
            return forge.game.player.PlaySpellAbility.payCostDuringAbilityResolve(this, player, cost, sa, prompt);
        }
        if (!cost.canPay(sa, player, true)) {
            return false;
        }
        forge.game.cost.Cost rest = cost.copyWithNoMana();
        rest.setMandatory(cost.isMandatory());
        OneMove move = new OneMove(new MatchCostDecision(player, true, sa, sa.getHostCard(), host,
                actedForSeat, authorisedSeat), player, true, sa);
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
                this, player, new forge.game.cost.Cost(mana.getMana(), false), sa, prompt)) {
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
        OneMove before = paying;
        SpellAbility beforeFor = payingFor;
        paying = move;
        payingFor = sa;
        try {
            return forge.game.player.PlaySpellAbility.payCostDuringAbilityResolve(this, player, rest, sa, prompt);
        } finally {
            paying = before;
            payingFor = beforeFor;
        }
    }

    private boolean onStack(SpellAbility begun) {
        for (forge.game.spellability.SpellAbilityStackInstance entry : player.getGame().getStack()) {
            if (entry.getSpellAbility() == begun) {
                return true;
            }
        }
        return false;
    }

    /**
     * Has the game moved?
     *
     * Deliberately coarse and deliberately FORGE's: turn, phase,
     * what is on the stack, what is in hand, what is on the
     * battlefield, how much mana is floating, and life. Any real action
     * changes at least one. Nothing here interprets the game --
     * it only asks whether it is the same game state as a moment
     * ago.
     */
    private String stateSignature() {
        forge.game.Game current = player.getGame();
        return current.getPhaseHandler().getTurn()
                + "/" + current.getPhaseHandler().getPhase()
                + "/" + current.getStack().size()
                + "/" + player.getCardsIn(forge.game.zone.ZoneType.Hand).size()
                + "/" + player.getCardsIn(forge.game.zone.ZoneType.Battlefield).size()
                + "/" + player.getManaPool().totalMana()
                + "/" + player.getLife();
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
    @Override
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
                        host.gate().ask(
                                actedForSeat,
                                authorisedSeat,
                                "chooseCardsToDiscardToMaximumHandSize",
                                new java.util.ArrayList<>(byId.keySet()),
                                true,
                                pending -> host.publishDecision(pending, labels)));

                forge.game.card.Card card = byId.get(choice);
                if (card == null && host.gate().closed()) {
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
     * Which replacement applies first — §6.105, AGENTS FORGE-RULE.
     *
     * When two effects both want to change the same event, the
     * affected player picks the order. It is MANDATORY: the game
     * cannot continue until one is chosen, so no pass is offered.
     *
     * Forge's own human path decides when it is a real choice and
     * this ports it, card numbers aside (Phase 9 Amendment 20, in
     * chooseReplacement): one option is not a choice, and
     * neither is a list whose entries all read the same — that is
     * the same effect reached more than once, and asking would be
     * asking which of two identical things you prefer. Anything
     * else goes to the player.
     */
    @Override
    public forge.game.replacement.ReplacementEffect chooseSingleReplacementEffect(
            List<forge.game.replacement.ReplacementEffect> possible) {
        forge.game.replacement.ReplacementEffect chosen = chooseReplacement(possible);
        // Spec 0080 -- a prevention chosen: the damage it is about to stop is noted.
        try {
            host.replacementChosen(chosen);
        } catch (RuntimeException e) {
            System.err.println("proxic: prevented damage not noted: " + e);
        }
        return chosen;
    }

    private forge.game.replacement.ReplacementEffect chooseReplacement(
            List<forge.game.replacement.ReplacementEffect> possible) {
        if (possible == null || possible.isEmpty()) {
            return null;
        }
        forge.game.replacement.ReplacementEffect first = possible.get(0);
        if (possible.size() == 1) {
            return first;
        }
        // Phase 9 Amendment 20: "the same" means the same words, without
        // Forge's card numbers -- two Leylines of the Void read "Leyline of
        // the Void (37) - ..." and "(10) - ...", and were asked.
        String firstText = withoutCardNumbers(String.valueOf(first));
        boolean allTheSame = possible.stream()
                .allMatch(effect -> effect == first || firstText.equals(withoutCardNumbers(String.valueOf(effect))));
        if (allTheSame) {
            sameNotAsked(possible);
            return first;
        }
        // Spec 0258 item 16 (Decision 125, RULES_COVERAGE "answered without
        // asking") -- a battle entering: its protector and its defense
        // counters both happen whichever goes first, so the order is not
        // asked. Only this pair; any other "which first" still asks.
        forge.game.replacement.ReplacementEffect protector = battleProtectorOfPair(possible);
        if (protector != null) {
            return protector;
        }

        java.util.LinkedHashMap<String, forge.game.replacement.ReplacementEffect> byId =
                new java.util.LinkedHashMap<>();
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        for (forge.game.replacement.ReplacementEffect effect : possible) {
            String id = "replacement:" + byId.size();
            byId.put(id, effect);
            // Spec 0113 (W1-185, W1-255) -- "Leyline of the Void: If a card would ...".
            labels.put(id, withoutCardNumbers(String.valueOf(effect)).replaceFirst(" - ", ": "));
        }

        try {
            String choice =
                    host.gate().ask(
                            actedForSeat,
                            authorisedSeat,
                            "chooseSingleReplacementEffect",
                            new java.util.ArrayList<>(byId.keySet()),
                            true,
                            pending -> host.publishDecision(pending, labels));
            forge.game.replacement.ReplacementEffect chosen = byId.get(choice);
            // The gate refuses a pass on a mandatory decision, so
            // a miss here means the list moved underneath us. The
            // first is then the only answer that is certainly
            // still valid, and returning null would strand the
            // game.
            return chosen == null ? first : chosen;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return first;
        }
    }

    /**
     * Spec 0258 item 16 -- the protector of a battle entering (Invasion of
     * Zendikar), when the only two effects are that battle's own: choosing
     * its protector and entering with its defense counters; else null.
     */
    static forge.game.replacement.ReplacementEffect battleProtectorOfPair(
            List<forge.game.replacement.ReplacementEffect> possible) {
        if (possible.size() != 2) {
            return null;
        }
        forge.game.card.Card battle = possible.get(0).getHostCard();
        if (battle == null || !battle.isBattle() || possible.get(1).getHostCard() != battle) {
            return null;
        }
        forge.game.replacement.ReplacementEffect protector = null;
        boolean counters = false;
        for (forge.game.replacement.ReplacementEffect effect : possible) {
            SpellAbility does = effect.getOverridingAbility();
            if (effect.hasParam("BattleProtector")) {
                protector = effect;
            } else if (does != null && does.getApi() == forge.game.ability.ApiType.PutCounter
                    && "DEFENSE".equals(does.getParam("CounterType"))) {
                counters = true;
            }
        }
        return counters ? protector : null;
    }

    /** "Leyline of the Void (37) - If a card..." -> "Leyline of the Void - If a card...". */
    public static String withoutCardNumbers(String text) {
        return text == null ? "" : text.replaceAll(" \\(\\d+\\)", "");
    }

    /**
     * Phase 9 Amendment 20 -- identical choices are not asked. Spec 0083
     * (17, owner): nor told -- the grey "they do the same thing here, so the
     * order doesn't matter" notice is gone; the card's own move shows what
     * happened, and the effects' permanents pulse gold (Causes#pulseFor).
     */
    private void sameNotAsked(List<forge.game.replacement.ReplacementEffect> possible) {
        java.util.List<forge.game.card.Card> hosts = new java.util.ArrayList<>();
        for (forge.game.replacement.ReplacementEffect effect : possible) {
            hosts.add(effect.getHostCard());
        }
        host.sameReplaced(hosts);
    }

    /**
     * Which KIND of counter — PHASE_06 §6.50, FORGE-RULE.
     *
     * Reached by cards that put, move or remove a counter without
     * naming which one, and it is a real decision with real
     * consequences: a +1/+1 counter and a -1/-1 counter on the
     * same creature annihilate, a charge counter spent is a charge
     * counter gone. Nothing here reasons about which counter is
     * better, and nothing picks on the player's behalf.
     *
     * FORGE chooses the candidates. Every call site builds the
     * list from what that effect and that permanent actually allow,
     * and several of them collapse a single candidate before asking
     * at all — which is why a one-option list is answered here
     * rather than published: the call sites that do ask with one
     * option are asking a question with one answer.
     *
     * The prompt is Forge's own localised text, passed through
     * because it is the only thing that says WHY the choice is
     * being made.
     *
     * The survey found this one. Three decks drove 1,814 decisions
     * and reached exactly one unimplemented kind, this — Legion
     * Warboss's mentor trigger on a creature already carrying
     * counters.
     */
    @Override
    public forge.game.card.CounterType chooseCounterType(
            List<forge.game.card.CounterType> options,
            forge.game.spellability.SpellAbility sa,
            String prompt,
            java.util.Map<String, Object> params) {
        if (options == null || options.isEmpty()) {
            return null;
        }
        forge.game.card.CounterType first = options.get(0);
        if (options.size() == 1) {
            return first;
        }

        java.util.LinkedHashMap<String, forge.game.card.CounterType> byId =
                new java.util.LinkedHashMap<>();
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        for (forge.game.card.CounterType type : options) {
            // §6.46 — typed, like every other object id. A counter
            // name is not a number, but the prefix is what tells a
            // client what it is answering about.
            String id = "counter:" + type.getName();
            byId.put(id, type);
            // Spec 0113 (W1-186, W1-256) -- "+1/+1 counter", "charge counter", never "Blood_token".
            labels.put(id, PlainWords.counterName(type.getName()) + " counter");
        }

        try {
            String choice =
                    host.gate().ask(
                            actedForSeat,
                            authorisedSeat,
                            "chooseCounterType",
                            new java.util.ArrayList<>(byId.keySet()),
                            true,
                            // Phase 9 Amendment 20: without Forge's card numbers.
                            withoutCardNumbers(prompt),
                            pending -> host.publishDecision(pending, labels));
            forge.game.card.CounterType chosen = byId.get(choice);
            // Mandatory, so the gate refused a pass. A miss means
            // the candidates moved; the first is then the only
            // answer still certainly valid, and returning null
            // would strand the effect mid-resolution.
            return chosen == null ? first : chosen;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return first;
        }
    }

    /**
     * "Choose one —" — PHASE_06 §6.50, FORGE-RULE.
     *
     * Modal cards: Abrade either destroys an artifact or burns a
     * creature, and which one is the entire decision the card
     * exists to offer. Nothing here reads the modes or reasons
     * about which is better. FORGE supplies the list, already
     * narrowed to the modes that are legal right now, and the
     * player picks from it.
     *
     * A PORT of Forge's own human loop, and its two edges are not
     * obvious:
     *
     * `min` MODES ARE COMPULSORY AND THE REST ARE NOT. Escalate and
     * entwine cards let you take more than the minimum, so the
     * first `min` questions refuse a pass and the ones after it
     * accept one — passing means "that is all the modes I want",
     * which is a real and ordinary answer, not a cancel.
     *
     * `allowRepeat` decides whether a mode can be taken twice. When
     * it cannot, a chosen mode leaves the list, so the second
     * question is a shorter one.
     */
    @Override
    public List<forge.game.spellability.AbilitySub> chooseModeForAbility(
            forge.game.spellability.SpellAbility sa,
            List<forge.game.spellability.AbilitySub> possible,
            int min,
            int num,
            boolean allowRepeat) {
        if (possible == null || possible.isEmpty()) {
            return null;
        }
        // Spec 0104 (owner, Q1 A) -- no shortcut: Izzet Charm with nothing
        // to counter and no small creature offers one mode, and that mode
        // is asked, lit alone. When the card's own text takes every mode
        // the modes are still asked one by one (decision default, spec
        // 0104), so the player sees and clicks each.

        List<forge.game.spellability.AbilitySub> remaining =
                new java.util.ArrayList<>(possible);
        List<forge.game.spellability.AbilitySub> chosen = new java.util.ArrayList<>();
        int spentPawprint = 0;

        for (int round = 0; round < num; round++) {
            if (sa.hasParam("Pawprint")) {
                // A budget rather than a count: each mode costs
                // some of it, so the modes that no longer fit stop
                // being offered. Forge's rule, ported whole.
                final int spent = spentPawprint;
                remaining.removeIf(mode -> pawprintOf(mode) > num - spent);
            }
            if (remaining.isEmpty()) {
                break;
            }

            java.util.LinkedHashMap<String, forge.game.spellability.AbilitySub> byId =
                    new java.util.LinkedHashMap<>();
            java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
            for (forge.game.spellability.AbilitySub mode : remaining) {
                // §6.46 — typed, and indexed because two modes of
                // one card can read the same and still be distinct.
                // Spec 0180b -- the card's id only when the chooser may know
                // it: Library of Lat-Nam's opponent picks while it is still
                // in its caster's hand.
                String id = modeId(byId.size(), sa.getHostCard(), player);
                byId.put(id, mode);
                labels.put(id, mode.toUnsuppressedString());
            }

            // The first `min` cannot be declined; the rest can.
            boolean mandatory = round < min;
            // Spec 0180 (Decision 55) -- except that the caster may cancel
            // the cast at its first pick: then "no" backs out of the spell.
            boolean cancels = cancelsAtModes(sa, player, castingAtPriority, round, min);
            String prompt = mandatory
                    ? "Choose a mode for " + sa.getHostCard().getName() + "."
                    : "Choose another mode for " + sa.getHostCard().getName()
                            + ", or pass to take no more.";

            forge.game.spellability.AbilitySub picked;
            // Phase 9 Amendment 21: how many, so the window can count and
            // the player can tick them all at once.
            com.google.gson.JsonObject before = host.arrange();
            host.arranging(modesLayout(sa, remaining, chosen, min, num, allowRepeat, spentPawprint, possible));
            // Spec 0173 (Decision 35) -- which card the modes are for, so the
            // window points at it (Abrade in the hand, lifted, before it is cast).
            // Spec 0180b -- another player's card is named as this chooser may
            // know it (never its id while it is in a hand, nor its payment).
            host.offerSubject(sa, choosesOwn(sa.getHostCard(), player) ? null : player.getView());
            if (cancels) {
                host.subjectBacksOutOfCast(sa.getHostCard());
            }
            try {
                String choice =
                        host.gate().ask(
                                actedForSeat,
                                authorisedSeat,
                                "chooseModeForAbility",
                                new java.util.ArrayList<>(byId.keySet()),
                                mandatory && !cancels,
                                prompt,
                                pending -> host.publishDecision(pending, labels));
                if (cancels && DecisionGate.PASS.equals(choice)) {
                    // Spec 0180 -- Cancel: the card stays in hand, nothing paid.
                    throw new ModeCancelled();
                }
                if (DecisionGate.PASS.equals(choice)) {
                    // Only reachable when this one was optional:
                    // the gate refuses a pass on a mandatory
                    // decision. "No more modes" ends the choosing.
                    break;
                }
                picked = byId.get(choice);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                picked = null;
            } finally {
                host.arranging(before);
            }

            if (picked == null) {
                // Mandatory and unanswerable, or interrupted. The
                // first remaining mode is the only answer still
                // certainly legal, and a modal spell with no mode
                // would strand mid-resolution.
                if (!mandatory) {
                    break;
                }
                picked = remaining.get(0);
            }

            if (!allowRepeat) {
                remaining.remove(picked);
            }
            if (picked.hasParam("Pawprint")) {
                spentPawprint += pawprintOf(picked);
            }
            chosen.add(picked);
        }
        return chosen;
    }

    /**
     * How big is the X — PHASE_06 §6.91, §6.105, FORGE-RULE.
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
    @Override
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

        // Spec 0201 (Decision 71) -- Pain's Reward's starting bid. Forge's
        // BidLifeEffect asks it while the spell RESOLVES ("You start the
        // bidding with a bid of any number": the caster must open, 0 is a
        // bid) and unboxes the answer into an int, so a null is a
        // NullPointerException that ends the game. Nothing is being cast,
        // so there is nothing for a pass to unwind: no Pass. Only this
        // opening bid -- topping the bid is confirmBidAction (a yes/no,
        // optional as the card says) and then chooseNumber.
        boolean bid = isStartingBid(ability);
        // Spec 0204 (Decision 73, Canvas 28 A) -- an optional extra cost paid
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
            // §6.46 — typed, so a client can tell a number from a
            // card id that happens to look like one.
            String id = "number:" + value;
            byId.put(id, value);
            labels.put(id, bid ? "Bid " + value + " life"
                    : extra ? extraLabel(value) : announce + " = " + value);
        }
        // Phase 9 Amendment 14 -- the dial: what each X costs, which of
        // them the mana that can be made covers (the rest stay choosable,
        // marked), and the values themselves.
        String manaCost = cost == null ? null : cost.getTotalMana().toString();
        boolean priced = "X".equals(announce) && manaCost != null && manaCost.contains("{X}");
        int canMake = availableMana();
        java.util.Map<String, String> costs = new java.util.HashMap<>();
        java.util.Set<String> unpayable = new java.util.HashSet<>();
        // Spec 0204 -- an extra cost: the spell's own mana (none for a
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
        host.offerSubject(ability);
        host.offerCosts(costs);
        host.offerUnpayable(unpayable);
        String oracle = ability.getHostCard().getOracleText();
        com.google.gson.JsonObject how = numberLayout(byId.values(),
                priced || extraEach != null ? canMake : null, null, extra ? extraEach : null,
                bid ? bidSentence(oracle)
                        : extra ? NumberCosts.sentence(oracle, "\\bany number of times\\b|\\bup to \\w+ times\\b")
                        : NumberCosts.sentence(oracle, "\\b" + java.util.regex.Pattern.quote(announce) + "\\b"));
        if (bid) {
            // What is being counted, for the page's words (spec 0201):
            // "Your starting bid", "Bid N life", opening at 0.
            how.getAsJsonObject("number").addProperty("counts", "bid");
        } else if (extra) {
            // Spec 0204: "Pay the extra cost how many times?", opening at 0.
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
            String choice = askArranged(how, "announceRequirements", new java.util.ArrayList<>(byId.keySet()),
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
     * Spec 0201 -- is this announce the opening bid of a life auction?
     * Forge's BidLifeEffect is the only caller of announceRequirements for
     * a BidLife ability (its StartBidding$ Any; Pain's Reward at the pin),
     * and it asks during resolution, never while casting.
     */
    static boolean isStartingBid(SpellAbility ability) {
        return ability != null && ability.getApi() == forge.game.ability.ApiType.BidLife;
    }

    /**
     * Spec 0204 -- is this announce an optional extra cost paid any number of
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

    /** Spec 0204 -- an extra-cost option's words: "None", "Pay it once", "Pay it twice", "Pay it 3 times". */
    static String extraLabel(int times) {
        return times == 0 ? "None"
                : times == 1 ? "Pay it once"
                : times == 2 ? "Pay it twice"
                : "Pay it " + PlainWords.number(times) + " times";
    }

    /**
     * Spec 0204 -- the extra cost paid once, as the engine has it: the card's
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
     * Spec 0204 -- what is paid besides the extra cost asked now: the spell's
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

    /**
     * Spec 0267 item 5 (Decision 138 Q4 B) -- what each target after the first
     * adds to [ability]'s cost, as a mana cost ("{1}", "{W}{U}"), or null: a
     * spell whose own card raises its cost per target beyond the first --
     * Forge's RaiseCost rule on the card itself whose amount is strive's or
     * counts the spell's targets less one (Fireball, Officious Interrogation),
     * its Cost$ ({1} when it names none). A fact from the card's rules (as
     * raiseFor reads them), never its words; no card is named here.
     */
    static String perTargetCost(SpellAbility ability) {
        SpellAbility root = ability == null ? null : ability.getRootAbility();
        if (root == null || !root.isSpell() || root.getHostCard() == null) {
            return null;
        }
        for (forge.game.staticability.StaticAbility st : root.getHostCard().getStaticAbilities()) {
            if (!st.checkMode(forge.game.staticability.StaticAbilityMode.RaiseCost)
                    || !"Card.Self".equals(st.getParam("ValidCard"))) {
                continue;
            }
            String amount = st.getParamOrDefault("Amount", "");
            String counted = st.hasSVar(amount) ? st.getSVar(amount)
                    : root.getHostCard().hasSVar(amount) ? root.getHostCard().getSVar(amount) : "";
            if ("Strive".equals(amount) || counted.startsWith("TargetedObjects$Amount/Minus.1")) {
                StringBuilder cost = new StringBuilder();
                for (String shard : st.getParamOrDefault("Cost", "1").trim().split("\\s+")) {
                    cost.append('{').append(shard).append('}');
                }
                return cost.toString();
            }
        }
        return null;
    }

    /** Spec 0204 -- the host card's RaiseCost ability counted by [announce] (its Amount$), or null. */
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
     * Spec 0201 -- the card's own words about the bid: its sentence that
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
     * Phase 9 W-12 (Amendment 16) -- what the name-a-card window needs: its
     * title from the effect's own restriction ("Name a nonland card"), the
     * card's sentence about the name, and the cards this player can see
     * (on the battlefield, in a graveyard, face up in exile) whose names
     * the effect allows, by object id.
     */
    private com.google.gson.JsonObject nameLayout(SpellAbility sa, java.util.Set<String> allowed) {
        com.google.gson.JsonObject name = new com.google.gson.JsonObject();
        String desc = sa == null ? null : sa.getParam("ValidDescription");
        // Spec 0113 (W1-188, W1-268) -- Forge's ValidDescription through humanise; "a" / "an" by its sound.
        name.addProperty("title", desc == null || desc.isBlank() ? "Name a card"
                : "Name " + PlainWords.withArticle(PlainWords.lower(PlainWords.humanise(desc.trim()))) + " card");
        String says = sa == null || sa.getHostCard() == null ? null
                : NumberCosts.sentence(sa.getHostCard().getOracleText(),
                        "chosen name|that name|the named|with the name");
        if (says != null) {
            name.addProperty("says", says);
        }
        com.google.gson.JsonArray objects = new com.google.gson.JsonArray();
        for (Player owner : player.getGame().getPlayers()) {
            for (forge.game.zone.ZoneType zone : java.util.List.of(forge.game.zone.ZoneType.Battlefield,
                    forge.game.zone.ZoneType.Graveyard, forge.game.zone.ZoneType.Exile)) {
                for (forge.game.card.Card card : owner.getCardsIn(zone)) {
                    if (!card.isFaceDown() && allowed.contains(card.getName())) {
                        objects.add("card:" + card.getId());
                    }
                }
            }
        }
        name.add("objects", objects);
        com.google.gson.JsonObject how = new com.google.gson.JsonObject();
        how.add("name", name);
        return how;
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
        if (max != Integer.MAX_VALUE && max - min <= OFFER_LIMIT) {
            return max;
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
        return Math.min(max, min + Math.min(window, OFFER_LIMIT));
    }

    /**
     * How much mana could be made right now: what is floating, and one
     * for each permanent with a mana ability Forge says can be played.
     * An over-estimate (colours, and what the cost needs, are not
     * reasoned about) -- see ceilingFor.
     */
    private int availableMana() {
        int available = player.getManaPool().totalMana();
        for (forge.game.card.Card card
                : player.getCardsIn(forge.game.zone.ZoneType.Battlefield)) {
            for (forge.game.spellability.SpellAbility mana : card.getManaAbilities()) {
                mana.setActivatingPlayer(player);
                if (mana.canPlay(true)) {
                    available++;
                    break;
                }
            }
        }
        return available;
    }

    /**
     * Phase 9 Amendment 14 -- what the page's dial needs besides the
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

    /** One question, asked with [how] laid out for the page. */
    private String askArranged(com.google.gson.JsonObject how, String kind, java.util.List<String> ids,
            boolean mandatory, String prompt, java.util.Map<String, String> labels) throws InterruptedException {
        com.google.gson.JsonObject before = host.arrange();
        host.arranging(how);
        try {
            return host.gate().ask(actedForSeat, authorisedSeat, kind, ids, mandatory, prompt,
                    pending -> host.publishDecision(pending, labels));
        } finally {
            host.arranging(before);
        }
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
     * The delayed reveal, as a sentence for the prompt.
     *
     * Always in our own words, "You are looking at ..." -- see
     * revealedWords. Forge supplies a prefix only for a search (a
     * library search's "Evolving Wilds - Looking at cards in ";
     * Forge's single-zone DelayedReveal constructor drops it), and
     * it was used until 2026-12-07 (owner, "Check and fix"): the
     * prompt read "Evolving Wilds: Looking at cards in Island, ..."
     * and the search tray, which cuts the list off, showed "... then
     * shuffle. Evolving Wilds:." -- Forge's words, half cut. Proved by
     * scripts/check-search-words.py.
     *
     * Empty when there is nothing to show, which is the common
     * case: most choices have no reveal attached.
     */
    /**
     * Spec 0205 -- a revealed card's name: a face-down card stays "Face-down
     * card"; a face-up one is named, a locked Room by its own name (its
     * current name is empty, which once read as "face down").
     */
    public static String revealName(forge.game.card.CardView card) {
        if (card.isFaceDown()) {
            return "Face-down card";
        }
        String name = ViewerSnapshot.cardName(card);
        return name == null || name.isEmpty() ? "Face-down card" : name;
    }

    static String revealed(forge.game.player.DelayedReveal reveal) {
        if (reveal == null || reveal.getCards() == null || reveal.getCards().isEmpty()) {
            return "";
        }
        java.util.List<String> names = new java.util.ArrayList<>();
        // Shown to this player, so the name -- without Forge's internal number.
        // Spec 0205: an empty name is not "face down" (a locked Room's is
        // empty); a face-down card is named only as this player may know it.
        reveal.getCards().forEach(card -> names.add(revealName(card)));

        // This is built for "look at the top seven", where naming
        // them all is the point. A library search hands over the
        // whole library -- fifty-six names measured, which buries
        // the question underneath its own context and repeats most
        // of the options. Spec 0267 (Decision 138 Q3 A, B-03): past
        // REVEAL_LIMIT nothing is said at all (it ended "... and 44
        // more", and the search tray threw it away); the cards a
        // player may actually TAKE are the options, never capped, and
        // the tray shows every card.
        if (names.size() > REVEAL_LIMIT) {
            return "";
        }
        return revealedWords(null, names);
    }

    /**
     * Spec 0113 (W1-189, W1-253, W1-310) -- "You are looking at Island,
     * Impulse and Forest." ([prefix] Forge's own, its colon dropped; blank:
     * ours). Every card is named (spec 0267: no "and 44 more").
     */
    public static String revealedWords(String prefix, java.util.List<String> names) {
        String p = prefix == null || prefix.isBlank() ? "You are looking at" : prefix.trim().replaceAll(":$", "");
        return p + " " + PlainWords.and(names) + ".";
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
    @Override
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
    private <T extends forge.game.GameEntity> java.util.List<T> chooseEntities(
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
        if (optionList.anyMatch(this::outsideTheirGame)) {
            forge.util.collect.FCollection<T> inside = new forge.util.collect.FCollection<>();
            optionList.forEach(one -> {
                if (!outsideTheirGame(one)) {
                    inside.add(one);
                }
            });
            return chooseEntities(inside, Math.min(min, inside.size()), max, delayedReveal, sa, title, pay);
        }
        // Shown with the first question only. Repeating seven card
        // names above every pick is noise, and the player has
        // already read them.
        String context = revealed(delayedReveal);
        // Phase 9 W-10 -- Fact or Fiction's split: the cards are picked
        // for pile 1 one at a time; the page shows both piles. W-09 -- a
        // search, the top few, another player's hand: the cards as
        // pictures in the tray.
        java.util.List<T> list = new java.util.ArrayList<>();
        optionList.forEach(list::add);
        com.google.gson.JsonObject how = null;
        if (sa != null && sa.getApi() == forge.game.ability.ApiType.TwoPiles) {
            how = layout("split", "piles");
            pilesSay(sa, how);
        } else {
            String zone = zoneToShow(list);
            if (zone != null) {
                how = layout("zone", zone);
                whoseLibrary(zone, list, how);
            }
        }
        // Spec 0071 -- the picks so far stay in the window, signed, and can
        // be taken back; not where that would be wrong (CostPicks.takesBack).
        com.google.gson.JsonObject outer = how != null ? how : host.arrange();
        boolean split = outer != null && outer.has("split");
        String to = outer != null && outer.has("to") ? outer.get("to").getAsString() : null;
        CostPicks.Pay signed = CostPicks.takesBack(
                Math.min(max, list.size()), cardsAmong(list).size() == list.size(),
                split ? "split" : to != null ? "to" : null, to) ? pay : null;
        if (how == null) {
            // Spec 0264 item 3 -- Brainstorm's put-back says its count itself ("Put 2 cards ...").
            return pickSeveral("chooseEntitiesForEffect", optionList, min, max, title, context,
                    "top".equals(to) ? null : "or pass", signed);
        }
        return shownNow(cardsAmong(list), how,
                () -> pickSeveral("chooseEntitiesForEffect", list, min, max, title, context, "or pass", signed));
    }

    /**
     * Several of `options`, one question per pick, between min and max --
     * the loop chooseEntitiesForEffect, sacrifice, destroy, enlist, exert,
     * reveal, splice, discard-unless-type and others share. Each
     * pick is its own question of `kind`, so the board answers it with a
     * click and the record sees which question it was.
     */
    private <T extends forge.game.GameEntity> java.util.List<T> pickSeveral(
            String kind, Iterable<T> options, int min, int max, String title, String context) {
        return pickSeveral(kind, options, min, max, title, context, "or pass");
    }

    /** The same, with what ends the picking named as the page names it ("then Done"). */
    private <T extends forge.game.GameEntity> java.util.List<T> pickSeveral(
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
    private <T extends forge.game.GameEntity> java.util.List<T> pickSeveral(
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
                    host.offerPicking(CostPicks.picking(pay, pickedCards, player.getView(), min, max));
                }
                try {
                    String choice =
                            host.gate().ask(
                                    actedForSeat,
                                    authorisedSeat,
                                    kind,
                                    answers,
                                    mandatory,
                                    prompt,
                                    pending -> host.publishDecision(pending, labels));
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
        host.offerPicking(CostPicks.picking(pay, pickedCards, player.getView(), min, max));
        try {
            String choice = host.gate().ask(actedForSeat, authorisedSeat, kind,
                    CostPicks.answers(labels.keySet(), pickedIds), false, title,
                    pending -> host.publishDecision(pending, labels));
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
    @Override
    public forge.game.card.CardCollectionView choosePermanentsToSacrifice(
            SpellAbility sa, int min, int max, forge.game.card.CardCollectionView valid, String message) {
        return choosePermanents("choosePermanentsToSacrifice", "Sacrifice", sa, min, max, valid, message);
    }

    /** Destroying your own permanents of your choice -- the same question (0001 D1). */
    @Override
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
        host.offerSubject(sa, player.getView());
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
            host.offerSacrificeTurns(SacrificeTurns.facts(player.getGame(), sa, player,
                    each -> each.getController() instanceof MatchController asked
                            ? asked.authorisedSeat : host.seatOf(each.getOriginalLobbyPlayer()),
                    each -> host.seatOf(each.getOriginalLobbyPlayer())));
        }
        forge.game.card.CardCollection chosen;
        try {
            chosen = new forge.game.card.CardCollection(pickSeveral(kind, valid, least, most, title, ""));
        } finally {
            if (sacrifice) {
                host.offerSacrificeTurns(null);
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
    @Override
    public forge.game.card.CardCollectionView chooseCardsForCost(
            forge.game.card.CardCollectionView options, SpellAbility sa,
            forge.game.cost.CostPartWithList cost, int amount, boolean isOptional, String prompt) {
        if (amount <= 0) {
            return forge.game.card.CardCollection.EMPTY;
        }
        if (paying != null && paying.asked(cost)) {
            return paying.cardsFor(cost); // spec 0243: chosen before any part was paid
        }
        if (options == null || options.size() < amount) {
            return null;
        }
        host.offerSubject(sa, player.getView());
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
            host.offerPicking(CostPicks.picking(pay, chosen, player.getView()));
            try {
                String choice = host.gate().ask(actedForSeat, authorisedSeat, "chooseCardsForCost",
                        CostPicks.answers(byId.keySet(), picked), !mayPass,
                        line + count + (mayPass && !saysOr ? " Or pass and don't pay." : ""),
                        pending -> host.publishDecision(pending, labels));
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
     * How many times to pay a keyword's extra cost -- Phase 8, 104 cards:
     * Multikicker (Everflowing Chalice), Replicate, Squad; and, for "up to
     * once" (Offspring, Casualty, Conspire -- Forge's addKeywordCost
     * routes here with max 1), yes or no. A port of Forge's human
     * controller: a pass is none. The counts offered grow with what the
     * board can pay, as for X (ceilingFor). Was a loud stub.
     */
    @Override
    public int chooseNumberForKeywordCost(SpellAbility sa, forge.game.cost.Cost cost,
            forge.game.keyword.KeywordInterface keyword, String prompt, int max) {
        if (max <= 0) {
            return 0;
        }
        host.offerSubject(sa);
        String what = prompt == null || prompt.isBlank() ? keyword.getTitle() : prompt;
        if (max == 1) {
            return askYesNo("chooseNumberForKeywordCost", what, false) ? 1 : 0;
        }
        int ceiling = ceilingFor(0, max);
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        java.util.List<Integer> values = new java.util.ArrayList<>();
        // Phase 9 Amendment 14 -- each count's whole cost (the spell's own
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
        host.offerCosts(costs);
        host.offerUnpayable(unpayable);
        com.google.gson.JsonObject how = numberLayout(values, each == null ? null : canMake,
                keyword.getKeyword() == null ? null : keyword.getKeyword().toString(), each,
                NumberCosts.sentence(sa.getHostCard().getOracleText(), "kicked|for each time"));
        try {
            String choice = askArranged(how, "chooseNumberForKeywordCost", new java.util.ArrayList<>(labels.keySet()),
                    false, what + ": how many times?", labels);
            return choice == null || !choice.startsWith("number:") ? 0 : Integer.parseInt(choice.substring(7));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return 0;
        }
    }

    /**
     * "Add N mana in any combination of colours" -- Phase 8, 88 cards
     * (Manamorphose, Firebrand Archer...). Forge's human screen spreads N
     * among the colours, each at most once when they must differ; here, one
     * mana at a time: "First of 2 mana: which color?". Was a loud stub.
     */
    @Override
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
            // Spec 0113 (W1-193) -- "First of 2 mana: which color?"
            String answer = askOne("specifyManaCombo", manaComboWords(source, n, manaAmount, different), labels, true);
            String id = answer == null ? labels.keySet().iterator().next() : answer;
            result.merge(Byte.parseByte(id.substring("color:".length())), 1, Integer::sum);
        }
        return result;
    }

    /**
     * Which of a spell's targets to change -- Phase 8, 43 cards (Spellskite,
     * Deflecting Swat: "change the target of target spell to this"). Forge's
     * human controller asks only when the spell has two or more; here one
     * is asked too (spec 0104), each option the targeted object itself,
     * labelled "Savannah Lions (targeted by Arc Lightning)". Was a loud stub.
     */
    @Override
    public org.apache.commons.lang3.tuple.Pair<forge.game.spellability.SpellAbilityStackInstance, forge.game.GameObject>
            chooseTarget(SpellAbility sa,
                    List<org.apache.commons.lang3.tuple.Pair<forge.game.spellability.SpellAbilityStackInstance,
                            forge.game.GameObject>> allTargets) {
        if (allTargets == null || allTargets.isEmpty()) {
            return null;
        }
        // Spec 0104 (owner, Q1 A) -- one possible target to change is asked
        // too (Spellskite on a one-target spell): lit alone, clicked.
        // Each option IS the object targeted -- "card:N" or "player:N" -- so the
        // board lights it and a click answers. Two Lions targeted read the
        // same in words ("Savannah Lions (targeted by Arc Lightning)"); on the board
        // they are two different cards.
        java.util.LinkedHashMap<String, Integer> byId = new java.util.LinkedHashMap<>();
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        for (int n = 0; n < allTargets.size(); n++) {
            forge.game.GameObject it = allTargets.get(n).getRight();
            String id = it instanceof forge.game.card.Card card ? "card:" + card.getId()
                    : it instanceof Player p ? "player:" + p.getId() : "target:" + n;
            if (byId.containsKey(id)) {
                id = id + ":" + n; // the same object in two places of one spell
            }
            String name = it instanceof forge.game.card.Card card
                    ? ViewerSnapshot.nameFor(card, player.getView()) : String.valueOf(it);
            String spell = allTargets.get(n).getLeft().getSourceCard() == null ? "the spell"
                    : allTargets.get(n).getLeft().getSourceCard().getName();
            byId.put(id, n);
            labels.put(id, name + " (targeted by " + spell + ")");
        }
        host.offerSubject(sa, player.getView());
        try {
            String choice = host.gate().ask(actedForSeat, authorisedSeat, "chooseTarget",
                    new java.util.ArrayList<>(byId.keySet()), true,
                    sa.getHostCard() == null ? "Which target will you change?"
                            : sa.getHostCard().getName() + ": which target will you change?",
                    pending -> host.publishDecision(pending, labels));
            Integer picked = byId.get(choice);
            return allTargets.get(picked == null ? 0 : picked);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return allTargets.get(0);
        }
    }

    /**
     * A vote -- Phase 8, 37 cards (Council's Judgment, Expropriate, the
     * Will of the council and Council's dilemma cards). A port of Forge's
     * human controller: a vote between named choices is "choose what it
     * does", one between things on the board is "choose one" -- both already
     * answered. Forge counts the votes and tells everyone. Was a loud stub.
     */
    @Override
    public Object vote(SpellAbility sa, String prompt, List<Object> options,
            com.google.common.collect.ListMultimap<Object, Player> votes, Player forPlayer, boolean optional) {
        // Spec 0243 (Decision 106, S7 A) -- whose vote it is: theirs, or with
        // Illusion of Choice another player's that this one chooses.
        host.voteOf(sa, seatOfPlayer(forPlayer), player.getView());
        try {
            return castVote(sa, options, optional);
        } finally {
            host.voteOf(null, 0, null);
        }
    }

    private Object castVote(SpellAbility sa, List<Object> options, boolean optional) {
        // Forge's prompt is "Council's Judgment (47) Vote:" -- its own card
        // number has no place on the page. A vote comes from a resolving
        // spell or ability, so the card's name is public.
        String asked = sa.getHostCard().getName() + ": vote for one.";
        if (sa.hasParam("Choices")) {
            List<SpellAbility> modes = new java.util.ArrayList<>();
            for (Object o : options) {
                if (o instanceof SpellAbility mode) {
                    modes.add(mode);
                }
            }
            List<SpellAbility> chosen = chooseSpellAbilitiesForEffect(modes, sa, asked, 1, null);
            return chosen.isEmpty() ? null : chosen.get(0);
        }
        forge.util.collect.FCollection<forge.game.GameEntity> entities = new forge.util.collect.FCollection<>();
        for (Object o : options) {
            if (o instanceof forge.game.GameEntity entity) {
                entities.add(entity);
            }
        }
        return chooseOne(entities, null, sa, asked, optional, false);
    }

    /**
     * One of several labelled choices, by index, or -1 for a pass --
     * the shape the ports below share.
     */
    private int askIndex(String kind, java.util.List<String> texts, boolean mandatory, String prompt) {
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        for (int i = 0; i < texts.size(); i++) {
            labels.put(kind + ":" + i, texts.get(i));
        }
        try {
            String choice = host.gate().ask(
                    actedForSeat, authorisedSeat, kind,
                    new java.util.ArrayList<>(labels.keySet()), mandatory, prompt,
                    pending -> host.publishDecision(pending, labels));
            return DecisionGate.index(choice, kind);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return -1;
        }
    }

    /**
     * Which of several static abilities applies -- a port of Forge's
     * own human controller: one, or a cost reduction (Thoughtcast's
     * affinity), needs no question and takes the first; otherwise the
     * player chooses. Was a loud stub: Thoughtcast stopped the match.
     */
    @Override
    public forge.game.staticability.StaticAbility chooseSingleStaticAbility(
            java.util.List<forge.game.staticability.StaticAbility> possible) {
        forge.game.staticability.StaticAbility first = possible.get(0);
        boolean costReduction = first.getMode().contains(forge.game.staticability.StaticAbilityMode.ReduceCost);
        if (possible.size() == 1 || costReduction) {
            return first;
        }
        java.util.List<String> texts = new java.util.ArrayList<>();
        // Spec 0113 (W1-196, W1-261) -- the card by its name, never Card.toString's "(12)".
        possible.forEach(st -> texts.add(ViewerSnapshot.nameFor(st.getHostCard(), player.getView()) + " · "
                + withoutCardNumbers(String.valueOf(st))));
        int picked = askIndex("chooseSingleStaticAbility", texts, true, "Which applies first?");
        return picked < 0 ? first : possible.get(picked);
    }

    /**
     * A number during resolution -- Harnessed Lightning's "pay any
     * amount of energy". A port of Forge's human controller: min when
     * there is only one answer, otherwise every value from min to max,
     * with the same ceiling as an announced X when max is unbounded
     * (see {@link #ceilingFor}). Forge's prompt cannot be cancelled,
     * so neither can this one. Was a loud stub: the first Harnessed
     * Lightning stopped the match (found 2026-10-20).
     */
    @Override
    public int chooseNumber(SpellAbility sa, String title, int min, int max) {
        if (min >= max) {
            return min;
        }
        java.util.List<Integer> values = new java.util.ArrayList<>();
        for (int value = min, ceiling = ceilingFor(min, max); value <= ceiling; value++) {
            values.add(value);
        }
        return pickNumber(sa, title, values);
    }

    /**
     * Spec 0243 (Decision 106, S7 A) -- a vote's extra votes (VoteEffect names
     * its "Voter"; Ballot Broker, Tivit): one is a yes or no, two or more a
     * number, each saying which cards let them.
     */
    @Override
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
        sources.forEach(card -> from.merge(ViewerSnapshot.nameFor(card, player.getView()), 1, Integer::sum));
        String lets = VoteWords.extra(from, max);
        if (min == 0 && max == 1) {
            host.offerSubject(sa, player.getView());
            return askYesNo("confirmAction", new YesNoWords.Words("Vote one more time? " + lets, "Vote again", "No"), false)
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
        host.offerSubject(sa, player.getView());
        String answer = arranged(how, () -> askOne("chooseNumber", "How many extra votes?", labels, true));
        return answer == null ? min : Integer.parseInt(answer.substring("number:".length()));
    }

    /** A number from Forge's own list of allowed ones. */
    @Override
    public int chooseNumber(SpellAbility sa, String title, java.util.List<Integer> choices, Player relatedPlayer) {
        return pickNumber(sa, title, choices);
    }

    private int pickNumber(SpellAbility sa, String title, java.util.List<Integer> values) {
        if (values.size() == 1) {
            return values.get(0);
        }
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        values.forEach(value -> labels.put("number:" + value, String.valueOf(value)));
        // Phase 9 Amendment 14 -- named by its card, and its values for the dial.
        host.offerSubject(sa);
        String says = sa == null || sa.getHostCard() == null ? null
                : NumberCosts.sentence(sa.getHostCard().getOracleText(), "that much|that many|the amount|\\bX\\b");
        String answer = arranged(numberLayout(values, null, null, null, says),
                () -> askOne("chooseNumber", title, labels, true));
        return answer == null ? values.get(0) : Integer.parseInt(answer.substring("number:".length()));
    }

    /**
     * One card face out of a list Forge supplies -- which dungeon to
     * venture into (White Plume Adventurer takes the initiative, so
     * Forge offers the Undercity alone). A port of Forge's human
     * controller; one face is not a question. Was a loud stub: taking
     * the initiative stopped the match (found 2026-10-20).
     */
    @Override
    public forge.card.ICardFace chooseSingleCardFace(
            SpellAbility sa, java.util.List<forge.card.ICardFace> faces, String message) {
        if (faces == null || faces.isEmpty()) {
            return null;
        }
        if (faces.size() == 1) {
            return faces.get(0);
        }
        java.util.List<String> names = new java.util.ArrayList<>();
        faces.forEach(face -> names.add(face.getName()));
        // Phase 9 Amendment 20: a dungeon's rooms, in the game's own words,
        // so the choice says what each dungeon is.
        com.google.gson.JsonArray dungeons = new com.google.gson.JsonArray();
        for (forge.card.ICardFace face : faces) {
            com.google.gson.JsonObject one = dungeonRooms(face.getName(), face.getOracleText());
            if (one != null) {
                dungeons.add(one);
            }
        }
        com.google.gson.JsonObject how = new com.google.gson.JsonObject();
        if (dungeons.size() == faces.size()) {
            how.add("dungeons", dungeons);
        }
        int picked = arranged(how, () -> askIndex("chooseSingleCardFace", names, true, message));
        return faces.get(Math.max(picked, 0));
    }

    /**
     * One ability out of several Forge offers for an effect -- which
     * room of a dungeon to enter next. Forge's human controller does
     * not ask fewer than two; here one is asked too (spec 0104), none is not.
     */
    @Override
    public SpellAbility chooseSingleSpellForEffect(
            java.util.List<SpellAbility> spells, SpellAbility sa, String title, java.util.Map<String, Object> params) {
        // Spec 0104 (owner, Q1 A) -- one is asked too (a dungeon's only next
        // room, the one spell to copy); none is still no question.
        if (spells.isEmpty()) {
            return null;
        }
        int picked = askIndex("chooseSingleSpellForEffect", describe(spells), true, title);
        return spells.get(Math.max(picked, 0));
    }

    /**
     * `num` abilities out of several, all different -- Mind Bend's
     * "a colour word or a basic land type", Forge's GenericChoice. A
     * port of Forge's human controller (exactly `num`), asked one at a
     * time. Was a loud stub: Mind Bend stopped the match (found
     * 2026-10-20).
     */
    @Override
    public java.util.List<SpellAbility> chooseSpellAbilitiesForEffect(
            java.util.List<SpellAbility> spells, SpellAbility sa, String title, int num,
            java.util.Map<String, Object> params) {
        java.util.List<SpellAbility> remaining = new java.util.ArrayList<>(spells);
        java.util.List<SpellAbility> chosen = new java.util.ArrayList<>();
        while (chosen.size() < num && !remaining.isEmpty()) {
            // Spec 0104 (owner, Q1 A) -- asked when one remains, or when all
            // the remaining must be taken: each is seen and clicked.
            int picked = askIndex("chooseSpellAbilitiesForEffect", describe(remaining), true, title);
            chosen.add(remaining.remove(Math.max(picked, 0)));
        }
        return chosen;
    }

    /**
     * A cost paid while something resolves -- Harnessed Lightning's
     * "pay any amount of {E}", "unless its controller pays", echo,
     * cumulative upkeep. Forge's human controller hands this to
     * PlaySpellAbility.payCostDuringAbilityResolve, which is in
     * forge-game and takes any PlayerController, so this is the same
     * delegation: every confirm and every choice in it comes back to
     * this controller as a question. Was a loud stub: the first
     * Harnessed Lightning stopped the match (found 2026-10-20).
     */
    @Override
    public boolean payCostToPreventEffect(
            forge.game.cost.Cost cost, SpellAbility sa, boolean alreadyPaid,
            forge.util.collect.FCollectionView<Player> allPayers) {
        // What paying is for, and what passing does -- the mana question
        // shows it (it would otherwise read bare "tap something for mana").
        String prompt = null;
        String card = sa.getHostCard() == null ? "it" : ViewerSnapshot.nameFor(sa.getHostCard(), player.getView());
        if (sa.isKeyword(forge.game.keyword.Keyword.ECHO)) {
            prompt = "Echo for " + card + ": pay it, or pass and " + card + " is sacrificed.";
        } else if (sa.isKeyword(forge.game.keyword.Keyword.CUMULATIVE_UPKEEP)) {
            prompt = "Cumulative upkeep for " + card + ": pay all of it, or pass and " + card + " is sacrificed.";
        } else if (sa.hasParam("UnlessCost") && cost.isOnlyManaCost()) {
            // Spec 0203 (Decision 73) -- an "unless" (Make Disappear, Mana
            // Leak): the asking ability's sentence, what paying is for, and
            // what passing does. Mana only: a confirm for another kind of
            // cost keeps Forge's own "(or: ...)" words, which a prompt drops.
            PayingFor.Unless unless = PayingFor.unless(sa, cost, player.getView());
            host.payingAbout(sa, unless.facts(), false, player);
            try {
                return payWhileResolving(cost, sa, unless.line());
            } finally {
                host.payingAbout(null, null, false);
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
     * creature doesn't attack (or block). Was a loud stub.
     */
    @Override
    public boolean payCombatCost(forge.game.card.Card card, forge.game.cost.Cost cost, SpellAbility sa, String prompt) {
        String name = ViewerSnapshot.nameFor(card, player.getView());
        boolean blocks = prompt != null && prompt.contains("blocker");
        // Spec 0203 (Decision 72) -- a tax (Propaganda, Ghostly Prison, War
        // Cadence) is not the creature's ability: the window comes from its
        // source(s), found by Forge's own getAttackCost / getBlockCost loop.
        List<forge.game.card.Card> sources = PayingFor.taxSources(card, blocks);
        if (!sources.isEmpty()) {
            PayingFor.Tax tax = PayingFor.tax(card, sources, blocks, player.getView());
            host.payingAbout(sa, tax.about(), true);
            try {
                return payWhileResolving(cost, sa, tax.line());
            } finally {
                host.payingAbout(null, null, false);
            }
        }
        String asked = blocks
                ? name + " blocks: pay its cost, or pass and it doesn't block."
                : name + " attacks: pay its cost, or pass and it doesn't attack.";
        return payWhileResolving(cost, sa, asked);
    }

    /**
     * Which attackers enlist, as they attack -- Benalish Faithbonder and the
     * other enlist creatures. Any number, none included, one click each,
     * then Pass; each then picks the creature it taps (CostEnlist, paid
     * through payCombatCost). Was a loud stub.
     */
    @Override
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
    @Override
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
    @Override
    public forge.game.card.CardCollectionView chooseCardsToRevealFromHand(
            int min, int max, forge.game.card.CardCollectionView valid) {
        int most = Math.min(max, valid.size());
        int least = Math.min(min, most);
        return new forge.game.card.CardCollection(pickSeveral("chooseCardsToRevealFromHand", valid, least, most,
                most == 1 ? "Reveal a card from your hand." : "Reveal cards from your hand.", "", "or pass",
                CostPicks.REVEAL));
    }

    /**
     * Which of two piles -- Fact or Fiction, Steam Augury, the "separate
     * into two piles" cards. Two answers, each naming its pile's cards as
     * this player may see them; a pile Forge keeps face down ("FaceDown"
     * One: the first, True: both) is only counted. True is the first pile.
     * Was a loud stub.
     */
    @Override
    public boolean chooseCardsPile(SpellAbility sa, forge.game.card.CardCollectionView pile1,
            forge.game.card.CardCollectionView pile2, String faceUp) {
        boolean firstShown = "False".equals(faceUp);
        boolean secondShown = !"True".equals(faceUp);
        String card = sa.getHostCard() == null ? null : sa.getHostCard().getName();
        // Phase 9 W-10 -- the two piles as pictures: each pile's cards
        // this player may see, by id, and its size (a face-down pile is
        // only counted).
        java.util.List<forge.game.card.Card> seen = new java.util.ArrayList<>();
        com.google.gson.JsonArray piles = new com.google.gson.JsonArray();
        for (int i = 0; i < 2; i++) {
            forge.game.card.CardCollectionView one = i == 0 ? pile1 : pile2;
            boolean open = i == 0 ? firstShown : secondShown;
            com.google.gson.JsonObject entry = new com.google.gson.JsonObject();
            com.google.gson.JsonArray ids = new com.google.gson.JsonArray();
            if (open) {
                one.forEach(c -> {
                    ids.add("card:" + c.getId());
                    seen.add(c);
                });
            }
            entry.add("cards", ids);
            entry.addProperty("count", one.size());
            piles.add(entry);
        }
        com.google.gson.JsonObject how = new com.google.gson.JsonObject();
        how.add("piles", piles);
        pilesSay(sa, how);
        java.util.List<String> texts =
                java.util.List.of(pile("Pile 1", pile1, firstShown), pile("Pile 2", pile2, secondShown));
        return shownNow(seen, how, () -> askIndex("chooseCardsPile", texts, true, asked(card, "choose a pile."))) == 0;
    }

    /** "Pile 1: Island, Lightning Bolt", or "Pile 1: 2 face-down cards". */
    private String pile(String title, forge.game.card.CardCollectionView cards, boolean shown) {
        if (cards.isEmpty()) {
            return title + ": no cards";
        }
        if (!shown) {
            return title + ": " + PlainWords.count(cards.size(), "face-down card");
        }
        java.util.List<String> names = new java.util.ArrayList<>();
        cards.forEach(c -> names.add(ViewerSnapshot.nameFor(c, player.getView())));
        return title + ": " + PlainWords.and(names);
    }

    /**
     * "Your choice of deathtouch or lifelink" -- Alchemist's Gift and the
     * other KWChoice pumps. A port of Forge's human controller: one answer
     * per keyword; a lone option needs no question. Was a loud stub.
     */
    @Override
    public String chooseKeywordForPump(List<String> options, SpellAbility sa, String prompt,
            forge.game.card.Card tgtCard) {
        if (options.size() <= 1) {
            return options.isEmpty() ? null : options.get(0);
        }
        String card = sa.getHostCard() == null ? null : sa.getHostCard().getName();
        String who = tgtCard == null ? "it" : ViewerSnapshot.nameFor(tgtCard, player.getView());
        return options.get(Math.max(0, askIndex("chooseKeywordForPump", options, true,
                asked(card, "choose what " + who + " gains."))));
    }

    /**
     * Which cards in hand to splice onto the Arcane spell being cast --
     * Glacial Ray, Desperate Ritual. A port of Forge's human controller:
     * any of them, none included, one click each, then Pass. Each one's
     * splice cost is added to the spell's and its effect follows it; the
     * spliced card stays in hand. Was a loud stub.
     */
    @Override
    public List<forge.game.card.Card> chooseCardsForSplice(SpellAbility sa, List<forge.game.card.Card> cards) {
        String spell = sa.getHostCard() == null ? "the spell" : sa.getHostCard().getName();
        return pickSeveral("chooseCardsForSplice", cards, 0, cards.size(), "Splice onto " + spell + "?",
                "You pay each card's splice cost, and its effect is added; the card stays in your hand.",
                "or pass", CostPicks.SPLICE);
    }

    /**
     * Which door of a Room -- Keys to the House and Ghostly Dancers' "lock
     * or unlock a door". A port of Forge's human controller: one answer per
     * door, saying whether it is locked now; a lone door needs no question.
     * Was a loud stub.
     */
    @Override
    public forge.game.card.CardState chooseSingleCardState(SpellAbility sa, List<forge.game.card.CardState> states,
            String message, java.util.Map<String, Object> params) {
        if (states.size() <= 1) {
            return states.isEmpty() ? null : states.get(0);
        }
        forge.game.card.Card room = params != null && params.get("Object") instanceof forge.game.card.Card c ? c : null;
        java.util.List<String> labels = new java.util.ArrayList<>();
        for (forge.game.card.CardState state : states) {
            String door = state.getName();
            if (room != null) {
                door += room.getLockedRooms().contains(state.getStateName()) ? " (locked)" : " (unlocked)";
            }
            labels.add(door);
        }
        String card = sa.getHostCard() == null ? null : sa.getHostCard().getName();
        String what = message == null ? "choose one." : message.replace("Choose Room to ", "choose a door to ") + ".";
        return states.get(Math.max(0, askIndex("chooseSingleCardState", labels, true, asked(card, what))));
    }

    /**
     * "Discard two cards unless you discard an artifact card" -- Thirst for
     * Knowledge, Wrench Mind. A port of Forge's human controller: one card
     * at a time, and the first card of that type ends it. Was a loud stub.
     */
    @Override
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
    @Override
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
     * Assist, the caster's side -- Gang Up, Huddle Up: which other player
     * may help pay the generic mana, or none. Forge's human controller
     * asks it as an optional "choose one". Was a loud stub.
     */
    @Override
    public Player choosePlayerToAssistPayment(forge.util.collect.FCollectionView<Player> optionList, SpellAbility sa,
            String title, int max) {
        if (CHECKING.get()) {
            return null; // a cost being checked, not paid: no one is asked
        }
        String card = sa.getHostCard() == null ? "This spell" : sa.getHostCard().getName();
        return chooseOne(optionList, null, sa,
                card + " has assist: choose a player to help pay up to " + max + " generic mana, or pass.",
                true, false);
    }

    /**
     * Assist, the helper's side: how much of the generic mana to pay (0 is
     * no help, and the spell goes on), then pay it as any mana payment.
     * A port of Forge's human controller -- as there, a payment started
     * and not finished cancels the spell. Was a loud stub.
     */
    @Override
    public boolean helpPayForAssistSpell(forge.game.mana.ManaCostBeingPaid cost, SpellAbility sa, int max,
            int requested) {
        String card = sa.getHostCard() == null ? "a spell" : sa.getHostCard().getName();
        String caster = sa.getActivatingPlayer() == null ? "Your opponent" : sa.getActivatingPlayer().getName();
        int willPay = chooseNumber(sa, caster + " is casting " + card + " with assist: how much of its generic mana"
                + " will you pay? (0 is none)", 0, max);
        if (willPay <= 0) {
            return true;
        }
        forge.game.mana.ManaCostBeingPaid assist =
                new forge.game.mana.ManaCostBeingPaid(forge.card.mana.ManaCost.get(willPay));
        try {
            if (new ManaPayment(host, this, player, actedForSeat, authorisedSeat)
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
     * A cost reduction of "up to" an amount: a static ReduceCost with UpTo,
     * or an "unless" cost with UnlessUpTo (CostAdjustment, AbilityUtils). No
     * card script in Forge 2.0.16 uses either (Urza's Filter, Mana Matrix
     * and Planar Gate are a flat {2} less), so no card reaches this today.
     * Forge's human controller asks only in its full-control mode;
     * otherwise the whole reduction, no question. The same here. Was a
     * loud stub.
     */
    @Override
    public int chooseNumberForCostReduction(SpellAbility sa, int min, int max) {
        return max;
    }

    /**
     * Bid life -- Mages' Contest: top the bid, or let it stand. A port of
     * Forge's human controller: a yes or no, naming the highest bid and
     * bidder; yes is followed by "by how much" (chooseNumber). Was a loud
     * stub.
     */
    @Override
    public boolean confirmBidAction(SpellAbility sa, forge.game.player.PlayerActionConfirmMode bidlife, String string,
            int bid, Player winner) {
        // Spec 0113 (W1-202) -- "Top the bid? Bob's bid is 5 life."
        // Spec 0221 (Decision 95 S7) -- "Top the bid?" over its line; the buttons say what happens.
        return askYesNo("confirmBidAction", new YesNoWords.Words("Top the bid? "
                + (winner == player ? "Your" : winner.getName() + "'s") + " bid is " + bid + " life.",
                "Top the bid", "Don't top it"), false);
    }

    /**
     * Which coin flip counts -- Krark's Thumb ("flip two coins and ignore
     * one"). A port of Forge's human controller: heads or tails when the
     * flip was a call, else win or lose. Was a loud stub.
     */
    @Override
    public boolean chooseFlipResult(SpellAbility sa, Player flipper, boolean call) {
        java.util.List<String> labels = call ? java.util.List.of("Heads", "Tails") : java.util.List.of("Win the flip",
                "Lose the flip");
        String card = sa.getHostCard() == null ? "Coin flip" : sa.getHostCard().getName();
        return askIndex("chooseFlipResult", labels, true, card + ": choose which flip counts.") == 0;
    }

    // ---- dice -------------------------------------------------------------
    //
    // Phase 8 Amendment 1: the dice questions, which only Un-set cards
    // reach -- rerolling (Monitor Monitor), nudging a roll (Xenosquirrels,
    // Night Shift of the Living Dead), swapping one with a creature's power
    // or toughness (Vedalken Squirrel-Whacker), ignoring one (Bamboozling
    // Beeble). Ports of Forge's human controller; a roll is offered as its
    // number, in the order rolled.

    /** Which dice to reroll: any of them, one click each, then Done. Was a loud stub. */
    @Override
    public List<Integer> chooseDiceToReroll(List<Integer> rolls) {
        List<Integer> left = new java.util.ArrayList<>(rolls);
        List<Integer> chosen = new java.util.ArrayList<>();
        forge.game.card.CardCollection by = forge.game.ability.effects.RollDiceEffect.getRerollCards(player, MONITOR);
        String price = by.isEmpty() ? null : costWords(by.get(0).getSVar("RollRerollCost"));
        while (!left.isEmpty()) {
            List<Integer> offered = new java.util.ArrayList<>(left);
            int picked = arranged(diceLayout("reroll", offered, by, price), () -> askIndex("chooseDiceToReroll",
                    rollLabels(offered), false, "You rolled " + rollList(rolls)
                    + ". Choose dice to reroll" + (chosen.isEmpty() ? ", or pass." : " (" + rollList(chosen)
                    + " chosen), or pass when done.")));
            if (picked < 0) {
                break;
            }
            chosen.add(left.remove(picked));
        }
        return chosen;
    }

    /** Which roll to change by one, or none. Was a loud stub. */
    @Override
    public Integer chooseRollToModify(List<Integer> rolls) {
        List<forge.game.card.Card> by = forge.game.ability.effects.RollDiceEffect.getIncrementCards(player, XENO,
                NIGHT_SHIFT);
        int picked = arranged(diceLayout("nudge", rolls, by, null), () -> askIndex("chooseRollToModify",
                rollLabels(rolls), false, "You rolled " + rollList(rolls) + ". Choose a roll to change by one, or pass."));
        return picked < 0 ? null : rolls.get(picked);
    }

    /** Which roll to ignore (one must be). Was a loud stub. */
    @Override
    public Integer chooseRollToIgnore(List<Integer> rolls) {
        int picked = arranged(diceLayout("ignore", rolls, java.util.List.of(), null), () -> askIndex(
                "chooseRollToIgnore", rollLabels(rolls), true, "You rolled " + rollList(rolls) + ". Choose a roll to ignore."));
        return rolls.get(Math.max(0, picked));
    }

    /** Which result to exchange with a creature's power or toughness, or none. Was a loud stub. */
    @Override
    public forge.game.ability.effects.RollDiceEffect.DieRollResult chooseRollToSwap(
            List<forge.game.ability.effects.RollDiceEffect.DieRollResult> rolls) {
        List<String> labels = new java.util.ArrayList<>();
        rolls.forEach(r -> labels.add("Roll: " + r.getModifiedValue()));
        List<Integer> values = new java.util.ArrayList<>();
        rolls.forEach(r -> values.add(r.getModifiedValue()));
        int picked = arranged(diceLayout("swap", values, java.util.List.of(), null), () -> askIndex(
                "chooseRollToSwap", labels, false,
                "Choose a roll to exchange with a creature's power or toughness, or pass."));
        return picked < 0 ? null : rolls.get(picked);
    }

    /** Exchange the roll with power or with toughness, or neither. Was a loud stub. */
    @Override
    public String chooseRollSwapValue(List<String> swapChoices, Integer currentResult, int power, int toughness) {
        com.google.gson.JsonObject how = diceLayout("swapValue", java.util.List.of(currentResult),
                java.util.List.of(), null);
        how.getAsJsonObject("dice").addProperty("power", power);
        how.getAsJsonObject("dice").addProperty("toughness", toughness);
        int picked = arranged(how, () -> askIndex("chooseRollSwapValue", swapChoices, false, "Exchange the roll of "
                + currentResult + " with power (" + power + ") or toughness (" + toughness + ")? Pass for neither."));
        return picked < 0 ? null : swapChoices.get(picked);
    }

    /**
     * A sector -- Unfinity's "space sculptor" (Space Beleren): each creature
     * is assigned to Alpha, Beta or Gamma by its controller, and some
     * effects pick one sector. A port of Forge's human controller: one
     * answer per sector. Phase 8 Amendment 1. Was a loud stub.
     */
    @Override
    public String chooseSector(forge.game.card.Card assignee, String ai, List<String> sectors) {
        String prompt = assignee == null ? "Choose a sector."
                : "Assign " + ViewerSnapshot.nameFor(assignee, player.getView()) + " to a sector.";
        return sectors.get(Math.max(0, askIndex("chooseSector", sectors, true, prompt)));
    }

    /**
     * Which sprocket a Contraption is assembled onto -- Unstable (Phase 8
     * Amendments 1 and 3). A port of Forge's human controller: one answer
     * per sprocket, each saying how many Contraptions are on it already
     * and which one is cranked next turn. Was a loud stub.
     */
    @Override
    public int chooseSprocket(forge.game.card.Card assignee, List<Integer> sprockets) {
        int next = (player.getCrankCounter() % 3) + 1;
        List<String> labels = new java.util.ArrayList<>();
        for (int sprocket : sprockets) {
            int there = forge.game.card.CardLists.count(player.getCardsIn(forge.game.zone.ZoneType.Battlefield),
                    forge.game.card.CardPredicates.isContraptionOnSprocket(sprocket));
            labels.add("Sprocket " + sprocket + (there > 0 ? " (" + PlainWords.number(there) + " "
                    + (there == 1 ? "Contraption" : "Contraptions") + " on it)" : "")
                    + (sprocket == next ? ", cranks next turn" : ""));
        }
        // Phase 9 W-17 -- the sprocket the crank marker moves to next turn.
        return sprockets.get(Math.max(0, arranged(layout("crankNext", String.valueOf(next)), () -> askIndex(
                "chooseSprocket", labels, true,
                "Assemble " + ViewerSnapshot.nameFor(assignee, player.getView()) + " onto a sprocket."))));
    }

    /**
     * Which Contraptions on this turn's sprocket to crank -- Unstable. A
     * port of Forge's human controller: any of them, none included, one
     * click each, then Pass. Was a loud stub.
     */
    @Override
    public List<forge.game.card.Card> chooseContraptionsToCrank(List<forge.game.card.Card> contraptions) {
        if (contraptions.isEmpty()) {
            return contraptions;
        }
        return pickSeveral("chooseContraptionsToCrank", contraptions, 0, contraptions.size(),
                "Crank which Contraptions on sprocket " + player.getCrankCounter() + "?", "", "or pass",
                CostPicks.CRANK);
    }

    /**
     * Spec 0218 (Phase 12 Decision 92, Q1 A) -- which sticker goes on
     * [target]: a port of Forge's human controller, one answer per sticker
     * the engine offers (PutStickerEffect#availableStickers: free, affordable,
     * of the card's kind), a pass only when the card says "may"
     * ([isOptional]). The window draws the player's three sheets as on paper
     * from `arrange.stickers` (Stickers#window): each sticker an answer, used,
     * or dimmed with the engine's own reason. A name sticker's report waits
     * for its place in the name (chooseStickerNamePosition); every other
     * kind is reported to the other player here (Q6 A). Was a loud stub.
     */
    @Override
    public forge.game.card.sticker.Sticker chooseSticker(java.util.List<forge.game.card.sticker.Sticker> options,
            forge.game.card.Card target, SpellAbility sa, boolean isOptional) {
        if (options == null || options.isEmpty()) {
            return null;
        }
        boolean free = sa != null && sa.hasParam("NoTicketCost");
        java.util.List<String> labels = new java.util.ArrayList<>();
        options.forEach(s -> labels.add(Stickers.label(s, free)));
        com.google.gson.JsonObject how = new com.google.gson.JsonObject();
        how.add("stickers", Stickers.window(player, options, target, sa));
        String on = target == null ? "it" : ViewerSnapshot.nameFor(target, player.getView());
        if (sa != null) {
            host.offerSubject(sa, player.getView());
        }
        int picked = arranged(how, () -> askIndex("chooseSticker", labels, !isOptional,
                "Choose a sticker. It goes on " + on + "."));
        forge.game.card.sticker.Sticker chosen = picked < 0
                ? (isOptional ? null : options.get(0)) : options.get(picked);
        if (chosen != null && target != null && chosen.getKind() != forge.game.card.sticker.StickerKind.NAME) {
            // A face-down permanent is not named to the other player (HID-001).
            host.stickerPut(player, target, Stickers.reportWords(player.getName(),
                    target.isFaceDown() ? "a face-down permanent" : target.getName(),
                    chosen.getKind(), chosen.getWord(), chosen.getText(), chosen.getPower(), chosen.getToughness(),
                    null));
        }
        return chosen;
    }

    /**
     * Spec 0218 (Phase 12 Decision 92, Q2 A) -- where a name sticker's word
     * goes: a port of Forge's human controller. A name with a blank
     * ("_____ Goblin") fills its blank with no question (CR 123.6a); any
     * other name is asked, each answer the finished name ("Hot Dog
     * Aerialephant", "Aerialephant Hot Dog"), never skipped (CR 123.6b).
     * The other player's report goes from here, with the new name (Q6 A).
     */
    @Override
    public int chooseStickerNamePosition(forge.game.card.sticker.Sticker sticker, forge.game.card.Card target) {
        String name = target == null ? "" : target.getName();
        int position = 0;
        if (target != null && !(name == null || name.isBlank() || target.stickerWouldFillBlank())) {
            int words = name.split(" ").length;
            java.util.List<String> names = new java.util.ArrayList<>();
            for (int at = 0; at <= words; at++) {
                names.add(forge.game.card.Card.addStickerWord(name, sticker.getWord(), at));
            }
            com.google.gson.JsonObject how = new com.google.gson.JsonObject();
            com.google.gson.JsonObject facts = new com.google.gson.JsonObject();
            facts.addProperty("word", sticker.getWord());
            facts.addProperty("target", "card:" + target.getId());
            how.add("stickerName", facts);
            position = Math.max(0, arranged(how, () -> askIndex("chooseStickerNamePosition", names, true,
                    "Where does \"" + sticker.getWord() + "\" go? Choose the card's new name.")));
        }
        if (target != null) {
            String after = name == null || name.isBlank() ? sticker.getWord()
                    : forge.game.card.Card.addStickerWord(name, sticker.getWord(), position);
            boolean hidden = target.isFaceDown();
            host.stickerPut(player, target, Stickers.reportWords(player.getName(),
                    hidden ? "a face-down permanent" : name, sticker.getKind(), sticker.getWord(), null, 0, 0,
                    hidden ? null : after));
        }
        return position;
    }

    /**
     * Spec 0218 (Phase 12 Decision 92, Q3 A) -- which card of a merged
     * (mutated) or melded permanent keeps its stickers as it leaves the
     * battlefield (CR 123.5c): a port of Forge's human controller, asked of
     * the owner in today's choosing window, one card, no pass. Was a loud stub.
     */
    @Override
    public forge.game.card.Card chooseCardToKeepStickers(forge.game.card.CardCollectionView options) {
        if (options == null || options.isEmpty()) {
            return null;
        }
        forge.game.card.Card chosen = chooseOne(options, null, null, "Choose the card that keeps the stickers.",
                false, false);
        return chosen == null ? options.get(0) : chosen;
    }

    /**
     * Which floating mana pays, when Forge's own automatic payment from
     * the pool finds several equally good. Forge's human controller asks
     * only in its full-control mode and otherwise takes the first; the
     * same here. Proxic's own payments ask for the colour (ManaPayment),
     * so only Forge's automatic paths -- a cost being checked -- reach
     * this. Was a loud stub.
     */
    @Override
    public forge.game.mana.Mana chooseManaFromPool(List<forge.game.mana.Mana> manaChoices) {
        return manaChoices.get(0);
    }

    /**
     * Dividing a damage-prevention shield -- Harm's Way, Shining Shoal,
     * Refraction Trap: when one source would damage several of yours at
     * once and the shield cannot cover it all. A port of Forge's human
     * controller (its "assign" dialog): how much of the shield each one
     * gets, up to the damage it would take; the last takes what is left.
     * Was a loud stub.
     */
    @Override
    public java.util.Map<forge.game.GameEntity, Integer> divideShield(forge.game.card.Card effectSource,
            java.util.Map<forge.game.GameEntity, Integer> affected, int shieldAmount) {
        java.util.Map<forge.game.GameEntity, Integer> result = new java.util.LinkedHashMap<>();
        List<forge.game.GameEntity> order = new java.util.ArrayList<>(affected.keySet());
        int left = shieldAmount;
        // Forge's shield is an effect card named "Harm's Way (56)'s Effect":
        // the card that made it is the name a player knows.
        forge.game.card.Card maker = effectSource == null ? null
                : effectSource.getEffectSource() != null ? effectSource.getEffectSource() : effectSource;
        String source = maker == null ? "The shield" : maker.getName();
        for (int i = 0; i < order.size() && left > 0; i++) {
            forge.game.GameEntity entity = order.get(i);
            int most = Math.min(left, affected.get(entity));
            if (i == order.size() - 1) {
                result.put(entity, most);
                break;
            }
            String who = entity instanceof forge.game.card.Card card
                    ? ViewerSnapshot.nameFor(card, player.getView()) : String.valueOf(entity);
            List<String> amounts = new java.util.ArrayList<>();
            for (int amount = 0; amount <= most; amount++) {
                amounts.add(String.valueOf(amount));
            }
            // Spec 0113 (W1-206) -- "Harm's Way prevents 2 damage. How much goes to Bob? (2 left; it would take 3.)"
            int picked = Math.max(0, askIndex("divideShield", amounts, true, source + " prevents " + shieldAmount
                    + " damage. How much goes to " + who + "? (" + left + " left; it would take "
                    + affected.get(entity) + ".)"));
            if (picked > 0) {
                result.put(entity, picked);
            }
            left -= picked;
        }
        return result;
    }

    // Forge's own words for the cards that change a roll (RollDiceEffect).
    private static final String MONITOR = "Once each turn, you may pay {1} to reroll one or more dice you rolled.";
    private static final String XENO = "After you roll a die, you may remove a +1/+1 counter from Xenosquirrels. If you"
            + " do, increase or decrease the result by 1.";
    private static final String NIGHT_SHIFT = "After you roll a die, you may pay 1 life. If you do, increase or"
            + " decrease the result by 1. Do this only once each turn.";

    /**
     * Phase 9 W-17 (Amendment 19) -- what a roll question's window draws:
     * the dice offered and how many sides they have (from the ability
     * rolling, on the stack: Ebony Fly's d6), and the cards letting this
     * player change the roll, with the price when there is one.
     */
    private com.google.gson.JsonObject diceLayout(String how, List<Integer> rolls,
            List<forge.game.card.Card> by, String price) {
        com.google.gson.JsonObject dice = new com.google.gson.JsonObject();
        dice.addProperty("how", how);
        dice.addProperty("sides", rollingSides());
        com.google.gson.JsonArray values = new com.google.gson.JsonArray();
        rolls.forEach(values::add);
        dice.add("rolls", values);
        com.google.gson.JsonArray cards = new com.google.gson.JsonArray();
        for (forge.game.card.Card card : by) {
            com.google.gson.JsonObject one = new com.google.gson.JsonObject();
            one.addProperty("id", "card:" + card.getId());
            one.addProperty("name", ViewerSnapshot.nameFor(card, player.getView()));
            cards.add(one);
        }
        dice.add("by", cards);
        if (price != null) {
            dice.addProperty("price", price);
        }
        com.google.gson.JsonObject layout = new com.google.gson.JsonObject();
        layout.add("dice", dice);
        return layout;
    }

    /** The sides of the die the resolving ability rolls; a d6 when it doesn't say. */
    private int rollingSides() {
        SpellAbility top = player.getGame().getStack().isEmpty() ? null
                : player.getGame().getStack().peekAbility();
        for (SpellAbility sa = top; sa != null; sa = sa.getSubAbility()) {
            if (sa.getApi() == forge.game.ability.ApiType.RollDice) {
                try {
                    return Integer.parseInt(sa.getParamOrDefault("Sides", "6"));
                } catch (NumberFormatException e) {
                    return 6;
                }
            }
        }
        return 6;
    }

    /** "1" -> "{1}": a cost SVar as mana symbols, the way the page reads them. */
    private static String costWords(String svar) {
        if (svar == null || svar.isBlank()) {
            return null;
        }
        return svar.matches("\\d+") ? "{" + svar + "}" : svar;
    }

    private static List<String> rollLabels(List<Integer> rolls) {
        List<String> labels = new java.util.ArrayList<>();
        rolls.forEach(r -> labels.add("Roll: " + r));
        return labels;
    }

    /** Spec 0113 (W1-203) -- "4 and 5", "3, 4 and 6" (a roll keeps its digit). */
    public static String rollList(List<Integer> rolls) {
        return PlainWords.and(rolls.stream().map(String::valueOf).toList());
    }

    /** As payCostToPreventEffect, for a cost paid during a die roll (a reroll's or a nudge's price, RollDiceEffect), as Forge's human controller does. */
    @Override
    public boolean payCostDuringRoll(forge.game.cost.Cost cost, SpellAbility sa) {
        return payWhileResolving(cost, sa, null);
    }

    /**
     * Some cards for an effect, between min and max -- the Undercity's
     * rooms, "choose up to two". A port of Forge's human controller:
     * exactly one is the single-card question; otherwise one at a time
     * through chooseEntitiesForEffect, and an optional choice may be
     * none at all (Forge's cancel returns an empty selection). Was a
     * loud stub (found by White Plume Adventurer, 2026-10-20).
     */
    @Override
    public forge.game.card.CardCollectionView chooseCardsForEffect(
            forge.game.card.CardCollectionView sourceList, SpellAbility sa, String title,
            int min, int max, boolean isOptional, java.util.Map<String, Object> params) {
        // Spec 0214 -- Wizened Arbiter: a white card from outside the game, and there is no sideboard.
        foundNothingOutside(sa, choiceZones(sa), sourceList);
        if (min == 1 && max == 1) {
            forge.game.card.Card one = chooseSingleEntityForEffect(sourceList, sa, title, isOptional, params);
            return one == null ? forge.game.card.CardCollection.EMPTY : new forge.game.card.CardCollection(one);
        }
        if (sourceList.isEmpty()) {
            return new forge.game.card.CardCollection();
        }
        return new forge.game.card.CardCollection(chooseEntitiesForEffect(
                sourceList, isOptional ? 0 : min, max, null, sa, title, null, params));
    }

    /**
     * Scry -- a port of Forge's human controller. One card: top or
     * bottom. Several: which go to the BOTTOM (any number, none
     * included), then the order of the rest on top, first chosen =
     * top card (Forge's GameAction.scry reverses the list it gets
     * back for exactly that reading). Was a loud stub, reached by the
     * Undercity's Lost Well (White Plume Adventurer, 2026-10-20) -- and
     * by every scry card there is.
     *
     * Spec 0001 D3 (owner 2026-10-22): the cards are shown as pictures,
     * to the scrying player alone, and clicked -- the same look as
     * surveil.
     */
    @Override
    public org.apache.commons.lang3.tuple.ImmutablePair<forge.game.card.CardCollection, forge.game.card.CardCollection>
            arrangeForScry(forge.game.card.CardCollection topN) {
        if (topN.size() == 1) {
            return topOrBottom(topN.get(0), false)
                    ? org.apache.commons.lang3.tuple.ImmutablePair.of(topN, null)
                    : org.apache.commons.lang3.tuple.ImmutablePair.of(null, topN);
        }
        // Phase 9 W-08 -- the tray's second row is the bottom.
        return arranged(layout("to", "bottom"), () -> arrange("arrangeForScry", topN,
                "Scry " + topN.size() + ": choose any cards to put on the bottom of your library."));
    }

    /**
     * Top or bottom of the library, for one card -- Forge's own question.
     * At the pin the engine asks it only from ClashEffect, after revealing
     * both players' top cards to both (spec 0204): the tray says so. A
     * scry of one card asks it too, from {@link #arrangeForScry}, through
     * {@link #topOrBottom} with no clash.
     */
    @Override
    public boolean willPutCardOnTop(forge.game.card.Card card) {
        return topOrBottom(card, true);
    }

    private boolean topOrBottom(forge.game.card.Card card, boolean clash) {
        java.util.List<forge.game.card.Card> one = java.util.List.of(card);
        // Phase 9 W-08 -- the tray's two rows: top, and the bottom.
        com.google.gson.JsonObject how = layout("to", "bottom");
        if (clash) {
            // Spec 0204 (Decision 73, Canvas 29 A): "Clash: top or bottom?",
            // "both players saw these cards".
            how.addProperty("clash", true);
        }
        boolean top = looking(one, () -> arranged(how, () -> askIndex("willPutCardOnTop", java.util.List.of("Top", "Bottom"), true,
                "Put " + ViewerSnapshot.nameFor(card, player.getView())
                        + " on the top or the bottom of your library?"))) != 1;
        if (top) {
            knownOnTop(one);
        }
        return top;
    }

    /**
     * Spec 0103, item 4 -- this player chose these cards, top first, for the
     * top of its OWN library (KnownTops): remembered for its own snapshot. Not
     * when another seat answers for it (Mindslaver), not for another player's
     * cards: what the other player's effect puts on top is not this player's
     * knowledge.
     */
    private void knownOnTop(java.util.List<forge.game.card.Card> topFirst) {
        if (topFirst == null || topFirst.isEmpty() || actedForSeat != authorisedSeat) {
            return;
        }
        java.util.List<Integer> ids = new java.util.ArrayList<>();
        for (forge.game.card.Card card : topFirst) {
            if (!player.equals(card.getOwner())) {
                return;
            }
            ids.add(card.getId());
        }
        host.choseLibraryTop(actedForSeat, ids);
    }

    /**
     * Surveil -- spec 0001, a port of Forge's human controller. One card:
     * keep it on top, or put it into the graveyard. Several: which go to
     * the GRAVEYARD (any number, none included), then the order of the
     * rest on top, first chosen = top card (Player.surveil reverses the
     * list, as scry's caller does). Shown as pictures to the surveilling
     * player alone (0001 D3); the graveyard makes the ones put there
     * public. Was a loud stub: every "surveil N" stopped the match.
     */
    @Override
    public org.apache.commons.lang3.tuple.ImmutablePair<forge.game.card.CardCollection, forge.game.card.CardCollection>
            arrangeForSurveil(forge.game.card.CardCollection topN) {
        // Phase 9 W-08 -- the tray's second row is the graveyard.
        com.google.gson.JsonObject how = layout("to", "graveyard");
        if (topN.size() == 1) {
            forge.game.card.Card card = topN.get(0);
            int picked = looking(topN, () -> arranged(how, () -> askIndex("arrangeForSurveil",
                    java.util.List.of("Keep it on top", "Put it into your graveyard"), true,
                    "Surveil 1: keep " + ViewerSnapshot.nameFor(card, player.getView())
                            + " on top of your library, or put it into your graveyard?")));
            if (picked != 1) {
                knownOnTop(topN);
            }
            return picked == 1
                    ? org.apache.commons.lang3.tuple.ImmutablePair.of(null, topN)
                    : org.apache.commons.lang3.tuple.ImmutablePair.of(topN, null);
        }
        return arranged(how, () -> arrange("arrangeForSurveil", topN,
                "Surveil " + topN.size() + ": choose any cards to put into your graveyard."));
    }

    /**
     * Scry's and surveil's shared shape: first the cards to send AWAY
     * (bottom, or graveyard) -- any number, none included, a pass when
     * done -- then the order of the rest on top, one click per card, the
     * first clicked going on top. Returns (top, away) as Forge wants it.
     */
    private org.apache.commons.lang3.tuple.ImmutablePair<forge.game.card.CardCollection, forge.game.card.CardCollection>
            arrange(String kind, forge.game.card.CardCollection topN, String awayTitle) {
        forge.game.card.CardCollection away = new forge.game.card.CardCollection(
                looking(topN, () -> pickSeveral(kind, topN, 0, topN.size(), awayTitle, "", "then Done")));
        java.util.List<forge.game.card.Card> remaining = new java.util.ArrayList<>(topN);
        remaining.removeAll(away);
        forge.game.card.CardCollection toTop = new forge.game.card.CardCollection();
        while (remaining.size() > 1) {
            String under = toTop.isEmpty() ? ""
                    : ", under " + ViewerSnapshot.nameFor(toTop.get(toTop.size() - 1), player.getView());
            java.util.List<forge.game.card.Card> left = remaining;
            java.util.List<forge.game.card.Card> next = looking(left, () -> pickSeveral(kind, left, 1, 1,
                    "Which goes on top of your library" + under + "?", ""));
            if (next.isEmpty()) {
                break; // spec 0236 (E5) -- the game ended while this was asked: the rest stay as they are
            }
            toTop.add(next.get(0));
            remaining.remove(toTop.get(toTop.size() - 1));
        }
        toTop.addAll(remaining);
        // Spec 0103, item 4 -- first chosen = top card (a copy: Forge's scry
        // reverses the list it is handed, in place).
        knownOnTop(new java.util.ArrayList<>(toTop));
        return org.apache.commons.lang3.tuple.ImmutablePair.of(toTop.isEmpty() ? null : toTop,
                away.isEmpty() ? null : away);
    }

    /**
     * Ask while this player is LOOKING at [cards] (spec 0001 D3): Forge
     * lets them see the cards for the question (as its own desktop does,
     * tempShowCard), the question carries them as pictures, and both end
     * with it -- in a finally, so a question that fails leaves nothing
     * shown.
     */
    private <R> R looking(java.util.List<forge.game.card.Card> cards, java.util.function.Supplier<R> ask) {
        cards.forEach(card -> card.addMayLookTemp(player));
        try {
            host.lookingAt(cards, player.getView());
            return ask.get();
        } finally {
            host.stopLooking();
            cards.forEach(card -> card.removeMayLookTemp(player));
        }
    }

    /** A question that may be interrupted, for {@link #shown}. */
    @FunctionalInterface
    private interface Asking<R> {
        R ask() throws InterruptedException;
    }

    /**
     * Phase 9 W-07..W-10 -- ask while this player looks at [cards] (as
     * {@link #looking}: Forge's own human controller shows the cards it
     * asks about, tempShowCards) and [how] says how the tray lays the
     * question out. The layout before is put back after, so an outer one
     * (Brainstorm's "to the top") survives an inner question.
     */
    private <R> R shown(java.util.List<forge.game.card.Card> cards,
            com.google.gson.JsonObject how, Asking<R> asking) throws InterruptedException {
        // Spec 0245 -- a search shows the library's top card in its window, not on the library.
        Runnable over = LibraryTops.searching(cards, player);
        cards.forEach(card -> card.addMayLookTemp(player));
        com.google.gson.JsonObject before = host.arrange();
        try {
            host.lookingAt(cards, player.getView());
            host.arranging(how);
            return asking.ask();
        } finally {
            host.arranging(before);
            host.stopLooking();
            cards.forEach(card -> card.removeMayLookTemp(player));
            over.run();
        }
    }

    /** The same, for a question that cannot be interrupted (pickSeveral). */
    private <R> R shownNow(java.util.List<forge.game.card.Card> cards,
            com.google.gson.JsonObject how, java.util.function.Supplier<R> ask) {
        try {
            return shown(cards, how, ask::get);
        } catch (InterruptedException e) {
            // Supplier cannot throw it; kept honest all the same.
            Thread.currentThread().interrupt();
            return ask.get();
        }
    }

    /** Only a layout, no cards to show: Brainstorm's "these go on top". */
    private <R> R arranged(com.google.gson.JsonObject how, java.util.function.Supplier<R> ask) {
        com.google.gson.JsonObject before = host.arrange();
        host.arranging(how);
        try {
            return ask.get();
        } finally {
            host.arranging(before);
        }
    }

    /** As [#arranged], for a gate question asked directly (spec 0061, item 3). */
    private String arrangedAsk(com.google.gson.JsonObject how, Asking<String> ask) throws InterruptedException {
        com.google.gson.JsonObject before = host.arrange();
        host.arranging(how);
        try {
            return ask.ask();
        } finally {
            host.arranging(before);
        }
    }

    /** A layout of one fact: {"to": "top"}. */
    private static com.google.gson.JsonObject layout(String key, String value) {
        com.google.gson.JsonObject how = new com.google.gson.JsonObject();
        how.addProperty(key, value);
        return how;
    }

    /**
     * Phase 9 W-09 -- the zone this player cannot otherwise see that every
     * one of [candidates] is in: "library" (a search, Impulse's top four)
     * or "hand" (another player's, Thoughtseize). Null when any of them
     * is a player, on the table, in this player's own hand, or when they
     * are in different zones: those questions keep their windows.
     */
    private String hiddenZone(java.util.List<?> candidates) {
        String zone = null;
        for (Object candidate : candidates) {
            if (!(candidate instanceof forge.game.card.Card card) || card.getZone() == null) {
                return null;
            }
            String here = switch (card.getZone().getZoneType()) {
                case Library -> "library";
                case Hand -> player.equals(card.getOwner()) ? null : "hand";
                // Spec 0215 (Phase 12 Decision 90, S1 A) -- a wish, Learn's
                // Lesson or the companion choice: the player's own sideboard,
                // shown as pictures to them alone (the same window as a search).
                case Sideboard -> player.equals(card.getOwner()) ? "sideboard" : null;
                default -> null;
            };
            if (here == null || (zone != null && !zone.equals(here))) {
                return null;
            }
            zone = here;
        }
        return zone;
    }

    /**
     * The zone the question's cards are shown from: {@link #hiddenZone}, or
     * "other" when they share none but this player's board does not show every
     * one of them -- cards in no zone yet (a spellbook's three: Cursebound
     * Witch), another player's library or sideboard, several zones at once
     * (Turtles Forever). The question must carry them, or the player chooses
     * between bare names. Null: the board shows them all.
     */
    private String zoneToShow(java.util.List<?> candidates) {
        String zone = hiddenZone(candidates);
        if (zone != null || candidates.isEmpty()
                || !candidates.stream().allMatch(c -> c instanceof forge.game.card.Card)) {
            return zone;
        }
        return candidates.stream().anyMatch(c -> offThisBoard((forge.game.card.Card) c)) ? "other" : null;
    }

    /** Whether this player's board leaves [card] out. */
    private boolean offThisBoard(forge.game.card.Card card) {
        if (card.getZone() == null) {
            return true;
        }
        return switch (card.getZone().getZoneType()) {
            case Library -> true;
            case Hand, Sideboard -> !player.equals(card.getOwner());
            default -> false;
        };
    }

    /** Spec 0239 (G13) -- whose library is searched (Bribery: not your own), by seat. */
    private void whoseLibrary(String zone, java.util.List<?> candidates, com.google.gson.JsonObject how) {
        if ("library".equals(zone) && candidates.get(0) instanceof forge.game.card.Card card
                && card.getOwner() != null) {
            how.addProperty("owner", seatOfPlayer(card.getOwner()));
        }
    }

    /**
     * Spec 0239 (G12) -- what becomes of the two piles, in the card's own
     * words (Liliana of the Veil's are sacrificed, Steam Augury's chosen by an
     * opponent): the whole ability's sentence, as the card prints it; for a
     * reader who isn't the caster, what PileWords is sure of, or nothing.
     */
    private void pilesSay(SpellAbility sa, com.google.gson.JsonObject how) {
        if (sa == null || sa.getHostCard() == null) {
            return;
        }
        String says = PlainWords.named(String.valueOf(sa.getRootAbility().getDescription()),
                sa.getHostCard().getName()).trim();
        // Spec 0245 (Decision 107 S10) -- "your hand" is the caster's: whoever else reads it is told whose.
        Player caster = sa.getActivatingPlayer() != null ? sa.getActivatingPlayer() : sa.getHostCard().getController();
        if (caster != null && seatOfPlayer(caster) != authorisedSeat) {
            java.util.List<String> texts = new java.util.ArrayList<>();
            texts.add(says);
            if (sa.getRootAbility().getTrigger() != null) {
                texts.add(sa.getRootAbility().getTrigger().getParam("TriggerDescription"));
            }
            texts.add(sa.getHostCard().getOracleText());
            says = String.valueOf(PileWords.toOthers(texts, caster.getName(), authorisedSeat != actedForSeat));
        }
        if (!says.isEmpty() && !"null".equals(says)) {
            how.addProperty("says", says);
        }
    }

    /** The cards among [candidates], in their order. */
    private static java.util.List<forge.game.card.Card> cardsAmong(java.util.List<?> candidates) {
        java.util.List<forge.game.card.Card> cards = new java.util.ArrayList<>();
        for (Object candidate : candidates) {
            if (candidate instanceof forge.game.card.Card card) {
                cards.add(card);
            }
        }
        return cards;
    }

    /**
     * Spec 0104 -- a choice from another player's hand shows the whole hand
     * the chooser was shown, not only the cards it allows: [showing] (the
     * candidates) gains the other cards of that hand Forge showed this
     * player -- revealed to them (SeenHands, from MatchController#reveal)
     * or in the question's own delayed reveal (Castigate) -- and [how] gets
     * the hand's owner and, per card not offered, Forge's reason
     * ({@link NotChosen}). They travel WITH the question, to this seat
     * alone: the reveal itself may not be shown to the one choosing
     * (ActionReports#choosingNow). A card Forge did not show stays out.
     */
    private void alsoShown(java.util.List<forge.game.card.Card> showing,
            forge.game.player.DelayedReveal delayedReveal, SpellAbility sa, com.google.gson.JsonObject how) {
        if (showing.isEmpty() || showing.get(0).getOwner() == null) {
            return;
        }
        Player owner = showing.get(0).getOwner();
        how.addProperty("owner", seatOfPlayer(owner));
        java.util.Set<Integer> inReveal = new java.util.HashSet<>();
        if (delayedReveal != null && delayedReveal.getCards() != null) {
            delayedReveal.getCards().forEach(view -> inReveal.add(view.getId()));
            // Spec 0245 -- shown to this seat with the question: a look at that hand like any other.
            if (owner != player && delayedReveal.getZone().contains(forge.game.zone.ZoneType.Hand)) {
                host.seenInHand(actedForSeat, new java.util.ArrayList<>(inReveal));
            }
        }
        java.util.Set<Integer> offered = new java.util.HashSet<>();
        showing.forEach(card -> offered.add(card.getId()));
        com.google.gson.JsonObject why = new com.google.gson.JsonObject();
        for (forge.game.card.Card card : owner.getCardsIn(forge.game.zone.ZoneType.Hand)) {
            if (offered.contains(card.getId())) {
                continue;
            }
            if (!inReveal.contains(card.getId()) && !host.seenInHandBy(card.getId(), actedForSeat)) {
                continue;
            }
            showing.add(card);
            why.addProperty("card:" + card.getId(), NotChosen.why(card, sa));
        }
        if (why.size() > 0) {
            how.add("why", why);
        }
    }

    /** Spec 0104 -- whether this choice is asked in the effect's own words ({@link #choicePrompt}) rather than Forge's title. */
    static boolean choiceInCardWords(SpellAbility sa) {
        // Spec 0104 -- where Forge's own title is generic ("Select a card from
        // Bob's hand", "Choose a card"): a card moved between zones, a card or
        // a player chosen. Elsewhere Forge's title already names the choice
        // ("Choose your Ring-bearer"; the effect's words, "The Ring tempts
        // you.", would not), and it stays.
        if (sa == null || sa.getApi() == null) {
            return false;
        }
        return switch (sa.getApi()) {
            case ChangeZone, ChangeZoneAll, ChooseCard, ChoosePlayer -> true;
            default -> false;
        };
    }

    /**
     * Spec 0104 -- what a card or player is chosen FOR, in the effect's own
     * words: the ability's description (a sub-ability's own, else its
     * spell's), a trigger's text. Built like {@link #targetPrompt} but
     * whole: Divine Reckoning's "Each player chooses a creature they
     * control. Destroy the rest." Null when Forge gives no words (its own
     * title is asked then).
     */
    static String choicePrompt(SpellAbility sa) {
        if (sa == null || sa.getHostCard() == null) {
            return null;
        }
        String name = sa.getHostCard().getName();
        SpellAbility root = sa.getRootAbility();
        String own = sa.getDescription() == null ? "" : sa.getDescription().trim();
        if (own.isEmpty() && root != null && root.isTrigger() && root.getTrigger() != null) {
            String said = triggerEffect(root.getTrigger().toString(), name);
            return said.isEmpty() ? null : (said.startsWith(name) ? said : name + ": " + said);
        }
        if (own.isEmpty() && root != null && root != sa && root.getDescription() != null) {
            own = root.getDescription().trim();
        }
        return choiceWords(own, name, sa.isAbility() || (root != null && root.isAbility()));
    }

    /** [choicePrompt]'s words from [description]: "Name: effect", an ability's cost left out. */
    static String choiceWords(String description, String name, boolean ability) {
        if (description == null || description.isBlank() || name == null) {
            return null;
        }
        String effect = description.trim();
        int colon = effect.indexOf(": ");
        if (ability && colon > 0 && colon < effect.length() - 2) {
            effect = effect.substring(colon + 2).trim();
        }
        effect = plainSubject(PlainWords.named(effect, name), name);
        if (effect.isEmpty()) {
            return null;
        }
        if (!effect.matches("(?s).*[.!?)]$")) {
            effect = effect + ".";
        }
        return effect.startsWith(name) ? effect : name + ": " + effect;
    }

    /** What a player reads for each ability: its own description. */
    public static java.util.List<String> describe(java.util.List<SpellAbility> spells) {
        java.util.List<String> texts = new java.util.ArrayList<>();
        for (SpellAbility spell : spells) {
            String text = spell.getDescription();
            text = text == null || text.isBlank() ? spell.toString() : text;
            // Spec 0205 -- Forge's "CARDNAME" / "NICKNAME" as the card's name
            // (Petals of Insight's "return CARDNAME to its owner's hand").
            text = PlainWords.named(text, spell.getHostCard() == null ? null
                    : ViewerSnapshot.cardName(spell.getHostCard()));
            // Phase 9 Amendment 20: a dungeon room, named ("Forge: Put two...").
            if (spell.hasParam("RoomName") && !text.startsWith(spell.getParam("RoomName"))) {
                // Spec 0113 (W1-197) -- "Trapped Entry: Each player loses 1 life.", no dash.
                text = spell.getParam("RoomName") + ": " + text;
            }
            texts.add(text);
        }
        return texts;
    }

    /**
     * Phase 9 Amendment 20 -- a dungeon's rooms from its card text ("Cave
     * Entrance -- Scry 1. (Leads to: Goblin Lair, Mine Tunnels)" a line
     * each): name, words, where it leads. Null when the text isn't a
     * dungeon's.
     */
    static com.google.gson.JsonObject dungeonRooms(String name, String oracle) {
        if (oracle == null || oracle.isBlank()) {
            return null;
        }
        com.google.gson.JsonArray rooms = new com.google.gson.JsonArray();
        java.util.regex.Pattern room = java.util.regex.Pattern.compile(
                "^(.+?) \u2014 (.+?)(?: \\(Leads to: (.+)\\))?$");
        for (String line : oracle.split("\\r?\\n|\\\\n")) {
            java.util.regex.Matcher m = room.matcher(line.trim());
            if (!m.matches()) {
                continue;
            }
            com.google.gson.JsonObject one = new com.google.gson.JsonObject();
            one.addProperty("name", m.group(1).trim());
            one.addProperty("says", m.group(2).trim());
            com.google.gson.JsonArray next = new com.google.gson.JsonArray();
            if (m.group(3) != null) {
                for (String to : m.group(3).split(",")) {
                    next.add(to.trim());
                }
            }
            one.add("next", next);
            rooms.add(one);
        }
        if (rooms.size() == 0) {
            return null;
        }
        com.google.gson.JsonObject dungeon = new com.google.gson.JsonObject();
        dungeon.addProperty("name", name);
        dungeon.add("rooms", rooms);
        return dungeon;
    }

    /**
     * Discard from a hand (Three Steps Ahead's "then discard a card") --
     * a port of Forge's human controller: from `valid`, between min
     * and max, one at a time. From another player's hand the chooser
     * is choosing among cards Forge has shown them. Was a loud stub.
     */
    @Override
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
     * Optional additional costs (Entwine, Spree, Kicker, Buyback...) --
     * a port of Forge's human controller, which offers any number of
     * them: one at a time here, pass when done. Was a loud stub: Tooth
     * and Nail stopped the match.
     */
    @Override
    public java.util.List<forge.game.spellability.OptionalCostValue> chooseOptionalCosts(
            SpellAbility chosen, java.util.List<forge.game.spellability.OptionalCostValue> values) {
        java.util.List<forge.game.spellability.OptionalCostValue> left = new java.util.ArrayList<>(values);
        java.util.List<forge.game.spellability.OptionalCostValue> taken = new java.util.ArrayList<>();
        while (!left.isEmpty()) {
            java.util.List<String> texts = new java.util.ArrayList<>();
            // Spec 0113 (W1-212, W1-260) -- "Kicker {2}{R}", never Forge's en dash.
            left.forEach(v -> texts.add(optionalCostWords(String.valueOf(v))));
            int picked = askIndex("chooseOptionalCosts", texts, false,
                    "Pay any optional costs for " + chosen.getHostCard().getName()
                            + (taken.isEmpty() ? "?" : "? (" + PlainWords.capitalNumber(taken.size())
                            + " chosen; pass when done.)"));
            if (picked < 0) {
                break;
            }
            taken.add(left.remove(picked));
        }
        return taken;
    }

    /**
     * Delve (Treasure Cruise) — PHASE_06 §6.92, P6-AN.
     *
     * Each card exiled from the graveyard pays {1} of the generic
     * cost; how many, and which, is the player's. Forge's own human
     * controller asks for "up to" that many from the graveyard; so
     * does this, one at a time, and passing is "no more". Was a loud
     * stub: any delve spell stopped the match.
     */
    @Override
    public forge.game.card.CardCollectionView chooseCardsToDelve(
            int genericAmount, forge.game.card.CardCollection grave) {
        int most = Math.min(genericAmount, grave.size());
        if (most == 0) {
            return forge.game.card.CardCollection.EMPTY;
        }
        if (CHECKING.get()) {
            // A cost being checked, not paid (Forge's CostAdjustment.adjust
            // asks for delve even in test mode, and exiles nothing then):
            // no one is asked. The answer is what delve COULD pay -- as
            // many cards as count -- so "can you afford it?" counts the
            // graveyard (owner 2026-11-08). Before this, Treasure Cruise
            // in hand asked about ten delve questions before every
            // priority (Lab costs delve trace, 2026-11-08).
            return new forge.game.card.CardCollection(grave.subList(0, most));
        }
        // Spec 0071 -- each card picked shows the exile star, and can be taken back.
        return new forge.game.card.CardCollection(chooseEntities(
                grave, 0, most, null, null,
                "Delve: exile cards from your graveyard, each paying {1}.", CostPicks.EXILE));
    }

    /**
     * Convoke and Improvise — PHASE_06 §6.92, P6-AN.
     *
     * A port of Forge's own InputSelectCardsForConvokeOrImprovise:
     * tap creatures (Convoke), artifacts (Improvise) or either
     * (Waterbend) to pay, one at a time, pass when done. What each tap
     * pays is Forge's ManaCostBeingPaid: an artifact -- or anything
     * tapped for Waterbend -- pays generic; a creature pays a
     * colour it has, and only a creature that could pay more than one
     * remaining colour asks which. A tap that cannot pay anything still
     * owed is not offered again. Was a loud stub.
     */
    @Override
    public java.util.Map<forge.game.card.Card, forge.card.mana.ManaCostShard> chooseCardsForConvokeOrImprovise(
            SpellAbility sa,
            forge.card.mana.ManaCost manaCost,
            forge.game.card.CardCollectionView untappedCards,
            boolean artifacts,
            boolean creatures,
            Integer maxReduction) {
        if (CHECKING.get()) {
            return couldConvoke(manaCost, untappedCards, artifacts, creatures, maxReduction);
        }
        java.util.Map<forge.game.card.Card, forge.card.mana.ManaCostShard> chosen = new java.util.LinkedHashMap<>();
        // Spec 0070 -- the colour each pick paid, so a take-back can work the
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
                String id = "card:" + card.getId();
                byId.put(id, card);
                labels.put(id, ViewerSnapshot.nameFor(card, player.getView()));
            }
            String choice;
            java.util.List<String> pickedIds = new java.util.ArrayList<>();
            chosen.keySet().forEach(card -> pickedIds.add("card:" + card.getId()));
            host.offerPicking(CostPicks.picking(CostPicks.TAP, chosen.keySet(), player.getView()));
            try {
                choice = host.gate().ask(
                        actedForSeat,
                        authorisedSeat,
                        "chooseCardsForConvokeOrImprovise",
                        CostPicks.answers(byId.keySet(), pickedIds),
                        false,
                        "Choose " + what + " to tap for " + keyword + ". Still owed: " + remaining
                                + " (or pass when done).",
                        pending -> host.publishDecision(pending, labels));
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
                        ? chooseColorAllowColorless("Which color does " + ViewerSnapshot.nameFor(picked, player.getView())
                                + " pay for " + keyword.toLowerCase(java.util.Locale.ROOT) + "?", picked, colours)
                        : colours.getColor();
            }
            forge.card.mana.ManaCostShard shard = remaining.payManaViaConvoke(colour);
            if (shard != null) {
                chosen.put(picked, shard);
                colourOf.put(picked, colour);
            }
        }
        // Spec 0062 -- a ball from each tapped creature (or artifact) to the
        // symbol it paid; the mana payment after it is the same payment.
        // Spec 0070 -- once the picking is over, not as each is picked: a
        // pick may be taken back, and the other player is shown nothing
        // until the cost is paid.
        if (!CHECKING.get() && !chosen.isEmpty()) {
            // Spec 0183 -- so the mana payment after it can say why these stay tapped.
            host.noteConvoked(sa, keyword.toLowerCase(java.util.Locale.ROOT), chosen.keySet());
            Payments.Payment payment = host.payments().open(sa, manaCost.toString(), true);
            forge.game.mana.ManaCostBeingPaid owing = new forge.game.mana.ManaCostBeingPaid(manaCost);
            for (java.util.Map.Entry<forge.game.card.Card, forge.card.mana.ManaCostShard> one : chosen.entrySet()) {
                byte colour = colourOf.get(one.getKey());
                owing.payManaViaConvoke(colour);
                host.paid(actedForSeat, payment, sa, owing.toString(), java.util.List.of(
                        new Payments.Mana(Payments.colour(colour), one.getValue().toShortString(),
                                "card:" + one.getKey().getId())));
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
     * 2026-11-08) -- the assist step's problem again (CHECKING).
     *
     * The answer is what the cards COULD pay, so "can you afford it?"
     * counts them (owner 2026-11-08): Forge's AI's own test-mode answer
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
     * Searching for SEVERAL cards — the plural of
     * {@link #chooseSingleCardForZoneChange}.
     *
     * Forge's own human controller hands it straight to
     * chooseEntitiesForEffect; this asks the same question, each pick
     * signed with where it goes (spec 0071) -- except Brainstorm's
     * put-back from the hand to the top, laid out in draw order
     * (Phase 9 W-07).
     */
    @Override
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
        foundNothingOutside(sa, origin, fetchList);
        // Phase 9 W-07 -- Brainstorm's two from the hand go on top. Spec 0264
        // item 3 (Decision 131 Q4 A): said as it is ("Put 2 cards from your
        // hand on top of your library", never Forge's "up to" with "2 more
        // needed"), picked with gems and Done, and then the order question
        // (orderMoveToZoneList) asked of the player (CR 401.4).
        if (destination == forge.game.zone.ZoneType.Library && origin != null
                && origin.contains(forge.game.zone.ZoneType.Hand)
                && toTopOfOwnLibrary(destination, sa)) {
            return arranged(layout("to", "top"), () -> chooseEntitiesForEffect(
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

    /**
     * What order do these go in — PHASE_06 §6.50, FORGE-RULE.
     *
     * Brainstorm puts two cards back on top of your library, and
     * which of them you draw next turn is the whole card. Ponder,
     * every "put the rest on the bottom", every multiple-card
     * move: Forge hands over a list and asks what order it should
     * be in.
     *
     * Asked ONE AT A TIME — "which of these goes first" until the
     * list is empty — because it needs no new protocol shape and
     * every answer is final on its own. Forge's desktop client
     * uses a drag-to-reorder dialog; the result is the same list.
     *
     * THE REVERSE AT THE END IS NOT OPTIONAL. Forge's own comment,
     * in the AI controller: "Cards going to the top of a deck are
     * returned in reverse order." Ordering the cards correctly and
     * then handing them back the wrong way round is a silent wrong
     * move — the player draws the card they meant to put second.
     * {@link #orderedMoveToTopOfLibrary} is Forge's, and decides
     * which end "first" means.
     */
    @Override
    public forge.game.card.CardCollectionView orderMoveToZoneList(
            forge.game.card.CardCollectionView cards,
            forge.game.zone.ZoneType destinationZone,
            SpellAbility source) {
        if (cards == null || cards.size() <= 1) {
            // One card is already in order.
            return cards;
        }

        // A GRAVEYARD IS NOT ORDERED unless something cares.
        //
        // Forge makes this a user preference and asks only when
        // the game says the order can matter — a card with
        // NeedsOrderedGraveyard, or an opponent's Bone Dancer. That
        // middle setting is the one ported: asking on every
        // creature that dies would be hundreds of questions a game
        // for an answer that changes nothing. A deliberate
        // reordering effect still asks.
        boolean deliberate = source != null
                && source.getApi() == forge.game.ability.ApiType.ReorderZone;
        if (!deliberate && destinationZone == forge.game.zone.ZoneType.Graveyard
                && !player.getGame().isGraveyardOrdered(player)) {
            return cards;
        }

        // Spec 0236 (COOLNESS) -- effects, not cards, leaving the command zone
        // (Rainbow Dash's badges when the score starts again): no order to choose.
        if (destinationZone == forge.game.zone.ZoneType.Exile
                && cards.stream().allMatch(forge.game.card.Card::isImmutable)) {
            return cards;
        }

        boolean topOfDeck = toTopOfOwnLibrary(destinationZone, source);
        // Phase 9 W-07 -- Impulse's "the rest on the bottom": Forge's
        // orderedMoveToTopOfLibrary reads LibraryPosition (or
        // RevealedLibraryPosition), never LibraryPosition2, so Dig's
        // rest (LibraryPosition2, the bottom by default) counts as the
        // top: the list is reversed, then each card is put on the bottom
        // -- the first pick ends up at the very bottom. Forge's own
        // dialog calls that pick "closest to the top"; it is asked here
        // as what it is.
        boolean underneath = destinationZone == forge.game.zone.ZoneType.Library && digsToBottom(source);
        // 2026-12-07 (owner, "Test and fix") -- every other move to the
        // bottom of a library in any order (Erratic Explosion's revealed
        // cards, Teferi's Puzzle Box, Terminus): the first pick goes at the
        // very bottom too, as Forge's own human controller has it ("The
        // card listed first goes nearest the chosen end of the deck"), and
        // as the question always said ("closest to the bottom"). It went
        // highest of them: only the top was reversed below, and the tray
        // said "1 ends up nearest the top" to match. Proved by
        // scripts/check-bottom-order.py.
        boolean toBottom = destinationZone == forge.game.zone.ZoneType.Library && (underneath || !topOfDeck);
        String end = toBottom ? "at the very bottom" : endDescription(destinationZone, topOfDeck);
        // "Draw first" only when it is the player's own library.
        boolean ownLibrary = true;
        for (forge.game.card.Card card : cards) {
            if (!player.equals(card.getOwner())) ownLibrary = false;
        }
        if (end == null) {
            // Forge's default branch: a destination it does not
            // order. Returned untouched rather than guessed at.
            return cards;
        }

        java.util.List<forge.game.card.Card> remaining = new java.util.ArrayList<>();
        cards.forEach(remaining::add);
        forge.game.card.CardCollection ordered = new forge.game.card.CardCollection();

        // Phase 9 W-07 -- the tray: the cards as pictures, where they go,
        // which end the first pick lands at, and Ponder's shuffle after.
        com.google.gson.JsonObject how = new com.google.gson.JsonObject();
        boolean library = destinationZone == forge.game.zone.ZoneType.Library;
        how.addProperty("to", library
                ? (underneath || !topOfDeck ? "bottom" : "top")
                : destinationZone.name().toLowerCase(java.util.Locale.ROOT));
        how.addProperty("first", toBottom || destinationZone == forge.game.zone.ZoneType.Graveyard
                ? "bottom" : library ? "top" : "first");
        if (source != null && source.getApi() == forge.game.ability.ApiType.RearrangeTopOfLibrary
                && source.hasParam("MayShuffle")) {
            how.addProperty("shuffle", true);
        }

        while (remaining.size() > 1) {
            java.util.LinkedHashMap<String, forge.game.card.Card> byId =
                    new java.util.LinkedHashMap<>();
            java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
            for (forge.game.card.Card card : remaining) {
                // §6.46 — typed, like every other object id.
                String id = "order:card:" + card.getId();
                byId.put(id, card);
                labels.put(id, ViewerSnapshot.nameFor(card, player.getView()));
            }

            forge.game.card.Card picked;
            try {
                String prompt = orderPrompt(destinationZone, topOfDeck && ownLibrary && !underneath, end,
                        ordered.isEmpty(), remaining.size(), ownLibrary);
                String choice =
                        shown(remaining, how, () -> host.gate().ask(
                                actedForSeat,
                                authorisedSeat,
                                "orderMoveToZoneList",
                                new java.util.ArrayList<>(byId.keySet()),
                                // Mandatory: they are all going
                                // somewhere, and in SOME order. The
                                // only question is which.
                                true,
                                prompt,
                                pending -> host.publishDecision(pending, labels)));
                picked = byId.get(choice);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                picked = null;
            }

            if (picked == null) {
                // Mandatory, so this means the list moved. Keep
                // the order Forge handed over for what is left,
                // which is the only arrangement certainly valid.
                break;
            }
            remaining.remove(picked);
            ordered.add(picked);
        }
        boolean answered = remaining.size() <= 1;
        ordered.addAll(remaining);
        // Spec 0103, item 4 -- the player's own order for the top of its own
        // library (Brainstorm's put back, a look-and-reorder), top first.
        if (answered && library && topOfDeck && !underneath && ownLibrary) {
            knownOnTop(new java.util.ArrayList<>(ordered));
        }

        if (destinationZone.isDeck()) {
            // Forge's own rule (PlayerControllerHuman): the card listed
            // first goes nearest the chosen end of the deck, so it is
            // moved last -- for the top AND the bottom. Each card is put
            // at that end in turn, so the last one moved ends there.
            java.util.Collections.reverse(ordered);
        }
        return ordered;
    }

    /**
     * The ordering question, in words. Owner 2026-10-21: "Which goes
     * closest to the top?" left a player guessing, so back on top of
     * your own library it is asked as what it means -- which card you
     * draw first.
     */
    private static String orderPrompt(
            forge.game.zone.ZoneType destination, boolean topOfDeck, String end,
            boolean firstPick, int left, boolean ownLibrary) {
        if (destination == forge.game.zone.ZoneType.Library && topOfDeck) {
            return "Which card do you want to draw " + (firstPick ? "first" : "next")
                    + "? (" + PlainWords.capitalNumber(left) + " left.)";
        }
        // Phase 9 W-07: Impulse's rest, the first pick at the very bottom.
        if ("at the very bottom".equals(end)) {
            return (firstPick ? "Which goes at the very bottom of " + (ownLibrary ? "your" : "the") + " library?"
                    : "Which goes next, above it?")
                    + " (" + PlainWords.capitalNumber(left) + " left.)";
        }
        return "Which goes " + end + "? (" + PlainWords.capitalNumber(left) + " left.)";
    }

    /**
     * Phase 9 W-07 -- a Dig (Impulse, Anticipate) putting the rest on the
     * BOTTOM: its LibraryPosition2, the bottom (-1) when it has none.
     */
    private static boolean digsToBottom(SpellAbility source) {
        if (source == null || source.getApi() != forge.game.ability.ApiType.Dig) {
            return false;
        }
        String position = source.getParam("LibraryPosition2");
        if (position == null) {
            return true;
        }
        try {
            return Integer.parseInt(position.trim()) < 0;
        } catch (NumberFormatException e) {
            return false;
        }
    }

    /**
     * Which end the player is choosing for, in words.
     *
     * Null for a destination Forge does not order — its switch
     * falls through to "Not Ordered" and hands the list back
     * untouched, and so does this.
     */
    private static String endDescription(
            forge.game.zone.ZoneType destination, boolean topOfDeck) {
        return switch (destination) {
            case Library, PlanarDeck, SchemeDeck, AttractionDeck, ContraptionDeck ->
                    topOfDeck ? "closest to the top" : "closest to the bottom";
            case Graveyard -> "closest to the bottom";
            case Battlefield, Exile, Stack, None -> "first";
            default -> null;
        };
    }

    /**
     * In what order are the parts of a cost paid — §6.91.
     *
     * NOT ASKED: the order is chosen for the player, and the rules let
     * them pay in any order (CR 601.2h). Spec 0243 (Decision 106): every
     * question of the cost is asked here, before Forge pays any part
     * (OneMove), so backing out has paid nothing. Then the mana, which can
     * still be backed out of and is given back; what Forge can give back;
     * life and the like; the cards that leave; sacrifices; and a draw last,
     * so "discard your hand, draw 2 cards" discards the hand it was asked
     * about. Forge's own order holds within each group.
     */
    @Override
    public List<forge.game.cost.CostPart> orderCosts(List<forge.game.cost.CostPart> costs) {
        List<forge.game.cost.CostPart> ordered = inPayingOrder(costs);
        OneMove move = host.costMove(null);
        if (move != null) {
            // Backed out: Forge's first part, the mana, is then "can't be paid".
            move.ask(ordered, costs);
        }
        return ordered;
    }

    private static List<forge.game.cost.CostPart> inPayingOrder(List<forge.game.cost.CostPart> costs) {
        List<forge.game.cost.CostPart> ordered = new java.util.ArrayList<>(costs);
        ordered.sort(java.util.Comparator.comparingInt(MatchController::pointOfNoReturn));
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

    // ---- values that are not game objects ------------------------------
    //
    // PHASE_06 §6.105, P6-AG/AH/AI. Everything above chooses a
    // THING on the board; these choose a word. Pithing Needle names
    // a card that may not be in the game at all, Adaptive Automaton
    // names a creature type, Mind Bend names a colour.
    //
    // The protocol carries them the same way it carries numbers
    // (see announceRequirements): one option per value, with the
    // value in the id (a whole-pool card name is the exception: its
    // id is its place in the list, name:N). Nothing here invents the list — Forge says
    // which types and which colours are allowed, which is the whole
    // of P6-AH's "authoritative allowed values rather than a
    // hand-maintained frontend rules list".

    /**
     * Name a type — creature, land, artifact, whatever Forge asks.
     *
     * FORGE supplies `validTypes`. It is the game's own list for
     * this effect, already filtered, and this adapter neither adds
     * to it nor sorts it into an opinion.
     *
     * Optional when Forge says so, and then passing is a real
     * answer rather than a cancel.
     */
    @Override
    public String chooseSomeType(
            String kindOfType,
            SpellAbility sa,
            java.util.Collection<String> validTypes,
            boolean isOptional) {
        java.util.List<String> types = new java.util.ArrayList<>(validTypes);
        if (types.isEmpty()) {
            return null;
        }
        if (!isOptional && types.size() == 1) {
            return types.get(0);
        }
        String kind = kindOfType.toLowerCase(java.util.Locale.ROOT);
        String prompt = "Choose a " + kind + " type.";
        // A text change (Mind Bend) asks TWICE with the same words --
        // the type to replace, then its replacement -- and Forge's own
        // prompt cannot tell them apart. Which one this is follows
        // ChangeTextEffect's order: the first question of a resolution
        // is the word to replace (found 2026-10-20, check-text-effects).
        if (sa != null && sa.getApi() == forge.game.ability.ApiType.ChangeText) {
            boolean second = sa == changeTextAsked;
            changeTextAsked = second ? null : sa;
            prompt = sa.getHostCard().getName() + ": "
                    + (second ? "choose the new " + kind + " type to put in its place."
                              : "choose the " + kind + " type to replace.");
        }
        return pickValue("chooseSomeType", prompt, types, isOptional, types.get(0));
    }

    /** The text change whose first type question has been asked. */
    private SpellAbility changeTextAsked;

    /** Which kind of protection — the same shape, Forge's list. */
    @Override
    public String chooseProtectionType(SpellAbility sa, List<String> choices) {
        if (choices == null || choices.isEmpty()) {
            return null;
        }
        if (choices.size() == 1) {
            return choices.get(0);
        }
        return pickValue(
                "chooseProtectionType",
                "Protection from what?",
                choices,
                false,
                choices.get(0));
    }

    /**
     * Name a colour — §6.105, P6-AI.
     *
     * Forge's own short-circuits first, and they are not
     * optimisations: no colours is no question, and one colour is
     * not a choice either.
     */
    @Override
    public byte chooseColor(String message, SpellAbility sa, forge.card.ColorSet colors) {
        return switch (colors.countColors()) {
            case 0 -> 0;
            case 1 -> colors.getColor();
            default -> askColor(message, colors, false);
        };
    }

    /** The same, where colourless is itself an answer. */
    @Override
    public byte chooseColorAllowColorless(
            String message, forge.game.card.Card c, forge.card.ColorSet colors) {
        if (colors.countColors() == 0) {
            return 0;
        }
        return askColor(message, colors, true);
    }

    /**
     * Several colours at once.
     *
     * One at a time, like every other many-of-something here. The
     * first `min` cannot be declined and the rest can.
     */
    @Override
    public forge.card.ColorSet chooseColors(
            String message,
            SpellAbility sa,
            int min,
            int max,
            forge.card.ColorSet options) {
        byte chosen = 0;
        int taken = 0;
        java.util.List<Byte> remaining = new java.util.ArrayList<>();
        for (byte color : forge.card.mana.ManaAtom.MANATYPES) {
            if (options.hasAnyColor(color)) {
                remaining.add(color);
            }
        }

        while (taken < max && !remaining.isEmpty()) {
            java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
            for (byte color : remaining) {
                labels.put("color:" + color, forge.card.MagicColor.toLongString(color));
            }
            boolean mandatory = taken < min;
            String answer =
                    askOne(
                            "chooseColors",
                            // One colour, required: the message says it.
                            min == 1 && max == 1 ? message : message + (mandatory
                                    ? " (" + PlainWords.number(min - taken) + " more needed)"
                                    : " (up to " + PlainWords.number(max - taken) + " more, or pass)"),
                            labels,
                            mandatory);
            if (answer == null) {
                break;
            }
            byte picked = Byte.parseByte(answer.substring("color:".length()));
            chosen |= picked;
            taken++;
            remaining.remove(Byte.valueOf(picked));
        }
        return forge.card.ColorSet.fromMask(chosen);
    }

    /** One colour, asked. */
    private byte askColor(String message, forge.card.ColorSet colors, boolean allowColorless) {
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        if (allowColorless) {
            labels.put("color:0", "Colorless");
        }
        for (byte color : forge.card.mana.ManaAtom.MANATYPES) {
            if (colors.hasAnyColor(color)) {
                labels.put("color:" + color, forge.card.MagicColor.toLongString(color));
            }
        }
        String answer = askOne("chooseColor", message, labels, true);
        if (answer == null) {
            return allowColorless ? 0 : colors.getColor();
        }
        return Byte.parseByte(answer.substring("color:".length()));
    }

    /**
     * Name a card — §6.105, §6.106, P6-AG.
     *
     * This overload is the answerable one: Forge hands over the
     * faces it will accept, and they become the options.
     */
    @Override
    public String chooseCardName(
            SpellAbility sa, List<forge.card.ICardFace> faces, String message) {
        if (faces == null || faces.isEmpty()) {
            return null;
        }
        java.util.List<String> names = new java.util.ArrayList<>();
        for (forge.card.ICardFace face : faces) {
            names.add(face.getName());
        }
        if (names.size() == 1) {
            return names.get(0);
        }
        return pickValue("chooseCardName", message, names, false, names.get(0));
    }

    /**
     * Name a card out of the WHOLE POOL — P6-AG.
     *
     * Pithing Needle, Meddling Mage, Cabal Therapy: any card name,
     * in the game or not. Forge's human path lists every face in
     * the database that its predicate accepts and lets the player
     * search them; this is that, faithfully, with the search done
     * over the protocol (owner decision 2026-10-20: search, then
     * pick).
     *
     * EVERY allowed name is an option, held by the gate, so an
     * answer is checked exactly as any other: it must be one of the
     * names Forge allowed. The question goes out marked searchable
     * and without them -- ~30,000 names is not a list to send -- and
     * the player is sent what they search for, fifty at a time.
     * Nothing here decides which cards are worth naming.
     *
     * Then Forge's own second check, also ported: the name must
     * also satisfy the effect's `valid` restriction ("a nonland
     * card name"), tested on a real card instance, and a name that
     * fails is asked for again -- Forge's loop, not a guess.
     */
    @Override
    public String chooseCardName(
            SpellAbility sa,
            java.util.function.Predicate<forge.card.ICardFace> faces,
            String valid,
            String message) {
        forge.StaticData data = forge.StaticData.instance();
        data.ensureAllCardsLoaded();
        java.util.List<String> names =
                data.getCommonCards().streamAllFaces()
                        .filter(faces)
                        .map(forge.card.ICardFace::getName)
                        .distinct()
                        .sorted()
                        .collect(java.util.stream.Collectors.toList());
        if (names.isEmpty()) {
            return "";
        }
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        for (String name : names) {
            labels.put("name:" + labels.size(), name);
        }

        // Phase 9 W-12 (Amendment 16) -- the window's title and the card's
        // own words, and the cards this player can see whose names are
        // allowed: they glow, and a click names one.
        com.google.gson.JsonObject how = nameLayout(sa, new java.util.HashSet<>(names));
        host.offerSubject(sa);
        while (true) {
            String choice;
            com.google.gson.JsonObject before = host.arrange();
            host.arranging(how);
            try {
                // Mandatory: Forge's chooser has no cancel here.
                choice = host.gate().ask(
                        actedForSeat, authorisedSeat, "chooseCardName",
                        new java.util.ArrayList<>(labels.keySet()),
                        true, message, true,
                        pending -> host.publishDecision(pending, labels));
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return "";
            } finally {
                host.arranging(before);
            }
            String name = labels.get(choice);
            if (name == null) {
                return "";
            }
            if (valid == null || valid.isBlank()) {
                return name;
            }
            forge.item.PaperCard paper = data.getCommonCards().getCard(name);
            if (paper == null) {
                return name;
            }
            forge.game.card.Card instance = forge.game.card.Card.fromPaperCard(paper, player);
            forge.game.card.CardUtil.turnToRightFace(name, instance);
            if (instance.isValid(valid.split(","), sa.getHostCard().getController(),
                    sa.getHostCard(), sa)) {
                return name;
            }
            // Not a name this effect accepts. Forge asks again; spec 0097,
            // item 6: the naming window asking again says why, in red.
            host.offerRefused(actedForSeat, nameRefused(name));
        }
    }

    /** Spec 0097, item 6 -- the canvas's words, said in red in the naming window asking again. */
    static String nameRefused(String name) {
        return name + " can't be named here. Try another card.";
    }

    /**
     * Heads or tails, and its relatives — P6-AM.
     *
     * FORGE FLIPS THE COIN. This is only the call, and the
     * difference matters: the outcome is the engine's, so a
     * reconnect cannot reroll it and a duplicate answer cannot
     * either — the gate has already closed the question by then.
     *
     * Forge supplies a default for the cases where nobody can be
     * asked, and it is used when the wait is interrupted.
     */
    @Override
    public boolean chooseBinary(
            SpellAbility sa,
            String question,
            forge.game.player.PlayerController.BinaryChoiceType kind,
            Boolean defaultVal) {
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        labels.put("binary:yes", firstOf(kind));
        labels.put("binary:no", secondOf(kind));
        // Phase 9 W-17 -- which kind, so only a coin call reads as one.
        String answer = arranged(layout("binary", kind.name()), () ->
                askOne(
                        "chooseBinary",
                        question == null || question.isBlank() ? labelOf(kind) : question,
                        labels,
                        true));
        if (answer == null) {
            return defaultVal != null && defaultVal;
        }
        return "binary:yes".equals(answer);
    }

    /** The question asked when Forge gives none, one per kind of binary choice (firstOf and secondOf name the two sides). */
    private static String labelOf(
            forge.game.player.PlayerController.BinaryChoiceType kind) {
        return switch (kind) {
            case HeadsOrTails -> "Call the coin.";
            case TapOrUntap -> "Tap or untap?";
            case PlayOrDraw -> "Play or draw?";
            case OddsOrEvens -> "Odds or evens?";
            case UntapOrLeaveTapped -> "Untap, or leave it tapped?";
            case LeftOrRight -> "Left or right?";
            case AddOrRemove -> "Add or remove?";
            case IncreaseOrDecrease -> "Increase or decrease?";
        };
    }

    private static String firstOf(
            forge.game.player.PlayerController.BinaryChoiceType kind) {
        return switch (kind) {
            case HeadsOrTails -> "Heads";
            case TapOrUntap -> "Tap";
            case PlayOrDraw -> "Play";
            case OddsOrEvens -> "Odds";
            case UntapOrLeaveTapped -> "Untap";
            case LeftOrRight -> "Left";
            case AddOrRemove -> "Add";
            case IncreaseOrDecrease -> "Increase";
        };
    }

    private static String secondOf(
            forge.game.player.PlayerController.BinaryChoiceType kind) {
        return switch (kind) {
            case HeadsOrTails -> "Tails";
            case TapOrUntap -> "Untap";
            case PlayOrDraw -> "Draw";
            case OddsOrEvens -> "Evens";
            case UntapOrLeaveTapped -> "Leave it tapped";
            case LeftOrRight -> "Right";
            case AddOrRemove -> "Remove";
            case IncreaseOrDecrease -> "Decrease";
        };
    }

    /** One value out of a list of words. */
    private String pickValue(
            String kind,
            String prompt,
            java.util.List<String> values,
            boolean optional,
            String fallback) {
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        for (String value : values) {
            // The value IS the id. These are not game objects, so
            // there is no object id to carry (§6.46 types it all
            // the same way regardless).
            labels.put("value:" + value, value);
        }
        String answer = askOne(kind, prompt, labels, !optional);
        if (answer == null) {
            return optional ? null : fallback;
        }
        return answer.substring("value:".length());
    }

    /** Ask, and give back the chosen id, or null for a pass. */
    private String askOne(
            String kind,
            String prompt,
            java.util.LinkedHashMap<String, String> labels,
            boolean mandatory) {
        try {
            String choice =
                    host.gate().ask(
                            actedForSeat,
                            authorisedSeat,
                            kind,
                            new java.util.ArrayList<>(labels.keySet()),
                            mandatory,
                            prompt,
                            pending -> host.publishDecision(pending, labels));
            return DecisionGate.PASS.equals(choice) ? null : choice;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return null;
        }
    }

    /** How many revealed cards a prompt names before counting. */
    private static final int REVEAL_LIMIT = 12;

    /**
     * Phase 9 Amendment 21 -- a mode question's count: how many modes in
     * all (`num`; for paw prints, the budget), how many at least, how many
     * chosen so far and which, whether a mode may be taken again, each
     * offered mode's paw prints, and the escalate cost (each mode beyond
     * the first) in Forge's own words.
     */
    private com.google.gson.JsonObject modesLayout(SpellAbility sa,
            List<forge.game.spellability.AbilitySub> offered,
            List<forge.game.spellability.AbilitySub> chosen, int min, int num, boolean allowRepeat,
            int spentPawprint, List<forge.game.spellability.AbilitySub> possible) {
        com.google.gson.JsonObject modes = new com.google.gson.JsonObject();
        // Spec 0258 item 2 (Decision 125) -- a printed mode the rules leave
        // out (Cryptic Command's "Counter target spell" with nothing on the
        // stack) still stands in its place, greyed, with why: `at` is how many
        // offered modes come before it.
        com.google.gson.JsonArray cant = new com.google.gson.JsonArray();
        int before = 0;
        for (forge.game.spellability.AbilitySub mode : sa.getAdditionalAbilityList("Choices")) {
            if (offered.contains(mode)) {
                before++;
            } else if (!possible.contains(mode)) {
                com.google.gson.JsonObject row = new com.google.gson.JsonObject();
                row.addProperty("at", before);
                row.addProperty("text", PlainWords.tidy(mode.toUnsuppressedString()));
                row.addProperty("why", cantChooseWhy(mode.toUnsuppressedString(), mode.usesTargeting()));
                cant.add(row);
            }
        }
        if (!cant.isEmpty()) {
            modes.add("cant", cant);
        }
        boolean paws = sa.hasParam("Pawprint");
        modes.addProperty("num", num);
        modes.addProperty("min", min);
        modes.addProperty("repeat", allowRepeat);
        if (paws) {
            modes.addProperty("budget", num);
            modes.addProperty("spent", spentPawprint);
        }
        com.google.gson.JsonArray picked = new com.google.gson.JsonArray();
        // Spec 0113 -- trimmed, as the option labels are (Forge leaves a trailing space).
        chosen.forEach(mode -> picked.add(PlainWords.tidy(mode.toUnsuppressedString())));
        modes.add("chosen", picked);
        com.google.gson.JsonArray costs = new com.google.gson.JsonArray();
        offered.forEach(mode -> costs.add(paws ? pawprintOf(mode) : 0));
        modes.add("paws", costs);
        for (forge.game.keyword.KeywordInterface keyword : sa.getHostCard().getKeywords()) {
            String original = keyword.getOriginal();
            if (original != null && original.startsWith("Escalate:")) {
                try {
                    modes.addProperty("escalate", new forge.game.cost.Cost(
                            original.substring("Escalate:".length()), true).toSimpleString());
                } catch (RuntimeException e) {
                    // A cost Forge can't word: the window just doesn't say it.
                }
            }
        }
        com.google.gson.JsonObject layout = new com.google.gson.JsonObject();
        layout.add("modes", modes);
        return layout;
    }

    /**
     * Spec 0258 item 2 -- why a printed mode can't be chosen, in the card's
     * own words: "Counter target spell." -> "No spell to counter", "Return
     * target permanent to its owner's hand." -> "No permanent to return". A
     * mode Forge left out for another reason (chosen before, the card's own
     * limit) says so.
     */
    static String cantChooseWhy(String text, boolean targets) {
        if (!targets) {
            return "Can't be chosen now";
        }
        java.util.regex.Matcher m = java.util.regex.Pattern
                .compile("^\\s*(\\w+) (?:up to \\w+ )?(?:another )?target ([^.,;]+?)(?: to | with | and | from | on |[.,;]|$)")
                .matcher(text == null ? "" : text);
        if (!m.find()) {
            return "Nothing it can target";
        }
        return "No " + m.group(2).trim() + " to " + m.group(1).toLowerCase(java.util.Locale.ROOT);
    }

    /** What one mode costs out of a Pawprint budget. */
    private static int pawprintOf(forge.game.spellability.AbilitySub mode) {
        String paw = mode.getParam("Pawprint");
        if (paw == null) {
            return 0;
        }
        return forge.game.ability.AbilityUtils.calculateAmount(mode.getHostCard(), paw, mode);
    }

    /**
     * Several triggers at once — which resolves first?
     *
     * When more than one of your abilities triggers on the same
     * event, you choose the order they go on the stack. Forge
     * decides when that is a REAL choice and this ports its
     * rule: it asks when the first is not a trigger, when a later
     * non-trigger targets, when a trigger asks for duplicates to be
     * ordered, or when their descriptions differ. Two identical
     * triggers are not a choice.
     *
     * Phase 9 (owner 2026-10-30, W-05): copies of one ability that
     * differ only in what caused them -- seven Boggart Shenanigans
     * triggers, one per Goblin that died -- are copies too. Forge's
     * description ends with the cause ("[Zone Changer: Goblin Token
     * (122)]"), so it is compared without it, but only when the
     * ability never reads its cause (TriggeredCard and the like):
     * then any order gives the same result.
     *
     * Mandatory, because the game cannot continue until they are
     * on the stack.
     */
    private List<SpellAbility> orderSimultaneous(List<SpellAbility> abilities) {
        if (abilities.size() < 2) {
            return abilities;
        }
        boolean needPrompt = !abilities.get(0).isTrigger();
        boolean causeMatters = abilities.stream().anyMatch(MatchController::readsCause);
        String firstText = causeMatters
                ? String.valueOf(abilities.get(0))
                : copyText(abilities.get(0));
        for (int i = 1; i < abilities.size(); i++) {
            SpellAbility current = abilities.get(i);
            if (current.isTrigger()) {
                needPrompt |= current.getTrigger().hasParam("OrderDuplicates");
            } else if (current.usesTargeting()) {
                needPrompt = true;
            }
            String text = causeMatters ? String.valueOf(current) : copyText(current);
            if (!needPrompt && !text.equals(firstText)) {
                needPrompt = true;
            }
        }
        if (!needPrompt) {
            return abilities;
        }

        // Asked one at a time: "which of these resolves first?",
        // then again with the rest. The first answer is the one
        // that resolves first, which is why the caller puts the
        // list on the stack backwards.
        List<SpellAbility> remaining = new java.util.ArrayList<>(abilities);
        List<SpellAbility> ordered = new java.util.ArrayList<>();
        while (remaining.size() > 1) {
            java.util.LinkedHashMap<String, SpellAbility> byId =
                    new java.util.LinkedHashMap<>();
            java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
            // Spec 0058, item 8 -- each trigger's OWN card, for a mutated
            // creature: which of its cards printed the ability, and whether
            // that card is on top or underneath, with the ability's words.
            com.google.gson.JsonObject sources = new com.google.gson.JsonObject();
            for (SpellAbility ability : remaining) {
                String id = "trigger:" + byId.size() + ":card:" + ability.getHostCard().getId();
                byId.put(id, ability);
                labels.put(id, describe(ability));
                com.google.gson.JsonObject source = mergedSource(ability);
                if (source != null) {
                    sources.add(id, source);
                }
            }
            com.google.gson.JsonObject before = host.arrange();
            if (sources.size() > 0) {
                com.google.gson.JsonObject how = new com.google.gson.JsonObject();
                how.add("sources", sources);
                host.arranging(how);
            }
            try {
                String choice =
                        host.gate().ask(
                                actedForSeat,
                                authorisedSeat,
                                "orderSimultaneousAbilities",
                                new java.util.ArrayList<>(byId.keySet()),
                                true,
                                pending -> host.publishDecision(pending, labels));
                SpellAbility chosen = byId.get(choice);
                if (chosen == null) {
                    break;
                }
                ordered.add(chosen);
                remaining.remove(chosen);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                break;
            } finally {
                host.arranging(before);
            }
        }
        ordered.addAll(remaining);
        return ordered;
    }

    /**
     * Spec 0058, item 8 -- for an ability of a mutated creature, the card
     * among its merged cards that printed it: {card, name, place ("top" or
     * "underneath"), says (the ability's effect, "Destroy an artifact or
     * enchantment an opponent controls.")}. Null for anything else.
     *
     * Forge copies each merged card's abilities onto the creature
     * (CardFactory.getMutatedCloneStates -> CardState.addAbilitiesFrom),
     * and a copied trait keeps the CardState it came from
     * (CardTraitBase.copyHelper), so getOriginalHost() is the merged card
     * that printed it. Failing that, the merged card with a trigger of the
     * same mode and the same words.
     */
    static com.google.gson.JsonObject mergedSource(SpellAbility ability) {
        forge.game.card.Card host = ability.getHostCard();
        if (host == null || !host.hasMergedCard() || host.getMergedCards().size() < 2) {
            return null;
        }
        forge.game.trigger.Trigger trigger = ability.isTrigger() ? ability.getTrigger() : null;
        java.util.List<forge.game.card.Card> parts = new java.util.ArrayList<>();
        host.getMergedCards().forEach(parts::add);
        forge.game.card.Card origin = trigger != null ? trigger.getOriginalHost() : ability.getOriginalHost();
        if (origin == null || !parts.contains(origin)) {
            origin = null;
            String words = trigger == null ? null : trigger.getParamOrDefault("TriggerDescription", "");
            for (forge.game.card.Card part : parts) {
                if (trigger == null || origin != null) {
                    break;
                }
                for (forge.game.trigger.Trigger own : part.getState(part.getCurrentStateName()).getTriggers()) {
                    if (own.getMode() == trigger.getMode()
                            && words.equals(own.getParamOrDefault("TriggerDescription", ""))) {
                        origin = part;
                        break;
                    }
                }
            }
        }
        if (origin == null) {
            return null;
        }
        com.google.gson.JsonObject out = new com.google.gson.JsonObject();
        out.addProperty("card", "card:" + origin.getId());
        String name = ViewerSnapshot.ownName(origin, null);
        out.addProperty("name", name);
        out.addProperty("place", origin == parts.get(0) ? "top" : "underneath");
        String effect = trigger == null ? "" : triggerEffect(trigger.toString(), name);
        String says = PlainWords.capital(PlainWords.thenWords(effect, name));
        if (!says.isEmpty()) {
            out.addProperty("says", says + ".");
        }
        return out;
    }

    /**
     * An ability's description without the cause the engine ends it with: "[Zone Changer: ...]".
     * Spec 0207: the one cut (PlainWords#withoutNote), so a note holding a list
     * ("[Number Attackers: [A, B]]") goes too; the old pattern stopped at its first "]".
     */
    private static String withoutCause(SpellAbility ability) {
        return PlainWords.withoutNote(String.valueOf(ability)).trim();
    }

    /**
     * Phase 9 (owner 2026-10-30): what makes two triggers copies -- the
     * card's NAME and the ability's words, without the cause and without
     * Forge's card numbers ("Goblin Arsonist (65)"), so three Goblin
     * Arsonists dying together are copies as one card's seven triggers are.
     */
    private static String copyText(SpellAbility ability) {
        String name = ability.getHostCard() == null ? "" : ability.getHostCard().getName();
        return name + "|" + withoutCause(ability).replaceAll("\\s*\\(\\d+\\)", "");
    }

    /**
     * Phase 9 -- whether an ability's effect reads what triggered it
     * ("TriggeredCard", "TriggeredObject"...), directly or through an
     * SVar, in itself or any of its sub-abilities. Copies of such an
     * ability can differ by cause, so their order stays a question.
     */
    private static boolean readsCause(SpellAbility ability) {
        for (SpellAbility part = ability; part != null; part = part.getSubAbility()) {
            forge.game.card.Card host = part.getHostCard();
            for (String value : part.getMapParams().values()) {
                if (value.contains("Triggered")) {
                    return true;
                }
                if (host != null && host.hasSVar(value) && host.getSVar(value).contains("Triggered")) {
                    return true;
                }
            }
        }
        return false;
    }

    /**
     * Put the simultaneous abilities on the stack, in order.
     *
     * A port of Forge's human path (placeOrdered). Its loop runs
     * BACKWARDS on purpose: the stack resolves last-in-first-out,
     * so the ability the player wants to resolve first has to go
     * on last. Copied spells take a different route onto the
     * stack, which is Forge's business and keeps Forge's steps;
     * spec 0082 only wraps them in the board's copy batch
     * (Copies). Forge's teammate skip (playedByTeammate) is not
     * ported: no seat has a teammate.
     */
    @Override
    public void orderAndPlaySimultaneousSa(List<SpellAbility> activePlayerSAs) {
        List<SpellAbility> ordered = orderSimultaneous(activePlayerSAs);
        try {
            playOrdered(ordered);
        } finally {
            copiesTotal = 0;
            copyNumber = 0;
        }
    }

    /**
     * Phase 9 W-06 -- while triggers go on the stack: which copy of its
     * trigger this one is, and of how many copies going on together (seven
     * Boggart Shenanigans triggers, with or without other triggers beside
     * them). Copies are as orderSimultaneous counts them: one card's
     * trigger, or the same trigger of other copies of that card, words
     * compared without their cause, the cause never read.
     */
    private int copiesTotal = 0;
    private int copyNumber = 0;

    private static String copyKey(SpellAbility ability) {
        if (!ability.isTrigger() || ability.getHostCard() == null || readsCause(ability)) {
            return null;
        }
        return copyText(ability);
    }

    private void playOrdered(List<SpellAbility> ordered) {
        java.util.Map<String, Integer> totals = new java.util.HashMap<>();
        for (SpellAbility ability : ordered) {
            String key = copyKey(ability);
            if (key != null) {
                totals.merge(key, 1, Integer::sum);
            }
        }
        java.util.Map<String, Integer> placed = new java.util.HashMap<>();
        // Spec 0082 -- copies going onto the stack together (storm's four,
        // Fork's one, a Resonator's): one batch the board can show, each
        // while it is asked "new target?" and while Forge holds it.
        Copies copies = Copies.of(player.getGame());
        copies.batch(ordered);
        try {
            placeOrdered(ordered, totals, placed, copies);
        } finally {
            copies.batchDone();
        }
    }

    private void placeOrdered(List<SpellAbility> ordered, java.util.Map<String, Integer> totals,
                              java.util.Map<String, Integer> placed, Copies copies) {
        for (int i = ordered.size() - 1; i >= 0; i--) {
            SpellAbility next = ordered.get(i);
            String key = copyKey(next);
            copiesTotal = key == null ? 0 : totals.get(key);
            copyNumber = key == null ? 0 : placed.merge(key, 1, Integer::sum);
            if (next.isTrigger() && !next.isCopied()) {
                forge.game.player.PlaySpellAbility.playSpellAbility(this, player, next);
                continue;
            }
            if (next.isCopied()) {
                if (next.isSpell()) {
                    if (!next.getHostCard().isInZone(forge.game.zone.ZoneType.Stack)) {
                        next.setHostCard(
                                player.getGame().getAction().moveToStack(next.getHostCard(), next));
                    } else {
                        player.getGame().getStackZone().add(next.getHostCard());
                    }
                }
                if (next.isMayChooseNewTargets()) {
                    copies.aiming(next);
                    next.setupNewTargets(player);
                }
            }
            player.getGame().getStack().add(next);
            copies.put(next);
        }
    }

    /**
     * A yes-or-no question, asked properly.
     *
     * Forge has a great many of these — use this trigger? pay
     * this cost? take this action? — and they are all the same
     * shape: two explicit answers, neither of them a pass.
     *
     * Deliberately NOT modelled as "one option, and passing
     * means no". A pass is "I decline to act"; "no" is an
     * answer. Collapsing them would mean a disconnected player
     * silently answering no to everything, which §6.112 forbids
     * for exactly this reason.
     *
     * @param fallback what to assume if the worker is shutting
     *                 down mid-question. Chosen by the caller,
     *                 because the safe answer differs: declining
     *                 an optional trigger is safe, and declining
     *                 a mandatory payment is not.
     */
    private boolean askYesNo(String kind, String question, boolean fallback) {
        // Spec 0113 (W1-254, W1-343..W1-346) -- Forge's question in our words, tidied.
        String said = host.tidy(PlainWords.forgeWords(question));
        if ("chooseNumberForKeywordCost".equals(kind)) {
            // An "up to once" extra cost (Offspring, Casualty): the window
            // reads its yes as the cost's own line (spec 0204), as before.
            return askYesNo(kind, new YesNoWords.Words(null, yesLabel(said), "No"), fallback);
        }
        return askYesNo(kind, YesNoWords.plain(said), fallback);
    }

    /**
     * Spec 0221 (Phase 12 Decision 95 S7) -- a yes-or-no question in our
     * words: [words]' title as the question's prompt (the window's title, so
     * the page never builds one from a label), its buttons' own words; the
     * yes and the no told by their roles (GameHost#roleOf), not their words.
     */
    private boolean askYesNo(String kind, YesNoWords.Words words, boolean fallback) {
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        labels.put("confirm:yes", words.yes());
        labels.put("confirm:no", words.no());
        try {
            String choice =
                    host.gate().ask(
                            actedForSeat,
                            authorisedSeat,
                            kind,
                            new java.util.ArrayList<>(labels.keySet()),
                            true,
                            words.title(),
                            pending -> host.publishDecision(pending, labels));
            return "confirm:yes".equals(choice);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return fallback;
        }
    }

    /**
     * Use this optional trigger? — §6.105.
     *
     * Forge's own short-circuit is ported first and it is not an
     * optimisation: a trigger that COSTS something can always be
     * declined by not paying, so asking here as well would ask
     * the same question twice and let a player say yes and then
     * find they had already said no.
     */
    @Override
    public boolean confirmTrigger(forge.game.trigger.WrappedAbility wrapper) {
        SpellAbility sa = wrapper.getWrappedAbility();
        if (sa.hasParam("Cost") && !"0".equals(sa.getParam("Cost"))) {
            return true;
        }
        String card = ViewerSnapshot.nameFor(wrapper.getTrigger().getHostCard(), player.getView());
        // Phase 9 W-04: the bubble shows the card asking, by name.
        host.offerSubject(wrapper, player.getView());
        // Spec 0172 (Decision 31, proposal 3c row 1) -- what the trigger does, in
        // the card's words ("Boggart Shenanigans may deal 1 damage to target
        // player or planeswalker."): the window's line, and its title as the
        // action ("Deal 1 damage?"), the card in the WHO line.
        host.offerEffect(triggerEffect(wrapper.getTrigger().toString(), card));
        return askYesNo(
                "confirmTrigger",
                // Spec 0221 (Decision 95 S7, proposal 3c row 1) -- our sentence for
                // the kind, no possessive: the card is in the window's WHO line,
                // and the page's title is the trigger's own action when it has
                // one ("Deal 1 damage?").
                YesNoWords.TRIGGER,
                // Declining an OPTIONAL trigger is the safe
                // answer when nobody is there to say.
                false);
    }

    /**
     * Searching a library, a graveyard or an exile pile — §6.42,
     * §6.44, §6.50.
     *
     * Rampant Growth finds a basic land; a tutor finds anything.
     * FORGE builds the list: it has already applied the effect's
     * restriction, so what arrives here is exactly what may be
     * taken, and nothing in this file re-reads the card.
     *
     * Delegated to {@link #chooseSingleEntityForEffect}, which is
     * what Forge's own human controller does with this method —
     * one line, passing everything straight through. Both of them
     * then share the delayed reveal.
     *
     * THIS IS THE MOST SENSITIVE LIST IN THE GAME. The options are
     * cards out of a hidden zone, named. They are safe because a
     * decision travels to ONE seat: the frame carries
     * authorisedSeat and the server sends every other participant
     * a bare "cleared" with no options on it (MatchDecisionsTest
     * asserts exactly that). §6.42's rule is kept the same way the
     * snapshots keep it — by what is put on the wire, not by what
     * a page chooses to draw.
     */
    @Override
    public forge.game.card.Card chooseSingleCardForZoneChange(
            forge.game.zone.ZoneType destination,
            List<forge.game.zone.ZoneType> origin,
            SpellAbility sa,
            forge.game.card.CardCollection fetchList,
            forge.game.player.DelayedReveal delayedReveal,
            String selectPrompt,
            boolean isOptional,
            Player decider) {
        foundNothingOutside(sa, origin, fetchList);
        return chooseSingleEntityForEffect(
                fetchList, delayedReveal, sa, selectPrompt, isOptional, decider, null);
    }

    /**
     * Spec 0214 (Phase 12 Decision 88) -- a card of this player's reached
     * outside the game (CR 400.11a: the sideboard) and the engine offers
     * nothing to choose, because this deck has no sideboard or none it may take
     * (spec 0215: a sideboard is optional): Burning Wish and Cunning Wish, Research (a search from
     * [zones] Sideboard), Mountain Mover's trigger, Wizened Arbiter's
     * "reveal a white card you own from outside the game" (a choice from
     * ChoiceZone Sideboard). The player is told why, in the standard report
     * window, about their own card (Decision 59, "say why"; spec 0124's
     * ante report is the same kind of report). Nothing in the game changes:
     * the engine resolves the card exactly as before. Only when the offer is
     * empty -- a learn (Lesson or
     * discard, Player#learnLesson) that offers hand cards is not this.
     */
    private void foundNothingOutside(
            SpellAbility sa, java.util.Collection<forge.game.zone.ZoneType> zones, java.util.Collection<?> offered) {
        // Spec 0215 (Phase 12 Decision 90) -- a deck may have a sideboard now:
        // an empty offer from one says no card in it fits (GameHost#foundNothing
        // picks the words); a deck with none keeps spec 0214's sentence.
        if (sa == null || offered == null || !offered.isEmpty() || zones == null
                || !zones.contains(forge.game.zone.ZoneType.Sideboard)) {
            return;
        }
        // Spec 0236 (FOUND-NOTHING, AGENT-SIDEBOARD) -- only of this player's own
        // look outside the game. Not the second step, where a player chooses
        // among the cards just found (Turtles Forever, Extrapolate the
        // Impossible: "An opponent chooses ..."), and not while another player
        // controls this one: nobody looked there (CR 724.4).
        if (sa.hasParam("Chooser") || sa.getParamOrDefault("ChangeType", "").contains("IsRemembered")
                || actedForSeat != authorisedSeat) {
            return;
        }
        host.foundNothing(player, sa.getHostCard());
    }

    /**
     * Spec 0236 (AGENT-SIDEBOARD) -- a card outside the game while somebody
     * else answers for this player (Opposition Agent, Mindslaver): only the
     * player themself may see it (CR 724.4), so it is never offered, named or
     * shown to the one who controls them.
     */
    private boolean outsideTheirGame(Object candidate) {
        return actedForSeat != authorisedSeat && candidate instanceof forge.game.card.Card card
                && card.isInZone(forge.game.zone.ZoneType.Sideboard);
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

    /**
     * Choose one thing for an effect — §6.90, §6.93.
     *
     * The generic chooser, and the one most effects end up in:
     * "sacrifice a creature", "exile a card", "choose a player".
     * Forge supplies both the candidates and the WORDING, and
     * the wording is what makes it answerable — without it the
     * player sees a list of names and no question.
     *
     * An empty list is no choice, as in Forge's own human
     * controller. Forge's other short-circuit -- a single candidate
     * you are REQUIRED to pick, taken without asking -- is not ported
     * (spec 0104, Q1 A): it is asked like any other choice, except
     * Forge's "Chooser:" step offering this player alone (see
     * chooseOne) and a token's only defender (onlyDefenderForAToken).
     *
     * `delayedReveal` carries cards Forge would show the player
     * while they choose — the top of a library, say. It used to
     * be dropped here, which left a choice that depends on seeing
     * them being made blind; it is now part of the prompt. See
     * {@link #revealed}.
     */
    @Override
    public <T extends forge.game.GameEntity> T chooseSingleEntityForEffect(
            forge.util.collect.FCollectionView<T> optionList,
            forge.game.player.DelayedReveal delayedReveal,
            SpellAbility sa,
            String title,
            boolean isOptional,
            Player targetedPlayer,
            java.util.Map<String, Object> params) {
        if (onlyDefenderForAToken(optionList, isOptional, params)) {
            return optionList.get(0);
        }
        // Spec 0104 -- Forge's own question: asked in the card's words.
        return chooseOne(optionList, delayedReveal, sa, title, isOptional, true);
    }

    /**
     * Spec 0256 item 6 (Phase 12 Decision 123) -- the one exception to spec
     * 0104: a token entering attacking (Hero of Bladehold's Soldiers) with one
     * possible defender attacks it, unasked. Forge names the token entering
     * combat as the question's "Attacker" (SpellAbilityEffect.addToCombat); a
     * creature already attacking is being moved to another defender, and asks.
     */
    private static boolean onlyDefenderForAToken(
            forge.util.collect.FCollectionView<?> defenders,
            boolean isOptional,
            java.util.Map<String, Object> params) {
        return !isOptional && defenders != null && defenders.size() == 1 && params != null
                && params.get("Attacker") instanceof forge.game.card.Card token
                && token.isToken()
                && !token.isAttacking();
    }

    /**
     * One card or player for an effect. [cardWords]: the prompt is the
     * effect's own description (spec 0104, {@link #choicePrompt}), Forge's
     * [title] only when it has none; false for a question this file words
     * itself (a vote, assist).
     */
    private <T extends forge.game.GameEntity> T chooseOne(
            forge.util.collect.FCollectionView<T> optionList,
            forge.game.player.DelayedReveal delayedReveal,
            SpellAbility sa,
            String title,
            boolean isOptional,
            boolean cardWords) {
        if (optionList == null || optionList.isEmpty()) {
            return null;
        }
        java.util.List<T> candidates = new java.util.ArrayList<>();
        optionList.forEach(candidates::add);
        // Spec 0206 (Gate 9 G9-B2-D02) -- the engine's source chooser
        // (ChooseSourceEffect: Harm's Way, the Circles of Protection) puts its
        // list's section headings in as fake cards ("--PERMANENTS:--"), which
        // it never accepts as an answer (it asks again). They are never
        // offered: the engine's own test, a name starting "--"
        // (ChooseSourceEffect.hasSourceLeft).
        candidates.removeIf(MatchController::isListHeading);
        candidates.removeIf(this::outsideTheirGame);
        if (candidates.isEmpty()) {
            return null;
        }

        // WHAT ELSE THE PLAYER IS LOOKING AT.
        //
        // A "delayed reveal" is Forge's word for cards shown to the
        // chooser that are not themselves choices: look at the top
        // seven, put a permanent onto the battlefield, and the four
        // lands you also saw are the delayed reveal. Forge's human
        // path puts them in the same dialog as the choices.
        //
        // This was being dropped on the floor, so the question
        // arrived without the context that made it a decision
        // rather than a guess. It goes in the prompt, which travels
        // to the one authorised seat exactly as the options do.
        String context = revealed(delayedReveal);
        String words = cardWords && choiceInCardWords(sa) ? choicePrompt(sa) : null;
        String asked = words == null ? title : words;
        String prompt = context.isEmpty() ? asked : asked + " " + context;

        // Spec 0104 (owner, Q1 A) -- a required choice with ONE candidate
        // is asked like any other: Appetite for Brains with one card of
        // mana value 4 or more in Bob's hand used to be picked for Alice,
        // unseen, while Thoughtseize and the edicts always asked. The rules
        // narrow; the player clicks (FORGE-RULE). No shortcut here -- but
        // one: Forge's own "Chooser:" step (ChangeZoneEffect, an effect's
        // `Chooser$ You`) offers this player alone, before the real choice.
        // That is the card saying who chooses, not a choice the card gives;
        // the approved flow is one click, on the card (spec 0104, item 1).
        if (!isOptional && candidates.size() == 1 && candidates.get(0) == player
                && sa != null && sa.hasParam("Chooser")) {
            return candidates.get(0);
        }
        // Spec 0258 item 18 (Decision 125) -- the same for the player who
        // splits or chooses the piles (Fact or Fiction's `Separator$
        // Opponent`, a TwoPiles `Chooser$`): with one player it could be, the
        // card has said who, and Forge's "Chooser:" is not asked. The
        // windows that follow say what is done: "Split these into 2 piles",
        // "Choose a pile".
        if (!isOptional && candidates.size() == 1 && candidates.get(0) instanceof Player
                && sa != null && sa.getApi() == forge.game.ability.ApiType.TwoPiles
                && (sa.hasParam("Separator") || sa.hasParam("Chooser"))) {
            return candidates.get(0);
        }
        // Spec 0169 (B5) -- the same thing asked twice: Forge's attach effect
        // asks "which one" over the target the player has already clicked
        // (Bonesplitter's equip: "Attach to a creature you control", then a
        // second bubble with nothing to offer). The first click is the answer.
        if (answeredByTheTargetClick(sa, candidates, isOptional)) {
            return candidates.get(0);
        }

        java.util.LinkedHashMap<String, T> byId = new java.util.LinkedHashMap<>();
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        for (T candidate : candidates) {
            // §6.46 — typed, because a card id and a player id
            // share a number space.
            String id = (candidate instanceof forge.game.card.Card card)
                    ? "card:" + card.getId()
                    : "player:" + candidate.getId();
            byId.put(id, candidate);
            // The name as this player sees it. Forge's toString adds its
            // internal number ("Island (69)"), which a search showed on
            // every button (Phase 9 W-09, rule 2).
            labels.put(id, candidate instanceof forge.game.card.Card card
                    ? ViewerSnapshot.nameFor(card, player.getView())
                    : String.valueOf(candidate));
        }

        // Phase 9 W-09 -- a search, the top few, another player's hand:
        // the cards as pictures in the tray.
        String zone = zoneToShow(candidates);
        java.util.List<forge.game.card.Card> showing = cardsAmong(candidates);
        com.google.gson.JsonObject how = zone == null ? null : layout("zone", zone);
        // Spec 0215 (Phase 12 Decision 90, S2) -- the engine's companion choice
        // before the opening hands (Player#assignCompanion: CompanionChoose):
        // the page asks "Lurrus can be your companion" (Use / Not this game).
        if (how != null && sa != null && sa.getApi() == forge.game.ability.ApiType.CompanionChoose) {
            how.addProperty("companion", true);
        }
        whoseLibrary(zone, showing, how);
        if ("hand".equals(zone)) {
            alsoShown(showing, delayedReveal, sa, how);
        }
        try {
            Asking<String> asking = () -> host.gate().ask(
                    actedForSeat,
                    authorisedSeat,
                    "chooseSingleEntityForEffect",
                    new java.util.ArrayList<>(byId.keySet()),
                    !isOptional,
                    prompt,
                    pending -> host.publishDecision(pending, labels));
            String choice = zone == null
                    ? asking.ask()
                    : shown(showing, how, asking);
            if (DecisionGate.PASS.equals(choice)) {
                // Only reachable when the choice was optional;
                // the gate refuses a pass otherwise.
                return null;
            }
            T chosen = byId.get(choice);
            // A required choice whose answer no longer exists
            // still has to produce something, or the effect
            // stalls. The first candidate is the only answer
            // certainly still valid.
            return chosen == null && !isOptional ? candidates.get(0) : chosen;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return isOptional ? null : candidates.get(0);
        }
    }

    /** Spec 0206 -- one of the engine's list headings, a fake card named "--...". */
    static boolean isListHeading(Object candidate) {
        return candidate instanceof forge.game.card.Card card && card.getName() != null
                && card.getName().startsWith("--");
    }

    /**
     * Spec 0169 (B5) -- a required choice whose one candidate is a target this
     * very ability already holds (the player clicked it for "Attach to a
     * creature you control"; Forge's AttachEffect then asks over its own
     * targets): answered by that click. Anything else is asked as before
     * (spec 0104, Q1 A): a choice from a hand, an edict, an optional one, a
     * candidate the ability did not target.
     */
    static boolean answeredByTheTargetClick(SpellAbility sa, java.util.List<?> candidates, boolean isOptional) {
        return !isOptional && candidates.size() == 1 && sa != null && sa.usesTargeting()
                && sa.getTargets().contains(candidates.get(0));
    }

    /**
     * "Do you want to do this?" — the general form.
     *
     * Forge supplies the wording every time, which is what makes
     * these answerable: the kind says it is a confirmation and
     * the message says what of.
     *
     * When `options` is non-empty this is not a yes/no at all —
     * Forge is offering its own named answers, and they are
     * shown instead of inventing Yes and No.
     */
    @Override
    public boolean confirmAction(
            SpellAbility sa,
            forge.game.player.PlayerActionConfirmMode mode,
            String message,
            List<String> options,
            forge.game.card.Card cardToShow,
            java.util.Map<String, Object> params) {
        if (options != null && !options.isEmpty()) {
            java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
            for (String option : options) {
                labels.put("choice:" + labels.size(), option);
            }
            // Spec 0236 (E16) -- the engine's words put plainly, as every yes/no question's are.
            String asked = PlainWords.forgeWords(message);
            try {
                String choice =
                        host.gate().ask(
                                actedForSeat,
                                authorisedSeat,
                                "confirmAction",
                                new java.util.ArrayList<>(labels.keySet()),
                                true,
                                asked,
                                pending -> host.publishDecision(pending, labels));
                // Forge's own convention: the FIRST option is the
                // affirmative one.
                return "choice:0".equals(choice);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return false;
            }
        }
        // Spec 0221 (Decision 95 S7) -- our sentence for the ability's kind when there is one.
        YesNoWords.Words ours = YesNoWords.forAction(sa, mode);
        if (ours != null) {
            return askYesNo("confirmAction", ours, false);
        }
        return askYesNo("confirmAction", engineWords("confirmAction", sa == null ? null : sa.getHostCard(), message), false);
    }

    /** Apply this replacement effect? Forge asks; the player answers. */
    @Override
    public boolean confirmReplacementEffect(
            forge.game.replacement.ReplacementEffect replacement,
            SpellAbility effect,
            forge.game.GameEntity affected,
            String question) {
        return askYesNo("confirmReplacementEffect",
                engineWords("confirmReplacementEffect", replacement == null ? null : replacement.getHostCard(), question),
                false);
    }

    @Override
    public boolean confirmStaticApplication(
            forge.game.card.Card host,
            forge.game.player.PlayerActionConfirmMode mode,
            String message,
            String logic) {
        return askYesNo("confirmStaticApplication", engineWords("confirmStaticApplication", host, message), false);
    }

    /**
     * Spec 0172 (Phase 12 Standard 3, proposal 3d rule 4) -- a yes/no question
     * in the engine's own words: when none of our patterns rewrites it
     * (PlainWords#forgeWords leaves it as it is), it is recorded in the
     * worker's log with its kind and card. Returns [question] unchanged.
     */
    static String engineWords(String kind, forge.game.card.Card card, String question) {
        if (question != null && question.replaceAll("[ \t]+", " ").trim()
                .equals(PlainWords.forgeWords(question))) {
            PlainWords.recordFallback(kind, card == null ? null : card.getName(), question);
        }
        return question;
    }

    /**
     * Pay this optional cost?
     *
     * Declining is the safe fallback: not paying means the thing
     * does not happen, which is recoverable. Paying something
     * nobody agreed to is not.
     */
    @Override
    public boolean confirmPayment(
            forge.game.cost.CostPart costPart, String question, SpellAbility sa) {
        if (paying != null && paying.asked(costPart)) {
            return true; // spec 0243: agreed to with the rest of the cost
        }
        // Spec 0221 -- a payment: "Pay" / "Don't pay", the engine's question cleaned as its title.
        return askYesNo("confirmPayment", YesNoWords.payment(host.tidy(PlainWords.forgeWords(
                engineWords("confirmPayment", sa == null ? null : sa.getHostCard(), question)))), false);
    }

    /**
     * Play something an effect told you to play.
     *
     * "You may cast target card without paying its mana cost"
     * and similar. A faithful port with no choice in it: any
     * decision inside comes back through this controller as
     * usual.
     */
    @Override
    public boolean playSaFromPlayEffect(SpellAbility targetSa) {
        return forge.game.player.PlaySpellAbility.playSpellAbility(this, player, targetSa);
    }

    /** A triggered ability resolving. Also a port, also no choice. */
    @Override
    public boolean playTrigger(
            forge.game.card.Card host,
            forge.game.trigger.WrappedAbility wrapper,
            boolean isMandatory) {
        return forge.game.player.PlaySpellAbility.playSpellAbilityNoStack(
                this, player, wrapper, false);
    }

    /**
     * §6.94 — combat, which is the player's and Forge's together.
     *
     * Who attacks and who blocks is entirely the player's. What
     * is LEGAL is Forge's, asked through CombatUtil every time.
     * An interruption leaves combat as it stands rather than
     * inventing attackers: an empty attack is a legal turn, and
     * a made-up one is not recoverable.
     */
    @Override
    public void declareAttackers(Player attacker, forge.game.combat.Combat combat) {
        try {
            new CombatChoices(host, actedForSeat, authorisedSeat, player.getView())
                    .declareAttackers(attacker, combat);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    @Override
    public java.util.Map<forge.game.card.Card, Integer> assignCombatDamage(
            forge.game.card.Card attacker,
            forge.game.card.CardCollectionView blockers,
            forge.game.card.CardCollectionView remaining,
            int damageDealt,
            forge.game.GameEntity defender,
            boolean overrideOrder) {
        try {
            return new CombatChoices(host, actedForSeat, authorisedSeat, player.getView())
                    .assignCombatDamage(attacker, blockers, damageDealt, defender, overrideOrder);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            // All of it to the first blocker: a legal assignment,
            // and better than none while the worker is stopping.
            java.util.Map<forge.game.card.Card, Integer> fallback = new java.util.HashMap<>();
            fallback.put(blockers.isEmpty() ? null : blockers.get(0), damageDealt);
            return fallback;
        }
    }

    @Override
    public void declareBlockers(Player defender, forge.game.combat.Combat combat) {
        try {
            new CombatChoices(host, actedForSeat, authorisedSeat, player.getView())
                    .declareBlockers(defender, combat);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    /**
     * Labels for a client that has no game state yet.
     *
     * §6.49 — presentation hints, not authority. When viewer
     * snapshots exist the client will identify an action from the
     * state it already holds (§6.48), and these become redundant
     * rather than load-bearing.
     */
    private java.util.LinkedHashMap<String, String> labelsFor(
            java.util.LinkedHashMap<String, SpellAbility> byId) {
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        byId.forEach((id, sa) -> labels.put(id, describe(sa)));
        return labels;
    }

    /**
     * One action, with WHAT IT COSTS.
     *
     * Reported by the owner: on turn one with no lands, three
     * instants were offered and none could be cast. They were
     * right that it looks wrong, and the cost is the missing
     * half of the picture -- "Fiery Temper" says nothing about
     * affordability, "Fiery Temper · {2}{R}" says everything when
     * the battlefield is empty.
     *
     * This is a LEGIBILITY fix and not a filter, deliberately.
     * Screening the list by affordability would mean deciding
     * what a board can pay, which Forge does not offer outside
     * its AI (CostPartMana.canPay returns true unconditionally)
     * and which hides legal plays the moment anything reduces a
     * cost, grants convoke, or plays for free. §6.50's second
     * rules engine is wrong in exactly the cases people build
     * decks around, so the player is told the cost and left to
     * judge.
     */
    private String describe(SpellAbility sa) {
        // P6-I — as THIS player may know it: a face-down card's own
        // name is empty, which left its controller choosing between
        // options that began " — {1}{U} — Morph".
        String name = spellName(sa);
        // Spec 0057, item 1 -- an alternative cost (Allosaurus Rider) said
        // once, as the card's reminder says it: "Exile two green cards from
        // your hand instead of paying {5}{G}{G}". Forge's own line called it
        // an ADDITIONAL cost, in its script shorthand ("Card.Green"), then
        // repeated it in brackets.
        String instead = alternativeCostLine(sa);
        if (instead != null) {
            return name + " · " + instead;
        }
        String cost = costOf(sa);
        // Spec 0207 (Decision 74) -- a trigger's words without the engine's note after them.
        String what = PlainWords.withoutNote(String.valueOf(sa)).trim();

        // Forge's own description often repeats the card name
        // ("Hellspark Elemental - Creature 3 / 1") and, for a
        // mana ability, the cost as well ("{T}: Add {R}"). Seen
        // on screen, the line read "Hellspark Elemental — {1}{R}
        // — Hellspark Elemental - Creature 3 / 1", which buries
        // the only part that differs between two options.
        if (what.startsWith(name)) {
            what = what.substring(name.length()).replaceFirst("^\s*[-–—:]\s*", "").trim();
        }
        if (!cost.isEmpty() && what.startsWith(cost)) {
            cost = "";
        }
        // Spec 0113 (W1-219, W1-262, W1-331, W1-332, W1-350) -- never Forge's
        // "Creature 3 / 1", "by Courser of Kruphix (50)" or " - ".
        forge.game.card.Card host = sa.getHostCard();
        String zone = host == null || host.getZone() == null ? null : ActionReports.zoneWords(host.getZone().getZoneType());
        String other = host != null && host.isAdventureCard()
                ? host.getState(forge.card.CardStateName.Secondary).getName() : null;
        String cast = castLine(sa, what);
        what = cast != null ? cast : actionWords(what, zone, other);
        // Spec 0197 -- Forge writes the power-up keyword "Power-Up" before its
        // dash; the card prints "Power-up" (as exhaust's "Exhaust" is printed),
        // so the label says it the card's way and its dash is the card's own.
        what = what.replace("Power-Up \u2014", "Power-up \u2014");

        StringBuilder label = new StringBuilder(name);
        if (!cost.isEmpty()) {
            label.append(" · ").append(cost);
        }
        if (!what.isEmpty()) {
            label.append(" · ").append(what);
        }
        return label.toString();
    }

    /**
     * Spec 0266 item 1 (Decision 134 Q1 A) -- a permanent spell's plain cast
     * says what the card does: "Cast Bonesplitter. Equipped creature gets
     * +2/+0. Equip {1}", the card's own words as the game holds them (the
     * close-up's), reminder text left out; a card with none, "Cast Grizzly
     * Bears." Forge's own line ([what], the name taken off) is only the
     * card's type ("Creature 2 / 2", or nothing), which said nothing. Null for
     * anything else: an instant or sorcery, another way to cast, a face-down card.
     */
    static String castLine(SpellAbility sa, String what) {
        forge.game.card.Card host = sa == null ? null : sa.getHostCard();
        if (host == null || !sa.isSpell() || host.isFaceDown() || host.isInstant() || host.isSorcery()
                || !(what.isEmpty() || POWER_TOUGHNESS.matcher(what).matches())) {
            return null;
        }
        String name = host.getName();
        String rules = ViewerSnapshot.rulesText(host.getView(), host.getView().getCurrentState(), name);
        StringBuilder line = new StringBuilder("Cast ").append(name).append('.');
        for (String part : rules == null ? new String[0] : rules.split("\n")) {
            String said = part.replaceAll("\\s*\\([^()]*\\)", "").trim();
            if (said.isEmpty()) {
                continue;
            }
            char last = line.charAt(line.length() - 1);
            line.append(last == '.' || last == '!' || last == ')' ? " " : ". ").append(said);
        }
        return line.toString();
    }

    /**
     * Spec 0057, item 1 -- a spell cast for an alternative cost a static
     * ability grants ("You may exile two green cards from your hand rather
     * than pay this spell's mana cost"): its cost's own parts, then what
     * they replace. Null for any other option.
     */
    static String alternativeCostLine(SpellAbility sa) {
        if (sa == null || !sa.isSpell() || sa.getPayCosts() == null) {
            return null;
        }
        String described = String.valueOf(sa.getDescription());
        boolean alternative = sa.isOptionalCostPaid(forge.game.spellability.OptionalCost.AltCost)
                || described.contains(" instead of its mana cost)");
        if (!alternative) {
            return null;
        }
        java.util.List<String> parts = new java.util.ArrayList<>();
        String host = sa.getHostCard() == null ? "" : sa.getHostCard().getName();
        for (forge.game.cost.CostPart part : sa.getPayCosts().getCostParts()) {
            if (part instanceof forge.game.cost.CostPartMana mana) {
                forge.card.mana.ManaCost m = mana.getMana();
                if (m == null || m.isNoCost() || m.isZero()) {
                    continue;
                }
                parts.add(m.toString());
            } else {
                parts.add(PlainWords.named(part.toString(), host));
            }
        }
        forge.card.mana.ManaCost printed = sa.getCardState() != null
                ? sa.getCardState().getManaCost()
                : sa.getHostCard() == null ? null : sa.getHostCard().getManaCost();
        return PlainWords.insteadOf(parts, printed == null || printed.isNoCost() ? "" : printed.toString());
    }

    /**
     * Spec 0057, item 5 -- for each card in hand with an option that DISCARDS
     * it (cycling, landcycling, a channel-style ability from the hand), what
     * each of its options is: "land" (its land play), "spell" (its ordinary
     * cast), or the discarding kind, with the words the menu shows. Read off
     * Forge's own ability (its keyword, its zone, its cost), never the card's
     * text. Cards without such a choice get nothing: their menu is as before.
     */
    private java.util.Map<String, com.google.gson.JsonObject> usesFor(
            java.util.Map<String, SpellAbility> byId) {
        java.util.Map<Integer, java.util.List<String>> byCard = new java.util.HashMap<>();
        java.util.Map<String, String> ways = new java.util.HashMap<>();
        for (java.util.Map.Entry<String, SpellAbility> option : byId.entrySet()) {
            SpellAbility sa = option.getValue();
            forge.game.card.Card card = sa.getHostCard();
            if (card == null || !card.isInZone(forge.game.zone.ZoneType.Hand)) {
                continue;
            }
            byCard.computeIfAbsent(card.getId(), k -> new java.util.ArrayList<>()).add(option.getKey());
            ways.put(option.getKey(), wayOf(sa));
        }
        java.util.Map<String, com.google.gson.JsonObject> uses = new java.util.HashMap<>();
        for (java.util.List<String> ids : byCard.values()) {
            boolean discards = ids.stream().map(ways::get)
                    .anyMatch(w -> "cycling".equals(w) || "landcycling".equals(w) || "channel".equals(w));
            if (!discards) {
                continue;
            }
            for (String id : ids) {
                String way = ways.get(id);
                if (way == null) {
                    continue;
                }
                SpellAbility sa = byId.get(id);
                forge.game.card.Card card = sa.getHostCard();
                com.google.gson.JsonObject use = new com.google.gson.JsonObject();
                use.addProperty("kind", way);
                switch (way) {
                    case "land" -> {
                        use.addProperty("title", "Play it as your land");
                        if (entersTapped(card)) {
                            use.addProperty("line", "It comes in tapped.");
                        }
                    }
                    case "spell" -> {
                        use.addProperty("title", "Cast it");
                        // Spec 0113 (W1-349) -- the printed type-line dash ("Creature — Goblin").
                        String types = card.getType() == null ? "" : card.getType().toString().replace(" - ", " — ");
                        if (!types.isBlank()) {
                            use.addProperty("line", types);
                        }
                        String cost = costOf(sa);
                        if (!cost.isBlank()) {
                            use.addProperty("cost", cost);
                        }
                    }
                    default -> {
                        String keyword = "landcycling".equals(way)
                                ? sa.getParamOrDefault("PrecostDesc", "")
                                : "channel".equals(way) ? sa.getParamOrDefault("PrecostDesc", "") : "Cycling";
                        use.addProperty("title", PlainWords.discardTitle(way, keyword));
                        forge.game.cost.Cost costs = sa.getPayCosts();
                        if (costs != null && costs.hasManaCost()) {
                            String mana = costs.getTotalMana().toString().trim();
                            if (!mana.isEmpty() && !"{0}".equals(mana)) {
                                use.addProperty("cost", mana);
                            }
                        }
                        String effect = PlainWords.effectWords(
                                sa.getParamOrDefault("SpellDescription", String.valueOf(sa.getDescription())),
                                card.getName());
                        // Spec 0058, item 3: "..., then deal 3 damage to a
                        // creature (3 Goblins)" -- the Gempalms' cycle trigger.
                        String then = "cycling".equals(way) || "landcycling".equals(way) ? whenCycled(card) : null;
                        if (then != null && !effect.isBlank()) {
                            String e = effect.trim();
                            effect = (e.endsWith(".") ? e.substring(0, e.length() - 1) : e) + ", then " + then + ".";
                        }
                        use.addProperty("line", PlainWords.discardLine(card.getName(), effect, card.isLand()));
                    }
                }
                uses.put(id, use);
            }
        }
        return uses;
    }

    /**
     * Spec 0258 item 20 -- a spell cast face down (morph, disguise, a card
     * cast face down by another's permission): "Cast face down · 3 mana",
     * "A hidden 2/2. Turn it face up later for its morph cost." Null for any
     * other option.
     */
    static com.google.gson.JsonObject faceDownUse(SpellAbility sa) {
        if (sa == null || !sa.isSpell() || !sa.isCastFaceDown()) {
            return null;
        }
        forge.game.cost.Cost costs = sa.getPayCosts();
        int mana = costs == null || !costs.hasManaCost() ? 0 : costs.getTotalMana().getCMC();
        forge.game.card.Card card = sa.getHostCard();
        String keyword = null;
        for (forge.game.keyword.Keyword k : java.util.List.of(forge.game.keyword.Keyword.MORPH,
                forge.game.keyword.Keyword.MEGAMORPH, forge.game.keyword.Keyword.DISGUISE)) {
            if (card != null && card.hasKeyword(k)) {
                keyword = k.toString().toLowerCase(java.util.Locale.ROOT);
            }
        }
        com.google.gson.JsonObject use = new com.google.gson.JsonObject();
        use.addProperty("kind", "facedown");
        use.addProperty("title", faceDownTitle(mana));
        use.addProperty("line", faceDownLine(keyword));
        return use;
    }

    /** "Cast face down · 3 mana". */
    static String faceDownTitle(int mana) {
        return "Cast face down · " + mana + " mana";
    }

    /** "A hidden 2/2. Turn it face up later for its morph cost." */
    static String faceDownLine(String keyword) {
        return keyword == null ? "A hidden 2/2."
                : "A hidden 2/2. Turn it face up later for its " + keyword + " cost.";
    }

    /**
     * Spec 0061, item 1 -- each card in hand whose every option offered now
     * throws it away (cycling, landcycling, channel: `uses` says which): the
     * play it does NOT have, as a greyed row for its menu -- {"Play it as
     * your land" or "Cast it", why (WhyNot's words, without the full stop,
     * as the approved canvas has them), "land" or "spell"}. Nothing here
     * offers or withholds anything: Forge's options are unchanged.
     */
    private java.util.Map<String, String[]> missingPlays(
            java.util.Map<String, SpellAbility> byId, java.util.Map<String, com.google.gson.JsonObject> uses) {
        java.util.Map<Integer, Boolean> onlyThrows = new java.util.LinkedHashMap<>();
        java.util.Map<Integer, forge.game.card.Card> cards = new java.util.HashMap<>();
        for (java.util.Map.Entry<String, SpellAbility> option : byId.entrySet()) {
            forge.game.card.Card card = option.getValue().getHostCard();
            if (card == null || !card.isInZone(forge.game.zone.ZoneType.Hand)) {
                continue;
            }
            com.google.gson.JsonObject use = uses.get(option.getKey());
            String kind = use == null || !use.has("kind") ? null : use.get("kind").getAsString();
            boolean throwsAway = "cycling".equals(kind) || "landcycling".equals(kind) || "channel".equals(kind);
            cards.put(card.getId(), card);
            onlyThrows.merge(card.getId(), throwsAway, Boolean::logicalAnd);
        }
        java.util.Map<String, String[]> rows = new java.util.LinkedHashMap<>();
        onlyThrows.forEach((id, only) -> {
            if (!only) {
                return;
            }
            forge.game.card.Card card = cards.get(id);
            String why = WhyNot.play(card, player);
            if (why.endsWith(".")) {
                why = why.substring(0, why.length() - 1);
            }
            rows.put("card:" + id, card.isLand()
                    ? new String[] {"Play it as your land", why, "land"}
                    : new String[] {"Cast it", why, "spell"});
        });
        return rows;
    }

    /** Spec 0057, item 5 -- what an option of a card in hand does with it; null for anything else. */
    private static String wayOf(SpellAbility sa) {
        if (sa.isLandAbility()) {
            return "land";
        }
        if (sa.isKeyword(forge.game.keyword.Keyword.TYPECYCLING)) {
            return "landcycling";
        }
        if (sa.isKeyword(forge.game.keyword.Keyword.CYCLING)) {
            return "cycling";
        }
        if (sa.isActivatedAbility() && sa.getPayCosts() != null) {
            for (forge.game.cost.CostPart part : sa.getPayCosts().getCostParts()) {
                if (part instanceof forge.game.cost.CostDiscard && part.payCostFromSource()) {
                    return "channel";
                }
            }
        }
        if (sa.isSpell() && sa.isBasicSpell() && alternativeCostLine(sa) == null) {
            return "spell";
        }
        return null;
    }

    /** Forge's own test for a tapped land (its AI's): "CARDNAME enters tapped." */
    private static boolean entersTapped(forge.game.card.Card card) {
        for (forge.game.replacement.ReplacementEffect repl : card.getReplacementEffects()) {
            if ("CARDNAME enters tapped.".equals(repl.getParamOrDefault("Description", ""))) {
                return true;
            }
        }
        return false;
    }

    /** Questions that start with a verb read on after "Yes, ": "Yes, pay {2} for Rhystic Study". */
    private static final java.util.Set<String> VERBS = java.util.Set.of(
            "Use", "Pay", "Do", "Put", "Return", "Sacrifice", "Discard", "Exile", "Draw", "Reveal", "Shuffle",
            "Cast", "Play", "Tap", "Untap", "Search", "Choose", "Keep", "Take", "Have", "Add", "Remove", "Let");

    /**
     * Phase 9 Amendment 13 (item 11) -- the yes answer, without a dash:
     * "Yes, pay {2} for Rhystic Study" for a question that starts with a
     * verb; "Yes: Mages' Contest: top the bid?" keeps a name's capital.
     */
    public static String yesLabel(String question) {
        String q = question == null ? "" : question.trim();
        int space = q.indexOf(' ');
        String first = space > 0 ? q.substring(0, space) : q;
        if (VERBS.contains(first)) {
            String said = q.endsWith("?") ? q.substring(0, q.length() - 1) : q;
            return "Yes, " + Character.toLowerCase(said.charAt(0)) + said.substring(1);
        }
        return "Yes: " + q;
    }

    /**
     * What this costs, from wherever Forge keeps it.
     *
     * An ACTIVATED ability carries its own pay costs; a SPELL
     * usually does not, and the mana cost lives on the card. The
     * first version read only the ability's and showed nothing
     * at all for every spell -- which is precisely the case the
     * owner reported.
     */
    static String costOf(SpellAbility sa) {
        forge.game.cost.Cost costs = sa.getPayCosts();
        // Spec 0169 (B3) -- a SPELL's cost is its mana cost. Forge's text for a
        // spell's costs leaves the mana out and says only the extra part ("As
        // an additional cost to cast this spell, sacrifice an artifact or
        // creature."), which for Deadly Dispute, Village Rites and about 215
        // others became the whole cost, and describe() then dropped the
        // words as a repeat: no mana cost anywhere on the button. The extra
        // cost stays in the words after it. A flashback or escape cast keeps
        // its own cost here too: Forge puts it on that cast's pay costs
        // (Think Twice's {2}{U}, Cling to Dust's {3}{B} with the exile part in
        // the words); an alternative cost a static grants is
        // alternativeCostLine's (spec 0057).
        if (sa.isSpell()) {
            if (costs != null && costs.hasManaCost()) {
                String mana = costs.getTotalMana().toString().trim();
                if (!mana.isEmpty()) {
                    return mana;
                }
            }
            return faceManaCost(sa);
        }
        if (costs != null) {
            String text = costs.toString();
            if (text != null && !text.isBlank() && !"".equals(text.trim())) {
                // Cost text is Forge's TEMPLATE: a cost that names its
                // own card says "CARDNAME", which Forge substitutes
                // when it shows it. Seen on a graveyard ability as
                // "{3}{U}, Exile CARDNAME from your graveyard".
                return PlainWords.named(text.trim(), sa.getHostCard().getName());
            }
            // Some abilities carry a mana cost whose TEXT is blank -- a
            // Room's "Unlock Locker Room" costs {4}{U}, and fell through to
            // the card's open door, {U} (found 2026-10-20, P6-AJ).
            if (costs.hasManaCost()) {
                String mana = costs.getTotalMana().toString().trim();
                if (!mana.isEmpty()) {
                    return mana;
                }
            }
        }
        return faceManaCost(sa);
    }

    /**
     * The FACE this spell is cast from, when it has one: Fire's {1}{R},
     * Stomp's {1}{R}, a Room door's own cost. The card's mana cost is
     * the combined one ({2}{R}{U} for Fire // Ice), which put the
     * wrong price on every half (found by the P6-AJ scenarios,
     * 2026-10-20). A fused cast's state is the whole card, so it keeps
     * the combined cost, which is what fusing costs.
     */
    private static String faceManaCost(SpellAbility sa) {
        forge.card.mana.ManaCost mana = sa.isSpell() && sa.getCardState() != null
                ? sa.getCardState().getManaCost()
                : sa.getHostCard().getManaCost();
        return mana == null ? "" : mana.toString().trim();
    }

    /**
     * The name a spell is cast UNDER: its face's ("Fire", "Stomp", "Locker
     * Room") rather than the whole card's. Face-down cards keep
     * {@link ViewerSnapshot#nameFor}'s rules.
     */
    private String spellName(SpellAbility sa) {
        forge.game.card.Card host = sa.getHostCard();
        if (sa.isSpell() && !host.isFaceDown() && sa.getCardState() != null) {
            String face = sa.getCardState().getName();
            if (face != null && !face.isBlank()) {
                return face;
            }
        }
        return ViewerSnapshot.nameFor(host, player.getView());
    }

    // ---- notifications, not decisions ------------------------------------

    /**
     * §6.96, §6.98 — FORGE says these cards are unsupported.
     *
     * Not a decision: Forge is telling us, at game start, that it
     * cannot play some of what is in the deck. Swallowing it would
     * mean a match that starts and then behaves as though those
     * cards were not there — a game that looks fine and is subtly
     * not the game the player built.
     *
     * Recorded on the host (GameHost#noteUnsupported). Nothing reads
     * that record yet (GameHost#unsupportedCards has no caller), so
     * nothing is refused here: the deck preflight (MatchPreflight) is
     * what keeps such cards out.
     */
    @Override
    public void revealUnsupported(
            java.util.Map<Player, java.util.List<forge.item.PaperCard>> unsupported) {
        for (java.util.List<forge.item.PaperCard> cards : unsupported.values()) {
            for (forge.item.PaperCard card : cards) {
                host.noteUnsupported(card.getName());
            }
        }
    }

    /**
     * Forge SHOWS this player some cards — §6.42, P6-J.
     *
     * "Look at the top card of your library" (Delver of Secrets),
     * "reveal your hand", a card revealed to every player: Forge calls
     * this on the controller of EACH player entitled to see them, and
     * only those. So telling this player alone is the hidden-
     * information rule, followed rather than re-derived.
     *
     * This was a no-op, on the reasoning that viewer snapshots would
     * carry reveals. They do not carry libraries, so a player who
     * "looked at" a card never saw it: Delver's controller was asked
     * "Reveal cards to other players?" about a card nobody had shown
     * them, and an opponent never saw what was revealed to them.
     * Found while building the multi-face check (P6-BF).
     *
     * Shown to this seat alone, through tellRevealed: the cards face
     * up in a tray or the report window (specs 0045, 0075), never a
     * grey notice; with no tray (before the game) it is only logged
     * (spec 0097, item 9).
     */
    @Override
    public void reveal(
            forge.game.card.CardCollectionView cards,
            forge.game.zone.ZoneType zone,
            Player to,
            String message,
            boolean addSuffix) {
        java.util.List<String> names = new java.util.ArrayList<>();
        java.util.List<Integer> ids = new java.util.ArrayList<>();
        java.util.List<Integer> inHand = new java.util.ArrayList<>();
        for (forge.game.card.Card card : cards) {
            names.add(card.getName());
            ids.add(card.getId());
            if (card.getZone() != null && card.getZone().is(forge.game.zone.ZoneType.Hand)) {
                inHand.add(card.getId());
            }
        }
        // Spec 0070, Amendment 1 -- another player's hand card shown to
        // this seat: remembered until it leaves that hand (SeenHands).
        if (to != player && zone == forge.game.zone.ZoneType.Hand) {
            host.seenInHand(actedForSeat, inHand);
        }
        tellRevealed(names, ids, zone, to, to == null ? null : to.getName(), to == player, message, addSuffix);
    }

    @Override
    public void reveal(
            java.util.List<forge.game.card.CardView> cards,
            forge.game.zone.ZoneType zone,
            forge.game.player.PlayerView to,
            String message,
            boolean addSuffix) {
        java.util.List<String> names = new java.util.ArrayList<>();
        java.util.List<Integer> ids = new java.util.ArrayList<>();
        for (forge.game.card.CardView card : cards) {
            names.add(card.getName());
            ids.add(card.getId());
        }
        boolean own = to != null && to.equals(player.getView());
        // Spec 0070, Amendment 1 -- as above, for Forge's view-based reveal.
        if (!own && zone == forge.game.zone.ZoneType.Hand) {
            java.util.List<Integer> inHand = new java.util.ArrayList<>();
            for (forge.game.card.CardView card : cards) {
                if (card.getZone() == forge.game.zone.ZoneType.Hand) {
                    inHand.add(card.getId());
                }
            }
            host.seenInHand(actedForSeat, inHand);
        }
        tellRevealed(names, ids, zone, playerOfView(to), to == null ? null : to.getName(), own, message, addSuffix);
    }

    /**
     * Ante cards taken out before the game -- Phase 8. Forge removes any
     * card that says "remove this from your deck if you're not playing
     * for ante" (Contract from Below, Darkpact, Jeweled Bird...) and
     * announces it here. Was a loud stub, so a deck holding one could not
     * even start a game. Each player is told about their OWN cards only:
     * less than Forge shows, never more. Spec 0124 (owner 2026-11-27, Q3
     * "Report window"): in the standard report window, with each card's
     * picture, once the opening hands are kept (ActionReports#releaseAnte);
     * it was the last grey "GAME" notice.
     */
    @Override
    public void revealAnte(String message, com.google.common.collect.Multimap<Player, forge.item.PaperCard> removed) {
        java.util.Collection<forge.item.PaperCard> mine = removed == null ? java.util.List.of() : removed.get(player);
        ActionReports reports = host.actions();
        if (mine.isEmpty() || reports == null) {
            return;
        }
        reports.anteRemoved(player, mine);
    }

    // --- Spec 0113: the question words, as plain functions -------------------------------

    private static final java.util.regex.Pattern PLAY_LAND_BY =
            java.util.regex.Pattern.compile("^Play land by (.+?)$");
    private static final java.util.regex.Pattern CAST_BY = java.util.regex.Pattern.compile(
            "^(.*?)\\s*\\bby ([A-Z][^()]*?)\\s*(\\((by paying [^)]*?)(?: instead of paying (?:its|this spell's) mana cost)?\\))?"
                    + "\\s*(\\((may [^)]*)\\))?\\s*$");
    private static final java.util.regex.Pattern POWER_TOUGHNESS = java.util.regex.Pattern.compile(
            "^(?:(.+?) - )?((?:Legendary |Snow |Artifact |Enchantment |Kindred |Tribal )*Creature)(?: [A-Z][A-Za-z' ]*?)?"
                    + " (\\d+|\\*) / (\\d+|\\*)$");

    /**
     * Spec 0113 (W1-219, W1-262, W1-331, W1-332, W1-350) -- what an action
     * does, in its menu line, from Forge's SpellAbility text with the name
     * taken off: "Creature 3 / 1" is "3/1 creature"; "Play land by Courser of
     * Kruphix" is "Play this land from the top of your library (Courser of
     * Kruphix)"; "... by Bolas's Citadel (by paying 1 life ...)" is "Cast it by
     * paying 1 life (Bolas's Citadel)"; "Creature 4 / 3 by Stomp" for an
     * adventurer in exile is "Cast it from exile (after Stomp)"; "Grizzly
     * Bears - Creature 2 / 2" is "Grizzly Bears, a 2/2 creature". [zone] where
     * the card is now (our word); [adventure] its adventure's name, or null.
     */
    public static String actionWords(String what, String zone, String adventure) {
        if (what == null || what.isBlank()) {
            return what;
        }
        String w = what.replaceAll("(?<=\\S) \\(\\d+\\)", "").replaceAll("\\s{2,}", " ").trim();
        String from = zone == null ? "" : switch (zone) {
            case "library" -> " from the top of your library";
            case "exile" -> " from exile";
            case "graveyard" -> " from your graveyard";
            default -> "";
        };
        java.util.regex.Matcher land = PLAY_LAND_BY.matcher(w);
        if (land.matches()) {
            return "Play this land" + from + " (" + land.group(1).trim() + ")";
        }
        java.util.regex.Matcher by = CAST_BY.matcher(w);
        if (by.matches() && !by.group(2).isBlank()) {
            String source = by.group(2).trim();
            String rest = by.group(1).trim();
            if (by.group(4) != null) {
                return "Cast it " + by.group(4).trim() + " (" + source + ")";
            }
            if (adventure != null && adventure.equals(source)) {
                return "Cast it" + from + " (after " + source + ")";
            }
            java.util.regex.Matcher face = POWER_TOUGHNESS.matcher(rest);
            if (face.matches() && face.group(1) != null) {
                return creatureWords(face) + " (" + source + ")";
            }
            return "Cast it" + from + " (" + source + ")";
        }
        java.util.regex.Matcher pt = POWER_TOUGHNESS.matcher(w);
        if (pt.matches()) {
            return pt.group(1) != null ? creatureWords(pt)
                    : pt.group(3) + "/" + pt.group(4) + " " + pt.group(2).toLowerCase(java.util.Locale.ROOT);
        }
        return w;
    }

    /** "Grizzly Bears, a 2/2 creature". */
    private static String creatureWords(java.util.regex.Matcher m) {
        return m.group(1).trim() + ", a " + m.group(3) + "/" + m.group(4) + " "
                + m.group(2).toLowerCase(java.util.Locale.ROOT);
    }

    /** W1-178 -- "Keep this hand of 7 cards, or mulligan?" */
    public static String keepWords(int cards) {
        return "Keep this hand of " + PlainWords.count(cards, "card") + ", or mulligan?";
    }

    /** W1-179 -- "Choose a card to put on the bottom (2 to go)." */
    public static String tuckWords(int toGo) {
        return "Choose a card to put on the bottom (" + PlainWords.number(toGo) + " to go).";
    }

    /** W1-220 -- "Costs {1} less (Goblin Electromancer and Baral)"; no cards named: the change alone. */
    public static String costWhyWords(String change, java.util.List<String> by) {
        return by == null || by.isEmpty() ? change : change + " (" + PlainWords.and(by) + ")";
    }

    /**
     * W1-182 -- "New target for the copy of Lightning Bolt (now targeting
     * Bob). Or pass to keep its targets." ([copy] a copy's; [now] its targets
     * by name; [optional] a pass keeps them.)
     */
    public static String newTargetWords(String card, boolean copy, java.util.List<String> now, boolean optional) {
        return "New target for " + (copy ? "the copy of " : "") + card
                + (now.isEmpty() ? "" : " (now targeting " + PlainWords.and(now) + ")") + "."
                + (optional ? " Or pass to keep its targets." : "");
    }

    /** W1-003 -- a spell or an ability on the stack, as a target: "Lightning Bolt on the stack", "Prodigal Pyromancer's ability". */
    public static String onStackWords(String card, boolean spell) {
        if (card == null || card.isBlank()) {
            return spell ? "A spell on the stack" : "An ability on the stack";
        }
        return spell ? card + " on the stack" : card + "'s ability";
    }

    /** W1-184 -- "How much damage goes to Bob? (Five left to divide.)", by the ability's kind (Forge's ApiType). */
    public static String divideWords(String api, String target, int left) {
        String asked = switch (api) {
            case "DealDamage" -> "How much damage goes to " + target + "?";
            case "PreventDamage" -> "How much damage do you prevent for " + target + "?";
            case "PutCounter" -> "How many counters go on " + target + "?";
            default -> "How much goes to " + target + "?";
        };
        return asked + " (" + PlainWords.capitalNumber(left) + " left to divide.)";
    }

    /** W1-193 -- "First of 2 mana from Manamorphose: which color?" ([source] null: no card). */
    public static String manaComboWords(String source, int n, int of, boolean different) {
        String from = source == null || source.isBlank() ? "" : " from " + source;
        if (of == 1) {
            return "Which color" + (from.isEmpty() ? "" : " of mana" + from) + "?";
        }
        String nth = n >= 1 && n <= 10 ? ORDINALS[n - 1] : "Number " + n;
        return nth + " of " + PlainWords.number(of) + " mana" + from
                + (different ? ", each a different color" : "") + ": which color?";
    }

    private static final String[] ORDINALS = {"First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh",
        "Eighth", "Ninth", "Tenth"};

    /** W1-212, W1-260 -- Forge's "Kicker – {2}{R}" (OptionalCostValue's en dash) as "Kicker {2}{R}". */
    public static String optionalCostWords(String forge) {
        return forge == null ? null : forge.replaceAll("\\s*[–—]\\s*", " ").replaceAll("\\s+-\\s+", " ").trim();
    }

    /** W1-198 -- "Fact or Fiction: choose a pile."; no card: "Choose a pile.", never "Choose: choose ...". */
    public static String asked(String card, String question) {
        return card == null || card.isBlank() ? PlainWords.capital(question) : card + ": " + question;
    }

    /** Spec 0113 (W1-218) -- "Ante isn't played, so every copy of A and B was taken out of your deck." */
    public static String anteWords(java.util.List<String> names) {
        return "Ante isn't played, so every copy of " + PlainWords.and(names) + " was taken out of your deck.";
    }

    /**
     * A reveal to this player only, in our words (spec 0113): the tray
     * or the report window, or a log line when there is neither --
     * never a grey notice.
     */
    private void tellRevealed(
            java.util.List<String> names,
            java.util.List<Integer> ids,
            forge.game.zone.ZoneType zone,
            Player owner,
            String ownerName,
            boolean own,
            String message,
            boolean addSuffix) {
        // Spec 0075 -- a look at a hand or a library with no cards in it is
        // the report window's ("You looked at Bob's hand. It has no cards."),
        // for the one who was shown it -- the one who looked, too: there was
        // nothing to choose. No grey line.
        if (names.isEmpty()) {
            ActionReports reports = host.actions();
            if (reports != null) {
                reports.emptyLook(player, owner == null ? player : owner, zone);
            } else {
                // Spec 0097, item 9 -- before a game has begun there is no
                // report window: logged, never a grey notice.
                System.err.println("proxic: empty look before the game, not shown: " + zone);
            }
            return;
        }
        // Phase 9 Amendment 13 (item 7) -- the player making the choices for
        // an effect that is reported (ActionReports) is not shown what they
        // are choosing again, nor told afterwards: the other player is.
        if (ActionReports.choosingNow(player.getGame(), player)) {
            return;
        }
        String whose = own ? "your" : (ownerName == null ? "a player's" : ownerName + "'s");
        String text;
        {
            // Spec 0113 (W1-161, W1-328..W1-330, W1-366, W1-367) -- our own
            // zone words, and Forge's reveal messages in ours.
            String said = PlainWords.revealTitle(message, addSuffix, whose, ActionReports.zoneWords(zone));
            text = said + ": " + String.join(", ", names);
            // Spec 0057, item 7 -- a reveal paid as a cost (Wren's Run
            // Vanquisher's Elf): who, what and why, as a report.
            GameHost.CostReveal paid = own ? null : host.costRevealOf(ids);
            Causes.Told told = paid == null ? null : toldOf(paid, names, zone);
            // Spec 0207 (Phase 12 Decision 76) -- a card that specialized, flipped or
            // was turned face up: the engine shows it to the other player as
            // "Transformed cards in ...". The standard report instead, "Skanos,
            // Dragon Vassal specialized into Skanos, White Dragon Vassal.", with the
            // chosen colour's plate and no "where it went" (nothing moved). The
            // engine never shows it to the player who did it (GameAction#reveal's
            // dontRevealToOwner), so that player gets no window.
            if (told == null && !own && PlainWords.changedReveal(message, addSuffix)) {
                told = changedInPlace(ids, owner);
            }
            // Spec 0083 (17, owner) -- a card revealed from an opening hand
            // before the game began (Chancellor of the Annex): the report
            // window, with who and which card, as every other reveal --
            // never a grey "Looking at ..." line (it was not even that: the
            // reveal was cleared as turn 1 began, before any board was sent).
            if (told == null && !own && owner != null && zone == forge.game.zone.ZoneType.Hand
                    && player.getGame().getPhaseHandler().getTurn() == 0) {
                told = new Causes.Told(seatOfPlayer(owner), names.get(0),
                        PlainWords.revealSaid(owner.getName(), names, "opening hand"), null);
            }
            // Spec 0045 -- the cards themselves, face up in a tray,
            // for this seat alone (Forge told this controller). Spec 0075:
            // the tray (or a report after it) says it -- no "Looking at ..."
            // line repeats it; only a reveal with no tray is told in words.
            // Spec 0097, item 7: the seat's own cards, shown to another
            // too, are that player's tray only (Causes#revealFor).
            if (host.revealed(actedForSeat, ids, said, told, own)) {
                return;
            }
        }
        // Spec 0097, item 9 -- a reveal with no tray (before a game has
        // begun): logged, never a grey notice.
        System.err.println("proxic: reveal with no tray, not shown: " + text.length() + " chars");
    }

    /**
     * Spec 0057, item 7 -- the sentence for a reveal paid as a cost: "Pat
     * revealed Llanowar Elves from their hand" and "to cast Wren's Run
     * Vanquisher for {1}{G} instead of {4}{G}" -- the other way to pay, for
     * a card whose additional cost is "reveal ... or pay {3}" -- else "to pay
     * for" the card. Only the cards Forge revealed are named.
     */
    private Causes.Told toldOf(GameHost.CostReveal paid, java.util.List<String> names,
            forge.game.zone.ZoneType zone) {
        SpellAbility sa = paid.ability();
        forge.game.card.Card spell = sa == null ? null : sa.getHostCard();
        if (spell == null) {
            return null;
        }
        String where = zone == null ? "hand" : ActionReports.zoneWords(zone);
        String said = PlainWords.revealSaid(paid.payer().getName(), names, where);
        String paidPrice = null;
        String instead = null;
        if (sa.isSpell() && sa.getPayCosts() != null && sa.getPayCosts().hasManaCost()) {
            paidPrice = sa.getPayCosts().getTotalMana().toString();
            forge.card.mana.ManaCost printed = sa.getCardState() != null
                    ? sa.getCardState().getManaCost() : spell.getManaCost();
            for (forge.game.keyword.KeywordInterface inst : spell.getKeywords()) {
                String keyword = inst.getOriginal();
                if (!keyword.startsWith("AlternateAdditionalCost")) {
                    continue;
                }
                for (String other : keyword.split(":", 2)[1].split(":")) {
                    if (other.contains("Reveal")) {
                        continue;
                    }
                    try {
                        forge.game.cost.Cost alt = new forge.game.cost.Cost(other, false);
                        if (alt.isOnlyManaCost()) {
                            instead = forge.card.mana.ManaCost.combine(printed, alt.getTotalMana()).toString();
                        }
                    } catch (RuntimeException e) {
                        instead = null;
                    }
                }
            }
        }
        String why = PlainWords.revealWhy(spell.getName(), sa.isSpell(), paidPrice, instead);
        return new Causes.Told(seatOfPlayer(paid.payer()), spell.getName(), said, why);
    }

    /**
     * Spec 0207 (Decision 76) -- the report for cards the engine changed in
     * place, or null (the old reveal) for anything it can't say plainly: a card
     * now face down, a card back to its first face. Each card's sentence from
     * its state as the engine has it -- a Specialize face (the chosen colour,
     * its plate when there is one card), the flipped face, or a face-down card
     * turned face up this turn -- never guessed from names.
     */
    private Causes.Told changedInPlace(java.util.List<Integer> ids, Player owner) {
        java.util.List<String> said = new java.util.ArrayList<>();
        String source = null;
        String colour = null;
        Player by = owner;
        for (int id : ids) {
            forge.game.card.Card card = player.getGame().findById(id);
            if (card == null || card.isFaceDown()) {
                return null;
            }
            forge.card.CardStateName state = card.getCurrentStateName();
            String before = card.getState(forge.card.CardStateName.Original).getName();
            String now = card.getName();
            String sentence;
            String from;
            if (card.isSpecialized() && specializedColour(state) != null) {
                sentence = PlainWords.specializedInto(before, now);
                from = before;
                colour = ids.size() == 1 ? specializedColour(state) : null;
            } else if (state == forge.card.CardStateName.Flipped) {
                sentence = PlainWords.flippedInto(before, now);
                from = before;
            } else if (state == forge.card.CardStateName.Original && card.wasTurnedFaceUpThisTurn()) {
                sentence = PlainWords.turnedFaceUp(now);
                from = now;
            } else {
                return null;
            }
            said.add(sentence);
            if (source == null) {
                source = from;
            }
            if (by == null) {
                by = card.getController();
            }
        }
        if (said.isEmpty()) {
            return null;
        }
        return new Causes.Told(by == null ? 0 : seatOfPlayer(by), source, String.join(" ", said), null, colour, true);
    }

    /** Spec 0207 -- a Specialize face's colour, as the colour question words it ("white"); null for any other state. */
    static String specializedColour(forge.card.CardStateName state) {
        if (state == null) {
            return null;
        }
        return switch (state) {
            case SpecializeW -> "white";
            case SpecializeU -> "blue";
            case SpecializeB -> "black";
            case SpecializeR -> "red";
            case SpecializeG -> "green";
            default -> null;
        };
    }

    /** The game's player for a Forge player view, or null. */
    private Player playerOfView(forge.game.player.PlayerView view) {
        if (view == null) {
            return null;
        }
        for (Player each : player.getGame().getRegisteredPlayers()) {
            if (each.getView().equals(view)) {
                return each;
            }
        }
        return null;
    }

    private int seatOfPlayer(Player p) {
        return host.seatOf(p.getOriginalLobbyPlayer());
    }

    /**
     * Forge telling the UI to expect input, and to stop expecting
     * it. Nothing to do: this controller does not drive a UI, and
     * when it drives a browser the DECISION message is what the
     * client waits on, not a hint that one may be coming.
     */
    @Override
    public void awaitNextInput() {
        // see above
    }

    @Override
    public void cancelAwaitNextInput() {
        // see above
    }

    @Override
    public void autoPassCancel() {
        // Auto-pass is Phase 7's (§6.191 records why it is needed
        // and warns it must not hide a real response opportunity).
        // Nothing here has one to cancel.
    }

    /**
     * Spec 0206 -- the engine's own "targets refused" message
     * (lblInvalidTargetSpecification, which SpellAbility.setupTargets sends
     * with no ability), matched against the engine's own localised text.
     */
    static boolean isTargetsRefused(SpellAbility sa, String value) {
        return sa == null && value != null
                && value.equals(forge.util.Localizer.getInstance().getMessage("lblInvalidTargetSpecification"));
    }

    /** Spec 0092 -- a value Forge announces from a mana ability or a mana spell. */
    static boolean isManaValue(forge.game.spellability.SpellAbility sa) {
        return sa != null && (sa.isManaAbility() || sa.getApi() == forge.game.ability.ApiType.Mana);
    }

    /**
     * Forge is telling this player something — P6-AM.
     *
     * The result of a coin flip, a die roll, a choice, a name. This
     * used to be a no-op, which meant the game acted on a flip the
     * player never saw. Today nothing goes on a notice list: a die roll
     * tumbles in its own window (host.rolled), any other value becomes a
     * report window for the other player (ActionReports#valueTold, spec
     * 0075). A value with no report window is only logged; the colour a
     * mana ability made (spec 0092) is dropped (Forge's own client puts
     * it only in its game log).
     */
    @Override
    public void notifyOfValue(
            forge.game.spellability.SpellAbility sa, forge.game.GameObject realtimeTarget,
            String value) {
        // Spec 0092 (owner 2026-11-16) -- the colour a mana ability or mana
        // spell made ("Bob picked {B}." for a gain land, Birds, a Signet) is
        // never a window or a notice for anyone: Forge's own client only logs
        // it. Real choices (Voice of All's colour, a flip, a name) still are.
        if (isManaValue(sa)) {
            return;
        }
        // Spec 0206 (Gate 9 B4-D4) -- the engine refused the targets just chosen
        // (SpellAbility.setupTargets: a "must target ... if able" rule broken)
        // and takes the spell back. Never dropped: said on this seat's next
        // question, as every other refused answer is (decision.refused).
        if (isTargetsRefused(sa, value)) {
            host.offerRefused(actedForSeat, mustTargetRefused(lastTargeted));
            return;
        }
        // Forge's own wording (forge-game's MessageUtil, which its
        // human controller uses): "You win the flip." / "Alice loses
        // the flip." rather than "Krark, the Thumbless: lose", which
        // did not say who flipped or that it was a flip (2026-10-20).
        String message = forge.util.MessageUtil.formatNotificationMessage(sa, player, realtimeTarget, value);
        // Spec 0075 (owner 2026-11-12) -- no grey line: a die tumbles in its
        // own window (below), and a choice or a coin flip is the report
        // window's, shown to the other player (ActionReports#valueTold).
        boolean dice = sa != null && sa.getApi() == forge.game.ability.ApiType.RollDice;
        ActionReports reports = host.actions();
        if (!dice && reports != null && sa != null) {
            Player who = realtimeTarget instanceof Player p ? p : sa.getActivatingPlayer();
            reports.valueTold(player, sa, toldValue(sa, who, value, message));
        } else if (!dice) {
            // Spec 0097, item 9 -- no report window (no game yet, or Forge
            // named no ability): logged, never a grey notice.
            System.err.println("proxic: value with no report window, not shown: "
                    + (sa == null || sa.getHostCard() == null ? "?" : sa.getHostCard().getName()));
        }
        // Phase 9 W-17 -- a die roll, recorded once, by the roller's own
        // controller (Forge tells every player): the page tumbles a die.
        if (sa != null && sa.getApi() == forge.game.ability.ApiType.RollDice && realtimeTarget == player) {
            java.util.regex.Matcher m = ROLLED.matcher(value == null ? "" : value.split("\\R", 2)[0]);
            if (m.find()) {
                java.util.List<Integer> results = new java.util.ArrayList<>();
                for (String n : m.group(1).split(",\\s*")) {
                    results.add(Integer.parseInt(n.trim()));
                }
                int sides;
                try {
                    sides = Integer.parseInt(sa.getParamOrDefault("Sides", "6"));
                } catch (NumberFormatException e) {
                    sides = 6;
                }
                host.rolled(actedForSeat, sa.getHostCard(), sides, results);
            }
        }
    }

    /**
     * Spec 0075 -- the report window's sentence for a value Forge told this
     * player: "Bob chose white." (the colour a picture), "Bob flipped a coin
     * and lost." (a coin), "Bob named Lightning Bolt."; anything else in
     * Forge's own words. Which kind it is comes from the ability, not the words.
     */
    private ActionReports.Value toldValue(SpellAbility sa, Player who, String value, String forgeWords) {
        String name = who == null ? "A player" : (who == player ? "You" : who.getName());
        String said = value == null ? "" : value.trim();
        forge.game.ability.ApiType api = sa.getApi();
        if (api == forge.game.ability.ApiType.FlipCoin) {
            // Forge's value is its own "win" / "lose" (FlipCoinEffect).
            String low = said.toLowerCase(java.util.Locale.ROOT);
            boolean won = low.startsWith("win") || low.startsWith("won");
            return new ActionReports.Value(who, name + " flipped a coin and " + (won ? "won" : "lost") + ".", "coin",
                    won ? "won" : "lost");
        }
        if (api == forge.game.ability.ApiType.ChooseColor && !said.isEmpty()) {
            String colours = said.toLowerCase(java.util.Locale.ROOT);
            boolean one = java.util.List.of("white", "blue", "black", "red", "green").contains(colours);
            // Spec 0113 (W1-158) -- "Bob chose white and blue."
            return new ActionReports.Value(who, name + " chose "
                    + PlainWords.and(java.util.Arrays.stream(colours.split("\\s*,\\s*")).toList()) + ".",
                    one ? "color" : null, one ? colours : null);
        }
        if (api == forge.game.ability.ApiType.NameCard && !said.isEmpty()) {
            return new ActionReports.Value(who, name + " named " + said + ".", null, null);
        }
        // Spec 0113 (W1-159, W1-316..W1-320) -- the values Forge only has its
        // own words for, in ours; never "X effect's value for Y is Z".
        String card = sa.getHostCard() == null ? null
                : sa.getHostCard().isFaceDown() ? "a face-down card" : sa.getHostCard().getName();
        String ours = valueWords(name, card, said);
        if (ours != null) {
            return new ActionReports.Value(who, ours, null, null);
        }
        // Spec 0224 -- Forge's "Alice picked Goblin" says our verb, "chose".
        String words = PlainWords.chose(PlainWords.humanise(forgeWords == null ? "" : forgeWords.trim()));
        if (words.isEmpty() || words.contains(" effect's value for ")) {
            words = name + " chose " + PlainWords.tidy(said.split("\\R", 2)[0]);
        } else {
            // Spec 0172 (proposal 3d rule 4) -- the engine's own sentence reached
            // the report: recorded for the discovery list.
            PlainWords.recordFallback("toldValue", card, words);
        }
        return new ActionReports.Value(who, words.endsWith(".") ? words : words + ".", null, null);
    }

    private static final java.util.regex.Pattern VALUE_REVEALS =
            java.util.regex.Pattern.compile("^(.+?) reveals (.+)$");
    private static final java.util.regex.Pattern VALUE_PILE =
            java.util.regex.Pattern.compile("^(.+?) chooses Pile (\\d+)", java.util.regex.Pattern.CASE_INSENSITIVE);
    private static final java.util.regex.Pattern VALUE_BID =
            java.util.regex.Pattern.compile("^topped bid with (\\d+) life", java.util.regex.Pattern.CASE_INSENSITIVE);
    private static final java.util.regex.Pattern VALUE_VOTES =
            java.util.regex.Pattern.compile("Current Votes:\\s*\\{(.*)\\}", java.util.regex.Pattern.DOTALL);
    private static final java.util.regex.Pattern ONE_TALLY =
            java.util.regex.Pattern.compile("([^=,{}\\[\\]]+?)=\\[([^\\]]*)\\]");

    /**
     * Spec 0113 (W1-316..W1-320) -- a value Forge told in its own words
     * ("win", "Alice reveals Bob", "Alice chooses Pile 2: ...", "topped bid
     * with 3 life", a vote with its tally), as our sentence; null for any
     * other value. [name] the player as the reader names them ("You", "Bob");
     * [card] the card whose ability it was.
     */
    public static String valueWords(String name, String card, String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String v = value.trim();
        String low = v.toLowerCase(java.util.Locale.ROOT);
        // A coin flipped as a cost (Karplusan Minotaur): Forge's "win" / "lose".
        if (low.equals("win") || low.equals("won")) {
            return name + " won the flip.";
        }
        if (low.equals("lose") || low.equals("lost")) {
            return name + " lost the flip.";
        }
        java.util.regex.Matcher pile = VALUE_PILE.matcher(v);
        if (pile.find()) {
            int n = Integer.parseInt(pile.group(2));
            return pile.group(1).trim() + " took " + (n == 1 ? "the first pile" : n == 2 ? "the second pile"
                    : "pile " + n) + ".";
        }
        java.util.regex.Matcher bid = VALUE_BID.matcher(v);
        if (bid.find()) {
            return name + " raised the bid to " + bid.group(1) + " life.";
        }
        java.util.regex.Matcher votes = VALUE_VOTES.matcher(v);
        if (votes.find()) {
            String choice = PlainWords.tidy(v.substring(0, votes.start()).trim());
            java.util.List<String> tallies = new java.util.ArrayList<>();
            java.util.regex.Matcher each = ONE_TALLY.matcher(votes.group(1));
            while (each.find()) {
                java.util.List<String> voters = new java.util.ArrayList<>();
                for (String voter : each.group(2).split("\\s*,\\s*")) {
                    if (!voter.isBlank()) {
                        voters.add(voter.trim());
                    }
                }
                tallies.add(PlainWords.tidy(each.group(1).trim()) + ", " + PlainWords.number(voters.size())
                        + " (" + PlainWords.and(voters) + ")");
            }
            return name + " voted for " + choice + "."
                    + (tallies.isEmpty() ? "" : " Votes so far: " + String.join("; ", tallies) + ".");
        }
        java.util.regex.Matcher reveals = VALUE_REVEALS.matcher(v);
        if (reveals.find() && !v.contains("\n")) {
            String revealer = reveals.group(1).trim();
            boolean you = "You".equals(name) && revealer.equals(name);
            return revealer + " revealed the opponent " + (you ? "you" : "they") + " chose"
                    + (card == null ? "" : " for " + card) + ": " + reveals.group(2).trim() + ".";
        }
        return null;
    }

    /** Forge's "Alice rolled 4, 5" (lblPlayerRolledResult): the final results. */
    private static final java.util.regex.Pattern ROLLED = java.util.regex.Pattern.compile("(\\d+(?:,\\s*\\d+)*)\\s*$");

    /** How many times this seat was offered priority. Diagnostics. */
    public int priorityWindows() {
        return priorityWindows.get();
    }

    /** The engine's own answer, for the files this class is split into: it is kept to its subclasses. */
    boolean toTopOfOwnLibrary(forge.game.zone.ZoneType zone, SpellAbility source) {
        return orderedMoveToTopOfLibrary(zone, source);
    }
}
