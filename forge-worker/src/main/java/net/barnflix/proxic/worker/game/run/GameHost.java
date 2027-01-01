package net.barnflix.proxic.worker.game.run;

import forge.LobbyPlayer;
import forge.deck.Deck;
import forge.game.Game;
import forge.game.GameRules;
import forge.game.GameType;
import forge.game.Match;
import forge.game.player.Player;
import forge.game.player.RegisteredPlayer;

import net.barnflix.proxic.worker.game.ask.GeneratedControllerBase;
import net.barnflix.proxic.worker.game.ask.MatchController;
import net.barnflix.proxic.worker.game.combat.DamagePlans;
import net.barnflix.proxic.worker.game.combat.PrivateCombat;
import net.barnflix.proxic.worker.game.hidden.KnownTops;
import net.barnflix.proxic.worker.game.lab.LabDeal;
import net.barnflix.proxic.worker.game.lab.LabDice;
import net.barnflix.proxic.worker.game.lab.Timing;
import net.barnflix.proxic.worker.game.pay.Payments;
import net.barnflix.proxic.worker.game.report.ActionReports;
import net.barnflix.proxic.worker.game.report.Causes;
import net.barnflix.proxic.worker.game.report.Copies;
import net.barnflix.proxic.worker.game.report.PlayLog;
import net.barnflix.proxic.worker.game.report.ReportWords;
import net.barnflix.proxic.worker.game.view.States;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.BooleanSupplier;

/**
 * One Forge game, inside one worker
 *
 * `Match.startGame` BLOCKS for the whole game. It does not return
 * until somebody has won, and every decision in between is a call
 * back into a PlayerController on that same thread. So the game
 * gets a thread of its own and this class is the handle onto it.
 *
 * That single fact shapes the rest: a decision is not a
 * message the engine sends and forgets, it is a blocked call stack
 * waiting for an answer. The binding constraints — reject a
 * response BEFORE it reaches the waiter, keep both duplicate
 * defences — are about this stack.
 *
 * The match's statuses map onto what this exposes:
 *
 *   LAUNCHING        constructed, not yet past mulligans
 *   RUNNING          a seat has been offered priority
 *   ENDED            startGame returned and Forge reported an outcome
 *   FAILED_RUNTIME   startGame threw
 */
public final class GameHost {

    public final BoardSender boardSender = new BoardSender(this);

    final LabHands labHands = new LabHands(this);

    public final GameEnd gameEnd = new GameEnd(this);

    public final MovesWatch movesWatch = new MovesWatch(this);

    final DamageWatch damageWatch = new DamageWatch(this);

    public final QuestionFacts questionFacts = new QuestionFacts(this);

    public final CardNamesKept cardNames = new CardNamesKept(this);

    public final SeenCards seenCards = new SeenCards(this);

    private final CountDownLatch running = new CountDownLatch(1);
    private final CountDownLatch finished = new CountDownLatch(1);
    private final AtomicReference<String> outcome = new AtomicReference<>();
    final AtomicReference<Throwable> failure = new AtomicReference<>();

    volatile Game game;
    /**
     * Somebody is watching: the public view is built with
     * every round. Off until the server says so, so an unwatched game
     * builds nothing extra.
     */
    volatile boolean watched;

    /** The seat number the public view is sent as. */
    public static final int PUBLIC_SEAT = 0;

    public void setWatched(boolean on) {
        watched = on;
        if (on) {
            // On Forge's thread, at the question it waits on:
            // this is the reader's, and the board must not be read while it changes.
            gate().interject(boardSender::publishSnapshots);
        }
    }

    /** What caused what, for this game. */
    volatile Causes causes;
    volatile Thread gameThread;
    /** The owner's choice: the seat still choosing attackers or blockers, or null. */
    private volatile PrivateCombat.Declaring declaring;

    /**
     * How a game ending leaves this class.
     *
     * Unprompted, because the end is a sequence the SERVER has to
     * run -- persist the result, release the room, shut the worker
     * down -- and it cannot run any of it if it only learns the
     * game ended by asking: a finished game would sit claiming to
     * be running.
     */
    volatile java.util.function.Consumer<Result> endSink = result -> { };

    public void onEnded(java.util.function.Consumer<Result> sink) {
        this.endSink = sink;
    }

    /**
     * What Forge said, as seats
     *
     * A SEAT, not a name. Forge identifies the winner by its
     * player's name, which in Arena is a display name and is not
     * unique; "winner: Pat" is not an answer when both players are
     * called Pat. `kind` is WINNER, DRAW, NONE or FAILED, and
     * nothing here is inferred from life totals or a dropped
     * connection.
     *
     * `reason`: FORGE's own account of an ALTERNATE win, the
     * winner's PlayerOutcome ("has won due to effect of 'Laboratory
     * Maniac'"). Carried, never composed here: a result is Forge's,
     * and so is its explanation. Null for an ordinary win, where
     * Forge's sentence ("has won because all opponents have lost")
     * tells the players nothing the result does not.
     *
     * `lossReason`: why the loser lost, Forge's own
     * GameLossReason by its name (Milled, LifeReachedZero, Poisoned,
     * SpellEffect...). Null for an alternate win or a concession, which
     * say so already.
     */
    public record Result(String kind, int winningSeat, int turn, String detail, String reason,
                         int concededSeat, String lossReason) {
        public Result(String kind, int winningSeat, int turn, String detail) {
            this(kind, winningSeat, turn, detail, null, 0, null);
        }
    }

