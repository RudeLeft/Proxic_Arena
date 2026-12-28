package net.barnflix.proxic.worker.game.report;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import forge.game.card.Card;
import forge.game.card.CardView;
import forge.game.player.Player;

import java.util.List;
import java.util.Set;

/**
 * The play log's lines about cards that moved.
 */
public final class MoveLines {

    private final PlayLog log;

    MoveLines(PlayLog log) {
        this.log = log;
    }

    static final Set<String> PUBLIC_ZONES = Set.of("battlefield", "graveyard", "stack", "exile", "command");

    void moved(forge.game.event.GameEventCardChangeZone moved) {
        CardView view = moved.card();
        Card card = log.find(view);
        int id = view.getId();
        String from = Moves.zoneName(moved.from() == null ? null : moved.from().zoneType());
        String to = Moves.zoneName(moved.to() == null ? null : moved.to().zoneType());
        Integer fromSeat = moved.from() == null ? null : log.seat(moved.from().player());
        Integer toSeat = moved.to() == null ? null : log.seat(moved.to().player());
        // What every seat knew of it where it was: a public card stays named.
        // Spec 0200 -- never a card face down where it was: Forge turns a card
        // face down AFTER exiling it (Bottled Cloister, Necropotence), so the
        // name kept as it arrived was never public there (HID-001).
        JsonObject wasPublic = PUBLIC_ZONES.contains(from) && !view.isFaceDown() ? log.publicNames.get(id) : null;
        PlayLog.Fact fact = log.fact("move");
        for (Player viewer : log.readers()) {
            JsonObject now = log.cardFor(card, view, viewer);
            fact.itemsFor(log.readerSeat(viewer)).add(now != null ? now : wasPublic == null ? null : wasPublic.deepCopy());
        }
        log.remember(card, view);
        String route = from + "-" + to;
        int owner = toSeat != null && toSeat > 0 ? toSeat : fromSeat == null ? 0 : fromSeat;
        boolean sacrificed = "battlefield".equals(from) && log.sacrificing.remove(id);
        boolean destroyed = log.destroying.moved(from);
        // Spec 0221 (Phase 12 Decision 95 S7, F-WIN-25; proposal 3a rule 6) --
        // active voice with the actor when the game knows who did it: the
        // player whose spell or ability is resolving. Passive only with none.
        Integer actor = actor();
        switch (route) {
            case "library-hand" -> {
                // A draw or a search: Forge counts the draw just after the move.
                fact.unsettled = id;
                fact.unsettledSeat = owner;
                log.add(fact);
                return;
            }
            case "battlefield-graveyard" -> {
                boolean creature = card != null ? card.isCreature()
                        : view.getCurrentState() != null && view.getCurrentState().isCreature();
                String said = sacrificed ? null
                        : creature ? " died" : destroyed ? " was destroyed" : null;
                int controller = fromSeat == null ? 0 : fromSeat;
                setKind(fact, "death");
                if (sacrificed) {
                    fact.key = "sacrifice:" + controller;
                    fact.phrase = (s, items) -> lead(PlayLog.player(controller), " sacrificed ", items);
                } else if (destroyed && !creature && actor != null) {
                    // Spec 0221 -- "Alice destroyed Pacifism".
                    fact.key = "destroy:" + actor;
                    fact.phrase = (s, items) -> lead(PlayLog.player(actor), " destroyed ", items);
                } else if (said != null) {
                    // Spec 0113 (W1-174) -- "A and B were destroyed".
                    String many = " was destroyed".equals(said) ? " were destroyed" : said;
                    fact.phrase = (s, items) -> tail(items, said, many);
                } else {
                    // Spec 0221 (Canvas 40 section 7) -- "Shock went to Bob's graveyard."
                    fact.phrase = (s, items) -> tail(items, " went to ", " went to ", owner, "'s graveyard");
                }
            }
            case "battlefield-exile" -> {
                setKind(fact, "death");
                if (actor != null) {
                    // Spec 0221 -- "Alice exiled Grizzly Bears".
                    fact.key = "exile:battlefield:" + actor;
                    fact.phrase = (s, items) -> lead(PlayLog.player(actor), " exiled ", items);
                } else {
                    fact.key = "exile:battlefield";
                    fact.phrase = (s, items) -> tail(items, " was exiled", " were exiled");
                }
            }
            case "battlefield-hand" -> fact.phrase = (s, items) -> tail(items, " returned to ", " returned to ",
                    owner, "'s hand");
            case "battlefield-library" -> fact.phrase = (s, items) -> tail(items, " went to ", " went to ",
                    owner, "'s library");
            case "stack-graveyard", "stack-exile" -> {
                if (!countered(id)) {
                    return; // resolved, or cast from somewhere: the cast line said it
                }
                if ("stack-exile".equals(route) && !countering()) {
                    // Spec 0236 (E16) -- Time Stop, Mindbreak Trap, Spell Queller exile it; nothing is countered.
                    fact.phrase = actor != null ? (s, items) -> lead(PlayLog.player(actor), " exiled ", items)
                            : (s, items) -> tail(items, " was exiled", " were exiled");
                    break;
                }
                setKind(fact, "death");
                // Spec 0221 -- countered by the spell or ability resolving: its player did it.
                fact.phrase = actor != null
                        ? ("stack-graveyard".equals(route)
                                ? (s, items) -> lead(PlayLog.player(actor), " countered ", items)
                                : (s, items) -> lead(PlayLog.player(actor), " countered and exiled ", items))
                        : "stack-graveyard".equals(route)
                        ? (s, items) -> tail(items, " was countered", " were countered")
                        : (s, items) -> tail(items, " was countered and exiled", " were countered and exiled");
            }
            // Off the stack back to a hand or a library (Krark, the Thumbless
            // losing his flip; Remand; Memory Lapse): said where it went.
            case "stack-hand" -> fact.phrase = (s, items) -> tail(items, " returned to ", " returned to ",
                    owner, "'s hand");
            case "stack-library" -> fact.phrase = (s, items) -> tail(items, " went to ", " went to ",
                    owner, "'s library");
            case "hand-graveyard" -> {
                Player who = card == null ? null : card.getOwner();
                List<Card> discards = who == null ? List.of() : who.getDiscardedThisTurn();
                boolean discarded = !discards.isEmpty() && discards.get(discards.size() - 1).getId() == id;
                if (discarded) {
                    fact.key = "discard:" + owner;
                    fact.phrase = (s, items) -> lead(PlayLog.player(owner), " discarded ", items);
                } else {
                    fact.phrase = (s, items) -> tail(items, " went from ", " went from ", owner,
                            "'s hand to their graveyard");
                }
            }
            case "hand-battlefield" -> {
                if (log.landsPlayed.remove(id)) {
                    return;
                }
                fact.key = "move:hand-battlefield:" + id;
                fact.phrase = (s, items) -> lead(PlayLog.player(owner), " put ", items, " onto the battlefield");
            }
            case "hand-exile" -> {
                fact.outOfHandIntoExile = true;
                // Spec 0104 -- another player's effect took it (Appetite for
                // Brains): that player did it, from this one's hand, and with
                // what. A player's own card stays theirs (Force of Will's cost).
                Chooser by = chooserOf(owner);
                if (by != null) {
                    fact.key = "hand-exile:" + by.seat() + ":" + owner;
                    fact.phrase = (s, items) -> handExile(by, owner, items);
                } else {
                    fact.phrase = (s, items) -> lead(PlayLog.player(owner), " exiled ", items, " from their hand");
                }
            }
            case "hand-library" -> {
                if (fact.turn == 0) {
                    return; // a mulligan: the hand goes back, said as "took a mulligan"
                }
                fact.key = "handlib:" + owner;
                fact.phrase = (s, items) -> {
                    JsonArray out = new JsonArray();
                    out.add(PlayLog.player(owner));
                    PlayLog.text(out, " put " + PlayLog.cards(items.size(), "a card", "cards")
                            + " from their hand into their library");
                    return out;
                };
            }
            case "library-graveyard" -> {
                fact.key = "libgy:" + owner;
                // Spec 0113 (W1-176) -- "Grizzly Bears went from Bob's library to their graveyard".
                fact.phrase = (s, items) -> tail(items, " went from ", " went from ", owner,
                        "'s library to their graveyard");
            }
            case "library-battlefield" -> fact.phrase = actor != null
                    // Spec 0221 -- "Alice put Forest onto the battlefield from their library".
                    ? (s, items) -> leadFrom(actor, " put ", items, " onto the battlefield from ", owner, "'s library")
                    : (s, items) -> tail(items,
                            " was put onto the battlefield from ", " were put onto the battlefield from ", owner,
                            "'s library");
            case "library-exile" -> {
                fact.key = "libex:" + owner + (actor == null ? "" : ":" + actor);
                fact.phrase = actor != null
                        ? (s, items) -> leadFrom(actor, " exiled ", items, " from ", owner, "'s library")
                        : (s, items) -> tail(items, " was exiled from ", " were exiled from ", owner, "'s library");
            }
            case "graveyard-hand" -> fact.phrase = (s, items) -> tail(items, " returned to ", " returned to ",
                    owner, "'s hand from their graveyard");
            case "graveyard-battlefield" -> fact.phrase = (s, items) -> tail(items,
                    " returned to the battlefield", " returned to the battlefield");
            case "graveyard-exile" -> {
                fact.key = "gyex:" + owner + (actor == null ? "" : ":" + actor);
                fact.phrase = actor != null
                        ? (s, items) -> leadFrom(actor, " exiled ", items, " from ", owner, "'s graveyard")
                        : (s, items) -> tail(items, " was exiled from ", " were exiled from ", owner,
                                "'s graveyard");
            }
            case "graveyard-library" -> fact.phrase = (s, items) -> tail(items, " went to ", " went to ",
                    owner, "'s library");
            case "exile-battlefield" -> fact.phrase = (s, items) -> tail(items,
                    " returned to the battlefield from exile", " returned to the battlefield from exile");
            case "exile-hand" -> fact.phrase = (s, items) -> tail(items, " went to ", " went to ",
                    owner, "'s hand from exile");
            case "nowhere-battlefield" -> {
                if (!(card != null ? card.isToken() : view.isToken())) {
                    return;
                }
                int controller = card != null ? log.seat(card.getController()) : owner;
                JsonElement any = fact.items.values().stream().flatMap(List::stream)
                        .filter(java.util.Objects::nonNull).findFirst().orElse(null);
                String name = any == null ? "?" : any.getAsJsonObject().get("name").getAsString();
                setKind(fact, "move");
                fact.key = "token:" + controller + ":" + name;
                fact.phrase = (s, items) -> {
                    JsonArray out = new JsonArray();
                    out.add(PlayLog.player(controller));
                    // Spec 0113 (W1-177) -- "an Elf Warrior token", "two Goblin tokens", "12 Goblin tokens".
                    PlayLog.text(out, " created " + tokenCount(items.size(), items.get(0) == null ? null : name) + " ");
                    JsonElement first = items.get(0);
                    PlayLog.part(out, first, "face-down");
                    PlayLog.text(out, items.size() == 1 ? " token" : " tokens");
                    return out;
                };
            }
            default -> {
                return; // stack, merged, other zones: the board shows them
            }
        }
        log.add(fact);
    }

