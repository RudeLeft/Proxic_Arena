package net.barnflix.proxic.worker.game.run;

import forge.game.Game;
import forge.game.GameStage;
import forge.game.player.Player;

import net.barnflix.proxic.worker.game.ask.GeneratedControllerBase;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;

/**
 * How a game ends: won, conceded, or stopped by a fault, and what is written down about it.
 */
public final class GameEnd {

    private final GameHost gameHost;

    GameEnd(GameHost gameHost) {
        this.gameHost = gameHost;
    }

    /**
     * The game is spinning rather than progressing.
     *
     * Recorded as a failure before the controller throws, so the
     * reason survives: a bare exception out of the game thread
     * says "IllegalStateException" and nothing about why.
     */
    public void failRunaway(String detail) {
        if (gameHost.failure.compareAndSet(null, new IllegalStateException(detail))) {
            failedWhere.compareAndSet(null, whereNow());
        }
    }

    /**
     * The owner's choice: where the FIRST failure happened (whereNow at
     * that moment), for the record: a crash's or a runaway's own message does
     * not say it (failUnsupported writes it into its message).
     */
    private final java.util.concurrent.atomic.AtomicReference<String> failedWhere =
            new java.util.concurrent.atomic.AtomicReference<>();

    /**
     * The game thread died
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
        if (gameHost.failure.compareAndSet(null, t)) {
            failedWhere.compareAndSet(null, whereNow());
            // The record keeps one line; the log keeps where
            // in the code (admins only). Not for a game a player conceded.
            if (!gameHost.gate().closed()) {
                t.printStackTrace();
            }
        }
    }

    /**
     * Forge asked for an interaction this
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
     * that then threw at every subsequent decision would spin for
     * ever at full CPU.
     */
    public void failUnsupported(String method) {
        gameHost.failure.compareAndSet(null, new UnsupportedOperationException(
                "Forge asked for " + method + ", which this adapter does not implement" + whereNow()));
    }