    /** The chain from account to player, the worker's link: Forge lobby player → seat. */
    final java.util.Map<LobbyPlayer, Integer> seatOf =
            java.util.Collections.synchronizedMap(new java.util.IdentityHashMap<>());

    /**
     * Which seat a Forge player belongs to.
     *
     * -1 for anything this host did not seat, which is a loud
     * wrong answer rather than a plausible one: seat 0 would be
     * indistinguishable from the first real seat.
     */
    public int seatOf(LobbyPlayer lobbyPlayer) {
        Integer seat = seatOf.get(lobbyPlayer);
        return seat == null ? -1 : seat;
    }

    /**
     * The rules every Proxic game is played under. One place, because
     * the proofs that some of Forge's questions cannot arise read
     * them here (UnreachableQuestionsTest): no ante (Forge's default),
     * no legacy damage-assignment ordering of blockers (default off),
     * and one game per match, so Forge never offers sideboarding between
     * games.
     */
    public static GameRules matchRules() {
        GameRules rules = new GameRules(GameType.Constructed);
        rules.setGamesPerMatch(1);
        return rules;
    }

    /** The same for a Commander game: the engine's own Commander rules on (CR 903), the damage rule among them. */
    public static GameRules commanderRules() {
        GameRules rules = new GameRules(GameType.Commander);
        rules.addAppliedVariant(GameType.Commander);
        rules.setGamesPerMatch(1);
        return rules;
    }

    /** Every seat brings a commander, or none does. */
    private static boolean isCommanderGame(List<Seat> seats) {
        long with = seats.stream().filter(seat -> !seat.deck.getCommanders().isEmpty()).count();
        if (with != 0 && with != seats.size()) {
            throw new IllegalArgumentException("a Commander game needs a commander in every deck");
        }
        return with != 0;
    }

    /**
     * Construct the game and start it on its own thread.
     *
     * Returns as soon as the thread is started, NOT when the game
     * is running: the caller waits on {@link #awaitRunning} for
     * that. Conflating the two would report RUNNING for a game that
     * threw during its first upkeep.
     */
    public void start(List<Seat> seats, String matchName) {
        // A reached stub must fail THIS match, whatever Forge does
        // with the exception. Set per start, so the host that is
        // actually playing is the one that hears about it.
        GeneratedControllerBase.onStubReached(gameEnd::failUnsupported);

        List<Seat> people = seats.stream().filter(seat -> seat.computer == null).toList();
        onePerson = people.size() == 1 && seats.size() > 1 ? people.get(0).seatNumber : 0;
        boolean commander = isCommanderGame(seats);
        List<RegisteredPlayer> registered = new ArrayList<>();
        for (Seat seat : seats) {
            LobbyPlayer lobby = seat.computer != null ? seat.computer.apply(this)
                    : new WorkerLobbyPlayer(seat.displayName, seat.seatNumber, this);
            // Identity, not equality. Two seats may carry the same
            // display name as far as the worker knows, and a map keyed
            // on the name would collapse them into one seat, which is
            // how an answer reaches the wrong player.
            seatOf.put(lobby, seat.seatNumber);
            registered.add((commander ? RegisteredPlayer.forCommander(seat.deck) : new RegisteredPlayer(seat.deck))
                    .setPlayer(lobby));
        }

        // Forge's own order: rules, match, game.
        // GameType.Constructed because Open Format IS constructed
        // as far as Forge is concerned — the bounds Open Format adds
        // are Proxic's and were already enforced at import and at
        // preparation (FMT-002).
        Match match = new Match(commander ? commanderRules() : matchRules(), registered, matchName);
        Game created = match.createGame();
        this.game = created;
        // The game epoch, counted by FORGE's own event,
        // GameEventGameRestarted, which PhaseHandler fires when Karn
        // Liberated's ultimate resolves. Nothing here decides a
        // restart happened.
        created.subscribeToEvents(new EpochCounter());
        // Counters' origins, triggers' causes, reveals.
        // Who has seen which hand card: a new game, nobody.
        seenCards.forgetSeen();
        // What each player knows of its library's top: a new game, nothing.
        seenCards.knownTops = new KnownTops();
        watchCauses(created);
        // Damage as Forge dealt it, for the board's impact
        // and numbers.
        created.subscribeToEvents(damageWatch.new DamageLog());
        // Every card's move, where from, where to, why.
        created.subscribeToEvents(movesWatch.new MoveLog());
        // What each token copy copied, recorded as it enters.
        created.subscribeToEvents(new Copies.Listener(created));
        // Each control change seen resolving: how long, from what.
        created.subscribeToEvents(new States.Listener(created));
        // The play log, written per seat from what each may see.
        PlayLog log = new PlayLog(created, player -> seatOf.get(player.getOriginalLobbyPlayer()));
        log.whyFizzled(causes.actions().targetWatch::whyFizzled);
        this.playLog = log;
        created.subscribeToEvents(log.new Listener());
        // TEST ONLY -- the Mechanics Lab's deal (LabDeal). Subscribed only
        // when a seat carries one, so a real game has no such listener.
        java.util.Map<Integer, LabDeal> deals = new java.util.HashMap<>();
        for (Seat seat : seats) {
            if (seat.deal != null) {
                deals.put(seat.seatNumber, seat.deal);
            }
        }
        if (!deals.isEmpty()) {
            created.subscribeToEvents(labHands.new LabDealer(deals));
        }
        // TEST ONLY (the owner's choice) -- the dice a deal
        // fixed, seat 1's then seat 2's, in order; installed only when a
        // deal names one, so a real game's dice are Forge's own.
        List<LabDice.Die> labDice = new ArrayList<>();
        for (Seat seat : seats) {
            if (seat.deal != null) {
                labDice.addAll(seat.deal.dice);
            }
        }
        if (!labDice.isEmpty()) {
            created.subscribeToEvents(labHands.new LabDiceCheck(LabDice.install(labDice)));
        }
        // TEST ONLY -- the cards whose cost the safety net takes
        // back, named by a deal; empty in every real game.
        java.util.Set<String> cantPay = new java.util.HashSet<>();
        deals.values().forEach(deal -> cantPay.addAll(deal.cantPayYet));
        labCantPayYet(cantPay);

        // NOTHING installs controllers here, deliberately. Forge
        // builds its own Player objects during createGame through
        // the IGameEntitiesFactory on each LobbyPlayer, so that is
        // where the controller goes. A loop over getPlayers() after
        // the fact looks equivalent, runs after Forge has already
        // decided what each player is, and silently misses
        // createMindSlaveController.

        Thread thread =
                new Thread(
                        () -> {
                            try {
                                match.startGame(created, null);
                                outcome.set(GameEnd.describeOutcome(created));
                            } catch (Throwable t) {
                                gameEnd.recordCrash(t);
                            } finally {
                                // Both latches, always. A game that
                                // threw during mulligans would
                                // otherwise leave a caller waiting
                                // on `running` forever, and "it
                                // hung" is the least useful failure
                                // a runtime can produce.
                                running.countDown();
                                finished.countDown();
                                // After the latches, so anything
                                // waiting on them is already free:
                                // the sink writes to a pipe and a
                                // slow reader must not hold them.
                                gameEnd.publishEnd(created);
                            }
                        },
                        "proxic-game-" + matchName);
        thread.setDaemon(true);
        this.gameThread = thread;
        thread.start();
    }

