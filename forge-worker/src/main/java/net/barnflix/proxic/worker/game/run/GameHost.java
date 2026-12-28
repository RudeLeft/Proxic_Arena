package net.barnflix.proxic.worker.game.run;

import forge.LobbyPlayer;
import forge.deck.Deck;
import forge.game.Game;
import forge.game.GameRules;
import forge.game.GameStage;
import forge.game.GameType;
import forge.game.Match;
import forge.game.player.Player;
import forge.game.player.RegisteredPlayer;

import net.barnflix.proxic.worker.game.ask.GeneratedControllerBase;
import net.barnflix.proxic.worker.game.ask.MatchController;
import net.barnflix.proxic.worker.game.ask.CanPay;
import net.barnflix.proxic.worker.game.combat.BlockRefusals;
import net.barnflix.proxic.worker.game.combat.CombatChoices;
import net.barnflix.proxic.worker.game.combat.CombatDamage;
import net.barnflix.proxic.worker.game.combat.DamagePlans;
import net.barnflix.proxic.worker.game.combat.PrivateCombat;
import net.barnflix.proxic.worker.game.hidden.HiddenIds;
import net.barnflix.proxic.worker.game.hidden.KnownTops;
import net.barnflix.proxic.worker.game.hidden.SeenHands;
import net.barnflix.proxic.worker.game.hidden.WireIds;
import net.barnflix.proxic.worker.game.lab.LabDeal;
import net.barnflix.proxic.worker.game.lab.LabDice;
import net.barnflix.proxic.worker.game.lab.Timing;
import net.barnflix.proxic.worker.game.pay.OneMove;
import net.barnflix.proxic.worker.game.pay.Payments;
import net.barnflix.proxic.worker.game.report.ActionReports;
import net.barnflix.proxic.worker.game.report.Causes;
import net.barnflix.proxic.worker.game.report.Copies;
import net.barnflix.proxic.worker.game.report.DestroyWatch;
import net.barnflix.proxic.worker.game.report.LifeChanges;
import net.barnflix.proxic.worker.game.report.Moves;
import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.report.PlayLog;
import net.barnflix.proxic.worker.game.report.StackLeft;
import net.barnflix.proxic.worker.game.report.Survivors;
import net.barnflix.proxic.worker.game.view.Lasting;
import net.barnflix.proxic.worker.game.view.Spent;
import net.barnflix.proxic.worker.game.view.States;
import net.barnflix.proxic.worker.game.view.ViewerSnapshot;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/**
 * One Forge game, inside one worker — PHASE_06 §6.17, §6.20.
 *
 * `Match.startGame` BLOCKS for the whole game. It does not return
 * until somebody has won, and every decision in between is a call
 * back into a PlayerController on that same thread. So the game
 * gets a thread of its own and this class is the handle onto it.
 *
 * That single fact shapes the rest of Phase 6: a decision is not a
 * message the engine sends and forgets, it is a blocked call stack
 * waiting for an answer. Phase 0A's binding constraints — reject a
 * response BEFORE it reaches the waiter, keep both duplicate
 * defences — are about this stack.
 *
 * §6.17's statuses map onto what this exposes:
 *
 *   LAUNCHING        constructed, not yet past mulligans
 *   RUNNING          a seat has been offered priority
 *   ENDED            startGame returned and Forge reported an outcome
 *   FAILED_RUNTIME   startGame threw
 */
public final class GameHost {
    private final CountDownLatch running = new CountDownLatch(1);
    private final CountDownLatch finished = new CountDownLatch(1);
    private final AtomicReference<String> outcome = new AtomicReference<>();
    private final AtomicReference<Throwable> failure = new AtomicReference<>();

    private volatile Game game;
    /**
     * Spec 0047 -- somebody is watching: the public view is built with
     * every round. Off until the server says so, so an unwatched game
     * builds nothing extra.
     */
    private volatile boolean watched;

    /** Spec 0047 -- the seat number the public view is sent as. */
    public static final int PUBLIC_SEAT = 0;

    public void setWatched(boolean on) {
        watched = on;
        if (on) {
            // Spec 0236 (E1) -- on Forge's thread, at the question it waits on:
            // this is the reader's, and the board must not be read while it changes.
            gate().interject(this::publishSnapshots);
        }
    }

    /** Spec 0045 -- what caused what, for this game. */
    private volatile Causes causes;
    private volatile Thread gameThread;
    /** Spec 0177 (Decision 39) -- the seat still choosing attackers or blockers, or null. */
    private volatile PrivateCombat.Declaring declaring;

    /**
     * How a game ending leaves this class.
     *
     * Unprompted, because §6.151 is a sequence the SERVER has to
     * run -- persist the result, release the room, shut the worker
     * down -- and it cannot run any of it if it only learns the
     * game ended by asking. The first version had the result
     * available on request and nothing ever requested it, so a
     * finished game sat claiming to be running.
     */
    private volatile java.util.function.Consumer<Result> endSink = result -> { };

    public void onEnded(java.util.function.Consumer<Result> sink) {
        this.endSink = sink;
    }

    /**
     * What Forge said, as seats — §6.149.
     *
     * A SEAT, not a name. Forge identifies the winner by its
     * player's name, which in Arena is a display name and is not
     * unique; "winner: Pat" is not an answer when both players are
     * called Pat. `kind` is WINNER, DRAW, NONE or FAILED, and
     * nothing here is inferred from life totals or a dropped
     * connection.
     *
     * `reason` — P6-AP: FORGE's own account of an ALTERNATE win, the
     * winner's PlayerOutcome ("has won due to effect of 'Laboratory
     * Maniac'"). Carried, never composed here: a result is Forge's,
     * and so is its explanation. Null for an ordinary win, where
     * Forge's sentence ("has won because all opponents have lost")
     * tells the players nothing the result does not.
     *
     * `lossReason` — spec 0045: why the loser lost, Forge's own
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

    /** §6.36's chain, the worker's link: Forge lobby player → seat. */
    private final java.util.Map<LobbyPlayer, Integer> seatOf =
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
     * Phase 8's proofs that some of Forge's questions cannot arise read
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
        GeneratedControllerBase.onStubReached(this::failUnsupported);

        List<RegisteredPlayer> registered = new ArrayList<>();
        for (Seat seat : seats) {
            LobbyPlayer lobby = new WorkerLobbyPlayer(seat.displayName, seat.seatNumber, this);
            // Identity, not equality. Two seats may carry the same
            // display name as far as the worker knows, and a map keyed
            // on the name would collapse them into one seat, which is
            // how an answer reaches the wrong player.
            seatOf.put(lobby, seat.seatNumber);
            registered.add(new RegisteredPlayer(seat.deck).setPlayer(lobby));
        }

