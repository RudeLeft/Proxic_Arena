package net.barnflix.proxic.worker.game.run;

import forge.game.player.Player;

import net.barnflix.proxic.worker.game.lab.LabDeal;
import net.barnflix.proxic.worker.game.lab.LabDice;

import java.util.ArrayList;
import java.util.List;

/**
 * TEST ONLY -- the hands and dice a test asked for.
 */
final class LabHands {

    private final GameHost gameHost;

    LabHands(GameHost gameHost) {
        this.gameHost = gameHost;
    }

    /**
     * TEST ONLY -- arranges each dealt seat's library when Forge fires
     * GameEventGameStarted: after prepareAllZones shuffled it, before
     * GameAction.startGame draws the opening hands (the same thread,
     * synchronously: Forge's EventBus posts on the caller's thread).
     * Once: a restarted game (Karn) is dealt as Forge deals it.
     */
    final class LabDealer {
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
                for (Player player : gameHost.game.getPlayers()) {
                    LabDeal deal = deals.get(gameHost.seatOf(player.getOriginalLobbyPlayer()));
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
                gameHost.failure.compareAndSet(null, e);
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
            forge.game.trigger.TriggerHandler triggers = gameHost.game.getTriggerHandler();
            triggers.setSuppressAllTriggers(true);
            try {
                for (forge.game.card.Card card : cards) {
                    forge.game.card.Card placed =
                            gameHost.game.getAction().moveTo(forge.game.zone.ZoneType.Battlefield, card, null, null);
                    placed.setTapped(false);
                    placed.setSickness(false);
                }
            } finally {
                triggers.setSuppressAllTriggers(false);
            }
        }

        /** Spec 0243 -- the dealt cards into their owner's graveyard, with no trigger. */
        private void putIntoGraveyard(List<forge.game.card.Card> cards) {
            forge.game.trigger.TriggerHandler triggers = gameHost.game.getTriggerHandler();
            triggers.setSuppressAllTriggers(true);
            try {
                for (forge.game.card.Card card : cards) {
                    gameHost.game.getAction().moveTo(forge.game.zone.ZoneType.Graveyard, card, null, null);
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
    final class LabDiceCheck {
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
                gameHost.gameEnd.failRunaway(wrong);
            }
        }
    }
}
