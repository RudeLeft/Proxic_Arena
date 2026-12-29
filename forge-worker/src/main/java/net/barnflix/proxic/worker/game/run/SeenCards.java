package net.barnflix.proxic.worker.game.run;

import forge.game.Game;
import forge.game.player.Player;

import net.barnflix.proxic.worker.game.ask.MatchController;
import net.barnflix.proxic.worker.game.hidden.KnownTops;
import net.barnflix.proxic.worker.game.hidden.SeenHands;
import net.barnflix.proxic.worker.game.hidden.WireIds;
import net.barnflix.proxic.worker.game.report.ActionReports;
import net.barnflix.proxic.worker.game.report.Causes;
import net.barnflix.proxic.worker.game.report.Moves;
import net.barnflix.proxic.worker.game.view.CardFacts;
import net.barnflix.proxic.worker.game.view.CardNames;
import net.barnflix.proxic.worker.game.view.ViewerSnapshot;

import java.util.ArrayList;
import java.util.List;

/**
 * What each player has seen of the others' cards, and the numbers those cards go by.
 */
public final class SeenCards {

    private final GameHost gameHost;

    SeenCards(GameHost gameHost) {
        this.gameHost = gameHost;
    }

    /** Who has seen which hand card (SeenHands). */
    volatile SeenHands seen = new SeenHands();

    /** The cards each player put on top of its own library, in its order (KnownTops). */
    volatile KnownTops knownTops = new KnownTops();

    /** [seat] answered: these cards, top first, go on top of its own library (MatchController). */
    public void choseLibraryTop(int seat, java.util.List<Integer> topFirst) {
        knownTops.chose(seat, topFirst);
    }

    /** The number a card goes by for each viewer, where the game's own would name it (WireIds). */
    volatile WireIds wireIds = new WireIds(java.util.List.of(GameHost.PUBLIC_SEAT));

    /** A new game, or one restarted: nobody has seen anything. */
    void forgetSeen() {
        seen = new SeenHands();
        java.util.List<Integer> viewers = new java.util.ArrayList<>(new java.util.TreeSet<>(gameHost.seatOf.values()));
        viewers.add(GameHost.PUBLIC_SEAT);
        wireIds = new WireIds(viewers);
    }

    /** Forge showed [seat] these cards of another player's hand (MatchController#reveal). */
    public void seenInHand(int seat, java.util.List<Integer> cardIds) {
        Game current = gameHost.game;
        if (current == null || cardIds.isEmpty()) {
            return;
        }
        settleSeen();
        seen.saw(seat, cardIds);
        java.util.Map<Player, Integer> seats = gameHost.boardSender.seatsByPlayer(current);
        Player viewer = playerAt(seats, seat);
        java.util.Map<Integer, java.util.List<SeenHands.Shown>> byOwner = new java.util.LinkedHashMap<>();
        for (int id : cardIds) {
            forge.game.card.Card card = current.findById(id);
            if (card == null || viewer == null || card.getZone() == null
                    || !card.getZone().is(forge.game.zone.ZoneType.Hand)) {
                continue;
            }
            com.google.gson.JsonObject face = CardFacts.describeShown(card, viewer.getView(), seats);
            ActionReports.withoutCardIds(face);
            byOwner.computeIfAbsent(seats.getOrDefault(card.getZone().getPlayer(), 0), k -> new java.util.ArrayList<>())
                    .add(new SeenHands.Shown(id, wholeName(card), CardNames.cardName(card), printing(card), face));
        }
        byOwner.forEach((owner, shown) -> {
            Player hand = playerAt(seats, owner);
            if (hand != null) {
                seen.look(seat, owner, current.getPhaseHandler().getTurn(),
                        hand.getCardsIn(forge.game.zone.ZoneType.Hand).size(), shown, wireIds);
            }
        });
    }

    private static Player playerAt(java.util.Map<Player, Integer> seats, int seat) {
        for (java.util.Map.Entry<Player, Integer> one : seats.entrySet()) {
            if (one.getValue() == seat) {
                return one.getKey();
            }
        }
        return null;
    }

    /** The whole card's name, whichever half or face is up ("Bonecrusher Giant" for Stomp). */
    private static String wholeName(forge.game.card.Card card) {
        return card.getPaperCard() == null ? card.getName() : card.getPaperCard().getName();
    }

    private static String printing(forge.game.card.Card card) {
        return card == null || card.getPaperCard() == null ? null
                : card.getPaperCard().getEdition() + "/" + card.getPaperCard().getCollectorNumber();
    }