        // §0.22's construction graph, as Phase 0A proved it.
        // GameType.Constructed because Open Format IS constructed
        // as far as Forge is concerned — the bounds Open Format adds
        // are Proxic's and were already enforced at import and at
        // preparation (FMT-002).
        Match match = new Match(matchRules(), registered, matchName);
        Game created = match.createGame();
        this.game = created;
        // §6.70 — the game epoch, counted by FORGE's own event,
        // GameEventGameRestarted, which PhaseHandler fires when Karn
        // Liberated's ultimate resolves. Nothing here decides a
        // restart happened.
        created.subscribeToEvents(new EpochCounter());
        // Spec 0045 -- counters' origins, triggers' causes, reveals.
        // Spec 0070, Amendment 1 -- who has seen which hand card: a new game, nobody.
        forgetSeen();
        // Spec 0103, item 4 -- what each player knows of its library's top: a new game, nothing.
        this.knownTops = new KnownTops();
        watchCauses(created);
        // §7.61 B13 -- damage as Forge dealt it, for the board's impact
        // and numbers (PHASE 7 AMENDMENT 4).
        created.subscribeToEvents(new DamageLog());
        // Phase 10 A-00 -- every card's move, where from, where to, why.
        created.subscribeToEvents(new MoveLog());
        // Spec 0079 -- what each token copy copied, recorded as it enters.
        created.subscribeToEvents(new Copies.Listener(created));
        // Spec 0186 -- each control change seen resolving: how long, from what.
        created.subscribeToEvents(new States.Listener(created));
        // Spec 0064 -- the play log, written per seat from what each may see.
        PlayLog log = new PlayLog(created, player -> seatOf.get(player.getOriginalLobbyPlayer()));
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
            created.subscribeToEvents(new LabDealer(deals));
        }
        // TEST ONLY (spec 0219, Phase 12 Decision 93) -- the dice a deal
        // fixed, seat 1's then seat 2's, in order; installed only when a
        // deal names one, so a real game's dice are Forge's own.
        List<LabDice.Die> labDice = new ArrayList<>();
        for (Seat seat : seats) {
            if (seat.deal != null) {
                labDice.addAll(seat.deal.dice);
            }
        }
        if (!labDice.isEmpty()) {
            created.subscribeToEvents(new LabDiceCheck(LabDice.install(labDice)));
        }
        // TEST ONLY (spec 0208) -- the cards whose cost the safety net takes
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
                                outcome.set(describeOutcome(created));
                            } catch (Throwable t) {
                                recordCrash(t);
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
                                publishEnd(created);
                            }
                        },
                        "proxic-game-" + matchName);
        thread.setDaemon(true);
        this.gameThread = thread;
        thread.start();
    }

    private final java.util.Set<String> unsupported =
            java.util.Collections.synchronizedSet(new java.util.LinkedHashSet<>());

    /**
     * §6.189 — the game is spinning rather than progressing.
     *
     * Recorded as a failure before the controller throws, so the
     * reason survives: a bare exception out of the game thread
     * says "IllegalStateException" and nothing about why.
     */
    public void failRunaway(String detail) {
        if (failure.compareAndSet(null, new IllegalStateException(detail))) {
            failedWhere.compareAndSet(null, whereNow());
        }
    }

    /**
     * Spec 0172 (Decision 33) -- where the FIRST failure happened (whereNow at
     * that moment), for the record: a crash's or a runaway's own message does
     * not say it (failUnsupported writes it into its message).
     */
    private final java.util.concurrent.atomic.AtomicReference<String> failedWhere =
            new java.util.concurrent.atomic.AtomicReference<>();

    /**
     * The game thread died — §6.15, §6.162.
     *
     * A crashed game is a reported result, never a silent hang.
     *
     * FIRST recorded reason wins, and a method rather than two
     * lines inside the thread's lambda so a test can reach it. A
     * plain `set` here would overwrite the reason the adapter took
     * care to record before throwing, which is the whole point of
     * failRunaway and failUnsupported: "mana payment made no
     * progress in 8 choices" and "Forge asked for
     * chooseCounterType" say why, and whatever exception surfaces
     * next out of Forge usually does not.
     */
    public void recordCrash(Throwable t) {
        if (failure.compareAndSet(null, t)) {
            failedWhere.compareAndSet(null, whereNow());
            // Spec 0236 (E12) -- the record keeps one line; the log keeps where
            // in the code (admins only). Not for a game a player conceded.
            if (!gate().closed()) {
                t.printStackTrace();
            }
        }
    }

    /**
     * §6.105, §6.106 — Forge asked for an interaction this
     * adapter cannot represent.
     *
     * Recorded rather than relied upon to propagate. The adapter
     * throws as well, but Forge's effect and trigger code catches
     * exceptions in places this project does not control, and when
     * it does the game plays on with that rule silently skipped.
     * `publishEnd` reads this BEFORE the winner, so such a game is
     * reported FAILED with the method name instead of as a win.
     *
     * It does not stop the game where it stands: the remaining
     * decisions are still asked and answered, and the match fails
     * when the game thread finishes. Interrupting mid-effect would
     * unwind Forge from inside its own resolution, and a controller
     * that then threw at every subsequent decision is the §6.189
     * spin this project measures rather than invites.
     */
    public void failUnsupported(String method) {
        failure.compareAndSet(null, new UnsupportedOperationException(
                "Forge asked for " + method + ", which this adapter does not implement" + whereNow()));
    }

    /**
     * When and from what a failure came, for the record (owner 2026-10-22).
     *
     * A game that stopped at Eldrazi Monument's upkeep trigger said only
     * "choosePermanentsToSacrifice"; finding the card took the game log.
     * Admins and logs only -- never the players' screen (owner). Nothing
     * hidden: the turn, the step, and what is on the stack, which both
     * players can see.
     */
    private String whereNow() {
        Game g = game;
        if (g == null) {
            return "";
        }
        try {
            forge.game.phase.PhaseHandler phase = g.getPhaseHandler();
            forge.game.zone.MagicStack stack = g.getStack();
            java.util.List<String> entries = new java.util.ArrayList<>();
            for (forge.game.spellability.SpellAbilityStackInstance instance : stack) {
                forge.game.spellability.SpellAbility sa = instance.getSpellAbility();
                if (sa != null) {
                    entries.add(stackEntryWords(sa));
                }
            }
            String asked = null;
            com.google.gson.JsonObject about = subject;
            if (about != null && about.has("name")) {
                asked = about.get("name").getAsString();
            }
            return whereWords(phase.getTurn(),
                    phase.getPlayerTurn() == null ? null : phase.getPlayerTurn().getName(),
                    String.valueOf(phase.getPhase()), entries, stack.isResolving(), asked);
        } catch (RuntimeException e) {
            // A description must never hide the failure it describes.
            return " (where: unknown)";
        }
    }

    /** Spec 0172 -- one stack entry for the failure record: "Boggart Shenanigans's trigger (Bob)". */
    private static String stackEntryWords(forge.game.spellability.SpellAbility sa) {
        StringBuilder b = new StringBuilder(sa.getHostCard() == null ? sa.toString() : sa.getHostCard().getName());
        if (sa.isTrigger()) {
            b.append("'s trigger");
        } else if (sa.isActivatedAbility()) {
            b.append("'s ability");
        }
        if (sa.getActivatingPlayer() != null) {
            b.append(" (").append(sa.getActivatingPlayer().getName()).append(')');
        }
        return b.toString();
    }

    /**
     * Spec 0172 (Phase 12 Standard 3, Decision 33: "Makes sure that the
     * logging on the issue is good so that the admin can determine the
     * problem later") -- where a failure happened, for the admins' record:
     * the turn and whose it was, the step, the card (the one resolving or on
     * top, and the card the last question was about), and the whole stack,
     * top first. Was (owner 2026-10-22) the top of the stack only. Admins and
     * logs only, never a player's screen.
     */
    public static String whereWords(int turn, String activePlayer, String step, java.util.List<String> stack,
            boolean resolving, String asked) {
        StringBuilder b = new StringBuilder(" -- turn ").append(turn);
        if (activePlayer != null) {
            b.append(", ").append(activePlayer).append("'s");
        }
        b.append(' ').append(step);
        if (stack.isEmpty()) {
            b.append(", the stack empty");
        } else {
            b.append(resolving ? ", while resolving " : ", with on top of the stack ").append(stack.get(0));
            if (stack.size() > 1) {
                b.append("; the stack, top first: ").append(String.join("; ", stack));
            }
        }
        if (asked != null && !asked.isBlank()) {
            b.append("; the last question was about ").append(asked);
        }
        return b.toString();
    }

    // Spec 0124 (A5, owner 2026-11-27, Q4 "Remove both") -- the grey "GAME"
    // notices (P6-AM's per-seat list, GameHost#note) are gone: their last
    // line, the ante cards taken out, is a report window now
    // (ActionReports#releaseAnte). The board's `notices` stays on the wire,
    // always empty, so the board's history lists (P11-D3) and older traces
    // read the same (protocol/README.md).

    /**
     * Phase 9 W-17 (Amendment 19) -- the dice rolled lately, public: who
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

    /** Spec 0064 -- the play log (null before the game is made). */
    private volatile PlayLog playLog;

    /** Spec 0067 -- how many public log lines wait for a spectator (the server keeps as many). */
    static final int PUBLIC_LOG_KEPT = 2_000;

    /**
     * Spec 0067 -- the public play log's lines not yet sent: every round's
     * while nobody watches (the public view is not built then), handed to
     * the next public view so a spectator reads the game from its start.
     */
    private final java.util.ArrayDeque<com.google.gson.JsonElement> publicBacklog = new java.util.ArrayDeque<>();

    /** Spec 0062 -- what each payment step paid, for every seat (Payments). */
    private final Payments payments = new Payments();

    /** Spec 0070, Amendment 1 -- who has seen which hand card (SeenHands). */
    private volatile SeenHands seen = new SeenHands();

    /** Spec 0103, item 4 -- the cards each player put on top of its own library, in its order (KnownTops). */
    private volatile KnownTops knownTops = new KnownTops();

    /** [seat] answered: these cards, top first, go on top of its own library (MatchController). */
    public void choseLibraryTop(int seat, java.util.List<Integer> topFirst) {
        knownTops.chose(seat, topFirst);
    }

    /** Spec 0245 -- the number a card goes by for each viewer, where the game's own would name it (WireIds). */
    private volatile WireIds wireIds = new WireIds(java.util.List.of(PUBLIC_SEAT));

    /** A new game, or one restarted: nobody has seen anything. */
    private void forgetSeen() {
        seen = new SeenHands();
        java.util.List<Integer> viewers = new java.util.ArrayList<>(new java.util.TreeSet<>(seatOf.values()));
        viewers.add(PUBLIC_SEAT);
        wireIds = new WireIds(viewers);
    }

    /** Forge showed [seat] these cards of another player's hand (MatchController#reveal). */
    public void seenInHand(int seat, java.util.List<Integer> cardIds) {
        Game current = game;
        if (current == null || cardIds.isEmpty()) {
            return;
        }
        settleSeen();
        seen.saw(seat, cardIds);
        java.util.Map<Player, Integer> seats = seatsByPlayer(current);
        Player viewer = playerAt(seats, seat);
        java.util.Map<Integer, java.util.List<SeenHands.Shown>> byOwner = new java.util.LinkedHashMap<>();
        for (int id : cardIds) {
            forge.game.card.Card card = current.findById(id);
            if (card == null || viewer == null || card.getZone() == null
                    || !card.getZone().is(forge.game.zone.ZoneType.Hand)) {
                continue;
            }
            com.google.gson.JsonObject face = ViewerSnapshot.describeShown(card, viewer.getView(), seats);
            ActionReports.withoutCardIds(face);
            byOwner.computeIfAbsent(seats.getOrDefault(card.getZone().getPlayer(), 0), k -> new java.util.ArrayList<>())
                    .add(new SeenHands.Shown(id, wholeName(card), ViewerSnapshot.cardName(card), printing(card), face));
        }
        byOwner.forEach((owner, shown) -> {
            Player hand = playerAt(seats, owner);
            if (hand != null) {
                seen.look(seat, owner, current.getPhaseHandler().getTurn(),
                        hand.getCardsIn(forge.game.zone.ZoneType.Hand).size(), shown, wireIds);
            }
        });
    }

    private static Player playerAt(java.util.Map<Player, Integer> seats, int seat) {
        for (java.util.Map.Entry<Player, Integer> one : seats.entrySet()) {
            if (one.getValue() == seat) {
                return one.getKey();
            }
        }
        return null;
    }

    /** The whole card's name, whichever half or face is up ("Bonecrusher Giant" for Stomp). */
    private static String wholeName(forge.game.card.Card card) {
        return card.getPaperCard() == null ? card.getName() : card.getPaperCard().getName();
    }

    private static String printing(forge.game.card.Card card) {
        return card == null || card.getPaperCard() == null ? null
                : card.getPaperCard().getEdition() + "/" + card.getPaperCard().getCollectorNumber();
    }

    /** Spec 0104 -- [seat] was shown this card in the hand it is in now, and can still be sure of it (SeenHands). */
    public boolean seenInHandBy(int cardId, int seat) {
        settleSeen();
        return seen.seenBy(cardId, seat);
    }

    /** Spec 0245 -- a card changed zone: for what was seen of a hand, and for the numbers cards go by. */
    private void movedInSight(forge.game.card.CardView card, String from, Integer fromSeat, String to, Integer toSeat,
            String where) {
        Game current = game;
        Causes now = causes;
        wireIds.moved(card.getId(), from, fromSeat, to, toSeat,
                new WireIds.Marks(payments.latest(), rollsLatest(), now == null ? 0 : now.latestStamp()));
        forge.game.card.Card real = current == null ? null : current.findById(card.getId());
        boolean inSight = !WireIds.hidden(PUBLIC_SEAT, from, fromSeat) || !WireIds.hidden(PUBLIC_SEAT, to, toSeat);
        boolean down = card.isFaceDown();
        seen.moved(new SeenHands.Fact(card.getId(), from, fromSeat, to, toSeat, down,
                down || !inSight ? null : ViewerSnapshot.cardName(card),
                real == null ? null : wholeName(real),
                down || !inSight ? null : printing(real), where,
                current != null && current.getStack().isResolving()));
    }

    private synchronized int rollsLatest() {
        return rollsSeen;
    }

    /**
     * Spec 0245 -- what has moved since the last frame, read as the table is
     * now: before every board, every question and every look at a hand.
     */
    private void settleSeen() {
        Game current = game;
        if (current == null) {
            return;
        }
        java.util.Map<Player, Integer> seats = seatsByPlayer(current);
        java.util.List<SeenHands.Left> left = seen.settle(new SeenHands.Table() {
            private forge.game.zone.ZoneType zone(int card) {
                forge.game.card.Card now = current.findById(card);
                return now == null || now.getZone() == null ? null : now.getZone().getZoneType();
            }

            @Override
            public String publicZone(int card) {
                String name = Moves.zoneName(zone(card));
                return java.util.List.of("battlefield", "stack", "exile", "graveyard", "command").contains(name)
                        ? name : null;
            }

            @Override
            public boolean faceDown(int card) {
                return current.findById(card).isFaceDown();
            }

            @Override
            public String name(int card) {
                return ViewerSnapshot.cardName(current.findById(card));
            }

            @Override
            public boolean land(int card) {
                forge.game.card.Card now = current.findById(card);
                return now != null && now.isLand();
            }

            @Override
            public boolean foretold(int card) {
                forge.game.card.Card now = current.findById(card);
                return now != null && now.isForetold();
            }

            @Override
            public boolean beingCast(int card) {
                forge.game.card.Card now = current.findById(card);
                return now != null && zone(card) == forge.game.zone.ZoneType.Stack && notOnStack(current, now);
            }

            @Override
            public boolean drawn(int card) {
                forge.game.card.Card now = current.findById(card);
                return current.getPhaseHandler().getTurn() == 0 || now == null || now.getDrawnThisTurn();
            }

            @Override
            public int handSize(int seat) {
                Player player = playerAt(seats, seat);
                return player == null ? 0 : player.getCardsIn(forge.game.zone.ZoneType.Hand).size();
            }
        });
        wireIds.settle((viewer, id) -> {
            forge.game.card.Card card = current.findById(id);
            if (card == null) {
                return true;
            }
            Player who = playerAt(seats, viewer);
            return who == null ? ViewerSnapshot.publicly(card.getView(), seats.keySet())
                    : ViewerSnapshot.maySee(card, who.getView());
        }, left);
    }

    /** The cards of other players' hands the game lets [seat] see now (HID-002). */
    private java.util.Set<Integer> openHands(Game current, int seat) {
        java.util.Set<Integer> out = new java.util.HashSet<>();
        Player viewer = playerAt(seatsByPlayer(current), seat);
        for (Player other : current.getRegisteredPlayers()) {
            for (forge.game.card.Card card : other.getCardsIn(forge.game.zone.ZoneType.Hand)) {
                if (viewer != null && other != viewer && ViewerSnapshot.maySee(card, viewer.getView())) {
                    out.add(card.getId());
                }
            }
        }
        return out;
    }

    /** The cards of other players' hands [seat] still sees for certain, and the numbers they go by. */
    private java.util.Map<Integer, Integer> handWires(Game current, int seat) {
        java.util.Map<Integer, Integer> out = new java.util.HashMap<>();
        Player viewer = playerAt(seatsByPlayer(current), seat);
        seen.wires(seat).forEach((id, wire) -> {
            forge.game.card.Card card = current.findById(id);
            if (card != null && viewer != null && card.getZone() != null
                    && card.getZone().is(forge.game.zone.ZoneType.Hand)
                    && !ViewerSnapshot.maySee(card, viewer.getView())) {
                out.put(id, wire);
            }
        });
        return out;
    }

    /**
     * Spec 0245 -- [ask], a question for [seat], with every card by the number
     * it goes by for that seat; `subjectFor` says what its subject is called
     * on the other boards, where that differs (the waiting line's ring).
     */
    public com.google.gson.JsonObject wired(int seat, com.google.gson.JsonObject ask) {
        Game current = game;
        if (current == null) {
            return ask;
        }
        settleSeen();
        Player viewer = playerAt(seatsByPlayer(current), seat);
        java.util.Map<Integer, Integer> inHand = handWires(current, seat);
        for (Player other : current.getRegisteredPlayers()) {
            if (viewer == null || other == viewer) {
                continue;
            }
            String text = null;
            for (forge.game.card.Card card : other.getCardsIn(forge.game.zone.ZoneType.Hand)) {
                if (inHand.containsKey(card.getId()) || ViewerSnapshot.maySee(card, viewer.getView())) {
                    continue;
                }
                text = text == null ? ask.toString() : text;
                if (java.util.regex.Pattern.compile("card:" + card.getId() + "(?!\\d)").matcher(text).find()) {
                    wireIds.inQuestion(seat, card.getId());
                }
            }
        }
        com.google.gson.JsonObject out = wireIds.question(seat, ask, inHand);
        com.google.gson.JsonObject about = ask.has("about") ? ask.getAsJsonObject("about") : null;
        String subjectId = about != null && about.has("seen") ? about.get("seen").getAsString() : "";
        if (subjectId.startsWith("card:")) {
            com.google.gson.JsonObject others = new com.google.gson.JsonObject();
            String here = wireIds.name(seat, subjectId);
            java.util.Set<Integer> readers = new java.util.TreeSet<>(seatOf.values());
            readers.add(PUBLIC_SEAT);
            for (int reader : readers) {
                String there = wireIds.name(reader, subjectId);
                if (!there.equals(here)) {
                    others.addProperty(String.valueOf(reader), there);
                }
            }
            if (others.size() > 0) {
                out = out == ask ? ask.deepCopy() : out;
                out.add("subjectFor", others);
            }
        }
        return out;
    }

    /** An answer from [seat], with every card by the game's own id again. */
    public String unwired(int seat, String actionId) {
        Game current = game;
        return current == null ? actionId : wireIds.answer(seat, actionId, handWires(current, seat));
    }

    public Payments payments() {
        return payments;
    }

    /**
     * Spec 0062 -- [seat] paid one step of [payment] for [paidFor]: [mana],
     * with [owing] still due. A spell still being cast (on the stack zone,
     * not yet on the stack: the page draws it face down to the others) and
     * an ability of a face-down permanent keep their cost to the payer.
     */
    public int paid(int seat, Payments.Payment payment, forge.game.spellability.SpellAbility paidFor, String owing,
            java.util.List<Payments.Mana> mana) {
        return record(seat, payment, paidFor, owing, mana, 0);
    }

    /** Spec 0183 -- step [step] of [payment] taken back; [owing] is what is due again. */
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
                // Spec 0203 -- an attack or block tax: its coins go with the creature.
                : payingTax(paidFor) ? "tax"
                : paidFor.isTrigger() ? "trigger"
                : paidFor.isSpell() ? "spell"
                : "ability";
        boolean hidden = beingCast || (card != null && card.isFaceDown());
        String forId = card == null ? null : "card:" + card.getId();
        if (back > 0) {
            payments.takenBack(seat, payment, forId, kind, hidden, owing, back);
            return 0;
        }
        return payments.paid(seat, payment, forId, kind, hidden, owing, mana);
    }

    private synchronized com.google.gson.JsonArray rollsSoFar() {
        com.google.gson.JsonArray out = new com.google.gson.JsonArray();
        rolls.forEach(roll -> out.add(roll.deepCopy()));
        return out;
    }

    /** Spec 0045 -- Forge showed this seat these cards (MatchController#reveal). */
    public void revealed(int seat, java.util.List<Integer> cardIds, String forgeWords) {
        revealed(seat, cardIds, forgeWords, null);
    }

    /**
     * Spec 0057, item 7 -- the same, with who revealed them and why (a cost).
     * Spec 0075: true when the cards are in that seat's report window (so no
     * "Looking at ..." line need repeat them).
     */
    /**
     * Spec 0045 -- counters' origins, triggers' causes, reveals; Phase 9
     * Amendment 12 -- who did it, and what they did: both listening to
     * [created]. Start's own step; spec 0207's tests call it on a game of
     * their own.
     */
    public Causes watchCauses(Game created) {
        Causes found = new Causes(created);
        this.causes = found;
        created.subscribeToEvents(found.new Listener());
        created.subscribeToEvents(found.actions().new Listener());
        return found;
    }

    public boolean revealed(int seat, java.util.List<Integer> cardIds, String forgeWords, Causes.Told told) {
        return revealed(seat, cardIds, forgeWords, told, false);
    }

    /** Spec 0097, item 7 -- [own]: the cards are this seat's own (it revealed them). */
    public boolean revealed(int seat, java.util.List<Integer> cardIds, String forgeWords, Causes.Told told, boolean own) {
        Causes now = causes;
        if (now != null) {
            now.revealed(seat, cardIds, forgeWords, told, own);
        }
        // Spec 0064 -- and in that seat's play log, for that seat alone.
        PlayLog log = playLog;
        if (log != null) {
            log.shown(seat, cardIds, forgeWords);
        }
        return now != null && !cardIds.isEmpty();
    }

    /**
     * Spec 0083 (17) -- identical replacement effects applied without a
     * question: their permanents pulse gold on the page (Causes#pulseFor).
     */
    public void sameReplaced(java.util.List<forge.game.card.Card> hosts) {
        Causes now = causes;
        if (now != null) {
            now.sameReplaced(hosts);
        }
    }

    /** TEST ONLY (spec 0208) -- see {@link #labCantPayYet(forge.game.card.Card)}. */
    private volatile java.util.Set<String> labCantPayYet = java.util.Set.of();

    /**
     * TEST ONLY (spec 0208) -- whether a Lab or browser-test deal named
     * [card] as one whose cost the safety net takes back (LabDeal
     * cantPayYet, accepted only behind spec 0098's switch). Always false in
     * a real game.
     */
    public boolean labCantPayYet(forge.game.card.Card card) {
        return card != null && !labCantPayYet.isEmpty() && labCantPayYet.contains(card.getName());
    }

    /** TEST ONLY (spec 0208) -- the deal's cantPayYet names (start sets them; the unit test too). */
    public void labCantPayYet(java.util.Set<String> names) {
        this.labCantPayYet = java.util.Set.copyOf(names);
    }

    /** Spec 0208 -- who was last told "can't do this yet", and the words; for the admin log and tests. */
    public record TakenBack(Player player, forge.game.card.Card source, String said) {
    }

    private volatile TakenBack lastTakenBack;

    /** Spec 0208 -- the last take-back of this match, or null. */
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
     * Spec 0208 (Phase 12 Decision 81, safety net A) -- [player]'s own
     * [ability] was taken back because its cost can't be paid yet: the
     * report window for that player alone, "Proxic can't do this yet:
     * [cost]. Nothing happened, and your {R} is back."
     */
    public void cantPayYet(Player player, forge.game.spellability.SpellAbility ability, forge.game.card.Card source,
            String cost) {
        if (player == null) {
            return;
        }
        String said = ActionReports.cantPayYetWords(cost, paidMana(ability));
        lastTakenBack = new TakenBack(player, source, said);
        ActionReports reports = actions();
        if (reports != null) {
            reports.cantPayYet(player, source, said);
        }
    }

    /** Spec 0214 -- who was last told their card found nothing outside the game, and the words; for tests. */
    public record FoundNothing(Player player, forge.game.card.Card source, String said) {
    }

    private volatile FoundNothing lastFoundNothing;

    /** Spec 0214 -- the last "found nothing" report of this match, or null. */
    public FoundNothing lastFoundNothing() {
        return lastFoundNothing;
    }

    /**
     * Spec 0214 (Phase 12 Decision 88) -- [player]'s own [source] reached
     * outside the game and found nothing: the report window for that player
     * alone, "Burning Wish found nothing: this deck has no sideboard."
     */
    public void foundNothing(Player player, forge.game.card.Card source) {
        if (player == null) {
            return;
        }
        // Spec 0215 -- with a sideboard, the words say none of it fits.
        String said = ActionReports.foundNothingWords(
                source == null ? null : source.isFaceDown() ? "Your face-down card" : source.getName(),
                !player.getCardsIn(forge.game.zone.ZoneType.Sideboard).isEmpty());
        lastFoundNothing = new FoundNothing(player, source, said);
        ActionReports reports = actions();
        if (reports != null) {
            reports.foundNothing(player, source, said);
        }
    }

    /**
     * Spec 0218 (Phase 12 Decision 92, Q6 A) -- [owner] put a sticker on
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

    /** Spec 0075 -- who did what (ActionReports), once a game has begun; null before. */
    public ActionReports actions() {
        Causes now = causes;
        return now == null ? null : now.actions();
    }

    /**
     * Spec 0088 (Q3 C) -- the player at [seat] closed their report window,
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
                // Spec 0104 -- a plain reveal closes with the same message.
                Causes now = causes;
                if (now != null) {
                    now.closed(seat, upTo);
                }
                return true;
            }
        }
        return false;
    }

    /** §6.96 — a card Forge itself says it cannot play. */
    public void noteUnsupported(String cardName) {
        unsupported.add(cardName);
    }

    public java.util.List<String> unsupportedCards() {
        synchronized (unsupported) {
            return new ArrayList<>(unsupported);
        }
    }

    private final DecisionGate gate = new DecisionGate();

    /** Where a published decision goes. Set by the worker's protocol. */
    private volatile java.util.function.BiConsumer<DecisionGate.Pending,
            java.util.Map<String, String>> publisher = (pending, labels) -> { };

    public DecisionGate gate() {
        return gate;
    }

    /** §7.53 — each player's stops: when they are asked, and when passed for. */
    private final PriorityStops stops = new PriorityStops();

    public PriorityStops stops() {
        return stops;
    }

    /** Spec 0107 -- the trample splits changed with "Change split", per seat, until damage. */
    private final DamagePlans plans = new DamagePlans();

    public DamagePlans plans() {
        return plans;
    }

    /** Spec 0107 -- each "Change split" option's fight, for the question it is offered in. */
    private volatile java.util.Map<String, com.google.gson.JsonObject> fights = java.util.Map.of();

    public void offerFights(java.util.Map<String, com.google.gson.JsonObject> byId) {
        fights = byId;
    }

    /** Spec 0107 -- the fight a "Change split" option carries, or null. */
    public com.google.gson.JsonObject fightOf(String actionId) {
        return fights.get(actionId);
    }

    /** Spec 0105 -- a spell or ability nobody can answer rests on the stack before it resolves. */
    private final StackRests rests = new StackRests(stops::active);

    public StackRests rests() {
        return rests;
    }

    /**
     * Spec 0105 -- `seat` was asked the priority question and passed: counted
     * as Forge counts it (every player passing in succession resolves the
     * top), never rested on -- somebody was asked while it was on top.
     */
    public void passedWhenAsked(int seat) {
        Game current = game;
        if (current != null) {
            rests.passing(seat, StackRests.topOf(current), current.getPlayers().size(),
                    StackRests.flies(current));
        }
    }

    /**
     * Spec 0105 -- `seat` is passed for (not asked) with something on the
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
                current.getPlayers().size(), StackRests.flies(current));
        if (rest == null) {
            return false;
        }
        rests.show(rest);
        try {
            publishSnapshots();
            long rested = Timing.now();
            // Spec 0120 (G2, D10) -- held while the game is paused, then the
            // whole rest again (StackRests#again), as each screen's ring.
            java.util.function.BooleanSupplier over = () -> gate.closed() || current.isGameOver();
            rests.unwake();
            gate.waitOut(rest.ms(), StackRests.again(rest.ms()), over,
                    piece -> rests.piece(piece, gate::interjectionsNow, over));
            // P11-D0 (test only): a deliberate wait (spec 0105), not Forge deciding.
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
     * §6.189 — how many of each KIND have been asked.
     *
     * The section is explicit that this instrumentation is what
     * localised a measured infinite loop: "Only the ratio between
     * decision counts localised it -- chooseTargetsFor at 679,963
     * against payManaCost at 2." No error, no stub, no log line;
     * just two numbers that did not belong together.
     */
    private final java.util.Map<String, Integer> decisionCounts =
            java.util.Collections.synchronizedMap(new java.util.LinkedHashMap<>());

    /**
     * §6.189 — "count what is declined rather than dropping it
     * silently."
     *
     * An action that was offered, chosen, and achieved nothing.
     * A handful is ordinary; thousands is the runaway that
     * section was written about.
     */
    private final java.util.concurrent.atomic.AtomicInteger declinedActions =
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
    private volatile java.util.function.BiConsumer<Integer, com.google.gson.JsonObject>
            snapshotSink = (seat, snapshot) -> { };

    public void onSnapshot(
            java.util.function.BiConsumer<Integer, com.google.gson.JsonObject> sink) {
        this.snapshotSink = sink;
    }

    /** PHASE_07 §7.56 — Forge's own game log, for the server's game record and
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
     * PHASE_07 AMENDMENT 13 — the game moved to another step, and nobody is
     * asked anything there (stops). Only what the step bar shows: turn,
     * step, whose turn, who holds priority -- all public, the same for
     * every seat. A whole board per step cost a full snapshot per viewer
     * per step, and with thousands of tokens (Krenko, Mob Boss) each one
     * is large; the board itself goes out when something asks.
     */
    private void publishStep(Game current) {
        com.google.gson.JsonObject step = new com.google.gson.JsonObject();
        forge.game.phase.PhaseHandler ph = current.getPhaseHandler();
        java.util.Map<Player, Integer> seats = seatsByPlayer(current);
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
     * §6.70, §6.71 — which Forge game this is, within one match.
     *
     * Forge restarts IN PLACE (RestartGameEffect): the same Game
     * object, and card id numbers carried over -- its own
     * Card.resetUniqueNumber() call is commented out. So `card:45`
     * after a restart can be the same physical card in a different
     * game. The epoch is what tells the two apart, on every snapshot
     * and every question; decision ids keep rising across it, so no
     * question or answer from before a restart can match one after.
     */
    private final java.util.concurrent.atomic.AtomicInteger epoch =
            new java.util.concurrent.atomic.AtomicInteger(1);

    public int epoch() {
        return epoch.get();
    }

    /**
     * Damage dealt since the last snapshot round, as Forge reported it.
     * Snapshots go out with every question and each combat damage step
     * gives priority, so one round's hits are one wave: the first-strike
     * step and the regular step arrive separately (PHASE 7 AMENDMENT 7).
     */
    private final java.util.List<com.google.gson.JsonObject> damageDealt =
            java.util.Collections.synchronizedList(new java.util.ArrayList<>());

    private final class DamageLog {
        @com.google.common.eventbus.Subscribe
        public void on(forge.game.event.GameEvent event) {
            if (event instanceof forge.game.event.GameEventTurnPhase step) {
                // Snapshots go out with questions, and a combat where nobody
                // can do anything asks none: the blocks were never shown and
                // first-strike and regular damage arrived as one wave (found
                // by check-board-data.py). So each combat damage step, and
                // the end of combat, sends the board as it stands -- the
                // blocks, then each step's damage as its own wave.
                forge.game.phase.PhaseType phase = step.phase();
                boolean combatStep = phase == forge.game.phase.PhaseType.COMBAT_FIRST_STRIKE_DAMAGE
                        || phase == forge.game.phase.PhaseType.COMBAT_DAMAGE
                        || phase == forge.game.phase.PhaseType.COMBAT_END;
                if (combatStep || !damageDealt.isEmpty() || !lifeChanges.isEmpty()) {
                    publishSnapshots();
                    // Phase 10 A-13: a damage step begins -- Forge's combat as
                    // it stands now, before anyone dies, is who fights whom.
                    beginDamageStep(CombatDamage.stepOf(phase));
                } else if (stops.active()) {
                    // AMENDMENT 13: with stops, most steps ask nobody, so each
                    // step is announced -- the step bar walks through them
                    // instead of jumping from one question to the next. Just
                    // the step, not the whole board (publishStep).
                    Game current = game;
                    if (current != null) {
                        publishStep(current);
                    }
                }
                return;
            }
            if (event instanceof forge.game.event.GameEventSpellResolved && damageStep != null) {
                // Something resolved: the step's combat damage, if any, is long
                // dealt (all of it prevented, else it was sent at the first
                // priority). What follows is not combat damage.
                synchronized (damageDealt) {
                    if (damageDealt.isEmpty() && preventing.isEmpty()) {
                        beginDamageStep(null);
                    }
                }
                return;
            }
            if (event instanceof forge.game.event.GameEventCardDamaged hit && hit.amount() > 0) {
                com.google.gson.JsonObject target = new com.google.gson.JsonObject();
                target.addProperty("object", "card:" + hit.card().getId());
                com.google.gson.JsonObject entry = record(hit.source(), target, hit.amount());
                if (hit.type() == forge.game.event.GameEventCardDamaged.DamageType.Deathtouch) {
                    entry.addProperty("deathtouch", true);
                }
                // Spec 0084, item 4 -- a fight or bite spell's hit, as the
                // spell resolving says (never a combat step's).
                String fight = damageStep == null ? Spent.fightKind(game, hit.source()) : null;
                if (fight != null && hit.source() != null) {
                    synchronized (spellFights) {
                        Spent.addFight(spellFights, fight, "card:" + hit.source().getId(),
                                "card:" + hit.card().getId());
                    }
                }
            } else if (event instanceof forge.game.event.GameEventPlayerLivesChanged lives) {
                lifeChanged(lives);
            } else if (event instanceof forge.game.event.GameEventPlayerPoisoned poisoned) {
                // Spec 0077 -- poison, told as poison (never as life).
                Integer seat = seatOfPlayer(poisoned.receiver());
                if (seat != null) {
                    lifeChanges.poisoned(seat, poisoned.amount(), damageStep != null);
                }
            } else if (event instanceof forge.game.event.GameEventPlayerDamaged hit && hit.amount() > 0) {
                Game current = game;
                if (current == null) {
                    return;
                }
                for (Player player : current.getRegisteredPlayers()) {
                    if (player.getId() == hit.target().getId()) {
                        Integer seat = seatOf.get(player.getOriginalLobbyPlayer());
                        com.google.gson.JsonObject target = new com.google.gson.JsonObject();
                        target.addProperty("player", seat == null ? 0 : seat);
                        com.google.gson.JsonObject entry = record(hit.source(), target, hit.amount());
                        // Spec 0077 (the bug): Forge marks an infect hit, which
                        // gives poison and takes no life (CR 120.3b). The page
                        // must not count it off the life total.
                        if (hit.infect()) {
                            entry.addProperty("infect", true);
                        }
                        lifeChanges.damaged(seat == null ? 0 : seat,
                                hit.source() == null ? null : "card:" + hit.source().getId(),
                                hit.amount(), hit.infect(), damageStep != null);
                    }
                }
            }
        }

        /**
         * Spec 0077 -- every life change, with its kind and source (LifeChanges);
         * and, in a combat damage step, lifelink's gains for the fights (A-13).
         */
        private void lifeChanged(forge.game.event.GameEventPlayerLivesChanged lives) {
            Integer changedSeat = seatOfPlayer(lives.player());
            String gainSource = null;
            forge.game.card.CardView last = lastSource;
            if (lives.newLives() > lives.oldLives() && last != null && last.getController() != null
                    && last.getController().getId() == lives.player().getId()) {
                synchronized (damageDealt) {
                    if (CombatDamage.gainedFrom(damageDealt, "card:" + last.getId(),
                            lives.newLives() - lives.oldLives())) {
                        gainSource = "card:" + last.getId();
                    }
                }
            }
            if (changedSeat != null) {
                lifeChanges.lives(changedSeat, lives.oldLives(), lives.newLives(), gainSource,
                        resolvingCard(), damageStep != null);
            }
            if (lives.newLives() > lives.oldLives() && damageStep != null) {
                combatGain(lives);
            }
        }

        private void combatGain(forge.game.event.GameEventPlayerLivesChanged lives) {
            // Phase 10 A-13: lifelink -- Forge gains the life right after
            // the lifelinker's own damage (GameAction.dealDamage), so the
            // source is the last hit's, when its controller gained exactly
            // what it dealt; otherwise the gain is told without a source.
            Game current = game;
            if (current == null) {
                return;
            }
            for (Player player : current.getRegisteredPlayers()) {
                if (player.getId() != lives.player().getId()) {
                    continue;
                }
                Integer seat = seatOf.get(player.getOriginalLobbyPlayer());
                int gained = lives.newLives() - lives.oldLives();
                String source = null;
                forge.game.card.CardView last = lastSource;
                if (last != null && last.getController() != null
                        && last.getController().getId() == player.getId()) {
                    synchronized (damageDealt) {
                        if (CombatDamage.gainedFrom(damageDealt, "card:" + last.getId(), gained)) {
                            source = "card:" + last.getId();
                        }
                    }
                }
                lifeGained.add(CombatDamage.gain(seat == null ? 0 : seat, gained, source));
            }
        }

        /** The card whose spell or ability is resolving now, as "card:N", or null. */
        private String resolvingCard() {
            Game current = game;
            if (current == null || !current.getStack().isResolving()) {
                return null;
            }
            forge.game.spellability.SpellAbility top = current.getStack().peekAbility();
            forge.game.card.Card host = top == null ? null : top.getHostCard();
            return host == null ? null : "card:" + host.getId();
        }

        private com.google.gson.JsonObject record(
                forge.game.card.CardView source, com.google.gson.JsonObject target, int amount) {
            com.google.gson.JsonObject entry = new com.google.gson.JsonObject();
            if (source != null) {
                entry.addProperty("source", "card:" + source.getId());
            }
            entry.add("target", target);
            entry.addProperty("amount", amount);
            damageDealt.add(entry);
            lastSource = source;
            return entry;
        }
    }

    /**
     * Phase 10 A-13 (Amendment 15) -- the combat damage step under way:
     * "first-strike" or "regular" from the moment it begins until its damage
     * is sent, else null. Its damage is the first wave sent after it begins
     * (the step deals all of it at once, before anyone gets priority); the
     * questions Forge asks while assigning it carry no damage yet.
     */
    private volatile String damageStep;
    /** Forge's combat when the step began: who fights whom (CombatDamage). */
    private com.google.gson.JsonArray stepFights;
    /** Each attacker of a planeswalker or battle, and how much damage history it had then. */
    private final java.util.Map<forge.game.card.Card, Integer> walkerAttackers = new java.util.IdentityHashMap<>();
    /** Life gained while the step's damage was dealt (lifelink). */
    private final java.util.List<com.google.gson.JsonObject> lifeGained =
            java.util.Collections.synchronizedList(new java.util.ArrayList<>());
    /** Spec 0077 -- every life and poison change since the last round. */
    private final LifeChanges lifeChanges = new LifeChanges();
    /** The source of the last hit recorded: a lifelink gain follows its source's hits. */
    private volatile forge.game.card.CardView lastSource;

    private void beginDamageStep(String step) {
        damageStep = null;
        stepFights = null;
        walkerAttackers.clear();
        lifeGained.clear();
        lastSource = null;
        Game current = game;
        forge.game.combat.Combat combat = current == null ? null : current.getCombat();
        if (step == null || combat == null || combat.getAttackers().isEmpty()) {
            return;
        }
        java.util.Map<Player, Integer> seats = seatsByPlayer(current);
        com.google.gson.JsonArray fights = new com.google.gson.JsonArray();
        for (forge.game.card.Card attacker : combat.getAttackers()) {
            forge.game.GameEntity defender = combat.getDefenderByAttacker(attacker);
            com.google.gson.JsonObject target = new com.google.gson.JsonObject();
            if (defender instanceof Player player) {
                target.addProperty("player", seats.getOrDefault(player, 0));
            } else if (defender instanceof forge.game.card.Card card) {
                target.addProperty("object", "card:" + card.getId());
                // Forge fires no damage event for a planeswalker or battle that
                // is not a creature (Card.addDamageAfterPrevention only removes
                // counters), so its hits are read from Forge's own damage record.
                walkerAttackers.put(attacker, attacker.getDamageHistory().getAllDmgInstances().size());
            }
            java.util.List<String> blockers = new java.util.ArrayList<>();
            for (forge.game.card.Card blocker : combat.getBlockers(attacker)) {
                blockers.add("card:" + blocker.getId());
            }
            fights.add(CombatDamage.fight("card:" + attacker.getId(), target, blockers));
        }
        stepFights = fights;
        damageStep = step;
    }

    /**
     * Phase 10 A-13 -- combat damage to a planeswalker or battle that is not a
     * creature, from each of its attackers' damage history (Forge's record:
     * CardDamageHistory.getAllDmgInstances, and Game.getDamageLKI for what
     * each instance hit). Public API, no reflection. A creature (a
     * planeswalker made one) has its hit already, from GameEventCardDamaged.
     */
    private void walkerHits(Game current) {
        for (java.util.Map.Entry<forge.game.card.Card, Integer> entry : walkerAttackers.entrySet()) {
            forge.game.card.Card attacker = entry.getKey();
            java.util.List<org.apache.commons.lang3.tuple.Pair<Integer, Boolean>> dealt =
                    attacker.getDamageHistory().getAllDmgInstances();
            for (int i = entry.getValue(); i < dealt.size(); i++) {
                org.apache.commons.lang3.tuple.Pair<Integer, Boolean> instance = dealt.get(i);
                if (!Boolean.TRUE.equals(instance.getRight())) {
                    continue;
                }
                org.apache.commons.lang3.tuple.Pair<forge.game.card.Card, forge.game.GameEntity> what =
                        current.getDamageLKI(instance);
                if (what != null && what.getRight() instanceof forge.game.card.Card hit && !hit.isCreature()) {
                    com.google.gson.JsonObject target = new com.google.gson.JsonObject();
                    target.addProperty("object", "card:" + hit.getId());
                    com.google.gson.JsonObject one = new com.google.gson.JsonObject();
                    one.addProperty("source", "card:" + attacker.getId());
                    one.add("target", target);
                    one.addProperty("amount", instance.getLeft());
                    damageDealt.add(one);
                }
            }
            entry.setValue(dealt.size());
        }
    }

    /**
     * Phase 10 A-00 -- the cards moved since the last snapshot round, as
     * Forge moved them (Moves). Sent with the round's snapshots, each seat
     * told only what it may see, then cleared.
     */
    private final java.util.List<Moves.Move> movesMade =
            java.util.Collections.synchronizedList(new java.util.ArrayList<>());
    /** Spec 0129 -- the card Forge is destroying: it says so just before it moves it. */
    private final DestroyWatch destroying = new DestroyWatch();
    /** Sacrificed cards: Forge says so just BEFORE it moves them. */
    private final java.util.Set<Integer> sacrificing =
            java.util.Collections.synchronizedSet(new java.util.HashSet<>());
    /** Spec 0084 -- of those, the ones spent (a cost, its own ability, a Saga): Spent.isSpent. */
    private final java.util.Set<Integer> spending =
            java.util.Collections.synchronizedSet(new java.util.HashSet<>());
    /** Spec 0084 -- this round's moves that were spent, by card id (told with the move). */
    private final java.util.Set<Integer> spentNow =
            java.util.Collections.synchronizedSet(new java.util.HashSet<>());
    /** Spec 0084, item 2 -- the seats whose library Forge shuffled this round. */
    private final java.util.List<Integer> shuffledNow =
            java.util.Collections.synchronizedList(new java.util.ArrayList<>());
    /** Spec 0084, item 3 -- the vehicles crewed this round, and by what (Spent.crewed). */
    private final java.util.List<com.google.gson.JsonObject> crewedNow =
            java.util.Collections.synchronizedList(new java.util.ArrayList<>());
    /** Spec 0084, item 4 -- this round's fight and bite spells' fights (Spent.addFight). */
    private final com.google.gson.JsonArray spellFights = new com.google.gson.JsonArray();

    private final class MoveLog {
        @com.google.common.eventbus.Subscribe
        public void on(forge.game.event.GameEvent event) {
            // Spec 0101, item 2 -- what is resolving, and which entries left without resolving.
            stackLeft(event);
            if (event instanceof forge.game.event.GameEventCardSacrificed sacrificed && sacrificed.card() != null) {
                sacrificing.add(sacrificed.card().getId());
                // Spec 0084 -- spent (a cost, its own ability, a Saga), read
                // as Forge fires it: inside the sacrifice, before the move.
                if (Spent.isSpent(game, sacrificed.card().getId())) {
                    spending.add(sacrificed.card().getId());
                }
            } else if (event instanceof forge.game.event.GameEventCardDestroyed) {
                Game now = game;
                destroying.destroyed(now != null && now.getTracker().isFrozen());
            } else if (event instanceof forge.game.event.GameEventSpellResolved resolved) {
                spellResolved(resolved);
            } else if (event instanceof forge.game.event.GameEventCardPhased phased && phased.card() != null) {
                // Spec 0080 -- phased out (true) or in (false), as Forge did it.
                phases.add(new Survivors.Phase(phased.card().getId(), phased.phaseState()));
            } else if (event instanceof forge.game.event.GameEventCardRegenerated regenerated
                    && regenerated.cards() != null) {
                // Spec 0080 -- a regeneration shield used instead of the card.
                for (forge.game.card.CardView card : regenerated.cards()) {
                    if (card != null) {
                        survived.add(new Survivors.Survived(card.getId(), "regenerated"));
                    }
                }
            } else if (event instanceof forge.game.event.GameEventShuffle shuffle && shuffle.player() != null) {
                // Phase 10 A-14: Forge shuffled a library after cards went
                // into it this round (Chaos Warp: moved, then shuffled).
                Moves.shuffled(movesMade, seatOfPlayer(shuffle.player()));
                // Spec 0084, item 2 -- and any shuffle at all is told (a
                // fetch land, a tutor, Rampant Growth): the page riffles.
                Integer shuffledSeat = seatOfPlayer(shuffle.player());
                if (shuffledSeat != null && !shuffledNow.contains(shuffledSeat)) {
                    shuffledNow.add(shuffledSeat);
                }
                // Spec 0103, item 4 -- a shuffled library's order is nobody's.
                if (shuffledSeat != null) {
                    knownTops.shuffled(shuffledSeat);
                }
            } else if (event instanceof forge.game.event.GameEventCardChangeZone moved && moved.card() != null) {
                forge.game.card.CardView card = moved.card();
                String from = Moves.zoneName(moved.from() == null ? null : moved.from().zoneType());
                String to = Moves.zoneName(moved.to() == null ? null : moved.to().zoneType());
                // Spec 0129 -- taken from every move, so the mark never outlives its card.
                boolean destroyedNow = destroying.moved(from);
                // Spec 0103, item 4 -- a library's known top: a draw pops it,
                // anything else moved into or within that library forgets it.
                Integer fromSeat = seatOfZone(moved.from());
                Integer toSeat = seatOfZone(moved.to());
                if ("library".equals(from) && fromSeat != null
                        && !("library".equals(to) && fromSeat.equals(toSeat))) {
                    knownTops.movedOut(fromSeat, card.getId());
                }
                if ("library".equals(to) && toSeat != null) {
                    knownTops.movedIn(toSeat, card.getId());
                }
                // Spec 0082 -- a copy that was cast (a prepared spell, a "cast
                // a copy") is a token spell: Forge puts it into the graveyard
                // as it resolves and it ceases to exist there at once (CR
                // 704.5d). Told as what the player sees: it ends, nowhere.
                boolean ceases = Moves.ceasesOffStack(from, to, card.isToken());
                if (ceases) {
                    to = "nowhere";
                }
                String why = null;
                if ("battlefield".equals(from)) {
                    // A sacrificed card was noted as Forge sacrificed it; a
                    // destroyed one by DestroyWatch (destroyedNow), Forge
                    // 2.0.16 no longer marking the card itself.
                    if (sacrificing.remove(card.getId())) {
                        why = "sacrificed";
                        if (spending.remove(card.getId())) {
                            spentNow.add(card.getId());
                        }
                    } else if (destroyedNow) {
                        why = "destroyed";
                    }
                }
                Moves.Move move = new Moves.Move(card.getId(), from, seatOfZone(moved.from()), to,
                        ceases ? null : seatOfZone(moved.to()), card.isFaceDown(), why);
                if ("battlefield".equals(from)) {
                    // Spec 0078, item 4 -- its last size on the table.
                    int[] last = lastSize(card.getId());
                    if (last != null) {
                        move = move.withLast(last[0], last[1]);
                    }
                }
                String place = "library".equals(to) ? libraryPlace(moved.to(), card.getId()) : null;
                if (place != null) {
                    move = move.withWhere(place);
                }
                movedInSight(card, from, fromSeat, to, toSeat, place);
                // Spec 0079 -- a spell that fizzled, wherever it goes (a
                // graveyard; exile, cast with flashback): said so. The report
                // window explains it, so no tag rides on the card.
                if ("stack".equals(from) && fizzling.remove(card.getId())) {
                    move = move.withWhy("fizzled", ViewerSnapshot.cardName(card));
                } else if ("graveyard".equals(to)) {
                    // Spec 0061, item 4 -- why it went there, said on its way.
                    String reason = Moves.graveReason(graveFacts(card, from, moved.from(), why));
                    if (reason != null) {
                        move = move.withWhy(reason, ViewerSnapshot.cardName(card));
                    }
                }
                movesMade.add(move);
            }
        }
    }

    /**
     * Spec 0101, item 2 -- every entry on the stack, by its spell ability's
     * id, as Forge put it there (GameEventSpellAbilityCast); the entry that
     * was resolving as last seen (a Time Stop clears the stack, itself too,
     * before it says so); this round's entries that left without resolving;
     * and the stack ids the last boards showed.
     */
    private final java.util.Map<Integer, forge.game.spellability.SpellAbilityStackInstance> onStack =
            new java.util.HashMap<>();
    private forge.game.spellability.SpellAbility resolvingTop;
    private final java.util.List<StackLeft.Left> leftNow =
            java.util.Collections.synchronizedList(new java.util.ArrayList<>());
    private volatile java.util.Set<Integer> toldStack = java.util.Set.of();
    /** Spec 0101, item 3 -- attackers declared, blockers not yet (this combat). */
    private volatile boolean attackersDeclared;
    private volatile boolean blocksDeclared;

    private void stackLeft(forge.game.event.GameEvent event) {
        Game current = game;
        if (current == null) {
            return;
        }
        // Spec 0101, item 3 -- between the attack and the blocks, the
        // blockers the game offers are told (CombatChoices#candidatesJson).
        if (event instanceof forge.game.event.GameEventAttackersDeclared) {
            attackersDeclared = true;
            blocksDeclared = false;
        } else if (event instanceof forge.game.event.GameEventBlockersDeclared) {
            blocksDeclared = true;
        } else if (event instanceof forge.game.event.GameEventCombatEnded) {
            attackersDeclared = false;
            blocksDeclared = false;
        }
        forge.game.zone.MagicStack stack = current.getStack();
        if (stack.isResolving() && stack.peek() != null) {
            resolvingTop = stack.peek().getSpellAbility();
        }
        if (event instanceof forge.game.event.GameEventSpellAbilityCast cast && cast.si() != null) {
            for (forge.game.spellability.SpellAbilityStackInstance each : stack) {
                if (each.getId() == cast.si().getId() && each.getSpellAbility() != null) {
                    onStack.put(each.getSpellAbility().getId(), each);
                }
            }
            return;
        }
        if (!(event instanceof forge.game.event.GameEventSpellRemovedFromStack removed)) {
            return;
        }
        forge.game.spellability.SpellAbility by = stack.isResolving() ? resolvingTop : null;
        String why = by == null ? null : StackLeft.why(by);
        int byCard = by == null || by.getHostCard() == null ? 0 : by.getHostCard().getId();
        if (removed.sa() == null) {
            // MagicStack#clear: everything on it went at once (Time Stop).
            if ("ended".equals(why)) {
                java.util.List<Integer> ids = new java.util.ArrayList<>();
                int self = -1;
                for (forge.game.spellability.SpellAbilityStackInstance each : onStack.values()) {
                    ids.add(each.getId());
                    if (each.getSpellAbility() == by) {
                        self = each.getId();
                    }
                }
                leftNow.addAll(StackLeft.ended(ids, self, byCard));
            }
            onStack.clear();
            return;
        }
        forge.game.spellability.SpellAbilityStackInstance gone = onStack.remove(removed.sa().getId());
        if (gone == null || by == null || gone.getSpellAbility() == by || removed.sa().getId() == by.getId()
                || !"countered".equals(why)) {
            return; // it resolved (or left some other way)
        }
        leftNow.add(new StackLeft.Left(gone.getId(), why, byCard));
        // Spec 0101, item 2's window -- a countered ABILITY has no card move,
        // so no COUNTER report from the moves: told to its controller here.
        if (!gone.isSpell()) {
            ActionReports reports = actions();
            if (reports != null) {
                reports.abilityCountered(gone.getSpellAbility(), by);
            }
        }
    }

    /** Spec 0080 -- this round's phase changes, and its survivors (Survivors). */
    private final java.util.List<Survivors.Phase> phases =
            java.util.Collections.synchronizedList(new java.util.ArrayList<>());
    private final java.util.List<Survivors.Survived> survived =
            java.util.Collections.synchronizedList(new java.util.ArrayList<>());
    /** Spec 0080 -- damage events a prevention effect was chosen for, not yet told. */
    private final java.util.List<Survivors.Pending> preventing =
            java.util.Collections.synchronizedList(new java.util.ArrayList<>());

    /**
     * Spec 0080, item 6 -- Forge asks a controller which replacement to apply
     * to damage (MatchController#chooseSingleReplacementEffect) before it
     * applies it: when it is a prevention, the damage events it will act on
     * are noted (their would-be amounts), to be told as prevented hits.
     */
    public void replacementChosen(forge.game.replacement.ReplacementEffect chosen) {
        Game current = game;
        if (current == null) {
            return;
        }
        // Spec 0213 (Decision 87) -- a step's beginning replaced (Eon Hub):
        // that step is skipped this turn, for the turn bar.
        Lasting.replaced(current, chosen);
        // Spec 0089 (Q4 B) -- umbra armor: the Aura is destroyed instead of
        // its creature. Told as a survivor only (the page's shield); no
        // report window (spec 0101's rule for every survive look, owner
        // 2026-11-18).
        forge.game.card.Card[] umbra = Survivors.umbraSave(chosen);
        if (umbra != null) {
            survived.add(new Survivors.Survived(umbra[1].getId(), "umbra", umbra[0].getId()));
            return;
        }
        // Spec 0101, row 3 -- a shield counter removed instead of the card being destroyed.
        forge.game.card.Card shielded = Survivors.shieldSave(chosen);
        if (shielded != null) {
            survived.add(new Survivors.Survived(shielded.getId(), "shield"));
            return;
        }
        if (!Survivors.isPrevention(chosen)) {
            return;
        }
        String preventedBy = Survivors.preventedBy(chosen);
        java.util.Map<Player, Integer> seats = seatsByPlayer(current);
        synchronized (damageDealt) {
            for (Object[] event : Survivors.preventing(current, chosen)) {
                if (preventing.stream().anyMatch(p -> p.event() == event[0])) {
                    continue;
                }
                String source = event[1] instanceof forge.game.card.Card card ? "card:" + card.getId() : null;
                com.google.gson.JsonObject target = new com.google.gson.JsonObject();
                if (event[2] instanceof Player player) {
                    target.addProperty("player", seats.getOrDefault(player, 0));
                } else if (event[2] instanceof forge.game.card.Card card) {
                    target.addProperty("object", "card:" + card.getId());
                } else {
                    continue;
                }
                preventing.add(new Survivors.Pending(event[0], source, target, (Integer) event[3],
                        damageDealt.size(), preventedBy));
            }
        }
    }

    /**
     * Spec 0079, item 1 -- a spell that fizzled (CR 608.2b: every target
     * gone or no longer legal), as Forge says when it resolves it
     * (GameEventSpellResolved's hasFizzled, fired before Forge takes the
     * spell off the stack): its move off the stack says so, "fizzled". Not a
     * bestowed or mutating spell -- Forge resolves those as creature spells
     * instead (MagicStack#resolveStack).
     */
    private final java.util.Set<Integer> fizzling =
            java.util.Collections.synchronizedSet(new java.util.HashSet<>());

    private void spellResolved(forge.game.event.GameEventSpellResolved resolved) {
        Game current = game;
        if (current == null) {
            return;
        }
        forge.game.spellability.SpellAbility sa = Copies.resolved(current, resolved);
        // Spec 0080 -- a destroy that failed on an indestructible permanent
        // (Forge says nothing): spells and abilities alike.
        if (sa != null && !resolved.hasFizzled()) {
            try {
                for (forge.game.card.Card stood : Survivors.stoodDestroy(current, sa)) {
                    survived.add(new Survivors.Survived(stood.getId(), "indestructible"));
                }
            } catch (RuntimeException e) {
                System.err.println("proxic: indestructible survivors not read: " + e);
            }
        }
        // Spec 0084, item 3 -- a crew ability resolved: what crewed it.
        com.google.gson.JsonObject crew = Spent.crewed(sa);
        if (crew != null) {
            crewedNow.add(crew);
        }
        forge.game.card.Card host = sa == null ? null : sa.getHostCard();
        if (host == null || !sa.isSpell()) {
            return;
        }
        boolean fizzled = resolved.hasFizzled() && !sa.isBestow() && !sa.isMutate();
        if (host.isCopiedSpell()) {
            // A copy ends where it is: Forge's ceaseToExist reports no move
            // (MagicStack#removeCardFromStack), so the round says it -- off
            // the stack to nowhere, never into a graveyard.
            forge.game.zone.Zone zone = host.getZone();
            Integer seat = host.getController() == null ? null
                    : seatOf.get(host.getController().getOriginalLobbyPlayer());
            if (zone != null && zone.getZoneType() == forge.game.zone.ZoneType.Stack) {
                movesMade.add(new Moves.Move(host.getId(), "stack", seat, "nowhere", null, false,
                        fizzled ? "fizzled" : null));
            }
            return;
        }
        if (fizzled) {
            fizzling.add(host.getId());
        }
    }

    /**
     * Spec 0078, item 4 -- a creature that just left the battlefield: its
     * power and toughness as it last was there, {power, toughness}, from
     * Forge's last-known information for it (GameAction#changeZone records
     * that copy in Game#getLeftBattlefieldThisTurn before it reports the
     * move; the event bus is synchronous). A creature killed by Grasp of
     * Darkness reads 0/0 here, though the card in the graveyard is a 4/4
     * again. Null when it was not a creature or Forge kept no copy.
     */
    private int[] lastSize(int cardId) {
        Game current = game;
        if (current == null) {
            return null;
        }
        java.util.List<forge.game.card.Card> left = current.getLeftBattlefieldThisTurn();
        for (int i = left.size() - 1; i >= 0; i--) {
            forge.game.card.Card lki = left.get(i);
            if (lki != null && lki.getId() == cardId) {
                return lki.isCreature() ? new int[] {lki.getNetPower(), lki.getNetToughness()} : null;
            }
        }
        return null;
    }

    /**
     * Spec 0061, item 4 -- the card whose cycling ability is being played
     * now (MatchController#playChosenSpellAbility), so its discard -- the
     * cycling cost -- is told as "Cycled". -1 for none.
     */
    private volatile int cycling = -1;

    public void cycling(int cardId) {
        cycling = cardId;
    }

    /**
     * Spec 0061, item 4 -- Forge's facts about a card moving to a graveyard,
     * read as Forge reports the move (the event bus is synchronous, so the
     * game is as the move left it). A discard: Forge records the card in its
     * player's discards just before moving it (Player#discard). Countered:
     * it leaves the stack while ANOTHER card's spell or ability resolves (a
     * counterspell; Forge removes the target from the stack, then moves it).
     */
    private Moves.GraveFacts graveFacts(forge.game.card.CardView card, String from,
                                        forge.game.zone.ZoneView fromZone, String why) {
        Game current = game;
        boolean discarded = false;
        boolean cleanup = false;
        String counteredBy = null;
        if (current != null && "hand".equals(from)) {
            Player owner = playerOf(fromZone == null ? null : fromZone.player());
            java.util.List<forge.game.card.Card> discards = owner == null ? java.util.List.of()
                    : owner.getDiscardedThisTurn();
            discarded = !discards.isEmpty() && discards.get(discards.size() - 1).getId() == card.getId();
            cleanup = current.getPhaseHandler().getPhase() == forge.game.phase.PhaseType.CLEANUP;
        }
        if (current != null && "stack".equals(from) && current.getStack().isResolving()) {
            forge.game.spellability.SpellAbility top = current.getStack().peekAbility();
            forge.game.card.Card by = top == null ? null : top.getHostCard();
            if (by != null && by.getId() != card.getId()) {
                counteredBy = by.isFaceDown() ? "a face-down card" : by.getName();
            }
        }
        boolean creature = card.getCurrentState() != null && card.getCurrentState().isCreature();
        return new Moves.GraveFacts(from, discarded, discarded && cycling == card.getId(), cleanup, counteredBy,
                "sacrificed".equals(why), "destroyed".equals(why), creature);
    }

    /**
     * Phase 10 A-10 -- each card that is part of a permanent on the
     * battlefield, mapped to that permanent: a melded permanent's partner
     * (Forge's `getMeldedWith`, set by MeldEffect before the melded card
     * returns), and a mutated permanent's other cards (`getMergedCards`,
     * set by MutateEffect, over or under). Read as the round is sent, so
     * the merge has finished whatever order Forge fired its moves in (a
     * meld's partner is exiled before Forge records the meld).
     */
    private static java.util.Map<Integer, Integer> mergedInto(Game current) {
        java.util.Map<Integer, Integer> hostOf = new java.util.HashMap<>();
        for (Player player : current.getRegisteredPlayers()) {
            for (forge.game.card.Card permanent : player.getCardsIn(forge.game.zone.ZoneType.Battlefield)) {
                forge.game.card.Card partner = permanent.getMeldedWith();
                if (partner != null) {
                    hostOf.put(partner.getId(), permanent.getId());
                }
                if (permanent.hasMergedCard()) {
                    for (forge.game.card.Card part : permanent.getMergedCards()) {
                        if (part.getId() != permanent.getId()) {
                            hostOf.put(part.getId(), permanent.getId());
                        }
                    }
                }
            }
        }
        return hostOf;
    }

    /**
     * Spec 0103, item 4 -- `knownTop`, the owner's own snapshot only: each card
     * described as shown to its owner (it was), under a stand-in id (KnownTops).
     */
    private void addKnownTop(com.google.gson.JsonObject snapshot, Player owner, int seat,
            java.util.Map<Player, Integer> seats) {
        forge.game.card.CardCollectionView library = owner.getCardsIn(forge.game.zone.ZoneType.Library);
        java.util.List<Integer> ids = new java.util.ArrayList<>();
        java.util.Map<Integer, forge.game.card.Card> byId = new java.util.HashMap<>();
        for (forge.game.card.Card card : library) {
            ids.add(card.getId());
            byId.put(card.getId(), card);
        }
        knownTops.addTo(snapshot, seat, ids, id -> {
            forge.game.card.Card card = byId.get(id);
            return card == null ? null : ViewerSnapshot.describeShown(card, owner.getView(), seats);
        });
    }

    /** The Arena seat whose zone this is (a battlefield, a hand...). */
    private Integer seatOfZone(forge.game.zone.ZoneView zone) {
        return zone == null ? null : seatOfPlayer(zone.player());
    }

    /** The Arena seat of this Forge player. */
    private Integer seatOfPlayer(forge.game.player.PlayerView view) {
        Player player = playerOf(view);
        return player == null ? null : seatOf.get(player.getOriginalLobbyPlayer());
    }

    private Player playerOf(forge.game.player.PlayerView view) {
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

    /**
     * Phase 10 A-14 -- "top" or "bottom": where the card is in the library
     * Forge just put it in, read from that library as Forge reports the
     * move (the card is already in it: GameAction adds it, then fires the
     * event, on the same thread). Null anywhere else, or if not found.
     */
    private String libraryPlace(forge.game.zone.ZoneView zone, int cardId) {
        Player owner = zone == null ? null : playerOf(zone.player());
        if (owner == null) {
            return null;
        }
        forge.game.card.CardCollectionView library =
                owner.getZone(forge.game.zone.ZoneType.Library).getCards(false);
        for (int i = 0; i < library.size(); i++) {
            if (library.get(i).getId() == cardId) {
                return Moves.libraryPlace(i, library.size());
            }
        }
        return null;
    }

    /**
     * TEST ONLY -- arranges each dealt seat's library when Forge fires
     * GameEventGameStarted: after prepareAllZones shuffled it, before
     * GameAction.startGame draws the opening hands (the same thread,
     * synchronously: Forge's EventBus posts on the caller's thread).
     * Once: a restarted game (Karn) is dealt as Forge deals it.
     */
    private final class LabDealer {
        private final java.util.Map<Integer, LabDeal> deals;
        private boolean dealt;

        LabDealer(java.util.Map<Integer, LabDeal> deals) {
            this.deals = deals;
        }

        /** Forge's event bus calls this; Guava finds it by the annotation. */
        @com.google.common.eventbus.Subscribe
        public void on(forge.game.event.GameEventGameStarted event) {
            if (dealt) {
                return;
            }
            dealt = true;
            try {
                for (Player player : game.getPlayers()) {
                    LabDeal deal = deals.get(seatOf(player.getOriginalLobbyPlayer()));
                    if (deal == null) {
                        continue;
                    }
                    forge.game.zone.PlayerZone library = player.getZone(forge.game.zone.ZoneType.Library);
                    List<forge.game.card.Card> now = new ArrayList<>(library.getCards());
                    // Spec 0195 -- the battlefield cards leave the library first.
                    List<forge.game.card.Card> onTable = deal.takeBattlefield(now, forge.game.card.Card::getName);
                    List<forge.game.card.Card> dead = deal.takeGraveyard(now, forge.game.card.Card::getName);
                    library.setCards(deal.arrange(now, forge.game.card.Card::getName,
                            player.getStartingHandSize()));
                    putOntoBattlefield(onTable);
                    putIntoGraveyard(dead);
                    putCounters(player, deal.counters);
                    // Spec 0219 -- the Contraption and Attraction decks' tops
                    // (Player.initVariantsZones shuffled them already).
                    onTop(player.getZone(forge.game.zone.ZoneType.ContraptionDeck), deal.contraptions);
                    onTop(player.getZone(forge.game.zone.ZoneType.AttractionDeck), deal.attractions);
                }
            } catch (RuntimeException e) {
                // Guava swallows a subscriber's exception; this fails the start.
                failure.compareAndSet(null, e);
            }
        }

        /** Spec 0219 -- [names] on top of [zone], in order; the rest as Forge shuffled it. */
        private void onTop(forge.game.zone.PlayerZone zone, List<String> names) {
            if (names.isEmpty()) {
                return;
            }
            zone.setCards(LabDeal.onTop(new ArrayList<>(zone.getCards()), names, forge.game.card.Card::getName));
        }

        /**
         * Spec 0195 -- the dealt cards onto their owner's battlefield before
         * the opening hands, as if they had been there all along: Forge's
         * public GameAction.moveTo with every trigger suppressed (no
         * enters-the-battlefield triggers; what Forge's own puzzle mode,
         * forge.game.GameState.applyToGame, does), untapped and without
         * summoning sickness. Forge applies the static abilities at its
         * first state check, which GameAction.startGame runs before turn 1.
         */
        private void putOntoBattlefield(List<forge.game.card.Card> cards) {
            if (cards.isEmpty()) {
                return;
            }
            forge.game.trigger.TriggerHandler triggers = game.getTriggerHandler();
            triggers.setSuppressAllTriggers(true);
            try {
                for (forge.game.card.Card card : cards) {
                    forge.game.card.Card placed =
                            game.getAction().moveTo(forge.game.zone.ZoneType.Battlefield, card, null, null);
                    placed.setTapped(false);
                    placed.setSickness(false);
                }
            } finally {
                triggers.setSuppressAllTriggers(false);
            }
        }

        /** Spec 0243 -- the dealt cards into their owner's graveyard, with no trigger. */
        private void putIntoGraveyard(List<forge.game.card.Card> cards) {
            forge.game.trigger.TriggerHandler triggers = game.getTriggerHandler();
            triggers.setSuppressAllTriggers(true);
            try {
                for (forge.game.card.Card card : cards) {
                    game.getAction().moveTo(forge.game.zone.ZoneType.Graveyard, card, null, null);
                }
            } finally {
                triggers.setSuppressAllTriggers(false);
            }
        }

        /** Spec 0243 -- "Ior Ruin Expedition:QUEST:3" on the first such permanent, "me:ENERGY:4" on the player. */
        private void putCounters(Player player, List<String> counters) {
            for (String one : counters) {
                String[] parts = one.split(":");
                forge.game.card.CounterType type = forge.game.card.CounterType.getType(parts[1]);
                int amount = Integer.parseInt(parts[2]);
                if (parts[0].equals("me")) {
                    player.setCounters(type, amount, player, false);
                    continue;
                }
                forge.game.card.Card on = player.getCardsIn(forge.game.zone.ZoneType.Battlefield).stream()
                        .filter(card -> card.getName().equals(parts[0])).findFirst()
                        .orElseThrow(() -> new IllegalArgumentException("labDeal: no " + parts[0] + " for " + one));
                on.setCounters(type, amount);
            }
        }
    }

    /**
     * TEST ONLY (spec 0219) -- after each die Forge rolls, a roll the Lab's
     * dice served must show what the deal planned; otherwise the game fails
     * at Forge's next draw (a Forge update changed how a die is rolled:
     * LabDice, VEND-004).
     */
    private final class LabDiceCheck {
        private final LabDice dice;

        LabDiceCheck(LabDice dice) {
            this.dice = dice;
        }

        /** Forge's event bus calls this; Guava finds it by the annotation. */
        @com.google.common.eventbus.Subscribe
        public void on(forge.game.event.GameEventRollDie event) {
            String wrong = dice.check(event.sides(), event.result());
            if (wrong != null) {
                // Recorded first, so the reason survives; Guava swallows a
                // subscriber's exception, so the dice throw at Forge's next
                // draw instead, on the game thread (LabDice#nextInt).
                failRunaway(wrong);
            }
        }
    }

    /**
     * Spec 0102, item 2 -- on each controlled player's entry, the card that
     * made it so (Mindslaver, where it lies now): "controlledFrom": "card:N",
     * for the square on the chain round that player's plate. HiddenIds strips
     * it like any id of a card the viewer cannot see now.
     */
    private void addControlSources(com.google.gson.JsonObject snapshot, Game current) {
        ActionReports reports = actions();
        if (reports == null || !snapshot.has("players")) {
            return;
        }
        java.util.Map<forge.game.player.Player, Integer> seats = seatsByPlayer(current);
        for (com.google.gson.JsonElement each : snapshot.getAsJsonArray("players")) {
            com.google.gson.JsonObject entry = each.getAsJsonObject();
            if (!entry.has("controlledBy") || !entry.has("seat")) {
                continue;
            }
            int seat = entry.get("seat").getAsInt();
            for (forge.game.player.Player player : current.getRegisteredPlayers()) {
                if (seats.getOrDefault(player, 0) != seat) {
                    continue;
                }
                if (reports.controlledForASearch(player)) {
                    entry.remove("controlledBy");
                    continue;
                }
                forge.game.card.Card source = reports.controlSource(player);
                if (source != null) {
                    entry.addProperty("controlledFrom", "card:" + source.getId());
                }
            }
        }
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
                lifeChanges.clear();
                // Spec 0103, item 4 -- a restarted game's libraries are new.
                knownTops = new KnownTops();
                forgetSeen();
                // Spec 0097, item 4 (owner) -- the other player is told, in a
                // report window with the card that did it: the board they
                // were looking at is gone, not rearranged. Whoever restarted
                // it knows (0086 A4's rule). No grey line.
                ActionReports reports = actions();
                if (reports != null) {
                    // Spec 0102, item 1 (owner, Decided 1) -- game 1's reports
                    // are cleared for every reader, so the RESTART window
                    // shows alone (they never gather into it).
                    reports.forgetAll();
                    reports.restarted(restarted.whoRestarted(), now);
                }
            }
        }
    }

    public void publishSnapshots() {
        Game current = game;
        if (current == null) {
            return;
        }
        // Spec 0124 -- the ante report waits for the game's first turn (the
        // opening hands kept), then goes to its deck's owner.
        ActionReports reports = actions();
        if (reports != null && current.getPhaseHandler().getTurn() > 0) {
            reports.releaseAnte();
        }
        settleSeen();
        long revision = gate.bumpStateVersion();
        // P11-D0 (test only): this round's marks; 0 while timing is off.
        long round0 = Timing.now();
        long seatsFrom = 0L;
        // B13: this round's damage, sent once, to every seat (damage is
        // public). The key is the round's, so a board plays it once.
        com.google.gson.JsonObject damage = null;
        String step = damageStep;
        if (step != null) {
            walkerHits(current);
        }
        synchronized (damageDealt) {
            // Spec 0080 -- prevented hits, once Forge has finished replacing
            // the damage (a replacement question can publish mid-way).
            if (!preventing.isEmpty() && !Survivors.replacingDamage(current)) {
                java.util.List<com.google.gson.JsonObject> all = Survivors.withPrevented(
                        new java.util.ArrayList<>(damageDealt), java.util.List.copyOf(preventing));
                damageDealt.clear();
                damageDealt.addAll(all);
                preventing.clear();
            }
            // Spec 0080 -- a creature dealt lethal damage that stays: indestructible.
            for (com.google.gson.JsonObject hit : damageDealt) {
                com.google.gson.JsonObject target = hit.getAsJsonObject("target");
                if (hit.get("amount").getAsInt() > 0 && target != null && target.has("object")) {
                    String id = target.get("object").getAsString();
                    try {
                        forge.game.card.Card card =
                                current.findById(Integer.parseInt(id.substring("card:".length())));
                        if (Survivors.heldLethal(card)) {
                            survived.add(new Survivors.Survived(card.getId(), "indestructible"));
                        }
                    } catch (RuntimeException e) {
                        // not a card Forge still has: nothing to tell
                    }
                }
            }
            if (!damageDealt.isEmpty()) {
                // Phase 10 A-13: a damage step's own damage says so, with who
                // fought whom and the life it gained; the step is then over
                // (a spell cast later in the step is a wave of its own).
                java.util.List<com.google.gson.JsonObject> gains;
                synchronized (lifeGained) {
                    gains = java.util.List.copyOf(lifeGained);
                }
                damage = CombatDamage.wave("damage:" + revision, damageDealt, step, stepFights, gains);
                damageDealt.clear();
                // Spec 0084, item 4 -- a fight or bite spell's damage: who
                // fought whom, in a combat step's shape, marked `fight`.
                synchronized (spellFights) {
                    if (step == null && spellFights.size() > 0) {
                        damage.addProperty("fight", true);
                        damage.add("fights", spellFights.deepCopy());
                    }
                }
                if (step != null) {
                    beginDamageStep(null);
                }
            }
        }
        // Spec 0077 -- this round's life and poison changes, told to everyone
        // (life is public), each with its kind; sources stripped per seat below.
        com.google.gson.JsonObject life = lifeChanges.flush("life:" + revision);
        // Phase 10 A-00: this round's moves, each seat its own view of them.
        java.util.List<Moves.Move> moved;
        synchronized (movesMade) {
            moved = java.util.List.copyOf(movesMade);
            movesMade.clear();
        }
        // Phase 10 A-10: what merged into what, from Forge's own state.
        moved = Moves.withInto(moved, mergedInto(current));
        // Spec 0080 -- a flicker (exiled and back in one go) is one move.
        moved = Moves.flickers(moved);
        com.google.gson.JsonArray phasedNow;
        synchronized (phases) {
            phasedNow = Survivors.phasedJson(phases);
            phases.clear();
        }
        com.google.gson.JsonArray survivedNow;
        synchronized (survived) {
            survivedNow = Survivors.survivedJson(survived);
            survived.clear();
        }
        // Spec 0101, item 2 -- entries that left without resolving, of those
        // a board already showed; then the stack this round's boards show.
        com.google.gson.JsonArray leftJson;
        synchronized (leftNow) {
            leftJson = StackLeft.json(leftNow, toldStack);
            leftNow.clear();
        }
        java.util.Set<Integer> stackShown = new java.util.HashSet<>();
        current.getStack().forEach(instance -> stackShown.add(instance.getId()));
        toldStack = stackShown;
        // Spec 0101, item 3 -- the creatures the game offers as blockers.
        com.google.gson.JsonArray blockerCandidates = CombatChoices.candidatesJson(current, attackersDeclared && !blocksDeclared);
        // Spec 0125, item 1 -- a lone block refused for menace since the last round: told once, to every board.
        com.google.gson.JsonArray blockRefused = BlockRefusals.drain(blockRefusedNow);
        sacrificing.clear();
        spending.clear();
        synchronized (spellFights) {
            while (spellFights.size() > 0) {
                spellFights.remove(0);
            }
        }
        // Spec 0084 -- spent moves, shuffles and crews, this round's.
        java.util.Set<Integer> spentMoves;
        synchronized (spentNow) {
            spentMoves = java.util.Set.copyOf(spentNow);
            spentNow.clear();
        }
        com.google.gson.JsonArray shuffles = new com.google.gson.JsonArray();
        synchronized (shuffledNow) {
            shuffledNow.forEach(shuffles::add);
            shuffledNow.clear();
        }
        com.google.gson.JsonArray crews = new com.google.gson.JsonArray();
        synchronized (crewedNow) {
            crewedNow.forEach(crews::add);
            crewedNow.clear();
        }
        // Spec 0075 (owner 2026-11-12): no graveyard line is told any more --
        // the report window explains what the other player did (ActionReports).
        // Spec 0064 -- this round's play log lines, each seat its own, sent
        // IN this round's snapshots so no line is ahead of the board (HID-005).
        PlayLog log = playLog;
        java.util.Map<Integer, com.google.gson.JsonArray> logLines =
                log == null ? java.util.Map.of() : log.flush(revision);
        // Every hand and library, by seat: no seat is sent a live id for a
        // card in one it cannot see (HiddenIds, 2026-11-08).
        java.util.Map<Integer, java.util.Map<String, java.util.List<Integer>>> hiddenZones =
                HiddenIds.zonesOf(current, seatsByPlayer(current));
        // REGISTERED players, not getPlayers(): Forge removes a player
        // who has lost, so the final board went to the winner alone
        // and showed the winner alone. Measured, P6-AP.
        for (Player player : current.getRegisteredPlayers()) {
            // The player's OWN seat, by its ORIGINAL lobby player.
            // getLobbyPlayer() is the CURRENT controller's: under
            // Mindslaver the controlled player was filed under the
            // master's seat, so the master got two snapshots per
            // round -- one built from the controlled player's view --
            // and the controlled player got none. Measured, P6-U.
            Integer seat = seatOf.get(player.getOriginalLobbyPlayer());
            if (seat == null) {
                continue;
            }
            long seat0 = Timing.now();
            if (seatsFrom == 0L) {
                seatsFrom = seat0;
            }
            com.google.gson.JsonObject snapshot =
                    ViewerSnapshot.of(
                            current,
                            player,
                            seatsByPlayer(current),
                            revision,
                            java.util.List.of(),
                            epoch.get(),
                            causes,
                            seen);
            long seatViewed = Timing.now();
            // Spec 0177 (Decision 39) -- attackers or blockers still being chosen: this seat's alone.
            hideDeclaring(current, snapshot, seat, blockRefused.size() > 0);
            if (damage != null) {
                snapshot.add("damage", damage.deepCopy());
            }
            if (life != null) {
                snapshot.add("life", life.deepCopy());
            }
            addHandCosts(snapshot, player);
            addControlSources(snapshot, current);
            // Spec 0103, item 4 -- the cards this player put on top of its own
            // library in its own order: in ITS snapshot alone (HID-001), never
            // the other seat's or the public view's.
            addKnownTop(snapshot, player, seat, seatsByPlayer(current));
            // Spec 0097, item 2 -- this seat's own turn is being passed for
            // it (nothing it can play): the act button says so, this turn only.
            // Spec 0105 -- the resting stack entry says so, the same on every board.
            rests.mark(snapshot);
            com.google.gson.JsonObject passing = stops().passingFor(seat, player, current);
            if (passing != null) {
                snapshot.add("passing", passing);
            }
            snapshot.add("rolls", rollsSoFar());
            snapshot.add("payments", payments.forViewer(seat));
            if (!moved.isEmpty()) {
                snapshot.add("moves", Moves.forViewer(moved, seat, spentMoves));
            }
            if (phasedNow.size() > 0) {
                snapshot.add("phased", phasedNow.deepCopy());
            }
            if (survivedNow.size() > 0) {
                snapshot.add("survived", survivedNow.deepCopy());
            }
            if (leftJson.size() > 0) {
                snapshot.add("left", leftJson.deepCopy());
            }
            if (blockerCandidates.size() > 0) {
                snapshot.add("blockerCandidates", blockerCandidates.deepCopy());
            }
            if (blockRefused.size() > 0) {
                snapshot.add("blockRefused", blockRefused.deepCopy());
            }
            // Spec 0084 -- public: a shuffle and a crew are seen by everyone.
            if (shuffles.size() > 0) {
                snapshot.add("shuffles", shuffles.deepCopy());
            }
            if (crews.size() > 0) {
                snapshot.add("crewed", crews.deepCopy());
            }
            com.google.gson.JsonArray lines = logLines.get(seat);
            if (lines != null && lines.size() > 0) {
                // Spec 0064 -- a card's id only while this board shows the card.
                PlayLog.keepShownIds(lines, PlayLog.cardIds(snapshot));
                snapshot.add("playLog", lines);
            }
            // The history sent with the board (moves, payments, rolls, the
            // play log...) keeps no id of a card now in a hand or a library
            // this seat cannot see: the name stays, the handle goes.
            // Spec 0103, items 1-2 -- a report card's link to the table, only
            // to a card this board shows; then nothing hidden, under any key.
            // Spec 0113, safety net 2 -- every sentence on the board, tidied.
            long seatAdded = Timing.now();
            tidyTexts(snapshot, namesToKeep());
            WireIds.linkHand(snapshot, handWires(current, seat));
            HiddenIds.keepTableLinks(snapshot);
            HiddenIds.strip(snapshot, HiddenIds.hiddenZones(hiddenZones, seat));
            // Spec 0245 -- last: every card by the number it goes by for this seat.
            wireIds.board(seat, snapshot);
            wireIds.shows(seat, openHands(current, seat));
            long seatHidden = Timing.now();
            try {
                snapshotSink.accept(seat, snapshot);
            } catch (RuntimeException e) {
                // A transport problem must not stop the game.
                System.err.println("proxic: snapshot not delivered: " + e);
            }
            seatMark(revision, seat, seat0, seatViewed, seatAdded, seatHidden);
        }
        // Spec 0067 -- the public play log (what every player may see, as
        // "Bob drew a card"): kept while nobody watches, so the first
        // spectator gets the game's log so far with the public view.
        com.google.gson.JsonArray publicLines = logLines.get(PUBLIC_SEAT);
        synchronized (publicBacklog) {
            if (publicLines != null) {
                publicLines.forEach(publicBacklog::addLast);
            }
            while (publicBacklog.size() > PUBLIC_LOG_KEPT) {
                publicBacklog.removeFirst();
            }
        }
        // Spec 0047 -- the public view, for spectators, as seat 0: built
        // with no viewer, so it holds only what every player can see.
        if (watched) {
            long public0 = Timing.now();
            com.google.gson.JsonObject everyone = ViewerSnapshot.of(
                    current, null, seatsByPlayer(current), revision, java.util.List.of(), epoch.get(), causes);
            long publicViewed = Timing.now();
            hideDeclaring(current, everyone, PUBLIC_SEAT, blockRefused.size() > 0);
            if (damage != null) {
                everyone.add("damage", damage.deepCopy());
            }
            if (life != null) {
                everyone.add("life", life.deepCopy());
            }
            addControlSources(everyone, current);
            rests.mark(everyone);
            everyone.add("rolls", rollsSoFar());
            everyone.add("payments", payments.forViewer(null));
            if (!moved.isEmpty()) {
                everyone.add("moves", Moves.forViewer(moved, null, spentMoves));
            }
            if (phasedNow.size() > 0) {
                everyone.add("phased", phasedNow.deepCopy());
            }
            if (survivedNow.size() > 0) {
                everyone.add("survived", survivedNow.deepCopy());
            }
            if (leftJson.size() > 0) {
                everyone.add("left", leftJson.deepCopy());
            }
            if (blockerCandidates.size() > 0) {
                everyone.add("blockerCandidates", blockerCandidates.deepCopy());
            }
            if (blockRefused.size() > 0) {
                everyone.add("blockRefused", blockRefused.deepCopy());
            }
            if (shuffles.size() > 0) {
                everyone.add("shuffles", shuffles.deepCopy());
            }
            if (crews.size() > 0) {
                everyone.add("crewed", crews.deepCopy());
            }
            com.google.gson.JsonArray lines = new com.google.gson.JsonArray();
            synchronized (publicBacklog) {
                publicBacklog.forEach(lines::add);
                publicBacklog.clear();
            }
            if (lines.size() > 0) {
                PlayLog.keepShownIds(lines, PlayLog.cardIds(everyone));
                everyone.add("playLog", lines);
            }
            long publicAdded = Timing.now();
            tidyTexts(everyone, namesToKeep());
            HiddenIds.keepTableLinks(everyone);
            HiddenIds.strip(everyone, HiddenIds.hiddenZones(hiddenZones, null));
            wireIds.board(PUBLIC_SEAT, everyone);
            long publicHidden = Timing.now();
            try {
                snapshotSink.accept(PUBLIC_SEAT, everyone);
            } catch (RuntimeException e) {
                System.err.println("proxic: public snapshot not delivered: " + e);
            }
            seatMark(revision, PUBLIC_SEAT, public0, publicViewed, publicAdded, publicHidden);
        }
        if (Timing.on()) {
            long end = Timing.now();
            Timing.markAt("pub", round0, "rev", revision,
                    "prep", (seatsFrom == 0L ? end : seatsFrom) - round0, "dur", end - round0);
        }
    }

    /**
     * P11-D0 (test only) -- one seat's board in a round, timed: Forge's
     * view for that viewer, the history added to it, the hidden ids and
     * texts removed (HID-001: on the worker, before it leaves), and the
     * frame written to the server.
     */
    private static void seatMark(long revision, int seat, long start, long viewed, long added, long hidden) {
        if (!Timing.on()) {
            return;
        }
        Timing.markAt("seat", start, "rev", revision, "seat", seat,
                "view", viewed - start, "extras", added - viewed, "hide", hidden - added,
                "send", Timing.now() - hidden);
    }

    /**
     * Spec 0058, item 2 -- each card in the viewer's OWN hand that costs
     * something other than printed right now carries `costNow` ("{1}{R}")
     * and `costWhy` ("Costs {1} less (Goblin Warchief)"), on every
     * snapshot, not only with "what will you play". Only the viewer's own
     * hand: it is already theirs to see (HID-001), and the spectator view
     * has no hand. Worked out only on the game thread, because Forge's
     * test-mode cost check briefly sets a card's cast-from zone; a
     * snapshot sent from elsewhere (a spectator joining) reuses the last.
     */
    private final java.util.Map<Integer, com.google.gson.JsonObject> handCosts =
            new java.util.concurrent.ConcurrentHashMap<>();

    private void addHandCosts(com.google.gson.JsonObject snapshot, Player player) {
        if (!snapshot.has("hand") || !snapshot.get("hand").isJsonArray()) {
            return;
        }
        boolean onGameThread = Thread.currentThread() == gameThread;
        java.util.Map<String, forge.game.card.Card> byId = new java.util.HashMap<>();
        for (forge.game.card.Card card : player.getCardsIn(forge.game.zone.ZoneType.Hand)) {
            byId.put("card:" + card.getId(), card);
        }
        for (com.google.gson.JsonElement element : snapshot.getAsJsonArray("hand")) {
            com.google.gson.JsonObject entry = element.getAsJsonObject();
            forge.game.card.Card card = entry.has("id") ? byId.get(entry.get("id").getAsString()) : null;
            if (card == null || !entry.has("manaCost")) {
                continue;
            }
            com.google.gson.JsonObject now;
            if (onGameThread) {
                now = CanPay.currentCost(card, player);
                if (now == null) {
                    handCosts.remove(card.getId());
                } else {
                    handCosts.put(card.getId(), now);
                }
            } else {
                now = handCosts.get(card.getId());
            }
            if (now != null) {
                entry.addProperty("costNow", now.get("cost").getAsString());
                entry.addProperty("costWhy", now.get("why").getAsString());
            }
        }
    }

    /** Forge player to Arena seat, rebuilt per snapshot round. */
    private java.util.Map<Player, Integer> seatsByPlayer(Game current) {
        java.util.Map<Player, Integer> map = new java.util.IdentityHashMap<>();
        for (Player player : current.getRegisteredPlayers()) {
            Integer seat = seatOf.get(player.getOriginalLobbyPlayer());
            if (seat != null) {
                map.put(player, seat);
            }
        }
        return map;
    }

    /**
     * The options of the searchable question outstanding, if any.
     *
     * Kept here rather than sent: naming a card offers ~30,000
     * names, and the player is shown only what they search for.
     */
    private volatile Searchable searchable;

    private record Searchable(long decisionId, int authorisedSeat,
                              java.util.List<String> ids, java.util.List<String> labels,
                              java.util.List<String> folded) {}

    /** What a search found: at most {@link #SEARCH_LIMIT}, and how many there were. */
    public record Found(java.util.LinkedHashMap<String, String> options, int total) {}

    public static final int SEARCH_LIMIT = 50;

    /**
     * Phase 9 W-12 (Amendment 16) -- a card name's mana cost and type line,
     * from Forge's card data, so a search result reads "Goblin Guide {R} ·
     * Creature — Goblin Scout". Null for a name Forge has no card for.
     */
    public static String[] cardFacts(String name) {
        forge.item.PaperCard paper = name == null ? null
                : forge.StaticData.instance().getCommonCards().getCard(name);
        if (paper == null) {
            return null;
        }
        forge.card.CardRules rules = paper.getRules();
        String cost = rules.getManaCost() == null || rules.getManaCost().isNoCost()
                ? null : rules.getManaCost().toString();
        String types = rules.getType() == null ? null : rules.getType().toString().replace(" - ", " \u2014 ");
        return new String[] {cost, types};
    }

    /**
     * Search the outstanding question's options — P6-AG.
     *
     * Null when there is nothing to search: no such question, or
     * the seat asking is not the one authorised to answer it. The
     * server checks both first; this is the gate's side of it, for
     * the same reason the gate re-checks every answer.
     *
     * Ranked as a person expects a card search to rank: the exact
     * name, then names that START with the text, then a word in
     * the name that starts with it, then anywhere. Case and accents
     * are ignored, so "mjolnir" finds Mjölnir and "oin" finds Óin.
     */
    public Found search(long decisionId, int seat, String query) {
        Searchable current = searchable;
        DecisionGate.Pending pending = gate.pending();
        if (current == null || pending == null
                || current.decisionId() != decisionId || pending.decisionId() != decisionId
                || current.authorisedSeat() != seat) {
            return null;
        }
        String needle = fold(query == null ? "" : query.trim());
        java.util.LinkedHashMap<String, String> found = new java.util.LinkedHashMap<>();
        if (needle.isEmpty()) {
            return new Found(found, 0);
        }
        java.util.List<java.util.List<Integer>> tiers = new java.util.ArrayList<>();
        for (int i = 0; i < 4; i++) {
            tiers.add(new java.util.ArrayList<>());
        }
        for (int i = 0; i < current.folded().size(); i++) {
            String name = current.folded().get(i);
            int at = name.indexOf(needle);
            if (at < 0) {
                continue;
            }
            int tier = name.equals(needle) ? 0
                    : at == 0 ? 1
                    : !Character.isLetterOrDigit(name.charAt(at - 1)) ? 2
                    : 3;
            tiers.get(tier).add(i);
        }
        int total = 0;
        for (java.util.List<Integer> tier : tiers) {
            total += tier.size();
            for (int i : tier) {
                if (found.size() < SEARCH_LIMIT) {
                    found.put(current.ids().get(i), current.labels().get(i));
                }
            }
        }
        return new Found(found, total);
    }

    /** Lower case, accents removed: what a search compares. */
    static String fold(String text) {
        return java.text.Normalizer.normalize(text, java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase(java.util.Locale.ROOT);
    }

    /** B8: the options of the question about to be asked that Forge says
     *  cannot be paid now. Set on the game thread just before the ask,
     *  read by the publisher on the same thread, cleared after. */
    private volatile java.util.Set<String> unpayable = java.util.Set.of();

    public void offerUnpayable(java.util.Set<String> ids) {
        unpayable = ids;
    }

    public boolean payable(String actionId) {
        return !unpayable.contains(actionId);
    }

    /** Owner 2026-10-21 — what each offered spell costs right now, as Forge works it out. */
    private volatile java.util.Map<String, String> costs = java.util.Map.of();

    public void offerCosts(java.util.Map<String, String> byId) {
        costs = byId;
    }

    public String costOf(String actionId) {
        return costs.get(actionId);
    }

    /** Spec 0057, item 5 -- what each option of a play-or-discard card does with it. Same lifetime. */
    private volatile java.util.Map<String, com.google.gson.JsonObject> uses = java.util.Map.of();

    public void offerUses(java.util.Map<String, com.google.gson.JsonObject> byId) {
        uses = byId;
    }

    public com.google.gson.JsonObject useOf(String actionId) {
        return uses.get(actionId);
    }

    /**
     * Spec 0057, item 7 -- a reveal about to be made as a COST: the cards the
     * payer chose, who pays, and for what. Forge shows them to the other
     * players right after (CostReveal), and their controllers word that
     * reveal from this. Cleared with the next question.
     */
    public record CostReveal(java.util.Set<Integer> cards, Player payer, forge.game.spellability.SpellAbility ability) {}

    private volatile CostReveal costReveal;

    public void payingByReveal(Iterable<forge.game.card.Card> cards, Player payer,
            forge.game.spellability.SpellAbility ability) {
        java.util.Set<Integer> ids = new java.util.HashSet<>();
        cards.forEach(card -> ids.add(card.getId()));
        costReveal = ids.isEmpty() ? null : new CostReveal(ids, payer, ability);
    }

    /** The cost reveal these cards are, or null. */
    public CostReveal costRevealOf(java.util.Collection<Integer> cardIds) {
        CostReveal now = costReveal;
        return now != null && !cardIds.isEmpty() && now.cards().containsAll(cardIds) ? now : null;
    }

    /** B7, owner 2026-10-21 -- why each of the player's cards that is NOT
     *  offered cannot act now, by object id ("card:N"). Same lifetime as
     *  the two above: set before the ask, cleared after it is published. */
    private volatile java.util.Map<String, String> unavailable = java.util.Map.of();

    /**
     * Spec 0183 -- the permanents tapped for convoke, improvise or waterbend
     * ([how]) for [paidFor], so its mana payment can say why they can't be
     * taken back there (Forge taps them before the mana is asked).
     */
    private volatile Object convokedFor = null;
    private volatile java.util.Map<Integer, String> convoked = java.util.Map.of();

    public void noteConvoked(Object paidFor, String how, java.util.Collection<forge.game.card.Card> cards) {
        java.util.Map<Integer, String> ids = new java.util.HashMap<>();
        cards.forEach(card -> ids.put(card.getId(), how));
        convoked = ids;
        convokedFor = paidFor;
    }

    /** Spec 0183 -- card id to "convoke" / "improvise" / "waterbend", for [paidFor] only. */
    public java.util.Map<Integer, String> convoked(Object paidFor) {
        return paidFor != null && paidFor == convokedFor ? convoked : java.util.Map.of();
    }

    public void offerUnavailable(java.util.Map<String, String> byObject) {
        unavailable = byObject;
    }

    public java.util.Map<String, String> unavailable() {
        return unavailable;
    }

    /** Phase 9 W-16 -- each permanent's abilities NOT offered now, by
     *  object id: [label, why] pairs. Same lifetime as unavailable. */
    private volatile java.util.Map<String, java.util.List<String[]>> notNow = java.util.Map.of();

    public void offerNotNow(java.util.Map<String, java.util.List<String[]>> byObject) {
        notNow = byObject;
    }

    public java.util.Map<String, java.util.List<String[]>> notNow() {
        return notNow;
    }

    /**
     * Spec 0097, items 5 and 6 -- why the game refused the answer just
     * given (an attack or a block a rule forbids, a name the card won't
     * accept): said once, on the question asked again, where the player
     * acted (the combat button's note, the naming window). Never a notice.
     */
    private final java.util.Map<Integer, String> refused = new java.util.concurrent.ConcurrentHashMap<>();

    public void offerRefused(int seat, String words) {
        refused.put(seat, words);
    }

    /** Spec 0125, item 1 -- lone blocks refused for menace, for every board of the next round. */
    private final java.util.List<BlockRefusals.Refused> blockRefusedNow = new java.util.ArrayList<>();

    public void offerBlockRefused(BlockRefusals.Refused refusal) {
        synchronized (blockRefusedNow) {
            blockRefusedNow.add(refusal);
        }
    }

    /** Spec 0097 -- the refusal for [seat]'s question being sent now, once; null when none. */
    public String takeRefused(int seat) {
        return refused.remove(seat);
    }

    /**
     * Spec 0113, safety net 2 -- the game's card names the cleanup must not
     * touch: only those with a bracket or a spaced hyphen in them ("Hazmat
     * Suit (Used)"), read from Forge's cards. Empty before the game starts.
     */
    public java.util.Set<String> namesToKeep() {
        Game g = game;
        if (g == null) {
            return java.util.Set.of();
        }
        forge.game.card.CardCollectionView cards = g.getCardsInGame();
        Object[] cached = keptNames;
        if (cached != null && cached[0] == g && (Integer) cached[1] == cards.size()) {
            @SuppressWarnings("unchecked")
            java.util.Set<String> same = (java.util.Set<String>) cached[2];
            return same;
        }
        java.util.Set<String> keep = new java.util.HashSet<>();
        for (forge.game.card.Card c : cards) {
            String n = c.getName();
            if (n != null && (n.contains("(") || n.contains(" - "))) {
                keep.add(n);
            }
        }
        keptNames = new Object[] {g, cards.size(), keep};
        return keep;
    }

    /** {game, how many cards it had, the names kept}: read again when the game grows. */
    private volatile Object[] keptNames;

    /**
     * Spec 0113, safety net 2 -- the cleanup run on every player-visible
     * sentence a board carries that the worker built from Forge's words: the
     * report window ({@code action}: its sentence, each gathered one's, a
     * card's "in Bob's hand"), the reveal tray ({@code reveal}: title,
     * sentence, why), the stack's and the copies' words ({@code description},
     * {@code why}), the play log's words (its text pieces, their edge spaces
     * kept), the notices, the act button's {@code passing} reason, the moves'
     * and the left stack's {@code why}, the players' command list and a hand
     * card's {@code costWhy}. Never a card's own fields (name, types, printed
     * text): those are not walked.
     */
    public static void tidyTexts(com.google.gson.JsonObject snapshot, java.util.Collection<String> names) {
        java.util.function.Consumer<com.google.gson.JsonObject> said = o -> tidyField(o, names, "said", "title", "why");
        com.google.gson.JsonObject action = object(snapshot, "action");
        if (action != null) {
            said.accept(action);
            each(action.get("gathered"), said);
            each(action.get("cards"), card -> tidyField(card, names, "toSaid"));
            each(action.get("gathered"), one -> each(one.get("cards"), card -> tidyField(card, names, "toSaid")));
        }
        com.google.gson.JsonObject reveal = object(snapshot, "reveal");
        if (reveal != null) {
            said.accept(reveal);
        }
        for (String list : new String[] {"stack", "copying"}) {
            each(snapshot.get(list), entry -> tidyField(entry, names, "description", "why"));
        }
        each(snapshot.get("moves"), entry -> tidyField(entry, names, "why"));
        each(snapshot.get("left"), entry -> tidyField(entry, names, "why"));
        each(snapshot.get("hand"), card -> tidyField(card, names, "costWhy"));
        com.google.gson.JsonObject passing = object(snapshot, "passing");
        if (passing != null) {
            tidyField(passing, names, "why");
        }
        tidyStrings(snapshot.get("notices"), names, false);
        each(snapshot.get("players"), p -> tidyStrings(p.get("command"), names, false));
        each(snapshot.get("playLog"), line -> tidyStrings(line.get("parts"), names, true));
    }

    /**
     * Spec 0113, safety net 2 -- a question's {@code about} (what backing out
     * undoes): its effect, "then", pay and act words, tidied. A copy: the
     * subject itself is left as it was. Null stays null.
     */
    public com.google.gson.JsonObject tidyAbout(com.google.gson.JsonObject about) {
        if (about == null) {
            return null;
        }
        com.google.gson.JsonObject copy = about.deepCopy();
        tidyField(copy, namesToKeep(), "effect", "then", "pay", "act", "from", "title", "line");
        return copy;
    }

    private static com.google.gson.JsonObject object(com.google.gson.JsonObject in, String key) {
        com.google.gson.JsonElement e = in == null ? null : in.get(key);
        return e != null && e.isJsonObject() ? e.getAsJsonObject() : null;
    }

    private static void each(com.google.gson.JsonElement list,
            java.util.function.Consumer<com.google.gson.JsonObject> does) {
        if (list != null && list.isJsonArray()) {
            for (com.google.gson.JsonElement e : list.getAsJsonArray()) {
                if (e.isJsonObject()) {
                    does.accept(e.getAsJsonObject());
                }
            }
        }
    }

    private static void tidyField(com.google.gson.JsonObject o, java.util.Collection<String> names, String... keys) {
        for (String key : keys) {
            com.google.gson.JsonElement e = o.get(key);
            if (e != null && e.isJsonPrimitive() && e.getAsJsonPrimitive().isString()) {
                o.addProperty(key, PlainWords.tidy(e.getAsString(), names));
            }
        }
    }

    /** Each string in [list] tidied; a play-log piece ([piece]) keeps the spaces it is joined by. */
    private static void tidyStrings(com.google.gson.JsonElement list, java.util.Collection<String> names,
            boolean piece) {
        if (list == null || !list.isJsonArray()) {
            return;
        }
        com.google.gson.JsonArray a = list.getAsJsonArray();
        for (int i = 0; i < a.size(); i++) {
            com.google.gson.JsonElement e = a.get(i);
            if (e.isJsonPrimitive() && e.getAsJsonPrimitive().isString()) {
                a.set(i, new com.google.gson.JsonPrimitive(piece ? tidyPiece(e.getAsString(), names)
                        : PlainWords.tidy(e.getAsString(), names)));
            }
        }
    }

    /** " drew " stays " drew ": tidied inside, its edge spaces (one each) kept. */
    static String tidyPiece(String text, java.util.Collection<String> names) {
        if (text == null || text.isBlank()) {
            return text;
        }
        String inner = PlainWords.tidy(text, names);
        boolean lead = Character.isWhitespace(text.charAt(0));
        boolean trail = Character.isWhitespace(text.charAt(text.length() - 1));
        return (lead ? " " : "") + inner + (trail ? " " : "");
    }

    /** {@link PlainWords#tidy} with this game's card names kept whole. */
    public String tidy(String text) {
        return PlainWords.tidy(text, namesToKeep());
    }

    /** Phase 9 Amendment 13 (items 8, 9) -- the mana still due, "{1}{R}", for
     *  the payment question it was set for; null otherwise. */
    private volatile String owing;

    public void offerOwing(String symbols) {
        owing = symbols;
    }

    public String owing() {
        return owing;
    }

    /**
     * Owner 2026-10-22 -- what a question that can be backed out of is
     * ABOUT: the spell or ability being cast, paid for or targeted, so the
     * page's Cancel says what backing out undoes ("Cancel Lightning Bolt --
     * back to your hand"). The asking player's own spell, sent to that
     * player only. Same lifetime as the three above.
     */
    private volatile com.google.gson.JsonObject subject = null;

    /**
     * Spec 0173 (Decision 35) -- the subject's ability (its root), to tell
     * whether the question belongs to the stack entry that is resolving.
     * Same lifetime as [subject].
     */
    private volatile forge.game.spellability.SpellAbility subjectAbility = null;

    public void offerSubject(forge.game.spellability.SpellAbility sa) {
        offerSubject(sa, null);
    }

    /**
     * Spec 0172 (Phase 12 Standard 3, proposal 3d rule 2) -- the role of a
     * yes/no question's option, from the worker's own option ids
     * (MatchController#askYesNo, MatchCostDecision's "Pay the cost"): "yes",
     * "no", or null for any other option.
     */
    public static String roleOf(String optionId) {
        if ("confirm:yes".equals(optionId)) {
            return "yes";
        }
        if ("confirm:no".equals(optionId)) {
            return "no";
        }
        return null;
    }

    /**
     * The same, for a question about ANOTHER player's card (an Edict asks
     * its target): named as [viewer] may know it, so a face-down source
     * stays "Face-down" (P6-I). Null: the asker's own card, its real name.
     */
    public void offerSubject(forge.game.spellability.SpellAbility sa, forge.game.player.PlayerView viewer) {
        if (sa == null || sa.getHostCard() == null) {
            subject = null;
            subjectAbility = null;
            return;
        }
        forge.game.card.Card card = sa.getHostCard();
        com.google.gson.JsonObject about = new com.google.gson.JsonObject();
        about.addProperty("name", viewer == null && !ViewerSnapshot.effectPiece(card)
                ? card.getName() : ViewerSnapshot.nameFor(card, viewer));
        // Spec 0172 (Decision 31) -- by the root ability: a modal spell's chosen
        // mode (Abrade) and a spell's second part (Arc Trail's "another
        // target") are the spell's, so their windows sit short beside its big
        // card and Cancel says "Cancel Abrade", not "The ability is not used".
        forge.game.spellability.SpellAbility root = sa.getRootAbility() == null ? sa : sa.getRootAbility();
        about.addProperty("kind", root.isSpell() ? "spell" : root.isTrigger() ? "trigger" : "ability");
        // Spec 0172 (Decision 31) -- an equip (or fortify) ability by its
        // keyword, so its window's title is "Equip Bonesplitter", never its
        // sentence twice (Forge's own fact: SpellAbility#isEquip).
        if (sa.isEquip()) {
            about.addProperty("keyword", "Equip");
        } else if (sa.isKeyword(forge.game.keyword.Keyword.FORTIFY)) {
            about.addProperty("keyword", "Fortify");
        } else if (sa.isForetelling()) {
            // Spec 0258 item 19 (Decision 125) -- foretelling is a special
            // action, not an ability: "Foretell" on its card and its Cancel.
            about.addProperty("keyword", "Foretell");
        }
        // Spec 0057, item 6 -- WHICH card, so the window can sit by it: a
        // card on the battlefield (public), or the asker's own in hand.
        forge.game.zone.ZoneType zone = card.getZone() == null ? null : card.getZone().getZoneType();
        if (zone == forge.game.zone.ZoneType.Battlefield
                || (viewer == null && zone == forge.game.zone.ZoneType.Hand)) {
            about.addProperty("card", "card:" + card.getId());
        } else if (viewer == null && castFromHand(game, card, zone)) {
            // Spec 0173 (Decision 35) -- a spell from the asker's hand, moved
            // to the stack zone but not yet an entry (Abrade's "Choose one"):
            // the asker's page still draws it in the hand, lifted, until the
            // casting card arrives. The asker's own card only.
            about.addProperty("card", "card:" + card.getId());
        }
        // Spec 0173 (Decision 39) -- what EVERYONE can see the question is
        // about, for the other players' waiting line and ring: a face-up card
        // on the battlefield, or the spell being cast (in the stack zone, not
        // yet on the stack). Never a card in a hand, never a face-down card.
        String seen = seenSubject(game, card, zone);
        if (seen != null) {
            about.addProperty("seen", seen);
        }
        if (sa.isSpell()) {
            forge.game.zone.Zone from = card.getCastFrom();
            about.addProperty("from", from == null
                    ? "hand" : from.getZoneType().name().toLowerCase(java.util.Locale.ROOT));
        }
        refundFacts(about, root, viewer);
        String[] cost = costWords;
        if (cost != null) {
            about.addProperty("title", cost[0]);
            about.addProperty("line", cost[1]);
        }
        subject = about;
        subjectAbility = root;
    }

    /** Spec 0243 (Decision 106, S7 A) -- while a vote is asked: the voting ability, and the seat whose vote it is. */
    private forge.game.spellability.SpellAbility voteFor = null;
    private int voteSeat = 0;
    private forge.game.player.PlayerView voteViewer = null;

    public void voteOf(forge.game.spellability.SpellAbility sa, int seat, forge.game.player.PlayerView viewer) {
        voteViewer = viewer;
        voteFor = sa == null || sa.getHostCard() == null ? null : sa;
        voteSeat = seat;
    }

    /**
     * Spec 0243 (Decision 106, S3 C) -- the cost about to be paid: its asker,
     * handed from getCostDecisionMaker to orderCosts, the one call Forge makes
     * between the two (CostPayment#payCost). [next] null takes it.
     */
    private OneMove costMove = null;

    public OneMove costMove(OneMove next) {
        OneMove before = costMove;
        costMove = next;
        return next == null ? before : next;
    }

    /**
     * Spec 0243 -- while one choice of a cost with several parts is asked: the
     * question naming the whole cost ("Pay 1 life and sacrifice which
     * creature?") and its line. To the asking seat only, with the question.
     */
    private volatile String[] costWords = null;
    private volatile forge.game.spellability.SpellAbility costWordsFor = null;

    public void costWords(String[] titleAndLine, forge.game.spellability.SpellAbility paidFor) {
        costWords = titleAndLine;
        costWordsFor = paidFor;
    }

    /**
     * Spec 0243 -- the permanents the cost being paid will tap: its own {T},
     * and those picked to be tapped. They can't make mana for it (CR 601.2h: a
     * tapped permanent can't be tapped to pay). Set as the mana of a cost is
     * asked for, and read once by that payment.
     */
    private java.util.Set<forge.game.card.Card> tappedByCost = java.util.Set.of();

    public void tappedByCost(java.util.Set<forge.game.card.Card> cards) {
        tappedByCost = java.util.Set.copyOf(cards);
    }

    public java.util.Set<forge.game.card.Card> takeTappedByCost() {
        java.util.Set<forge.game.card.Card> cards = tappedByCost;
        tappedByCost = java.util.Set.of();
        return cards;
    }

    /**
     * Spec 0177 (Decision 39) -- [seat] is choosing attackers ([blocks]
     * false) or blockers: until [declared], every other board is drawn as
     * if none were chosen yet (PrivateCombat).
     */
    public void declaring(int seat, boolean blocks) {
        declaring = new PrivateCombat.Declaring(seat, blocks);
    }

    /** Spec 0177 -- the declaration is done (accepted, or the question ended): everyone sees it. */
    public void declared() {
        declaring = null;
    }

    /**
     * Spec 0177 -- [snapshot], for [seat], without the attackers or blockers
     * another seat is still choosing. [refused]: the declaration was sent and
     * the game refused it (menace's lone blocker): it was sent, so every seat
     * sees what was refused (spec 0125's refusal names it).
     */
    private void hideDeclaring(Game current, com.google.gson.JsonObject snapshot, int seat, boolean refused) {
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
     * Spec 0176 (Standard 4 item 3: Cancel "saying what comes back", Gate 6
     * I-6) -- what backing out gives back, from the mana already paid for
     * [root] (Forge's ManaRefundService: an ability it can undo untaps its
     * card and takes its mana back; one it can't, a Treasure sacrificed or a
     * pain land's damage, keeps its card as it is and its mana floats in the
     * pool). "untap": some lands (or other cards) untap; "kept": the cards
     * whose mana can't be undone, one name per line. Only for the asker's
     * own question ([viewer] null): what they paid with is theirs.
     */
    public static void refundFacts(com.google.gson.JsonObject about,
            forge.game.spellability.SpellAbility root, forge.game.player.PlayerView viewer) {
        if (viewer != null || root == null) {
            return;
        }
        boolean untap = false;
        java.util.List<String> kept = new java.util.ArrayList<>();
        for (forge.game.spellability.SpellAbility paid : root.getPayingManaAbilities()) {
            forge.game.card.Card from = paid.getHostCard();
            if (paid.isUndoable()) {
                untap = true;
            } else if (from != null) {
                String name = ViewerSnapshot.effectPiece(from) ? ViewerSnapshot.nameFor(from, null) : from.getName();
                if (!kept.contains(name)) {
                    kept.add(name);
                }
            }
        }
        if (untap) {
            about.addProperty("untap", "true");
        }
        if (!kept.isEmpty()) {
            about.addProperty("kept", String.join("\n", kept));
        }
    }

    /**
     * Spec 0180 (Decision 55) -- this question's "no" cancels the cast (a
     * spell's first "Choose one"): `cancel` "cast". Asked before anything is
     * paid, so it says nothing was: a payment backed out of earlier leaves
     * its mana abilities on the ability until the next payment starts
     * (PlaySpellAbility.playAbility clears them after the modes). And it
     * goes back where it was.
     */
    public void subjectBacksOutOfCast(forge.game.card.Card card) {
        backsOutOfCast(subject, card);
    }

    /** Spec 0180 -- [subjectBacksOutOfCast]'s facts on [about] (null: nothing asked about). */
    public static void backsOutOfCast(com.google.gson.JsonObject about, forge.game.card.Card card) {
        if (about != null) {
            about.remove("untap");
            about.remove("kept");
            about.addProperty("cancel", "cast");
            // Where it goes back to: the zone it is cast from, where it still
            // is (Forge sets "cast from" only when the card moves, after).
            forge.game.zone.Zone zone = card == null ? null : card.getZone();
            if (zone != null && zone.getZoneType() != forge.game.zone.ZoneType.Stack) {
                about.addProperty("from", zone.getZoneType().name().toLowerCase(java.util.Locale.ROOT));
            }
        }
    }

    /** Spec 0176 -- one more fact on the subject of the question being asked (MatchController#subjectStops). */
    public void subjectSays(String key, String value) {
        com.google.gson.JsonObject now = subject;
        if (now != null) {
            now.addProperty(key, value);
        }
    }

    /**
     * Spec 0173 (Decision 39) -- "card:N" for a face-up card on the
     * battlefield, "casting" for the face-up spell being cast; null for
     * anything a player other than its controller may not see.
     */
    public static String seenSubject(Game g, forge.game.card.Card card, forge.game.zone.ZoneType zone) {
        if (card == null || card.isFaceDown()) {
            return null;
        }
        if (zone == forge.game.zone.ZoneType.Battlefield) {
            return "card:" + card.getId();
        }
        if (zone == forge.game.zone.ZoneType.Stack && g != null) {
            return notOnStack(g, card) ? "casting" : null;
        }
        return null;
    }

    /**
     * Spec 0173 (Decision 35) -- a spell being cast from its controller's
     * hand: in the stack zone, cast from the hand, not yet on the stack.
     */
    static boolean castFromHand(Game g, forge.game.card.Card card, forge.game.zone.ZoneType zone) {
        if (card == null || zone != forge.game.zone.ZoneType.Stack) {
            return false;
        }
        forge.game.zone.Zone from = card.getCastFrom();
        // No zone recorded: the hand, as the `from` word reads it.
        if (from != null && from.getZoneType() != forge.game.zone.ZoneType.Hand) {
            return false;
        }
        return notOnStack(g, card);
    }

    private static boolean notOnStack(Game g, forge.game.card.Card card) {
        if (g == null) {
            return true;
        }
        for (forge.game.spellability.SpellAbilityStackInstance each : g.getStack()) {
            if (card.equals(each.getSourceCard())) {
                return false;
            }
        }
        return true;
    }

    /**
     * Spec 0173 (Decision 35) -- the stack entry ("stack:N") the question
     * belongs to while it resolves: the top of a resolving stack, when the
     * question names no subject or its subject is that entry (the same
     * ability, or the same card's). Null otherwise. Public: the entry is on
     * the stack for everyone.
     */
    public String resolving() {
        return resolvingOf(game, subject != null, subjectAbility);
    }

    /** {@link #resolving()} for a game: `named` -- the question has a subject, `mine` its root ability. */
    static String resolvingOf(Game g, boolean named, forge.game.spellability.SpellAbility mine) {
        if (g == null || !g.getStack().isResolving()) {
            return null;
        }
        forge.game.spellability.SpellAbilityStackInstance top = g.getStack().peek();
        if (top == null) {
            return null;
        }
        if (named) {
            forge.game.spellability.SpellAbility theirs = top.getSpellAbility();
            if (mine == null || theirs == null) {
                return null;
            }
            forge.game.spellability.SpellAbility root =
                    theirs.getRootAbility() == null ? theirs : theirs.getRootAbility();
            boolean same = root == mine
                    || (mine.getHostCard() != null && mine.getHostCard().equals(top.getSourceCard()));
            if (!same) {
                return null;
            }
        }
        return "stack:" + top.getId();
    }

    public void offerSubject(forge.game.card.Card card) {
        subjectAbility = null;
        if (card == null) {
            subject = null;
            return;
        }
        com.google.gson.JsonObject about = new com.google.gson.JsonObject();
        about.addProperty("name", card.getName());
        about.addProperty("kind", "card");
        // Spec 0057, item 6 -- the card the player is playing (getAbilityToPlay):
        // their own, on the battlefield or in their hand.
        forge.game.zone.ZoneType zone = card.getZone() == null ? null : card.getZone().getZoneType();
        if (zone == forge.game.zone.ZoneType.Battlefield || zone == forge.game.zone.ZoneType.Hand) {
            about.addProperty("card", "card:" + card.getId());
        }
        // Spec 0173 (Decision 39) -- a face-up battlefield card is seen by all.
        String seen = zone == forge.game.zone.ZoneType.Battlefield ? seenSubject(game, card, zone) : null;
        if (seen != null) {
            about.addProperty("seen", seen);
        }
        subject = about;
    }

    /**
     * Spec 0203 (Decisions 72 and 73) -- a payment Forge asks for on an
     * ability that does not say what it is for: an attack or block tax (an
     * empty ability hosted by the creature) or an "unless" paid for another
     * player's spell. While [sa] is paid, its question's subject is dressed
     * with [facts]: replaced whole for a tax ([replaces]: the tax's sources,
     * pointing at the creature), added to for an "unless". Set for the
     * length of the payment by MatchController; null ends it.
     */
    private volatile forge.game.spellability.SpellAbility dressedFor = null;
    private volatile com.google.gson.JsonObject dress = null;
    private volatile boolean dressReplaces = false;

    private volatile forge.game.player.Player dressPayer = null;

    public void payingAbout(forge.game.spellability.SpellAbility sa, com.google.gson.JsonObject facts, boolean replaces) {
        payingAbout(sa, facts, replaces, null);
    }

    /**
     * As above, [payer] the player paying an "unless": what backing out
     * gives back is only what they tapped -- the asking spell's own mana
     * (its caster's lands, on the same ability) is not theirs to untap.
     */
    public void payingAbout(forge.game.spellability.SpellAbility sa, com.google.gson.JsonObject facts, boolean replaces,
            forge.game.player.Player payer) {
        dressedFor = facts == null ? null : sa;
        dress = sa == null ? null : facts;
        dressReplaces = replaces;
        dressPayer = facts == null ? null : payer;
    }

    /** Spec 0203 -- [paidFor]'s payment is a tax (its payments say `kind` "tax"). */
    boolean payingTax(forge.game.spellability.SpellAbility paidFor) {
        return paidFor != null && paidFor == dressedFor && dress != null && dressReplaces;
    }

    /** Spec 0203 -- dress the subject of [paidFor]'s payment question. Set after offerSubject and offerPurpose. */
    public void dressPayment(forge.game.spellability.SpellAbility paidFor) {
        com.google.gson.JsonObject facts = dress;
        if (facts == null || paidFor == null || paidFor != dressedFor) {
            return;
        }
        com.google.gson.JsonObject now = subject;
        if (dressReplaces || now == null) {
            com.google.gson.JsonObject about = facts.deepCopy();
            // What backing out gives back stays the payment's own (spec 0176).
            if (now != null) {
                for (String key : new String[] {"untap", "kept"}) {
                    if (now.has(key)) {
                        about.add(key, now.get(key).deepCopy());
                    }
                }
            }
            subject = about;
            subjectAbility = null;
            return;
        }
        for (java.util.Map.Entry<String, com.google.gson.JsonElement> e : facts.entrySet()) {
            now.add(e.getKey(), e.getValue().deepCopy());
        }
        forge.game.player.Player payer = dressPayer;
        if (payer != null) {
            now.remove("untap");
            now.remove("kept");
            boolean untap = false;
            java.util.List<String> kept = new java.util.ArrayList<>();
            for (forge.game.spellability.SpellAbility paid : paidFor.getRootAbility().getPayingManaAbilities()) {
                if (paid.getActivatingPlayer() != payer) {
                    continue;
                }
                forge.game.card.Card from = paid.getHostCard();
                if (paid.isUndoable()) {
                    untap = true;
                } else if (from != null && !kept.contains(from.getName())) {
                    kept.add(from.getName());
                }
            }
            if (untap) {
                now.addProperty("untap", "true");
            }
            if (!kept.isEmpty()) {
                now.addProperty("kept", String.join("\n", kept));
            }
        }
    }

    /**
     * Spec 0061, item 5 -- what the mana for an ability is for: the window
     * says "Pay {R} " + `pay` ("to cycle Forgotten Cave"), and `then`
     * under it. Set after offerSubject.
     */
    public void offerPurpose(String pay, String then) {
        com.google.gson.JsonObject about = subject;
        if (about == null || pay == null) {
            return;
        }
        about.addProperty("pay", pay);
        if (then != null && !then.isBlank()) {
            about.addProperty("then", then);
        }
    }

    /**
     * Spec 0057, item 3 -- a cost the player chooses to pay: the button's
     * word ("Sacrifice") and what the ability does, for the window's line.
     * Set after offerSubject.
     */
    public void offerCostChoice(String act, String effect) {
        com.google.gson.JsonObject about = subject;
        if (about == null) {
            return;
        }
        about.addProperty("act", act);
        if (effect != null && !effect.isBlank()) {
            about.addProperty("effect", effect);
        }
    }

    /**
     * Spec 0172 (Decision 31) -- what an optional trigger does, in the card's
     * own words, for its yes/no window. Set after offerSubject; empty is nothing.
     */
    public void offerEffect(String effect) {
        com.google.gson.JsonObject about = subject;
        if (about == null || effect == null || effect.isBlank()) {
            return;
        }
        about.addProperty("effect", effect);
    }

    /**
     * Phase 9 W-06 -- the question's subject is copy [number] of [total]
     * copies of one trigger going on the stack together, so the page can
     * offer one answer for them all. Set after offerSubject.
     */
    public void offerCopies(int number, int total) {
        com.google.gson.JsonObject about = subject;
        if (about == null) {
            return;
        }
        about.addProperty("copy", String.valueOf(number));
        about.addProperty("copies", String.valueOf(total));
    }

    /**
     * Spec 0070 -- a cost paid card by card: what it does to the cards
     * picked so far, and which they are (CostPicks.picking). With the
     * question, to the asking seat only. Set after offerSubject; cleared
     * per question, as the facts above.
     */
    private volatile com.google.gson.JsonObject picking = null;

    public void offerPicking(com.google.gson.JsonObject picks) {
        picking = picks;
    }

    public com.google.gson.JsonObject picking() {
        return picking;
    }

    public com.google.gson.JsonObject subject() {
        return subject;
    }

    /** Spec 0005 -- this priority question is a response window. Cleared per question. */
    private volatile boolean responseWindow = false;

    public void offerResponseWindow(boolean window) {
        responseWindow = window;
    }

    public boolean responseWindow() {
        return responseWindow;
    }

    /**
     * Spec 0001 D3 -- the cards a question is about that no zone shows
     * this player: a scry's or a surveil's top cards, as pictures. Each is
     * described exactly as a snapshot would describe it to [viewer], so a
     * card Forge has not let them look at goes out nameless (HID). Only
     * on the decision, which goes to the asking seat alone.
     *
     * Unlike the facts above, NOT cleared per question: a surveil asks
     * several in a row about the same cards, so whoever sets it clears it
     * ([#stopLooking]), in a finally.
     */
    private volatile com.google.gson.JsonArray looking = null;

    public void lookingAt(Iterable<forge.game.card.Card> cards, forge.game.player.PlayerView viewer) {
        Game current = game;
        if (current == null) {
            return;
        }
        java.util.Map<Player, Integer> seats = seatsByPlayer(current);
        com.google.gson.JsonArray out = new com.google.gson.JsonArray();
        cards.forEach(card -> out.add(ViewerSnapshot.describeFor(card, viewer, seats)));
        looking = out;
    }

    /**
     * Spec 0112 -- an "each player" sacrifice's facts (SacrificeTurns#facts):
     * `nextSeats` for the server only, `earlier` with the question to the
     * asked seat. Set for all of one player's picks and cleared after them
     * (in a finally), as `looking` is, not per question.
     */
    private volatile com.google.gson.JsonObject sacrificeTurns = null;

    public void offerSacrificeTurns(com.google.gson.JsonObject facts) {
        sacrificeTurns = facts;
    }

    public com.google.gson.JsonObject sacrificeTurns() {
        return sacrificeTurns;
    }

    public void stopLooking() {
        looking = null;
    }

    public com.google.gson.JsonArray looking() {
        return looking;
    }

    /**
     * Phase 9 W-07..W-10 -- how a tray question is laid out: where its
     * cards go ("to": top, bottom, graveyard), where the first pick ends
     * up ("first"), whether a shuffle may follow ("shuffle"), the hidden
     * zone the cards are in ("zone"), a split into two piles ("split") or
     * the two piles to choose from ("piles"). Facts Forge holds that the
     * question's words do not carry. With the question, to the asking
     * seat only. Like [#looking], set and cleared by whoever asks.
     */
    private volatile com.google.gson.JsonObject arrange = null;

    public void arranging(com.google.gson.JsonObject how) {
        arrange = how;
    }

    public com.google.gson.JsonObject arrange() {
        return arrange;
    }

    private static final java.util.regex.Pattern OBJECT =
            java.util.regex.Pattern.compile("(card|stack|player):(\\d+)$");

    /**
     * §7.61 B5 -- the object an option is about, so a board can answer by
     * clicking it: "card:N", "stack:N" or "player:SEAT". The worker owns
     * its option ids, so reading them here is not the client parsing
     * them (§1.34). A player is named by SEAT: Forge's own player number
     * (in "target:player:0") is not one.
     */
    public String objectIdOf(String actionId) {
        java.util.regex.Matcher m = OBJECT.matcher(actionId);
        if (!m.find()) {
            return null;
        }
        if (!"player".equals(m.group(1))) {
            return m.group(1) + ":" + m.group(2);
        }
        Game current = game;
        if (current == null) {
            return null;
        }
        int forgeId = Integer.parseInt(m.group(2));
        for (Player player : current.getRegisteredPlayers()) {
            if (player.getId() == forgeId) {
                Integer seat = seatOf.get(player.getOriginalLobbyPlayer());
                return seat == null ? null : "player:" + seat;
            }
        }
        return null;
    }

    /**
     * §6.48 — the client is told about a decision it can act on.
     *
     * Called from Forge's thread, INSIDE the blocked call. Whatever
     * the publisher does must not block for long, or the game
     * thread is held by the transport rather than by the player.
     *
     * STATE FIRST, THEN THE QUESTION. "A client must not receive an
     * interaction referencing an object it cannot identify from
     * current state." A decision names objects by id; if the browser
     * has not been told what those ids are, the only thing it can do
     * is guess by name, which §6.47 exists to forbid.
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
            searchable = new Searchable(pending.decisionId(), pending.authorisedSeat(), ids, names, folded);
        }
        decisionCounts.merge(pending.kind(), 1, Integer::sum);
        // Spec 0105 -- somebody is asked: the top of the stack never rests now.
        rests.asked(StackRests.topOf(game));
        flushGameLog();
        // §6.48 — the state the question refers to, before it.
        publishSnapshots();
        if (subject == null && costWords != null) {
            offerSubject(costWordsFor); // a choice of a cost asked by one of the shared pickers
        }
        if (voteFor != null) {
            if (subject == null) {
                offerSubject(voteFor, voteViewer);
            }
            subject.addProperty("vote", String.valueOf(voteSeat));
        }
        publisher.accept(pending, labels);
        unpayable = java.util.Set.of(); // only for the question it was set for
        costs = java.util.Map.of();
        uses = java.util.Map.of();
        fights = java.util.Map.of();
        costReveal = null;
        unavailable = java.util.Map.of();
        notNow = java.util.Map.of();
        owing = null;
        subject = null;
        subjectAbility = null;
        picking = null;
        responseWindow = false;
    }

    /**
     * Tell whoever is listening how it finished.
     *
     * Never throws into the game thread's finally: a transport
     * problem must not become the reason the latches are the last
     * thing that happened.
     */
    private void publishEnd(Game finishedGame) {
        Result result;
        if (failure.get() != null && conceded && finishedGame.isGameOver()) {
            // §7.55 — Forge had already ended the game when something
            // threw on the way out (a question answered "no" while
            // the game unwound). The result is Forge's; the throw is
            // evidence, kept in stderr, not a reason to call a
            // finished game FAILED.
            System.err.println("proxic: after the concession: " + describeFailure());
            failure.set(null);
        }
        if (failure.get() != null) {
            // §6.154 — a crashed RUNNING game is FAILED_RUNTIME,
            // not a loss for anybody. Do not record a fake winner.
            //
            // §6.105, §6.106 — AND RECORD WHY. The commonest
            // cause by far is the adapter's deliberate loud
            // failure: Forge asked for an interaction this
            // protocol cannot represent, and the exception
            // message names the method. Without it the server
            // can only say "the game stopped", which is true,
            // useless, and indistinguishable from a crash.
            result = new Result("FAILED", 0, turn(), describeFailure());
        } else if (finishedGame.getOutcome() == null) {
            result = new Result("NONE", 0, turn(), null);
        } else if (finishedGame.getOutcome().isDraw()) {
            result = new Result("DRAW", 0, turn(), null);
        } else {
            String reason = null;
            int concededSeat = 0;
            String lossReason = null;
            for (Player each : finishedGame.getRegisteredPlayers()) {
                // Spec 0045 -- the loser's reason, Forge's own record.
                if (each.getOutcome() != null && each.getOutcome().lossState != null) {
                    lossReason = each.getOutcome().lossState.name();
                }
                if (each.getOutcome() != null && each.getOutcome().hasWon()
                        && each.getOutcome().altWinSourceName != null) {
                    reason = String.valueOf(each.getOutcome());
                }
                // §7.55 — by SEAT, from Forge's own record of why
                // this player lost.
                // By the ORIGINAL lobby player: getLobbyPlayer() is the
                // current controller's, so a concession during a Mindslaver
                // turn was filed under the master's seat (2026-12-07).
                if (each.conceded()) {
                    concededSeat = seatOf(each.getOriginalLobbyPlayer());
                }
            }
            result = new Result(
                    "WINNER",
                    seatOf(finishedGame.getOutcome().getWinningLobbyPlayer()),
                    turn(),
                    null,
                    reason,
                    concededSeat,
                    reason == null && concededSeat == 0 ? lossReason : null);
        }
        if (failure.get() == null) {
            // The board as the game ENDED, before the result. Snapshots
            // otherwise go out only with a question, so whatever
            // happened after the last one never reached the players:
            // the mill that emptied the library before Laboratory
            // Maniac's draw, or the combat damage that took a player
            // to zero -- the final board showed the loser alive.
            // Found by e2e/match-alternate-win.spec.ts in CI. Not for
            // a crash: that game's state is not something to show.
            try {
                publishSnapshots();
            } catch (RuntimeException e) {
                System.err.println("proxic: final board not delivered: " + e);
            }
        }
        try {
            flushGameLog();
        } catch (RuntimeException e) {
            System.err.println("proxic: final game log not recorded: " + e);
        }
        try {
            endSink.accept(result);
        } catch (RuntimeException e) {
            // Nothing useful to do here: the server will notice the
            // worker has stopped talking either way.
            System.err.println("proxic: could not publish the result: " + e);
        }
    }

    /**
     * §6.106 — safe technical evidence, and nothing else.
     *
     * The exception's CLASS and MESSAGE. For the adapter's own
     * loud failure that message is "... does not implement
     * <method>", which is exactly §6.106's "source Forge
     * method/message" and is the single most useful fact there
     * is. No stack trace and no game state: §6.99 keeps Forge's
     * internals out of anything a player could see, and the
     * stack trace is in the worker's stderr log for whoever
     * needs it.
     */
    private String describeFailure() {
        Throwable failed = failure.get();
        if (failed == null) {
            return null;
        }
        String message = failed.getMessage();
        String detail = failed.getClass().getSimpleName()
                + (message == null ? "" : ": " + message);
        // Spec 0172 -- where it happened, when the message does not say it.
        String where = failedWhere.get();
        if (where != null && !where.isEmpty() && (message == null || !message.contains(" -- turn "))) {
            detail = detail + where;
        }
        // §6.189 — the counts, because the ratio between them is
        // what names a runaway that reached no stub at all.
        if (!decisionCounts.isEmpty()) {
            detail = detail + " [asked: " + decisionCounts() + "]";
        }
        if (declinedActions.get() > 0) {
            detail = detail + " [declined: " + declinedActions.get() + "]";
        }
        // And which stubs were reached, since a game may touch
        // several before the one that threw.
        if (!GeneratedControllerBase.REACHED_STUBS.isEmpty()) {
            detail = detail + " [stubs reached: "
                    + String.join(", ", GeneratedControllerBase.REACHED_STUBS.keySet()) + "]";
        }
        return detail;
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

    /** Whether a concession ended this game (§7.55). */
    private volatile boolean conceded;

    /**
     * PHASE_07 §7.55 — `seat` concedes: FORGE's concession, so Forge
     * declares the winner.
     *
     * What Forge's own client does (PlayerControllerHuman.concede):
     * Player.concede, then checkGameOverCondition, then release every
     * input still waiting. Here it runs on Forge's thread, at the
     * question that thread is blocked on (DecisionGate.interject), and
     * the release is the gate closing.
     *
     * Returns null when it will happen, or why not. Refused before
     * the game proper starts, as Forge's client refuses it during the
     * mulligan: Abandon is the way out of a game that has not begun.
     */
    public String concede(int seat) {
        Game g = game;
        if (g == null) {
            return "NO_GAME";
        }
        if (g.isGameOver()) {
            return "GAME_OVER";
        }
        if (g.getAge() != GameStage.Play) {
            return "NOT_STARTED";
        }
        Player player = null;
        // The seat's OWN player, by its ORIGINAL lobby player. Owner
        // 2026-12-07: a concession counts for the player who pressed it.
        // getLobbyPlayer() is the CURRENT controller's: during Bob's
        // Mindslaver turn Bob was filed under Alice's seat, so Alice
        // conceding conceded Bob (and Alice won), and Bob conceding was
        // refused NO_SEAT. Measured: check-concede.py mindslaver-*.
        for (Player each : g.getRegisteredPlayers()) {
            if (seatOf(each.getOriginalLobbyPlayer()) == seat) {
                player = each;
            }
        }
        if (player == null) {
            return "NO_SEAT";
        }
        Player conceding = player;
        // Spec 0105 -- a rest on the stack runs this within 20 ms (StackRests#piece
        // runs the interjections as it waits) and then ends: the game is over.
        gate.interject(() -> {
            if (g.isGameOver()) {
                return;
            }
            conceding.concede();
            g.getAction().checkGameOverCondition();
            if (g.isGameOver()) {
                conceded = true;
                gate.close();
            }
        });
        return null;
    }

    /**
     * Spec 0120 (G2) -- HOLD from the server: a player's connection dropped,
     * the game is paused. Our own waits stop (DecisionGate#waitOut); nothing
     * of the game changes. GO lets them run again.
     */
    public void hold() {
        gate.hold();
    }

    /** Spec 0120 -- GO from the server: the game goes on. */
    public void go() {
        gate.go();
    }

    /**
     * Spec 0120 -- on Forge's thread, a pass Arena makes for a seat that was
     * not asked (MatchController): waits while the game is held first.
     */
    public void holdThePass() {
        Game current = game;
        gate.waitWhileHeld(() -> gate.closed() || current == null || current.isGameOver());
    }

    /**
     * Spec 0120 (D10) -- the passed step's pause (PriorityStops#STEP_PAUSE_MS),
     * held while the game is paused and then run again in full.
     */
    public void stepPause(long ms) {
        Game current = game;
        gate.waitOut(ms, ms, () -> gate.closed() || current == null || current.isGameOver(), piece -> {
            try {
                Thread.sleep(piece);
                return true;
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return false;
            }
        });
    }

    /** Stop the game thread. Used when a match is terminated. */
    public void stop() {
        rests.wake();
        Thread t = gameThread;
        if (t != null) {
            t.interrupt();
        }
    }

    /**
     * §6.149 — what FORGE said, not what Arena concluded.
     *
     * `getRegisteredPlayers` rather than `getPlayers`: a player who
     * has lost and left is dropped from the latter, so the loser
     * would vanish from the report that exists to name them.
     */
    private static String describeOutcome(Game finishedGame) {
        if (finishedGame.getOutcome() == null) {
            return "none";
        }
        if (finishedGame.getOutcome().isDraw()) {
            return "draw";
        }
        return "winner:" + finishedGame.getOutcome().getWinningLobbyPlayer().getName();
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

        public Seat(String displayName, int seatNumber, Deck deck) {
            this(displayName, seatNumber, deck, null);
        }

        public Seat(String displayName, int seatNumber, Deck deck, LabDeal deal) {
            this.displayName = displayName;
            this.seatNumber = seatNumber;
            this.deck = deck;
            this.deal = deal;
        }
    }
}
