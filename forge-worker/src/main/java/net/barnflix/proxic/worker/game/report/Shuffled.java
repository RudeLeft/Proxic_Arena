package net.barnflix.proxic.worker.game.report;

import forge.game.Game;
import forge.game.card.Card;
import forge.game.event.GameEvent;
import forge.game.event.GameEventCardChangeZone;
import forge.game.event.GameEventShuffle;
import forge.game.player.Player;
import forge.game.zone.ZoneType;

import java.util.HashSet;
import java.util.Set;

/**
 * The library cards a shuffle mixed in since they were last put somewhere:
 * where one lies is nobody's to know, so it is said to be "shuffled" in,
 * never on top, on the bottom or in between. A card put on top AFTER the
 * shuffle (Worldly Tutor) is not one of them. The game thread only.
 */
final class Shuffled {

    private final Game game;
    private final Set<Integer> mixed = new HashSet<>();

    Shuffled(Game game) {
        this.game = game;
    }

    void on(GameEvent event) {
        if (event instanceof GameEventCardChangeZone moved && moved.card() != null) {
            mixed.remove(moved.card().getId());
        } else if (event instanceof GameEventShuffle shuffle) {
            for (Player each : game.getRegisteredPlayers()) {
                if (each.getView().equals(shuffle.player())) {
                    for (Card card : each.getCardsIn(ZoneType.Library)) {
                        mixed.add(card.getId());
                    }
                }
            }
        }
    }

    boolean holds(int cardId) {
        return mixed.contains(cardId);
    }

    void clear() {
        mixed.clear();
    }
}
