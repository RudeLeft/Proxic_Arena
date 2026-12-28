package net.barnflix.proxic.worker.game.report;

/**
 * Spec 0129 -- which card leaving the battlefield Forge DESTROYED, read from
 * Forge's own events.
 *
 * Up to forge-2.0.15 Forge marked the card itself ({@code
 * CardView.wasDestroyed()}, "for animation") before moving it, and the
 * worker read that mark: a move's why "destroyed" (GameHost) and the play
 * log's "was destroyed" (PlayLog). forge-2.0.16 removed the mark. What
 * Forge still says is {@code GameEventCardDestroyed} -- with no card in it
 * -- fired by {@code GameAction.destroy} after the destroy is no longer
 * replaced (regeneration, indestructible and "destroy instead" have all
 * returned by then) and just before that same call moves the card
 * ({@code sacrificeDestroy -> moveToGraveyard}), with only trigger
 * collection in between. So the next card move Forge reports is the
 * destroyed card's own; every move takes the mark away, so it can never
 * fall on a later one.
 *
 * What the worker told with 2.0.15 is kept. Forge set that mark
 * on the card's view, and a view change made while Forge's tracker is
 * frozen is held back until it thaws -- and Forge freezes it while it
 * checks state-based actions ({@code GameAction.checkStateEffects}). So a
 * card those destroyed (lethal damage, deathtouch: {@code destroy} from
 * {@code desCreats}) or put into the graveyard (zero toughness, the legend
 * rule) moved with no mark and was told as "died"; only a destroy by a
 * spell or ability (Murder, Wrath of God) was "destroyed". A destroy event
 * fired while the tracker is frozen is therefore not marked: Pyroclasm's
 * creatures still "died" (check-wipes), Wrath's are "destroyed".
 */
public final class DestroyWatch {

    private boolean pending;

    /**
     * Forge fired GameEventCardDestroyed: its card moves next -- marked only
     * when Forge's tracker was not frozen ({@code Tracker.isFrozen}), as the
     * 2.0.15 mark was.
     */
    public void destroyed(boolean trackerFrozen) {
        pending = !trackerFrozen;
    }

    /**
     * A card move Forge just reported, from the zone named: true when it is
     * the destroyed card leaving the battlefield. Every move clears the mark.
     */
    public boolean moved(String from) {
        boolean destroyed = pending && "battlefield".equals(from);
        pending = false;
        return destroyed;
    }
}
