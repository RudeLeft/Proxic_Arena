package net.barnflix.proxic.worker.game.run;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Spec 0120 (G2, F-0120-D) -- HOLD and GO: while a player's connection is
 * down the game is paused, and only Arena's own waits stop (the not-asked
 * pass, the passed step's 400 ms, the stack's 2.5 s rest). After GO a wait
 * starts again from its full length (D10). A concession still runs while
 * held; an open question is untouched.
 */
class DecisionGateHoldTest {

    private static final java.util.function.BooleanSupplier NEVER = () -> false;

    /**
     * Spec 0260 item 7 (C-32) -- a clock of the test's own: a piece of a wait
     * moves it on by exactly its length, so no result depends on how busy the
     * machine is. `at` runs once, when the clock first reaches its time.
     */
    private static final class Clock {
        long nanos;
        final List<Long> pieces = new java.util.ArrayList<>();
        private long atMs = -1;
        private Runnable at;

        long ms() {
            return nanos / 1_000_000L;
        }

        void at(long ms, Runnable task) {
            atMs = ms;
            at = task;
        }

        DecisionGate.Sleeper sleeper() {
            return ms -> {
                pieces.add(ms);
                nanos += ms * 1_000_000L;
                if (at != null && ms() >= atMs) {
                    Runnable task = at;
                    at = null;
                    task.run();
                }
                return true;
            };
        }
    }

    @Test
    void anUnheldWaitTakesItsLength() {
        Clock clock = new Clock();
        new DecisionGate(() -> clock.nanos).waitOut(400, 400, NEVER, clock.sleeper());
        assertEquals(400, clock.ms());
        assertTrue(clock.pieces.stream().allMatch(ms -> ms <= DecisionGate.HOLD_LOOK_MS), "pieces " + clock.pieces);
    }

    @Test
    void aWaitWhosePiecesWakeAFractionEarlyStillEnds() {
        // Found by ci-speed (match-numbers, a rest that never ended): pieces
        // that each wake 0.6 ms early, summed as whole milliseconds, once left
        // the wait at 1 ms for ever. The wait is a deadline now.
        Clock clock = new Clock();
        new DecisionGate(() -> clock.nanos).waitOut(50, 50, NEVER, ms -> {
            clock.pieces.add(ms);
            clock.nanos += ms * 1_000_000L - 600_000L;
            assertTrue(clock.pieces.size() < 100, "the wait never ends: " + clock.pieces);
            return true;
        });
        assertTrue(clock.nanos >= 50_000_000L, "it waited its length: " + clock.nanos);
    }

    @Test
    void theStackRestPiecesEndOnTheirDeadline() throws InterruptedException {
        // StackRests keeps the machine's clock: a whole rest, and it ends.
        StackRests rests = new StackRests(() -> true);
        DecisionGate gate = new DecisionGate();
        rests.unwake();
        CountDownLatch done = new CountDownLatch(1);
        long start = System.nanoTime();
        Thread t = new Thread(() -> {
            gate.waitOut(2_500, 2_500, NEVER, piece -> rests.piece(piece, () -> { }, NEVER));
            done.countDown();
        });
        t.setDaemon(true);
        t.start();
        assertTrue(done.await(30, TimeUnit.SECONDS), "the rest never ended");
        long took = (System.nanoTime() - start) / 1_000_000L;
        assertTrue(took >= 2_490, "a whole rest: " + took);
    }

    @Test
    void aStepPauseHeldMidwayStopsAndRunsAgainInFull() {
        Clock clock = new Clock();
        DecisionGate gate = new DecisionGate(() -> clock.nanos);
        AtomicLong goAt = new AtomicLong(-1);
        int[] piecesHeld = new int[1];
        clock.at(200, () -> {
            gate.hold();
            // Runs on the waiting thread while it is held: the count has stopped.
            gate.interject(() -> {
                piecesHeld[0] = clock.pieces.size();
                goAt.set(clock.ms());
                gate.go();
            });
        });
        gate.waitOut(400, 400, NEVER, clock.sleeper());
        assertEquals(200, goAt.get(), "held at 200 ms, nothing counted while held");
        assertEquals(piecesHeld[0] + 20, clock.pieces.size(), "after GO, 400 ms of 20 ms pieces");
        // The whole 400 again (not the 200 that was left).
        assertEquals(600, clock.ms());
    }