    // The board's `notices` stays on the wire,
    // always empty, so the board's history lists and older traces
    // read the same (protocol/README.md).

    /**
     * The dice rolled lately, public: who
     * rolled, with which card, how many sides, the final results. Each
     * has a number that only grows, so a page tumbles a die once per roll
     * and both players see the same one. Bounded: the last ROLLS_KEPT.
     */
    private final java.util.Deque<com.google.gson.JsonObject> rolls = new java.util.ArrayDeque<>();

    private int rollsSeen = 0;

    private static final int ROLLS_KEPT = 6;

    public synchronized void rolled(int seat, forge.game.card.Card source, int sides, java.util.List<Integer> results) {
        com.google.gson.JsonObject roll = new com.google.gson.JsonObject();
        roll.addProperty("n", ++rollsSeen);
        roll.addProperty("seat", seat);
        if (source != null) {
            roll.addProperty("source", "card:" + source.getId());
            roll.addProperty("name", source.getName());
        }
        roll.addProperty("sides", sides);
        com.google.gson.JsonArray values = new com.google.gson.JsonArray();
        results.forEach(values::add);
        roll.add("results", values);
        rolls.addLast(roll);
        while (rolls.size() > ROLLS_KEPT) {
            rolls.removeFirst();
        }
        PlayLog log = playLog;
        if (log != null) {
            log.rolled(seat, source, sides, results);
        }
    }

    /** The play log (null before the game is made). */
    volatile PlayLog playLog;

    /** What each payment step paid, for every seat (Payments). */
    final Payments payments = new Payments();

    synchronized int rollsLatest() {
        return rollsSeen;
    }

    public Payments payments() {
        return payments;
    }

    /**
     * [seat] paid one step of [payment] for [paidFor]: [mana],
     * with [owing] still due. A spell still being cast (on the stack zone,
     * not yet on the stack: the page draws it face down to the others) and
     * an ability of a face-down permanent keep their cost to the payer.
     */
    public int paid(int seat, Payments.Payment payment, forge.game.spellability.SpellAbility paidFor, String owing,
            java.util.List<Payments.Mana> mana) {
        return record(seat, payment, paidFor, owing, mana, 0);
    }

    /** Step [step] of [payment] taken back; [owing] is what is due again. */
    public void takenBack(int seat, Payments.Payment payment, forge.game.spellability.SpellAbility paidFor, String owing,
            int step) {
        record(seat, payment, paidFor, owing, java.util.List.of(), step);
    }

    private int record(int seat, Payments.Payment payment, forge.game.spellability.SpellAbility paidFor,
            String owing, java.util.List<Payments.Mana> mana, int back) {
        forge.game.card.Card card = paidFor == null ? null : paidFor.getHostCard();
        boolean beingCast = false;
        // A spell is being cast until it is on the stack (Forge puts the card
        // in the stack zone first; the object paid for may still be the copy
        // from the hand, so its zone is not asked).
        if (paidFor != null && paidFor.isSpell() && card != null && game != null) {
            beingCast = true;
            for (forge.game.spellability.SpellAbilityStackInstance instance : game.getStack()) {
                if (instance.getSourceCard() != null && instance.getSourceCard().getId() == card.getId()) {
                    beingCast = false;
                }
            }
        }
        String kind = beingCast ? "cast"
                : paidFor == null ? "ability"
                // An attack or block tax: its coins go with the creature.
                : questionFacts.payingTax(paidFor) ? "tax"
                : paidFor.isTrigger() ? "trigger"
                : paidFor.isSpell() ? "spell"
                : "ability";
        // An ability used from the hand (cycling) can still be taken back: its cost would tell the card.
        forge.game.card.Card now = card == null || game == null ? null : game.findById(card.getId());
        boolean inHand = now != null && now.isInZone(forge.game.zone.ZoneType.Hand);
        boolean hidden = beingCast || inHand || (card != null && card.isFaceDown());
        String forId = card == null ? null : "card:" + card.getId();
        if (back > 0) {
            payments.takenBack(seat, payment, forId, kind, hidden, owing, back);
            return 0;
        }
        return payments.paid(seat, payment, forId, kind, hidden, owing, mana);
    }