    /** [seat] was shown this card in the hand it is in now, and can still be sure of it (SeenHands). */
    public boolean seenInHandBy(int cardId, int seat) {
        settleSeen();
        return seen.seenBy(cardId, seat);
    }

    /** A card changed zone: for what was seen of a hand, and for the numbers cards go by. */
    void movedInSight(forge.game.card.CardView card, String from, Integer fromSeat, String to, Integer toSeat,
            String where) {
        Game current = gameHost.game;
        Causes now = gameHost.causes;
        wireIds.moved(card.getId(), from, fromSeat, to, toSeat,
                new WireIds.Marks(gameHost.payments.latest(), gameHost.rollsLatest(), now == null ? 0 : now.latestStamp()));
        forge.game.card.Card real = current == null ? null : current.findById(card.getId());
        boolean inSight = !WireIds.hidden(GameHost.PUBLIC_SEAT, from, fromSeat) || !WireIds.hidden(GameHost.PUBLIC_SEAT, to, toSeat);
        boolean down = card.isFaceDown();
        seen.moved(new SeenHands.Fact(card.getId(), from, fromSeat, to, toSeat, down,
                down || !inSight ? null : CardNames.cardName(card),
                real == null ? null : wholeName(real),
                down || !inSight ? null : printing(real), where,
                current != null && current.getStack().isResolving()));
    }

    /**
     * What has moved since the last frame, read as the table is
     * now: before every board, every question and every look at a hand.
     */
    void settleSeen() {
        Game current = gameHost.game;
        if (current == null) {
            return;
        }
        java.util.Map<Player, Integer> seats = gameHost.boardSender.seatsByPlayer(current);
        java.util.List<SeenHands.Left> left = seen.settle(new SeenHands.Table() {
            private forge.game.zone.ZoneType zone(int card) {
                forge.game.card.Card now = current.findById(card);
                return now == null || now.getZone() == null ? null : now.getZone().getZoneType();
            }

            @Override
            public String publicZone(int card) {
                String name = Moves.zoneName(zone(card));
                return java.util.List.of("battlefield", "stack", "exile", "graveyard", "command").contains(name)
                        ? name : null;
            }

            @Override
            public boolean faceDown(int card) {
                return current.findById(card).isFaceDown();
            }

            @Override
            public String name(int card) {
                return CardNames.cardName(current.findById(card));
            }

            @Override
            public boolean land(int card) {
                forge.game.card.Card now = current.findById(card);
                return now != null && now.isLand();
            }

            @Override
            public boolean foretold(int card) {
                forge.game.card.Card now = current.findById(card);
                return now != null && now.isForetold();
            }

            @Override
            public boolean beingCast(int card) {
                forge.game.card.Card now = current.findById(card);
                return now != null && zone(card) == forge.game.zone.ZoneType.Stack && QuestionFacts.notOnStack(current, now);
            }

            @Override
            public boolean drawn(int card) {
                forge.game.card.Card now = current.findById(card);
                return current.getPhaseHandler().getTurn() == 0 || now == null || now.getDrawnThisTurn();
            }

            @Override
            public int handSize(int seat) {
                Player player = playerAt(seats, seat);
                return player == null ? 0 : player.getCardsIn(forge.game.zone.ZoneType.Hand).size();
            }
        });
        wireIds.settle((viewer, id) -> {
            forge.game.card.Card card = current.findById(id);
            if (card == null) {
                return true;
            }
            Player who = playerAt(seats, viewer);
            return who == null ? ViewerSnapshot.publicly(card.getView(), seats.keySet())
                    : ViewerSnapshot.maySee(card, who.getView());
        }, left);
    }

    /** The cards of other players' hands the game lets [seat] see now (HID-002). */
    java.util.Set<Integer> openHands(Game current, int seat) {
        java.util.Set<Integer> out = new java.util.HashSet<>();
        Player viewer = playerAt(gameHost.boardSender.seatsByPlayer(current), seat);
        for (Player other : current.getRegisteredPlayers()) {
            for (forge.game.card.Card card : other.getCardsIn(forge.game.zone.ZoneType.Hand)) {
                if (viewer != null && other != viewer && ViewerSnapshot.maySee(card, viewer.getView())) {
                    out.add(card.getId());
                }
            }
        }
        return out;
    }

    /** The library cards [board] shows [seat] (LibraryTops), by the game's own ids. */
    static java.util.Set<Integer> topsShown(com.google.gson.JsonObject board) {
        return board.has("libraryTop") ? WireIds.cardsIn(board.get("libraryTop").toString()) : java.util.Set.of();
    }

