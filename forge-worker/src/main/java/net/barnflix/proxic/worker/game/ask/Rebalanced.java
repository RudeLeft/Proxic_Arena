package net.barnflix.proxic.worker.game.ask;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonPrimitive;

import java.util.Collection;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Spec 0245 (Phase 12 Decision 107 S10) -- MTG Arena's rebalanced cards. Forge
 * tells them from the printed card by "A-" before the name ("A-Cauldron
 * Familiar"), in every sentence that names one; a player reads the real name,
 * and the card says `rebalanced` so its window can tell it differs (and the
 * server can find its picture, filed under the "A-" name).
 *
 * Kept as they are: the cards a "name a card" window offers and the name a
 * Pithing Needle was told, where the two are different names; a player's own
 * name; the engine's log (the game's record, for the admin).
 */
public final class Rebalanced {

    private Rebalanced() {
    }

    /** "A-" before a capital, not inside a word. No printed card's text has it. */
    private static final Pattern MARK = Pattern.compile("(?<![\\p{L}\\p{N}_-])A-(?=\\p{Lu})");
    private static final Set<String> FRAMES = Set.of(
            "MATCH_SNAPSHOT", "MATCH_STEP", "DECISION_REQUEST", "GAME_ENDED");
    /** Keys whose words must tell the two cards apart, or are a player's own. */
    private static final Set<String> KEPT = Set.of("chosenNames", "displayName");

    /** Whether [frame], written as [text], has to be read by {@link #plain} at all. */
    public static boolean touches(String type, String text) {
        return text.contains("A-") && FRAMES.contains(type);
    }

    /** [frame] as players read it; [players]: their names, never shortened. */
    public static JsonObject plain(JsonObject frame, Collection<String> players) {
        boolean naming = frame.has("kind") && "chooseCardName".equals(String.valueOf(text(frame.get("kind"))));
        JsonObject out = new JsonObject();
        for (Map.Entry<String, JsonElement> field : frame.entrySet()) {
            boolean kept = naming && ("options".equals(field.getKey()) || "refused".equals(field.getKey()));
            out.add(field.getKey(), kept ? field.getValue() : plain(field.getValue(), players));
        }
        return out;
    }

    private static String text(JsonElement value) {
        return value.isJsonPrimitive() ? value.getAsString() : null;
    }

    private static JsonElement plain(JsonElement value, Collection<String> players) {
        if (value.isJsonObject()) {
            JsonObject from = value.getAsJsonObject();
            JsonObject out = new JsonObject();
            for (Map.Entry<String, JsonElement> field : from.entrySet()) {
                out.add(field.getKey(), KEPT.contains(field.getKey()) ? field.getValue()
                        : plain(field.getValue(), players));
            }
            for (String key : new String[] {"name", "printedName"}) {
                if (from.has(key) && from.get(key).isJsonPrimitive()
                        && !from.get(key).equals(out.get(key)) && from.get(key).getAsString().startsWith("A-")) {
                    out.addProperty("rebalanced", true);
                }
            }
            return out;
        }
        if (value.isJsonArray()) {
            JsonArray out = new JsonArray();
            value.getAsJsonArray().forEach(one -> out.add(plain(one, players)));
            return out;
        }
        if (value.isJsonPrimitive() && value.getAsJsonPrimitive().isString()) {
            String said = value.getAsString();
            String plain = plain(said, players);
            return plain.equals(said) ? value : new JsonPrimitive(plain);
        }
        return value;
    }

    /** "A-Cauldron Familiar can't block." as "Cauldron Familiar can't block."; "A-Team" the player stays. */
    static String plain(String text, Collection<String> players) {
        if (!text.contains("A-")) {
            return text;
        }
        return MARK.matcher(text).replaceAll(found -> {
            for (String player : players) {
                if (player.startsWith("A-") && text.startsWith(player, found.start())) {
                    return "A-";
                }
            }
            return "";
        });
    }
}
