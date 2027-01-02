package net.barnflix.proxic.worker.game.report;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import forge.game.card.Card;
import forge.game.player.Player;
import forge.game.zone.ZoneType;

import net.barnflix.proxic.worker.game.ask.ActionWords;

import java.util.ArrayList;
import java.util.List;

/**
 * One report as one reader may read it.
 */
public final class ReportReader {

    private final ActionReports reports;

    ReportReader(ActionReports reports) {
        this.reports = reports;
    }

    /**
     * The cards in a hand that came there out of a library
     * or from outside the game: nobody but their owner knows they are there.
     */
    private final java.util.Set<Integer> drawnUnseen = java.util.concurrent.ConcurrentHashMap.newKeySet();

    /** All that a report's face-down card may carry (check-hidden-tops.py HIDDEN_KEYS). */
    private static final java.util.Set<String> BACK = java.util.Set.of(
            "faceDown", "known", "seat", "owner", "id", "enteredAt", "tapped", "name");

    /**
     * A card returned out of a graveyard, or out of exile while
     * face up there, was public as it left. Asked of the move as it happened
     * ([faceDownThere], the moving card's own view), never of the card now:
     * back in a hand it is a new, face-up object (Bottled Cloister,
     * Necropotence and every card that exiles face down and gives the cards
     * back named them to the other player, HID-001).
     */
    static boolean returnedInSight(ZoneType from, boolean faceDownThere) {
        return from == ZoneType.Graveyard || (from == ZoneType.Exile && !faceDownThere);
    }

    /**
     * Where a report says a card is: [now], or the hand it was returned to in
     * sight when its owner then put it into the library unseen (Worldpurge:
     * which cards they kept is theirs to know).
     */
    static String lastSeen(ActionReports.Kind kind, ZoneType returnedTo, String now) {
        return kind == ActionReports.Kind.BOUNCE && returnedTo == ZoneType.Hand && inLibrary(now) ? "hand" : now;
    }

    /** The moves this kind of action is about, without the draws it also made. */
    List<ActionReports.Move> relevant(ActionReports.Kind kind, Player subject, Card host) {
        // Forge can move one card twice in one effect (Cultivate reveals its
        // lands, then places them): each card once, where it ended up.
        java.util.Set<Integer> seen = new java.util.HashSet<>();
        List<ActionReports.Move> out = new ArrayList<>();
        for (ActionReports.Move move : reports.moves) {
            boolean anyOwner = kind == ActionReports.Kind.COUNTER || kind == ActionReports.Kind.RETURN || kind == ActionReports.Kind.BOUNCE
                    || kind == ActionReports.Kind.END_TURN || kind == ActionReports.Kind.HAND_EXILE;
            if (!anyOwner && move.owner() != subject) {
                continue;
            }
            boolean keep = switch (kind) {
                // The spell it countered (not itself).
                case COUNTER -> move.from() == ZoneType.Stack && (host == null || move.cardId() != host.getId());
                case RETURN -> move.from() == ZoneType.Graveyard || move.from() == ZoneType.Exile;
                // Off the table or the stack, into a hand or a library (not the spell itself).
                case BOUNCE -> (move.from() == ZoneType.Battlefield || move.from() == ZoneType.Stack)
                        && (move.to() == ZoneType.Hand || move.to() == ZoneType.Library)
                        && (host == null || move.cardId() != host.getId());
                case SEARCH, DIG, REVEAL_TOP -> move.from() == ZoneType.Library;
                case PUT_BACK -> move.from() == ZoneType.Hand && move.to() == ZoneType.Library;
                // Or exiled instead (Rest in Peace, madness): it was discarded all the same.
                case CHOOSE_DISCARD, DISCARD -> move.from() == ZoneType.Hand
                        && (move.to() == ZoneType.Graveyard || move.to() == ZoneType.Exile);
                case MILL, SURVEIL -> move.from() == ZoneType.Library && move.to() == ZoneType.Graveyard;
                // Every spell exiled off the stack (Time Stop itself too).
                case END_TURN -> move.from() == ZoneType.Stack && move.to() == ZoneType.Exile;
                // Out of a hand (or, Covetous Urge, its graveyard) to where the effect put it.
                case HAND_EXILE -> (move.from() == ZoneType.Hand || move.from() == ZoneType.Graveyard)
                        && move.to() != move.from() && (host == null || move.cardId() != host.getId());
                default -> false;
            };
            if (keep && seen.add(move.cardId())) {
                out.add(move);
            }
        }
        return out;
    }

