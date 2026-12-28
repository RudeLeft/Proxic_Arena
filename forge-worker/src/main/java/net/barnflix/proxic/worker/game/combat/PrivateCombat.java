package net.barnflix.proxic.worker.game.combat;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import java.util.Set;

/**
 * Spec 0177 (Phase 12 Standard 4 item 5, Decision 39: "unfinished picks
 * private until sent") -- while a player is still declaring attackers (or
 * blockers), Forge already holds each one in its combat as the player adds
 * it, and takes it out again when the player takes it back. Every other
 * board (the other player's and the public view) is drawn as if none were
 * declared yet: no combat entry for them and no "attacking" / "blocking"
 * flag on their cards. The declaring player's own board shows them. Once
 * the game accepts the declaration, the next board shows them to everyone.
 * The rules are untouched: only what another viewer is told, and only
 * until the declaration is done.
 */
public final class PrivateCombat {

    private PrivateCombat() {
    }

    /** Who is declaring, and which half of combat: null when nobody is. */
    public record Declaring(int seat, boolean blocks) {
    }

    /**
     * [snapshot] for a viewer who is not the one declaring: the attackers
     * (or blockers) in [ids] taken out, as if not declared yet.
     */
    public static void hide(JsonObject snapshot, Set<String> ids, boolean blocks) {
        if (ids.isEmpty()) {
            return;
        }
        JsonElement field = snapshot.get("battlefield");
        if (field != null && field.isJsonArray()) {
            for (JsonElement each : field.getAsJsonArray()) {
                JsonObject card = each.getAsJsonObject();
                JsonElement id = card.get("id");
                if (id != null && ids.contains(id.getAsString())) {
                    card.addProperty(blocks ? "blocking" : "attacking", false);
                }
            }
        }
        JsonElement fight = snapshot.get("combat");
        if (fight == null || !fight.isJsonObject()) {
            return;
        }
        JsonObject combat = fight.getAsJsonObject();
        JsonArray blocksKept = new JsonArray();
        for (JsonElement each : combat.getAsJsonArray("blocks")) {
            JsonObject block = each.getAsJsonObject();
            String key = blocks ? "blocker" : "attacker";
            if (!ids.contains(block.get(key).getAsString())) {
                blocksKept.add(block);
            }
        }
        combat.add("blocks", blocksKept);
        if (!blocks) {
            JsonArray attackersKept = new JsonArray();
            for (JsonElement each : combat.getAsJsonArray("attackers")) {
                if (!ids.contains(each.getAsJsonObject().get("id").getAsString())) {
                    attackersKept.add(each);
                }
            }
            if (attackersKept.isEmpty()) {
                snapshot.remove("combat");
                return;
            }
            combat.add("attackers", attackersKept);
        }
    }
}
