package net.barnflix.proxic.worker.game.run;

import net.barnflix.proxic.worker.game.lab.Timing;

import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Consumer;

/**
 * The decision boundary — PHASE_06 §6.101-§6.104, from PHASE_0A
 * §0A.8 (P0A-G, P0A-H).
 *
 * Sits between Forge's SYNCHRONOUS PlayerController call and
 * whatever answers it. `Match.startGame` blocks for the whole game,
 * so a decision is not a message the engine sends and forgets — it
 * is a blocked call stack, and this is the thing holding it.
 *
 * THE ONE HARD REQUIREMENT, and the reason every check lives in
 * `submit` rather than near the waiter: a response must be rejected
 * BEFORE it reaches the waiter. A late or duplicated answer that
 * slips through does not get ignored — it becomes the answer to
 * whatever Forge asks NEXT. That is a silent wrong move in a real
 * game, not an error anybody sees.
 *
 * Phase 0A measured it: with both duplicate defences removed, 203
 * answers leaked into the following question in one game. Removing
 * either one ALONE looked safe. So both are here:
 *
 *   the ledger          `answered` — ids that already had an answer
 *   the single slot     `accepted` holds exactly one, cleared on ask
 *
 * What this class is allowed to know, and nothing more: seat,
 * decision id, state version. It does NOT know whether a target is
 * legal, what a card costs, or whose turn it is. Those are Forge's,
 * and a transport that second-guesses them is a second rules
 * engine (§6.50).
 *
 * TWO SEATS, NEVER ONE — §6.37, §6.38, §0A.8.
 *
 * `actedForSeat` is the Forge player the decision is ABOUT.
 * `authorisedSeat` is the seat whose human may answer it. They are
 * the same number in every ordinary decision and they come apart
 * under Mindslaver, which is precisely why the protocol carries
 * both rather than deriving one from the other. §6.37 forbids
 * hardcoding "the decision concerns seat N, so seat N's owner
 * answers".
 *
 * They are SEAT NUMBERS, not names. Forge identifies a player by
 * `getName()`, which in Arena is a display name — and display
 * names can change and are nothing the worker checks. Routing an
 * answer on a name would, for two seats with the same one,
 * authorise the wrong human.
 */
public final class DecisionGate {

    /** What waitOut reads the time from: the machine's, or a test's own (spec 0260 item 7). */
    private final java.util.function.LongSupplier nanoTime;

    public DecisionGate() {
        this(System::nanoTime);
    }

    DecisionGate(java.util.function.LongSupplier nanoTime) {
        this.nanoTime = nanoTime;
    }

    /** Why an answer was refused. §6.101's list, as outcomes. */
    public enum Reject {
        NOT_PENDING,
        WRONG_SEAT,
        DUPLICATE,
        STALE_DECISION,
        STALE_STATE,

        /**
         * Passing was not on offer.
         *
         * Some decisions have no "no". Discarding down to hand
         * size is the plain case: the rules say discard, so the
         * only question is WHICH. A client that passes anyway is
         * refused rather than answered for -- the game waits,
         * which is correct, because nobody else may choose a
         * player's cards for them.
         */
        PASS_NOT_ALLOWED,
    }

    /**
     * One outstanding question.
     *
     * `searchable` — the options are too many to send (naming any
     * card: ~30,000), so the question goes out without them and the
     * player searches. The gate still holds EVERY option, and an
     * answer is checked against them exactly as for any question.
     */
    public record Pending(long decisionId, int actedForSeat, int authorisedSeat, String kind,
                          long stateVersion, java.util.List<String> options,
                          boolean mandatory, String prompt, boolean searchable) {}

    /**
     * A client's answer.
     *
     * `seat` is the seat the SERVER authorised, resolved from the
     * authenticated connection. §6.100: never a seat the browser
     * supplied.
     */
    public record Response(long decisionId, int seat, long expectedStateVersion,
                           String choice) {}

    private final AtomicLong nextDecisionId = new AtomicLong(1);

