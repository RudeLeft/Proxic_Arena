package net.barnflix.proxic.worker.game.report;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import forge.game.card.Card;
import forge.game.card.CardView;
import forge.game.player.Player;
import forge.game.player.PlayerView;

import java.util.ArrayList;
import java.util.List;

/**
 * The play log's lines about combat, damage and life.
 */
final class CombatLines {

    private final PlayLog log;

    CombatLines(PlayLog log) {
        this.log = log;
    }

    void attacked(forge.game.event.GameEventAttackersDeclared attack) {
        int by = log.seat(attack.player());
        attack.attackersMap().asMap().forEach((defender, attackers) -> {
            if (attackers.isEmpty()) {
                return;
            }
            PlayLog.Fact fact = log.fact("combat");
            if (defender instanceof PlayerView who) {
                log.addPlayer(fact, log.seat(who));
            } else if (defender instanceof CardView card) {
                log.addCard(fact, log.find(card), card);
            } else {
                log.addHidden(fact);
            }
            for (CardView attacker : attackers) {
                log.addCard(fact, log.find(attacker), attacker);
            }
            fact.phrase = (s, items) -> {
                JsonArray out = new JsonArray();
                out.add(PlayLog.player(by));
                PlayLog.text(out, " attacked ");
                PlayLog.part(out, items.get(0), "a permanent");
                PlayLog.text(out, " with ");
                PlayLog.list(out, items.subList(1, items.size()), "a face-down creature", "face-down creatures");
                return out;
            };
            log.add(fact);
        });
    }

    void blocked(forge.game.event.GameEventBlockersDeclared blocks) {
        forge.game.combat.Combat combat = log.game.getCombat();
        Player defending = log.playerOf(blocks.defendingPlayer());
        if (combat == null || defending == null) {
            return;
        }
        int who = log.seat(defending);
        boolean attacked = false;
        boolean any = false;
        for (Card attacker : combat.getAttackers()) {
            forge.game.GameEntity defender = combat.getDefenderByAttacker(attacker);
            Player target = defender instanceof Player p ? p
                    : defender instanceof Card c ? c.getController() : null;
            if (target != defending) {
                continue;
            }
            attacked = true;
            List<Card> blockers = new ArrayList<>();
            for (Card blocker : combat.getBlockers(attacker)) {
                if (blocker.getController() == defending) {
                    blockers.add(blocker);
                }
            }
            if (blockers.isEmpty()) {
                continue;
            }
            any = true;
            PlayLog.Fact fact = log.fact("combat");
            log.addCard(fact, attacker, null);
            for (Card blocker : blockers) {
                log.addCard(fact, blocker, null);
            }
            fact.phrase = (s, items) -> {
                JsonArray out = new JsonArray();
                out.add(PlayLog.player(who));
                PlayLog.text(out, " blocked ");
                PlayLog.part(out, items.get(0), "a face-down creature");
                PlayLog.text(out, " with ");
                PlayLog.list(out, items.subList(1, items.size()), "a face-down creature", "face-down creatures");
                return out;
            };
            log.add(fact);
        }
        if (attacked && !any) {
            PlayLog.Fact fact = log.fact("combat");
            fact.phrase = (s, items) -> {
                JsonArray out = new JsonArray();
                out.add(PlayLog.player(who));
                PlayLog.text(out, " did not block");
                return out;
            };
            log.add(fact);
        }
    }

    void damage(CardView source, int amount, java.util.function.Consumer<PlayLog.Fact> target, int playerHit) {
        Card from = log.find(source);
        PlayLog.Fact fact = log.fact("damage");
        fact.key = "damage:" + (source == null ? "none" : source.getId()) + ":" + amount;
        if (source != null) {
            log.addCard(fact, from, source);
        } else {
            log.addHidden(fact);
        }
        target.accept(fact);
        // Spec 0113 (W1-173) -- no source at all is "something", never a creature.
        String unseen = source == null ? "something" : "a face-down creature";
        fact.phrase = (s, items) -> {
            JsonArray out = new JsonArray();
            // Item 0 of a merged run is every source again: show the first.
            PlayLog.part(out, items.get(0), unseen);
            PlayLog.text(out, " dealt " + amount + " damage to ");
            List<JsonElement> targets = new ArrayList<>();
            for (int i = 1; i < items.size(); i += 2) {
                targets.add(items.get(i));
            }
            PlayLog.list(out, targets, "a face-down creature", "face-down creatures");
            return out;
        };
        // A life loss Forge reported first is this damage: one line, with the total.
        if (playerHit > 0 && !log.pending.isEmpty()) {
            PlayLog.Fact last = log.pending.get(log.pending.size() - 1);
            if (last.lossSeat == playerHit && last.lossAmount == amount) {
                log.pending.remove(log.pending.size() - 1);
                last.life.forEach(fact.life::add);
            }
        }
        log.add(fact);
    }

    void lifeChanged(forge.game.event.GameEventPlayerLivesChanged lives) {
        int who = log.seat(lives.player());
        int change = lives.newLives() - lives.oldLives();
        if (change == 0) {
            return;
        }
        JsonObject total = new JsonObject();
        total.addProperty("seat", who);
        total.addProperty("total", lives.newLives());
        log.settleLast();
        if (change < 0 && !log.pending.isEmpty()) {
            // Damage Forge reported first: the total goes on its line.
            PlayLog.Fact last = log.pending.get(log.pending.size() - 1);
            if (last.key != null && last.key.startsWith("damage:") && last.key.endsWith(":" + (-change))
                    && hitsPlayer(last, who)) {
                last.life.add(total);
                return;
            }
        }
        PlayLog.Fact fact = log.fact("life");
        fact.life.add(total);
        int amount = Math.abs(change);
        if (change < 0) {
            fact.lossSeat = who;
            fact.lossAmount = amount;
        }
        fact.phrase = (s, items) -> {
            JsonArray out = new JsonArray();
            out.add(PlayLog.player(who));
            PlayLog.text(out, (change > 0 ? " gained " : " lost ") + amount + " life");
            return out;
        };
        log.add(fact);
    }

    private static boolean hitsPlayer(PlayLog.Fact fact, int seat) {
        for (List<JsonElement> items : fact.items.values()) {
            for (JsonElement item : items) {
                if (item != null && item.isJsonObject() && item.getAsJsonObject().has("player")
                        && item.getAsJsonObject().get("player").getAsInt() == seat) {
                    return true;
                }
            }
            return false;
        }
        return false;
    }
}
