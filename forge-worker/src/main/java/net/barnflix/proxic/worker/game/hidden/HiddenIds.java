package net.barnflix.proxic.worker.game.hidden;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import net.barnflix.proxic.worker.game.report.PlayLog;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * No seat is ever sent a live id for a card in a zone hidden from it
 * (AGENTS HID-001, HID-005). Krark, the Thumbless shows why: a lost flip
 * returns Alice's Lightning Bolt from the stack to her hand, and without
 * this Bob's snapshot of that round would still point at it -- in its
 * move, in the payment made for it, in a play log line.
 *
 * A card's id is stable for the whole match, across zones,
 * so an id is a handle on the card wherever it
 * goes. The board's own lists already hold only what the viewer may see
 * (Forge's visibility, ViewerSnapshot); the history that travels with them
 * -- the round's moves, the last payments, the dice rolled, the latest
 * action report, the damage wave, the play log -- was written while the
 * card was public, and the card may be in a hand or a library by the time
 * the round is sent. Its name, its reason and its place stay (they were
 * public); its id goes.
 *
 * Hidden here means what the board cannot show this viewer: every library,
 * every sideboard but the viewer's own, and every hand but the viewer's own
 * -- less any card the snapshot's own
 * lists do show it (`otherHands`: Forge's own permission, Mindslaver or a
 * revealed hand). A card that no longer exists (a token gone from the
 * battlefield) is in no hidden zone, and keeps its id: the page still flies
 * it to the graveyard (its why, "died", for the shatter).
 */
public final class HiddenIds {

    private HiddenIds() {
    }

    private static final Pattern CARD = Pattern.compile("card:\\d+");

    /**
     * The snapshot lists that ARE the board: what is in them, the viewer sees.
     *
     * Not `stack` or `copying`: their entries are stack objects ("stack:N",
     * "copying:N"), and an entry's `source` is a reference to a card, not
     * that card on view. A spell's card is in the stack zone, hidden from
     * no one; an ability's card can be anywhere -- found 2026-11-16 by
     * check-hidden-tops on the loyalty deck: Sensei's Divining Top's "draw,
     * then put it on top of its owner's library" resolved under two of its
     * own "look at the top three", and those two entries' `source` kept the
     * Top's id, now the library's top card, in the opponent's board and,
     * through it, in every payment made for it. The entry keeps its name,
     * owner and words; the id goes.
     */
    private static final List<String> BOARD = List.of(
            "battlefield", "hand", "otherHands", "casting", "graveyard", "exile", "command",
            // A library's top card, sent only to a viewer Forge lets see it.
            "libraryTop",
            // The viewer's own sideboard (sent to its owner alone) and
            // the chosen companions (public, in the command zone).
            "sideboard", "companions",
            // Each commander, with an id only while this viewer can see the card.
            "commanders");

    /** A move's fields that travel only with its card (Moves.forViewer). */
    private static final List<String> WITH_CARD = List.of("why", "into", "spent");

    /**
     * The ids of the cards in zones [viewer] (null: a spectator) cannot see:
     * every player's library, every hand but the viewer's own. [players]
     * maps each player's cards by zone: {hand, library} -> card ids.
     */
    public static Set<String> hiddenZones(Map<Integer, Map<String, List<Integer>>> players, Integer viewer) {
        Set<String> out = new HashSet<>();
        for (Map.Entry<Integer, Map<String, List<Integer>>> player : players.entrySet()) {
            for (Map.Entry<String, List<Integer>> zone : player.getValue().entrySet()) {
                // A sideboard is hidden as a hand is: from all but its owner.
                boolean hidden = "library".equals(zone.getKey())
                        || (("hand".equals(zone.getKey()) || "sideboard".equals(zone.getKey()))
                                && !player.getKey().equals(viewer));
                if (hidden) {
                    zone.getValue().forEach(id -> out.add("card:" + id));
                }
            }
        }
        return out;
    }

    /** Forge's hands and libraries, by seat, for [hiddenZones]. */
    public static Map<Integer, Map<String, List<Integer>>> zonesOf(forge.game.Game game,
            Map<forge.game.player.Player, Integer> seats) {
        Map<Integer, Map<String, List<Integer>>> out = new java.util.LinkedHashMap<>();
        for (forge.game.player.Player player : game.getRegisteredPlayers()) {
            Integer seat = seats.get(player);
            Map<String, List<Integer>> zones = new java.util.LinkedHashMap<>();
            zones.put("hand", ids(player.getCardsIn(forge.game.zone.ZoneType.Hand)));
            zones.put("library", ids(player.getCardsIn(forge.game.zone.ZoneType.Library)));
            zones.put("sideboard", ids(player.getCardsIn(forge.game.zone.ZoneType.Sideboard)));
            // A player with no seat (none today) is nobody's own hand: hidden from all.
            out.put(seat == null ? -1 - out.size() : seat, zones);
        }
        return out;
    }

    private static List<Integer> ids(Iterable<forge.game.card.Card> cards) {
        List<Integer> out = new ArrayList<>();
        cards.forEach(c -> out.add(c.getId()));
        return out;
    }

    /**
     * The owner's choice: a report card's
     * link to the card on the table (`table`, ActionReports) stays only while
     * THIS snapshot's own board lists show that card: the [BOARD] lists'
     * cards' own ids (battlefield, hand, otherHands, casting, graveyard,
     * exile, command, libraryTop) -- never the stack's, never a card in a
     * hidden zone -- and only on a card the reader may identify (`known`: a
     * face-down card on view stays a back; found by check-hidden-tops on a
     * Hideaway card). Every other link is removed, in the newest report and
     * each gathered one. Returns how many were removed.
     */
    public static int keepTableLinks(JsonObject snapshot) {
        JsonElement action = snapshot.get("action");
        if (action == null || !action.isJsonObject()) {
            return 0;
        }
        Set<String> onBoard = boardCardIds(snapshot);
        int removed = dropLinks(action.getAsJsonObject(), onBoard);
        JsonElement gathered = action.getAsJsonObject().get("gathered");
        if (gathered != null && gathered.isJsonArray()) {
            for (JsonElement one : gathered.getAsJsonArray()) {
                if (one.isJsonObject()) {
                    removed += dropLinks(one.getAsJsonObject(), onBoard);
                }
            }
        }
        return removed;
    }

    /** The ids of the cards the board lists hold (each entry's own `id`, not anything inside it). */
    static Set<String> boardCardIds(JsonObject snapshot) {
        Set<String> out = new HashSet<>();
        for (String list : BOARD) {
            JsonElement zone = snapshot.get(list);
            if (zone == null || !zone.isJsonArray()) {
                continue;
            }
            for (JsonElement card : zone.getAsJsonArray()) {
                if (card.isJsonObject() && card.getAsJsonObject().has("id")) {
                    JsonElement id = card.getAsJsonObject().get("id");
                    if (id.isJsonPrimitive()) {
                        out.add(id.getAsString());
                    }
                }
            }
        }
        return out;
    }

    private static int dropLinks(JsonObject report, Set<String> onBoard) {
        JsonElement cards = report.get("cards");
        if (cards == null || !cards.isJsonArray()) {
            return 0;
        }
        int removed = 0;
        for (JsonElement card : cards.getAsJsonArray()) {
            if (!card.isJsonObject()) {
                continue;
            }
            JsonObject entry = card.getAsJsonObject();
            JsonElement link = entry.get("table");
            JsonElement known = entry.get("known");
            boolean identified = known != null && known.isJsonPrimitive() && known.getAsBoolean();
            if (link != null && !(identified && link.isJsonPrimitive() && onBoard.contains(link.getAsString()))) {
                entry.remove("table");
                removed++;
            }
        }
        return removed;
    }

    /** Every card id the snapshot's board lists carry (any `id` or `source` inside them; not the stack's). */
    static Set<String> shown(JsonObject snapshot) {
        Set<String> out = new HashSet<>();
        for (String list : BOARD) {
            JsonElement zone = snapshot.get(list);
            if (zone != null) {
                out.addAll(PlayLog.cardIds(zone));
            }
        }
        return out;
    }

    /**
     * Removes from [snapshot], wherever it sits, every card id in [hidden]
     * that its board does not show. A move that loses its card loses what
     * travels only with a card (why, into, spent); a mana that loses its
     * source says "unseen" (the page flies no ball from it); an id in a list
     * is dropped from the list. Returns how many were removed.
     */
    public static int strip(JsonObject snapshot, Set<String> hidden) {
        Set<String> drop = new HashSet<>(hidden);
        drop.removeAll(shown(snapshot));
        if (drop.isEmpty()) {
            return 0;
        }
        return standIns(snapshot, drop) + walk(snapshot, null, drop);
    }

    /**
     * The cards Forge showed this viewer (`reveal`, Goblin
     * Ringleader's four) stay in the tray when they have gone on to a hand
     * or a library -- that is the reveal's point -- but under a stand-in id,
     * "reveal:KEY:I", never the card's own, as the action report's
     * cards are sent ("action:N:I"). Their names and
     * pictures (by name and printing, MatchArt) stay. With the id removed
     * altogether the page would drop every card, and the tray with them.
     */
    private static int standIns(JsonObject snapshot, Set<String> drop) {
        JsonElement reveal = snapshot.get("reveal");
        if (reveal == null || !reveal.isJsonObject()) {
            return 0;
        }
        JsonElement cards = reveal.getAsJsonObject().get("cards");
        JsonElement key = reveal.getAsJsonObject().get("key");
        if (cards == null || !cards.isJsonArray()) {
            return 0;
        }
        String prefix = "reveal:" + (key != null && key.isJsonPrimitive() ? key.getAsString() : "") + ":";
        int replaced = 0;
        JsonArray list = cards.getAsJsonArray();
        for (int i = 0; i < list.size(); i++) {
            if (list.get(i).isJsonObject() && dropped(list.get(i).getAsJsonObject().get("id"), drop)) {
                list.get(i).getAsJsonObject().addProperty("id", prefix + i);
                replaced++;
            }
        }
        return replaced;
    }

    private static boolean dropped(JsonElement value, Set<String> drop) {
        return value != null && value.isJsonPrimitive() && value.getAsJsonPrimitive().isString()
                && CARD.matcher(value.getAsString()).matches() && drop.contains(value.getAsString());
    }

    private static int walk(JsonElement node, String key, Set<String> drop) {
        int removed = 0;
        if (node == null || node.isJsonNull() || node.isJsonPrimitive()) {
            return 0;
        }
        if (node.isJsonArray()) {
            JsonArray array = node.getAsJsonArray();
            for (int i = array.size() - 1; i >= 0; i--) {
                if (dropped(array.get(i), drop)) {
                    array.remove(i);
                    removed++;
                } else if (array.get(i).isJsonPrimitive() && array.get(i).getAsJsonPrimitive().isString()) {
                    String said = array.get(i).getAsString();
                    String plain = untext(said, drop);
                    if (!plain.equals(said)) {
                        array.set(i, new com.google.gson.JsonPrimitive(plain));
                        removed++;
                    }
                } else {
                    removed += walk(array.get(i), key, drop);
                }
            }
            return removed;
        }
        JsonObject object = node.getAsJsonObject();
        for (String name : new ArrayList<>(object.keySet())) {
            JsonElement value = object.get(name);
            if (value == null) {
                continue; // gone with its move's card (WITH_CARD)
            }
            if ("name".equals(name) && value.isJsonPrimitive()) {
                continue; // a player may be called "card:48": a name is never an id
            }
            if (dropped(value, drop)) {
                object.remove(name);
                removed++;
                if ("moves".equals(key) && "card".equals(name)) {
                    WITH_CARD.forEach(object::remove);
                }
                if ("mana".equals(key) && "from".equals(name)) {
                    object.addProperty("from", "unseen");
                }
            } else if (value.isJsonPrimitive() && value.getAsJsonPrimitive().isString()) {
                String said = value.getAsString();
                String plain = untext(said, drop);
                if (!plain.equals(said)) {
                    object.addProperty(name, plain);
                    removed++;
                }
            } else {
                removed += walk(value, name, drop);
            }
        }
        return removed;
    }

    /** Forge's own wording names a card by its id: "Sensei's Divining Top (48) - Look at...". */
    private static final Pattern TEXT_ID = Pattern.compile("\\s*\\((\\d+)\\)");

    /**
     * [said] without the "(N)" of any card in [drop] (found 2026-11-16 beside
     * the stack's `source`: a stack entry's `description` is Forge's
     * String.valueOf(instance), which carries the id as text; the page hid it,
     * HID-001 calls that a leak). Every other "(N)" stays, as Forge wrote it.
     */
    static String untext(String said, Set<String> drop) {
        if (said.indexOf('(') < 0) {
            return said;
        }
        java.util.regex.Matcher m = TEXT_ID.matcher(said);
        StringBuilder out = new StringBuilder();
        while (m.find()) {
            m.appendReplacement(out, drop.contains("card:" + m.group(1)) ? "" : "$0");
        }
        m.appendTail(out);
        return out.toString();
    }
}