    synchronized com.google.gson.JsonArray rollsSoFar() {
        com.google.gson.JsonArray out = new com.google.gson.JsonArray();
        rolls.forEach(roll -> out.add(roll.deepCopy()));
        return out;
    }

    /**
     * Counters' origins, triggers' causes, reveals;
     * who did it, and what they did: both listening to
     * [created]. Start's own step; tests call it on a game of
     * their own.
     */
    public Causes watchCauses(Game created) {
        Causes found = new Causes(created);
        this.causes = found;
        created.subscribeToEvents(found.new Listener());
        created.subscribeToEvents(found.actions().new Listener());
        return found;
    }

    /**
     * Forge showed this seat these cards (MatchController#reveal), with who
     * revealed them and why (a cost). True when the cards are in that seat's
     * report window (so no "Looking at ..." line need repeat them).
     * [own]: the cards are this seat's own (it revealed them).
     */
    public boolean revealed(int seat, java.util.List<Integer> cardIds, String forgeWords, Causes.Told told, boolean own) {
        Causes now = causes;
        if (now != null) {
            now.revealed(seat, cardIds, forgeWords, told, own);
        }
        // And in that seat's play log, for that seat alone.
        PlayLog log = playLog;
        if (log != null) {
            log.shown(seat, cardIds, forgeWords);
        }
        return now != null && !cardIds.isEmpty();
    }

    /** The next question shows [seat] its own card [id] itself: see {@link Causes#askedWith}. */
    public void askedWith(int seat, int id) {
        Causes now = causes;
        if (now != null) {
            now.askedWith(seat, id);
        }
    }

    /**
     * Identical replacement effects applied without a
     * question: their permanents pulse gold on the page (Causes#pulseFor).
     */
    public void sameReplaced(java.util.List<forge.game.card.Card> hosts) {
        Causes now = causes;
        if (now != null) {
            now.sameReplaced(hosts);
        }
    }

    /** TEST ONLY -- see {@link #labCantPayYet(forge.game.card.Card)}. */
    private volatile java.util.Set<String> labCantPayYet = java.util.Set.of();

    /**
     * TEST ONLY -- whether a Lab or browser-test deal named
     * [card] as one whose cost the safety net takes back (LabDeal
     * cantPayYet, accepted only behind the test switch). Always false in
     * a real game.
     */
    public boolean labCantPayYet(forge.game.card.Card card) {
        return card != null && !labCantPayYet.isEmpty() && labCantPayYet.contains(card.getName());
    }

    /** TEST ONLY -- the deal's cantPayYet names (start sets them; the unit test too). */
    public void labCantPayYet(java.util.Set<String> names) {
        this.labCantPayYet = java.util.Set.copyOf(names);
    }

    /** Who was last told "can't do this yet", and the words; for the admin log and tests. */
    public record TakenBack(Player player, forge.game.card.Card source, String said) {
    }

    private volatile TakenBack lastTakenBack;

    /** The last take-back of this match, or null. */
    public TakenBack lastTakenBack() {
        return lastTakenBack;
    }

    /** "{W}{W}": the mana paid so far for [ability], which Forge's take-back refunds. */
    static String paidMana(forge.game.spellability.SpellAbility ability) {
        StringBuilder mana = new StringBuilder();
        if (ability != null) {
            for (forge.game.mana.Mana paid : ability.getPayingMana()) {
                mana.append(forge.card.MagicColor.toSymbol(paid.getColor()));
            }
        }
        return mana.toString();
    }

    /**
     * The owner's choice (safety net A): [player]'s own
     * [ability] was taken back because its cost can't be paid yet: the
     * report window for that player alone, "Proxic can't do this yet:
     * [cost]. Nothing happened, and your {R} is back."
     */
    public void cantPayYet(Player player, forge.game.spellability.SpellAbility ability, forge.game.card.Card source,
            String cost) {
        if (player == null) {
            return;
        }
        String said = ReportWords.cantPayYetWords(cost, paidMana(ability));
        lastTakenBack = new TakenBack(player, source, said);
        ActionReports reports = actions();
        if (reports != null) {
            reports.cantPayYet(player, source, said);
        }
    }

    /** Who was last told their card found nothing outside the game, and the words; for tests. */
    public record FoundNothing(Player player, forge.game.card.Card source, String said) {
    }

    private volatile FoundNothing lastFoundNothing;

    /** The last "found nothing" report of this match, or null. */
    public FoundNothing lastFoundNothing() {
        return lastFoundNothing;
    }

    /**
     * The owner's choice: [player]'s own [source] reached
     * outside the game and found nothing: the report window for that player
     * alone, "Burning Wish found nothing: this deck has no sideboard."
     */
    public void foundNothing(Player player, forge.game.card.Card source) {
        if (player == null) {
            return;
        }
        // With a sideboard, the words say none of it fits.
        String said = ReportWords.foundNothingWords(
                source == null ? null : source.isFaceDown() ? "Your face-down card" : source.getName(),
                !player.getCardsIn(forge.game.zone.ZoneType.Sideboard).isEmpty());
        lastFoundNothing = new FoundNothing(player, source, said);
        ActionReports reports = actions();
        if (reports != null) {
            reports.foundNothing(player, source, said);
        }
    }