    void noteUnseen(forge.game.event.GameEventCardChangeZone moved) {
        if (moved.card() == null || moved.to() == null) {
            return;
        }
        if (moved.to().zoneType() == ZoneType.Hand && moved.from() != null
                && (moved.from().zoneType() == ZoneType.Library || moved.from().zoneType() == ZoneType.Sideboard)) {
            drawnUnseen.add(moved.card().getId());
        } else {
            drawnUnseen.remove(moved.card().getId());
        }
        // A card left this hand unseen: which one is not known, so none of the rest is known to be there still.
        if (moved.from() != null && moved.from().zoneType() == ZoneType.Hand && (moved.card().isFaceDown()
                || moved.to().zoneType() == ZoneType.Library || moved.to().zoneType() == ZoneType.Exile)) {
            for (Player each : reports.game.getRegisteredPlayers()) {
                if (each.getView().equals(moved.from().player())) {
                    each.getCardsIn(ZoneType.Hand).forEach(card -> drawnUnseen.add(card.getId()));
                }
            }
        }
    }

    /** Where a card is now, as the tray says it: a zone, or a library's top or bottom. */
    String whereIs(int id) {
        return whereIs(id, List.of());
    }

    /** The same; of cards moved together ([with]), each with only those above it is on top. */
    String whereIs(int id, List<ActionReports.Move> with) {
        Card card = reports.game.findById(id);
        if (card == null || card.getZone() == null) {
            return null;
        }
        ZoneType zone = card.getZone().getZoneType();
        if (zone == ZoneType.Library) {
            if (reports.mixed.holds(id)) {
                return "shuffled";
            }
            List<Card> library = new ArrayList<>(card.getZone().getCards());
            int at = library.indexOf(card);
            if (library.subList(0, at).stream()
                    .allMatch(above -> with.stream().anyMatch(move -> move.cardId() == above.getId()))) {
                return "top";
            }
            return library.subList(at + 1, library.size()).stream()
                    .allMatch(below -> with.stream().anyMatch(move -> move.cardId() == below.getId())) ? "bottom" : "library";
        }
        return switch (zone) {
            case Hand -> "hand";
            case Graveyard -> "graveyard";
            case Battlefield -> "battlefield";
            case Exile -> "exile";
            case Stack -> "stack";
            default -> null;
        };
    }

    // --- per reader ------------------------------------------------------------------------

    /**
     * The latest report as [reader] reads it, for its snapshot, or null.
     * {@code shown} draws a card the reader may see.
     */
    public JsonObject reportFor(Player reader,
            java.util.function.Function<Card, JsonObject> shown, java.util.function.ToIntFunction<Player> seatOf) {
        if (reader == null) {
            return null;
        }
        // Every report this reader has not closed, each
        // in their words: the newest in full, the older ones gathered with
        // it (oldest first), each with its own key, stamp and cards.
        List<JsonObject> open = new ArrayList<>();
        for (ReportBook.Entry<Player, ActionReports.Report> entry : reports.book.openFor(reader)) {
            JsonObject one = render(entry.report(), entry.onlyFor() != null, reader, shown, seatOf);
            if (one != null) {
                open.add(one);
            }
        }
        if (open.isEmpty()) {
            return null;
        }
        // The owner's choice: the last 10; the older ones still
        // open are named as `earlierCards`, in this reader's words, for the
        // footer "Earlier: Ponder and Opt -- in the play log".
        JsonArray earlier = new JsonArray();
        for (JsonObject one : ReportBook.dropped(open)) {
            earlier.add(nameOf(one));
        }
        open = ReportBook.window(open);
        JsonObject newest = open.get(open.size() - 1);
        if (open.size() > 1) {
            JsonArray older = new JsonArray();
            open.subList(0, open.size() - 1).forEach(older::add);
            newest.add("gathered", older);
        }
        if (!earlier.isEmpty()) {
            newest.add("earlierCards", earlier);
        }
        return newest;
    }

    /** A report as the footer names it: its card, else its heading without the colon. */
    public static String nameOf(JsonObject report) {
        if (report.has("source") && !report.get("source").isJsonNull()
                && !report.get("source").getAsString().isBlank()) {
            return report.get("source").getAsString();
        }
        String title = report.has("title") && !report.get("title").isJsonNull() ? report.get("title").getAsString() : "";
        return title.replaceAll(":\\s*$", "").trim();
    }