    /**
     * §6.46's sibling: server-authoritative and MONOTONIC.
     *
     * Bumped whenever the game has moved, so an answer composed
     * against an older view is refused rather than applied to a
     * board that has changed underneath it.
     */
    private final AtomicLong stateVersion = new AtomicLong(1);

    private volatile Pending pending;

    /** Defence one: ids that have already been answered. */
    private final Set<Long> answered = Collections.synchronizedSet(new LinkedHashSet<>());

    /** Defence two: room for exactly one answer, cleared on every ask. */
    private final BlockingQueue<String> accepted = new ArrayBlockingQueue<>(1);

    /**
     * PHASE_07 §7.55 — work that must run on FORGE's thread, at the
     * question it is waiting on. A concession changes the game, and
     * the game belongs to the thread blocked in `ask`: doing it from
     * the worker's reader thread would be a second thread mutating
     * Forge's state while the first reads it.
     */
    private final BlockingQueue<Runnable> interjections = new LinkedBlockingQueue<>();

    /**
     * The game is over (a concession ended it). From here on every
     * question Forge still asks while it unwinds is answered "no" at
     * once, never shown: Forge's own client does the same with its
     * input queues (PlayerControllerHuman.concede, InputQueue.onGameOver).
     */
    private volatile boolean closed;

    /** Run `task` on Forge's thread at its current or next question (§7.55). */
    public void interject(Runnable task) {
        interjections.add(task);
    }

    /** Questions asked since {@link #close}. */
    private int askedAfterClose;

    /** More than any effect asks once while a conceded game unwinds. */
    private static final int MOST_AFTER_CLOSE = 200;

    /**
     * Spec 0236 (E3) -- some loops ask again until the answer is legal (Forge's
     * own: a creature that must attack, menace's one blocker, a search for
     * exactly two cards), and "no" never is: a conceded game then never ended.
     * After so many questions the game's thread is unwound instead; GameHost
     * reads any exception after a concession as that concession's end.
     */
    private void stopAsking() {
        if (++askedAfterClose > MOST_AFTER_CLOSE) {
            throw new IllegalStateException("the game is over and still asking");
        }
    }

    /**
     * The index in an answer "kind:3", or -1 for a pass -- the player's, or
     * the gate's own once the game is over.
     */
    public static int index(String choice, String kind) {
        return choice == null || PASS.equals(choice) ? -1 : Integer.parseInt(choice.substring(kind.length() + 1));
    }

    /** Nothing more is asked: the game is over (§7.55). */
    public void close() {
        closed = true;
    }

    public boolean closed() {
        return closed;
    }

    public long bumpStateVersion() {
        return stateVersion.incrementAndGet();
    }

    public long stateVersion() {
        return stateVersion.get();
    }

    public Pending pending() {
        return pending;
    }

    /**
     * Ask, and block until a VALID answer arrives.
     *
     * Runs on Forge's thread, inside the controller. A seat that
     * has disconnected has simply not answered yet: the worker
     * stays alive and the question stands, which is what makes
     * §6.111's reconnect possible at all.
     */
    public String ask(int actedForSeat, int authorisedSeat, String kind,
                      java.util.List<String> options, Consumer<Pending> deliver)
            throws InterruptedException {
        return ask(actedForSeat, authorisedSeat, kind, options, false, deliver);
    }

    public String ask(int actedForSeat, int authorisedSeat, String kind,
                      java.util.List<String> options, boolean mandatory,
                      Consumer<Pending> deliver)
            throws InterruptedException {
        return ask(actedForSeat, authorisedSeat, kind, options, mandatory, null, deliver);
    }

    /**
     * @param prompt Forge's own wording for the question, when it
     *               has one. A generic chooser is unusable
     *               without it: "choose one" means nothing, and
     *               "Choose a creature to sacrifice" means
     *               everything. Null when the kind says enough.
     */
    public String ask(int actedForSeat, int authorisedSeat, String kind,
                      java.util.List<String> options, boolean mandatory, String prompt,
                      Consumer<Pending> deliver)
            throws InterruptedException {
        return ask(actedForSeat, authorisedSeat, kind, options, mandatory, prompt, false, deliver);
    }

