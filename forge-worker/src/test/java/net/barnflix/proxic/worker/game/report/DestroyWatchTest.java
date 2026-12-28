package net.barnflix.proxic.worker.game.report;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Spec 0129 -- forge-2.0.16 no longer marks a destroyed card; the worker
 * reads GameEventCardDestroyed and the move right after it (DestroyWatch).
 * The Lab's moves, wipes and game-flow scenarios check the same in games.
 */
class DestroyWatchTest {

    @Test
    void theMoveAfterTheDestroyIsTheDestroyedCards() {
        DestroyWatch watch = new DestroyWatch();
        watch.destroyed(false);
        assertTrue(watch.moved("battlefield"), "the destroyed card leaves the battlefield");
        assertFalse(watch.moved("battlefield"), "the mark is used up by that move");
    }

    @Test
    void anyMoveTakesTheMarkAway() {
        DestroyWatch watch = new DestroyWatch();
        watch.destroyed(false);
        assertFalse(watch.moved("hand"), "not from the battlefield: not a destroy");
        assertFalse(watch.moved("battlefield"), "and the mark does not wait for a later card");
    }

    @Test
    void noDestroyNoMark() {
        DestroyWatch watch = new DestroyWatch();
        assertFalse(watch.moved("battlefield"), "a sacrifice, a bounce, zero toughness: not destroyed");
    }

    /** As the 2.0.15 mark: a destroy while the tracker is frozen (state-based actions) is a death. */
    @Test
    void aDestroyWhileTheTrackerIsFrozenIsNotMarked() {
        DestroyWatch watch = new DestroyWatch();
        watch.destroyed(true);
        assertFalse(watch.moved("battlefield"), "lethal damage: told as died, as with forge-2.0.15");
    }
}