    /** Spec 0113 (W1-177) -- "a" / "an" before [name] for one token ([name] null: a face-down one), else the count. */
    static String tokenCount(int n, String name) {
        return n == 1 ? PlainWords.article(name == null ? "face-down" : name) : PlainWords.number(n);
    }

    private static void setKind(PlayLog.Fact fact, String kind) {
        fact.kind = kind;
    }

    /** Spec 0236 -- what is resolving counters (any part of it says so). */
    private boolean countering() {
        for (forge.game.spellability.SpellAbility part = log.game.getStack().peekAbility(); part != null;
                part = part.getSubAbility()) {
            if (part.getApi() == forge.game.ability.ApiType.Counter) {
                return true;
            }
        }
        return false;
    }

    /**
     * It leaves the stack while another card's spell or ability resolves:
     * countered. Spec 0169 (B2): an empty stack while something resolves
     * (Forge takes the resolved instance off the stack before it clears the
     * flag) is nobody countering, not a peek at a missing top -- the peek
     * threw, about twice a game, and the whole move was dropped from the log.
     */
    public boolean countered(int id) {
        forge.game.zone.MagicStack stack = log.game.getStack();
        if (!stack.isResolving() || stack.isEmpty()) {
            return false;
        }
        forge.game.spellability.SpellAbility top = stack.peekAbility();
        Card by = top == null ? null : top.getHostCard();
        return by != null && by.getId() != id;
    }