    /** As above, for a question answered by searching its options. */
    public String ask(int actedForSeat, int authorisedSeat, String kind,
                      java.util.List<String> options, boolean mandatory, String prompt,
                      boolean searchable, Consumer<Pending> deliver)
            throws InterruptedException {
        runInterjections();
        if (closed) {
            stopAsking();
            return PASS;
        }
        long id = nextDecisionId.getAndIncrement();
        Pending question =
                new Pending(id, actedForSeat, authorisedSeat, kind, stateVersion.get(), options,
                        mandatory, prompt, searchable);

        // Clear BEFORE publishing the question. An answer left over
        // from the previous one would otherwise be waiting in the
        // slot and be taken as the answer to this. Under the gate's
        // lock, so no `submit` can read the OLD question and then
        // drop its answer into the slot of the new one.
        synchronized (this) {
            accepted.clear();
            pending = question;
        }
        // P11-D0 (test only): the question is built and sent from here.
        Timing.mark("ask", "decisionId", id, "seat", authorisedSeat);
        deliver.accept(question);

        String answer;
        while ((answer = accepted.poll(20, TimeUnit.MILLISECONDS)) == null) {
            if (Thread.currentThread().isInterrupted()) {
                throw new InterruptedException("decision wait interrupted");
            }
            runInterjections();
            if (closed) {
                // The question is withdrawn, not answered: nobody
                // may answer it now, and Forge is told "no".
                synchronized (this) {
                    answered.add(id);
                    pending = null;
                }
                return PASS;
            }
        }
        synchronized (this) {
            answered.add(id);  // already there: `submit` wrote it on acceptance
            pending = null;
        }
        // P11-D0 (test only): Forge's thread has the answer; the engine decides from here.
        Timing.mark("wake", "decisionId", id);
        return answer;
    }

    /**
     * Submit an answer. Returns null when accepted, or the reason.
     *
     * Synchronised, and the ORDER MATTERS: every check happens here,
     * before the value can reach the waiter.
     */
    public synchronized Reject submit(Response response) {
        Pending question = pending;

        if (question == null) {
            // The dangerous case. An answer with no question
            // outstanding, if queued, answers the NEXT question.
            return Reject.NOT_PENDING;
        }
        // §6.102 — against the AUTHORISED seat, not the one the
        // decision is about. Under Mindslaver the player being
        // acted for must not be able to answer for themselves.
        if (question.authorisedSeat() != response.seat()) {
            return Reject.WRONG_SEAT;
        }
        if (answered.contains(response.decisionId())) {
            return Reject.DUPLICATE;
        }
        if (response.decisionId() != question.decisionId()) {
            return Reject.STALE_DECISION;
        }
        if (response.expectedStateVersion() != question.stateVersion()) {
            return Reject.STALE_STATE;
        }
        if (response.choice() == null && question.mandatory()) {
            // The rules leave no "no" here. Refusing keeps the
            // game waiting, which is right: the alternative is
            // choosing somebody's cards for them.
            return Reject.PASS_NOT_ALLOWED;
        }
        if (response.choice() != null && !question.options().contains(response.choice())) {
            // §6.101 — the answer must name one of the candidates
            // THIS decision offered. An id from a previous question
            // is not a legal answer to this one.
            return Reject.STALE_DECISION;
        }
        if (!accepted.offer(response.choice() == null ? PASS : response.choice())) {
            // The slot is full: this question already has an answer.
            return Reject.DUPLICATE;
        }
        if (response.choice() == null) {
            // Spec 0042: a player's own "no" -- Cancel on a target or a
            // payment among them. The loop guard reads this to tell a
            // cast the player backed out of from one that failed.
            playerPasses.incrementAndGet();
        }
        // The ledger is written HERE, the moment an answer is taken,
        // not when the waiter wakes. Otherwise there is a gap: the
        // waiter has emptied the slot but not yet written the ledger,
        // and a second answer passes both defences (the Mechanics
        // Lab's coin-flip check caught one in about six runs).
        answered.add(question.decisionId());
        return null;
    }

