package net.barnflix.proxic.worker.game.hidden;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * What each seat has seen of another player's hand (spec 0070 Amendment 1,
 * rebuilt by spec 0245, Phase 12 Decision 107 S9 B).
 *
 * Forge shows a hand card to a player through PlayerController.reveal,
 * called on the controller of EACH player it is shown to and only those
 * (Duress, Peek, a card revealed to pay a cost). Forge's own permission to
 * see a hand for good (Telepathy, Mindslaver) is not this: that is
 * otherHands, as before.
 *
 * Two things are kept.
 *
 * 1. For the hand's OWNER: which of its cards another seat has seen, card by
 *    card, until the card changes zone (the eye on your own cards).
 *
 * 2. For the seat that LOOKED: a {@link Look}, the hand as it was seen. It
 *    must never tell that seat which card left when nobody at the table could
 *    say (CR 708.5: a face-down card's identity). Until spec 0245 it listed
 *    the very cards still in the hand, so the one missing named a card cast
 *    face down. Now a Look holds what was seen, and is changed only by what
 *    EVERYBODY saw ({@link Fact}): never by which card it really was.
 *
 *    - LIVE while everything that left is certain: the cards are shown face
 *      up in the hand, as before. A card that leaves in sight and can only be
 *      the one on the list comes off it; one that is not on the list was
 *      drawn since.
 *    - FROZEN as soon as one leaves in a way the looker can't be sure of:
 *      unseen (face down, into the library), or in sight but there may be a
 *      second of it (an Opt is cast while a card drawn since could be an Opt
 *      too). From then on the hand is card backs, and the list stays as it
 *      was seen, with the events since ("1 card played face down"). It
 *      freezes whether or not the card that left was on the list.
 *
 * The facts wait in order and are read together ({@link #settle}): some
 * cards are turned face down only after they have moved. Pure, so it is
 * tested without a game.
 */
public final class SeenHands {

    /**
     * One zone change, as the table saw it. [name] null: nobody was shown
     * what it is. [key] is the whole card's name ("Bonecrusher Giant" for
     * Stomp), by which it is found on the list.
     */
    public record Fact(int card, String from, Integer fromSeat, String to, Integer toSeat, boolean faceDown, String name,
            String key, String printing, String where, boolean resolving) {
    }

    /** One card as it was shown: its whole name, name, printing and picture, taken once. */
    public record Shown(int card, String key, String name, String printing, JsonObject face) {
    }

    /** What the table can see of a card now, and a hand's size. */
    public interface Table {
        /** The public zone it is in ("battlefield", "stack", "exile", "graveyard", "command"), or null. */
        String publicZone(int card);

        boolean faceDown(int card);

        /** Its name as everybody sees it (asked only when it is in a public zone, face up). */
        String name(int card);

        boolean land(int card);

        boolean foretold(int card);

        /** Still being cast: in the stack zone, not yet on the stack (it can be taken back). */
        boolean beingCast(int card);

        /** Forge counted its move to the hand as a draw. */
        boolean drawn(int card);

        int handSize(int seat);
    }

    private static final class Entry {
        int card;
        final String key;
        final String printing;
        final JsonObject face;
        /** The number this card goes by for the looker (WireIds), not the game's own. */
        final int wire;

        Entry(Entry from) {
            this.card = from.card;
            this.key = from.key;
            this.printing = from.printing;
            this.face = from.face;
            this.wire = from.wire;
        }

        Entry(Shown shown, int wire) {
            this.card = shown.card();
            this.key = shown.key();
            this.printing = shown.printing();
            this.face = shown.face();
            this.wire = wire;
        }
    }

    /** One thing that happened to the hand since, as everybody saw it. */
    private static final class Since {
        final String what;
        /** What it is, once everybody has seen it. */
        String name;
        /** For one nobody was shown: the card it is followed by, until it is seen or gone from the table. */
        Integer following;
        /** What became of it: "up", "graveyard", "exile", "cast", "hand", "library", "left". */
        String then;
        final boolean unseen;

        Since(String what, String name, boolean unseen, Integer following) {
            this.what = what;
            this.name = name;
            this.unseen = unseen;
            this.following = following;
        }
    }

    private static final class Look {
        final int turn;
        final int of;
        final List<Entry> entries = new ArrayList<>();
        /** The list as it was seen: never changed. */
        final List<Entry> asSeen = new ArrayList<>();
        final List<Since> since = new ArrayList<>();
        int unknown;
        boolean frozen;

        Look(int turn, int of) {
            this.turn = turn;
            this.of = of;
        }

        Look(Look from) {
            this(from.turn, from.of);
            from.entries.forEach(e -> entries.add(new Entry(e)));
            asSeen.addAll(from.asSeen);
            from.since.forEach(s -> {
                Since copy = new Since(s.what, s.name, s.unseen, s.following);
                copy.then = s.then;
                since.add(copy);
            });
            unknown = from.unknown;
            frozen = from.frozen;
        }

        long listed(String key) {
            return entries.stream().filter(e -> e.key.equals(key)).count();
        }
    }

    /** A card that left a looked-at hand: the number it keeps when the looker is sure which it was, else null. */
    public record Left(int viewer, int card, Integer wire) {
    }

    private final Map<Integer, Set<Integer>> seenBy = new HashMap<>();
    /** viewer -> hand's owner -> what it saw. */
    private final Map<Integer, Map<Integer, Look>> looks = new LinkedHashMap<>();
    private final List<Fact> waiting = new ArrayList<>();
    /** Cards lying face down on the table when last read, or put there so since. */
    private final Set<Integer> down = new HashSet<>();
    /**
     * Everything above as it was before the cast being made now, and what has
     * moved since: the hand reads as the table sees it while a spell is being
     * cast, and as it was when the cast is taken back.
     */
    private SeenHands before;
    private final List<Fact> sinceBefore = new ArrayList<>();

    private void copyFrom(SeenHands other) {
        seenBy.clear();
        other.seenBy.forEach((card, seats) -> seenBy.put(card, new HashSet<>(seats)));
        looks.clear();
        other.looks.forEach((viewer, mine) -> {
            Map<Integer, Look> copy = new LinkedHashMap<>();
            mine.forEach((owner, look) -> copy.put(owner, new Look(look)));
            looks.put(viewer, copy);
        });
        down.clear();
        down.addAll(other.down);
    }

    /** What is seen now stands: the cast being made is no longer one to take back here. */
    private void keepNow() {
        before = null;
        sinceBefore.clear();
    }

    // --- the owner's eye --------------------------------------------------------------------

    /** [seat] was shown these cards while they are in a hand not its own. */
    public synchronized void saw(int seat, Collection<Integer> cardIds) {
        keepNow();
        for (int id : cardIds) {
            seenBy.computeIfAbsent(id, k -> new HashSet<>()).add(seat);
        }
    }

    /** True when a seat other than [owner] has seen this card in its hand. */
    synchronized boolean seenByOther(int cardId, int owner) {
        Set<Integer> seats = seenBy.get(cardId);
        return seats != null && seats.stream().anyMatch(seat -> seat != owner);
    }

    /** The viewer's own hand: `seen` on each card another seat has seen. */
    public void markOwnHand(JsonArray hand, int viewerSeat) {
        for (JsonElement element : hand) {
            JsonObject card = element.getAsJsonObject();
            Integer id = idOf(card);
            if (id != null && seenByOther(id, viewerSeat)) {
                card.addProperty("seen", true);
            }
        }
    }

    // --- the looker's list ------------------------------------------------------------------

    /**
     * [viewer] is shown [shown] of [owner]'s hand of [handSize] on [turn].
     * The whole hand, or the first look at it, starts afresh. A card or two
     * shown later (revealed to pay a cost) joins the look there is: a name
     * not on the list is new; one that is may be the same card, and says
     * nothing more.
     */
    public synchronized void look(int viewer, int owner, int turn, int handSize, List<Shown> shown, WireIds wires) {
        if (shown.isEmpty() || viewer == owner) {
            return;
        }
        keepNow();
        Map<Integer, Look> mine = looks.computeIfAbsent(viewer, k -> new LinkedHashMap<>());
        Look look = mine.get(owner);
        if (look == null || shown.size() >= handSize) {
            look = new Look(turn, handSize);
            mine.put(owner, look);
            for (Shown card : shown) {
                look.entries.add(new Entry(card, wires.fresh(viewer)));
            }
            look.asSeen.addAll(look.entries);
            look.unknown = Math.max(0, handSize - shown.size());
            return;
        }
        for (Shown card : shown) {
            look.since.add(new Since("shown", card.name(), false, null));
        }
        if (look.frozen) {
            return;
        }
        Map<String, List<Shown>> byName = new LinkedHashMap<>();
        shown.forEach(card -> byName.computeIfAbsent(card.key(), k -> new ArrayList<>()).add(card));
        for (Map.Entry<String, List<Shown>> one : byName.entrySet()) {
            long listed = look.listed(one.getKey());
            for (int i = (int) listed; i < one.getValue().size(); i++) {
                Entry entry = new Entry(one.getValue().get(i), wires.fresh(viewer));
                look.entries.add(entry);
                look.asSeen.add(entry);
                look.unknown = Math.max(0, look.unknown - 1);
            }
        }
    }

    /** A card changed zone. Read by the next {@link #settle}, in order. */
    public synchronized void moved(Fact fact) {
        if (!looks.isEmpty() || !seenBy.isEmpty()) {
            waiting.add(fact);
        }
    }

    /** A cast begun and taken back ("Cancel"): the card never left, for anybody. */
    private void dropTakenBack() {
        for (int i = 0; i < waiting.size(); i++) {
            Fact out = waiting.get(i);
            if (!"hand".equals(out.from()) || !"stack".equals(out.to())) {
                continue;
            }
            for (int j = i + 1; j < waiting.size(); j++) {
                Fact next = waiting.get(j);
                if (next.card() == out.card()) {
                    if ("stack".equals(next.from()) && "hand".equals(next.to())) {
                        waiting.remove(j);
                        waiting.remove(i--);
                    }
                    break;
                }
            }
        }
    }

    /** Every fact that has waited, read against the table as it is now. */
    public synchronized List<Left> settle(Table table) {
        List<Left> left = new ArrayList<>();
        if (before != null) {
            copyFrom(before);
            waiting.addAll(0, sinceBefore);
            keepNow();
        }
        dropTakenBack();
        for (Fact fact : waiting) {
            if (before == null && "hand".equals(fact.from()) && "stack".equals(fact.to())
                    && table.beingCast(fact.card())) {
                before = new SeenHands();
                before.copyFrom(this);
            }
            if (before != null) {
                sinceBefore.add(fact);
            }
            seenBy.remove(fact.card());
            boolean toTable = onTable(fact.to());
            if (toTable && fact.faceDown()) {
                down.add(fact.card());
            }
            for (Map.Entry<Integer, Map<Integer, Look>> each : looks.entrySet()) {
                for (Map.Entry<Integer, Look> one : each.getValue().entrySet()) {
                    Look look = one.getValue();
                    follow(look, fact, table);
                    boolean out = "hand".equals(fact.from()) && one.getKey().equals(fact.fromSeat());
                    boolean in = "hand".equals(fact.to()) && one.getKey().equals(fact.toSeat());
                    if (out && !in) {
                        left.add(new Left(each.getKey(), fact.card(), leave(look, fact, table)));
                    } else if (in && !out) {
                        arrive(look, fact, table);
                    }
                }
            }
            if (!toTable) {
                down.remove(fact.card());
            }
        }
        waiting.clear();
        for (Map<Integer, Look> mine : looks.values()) {
            for (Iterator<Map.Entry<Integer, Look>> all = mine.entrySet().iterator(); all.hasNext();) {
                Map.Entry<Integer, Look> one = all.next();
                for (Since since : one.getValue().since) {
                    seeNow(since, table);
                }
                // Nothing left to remember: the hand is empty, and nothing from it lies unseen on the table.
                if (table.handSize(one.getKey()) == 0
                        && one.getValue().since.stream().allMatch(s -> s.following == null)) {
                    all.remove();
                }
            }
        }
        down.removeIf(card -> table.publicZone(card) == null || !table.faceDown(card));
        for (Map<Integer, Look> mine : looks.values()) {
            for (Look look : mine.values()) {
                look.since.forEach(s -> {
                    if (s.following != null) {
                        down.add(s.following);
                    }
                });
            }
        }
        return left;
    }

    private static boolean onTable(String zone) {
        return "battlefield".equals(zone) || "stack".equals(zone) || "exile".equals(zone);
    }

    /** What everybody saw go: its name, or null when nobody was shown it. */
    private static String seenName(Fact fact, Table table) {
        if (fact.faceDown() || fact.name() == null) {
            return null;
        }
        String now = table.publicZone(fact.card());
        if ("exile".equals(fact.to()) && (now == null || table.faceDown(fact.card()))) {
            // Exiled, then turned face down (an effect does it after the
            // move), and perhaps gone again: it was never shown.
            return null;
        }
        return switch (fact.to()) {
            case "battlefield", "stack", "graveyard", "exile", "command" ->
                    now != null && !table.faceDown(fact.card()) ? table.name(fact.card()) : fact.name();
            default -> null;
        };
    }

    private Integer leave(Look look, Fact fact, Table table) {
        String name = seenName(fact, table);
        boolean toTable = onTable(fact.to());
        String what = switch (fact.to()) {
            case "stack" -> name == null ? "faceDown" : "cast";
            case "battlefield" -> name == null ? "faceDown"
                    : !fact.resolving() && table.land(fact.card()) ? "played" : "put";
            case "graveyard" -> "discarded";
            case "exile" -> name != null ? "exiled" : table.foretold(fact.card()) ? "foretold" : "exiledFaceDown";
            case "library" -> "top".equals(fact.where()) ? "onLibrary"
                    : "bottom".equals(fact.where()) ? "underLibrary" : "intoLibrary";
            default -> "left";
        };
        look.since.add(new Since(what, name, name == null, name == null && toTable ? fact.card() : null));
        if (look.frozen) {
            return null;
        }
        if (name == null) {
            look.frozen = true;
            return null;
        }
        if (look.listed(fact.key()) == 0) {
            look.unknown = Math.max(0, look.unknown - 1);
            return null;
        }
        if (look.unknown > 0) {
            look.frozen = true;
            return null;
        }
        // It can only be the one on the list. Two of the same printing: the
        // first comes off, whichever it was, so the list says nothing more.
        Entry gone = look.entries.stream()
                .filter(e -> e.key.equals(fact.key()) && java.util.Objects.equals(e.printing, fact.printing()))
                .findFirst()
                .orElseGet(() -> look.entries.stream().filter(e -> e.key.equals(fact.key())).findFirst().orElseThrow());
        for (Entry entry : look.entries) {
            if (entry != gone && entry.card == fact.card()) {
                entry.card = gone.card;
            }
        }
        look.entries.remove(gone);
        return gone.wire;
    }

    private void arrive(Look look, Fact fact, Table table) {
        look.unknown++;
        if (look.since.stream().anyMatch(s -> "hand".equals(s.then) && Integer.valueOf(fact.card()).equals(s.following))) {
            // "1 card played face down, then returned to hand" says it already.
            look.since.forEach(s -> {
                if (Integer.valueOf(fact.card()).equals(s.following)) {
                    s.following = null;
                }
            });
            return;
        }
        if ("library".equals(fact.from())) {
            look.since.add(new Since(table.drawn(fact.card()) ? "drawn" : "taken", null, false, null));
            return;
        }
        // In sight where it was, unless it lay face down there.
        String name = down.contains(fact.card()) || fact.faceDown() ? null : fact.name();
        look.since.add(new Since("returned", name, false, null));
    }

    /** A card nobody was shown moves on: what the table sees of that. */
    private static void follow(Look look, Fact fact, Table table) {
        for (Since since : look.since) {
            if (!Integer.valueOf(fact.card()).equals(since.following) || !onTable(fact.from())) {
                continue;
            }
            boolean stillDown = fact.faceDown() || fact.name() == null;
            switch (fact.to()) {
                case "battlefield" -> {
                    if (!stillDown) {
                        since.then = "stack".equals(fact.from()) ? "up" : "battlefield";
                        since.name = fact.name();
                    }
                }
                case "stack" -> {
                    if (!stillDown) {
                        since.then = "cast";
                        since.name = fact.name();
                    }
                }
                case "graveyard", "command" -> {
                    since.then = "graveyard";
                    since.name = fact.to().equals(table.publicZone(fact.card())) ? table.name(fact.card()) : fact.name();
                }
                case "exile" -> {
                    String name = seenName(fact, table);
                    if (name != null) {
                        since.then = "exile";
                        since.name = name;
                    }
                }
                case "hand" -> since.then = "hand";
                case "library" -> since.then = "library";
                default -> since.then = "left";
            }
            if (since.name != null || (since.then != null && !"hand".equals(since.then))) {
                since.following = null;
            }
        }
    }

    private static void seeNow(Since since, Table table) {
        if (since.following == null) {
            return;
        }
        String zone = table.publicZone(since.following);
        if (zone == null) {
            since.following = null;
            return;
        }
        if (!table.faceDown(since.following)) {
            since.name = table.name(since.following);
            since.then = "up";
            since.following = null;
        }
    }

    // --- what the looker is sent --------------------------------------------------------------

    /** Whether [viewer] remembers a look at [owner]'s hand now. */
    synchronized boolean looking(int viewer, int owner) {
        return looks.getOrDefault(viewer, Map.of()).containsKey(owner);
    }

    /**
     * The cards of [owner]'s hand [viewer] still sees for certain, by the
     * game's own id, each under the number it goes by for that viewer.
     */
    public synchronized Map<Integer, JsonObject> live(int viewer, int owner) {
        Look look = looks.getOrDefault(viewer, Map.of()).get(owner);
        Map<Integer, JsonObject> out = new LinkedHashMap<>();
        if (look != null && !look.frozen) {
            look.entries.forEach(e -> {
                JsonObject face = e.face.deepCopy();
                face.addProperty("id", "card:" + e.wire);
                face.addProperty("seen", true);
                out.put(e.card, face);
            });
        }
        return out;
    }

    /** The number each such card goes by for [viewer], by the game's own id. */
    public synchronized Map<Integer, Integer> wires(int viewer) {
        Map<Integer, Integer> out = new HashMap<>();
        for (Look look : looks.getOrDefault(viewer, Map.of()).values()) {
            if (!look.frozen) {
                look.entries.forEach(e -> out.put(e.card, e.wire));
            }
        }
        return out;
    }

    /** True when [seat] still sees this card for certain in the hand it is in. */
    public synchronized boolean seenBy(int cardId, int seat) {
        return wires(seat).containsKey(cardId);
    }

    /**
     * Each hand [viewer] has seen and can't be sure of any more, as it was
     * seen, with what everybody saw happen to it since (protocol `seenHands`).
     */
    public synchronized JsonArray frozenFor(int viewer) {
        JsonArray out = new JsonArray();
        looks.getOrDefault(viewer, Map.of()).forEach((owner, look) -> {
            if (!look.frozen) {
                return;
            }
            JsonObject one = new JsonObject();
            one.addProperty("seat", owner);
            one.addProperty("turn", look.turn);
            one.addProperty("of", look.of);
            JsonArray cards = new JsonArray();
            for (int i = 0; i < look.asSeen.size(); i++) {
                JsonObject face = look.asSeen.get(i).face.deepCopy();
                face.addProperty("id", "seen:" + owner + ":" + i);
                cards.add(face);
            }
            one.add("cards", cards);
            one.add("since", sinceJson(look.since));
            out.add(one);
        });
        return out;
    }

    /** The events, the same ones counted together: what left in sight, what left unseen, what came. */
    private static JsonArray sinceJson(List<Since> since) {
        Map<String, JsonObject> rows = new LinkedHashMap<>();
        for (int group = 0; group < 3; group++) {
            for (Since s : since) {
                int its = s.unseen ? 1 : "drawn".equals(s.what) || "taken".equals(s.what) || "returned".equals(s.what) ? 2 : 0;
                if (its != group) {
                    continue;
                }
                JsonObject row = rows.computeIfAbsent(s.what + "|" + s.name + "|" + s.then, k -> {
                    JsonObject fresh = new JsonObject();
                    fresh.addProperty("what", s.what);
                    fresh.addProperty("count", 0);
                    if (s.name != null) {
                        fresh.addProperty("name", s.name);
                    }
                    if (s.then != null) {
                        fresh.addProperty("then", s.then);
                    }
                    return fresh;
                });
                row.addProperty("count", row.get("count").getAsInt() + 1);
            }
        }
        JsonArray out = new JsonArray();
        rows.values().forEach(out::add);
        return out;
    }

    /** "card:12" -> 12, or null. */
    static Integer idOf(JsonObject card) {
        if (!card.has("id")) {
            return null;
        }
        String id = card.get("id").getAsString();
        if (!id.startsWith("card:")) {
            return null;
        }
        try {
            return Integer.parseInt(id.substring("card:".length()));
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
