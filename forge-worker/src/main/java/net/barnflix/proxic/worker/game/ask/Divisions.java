package net.barnflix.proxic.worker.game.ask;

import forge.game.player.Player;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.run.DecisionGate;
import net.barnflix.proxic.worker.game.view.ViewerSnapshot;

import java.util.List;

/**
 * Dividing damage, counters or a shield among what was chosen.
 */
final class Divisions {

    private final MatchController seat;
    private final Player player;

    Divisions(MatchController seat) {
        this.seat = seat;
        this.player = seat.getPlayer();
    }

    /**
     * Phase 9 Amendment 14 -- the split, once every target is chosen: each
     * target but the last is asked its share in the order chosen, from 1
     * up to what leaves 1 for each target after it; the last takes the
     * rest (finishDivision). Every question carries the whole split
     * (arrange.divide) so the page can show it as one window and answer
     * them all from it. One target takes it all, unasked.
     */
    boolean divideAll(SpellAbility ability) {
        if (!ability.isDividedAsYouChoose() || ability.getStillToDivide() <= 0) {
            return true;
        }
        java.util.List<forge.game.GameObject> chosen = new java.util.ArrayList<>(ability.getTargets());
        int total = ability.getStillToDivide();
        com.google.gson.JsonArray targets = new com.google.gson.JsonArray();
        for (forge.game.GameObject target : chosen) {
            com.google.gson.JsonObject one = new com.google.gson.JsonObject();
            if (target instanceof forge.game.card.Card card) {
                one.addProperty("object", "card:" + card.getId());
                if (card.isPlaneswalker()) {
                    one.addProperty("lethal", card.getCurrentLoyalty());
                } else if (card.isCreature()) {
                    one.addProperty("lethal", Math.max(0, card.getLethalDamage()));
                }
            } else if (target instanceof Player who) {
                one.addProperty("object", seat.host.questionFacts.objectIdOf("target:player:" + who.getId()));
            }
            targets.add(one);
        }
        for (int i = 0; i < chosen.size() - 1; i++) {
            int after = chosen.size() - 1 - i;
            if (!divide(ability, chosen.get(i), ability.getStillToDivide() - after, total, targets, i)) {
                return false;
            }
        }
        return finishDivision(ability);
    }

    /**
     * How much of a divided amount goes to `target` -- Forge's own
     * question (InputSelectTargets' "Select how much damage to deal
     * to ..."), in divideWords' words (spec 0113 W1-184): 1 up to [most].
     * One possible answer is not asked. Returns false if the player
     * backs out.
     */
    private boolean divide(SpellAbility ability, forge.game.GameObject target, int most, int total,
            com.google.gson.JsonArray targets, int at) {
        int left = ability.getStillToDivide();
        if (left <= 0) {
            return true;
        }
        if (most <= 1) {
            ability.addDividedAllocation(target, 1);
            return true;
        }
        String verb = switch (String.valueOf(ability.getApi())) {
            case "DealDamage" -> "damage to deal to ";
            case "PreventDamage" -> "damage to prevent to ";
            case "PutCounter" -> "counters to put on ";
            default -> "to distribute to ";
        };
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        com.google.gson.JsonArray values = new com.google.gson.JsonArray();
        for (int amount = 1; amount <= most; amount++) {
            labels.put("divide:" + amount, String.valueOf(amount));
            values.add(amount);
        }
        com.google.gson.JsonObject split = new com.google.gson.JsonObject();
        split.addProperty("total", total);
        split.addProperty("what", verb.startsWith("damage") ? "damage"
                : verb.startsWith("counters") ? "counters" : "amount");
        split.add("targets", targets);
        split.addProperty("at", at);
        split.add("values", values);
        com.google.gson.JsonObject how = new com.google.gson.JsonObject();
        how.add("divide", split);
        seat.host.questionFacts.offerSubject(ability);
        // Spec 0113 (W1-184) -- "How much damage goes to Bob? (Five left to divide.)"
        String prompt = ActionWords.divideWords(String.valueOf(ability.getApi()), target instanceof forge.game.card.Card card
                ? ViewerSnapshot.nameFor(card, player.getView()) : String.valueOf(target), left);
        try {
            String choice = seat.askArranged(how, "divideAsYouChoose", new java.util.ArrayList<>(labels.keySet()),
                    true, prompt, labels);
            if (DecisionGate.PASS.equals(choice)) {
                return false; // the game is over
            }
            ability.addDividedAllocation(target, Integer.parseInt(choice.substring("divide:".length())));
            return true;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        }
    }

    /**
     * Whatever is still undivided when targeting stops goes to the last
     * target chosen: all of it must be assigned (rule 601.2d), and with
     * no more targets there is nowhere else for it.
     */
    private static boolean finishDivision(SpellAbility ability) {
        if (!ability.isDividedAsYouChoose() || ability.getStillToDivide() <= 0) {
            return true;
        }
        java.util.List<forge.game.GameObject> chosen = new java.util.ArrayList<>(ability.getTargets());
        if (chosen.isEmpty()) {
            return true;
        }
        forge.game.GameObject last = chosen.get(chosen.size() - 1);
        Integer already = ability.getDividedValue(last);
        ability.addDividedAllocation(last, (already == null ? 0 : already) + ability.getStillToDivide());
        return true;
    }

    /**
     * Dividing a damage-prevention shield -- Harm's Way, Shining Shoal,
     * Refraction Trap: when one source would damage several of yours at
     * once and the shield cannot cover it all. A port of Forge's human
     * controller (its "assign" dialog): how much of the shield each one
     * gets, up to the damage it would take; the last takes what is left.
     * Was a loud stub.
     */
    public java.util.Map<forge.game.GameEntity, Integer> divideShield(forge.game.card.Card effectSource,
            java.util.Map<forge.game.GameEntity, Integer> affected, int shieldAmount) {
        java.util.Map<forge.game.GameEntity, Integer> result = new java.util.LinkedHashMap<>();
        List<forge.game.GameEntity> order = new java.util.ArrayList<>(affected.keySet());
        int left = shieldAmount;
        // Forge's shield is an effect card named "Harm's Way (56)'s Effect":
        // the card that made it is the name a player knows.
        forge.game.card.Card maker = effectSource == null ? null
                : effectSource.getEffectSource() != null ? effectSource.getEffectSource() : effectSource;
        String source = maker == null ? "The shield" : maker.getName();
        for (int i = 0; i < order.size() && left > 0; i++) {
            forge.game.GameEntity entity = order.get(i);
            int most = Math.min(left, affected.get(entity));
            if (i == order.size() - 1) {
                result.put(entity, most);
                break;
            }
            String who = entity instanceof forge.game.card.Card card
                    ? ViewerSnapshot.nameFor(card, player.getView()) : String.valueOf(entity);
            List<String> amounts = new java.util.ArrayList<>();
            for (int amount = 0; amount <= most; amount++) {
                amounts.add(String.valueOf(amount));
            }
            // Spec 0113 (W1-206) -- "Harm's Way prevents 2 damage. How much goes to Bob? (2 left; it would take 3.)"
            int picked = Math.max(0, seat.askIndex("divideShield", amounts, true, source + " prevents " + shieldAmount
                    + " damage. How much goes to " + who + "? (" + left + " left; it would take "
                    + affected.get(entity) + ".)"));
            if (picked > 0) {
                result.put(entity, picked);
            }
            left -= picked;
        }
        return result;
    }
}