    /**
     * The owner's choice: [owner] put a sticker on
     * [target]: the standard report window for every other player, with the
     * card, in [said] ("Pat put a size sticker on Aerialephant. It's now
     * 5/4."); the player who did it gets none (no window for the caster).
     */
    public void stickerPut(Player owner, forge.game.card.Card target, String said) {
        ActionReports reports = actions();
        if (reports != null && owner != null && target != null) {
            reports.stickerPut(owner, target, said);
        }
    }

    /** Who did what (ActionReports), once a game has begun; null before. */
    public ActionReports actions() {
        Causes now = causes;
        return now == null ? null : now.actions();
    }

    /**
     * The player at [seat] closed their report window,
     * which showed reports up to [upTo]: those are gone from their next
     * snapshots (the page hides them at once). `seat` is the server's,
     * resolved from the authenticated user. Nothing in the game changes, so
     * no snapshot is sent for it. False when there is no such seat or game.
     */
    public boolean reportsClosed(int seat, long upTo) {
        Game g = game;
        ActionReports reports = actions();
        if (g == null || reports == null) {
            return false;
        }
        for (Player each : g.getRegisteredPlayers()) {
            Integer at = seatOf.get(each.getOriginalLobbyPlayer());
            if (at != null && at == seat) {
                reports.closed(each, upTo);
                // A plain reveal closes with the same message.
                Causes now = causes;
                if (now != null) {
                    now.closed(seat, upTo);
                }
                return true;
            }
        }
        return false;
    }

    final DecisionGate gate = new DecisionGate();

    /** Where a published decision goes. Set by the worker's protocol. */
    private volatile java.util.function.BiConsumer<DecisionGate.Pending,
            java.util.Map<String, String>> publisher = (pending, labels) -> { };

    public DecisionGate gate() {
        return gate;
    }

    /** Each player's stops: when they are asked, and when passed for. */
    final PriorityStops stops = new PriorityStops();

    public PriorityStops stops() {
        return stops;
    }

    /** The trample splits changed with "Change split", per seat, until damage. */
    private final DamagePlans plans = new DamagePlans();

    public DamagePlans plans() {
        return plans;
    }

    /** Each "Change split" option's fight, for the question it is offered in. */
    private volatile java.util.Map<String, com.google.gson.JsonObject> fights = java.util.Map.of();

    public void offerFights(java.util.Map<String, com.google.gson.JsonObject> byId) {
        fights = byId;
    }

    /** The fight a "Change split" option carries, or null. */
    public com.google.gson.JsonObject fightOf(String actionId) {
        return fights.get(actionId);
    }

    /** A spell or ability nobody can answer rests on the stack before it resolves. */
    final StackRests rests = new StackRests(stops::active);

    public StackRests rests() {
        return rests;
    }

    /** What the pages are still showing of an attack. */
    final FightShow fightShow = new FightShow();

    /** The seats with a person in them, still in the game. */
    private List<Integer> peopleIn(Game current) {
        return current.getPlayers().stream().map(Player::getOriginalLobbyPlayer)
                .filter(WorkerLobbyPlayer.class::isInstance).map(seatOf::get).toList();
    }

    /**
     * Before anyone is asked or passed for: the attacks of the last combat damage step are shown to their end
     * (FightShow). A game with no seat on the stops rule (the Lab), or only computers, never waits.
     */
    public void showTheFights() {
        Game current = game;
        if (current == null || !stops.active()) {
            return;
        }
        List<Integer> people = peopleIn(current);
        if (people.isEmpty()) {
            return;
        }
        if (damageWatch.combatUntold()) {
            boardSender.publishSnapshots();
        }
        FightShow.Showing now = fightShow.showing();
        if (now == null) {
            return;
        }
        long began = Timing.now();
        BooleanSupplier over = () -> gate.closed() || current.isGameOver() || fightShow.seenBy(peopleIn(current));
        // After a pause the pages have shown them: nothing is waited for again.
        gate.waitOut(now.ms(), 0, over, piece -> rests.piece(piece, gate::interjectionsNow, over));
        fightShow.over();
        // (test only) a deliberate wait, not Forge deciding.
        Timing.markAt("paced", began, "why", "fights", "dur", Timing.now() - began);
    }

    /** The page of `seat` has shown damage wave `wave` to its end, or its player hurried it there. */
    public void fightsSeen(int seat, long wave) {
        fightShow.seen(seat, wave);
    }

    /** The seat of the only person here, everyone else being a computer; 0 when there are more, or none. */
    private int onePerson;

    /**
     * Whether the top of the stack is a spell somebody else's screen has to turn over and fly there. The one
     * person at a table with computers has already seen their own.
     */
    private boolean fliesForSomebody(Game current) {
        if (!StackRests.flies(current)) {
            return false;
        }
        Player caster = current.getStack().peek().getActivatingPlayer();
        return onePerson == 0 || caster == null
                || !Integer.valueOf(onePerson).equals(seatOf.get(caster.getOriginalLobbyPlayer()));
    }

    /**
     * The person at `seat` doesn't wait for the rest of stack entry `entry`. Only when nobody else here is a
     * person: with 2, each sees it for the whole time. Nothing in the game changes.
     */
    public void restOver(int seat, int entry) {
        if (seat == onePerson) {
            rests.goOn(entry);
        }
    }