    /** One report as [reader] reads it, or null when it tells them nothing. */
    private JsonObject render(ActionReports.Report report, boolean personal, Player reader,
            java.util.function.Function<Card, JsonObject> shown, java.util.function.ToIntFunction<Player> seatOf) {
        // The other player's choices and flips this reader was told.
        List<ActionReports.Value> told = new ArrayList<>();
        for (ActionReports.Value value : report.values.getOrDefault(reader, List.of())) {
            if (ReportWords.showsValue(reader, value.who(), value.mark())) {
                told.add(value);
            }
        }
        boolean main = ReportWords.tells(report.kind, reader, report.actor, report.subject, report.chooser)
                || (report.emptyHand && reader == report.chooser);
        // An empty look, made for this reader alone.
        if (personal) {
            main = true;
            told = List.of();
        }
        if (!main && told.isEmpty()) {
            return null;
        }
        // The game's own report: no player did it ("by" 0, the
        // page's shield medallion), the deck it is about in the by-line.
        // The companion check is the same kind of report: the deck's, by printing.
        if (report.kind == ActionReports.Kind.ANTE || report.kind == ActionReports.Kind.NO_COMPANION) {
            if (reader != report.subject) {
                return null; // its owner's alone (HID-001)
            }
            JsonObject out = new JsonObject();
            out.addProperty("key", "action:" + report.key);
            out.addProperty("stamp", report.key);
            out.addProperty("by", 0);
            out.addProperty("byWords", "Your deck");
            out.addProperty("source", report.source);
            JsonArray cards = new JsonArray();
            int n = 0;
            for (forge.item.PaperCard paper : report.ante) {
                JsonObject card = TurnReports.anteCard(paper, seatOf.applyAsInt(report.subject), "action:" + report.key + ":" + n++);
                if (report.kind == ActionReports.Kind.NO_COMPANION) {
                    card.remove("to"); // Still in the deck, never "out of the game"
                }
                cards.add(card);
            }
            out.add("cards", cards);
            out.addProperty("said", report.kind == ActionReports.Kind.NO_COMPANION ? ReportWords.noCompanionWords(ReportWords.names(report.ante))
                    : ActionWords.anteWords(ReportWords.names(report.ante)));
            return out;
        }
        ReportWords.Words w = new ReportWords.Words(reader, report.actor);
        JsonObject out = new JsonObject();
        out.addProperty("key", "action:" + report.key);
        out.addProperty("stamp", report.key);
        out.addProperty("by", seatOf.applyAsInt(report.actor));
        out.addProperty("source", report.source);
        // The cards and the sentence as this reader was first told them.
        final boolean says = main;
        ActionReports.AsTold once = report.asTold.computeIfAbsent(reader,
                who -> readOnce(report, says, who, w, shown, seatOf));
        out.add("cards", cardsNow(once, shown));
        // The pictures that are not cards: a colour chosen, a coin flipped.
        JsonArray marks = new JsonArray();
        List<String> words = new ArrayList<>();
        if (once.said != null && !once.said.isEmpty()) {
            words.add(once.said);
        }
        List<String> votes = new ArrayList<>();
        for (ActionReports.Value value : told) {
            (ActionReports.VOTE.equals(value.detail()) ? votes : words).add(value.sentence());
            if (value.mark() != null) {
                JsonObject mark = new JsonObject();
                mark.addProperty("kind", value.mark());
                if ("coin".equals(value.mark())) {
                    mark.addProperty("won", "won".equals(value.detail()));
                } else if (value.detail() != null) {
                    mark.addProperty(value.mark(), value.detail());
                }
                marks.add(mark);
            }
        }
        if (words.isEmpty() && votes.isEmpty()) {
            return null;
        }
        // A completed dungeon's picture is its map.
        if (main && report.kind == ActionReports.Kind.DUNGEON) {
            JsonObject mark = new JsonObject();
            mark.addProperty("kind", "dungeon");
            mark.addProperty("dungeon", report.source);
            marks.add(mark);
        }
        if (!marks.isEmpty()) {
            out.add("marks", marks);
        }
        if (!words.isEmpty()) {
            votes.add(String.join(" ", words));
        }
        out.addProperty("said", String.join("\n", votes));
        return out;
    }

    /**
     * The cards as they were told, and what may still be
     * read from the game: the link to the card on the reader's own board
     * (only one the reader can identify now: a card this report
     * named that lies face down today stays a back), and where a fizzled
     * spell went once it has left the stack.
     */
    private JsonArray cardsNow(ActionReports.AsTold once, java.util.function.Function<Card, JsonObject> shown) {
        if (once.leaving >= 0) {
            String place = whereIs(once.leaving);
            if (!"stack".equals(place)) {
                if (place != null) {
                    once.cards.get(0).getAsJsonObject().addProperty("to", place);
                }
                once.leaving = -1;
            }
        }
        JsonArray cards = once.cards.deepCopy();
        for (int i = 0; i < once.ids.size(); i++) {
            Card now = once.ids.get(i) < 0 ? null : reports.game.findById(once.ids.get(i));
            JsonObject live = now == null ? null : shown.apply(now);
            if (live != null && live.has("known") && live.get("known").getAsBoolean()) {
                cards.get(i).getAsJsonObject().addProperty("table", "card:" + now.getId());
            }
        }
        return cards;
    }