    /**
     * Spec 0105 -- run the pending interjections now, from Forge's thread
     * while it waits out a stack rest (StackRests), as a question's wait
     * does: a concession during a rest is not held up by it.
     */
    public void interjectionsNow() {
        runInterjections();
    }

    private void runInterjections() {
        Runnable task;
        while ((task = interjections.poll()) != null) {
            task.run();
        }
    }

    // ---- Spec 0120 (G2): HOLD / GO -- the game is paused (a player's
    // connection dropped). Only OUR waits stop: the not-asked pass, the
    // passed step's pause and the stack's rest. A question already open is
    // untouched (the server refuses its answers meanwhile), and a concession
    // still runs (the interjections run while held). No rule changes and no
    // Forge code: it decides nothing, it only waits.

    private final Object holdLock = new Object();
    private boolean held;

    /** Spec 0120 -- the server said HOLD: our own waits stop until GO. */
    public void hold() {
        synchronized (holdLock) {
            held = true;
            holdLock.notifyAll();
        }
    }

    /** Spec 0120 -- the server said GO. */
    public void go() {
        synchronized (holdLock) {
            held = false;
            holdLock.notifyAll();
        }
    }

    public boolean held() {
        synchronized (holdLock) {
            return held;
        }
    }

    /**
     * Spec 0120 -- on Forge's thread: wait while held, running the pending
     * interjections (a concession) as a question's wait does; ends when GO
     * comes or `over` (the game ended, the match stopping). True when it
     * waited at all.
     */
    public boolean waitWhileHeld(java.util.function.BooleanSupplier over) {
        boolean waited = false;
        while (true) {
            runInterjections();
            if (over.getAsBoolean() || Thread.currentThread().isInterrupted()) {
                return waited;
            }
            synchronized (holdLock) {
                if (!held) {
                    return waited;
                }
                waited = true;
                try {
                    holdLock.wait(HOLD_LOOK_MS);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    return waited;
                }
            }
        }
    }

    /** A piece of a wait: sleeps up to `ms`; false when it was ended early (woken). */
    @FunctionalInterface
    public interface Sleeper {
        boolean sleep(long ms);
    }

    /**
     * Spec 0120 (D10) -- wait out `ms` in pieces of at most HOLD_LOOK_MS.
     * While held the count stops; after a hold the wait starts again from
     * `again` (its full length: the stack's rest is a whole 2.5 s again, so
     * both screens see it). Ends at once when `over` or when a piece is woken.
     */
    public void waitOut(long ms, long again, java.util.function.BooleanSupplier over, Sleeper sleeper) {
        // A deadline, not a count of what is left: a piece that wakes a
        // fraction of a millisecond early must never leave the wait short of
        // its end forever (whole-millisecond sums of pieces can stop moving).
        long end = nanoTime.getAsLong() + ms * 1_000_000L;
        while (true) {
            if (over.getAsBoolean()) {
                return;
            }
            if (held()) {
                waitWhileHeld(over);
                end = nanoTime.getAsLong() + again * 1_000_000L;
                continue;
            }
            long leftNanos = end - nanoTime.getAsLong();
            if (leftNanos <= 0) {
                return;
            }
            // At least a whole millisecond, so every piece moves time on.
            long piece = Math.max(1, Math.min((leftNanos + 999_999L) / 1_000_000L, HOLD_LOOK_MS));
            if (!sleeper.sleep(piece)) {
                return;
            }
        }
    }

    /** Spec 0120 -- how often a held wait looks again (and the longest piece of a wait). */
    static final long HOLD_LOOK_MS = 20;

    /** What a pass looks like in the slot, since null cannot be queued. */
    public static final String PASS = "pass";

    private final AtomicLong playerPasses = new AtomicLong();

    /** How many questions a player has answered "no" to, so far. */
    public long playerPasses() {
        return playerPasses.get();
    }

    /**
     * Spec 0058, item 1: a "no" given as a named answer rather than a
     * pass -- Cancel while choosing targets answers "target:cancel".
     * The player backed out, exactly as a pass on a payment does, so
     * the loop guard must not hold the card back.
     */
    public void notePlayerBackedOut() {
        playerPasses.incrementAndGet();
    }
}