    /**
     * `seat` was asked the priority question and passed: counted
     * as Forge counts it (every player passing in succession resolves the
     * top), never rested on -- somebody was asked while it was on top.
     */
    public void passedWhenAsked(int seat) {
        Game current = game;
        if (current != null) {
            rests.passing(seat, StackRests.topOf(current), current.getPlayers().size(),
                    fliesForSomebody(current), onePerson != 0);
        }
    }

    /**
     * `seat` is passed for (not asked) with something on the
     * stack. When this pass is the one that lets the top resolve with nobody
     * asked about it, the boards say it is resting and the game thread waits
     * the rest out here, before the pass goes back to Forge. True when it
     * rested (the boards were published).
     */
    public boolean restBeforePass(int seat) {
        Game current = game;
        if (current == null) {
            return false;
        }
        StackRests.Rest rest = rests.passing(seat, StackRests.topOf(current),
                current.getPlayers().size(), fliesForSomebody(current), onePerson != 0);
        if (rest == null) {
            return false;
        }
        rests.show(rest);
        try {
            boardSender.publishSnapshots();
            long rested = Timing.now();
            // Held while the game is paused, then the
            // whole rest again (StackRests#again), as each screen's ring.
            java.util.function.BooleanSupplier over =
                    () -> gate.closed() || current.isGameOver() || rests.wentOn();
            gate.waitOut(rest.ms(), StackRests.again(rest.ms()), over,
                    piece -> rests.piece(piece, gate::interjectionsNow, over));
            // (test only) a deliberate wait, not Forge deciding.
            Timing.markAt("paced", rested, "why", "rest", "dur", Timing.now() - rested);
        } finally {
            rests.show(null);
        }
        return true;
    }

    public void onDecision(
            java.util.function.BiConsumer<DecisionGate.Pending,
                    java.util.Map<String, String>> sink) {
        this.publisher = sink;
    }

    /**
     * How many of each KIND have been asked.
     *
     * The section is explicit that this instrumentation is what
     * localised a measured infinite loop: "Only the ratio between
     * decision counts localised it -- chooseTargetsFor at 679,963
     * against payManaCost at 2." No error, no stub, no log line;
     * just two numbers that did not belong together.
     */
    final java.util.Map<String, Integer> decisionCounts =
            java.util.Collections.synchronizedMap(new java.util.LinkedHashMap<>());

    /**
     * "count what is declined rather than dropping it
     * silently."
     *
     * An action that was offered, chosen, and achieved nothing.
     * A handful is ordinary; thousands is the runaway that
     * section was written about.
     */
    final java.util.concurrent.atomic.AtomicInteger declinedActions =
            new java.util.concurrent.atomic.AtomicInteger();

    public void noteDeclinedAction() {
        declinedActions.incrementAndGet();
    }

    public int declinedActions() {
        return declinedActions.get();
    }

    public java.util.Map<String, Integer> decisionCounts() {
        synchronized (decisionCounts) {
            return new java.util.LinkedHashMap<>(decisionCounts);
        }
    }

    /** Where a per-viewer snapshot goes. Set by the worker's protocol. */
    volatile java.util.function.BiConsumer<Integer, com.google.gson.JsonObject>
            snapshotSink = (seat, snapshot) -> { };

    public void onSnapshot(
            java.util.function.BiConsumer<Integer, com.google.gson.JsonObject> sink) {
        this.snapshotSink = sink;
    }

    /** Forge's own game log, for the server's game record and
     *  nothing else (it can name hidden cards; no player is sent it). */
    private volatile java.util.function.Consumer<com.google.gson.JsonArray> logSink = entries -> { };

    private int logSent;

    public void onGameLog(java.util.function.Consumer<com.google.gson.JsonArray> sink) {
        this.logSink = sink;
    }

    /** What Forge has logged since the last call: once per question, and at the end. */
    synchronized void flushGameLog() {
        Game current = game;
        if (current == null) {
            return;
        }
        java.util.List<forge.game.GameLogEntry> all = current.getGameLog().getAllEntries();
        if (all.size() < logSent) {
            logSent = 0; // a new log (Karn's restart): from its start
        }
        if (all.size() == logSent) {
            return;
        }
        com.google.gson.JsonArray entries = new com.google.gson.JsonArray();
        for (forge.game.GameLogEntry entry : all.subList(logSent, all.size())) {
            com.google.gson.JsonObject line = new com.google.gson.JsonObject();
            line.addProperty("type", String.valueOf(entry.type()));
            line.addProperty("message", entry.message());
            entries.add(line);
        }
        logSent = all.size();
        logSink.accept(entries);
    }

    /** Where a step change goes (MATCH_STEP). Set by the worker's protocol. */
    private volatile java.util.function.Consumer<com.google.gson.JsonObject> stepSink = step -> { };

    public void onStep(java.util.function.Consumer<com.google.gson.JsonObject> sink) {
        this.stepSink = sink;
    }