    /**
     * Spec 0221 (Phase 12 Decision 95 S7, F-WIN-25) -- who moved a card: the
     * player whose spell or ability is resolving (its activating player), or
     * null when nothing is resolving (a cost, a rule of the game): then the
     * line stays passive. Only a player, never the hidden card that did it.
     */
    private Integer actor() {
        forge.game.zone.MagicStack stack = log.game.getStack();
        if (!stack.isResolving() || stack.isEmpty()) {
            return null;
        }
        forge.game.spellability.SpellAbility top = stack.peekAbility();
        Player who = top == null ? null : top.getActivatingPlayer();
        int seat = who == null ? 0 : log.seat(who);
        return seat > 0 ? seat : null;
    }

    /**
     * "Alice exiled A and B from Bob's graveyard": [by] did [verb] to the
     * cards, from [owner]'s [zone] ("'s graveyard"); from their own: "Alice
     * exiled A from their graveyard", as the hand's lines say it.
     */
    public static JsonArray leadFrom(int by, String verb, List<JsonElement> items, String from, int owner,
                              String zone) {
        JsonArray out = lead(PlayLog.player(by), verb, items, from);
        if (by == owner) {
            PlayLog.text(out, "their" + zone.substring(2));
        } else {
            out.add(PlayLog.player(owner));
            PlayLog.text(out, zone);
        }
        return out;
    }

