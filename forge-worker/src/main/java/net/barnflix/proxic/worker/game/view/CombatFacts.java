package net.barnflix.proxic.worker.game.view;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;

import forge.game.Game;
import forge.game.card.Card;
import forge.game.player.Player;

import java.util.Map;

/**
 * Attackers, blockers and who would die, as they are sent.
 */
final class CombatFacts {

    private CombatFacts() {
    }

    /** Forge's combat, or null outside one. */
    static JsonObject combatOf(Game game, Map<Player, Integer> seatOf) {
        forge.game.combat.Combat combat = game.getCombat();
        if (combat == null || combat.getAttackers().isEmpty()) {
            return null;
        }
        JsonArray attackers = new JsonArray();
        JsonArray blocks = new JsonArray();
        for (Card attacker : combat.getAttackers()) {
            JsonObject a = new JsonObject();
            a.addProperty("id", "card:" + attacker.getId());
            forge.game.GameEntity defender = combat.getDefenderByAttacker(attacker);
            JsonObject target = new JsonObject();
            if (defender instanceof Player player) {
                target.addProperty("player", seatOf.getOrDefault(player, 0));
            } else if (defender instanceof Card card) {
                target.addProperty("object", "card:" + card.getId());
            }
            a.add("target", target);
            attackers.add(a);
            for (Card blocker : combat.getBlockers(attacker)) {
                JsonObject b = new JsonObject();
                b.addProperty("blocker", "card:" + blocker.getId());
                b.addProperty("attacker", "card:" + attacker.getId());
                blocks.add(b);
            }
        }
        JsonObject out = new JsonObject();
        out.add("attackers", attackers);
        out.add("blocks", blocks);
        return out;
    }

    /**
     * Spec 0243 (Phase 12 Decision 106, S8 D) -- a creature whose lethal damage
     * the game counts from its power (Zilortha, Strength Incarnate) and whose
     * power and toughness differ: the damage it dies at and, unless it can't be
     * destroyed, what is left to deal. Public, as her ability is. Deathtouch and
     * toughness 0 are no part of it (CR 704.5f, 704.5h).
     */
    static void diesByPower(JsonObject entry, Card card, int power, int toughness) {
        if (!card.isLethalDamageByPower() || power == toughness) {
            return;
        }
        JsonObject dies = new JsonObject();
        dies.addProperty("at", Math.max(0, card.getLethal()));
        if (!card.hasKeyword(forge.game.keyword.Keyword.INDESTRUCTIBLE)) {
            // At least 1: no damage at all destroys nothing (CR 704.5g).
            dies.addProperty("left", Math.max(1, card.getLethal() - card.getDamage()));
        }
        entry.add("dies", dies);
    }
}