    /**
     * The game moved to another step, and nobody is
     * asked anything there (stops). Only what the step bar shows: turn,
     * step, whose turn, who holds priority -- all public, the same for
     * every seat. A whole board per step cost a full snapshot per viewer
     * per step, and with thousands of tokens (Krenko, Mob Boss) each one
     * is large; the board itself goes out when something asks.
     */
    void publishStep(Game current) {
        com.google.gson.JsonObject step = new com.google.gson.JsonObject();
        forge.game.phase.PhaseHandler ph = current.getPhaseHandler();
        java.util.Map<Player, Integer> seats = boardSender.seatsByPlayer(current);
        step.addProperty("turn", ph.getTurn());
        step.addProperty("phase", ph.getPhase() == null ? "" : ph.getPhase().toString());
        Player active = ph.getPlayerTurn();
        step.addProperty("activeSeat", active == null ? 0 : seats.getOrDefault(active, 0));
        Player priority = ph.getPriorityPlayer();
        step.addProperty("prioritySeat", priority == null ? 0 : seats.getOrDefault(priority, 0));
        step.addProperty("gameEpoch", epoch.get());
        try {
            stepSink.accept(step);
        } catch (RuntimeException e) {
            System.err.println("proxic: step not delivered: " + e);
        }
    }

    /**
     * Which Forge game this is, within one match.
     *
     * Forge restarts IN PLACE (RestartGameEffect): the same Game
     * object, and card id numbers carried over -- its own
     * Card.resetUniqueNumber() call is commented out. So `card:45`
     * after a restart can be the same physical card in a different
     * game. The epoch is what tells the two apart, on every snapshot
     * and every question; decision ids keep rising across it, so no
     * question or answer from before a restart can match one after.
     */
    final java.util.concurrent.atomic.AtomicInteger epoch =
            new java.util.concurrent.atomic.AtomicInteger(1);

    public int epoch() {
        return epoch.get();
    }

    /** The Arena seat of this Forge player. */
    Integer seatOfPlayer(forge.game.player.PlayerView view) {
        Player player = playerOf(view);
        return player == null ? null : seatOf.get(player.getOriginalLobbyPlayer());
    }

    Player playerOf(forge.game.player.PlayerView view) {
        Game current = game;
        if (view == null || current == null) {
            return null;
        }
        for (Player player : current.getRegisteredPlayers()) {
            if (player.getId() == view.getId()) {
                return player;
            }
        }
        return null;
    }

    private final class EpochCounter {
        @com.google.common.eventbus.Subscribe
        public void on(forge.game.event.GameEvent event) {
            // The RESTART event, not GameEventGameStarted: the first
            // version counted starts, and the play-or-draw question
            // is asked (with a snapshot) before Forge fires the first
            // one, so the opening board said "game 0".
            if (event instanceof forge.game.event.GameEventGameRestarted restarted) {
                int now = epoch.incrementAndGet();
                damageWatch.lifeChanges.clear();
                // A restarted game's libraries are new.
                seenCards.knownTops = new KnownTops();
                seenCards.forgetSeen();
                // The owner's choice: the other player is told, in a
                // report window with the card that did it: the board they
                // were looking at is gone, not rearranged. Whoever restarted
                // it knows.
                ActionReports reports = actions();
                if (reports != null) {
                    // Game 1's reports
                    // are cleared for every reader, so the RESTART window
                    // shows alone (they never gather into it).
                    reports.forgetAll();
                    reports.turnReports.restarted(restarted.whoRestarted(), now);
                }
            }
        }
    }

    /** What a search found: at most {@link #SEARCH_LIMIT}, and how many there were. */
    public record Found(java.util.LinkedHashMap<String, String> options, int total) {}

