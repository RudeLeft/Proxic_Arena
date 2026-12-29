package net.barnflix.proxic.worker.game.hidden;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonPrimitive;

import net.barnflix.proxic.worker.game.view.Marks;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.BiPredicate;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The owner's choice (HID-001): the number a card goes by
 * on the wire, per viewer, when the game's own would tell them too much.
 *
 * A card keeps its id for the whole game, across zones, and
 * HiddenIds takes that id away while the card is in a zone the viewer can't
 * see. But it came BACK with the card: Pat's card:61, seen as Battering
 * Craghorn by a Peek, was still card:61 when it lay face down on the table,
 * so the snapshot named it whatever the page drew. The same for a creature
 * returned to a hand in sight and cast again face down, or a card seen in a
 * library search and manifested later.
 *
 * So a card that comes out of a zone hidden from a viewer gets a fresh
 * number for that viewer, for as long as it stays in sight, when
 *  - they may not know what it is (it arrived face down); or
 *  - it left a hand, and they have been sent its id before: they looked at
 *    that hand ({@link SeenHands}), or had watched the card go there. Which of
 *    two Opts was cast is not theirs to know, unless everybody could tell.
 * A card that leaves a hand the game is showing them (Telepathy, Mindslaver)
 * keeps its id: they watch it go. Any other card does too, as before. A number is only counted up
 * by things the viewer sees happen, so it says nothing either. The number
 * lasts until the card is hidden from that viewer again; turned face up it
 * is the same object, and flips on the page.
 *
 * Everything in the worker goes on using the game's ids. They are exchanged
 * once, on the finished frame ({@link #board}, {@link #question}), and an
 * answer's ids back ({@link #answer}). What the frame still says of the
 * card's earlier life in sight (a payment made for it, a roll, a report's
 * link, a move) loses the id, or the two lives would be joined again. Pure.
 */
public final class WireIds {

    /** Above any id Forge gives a card. */
    static final int FIRST = 1_000_001;

    private static final Pattern CARD = Pattern.compile("card:(\\d+)");
    private static final Pattern TEXT_ID = Pattern.compile("\\s*\\((\\d+)\\)");

    /** How far each numbered history had come when a card last came into sight. */
    public record Marks(int payment, int roll, long report) {
    }

    private record Arrival(int viewer, int card, boolean fromHand) {
    }

    private final List<Integer> viewers;
    private final Map<Integer, Map<Integer, Integer>> byViewer = new HashMap<>();
    private final Map<Integer, Integer> next = new HashMap<>();
    private final Map<Integer, Marks> cameOut = new HashMap<>();
    private final List<Arrival> arrivals = new ArrayList<>();
    /** Cards whose own id a viewer has been sent, by viewer. */
    private final Map<Integer, Set<Integer>> sent = new HashMap<>();
    /** Cards in other players' hands the game showed a viewer on their last board, by viewer. */
    private final Map<Integer, Set<Integer>> open = new HashMap<>();

    /** [viewers]: every seat, and the public view's 0. */
    public WireIds(List<Integer> viewers) {
        this.viewers = List.copyOf(viewers);
        viewers.forEach(v -> {
            byViewer.put(v, new HashMap<>());
            sent.put(v, new HashSet<>());
            open.put(v, Set.of());
        });
    }

    /** A number no card has had for [viewer]. */
    synchronized int fresh(int viewer) {
        int n = next.getOrDefault(viewer, FIRST);
        next.put(viewer, n + 1);
        return n;
    }

    /** Whether [viewer] can't see into this zone at all. */
    public static boolean hidden(int viewer, String zone, Integer seat) {
        return switch (zone == null ? "nowhere" : zone) {
            case "library" -> true;
            case "hand", "sideboard" -> seat == null || seat != viewer;
            default -> false;
        };
    }

    public synchronized void moved(int card, String from, Integer fromSeat, String to, Integer toSeat, Marks now) {
        for (int viewer : viewers) {
            boolean was = hidden(viewer, from, fromSeat);
            if (hidden(viewer, to, toSeat)) {
                if (!was) {
                    sent.get(viewer).add(card);
                }
                byViewer.get(viewer).remove(card);
                arrivals.removeIf(a -> a.viewer() == viewer && a.card() == card);
            } else if (was) {
                byViewer.get(viewer).remove(card);
                arrivals.removeIf(a -> a.viewer() == viewer && a.card() == card);
                arrivals.add(new Arrival(viewer, card, "hand".equals(from)));
                cameOut.put(card, now);
            }
        }
    }

    /** The cards of other players' hands the game shows [viewer] now, by the game's own ids. */
    public synchronized void shows(int viewer, Set<Integer> cards) {
        open.put(viewer, Set.copyOf(cards));
        sent.get(viewer).addAll(cards);
    }

    /** [viewer] was sent these cards by the game's own ids while they lay in a library (a top card seen, a search). */
    public synchronized void sentFromHidden(int viewer, Set<Integer> cards) {
        sent.get(viewer).addAll(cards);
    }

    /** Every card [frame] names. */
    public static Set<Integer> cardsIn(String frame) {
        Set<Integer> out = new HashSet<>();
        Matcher m = CARD.matcher(frame);
        while (m.find()) {
            if (m.group(1).length() < 10) {
                out.add(Integer.parseInt(m.group(1)));
            }
        }
        return out;
    }

    /**
     * The cards that came into sight since the last frame, numbered: [known]
     * (viewer, card) says whether that viewer may know what it is now, [left]
     * the ones out of a hand they have looked at.
     */
    public synchronized void settle(BiPredicate<Integer, Integer> known, List<SeenHands.Left> left) {
        for (Arrival one : arrivals) {
            Map<Integer, Integer> mine = byViewer.get(one.viewer());
            if (one.fromHand() && open.get(one.viewer()).contains(one.card())) {
                continue;
            }
            Integer same = null;
            boolean looked = one.fromHand() && sent.get(one.viewer()).contains(one.card());
            for (SeenHands.Left l : left) {
                if (l.viewer() == one.viewer() && l.card() == one.card()) {
                    looked = true;
                    same = l.wire();
                }
            }
            if (!known.test(one.viewer(), one.card())) {
                mine.put(one.card(), fresh(one.viewer()));
            } else if (same != null) {
                mine.put(one.card(), same);
            } else if (looked) {
                mine.put(one.card(), fresh(one.viewer()));
            }
        }
        arrivals.clear();
    }

    /** A card of another player's hand named in a question: a number for it, until it leaves that hand. */
    public synchronized void inQuestion(int viewer, int card) {
        byViewer.get(viewer).computeIfAbsent(card, k -> fresh(viewer));
    }

    /** The number [card] goes by for [viewer] ("card:N"): the game's own when it has no other. */
    public synchronized String name(int viewer, String card) {
        return exchange(card, byViewer.getOrDefault(viewer, Map.of()));
    }

    // --- frames --------------------------------------------------------------------------------

    /** [snapshot] as [viewer] is sent it (changed in place, after HiddenIds). */
    public synchronized void board(int viewer, JsonObject snapshot) {
        Map<Integer, Integer> mine = byViewer.getOrDefault(viewer, Map.of());
        if (mine.isEmpty()) {
            return;
        }
        Set<Integer> unknown = new HashSet<>();
        for (String list : List.of("battlefield", "exile", "casting")) {
            JsonElement zone = snapshot.get(list);
            if (zone != null && zone.isJsonArray()) {
                for (JsonElement card : zone.getAsJsonArray()) {
                    JsonObject entry = card.getAsJsonObject();
                    Integer id = SeenHands.idOf(entry);
                    if (id != null && entry.has("known") && !entry.get("known").getAsBoolean()) {
                        unknown.add(id);
                    }
                }
            }
        }
        forgetEarlier(snapshot, mine, unknown);
        walk(snapshot, mine);
    }

    /** [ask], or any frame without a history, as [viewer] is sent it: a copy. */
    public synchronized JsonObject question(int viewer, JsonObject ask, Map<Integer, Integer> inHand) {
        Map<Integer, Integer> mine = new HashMap<>(byViewer.getOrDefault(viewer, Map.of()));
        mine.putAll(inHand);
        if (mine.isEmpty()) {
            return ask;
        }
        JsonObject out = ask.deepCopy();
        walk(out, mine);
        return out;
    }

    /**
     * [actionId] as the game knows it. An id the viewer was never sent (the
     * game's own, of a card that goes by another for them) is nobody's: were
     * it taken, trying ids would tell which card lies face down.
     */
    public synchronized String answer(int viewer, String actionId, Map<Integer, Integer> inHand) {
        if (actionId == null) {
            return null;
        }
        Map<Integer, Integer> mine = new HashMap<>(byViewer.getOrDefault(viewer, Map.of()));
        mine.putAll(inHand);
        if (mine.isEmpty()) {
            return actionId;
        }
        Map<Integer, Integer> back = new HashMap<>();
        mine.forEach((card, wire) -> back.put(wire, card));
        Matcher m = CARD.matcher(actionId);
        StringBuilder out = new StringBuilder();
        while (m.find()) {
            int n = Integer.parseInt(m.group(1));
            m.appendReplacement(out, back.containsKey(n) ? "card:" + back.get(n)
                    : mine.containsKey(n) ? "card:unknown" : "$0");
        }
        m.appendTail(out);
        return out.toString();
    }

    /** What the frame says of these cards from before they were last hidden: the id goes. */
    private void forgetEarlier(JsonObject snapshot, Map<Integer, Integer> mine, Set<Integer> unknown) {
        each(snapshot.get("payments"), payment -> {
            int n = number(payment, "n");
            drop(payment, "for", id -> n <= cameOut(id).payment() && mine.containsKey(id));
            each(payment.get("mana"), mana -> {
                if (drop(mana, "from", id -> n <= cameOut(id).payment() && mine.containsKey(id))) {
                    mana.addProperty("from", "unseen");
                }
            });
        });
        each(snapshot.get("rolls"), roll -> drop(roll, "source",
                id -> number(roll, "n") <= cameOut(id).roll() && mine.containsKey(id)));
        JsonElement action = snapshot.get("action");
        if (action != null && action.isJsonObject()) {
            unlink(action.getAsJsonObject(), mine);
            each(action.getAsJsonObject().get("gathered"), one -> unlink(one, mine));
        }
        JsonElement moves = snapshot.get("moves");
        if (moves != null && moves.isJsonArray()) {
            // From the last back: a move before the one that brought it into sight is of its earlier life.
            Set<Integer> out = new HashSet<>();
            for (int i = moves.getAsJsonArray().size() - 1; i >= 0; i--) {
                JsonObject move = moves.getAsJsonArray().get(i).getAsJsonObject();
                Integer id = cardIn(move, "card");
                if (id == null || !mine.containsKey(id)) {
                    continue;
                }
                if (out.contains(id)) {
                    List.of("card", "why", "into", "spent").forEach(move::remove);
                    continue;
                }
                String from = move.getAsJsonObject("from").get("zone").getAsString();
                if (List.of("library", "hand", "sideboard").contains(from)) {
                    out.add(id);
                }
            }
        }
        each(snapshot.get("playLog"), line -> each(line.get("parts"), part -> {
            // A line that names a card nobody may know now is about its earlier life.
            if (part.has("name")) {
                drop(part, "id", unknown::contains);
            }
        }));
    }

    private void unlink(JsonObject report, Map<Integer, Integer> mine) {
        long stamp = report.has("stamp") ? report.get("stamp").getAsLong() : 0;
        each(report.get("cards"), card -> drop(card, "table",
                id -> stamp <= cameOut(id).report() && mine.containsKey(id)));
    }

    private Marks cameOut(int card) {
        return cameOut.getOrDefault(card, new Marks(0, 0, 0));
    }

    private static int number(JsonObject from, String key) {
        return from.has(key) ? from.get(key).getAsInt() : 0;
    }

    private static Integer cardIn(JsonObject from, String key) {
        JsonElement value = from.get(key);
        if (value == null || !value.isJsonPrimitive()) {
            return null;
        }
        Matcher m = CARD.matcher(value.getAsString());
        return m.matches() ? Integer.parseInt(m.group(1)) : null;
    }

    private static boolean drop(JsonObject from, String key, java.util.function.IntPredicate which) {
        Integer id = cardIn(from, key);
        if (id == null || !which.test(id)) {
            return false;
        }
        from.remove(key);
        return true;
    }

    private static void each(JsonElement list, java.util.function.Consumer<JsonObject> what) {
        if (list != null && list.isJsonArray()) {
            for (JsonElement one : list.getAsJsonArray()) {
                if (one.isJsonObject()) {
                    what.accept(one.getAsJsonObject());
                }
            }
        }
    }

    /** Every "card:N", in values and keys alike, exchanged; a "(N)" the engine wrote for one (a stack entry's `description`) is dropped. */
    private static void walk(JsonElement node, Map<Integer, Integer> mine) {
        if (node == null) {
            return;
        }
        if (node.isJsonArray()) {
            JsonArray list = node.getAsJsonArray();
            for (int i = 0; i < list.size(); i++) {
                if (isText(list.get(i))) {
                    list.set(i, new JsonPrimitive(exchange(list.get(i).getAsString(), mine)));
                } else {
                    walk(list.get(i), mine);
                }
            }
        } else if (node.isJsonObject()) {
            JsonObject object = node.getAsJsonObject();
            boolean keys = object.keySet().stream().anyMatch(k -> !exchange(k, mine).equals(k));
            if (keys) {
                List<Map.Entry<String, JsonElement>> all = new ArrayList<>();
                object.entrySet().forEach(e -> all.add(Map.entry(e.getKey(), e.getValue())));
                all.forEach(e -> object.remove(e.getKey()));
                all.forEach(e -> object.add(exchange(e.getKey(), mine), e.getValue()));
            }
            for (String key : new ArrayList<>(object.keySet())) {
                JsonElement value = object.get(key);
                if (isText(value) && ("name".equals(key) || isSentence(key, value.getAsString()))) {
                    continue; // a player may be called "card:48": a name, or a sentence with it, is never an id
                }
                if (isText(value)) {
                    String said = value.getAsString();
                    String plain = exchange(said, mine);
                    if ("description".equals(key)) {
                        plain = withoutTextId(plain, mine);
                    }
                    if (!plain.equals(said)) {
                        object.addProperty(key, plain);
                    }
                } else {
                    walk(value, mine);
                }
            }
        }
    }

    /** Words for a player, not an id: an id has no spaces, but an action's may hold a card's name. */
    private static boolean isSentence(String key, String said) {
        return said.indexOf(' ') >= 0 && !"actionId".equals(key) && !"id".equals(key) && !"description".equals(key);
    }

    private static boolean isText(JsonElement value) {
        return value != null && value.isJsonPrimitive() && value.getAsJsonPrimitive().isString();
    }

    private static String exchange(String said, Map<Integer, Integer> mine) {
        if (!said.contains("card:")) {
            return said;
        }
        return CARD.matcher(said).replaceAll(m -> {
            Integer wire = mine.get(Integer.parseInt(m.group(1)));
            return "card:" + (wire == null ? m.group(1) : wire);
        });
    }

    private static String withoutTextId(String said, Map<Integer, Integer> mine) {
        return TEXT_ID.matcher(said).replaceAll(m ->
                m.group(1).length() < 9 && mine.containsKey(Integer.parseInt(m.group(1))) ? ""
                        : Matcher.quoteReplacement(m.group()));
    }

    /** A report card's link to a card still seen in a hand: by the number it goes by there. */
    public static void linkHand(JsonObject snapshot, Map<Integer, Integer> inHand) {
        JsonElement action = snapshot.get("action");
        if (inHand.isEmpty() || action == null || !action.isJsonObject()) {
            return;
        }
        java.util.function.Consumer<JsonObject> link = report -> each(report.get("cards"), card -> {
            Integer id = cardIn(card, "table");
            if (id != null && inHand.containsKey(id)) {
                card.addProperty("table", "card:" + inHand.get(id));
            }
        });
        link.accept(action.getAsJsonObject());
        each(action.getAsJsonObject().get("gathered"), link);
    }
}