    /** [report]'s cards and sentence for [reader], read from the game once. */
    private ActionReports.AsTold readOnce(ActionReports.Report report, boolean main, Player reader, ReportWords.Words w,
            java.util.function.Function<Card, JsonObject> shown, java.util.function.ToIntFunction<Player> seatOf) {
        ActionReports.AsTold once = new ActionReports.AsTold();
        java.util.Set<Integer> shownHere = report.shownTo.getOrDefault(seatOf.applyAsInt(reader), java.util.Set.of());
        List<String> named = new ArrayList<>();
        java.util.Set<Integer> visibleIds = new java.util.HashSet<>();
        int hidden = 0;
        JsonArray cards = once.cards;
        int n = 0;
        for (ActionReports.Move move : report.moves) {
            Card card = reports.game.findById(move.cardId());
            String to = report.where.get(move.cardId());
            // A fizzle: the spell (a copy has ceased to exist: as
            // it was), then each card it aimed at, where it is now, only while
            // this reader may see it -- its owner, a public place, or a hand it
            // went to face up (the reader watched it go there).
            if (report.kind == ActionReports.Kind.FIZZLE) {
                boolean spell = n == 0 && (move.from() == ZoneType.Stack || report.unpaid != null);
                Card shownCard = card != null ? card : report.cards.get(move.cardId());
                String place = card == null ? null : whereIs(move.cardId());
                // An unpaid trigger's card, face up where
                // the reader may see it (on the table, its owner's own).
                boolean visible = shownCard != null && (report.unpaid != null
                        ? !move.faceDown() && (move.owner() == reader || publicZone(place))
                        : spell ? !move.faceDown()
                        : move.owner() == reader || publicZone(place)
                        || ("hand".equals(place) && !move.faceDown() && !drawnUnseen.contains(move.cardId())));
                if (!spell && !visible) {
                    continue;
                }
                JsonObject entry;
                if (visible) {
                    entry = shown.apply(shownCard);
                    ActionReports.withoutCardIds(entry);
                    named.add(shownCard.getName());
                    visibleIds.add(move.cardId());
                } else {
                    entry = new JsonObject();
                    entry.addProperty("faceDown", true);
                    entry.addProperty("known", false);
                    entry.addProperty("seat", seatOf.applyAsInt(move.owner()));
                    hidden++;
                }
                entry.addProperty("id", "action:" + report.key + ":" + n++);
                once.ids.add(visible ? move.cardId() : -1);
                if (spell && "stack".equals(place)) {
                    once.leaving = move.cardId();
                }
                // Named or not, never where the reader can't look.
                if (spell && place != null && !"stack".equals(place) && (visible || publicZone(place))) {
                    entry.addProperty("to", place);
                } else if (!spell && place != null) {
                    entry.addProperty("toSaid", "in " + ReportWords.inWords(place, w.whose(move.owner()).equals("their")
                            ? move.owner().getName() + "'s" : w.whose(move.owner())));
                }
                cards.add(entry);
                continue;
            }
            // Out of a graveyard or face-up exile, a
            // card was public as it moved -- shown as it was there, never by
            // its id (into the other player's hand it is hidden from now on).
            boolean wasPublic = report.kind == ActionReports.Kind.RETURN && card != null && returnedInSight(move.from(), move.faceDown());
            // Off the table or the stack face up, a bounced card was
            // public as it left -- shown as it was, under the report's own id.
            if (report.kind == ActionReports.Kind.BOUNCE && card != null && !move.faceDown()) {
                wasPublic = true;
            }
            // A choice's card is kept only when it was public then
            // (Voice of All on the table; Stitch in Time on the stack, now in
            // a graveyard) -- shown as it was.
            if (report.kind == ActionReports.Kind.CHOICE && card != null) {
                wasPublic = true;
            }
            // Phased out on the battlefield, public (a face-down one stays a back).
            if (report.kind == ActionReports.Kind.PHASE && card != null && !move.faceDown()) {
                wasPublic = true;
            }
            // The spell on the stack and its new target were
            // in view as it changed (a face-down one stays a back).
            if (report.kind == ActionReports.Kind.RETARGET && card != null && !move.faceDown()) {
                wasPublic = true;
            }
            // The card that ended the turn or made a skip
            // was in view as it did (a face-down one stays a back).
            if ((report.kind == ActionReports.Kind.END_TURN || report.kind == ActionReports.Kind.SKIP) && card != null && !move.faceDown()) {
                wasPublic = true;
            }
            // The attacker and its blockers were on the table as
            // they fought (a face-down one stays a back).
            if (report.kind == ActionReports.Kind.TRAMPLE_KEPT) {
                if (card == null) {
                    card = report.cards.get(move.cardId());
                }
                wasPublic = card != null && !move.faceDown();
            }
            // The card that restarted
            // the game, or made a player controlled, was on the table as it
            // did -- shown as it was, never where it is now.
            // A chosen companion is revealed (CR 702.139a) and waits
            // face up in the command zone -- shown as it was.
            // The stickered permanent, on the table as it is now.
            if (report.kind == ActionReports.Kind.RESTART || report.kind == ActionReports.Kind.CONTROL || report.kind == ActionReports.Kind.COMPANION
                    || report.kind == ActionReports.Kind.SEARCH_CONTROL
                    || report.kind == ActionReports.Kind.STICKER) {
                card = report.cards.get(move.cardId());
                wasPublic = card != null;
                to = null;
            }
            // A card of the reader's own library that somebody else looked at
            // and left there (Jace, the Mind Sculptor) is not the reader's to
            // know, unless it was also revealed to them.
            boolean lookedAtByAnother = move.from() == ZoneType.Library && inLibrary(to)
                    && reader != report.actor && reader != report.chooser;
            boolean visible = card != null
                    && ((move.owner() == reader && !lookedAtByAnother) || publicZone(to) || wasPublic || shownHere.contains(move.cardId()));
            // What another player found for this reader, only where the reader
            // sees it now: a public place face up, or their own hand.
            if (report.kind == ActionReports.Kind.SEARCHED_FOR) {
                visible = card != null && (publicZone(to) ? !card.isFaceDown() : "hand".equals(to));
            }
            JsonObject entry;
            if (visible) {
                entry = shown.apply(card);
                // A merged (mutated) permanent's cards, what it is
                // attached to, its pair are other cards' ids, which a report
                // never carries (every report's cards).
                ActionReports.withoutCardIds(entry);
                // Returned in sight but face down (Missy): a plain back, as
                // every hidden card of a report is.
                if (entry.has("known") && !entry.get("known").getAsBoolean()) {
                    entry.keySet().retainAll(BACK);
                }
                named.add(card.getName());
                visibleIds.add(move.cardId());
            } else {
                entry = new JsonObject();
                entry.addProperty("faceDown", true);
                entry.addProperty("known", false);
                entry.addProperty("seat", seatOf.applyAsInt(move.owner()));
                hidden++;
            }
            // Never the card's own id: a reader could follow it.
            entry.addProperty("id", "action:" + report.key + ":" + n++);
            if (to != null) {
                entry.addProperty("to", to);
            }
            once.ids.add(visible ? move.cardId() : -1);
            cards.add(entry);
        }
        // Looks that moved nothing still show what was looked at, as backs.
        int backs = switch (report.kind) {
            case REORDER, SCRY -> report.count;
            case SURVEIL -> Math.max(0, report.count - report.moves.size());
            case DIG, REVEAL_TOP -> Math.max(0, report.count - report.moves.size());
            default -> 0;
        };
        for (int i = 0; i < backs; i++) {
            JsonObject entry = new JsonObject();
            entry.addProperty("faceDown", true);
            entry.addProperty("known", false);
            entry.addProperty("seat", seatOf.applyAsInt(report.subject));
            entry.addProperty("id", "action:" + report.key + ":" + n++);
            String to = switch (report.kind) {
                case REORDER -> "top";
                case SCRY -> i < report.top ? "top" : "bottom";
                case SURVEIL -> "top";
                default -> "bottom";
            };
            entry.addProperty("to", to);
            cards.add(entry);
        }
        if (main) {
            once.said = ReportWords.sentence(report, w, named, hidden, visibleIds);
        }
        return once;
    }

    static boolean inLibrary(String to) {
        return "top".equals(to) || "bottom".equals(to) || "library".equals(to) || "shuffled".equals(to);
    }

    static boolean publicZone(String to) {
        return "graveyard".equals(to) || "battlefield".equals(to) || "exile".equals(to) || "stack".equals(to);
    }
}