    /** The cards of other players' hands [seat] still sees for certain, and the numbers they go by. */
    java.util.Map<Integer, Integer> handWires(Game current, int seat) {
        java.util.Map<Integer, Integer> out = new java.util.HashMap<>();
        Player viewer = playerAt(gameHost.boardSender.seatsByPlayer(current), seat);
        seen.wires(seat).forEach((id, wire) -> {
            forge.game.card.Card card = current.findById(id);
            if (card != null && viewer != null && card.getZone() != null
                    && card.getZone().is(forge.game.zone.ZoneType.Hand)
                    && !ViewerSnapshot.maySee(card, viewer.getView())) {
                out.put(id, wire);
            }
        });
        return out;
    }

    /**
     * [ask], a question for [seat], with every card by the number
     * it goes by for that seat; `subjectFor` says what its subject is called
     * on the other boards, where that differs (the waiting line's ring).
     */
    public com.google.gson.JsonObject wired(int seat, com.google.gson.JsonObject ask) {
        Game current = gameHost.game;
        if (current == null) {
            return ask;
        }
        settleSeen();
        Player viewer = playerAt(gameHost.boardSender.seatsByPlayer(current), seat);
        java.util.Map<Integer, Integer> inHand = handWires(current, seat);
        java.util.Set<Integer> named = null;
        for (Player other : current.getRegisteredPlayers()) {
            if (viewer == null || other == viewer) {
                continue;
            }
            named = named == null ? WireIds.cardsIn(ask.toString()) : named;
            // A look into their library (or sideboard) sends the game's own ids.
            java.util.Set<Integer> looked = new java.util.HashSet<>();
            for (forge.game.zone.ZoneType zone : java.util.List.of(forge.game.zone.ZoneType.Library, forge.game.zone.ZoneType.Sideboard)) {
                for (forge.game.card.Card card : other.getCardsIn(zone)) {
                    if (named.contains(card.getId())) {
                        looked.add(card.getId());
                    }
                }
            }
            wireIds.sentFromHidden(seat, looked);
            for (forge.game.card.Card card : other.getCardsIn(forge.game.zone.ZoneType.Hand)) {
                if (inHand.containsKey(card.getId()) || ViewerSnapshot.maySee(card, viewer.getView())) {
                    continue;
                }
                if (named.contains(card.getId())) {
                    wireIds.inQuestion(seat, card.getId());
                }
            }
        }
        com.google.gson.JsonObject out = wireIds.question(seat, ask, inHand);
        com.google.gson.JsonObject about = ask.has("about") ? ask.getAsJsonObject("about") : null;
        String subjectId = about != null && about.has("seen") ? about.get("seen").getAsString() : "";
        if (subjectId.startsWith("card:")) {
            com.google.gson.JsonObject others = new com.google.gson.JsonObject();
            String here = wireIds.name(seat, subjectId);
            java.util.Set<Integer> readers = new java.util.TreeSet<>(gameHost.seatOf.values());
            readers.add(GameHost.PUBLIC_SEAT);
            for (int reader : readers) {
                String there = wireIds.name(reader, subjectId);
                if (!there.equals(here)) {
                    others.addProperty(String.valueOf(reader), there);
                }
            }
            if (others.size() > 0) {
                out = out == ask ? ask.deepCopy() : out;
                out.add("subjectFor", others);
            }
        }
        return out;
    }

    /** An answer from [seat], with every card by the game's own id again. */
    public String unwired(int seat, String actionId) {
        Game current = gameHost.game;
        return current == null ? actionId : wireIds.answer(seat, actionId, handWires(current, seat));
    }

    /**
     * `knownTop`, the owner's own snapshot only: each card
     * described as shown to its owner (it was), under a stand-in id (KnownTops).
     */
    void addKnownTop(com.google.gson.JsonObject snapshot, Player owner, int seat,
            java.util.Map<Player, Integer> seats) {
        forge.game.card.CardCollectionView library = owner.getCardsIn(forge.game.zone.ZoneType.Library);
        java.util.List<Integer> ids = new java.util.ArrayList<>();
        java.util.Map<Integer, forge.game.card.Card> byId = new java.util.HashMap<>();
        for (forge.game.card.Card card : library) {
            ids.add(card.getId());
            byId.put(card.getId(), card);
        }
        knownTops.addTo(snapshot, seat, ids, id -> {
            forge.game.card.Card card = byId.get(id);
            return card == null ? null : CardFacts.describeShown(card, owner.getView(), seats);
        });
    }
}