    /** Lower case, accents removed: what a search compares. */
    static String fold(String text) {
        return java.text.Normalizer.normalize(text, java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase(java.util.Locale.ROOT);
    }

    volatile QuestionFacts.CostReveal costReveal;

    /**
     * The owner's choice: [seat] is choosing attackers ([blocks]
     * false) or blockers: until [declared], every other board is drawn as
     * if none were chosen yet (PrivateCombat).
     */
    public void declaring(int seat, boolean blocks) {
        declaring = new PrivateCombat.Declaring(seat, blocks);
    }

    /** The declaration is done (accepted, or the question ended): everyone sees it. */
    public void declared() {
        declaring = null;
    }

    /** Whether blocks are being chosen now, by another seat than [seat]. */
    boolean blocksChosenElsewhere(int seat) {
        PrivateCombat.Declaring now = declaring;
        return now != null && now.blocks() && now.seat() != seat;
    }

    /**
     * [snapshot], for [seat], without the attackers or blockers
     * another seat is still choosing. [refused]: the declaration was sent and
     * the game refused it (menace's lone blocker): it was sent, so every seat
     * sees what was refused (the refusal names it).
     */
    void hideDeclaring(Game current, com.google.gson.JsonObject snapshot, int seat, boolean refused) {
        PrivateCombat.Declaring now = declaring;
        forge.game.combat.Combat combat = current.getCombat();
        if (now == null || refused || now.seat() == seat || combat == null) {
            return;
        }
        java.util.Set<String> ids = new java.util.HashSet<>();
        if (now.blocks()) {
            combat.getAllBlockers().forEach(card -> ids.add("card:" + card.getId()));
        } else {
            combat.getAttackers().forEach(card -> ids.add("card:" + card.getId()));
        }
        PrivateCombat.hide(snapshot, ids, now.blocks());
    }

    /**
     * The client is told about a decision it can act on.
     *
     * Called from Forge's thread, INSIDE the blocked call. Whatever
     * the publisher does must not block for long, or the game
     * thread is held by the transport rather than by the player.
     *
     * STATE FIRST, THEN THE QUESTION. "A client must not receive an
     * interaction referencing an object it cannot identify from
     * current state." A decision names objects by id; if the browser
     * has not been told what those ids are, the only thing it can do
     * is guess by name, which it must never do.
     *
     * Publishing here rather than at each call site is what makes
     * that an invariant instead of a convention: there is one
     * place a decision leaves this class, and the state goes out
     * of it first.
     */
    public void publishDecision(DecisionGate.Pending pending, java.util.Map<String, String> labels) {
        if (pending.searchable()) {
            java.util.List<String> ids = new java.util.ArrayList<>(pending.options());
            java.util.List<String> names = new java.util.ArrayList<>(ids.size());
            java.util.List<String> folded = new java.util.ArrayList<>(ids.size());
            for (String id : ids) {
                String label = labels.get(id);
                names.add(label);
                folded.add(fold(label == null ? "" : label));
            }
            boardSender.searchable = new BoardSender.Searchable(pending.decisionId(), pending.authorisedSeat(), ids, names, folded);
        }
        decisionCounts.merge(pending.kind(), 1, Integer::sum);
        // Somebody is asked: the top of the stack never rests now.
        rests.asked(StackRests.topOf(game));
        flushGameLog();
        // The state the question refers to, before it.
        boardSender.publishSnapshots();
        if (questionFacts.subject == null && questionFacts.costWords != null) {
            questionFacts.offerSubject(questionFacts.costWordsFor); // a choice of a cost asked by one of the shared pickers
        }
        if (questionFacts.voteFor != null) {
            if (questionFacts.subject == null) {
                questionFacts.offerSubject(questionFacts.voteFor, questionFacts.voteViewer);
            }
            questionFacts.subject.addProperty("vote", String.valueOf(questionFacts.voteSeat));
        }
        publisher.accept(pending, labels);
        questionFacts.unpayable = java.util.Set.of(); // only for the question it was set for
        questionFacts.missing = java.util.Map.of();
        questionFacts.yours = java.util.Map.of();
        questionFacts.costs = java.util.Map.of();
        questionFacts.uses = java.util.Map.of();
        fights = java.util.Map.of();
        costReveal = null;
        questionFacts.unavailable = java.util.Map.of();
        questionFacts.notNow = java.util.Map.of();
        questionFacts.owing = null;
        questionFacts.lastAskedAbout = questionFacts.subject != null && questionFacts.subject.has("name")
                ? questionFacts.subject.get("name").getAsString() : null;
        questionFacts.subject = null;
        questionFacts.subjectAbility = null;
        questionFacts.picking = null;
        questionFacts.responseWindow = false;
    }

    /** Called by the controller when a seat is first offered priority. */
    public void markRunning() {
        running.countDown();
    }

    /**
     * Wait for the running milestone.
     *
     * Returns false on timeout rather than throwing: a worker that
     * cannot start a game must report FAILED_STARTUP, and an
     * exception here would be reported as something else.
     */
    public boolean awaitRunning(long timeout, TimeUnit unit) throws InterruptedException {
        return running.await(timeout, unit) && failure.get() == null;
    }

    public boolean awaitFinished(long timeout, TimeUnit unit) throws InterruptedException {
        return finished.await(timeout, unit);
    }

    public String outcome() {
        return outcome.get();
    }

    public Throwable failure() {
        return failure.get();
    }

    public int turn() {
        Game g = game;
        return g == null ? 0 : g.getPhaseHandler().getTurn();
    }

    /**
     * HOLD from the server: a player's connection dropped,
     * the game is paused. Our own waits stop (DecisionGate#waitOut); nothing
     * of the game changes. GO lets them run again.
     */
    public void hold() {
        gate.hold();
    }

    /** GO from the server: the game goes on. */
    public void go() {
        gate.go();
    }

    /**
     * On Forge's thread, a pass Arena makes for a seat that was
     * not asked (MatchController): waits while the game is held first.
     */
    public void holdThePass() {
        Game current = game;
        gate.waitWhileHeld(() -> gate.closed() || current == null || current.isGameOver());
    }

    /**
     * The passed step's pause (PriorityStops#STEP_PAUSE_MS),
     * held while the game is paused and then run again in full.
     */
    public void stepPause(long ms) {
        Game current = game;
        BooleanSupplier over = () -> gate.closed() || current == null || current.isGameOver();
        // A concession doesn't wait for it, nor for the computer's next move.
        gate.waitOut(ms, ms, over, piece -> rests.piece(piece, gate::interjectionsNow, over));
    }

    /** A seat as the server hands it over. */
    public static final class Seat {
        public final String displayName;
        public final Deck deck;
        /**
         * The server's seat number, carried through unchanged.
         *
         * The ONLY identity the protocol routes on. Display names
         * are for humans to read and are not unique.
         */
        public final int seatNumber;

        /** TEST ONLY -- the Lab's deal for this seat; null in every real game. */
        public final LabDeal deal;

        /** Who plays a seat no player sits in (computer-player/); null for a player. */
        final java.util.function.Function<GameHost, LobbyPlayer> computer;

        public Seat(String displayName, int seatNumber, Deck deck) {
            this(displayName, seatNumber, deck, null);
        }

        public Seat(String displayName, int seatNumber, Deck deck, LabDeal deal) {
            this(displayName, seatNumber, deck, deal, null);
        }

        public Seat(String displayName, int seatNumber, Deck deck, LabDeal deal,
                java.util.function.Function<GameHost, LobbyPlayer> computer) {
            this.displayName = displayName;
            this.seatNumber = seatNumber;
            this.deck = deck;
            this.deal = deal;
            this.computer = computer;
        }
    }
}
