package net.barnflix.proxic.worker.game.run;

import forge.game.Game;
import forge.game.player.Player;

import net.barnflix.proxic.worker.game.combat.CombatDamage;
import net.barnflix.proxic.worker.game.report.LifeChanges;
import net.barnflix.proxic.worker.game.view.Spent;

import java.util.ArrayList;
import java.util.List;

/**
 * Every damage and life change of the game, as the engine tells it.
 */
final class DamageWatch {

    private final GameHost gameHost;

    DamageWatch(GameHost gameHost) {
        this.gameHost = gameHost;
    }

    /**
     * Damage dealt since the last snapshot round, as Forge reported it.
     * Snapshots go out with every question and each combat damage step
     * gives priority, so one round's hits are one wave: the first-strike
     * step and the regular step arrive separately.
     */
    final java.util.List<com.google.gson.JsonObject> damageDealt =
            java.util.Collections.synchronizedList(new java.util.ArrayList<>());

    final class DamageLog {
        @com.google.common.eventbus.Subscribe
        public void on(forge.game.event.GameEvent event) {
            if (event instanceof forge.game.event.GameEventTurnPhase step) {
                lifeChanges.stepBegan();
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
                    gameHost.boardSender.publishSnapshots();
                    // A damage step begins -- Forge's combat as
                    // it stands now, before anyone dies, is who fights whom.
                    beginDamageStep(CombatDamage.stepOf(phase));
                } else if (gameHost.stops.active()) {
                    // With stops, most steps ask nobody, so each
                    // step is announced -- the step bar walks through them
                    // instead of jumping from one question to the next. Just
                    // the step, not the whole board (publishStep).
                    Game current = gameHost.game;
                    if (current != null) {
                        gameHost.publishStep(current);
                    }
                }
                return;
            }
            if (event instanceof forge.game.event.GameEventSpellResolved && damageStep != null) {
                // Something resolved: the step's combat damage, if any, is long
                // dealt (all of it prevented, else it was sent at the first
                // priority). What follows is not combat damage.
                synchronized (damageDealt) {
                    if (damageDealt.isEmpty() && gameHost.movesWatch.preventing.isEmpty()) {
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
                // A fight or bite spell's hit, as the
                // spell resolving says (never a combat step's).
                String fight = damageStep == null ? Spent.fightKind(gameHost.game, hit.source()) : null;
                if (fight != null && hit.source() != null) {
                    synchronized (gameHost.movesWatch.spellFights) {
                        Spent.addFight(gameHost.movesWatch.spellFights, fight, "card:" + hit.source().getId(),
                                "card:" + hit.card().getId());
                    }
                }
            } else if (event instanceof forge.game.event.GameEventPlayerLivesChanged lives) {
                lifeChanged(lives);
            } else if (event instanceof forge.game.event.GameEventPlayerPoisoned poisoned) {
                // Poison, told as poison (never as life).
                Integer seat = gameHost.seatOfPlayer(poisoned.receiver());
                if (seat != null) {
                    lifeChanges.poisoned(seat, poisoned.amount(), damageStep != null);
                }
            } else if (event instanceof forge.game.event.GameEventPlayerDamaged hit && hit.amount() > 0) {
                Game current = gameHost.game;
                if (current == null) {
                    return;
                }
                for (Player player : current.getRegisteredPlayers()) {
                    if (player.getId() == hit.target().getId()) {
                        Integer seat = gameHost.seatOf.get(player.getOriginalLobbyPlayer());
                        com.google.gson.JsonObject target = new com.google.gson.JsonObject();
                        target.addProperty("player", seat == null ? 0 : seat);
                        com.google.gson.JsonObject entry = record(hit.source(), target, hit.amount());
                        // (the bug) Forge marks an infect hit, which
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
         * Every life change, with its kind and source (LifeChanges);
         * and, in a combat damage step, lifelink's gains for the fights.
         */
        private void lifeChanged(forge.game.event.GameEventPlayerLivesChanged lives) {
            Integer changedSeat = gameHost.seatOfPlayer(lives.player());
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
            // Lifelink -- Forge gains the life right after
            // the lifelinker's own damage (GameAction.dealDamage), so the
            // source is the last hit's, when its controller gained exactly
            // what it dealt; otherwise the gain is told without a source.
            Game current = gameHost.game;
            if (current == null) {
                return;
            }
            for (Player player : current.getRegisteredPlayers()) {
                if (player.getId() != lives.player().getId()) {
                    continue;
                }
                Integer seat = gameHost.seatOf.get(player.getOriginalLobbyPlayer());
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
            Game current = gameHost.game;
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
     * The combat damage step under way:
     * "first-strike" or "regular" from the moment it begins until its damage
     * is sent, else null. Its damage is the first wave sent after it begins
     * (the step deals all of it at once, before anyone gets priority); the
     * questions Forge asks while assigning it carry no damage yet.
     */
    volatile String damageStep;
    /** Forge's combat when the step began: who fights whom (CombatDamage). */
    com.google.gson.JsonArray stepFights;
    /** Each attacker of a planeswalker or battle, and how much damage history it had then. */
    private final java.util.Map<forge.game.card.Card, Integer> walkerAttackers = new java.util.IdentityHashMap<>();
    /** Life gained while the step's damage was dealt (lifelink). */
    final java.util.List<com.google.gson.JsonObject> lifeGained =
            java.util.Collections.synchronizedList(new java.util.ArrayList<>());
    /** Every life and poison change since the last round. */
    final LifeChanges lifeChanges = new LifeChanges();
    /** The source of the last hit recorded: a lifelink gain follows its source's hits. */
    private volatile forge.game.card.CardView lastSource;

    /** A combat damage step's damage that no board has told yet. */
    boolean combatUntold() {
        synchronized (damageDealt) {
            return damageStep != null && !damageDealt.isEmpty();
        }
    }

    void beginDamageStep(String step) {
        damageStep = null;
        stepFights = null;
        walkerAttackers.clear();
        lifeGained.clear();
        lastSource = null;
        Game current = gameHost.game;
        forge.game.combat.Combat combat = current == null ? null : current.getCombat();
        if (step == null || combat == null || combat.getAttackers().isEmpty()) {
            return;
        }
        java.util.Map<Player, Integer> seats = gameHost.boardSender.seatsByPlayer(current);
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
     * Combat damage to a planeswalker or battle that is not a
     * creature, from each of its attackers' damage history (Forge's record:
     * CardDamageHistory.getAllDmgInstances, and Game.getDamageLKI for what
     * each instance hit). Public API, no reflection. A creature (a
     * planeswalker made one) has its hit already, from GameEventCardDamaged.
     */
    void walkerHits(Game current) {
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
}