    /** Spec 0104 -- who chose a card out of another's hand, and with what card. */
    public record Chooser(int seat, String source) {}

    /**
     * Spec 0104 -- the player whose resolving effect chooses from another
     * player's hand (ActionReports#choosesFromAnotherHand), when that is not
     * [ownerSeat]; null otherwise.
     */
    private Chooser chooserOf(int ownerSeat) {
        if (!log.game.getStack().isResolving() || log.game.getStack().isEmpty()) {
            return null;
        }
        forge.game.spellability.SpellAbility top = log.game.getStack().peekAbility();
        if (top == null || top.getActivatingPlayer() == null || top.getHostCard() == null) {
            return null;
        }
        boolean chooses = false;
        for (forge.game.spellability.SpellAbility each = top; each != null; each = each.getSubAbility()) {
            chooses |= WhoChooses.choosesFromAnotherHand(each);
        }
        int by = log.seat(top.getActivatingPlayer());
        if (!chooses || by <= 0 || by == ownerSeat) {
            return null;
        }
        Card host = top.getHostCard();
        return new Chooser(by, host.isFaceDown() ? null : host.getName());
    }

    /** "Alice exiled Hill Giant from Bob's hand (Appetite for Brains)". */
    public static JsonArray handExile(Chooser by, int ownerSeat, List<JsonElement> items) {
        JsonArray out = lead(PlayLog.player(by.seat()), " exiled ", items, " from ");
        out.add(PlayLog.player(ownerSeat));
        PlayLog.text(out, "'s hand" + (by.source() == null ? "" : " (" + by.source() + ")"));
        return out;
    }

    /** "Alice discarded A and B[ rest]". */
    private static JsonArray lead(JsonObject who, String verb, List<JsonElement> items, String... rest) {
        JsonArray out = new JsonArray();
        out.add(who);
        PlayLog.text(out, verb);
        PlayLog.list(out, items, "a card", "cards");
        for (String words : rest) {
            PlayLog.text(out, words);
        }
        return out;
    }

    /** "A died", "A and B were exiled"; with a player: "A went to Bob's graveyard". */
    private static JsonArray tail(List<JsonElement> items, String one, String many) {
        JsonArray out = new JsonArray();
        PlayLog.list(out, items, "a card", "cards");
        PlayLog.text(out, items.size() == 1 ? one : many);
        return out;
    }

    private static JsonArray tail(List<JsonElement> items, String one, String many, int seat, String after) {
        JsonArray out = tail(items, one, many);
        out.add(PlayLog.player(seat));
        PlayLog.text(out, after);
        return out;
    }
}