    /**
     * When and from what a failure came, for the record (the owner's choice).
     *
     * A game that stopped at Eldrazi Monument's upkeep trigger said only
     * "choosePermanentsToSacrifice"; finding the card took the game log.
     * Admins and logs only -- never the players' screen (owner). Nothing
     * hidden: the turn, the step, and what is on the stack, which both
     * players can see.
     */
    private String whereNow() {
        Game g = gameHost.game;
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
            return whereWords(phase.getTurn(),
                    phase.getPlayerTurn() == null ? null : phase.getPlayerTurn().getName(),
                    String.valueOf(phase.getPhase()), entries, stack.isResolving(),
                    gameHost.questionFacts.lastAskedAbout);
        } catch (RuntimeException e) {
            // A description must never hide the failure it describes.
            return " (where: unknown)";
        }
    }

    /** One stack entry for the failure record: "Boggart Shenanigans's trigger (Bob)". */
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
     * The owner's choice ("Makes sure that the
     * logging on the issue is good so that the admin can determine the
     * problem later"): where a failure happened, for the admins' record:
     * the turn and whose it was, the step, the card (the one resolving or on
     * top, and the card the last question was about), and the whole stack,
     * top first. Admins and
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

    /**
     * Tell whoever is listening how it finished.
     *
     * Never throws into the game thread's finally: a transport
     * problem must not become the reason the latches are the last
     * thing that happened.
     */
    void publishEnd(Game finishedGame) {
        GameHost.Result result;
        if (gameHost.failure.get() != null && conceded && finishedGame.isGameOver()) {
            // Forge had already ended the game when something
            // threw on the way out (a question answered "no" while
            // the game unwound). The result is Forge's; the throw is
            // evidence, kept in stderr, not a reason to call a
            // finished game FAILED.
            System.err.println("proxic: after the concession: " + describeFailure());
            gameHost.failure.set(null);
        }
        if (gameHost.failure.get() != null) {
            // A crashed RUNNING game is FAILED_RUNTIME,
            // not a loss for anybody. Do not record a fake winner.
            //
            // AND RECORD WHY. The commonest
            // cause by far is the adapter's deliberate loud
            // failure: Forge asked for an interaction this
            // protocol cannot represent, and the exception
            // message names the method. Without it the server
            // can only say "the game stopped", which is true,
            // useless, and indistinguishable from a crash.
            result = new GameHost.Result("FAILED", 0, gameHost.turn(), describeFailure());
        } else if (finishedGame.getOutcome() == null) {
            result = new GameHost.Result("NONE", 0, gameHost.turn(), null);
        } else if (finishedGame.getOutcome().isDraw()) {
            result = new GameHost.Result("DRAW", 0, gameHost.turn(), null);
        } else {
            String reason = null;
            int concededSeat = 0;
            String lossReason = null;
            noteLosses(finishedGame);
            for (Player each : finishedGame.getRegisteredPlayers()) {
                // The loser's reason, Forge's own record.
                // With several, the last to go out: their going ended the game.
                boolean last = losses.isEmpty()
                        || losses.getLast().seat() == gameHost.seatOf(each.getOriginalLobbyPlayer());
                if (last && each.getOutcome() != null && each.getOutcome().lossState != null) {
                    lossReason = each.getOutcome().lossState.name();
                }
                if (each.getOutcome() != null && each.getOutcome().hasWon()
                        && each.getOutcome().altWinSourceName != null) {
                    reason = String.valueOf(each.getOutcome());
                }
                // By SEAT, from Forge's own record of why
                // this player lost.
                // By the ORIGINAL lobby player: getLobbyPlayer() is the
                // current controller's, so a concession during a Mindslaver
                // turn was filed under the master's seat.
                if (last && each.conceded()) {
                    concededSeat = gameHost.seatOf(each.getOriginalLobbyPlayer());
                }
            }
            result = new GameHost.Result(
                    "WINNER",
                    gameHost.seatOf(finishedGame.getOutcome().getWinningLobbyPlayer()),
                    gameHost.turn(),
                    null,
                    reason,
                    concededSeat,
                    reason == null && concededSeat == 0 ? lossReason : null);
        }
        if (gameHost.failure.get() == null) {
            // The board as the game ENDED, before the result. Snapshots
            // otherwise go out only with a question, so whatever
            // happened after the last one never reached the players:
            // the mill that emptied the library before Laboratory
            // Maniac's draw, or the combat damage that took a player
            // to zero -- the final board showed the loser alive.
            // Found by e2e/match-alternate-win.spec.ts in CI. Not for
            // a crash: that game's state is not something to show.
            try {
                gameHost.boardSender.publishSnapshots();
            } catch (RuntimeException e) {
                System.err.println("proxic: final board not delivered: " + e);
            }
        }
        try {
            gameHost.flushGameLog();
        } catch (RuntimeException e) {
            System.err.println("proxic: final game log not recorded: " + e);
        }
        try {
            gameHost.endSink.accept(result);
        } catch (RuntimeException e) {
            // Nothing useful to do here: the server will notice the
            // worker has stopped talking either way.
            System.err.println("proxic: could not publish the result: " + e);
        }
    }

    /**
     * Safe technical evidence, and nothing else.
     *
     * The exception's CLASS and MESSAGE. For the adapter's own
     * loud failure that message is "... does not implement
     * <method>", which is exactly the source Forge
     * method and is the single most useful fact there
     * is. No stack trace and no game state: Forge's
     * internals stay out of anything a player could see, and the
     * stack trace is in the worker's stderr log for whoever
     * needs it.
     */
    private String describeFailure() {
        Throwable failed = gameHost.failure.get();
        if (failed == null) {
            return null;
        }
        String message = failed.getMessage();
        String detail = failed.getClass().getSimpleName()
                + (message == null ? "" : ": " + message);
        // Where it happened, when the message does not say it.
        String where = failedWhere.get();
        if (where != null && !where.isEmpty() && (message == null || !message.contains(" -- turn "))) {
            detail = detail + where;
        }
        // The counts, because the ratio between them is
        // what names a runaway that reached no stub at all.
        if (!gameHost.decisionCounts.isEmpty()) {
            detail = detail + " [asked: " + gameHost.decisionCounts() + "]";
        }
        if (gameHost.declinedActions.get() > 0) {
            detail = detail + " [declined: " + gameHost.declinedActions.get() + "]";
        }
        // And which stubs were reached, since a game may touch
        // several before the one that threw.
        if (!GeneratedControllerBase.REACHED_STUBS.isEmpty()) {
            detail = detail + " [stubs reached: "
                    + String.join(", ", GeneratedControllerBase.REACHED_STUBS.keySet()) + "]";
        }
        return detail;
    }

    /** A player who is out of a game for more than 2: Forge's reason, and the turn it was. */
    public record Loss(int seat, String reason, int turn) {}

    private final java.util.List<Loss> losses = new java.util.concurrent.CopyOnWriteArrayList<>();

    /** Who went out, in the order they did; empty in a game for 2. */
    public java.util.List<Loss> losses() {
        return losses;
    }

    /** Forge keeps why a player lost but not when: noted with each board. */
    void noteLosses(Game g) {
        if (g.getRegisteredPlayers().size() <= 2) {
            return;
        }
        for (Player player : g.getRegisteredPlayers()) {
            int seat = gameHost.seatOf(player.getOriginalLobbyPlayer());
            if (player.hasLost() && losses.stream().noneMatch(loss -> loss.seat() == seat)) {
                losses.add(new Loss(seat, player.getOutcome().lossState.name(), gameHost.turn()));
            }
        }
    }

    /** Whether a concession ended this game. */
    private volatile boolean conceded;

    /**
     * `seat` concedes: FORGE's concession, so Forge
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
        Game g = gameHost.game;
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
        // A concession counts for the player who pressed it.
        // getLobbyPlayer() is the CURRENT controller's: during Bob's
        // Mindslaver turn Bob was filed under Alice's seat, so Alice
        // conceding conceded Bob (and Alice won), and Bob conceding was
        // refused NO_SEAT. Measured: check-concede.py mindslaver-*.
        for (Player each : g.getRegisteredPlayers()) {
            if (gameHost.seatOf(each.getOriginalLobbyPlayer()) == seat) {
                player = each;
            }
        }
        if (player == null) {
            return "NO_SEAT";
        }
        Player conceding = player;
        if (g.getPlayers().size() > 2) {
            // The others play on.
            gameHost.gate.interjectLeaving(seat, () -> {
                if (g.isGameOver() || conceding.hasLost()) {
                    return;
                }
                conceding.concede();
                gameHost.gate.leave(seat);
                g.getAction().checkGameOverCondition();
                if (g.isGameOver()) {
                    // Somebody else left meanwhile: this one ended it.
                    conceded = true;
                    gameHost.gate.close();
                }
            });
            return null;
        }
        // A rest on the stack runs this within 20 ms (StackRests#piece
        // runs the interjections as it waits) and then ends: the game is over.
        gameHost.gate.interject(() -> {
            if (g.isGameOver()) {
                return;
            }
            conceding.concede();
            g.getAction().checkGameOverCondition();
            if (g.isGameOver()) {
                conceded = true;
                gameHost.gate.close();
            }
        });
        return null;
    }

    /**
     * What FORGE said, not what Arena concluded.
     *
     * `getRegisteredPlayers` rather than `getPlayers`: a player who
     * has lost and left is dropped from the latter, so the loser
     * would vanish from the report that exists to name them.
     */
    static String describeOutcome(Game finishedGame) {
        if (finishedGame.getOutcome() == null) {
            return "none";
        }
        if (finishedGame.getOutcome().isDraw()) {
            return "draw";
        }
        return "winner:" + finishedGame.getOutcome().getWinningLobbyPlayer().getName();
    }
}