    @Test
    void theStackRestRunsAgainForAWholeRestAfterGo() {
        Clock clock = new Clock();
        DecisionGate gate = new DecisionGate(() -> clock.nanos);
        long ms = StackRests.ARRIVE_SPELL_MS + StackRests.REST_MS;
        clock.at(300, () -> {
            gate.hold();
            gate.interject(gate::go);
        });
        gate.waitOut(ms, StackRests.again(ms), NEVER, clock.sleeper());
        assertEquals(2_500, StackRests.again(ms));
        assertEquals(300 + 2_500, clock.ms(), "the rest ran a whole 2.5 s after GO");
        assertEquals(StackRests.REST_NEXT_MS, StackRests.again(StackRests.REST_NEXT_MS), "a run's rest: its own length");
    }

    @Test
    void theNotAskedPassWaitsForGo() {
        DecisionGate gate = new DecisionGate();
        gate.hold();
        // Asked on the waiting thread each time it looks: GO comes at its second look.
        int[] looks = new int[1];
        assertTrue(gate.waitWhileHeld(() -> {
            if (++looks[0] == 2) {
                gate.go();
            }
            return false;
        }), "it waited for GO");
        assertEquals(2, looks[0], "held: no pass until GO");
        assertFalse(gate.waitWhileHeld(NEVER), "not held: no wait at all");
    }

    @Test
    void aConcessionWhileHeldRunsAndEndsTheHold() {
        Clock clock = new Clock();
        DecisionGate gate = new DecisionGate(() -> clock.nanos);
        gate.hold();
        AtomicBoolean conceded = new AtomicBoolean();
        gate.interject(() -> {
            conceded.set(true);
            gate.close();
        });
        gate.waitOut(400, 400, gate::closed, clock.sleeper());
        assertTrue(conceded.get());
        assertEquals(0, clock.ms(), "the held wait ended with the game, not after its 400 ms");
    }

    @Test
    void anOpenQuestionIsUntouchedByHoldAndGo() throws Exception {
        DecisionGate gate = new DecisionGate();
        AtomicReference<DecisionGate.Pending> asked = new AtomicReference<>();
        AtomicReference<String> answer = new AtomicReference<>();
        Thread t = new Thread(() -> {
            try {
                answer.set(gate.ask(1, 1, "priority", List.of("a"), asked::set));
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
        t.start();
        while (asked.get() == null) {
            Thread.sleep(5);
        }
        gate.hold();
        Thread.sleep(100);
        gate.go();
        DecisionGate.Pending q = asked.get();
        assertNull(gate.submit(new DecisionGate.Response(q.decisionId(), 1, q.stateVersion(), "a")));
        t.join(1_000);
        assertEquals("a", answer.get());
    }

    @Test
    void theHoldTakesEffectBeforeTheNextPiece() {
        // F-0120-D's measure: from HOLD to the wait stopping. A wait looks
        // between pieces of at most HOLD_LOOK_MS (20 ms), so a hold bites
        // when the piece under way ends.
        Clock clock = new Clock();
        DecisionGate gate = new DecisionGate(() -> clock.nanos);
        int[] piecesAtHold = new int[1];
        int[] piecesHeld = new int[1];
        clock.at(300, () -> {
            piecesAtHold[0] = clock.pieces.size();
            gate.hold();
            gate.interject(() -> {
                piecesHeld[0] = clock.pieces.size();
                gate.close();
            });
        });
        gate.waitOut(5_000, 5_000, gate::closed, clock.sleeper());
        assertEquals(piecesAtHold[0], piecesHeld[0], "no new piece began once held");
        assertEquals(300, clock.ms());
    }
}
