package net.barnflix.proxic.worker.game.run;

import forge.game.Game;
import forge.game.player.Player;

import net.barnflix.proxic.worker.game.ask.CanPay;
import net.barnflix.proxic.worker.game.combat.BlockRefusals;
import net.barnflix.proxic.worker.game.combat.CombatChoices;
import net.barnflix.proxic.worker.game.combat.CombatDamage;
import net.barnflix.proxic.worker.game.hidden.HiddenIds;
import net.barnflix.proxic.worker.game.hidden.WireIds;
import net.barnflix.proxic.worker.game.lab.Timing;
import net.barnflix.proxic.worker.game.report.ActionReports;
import net.barnflix.proxic.worker.game.report.Moves;
import net.barnflix.proxic.worker.game.report.PlayLog;
import net.barnflix.proxic.worker.game.report.StackLeft;
import net.barnflix.proxic.worker.game.report.Survivors;
import net.barnflix.proxic.worker.game.view.ViewerSnapshot;

import java.util.ArrayList;
import java.util.List;

/**
 * Sends each player the table as they may see it.
 */
public final class BoardSender {

    private final GameHost gameHost;

    BoardSender(GameHost gameHost) {
        this.gameHost = gameHost;
    }

    /** How many public log lines wait for a spectator (the server keeps as many). */
    static final int PUBLIC_LOG_KEPT = 2_000;

    /**
     * The public play log's lines not yet sent: every round's
     * while nobody watches (the public view is not built then), handed to
     * the next public view so a spectator reads the game from its start.
     */
    private final java.util.ArrayDeque<com.google.gson.JsonElement> publicBacklog = new java.util.ArrayDeque<>();

    /**
     * On each controlled player's entry, the card that
     * made it so (Mindslaver, where it lies now): "controlledFrom": "card:N",
     * for the square on the chain round that player's plate. HiddenIds strips
     * it like any id of a card the viewer cannot see now.
     */
    private void addControlSources(com.google.gson.JsonObject snapshot, Game current) {
        ActionReports reports = gameHost.actions();
        if (reports == null || !snapshot.has("players")) {
            return;
        }
        java.util.Map<forge.game.player.Player, Integer> seats = seatsByPlayer(current);
        for (com.google.gson.JsonElement each : snapshot.getAsJsonArray("players")) {
            com.google.gson.JsonObject entry = each.getAsJsonObject();
            if (!entry.has("controlledBy") || !entry.has("seat")) {
                continue;
            }
            int seat = entry.get("seat").getAsInt();
            for (forge.game.player.Player player : current.getRegisteredPlayers()) {
                if (seats.getOrDefault(player, 0) != seat) {
                    continue;
                }
                if (reports.turnReports.controlledForASearch(player)) {
                    entry.remove("controlledBy");
                    continue;
                }
                forge.game.card.Card source = reports.turnReports.controlSource(player);
                if (source != null) {
                    entry.addProperty("controlledFrom", "card:" + source.getId());
                }
            }
        }
    }

    public void publishSnapshots() {
        Game current = gameHost.game;
        if (current == null) {
            return;
        }
        // The ante report waits for the game's first turn (the
        // opening hands kept), then goes to its deck's owner.
        ActionReports reports = gameHost.actions();
        if (reports != null && current.getPhaseHandler().getTurn() > 0) {
            reports.turnReports.releaseAnte();
        }
        gameHost.seenCards.settleSeen();
        long revision = gameHost.gate.bumpStateVersion();
        // (test only) this round's marks; 0 while timing is off.
        long round0 = Timing.now();
        long seatsFrom = 0L;
        // B13: this round's damage, sent once, to every seat (damage is
        // public). The key is the round's, so a board plays it once.
        com.google.gson.JsonObject damage = null;
        String step = gameHost.damageWatch.damageStep;
        if (step != null) {
            gameHost.damageWatch.walkerHits(current);
        }
        synchronized (gameHost.damageWatch.damageDealt) {
            // Prevented hits, once Forge has finished replacing
            // the damage (a replacement question can publish mid-way).
            if (!gameHost.movesWatch.preventing.isEmpty() && !Survivors.replacingDamage(current)) {
                java.util.List<com.google.gson.JsonObject> all = Survivors.withPrevented(
                        new java.util.ArrayList<>(gameHost.damageWatch.damageDealt), java.util.List.copyOf(gameHost.movesWatch.preventing));
                gameHost.damageWatch.damageDealt.clear();
                gameHost.damageWatch.damageDealt.addAll(all);
                gameHost.movesWatch.preventing.clear();
            }
            // A creature dealt lethal damage that stays: indestructible.
            for (com.google.gson.JsonObject hit : gameHost.damageWatch.damageDealt) {
                com.google.gson.JsonObject target = hit.getAsJsonObject("target");
                if (hit.get("amount").getAsInt() > 0 && target != null && target.has("object")) {
                    String id = target.get("object").getAsString();
                    try {
                        forge.game.card.Card card =
                                current.findById(Integer.parseInt(id.substring("card:".length())));
                        if (Survivors.heldLethal(card)) {
                            gameHost.movesWatch.survived.add(new Survivors.Survived(card.getId(), "indestructible"));
                        }
                    } catch (RuntimeException e) {
                        // not a card Forge still has: nothing to tell
                    }
                }
            }
            if (!gameHost.damageWatch.damageDealt.isEmpty()) {
                // A damage step's own damage says so, with who
                // fought whom and the life it gained; the step is then over
                // (a spell cast later in the step is a wave of its own).
                java.util.List<com.google.gson.JsonObject> gains;
                synchronized (gameHost.damageWatch.lifeGained) {
                    gains = java.util.List.copyOf(gameHost.damageWatch.lifeGained);
                }
                damage = CombatDamage.wave("damage:" + revision, gameHost.damageWatch.damageDealt, step, gameHost.damageWatch.stepFights, gains);
                gameHost.damageWatch.damageDealt.clear();
                // A fight or bite spell's damage: who
                // fought whom, in a combat step's shape, marked `fight`.
                synchronized (gameHost.movesWatch.spellFights) {
                    if (step == null && gameHost.movesWatch.spellFights.size() > 0) {
                        damage.addProperty("fight", true);
                        damage.add("fights", gameHost.movesWatch.spellFights.deepCopy());
                    }
                }
                if (step != null) {
                    gameHost.fightShow.sent(revision, damage);
                    gameHost.damageWatch.beginDamageStep(null);
                }
            }
        }
        // This round's life and poison changes, told to everyone
        // (life is public), each with its kind; sources stripped per seat below.
        com.google.gson.JsonObject life = gameHost.damageWatch.lifeChanges.flush("life:" + revision);
        // This round's moves, each seat its own view of them.
        java.util.List<Moves.Move> moved;
        synchronized (gameHost.movesWatch.movesMade) {
            moved = java.util.List.copyOf(gameHost.movesWatch.movesMade);
            gameHost.movesWatch.movesMade.clear();
        }
        // What merged into what, from Forge's own state.
        moved = Moves.withInto(moved, MovesWatch.mergedInto(current));
        // A flicker (exiled and back in one go) is one move.
        moved = Moves.flickers(moved);
        com.google.gson.JsonArray phasedNow;
        synchronized (gameHost.movesWatch.phases) {
            phasedNow = Survivors.phasedJson(gameHost.movesWatch.phases);
            gameHost.movesWatch.phases.clear();
        }
        com.google.gson.JsonArray survivedNow;
        synchronized (gameHost.movesWatch.survived) {
            survivedNow = Survivors.survivedJson(gameHost.movesWatch.survived);
            gameHost.movesWatch.survived.clear();
        }
        // Entries that left without resolving, of those
        // a board already showed; then the stack this round's boards show.
        com.google.gson.JsonArray leftJson;
        synchronized (gameHost.movesWatch.leftNow) {
            leftJson = StackLeft.json(gameHost.movesWatch.leftNow, gameHost.movesWatch.toldStack);
            gameHost.movesWatch.leftNow.clear();
        }
        java.util.Set<Integer> stackShown = new java.util.HashSet<>();
        current.getStack().forEach(instance -> stackShown.add(instance.getId()));
        gameHost.movesWatch.toldStack = stackShown;
        // The creatures the game offers as blockers.
        com.google.gson.JsonArray blockerCandidates = CombatChoices.candidatesJson(current, gameHost.movesWatch.attackersDeclared && !gameHost.movesWatch.blocksDeclared);
        // Blocks not sent yet change what may block: only the player choosing them is told that.
        if (blockerCandidates.isEmpty() || current.getCombat() == null || current.getCombat().getAllBlockers().isEmpty()) {
            candidatesBefore = blockerCandidates;
        }
        // A lone block refused for menace since the last round: told once, to every board.
        com.google.gson.JsonArray blockRefused = BlockRefusals.drain(gameHost.questionFacts.blockRefusedNow);
        gameHost.movesWatch.sacrificing.clear();
        gameHost.movesWatch.spending.clear();
        synchronized (gameHost.movesWatch.spellFights) {
            while (gameHost.movesWatch.spellFights.size() > 0) {
                gameHost.movesWatch.spellFights.remove(0);
            }
        }
        // Spent moves, shuffles and crews, this round's.
        java.util.Set<Integer> spentMoves;
        synchronized (gameHost.movesWatch.spentNow) {
            spentMoves = java.util.Set.copyOf(gameHost.movesWatch.spentNow);
            gameHost.movesWatch.spentNow.clear();
        }
        com.google.gson.JsonArray shuffles = new com.google.gson.JsonArray();
        synchronized (gameHost.movesWatch.shuffledNow) {
            gameHost.movesWatch.shuffledNow.forEach(shuffles::add);
            gameHost.movesWatch.shuffledNow.clear();
        }
        com.google.gson.JsonArray crews = new com.google.gson.JsonArray();
        synchronized (gameHost.movesWatch.crewedNow) {
            gameHost.movesWatch.crewedNow.forEach(crews::add);
            gameHost.movesWatch.crewedNow.clear();
        }
        // The owner's choice: no graveyard line is told any more --
        // the report window explains what the other player did (ActionReports).
        // This round's play log lines, each seat its own, sent
        // IN this round's snapshots so no line is ahead of the board (HID-005).
        PlayLog log = gameHost.playLog;
        java.util.Map<Integer, com.google.gson.JsonArray> logLines =
                log == null ? java.util.Map.of() : log.flush(revision);
        // Every hand and library, by seat: no seat is sent a live id for a
        // card in one it cannot see (HiddenIds).
        java.util.Map<Integer, java.util.Map<String, java.util.List<Integer>>> hiddenZones =
                HiddenIds.zonesOf(current, seatsByPlayer(current));
        gameHost.gameEnd.noteLosses(current);
        // REGISTERED players, not getPlayers(): Forge removes a player
        // who has lost, so the final board went to the winner alone
        // and showed the winner alone.
        for (Player player : current.getRegisteredPlayers()) {
            // The player's OWN seat, by its ORIGINAL lobby player.
            // getLobbyPlayer() is the CURRENT controller's: under
            // Mindslaver the controlled player was filed under the
            // master's seat, so the master got two snapshots per
            // round -- one built from the controlled player's view --
            // and the controlled player got none.
            Integer seat = gameHost.seatOf.get(player.getOriginalLobbyPlayer());
            if (seat == null) {
                continue;
            }
            if (player.hasLost() && !current.isGameOver()) {
                gameHost.gate.leave(seat);
            }
            if (gameHost.gate.isOut(seat)) {
                // Out, they watch as a spectator does (below).
                continue;
            }
            long seat0 = Timing.now();
            if (seatsFrom == 0L) {
                seatsFrom = seat0;
            }
            com.google.gson.JsonObject snapshot =
                    ViewerSnapshot.of(
                            current,
                            player,
                            seatsByPlayer(current),
                            revision,
                            java.util.List.of(),
                            gameHost.epoch.get(),
                            gameHost.causes,
                            gameHost.seenCards.seen);
            long seatViewed = Timing.now();
            // The owner's choice: attackers or blockers still being chosen: this seat's alone.
            gameHost.hideDeclaring(current, snapshot, seat, blockRefused.size() > 0);
            if (damage != null) {
                snapshot.add("damage", damage.deepCopy());
            }
            if (life != null) {
                snapshot.add("life", life.deepCopy());
            }
            addHandCosts(snapshot, player);
            addControlSources(snapshot, current);
            // The cards this player put on top of its own
            // library in its own order: in ITS snapshot alone (HID-001), never
            // the other seat's or the public view's.
            gameHost.seenCards.addKnownTop(snapshot, player, seat, seatsByPlayer(current));
            // This seat's own turn is being passed for
            // it (nothing it can play): the act button says so, this turn only.
            // The resting stack entry says so, the same on every board.
            gameHost.rests.mark(snapshot);
            com.google.gson.JsonObject passing = gameHost.stops().passingFor(seat, player, current);
            if (passing != null) {
                snapshot.add("passing", passing);
            }
            snapshot.add("rolls", gameHost.rollsSoFar());
            snapshot.add("payments", gameHost.payments.forViewer(seat));
            if (!moved.isEmpty()) {
                snapshot.add("moves", Moves.forViewer(moved, seat, spentMoves));
            }
            if (phasedNow.size() > 0) {
                snapshot.add("phased", phasedNow.deepCopy());
            }
            if (survivedNow.size() > 0) {
                snapshot.add("survived", survivedNow.deepCopy());
            }
            if (leftJson.size() > 0) {
                snapshot.add("left", leftJson.deepCopy());
            }
            addCandidates(snapshot, seat, blockerCandidates, blockRefused.size() > 0);
            if (blockRefused.size() > 0) {
                snapshot.add("blockRefused", blockRefused.deepCopy());
            }
            // Public: a shuffle and a crew are seen by everyone.
            if (shuffles.size() > 0) {
                snapshot.add("shuffles", shuffles.deepCopy());
            }
            if (crews.size() > 0) {
                snapshot.add("crewed", crews.deepCopy());
            }
            com.google.gson.JsonArray lines = logLines.get(seat);
            if (lines != null && lines.size() > 0) {
                // A card's id only while this board shows the card.
                PlayLog.keepShownIds(lines, PlayLog.cardIds(snapshot));
                snapshot.add("playLog", lines);
            }
            // The history sent with the board (moves, payments, rolls, the
            // play log...) keeps no id of a card now in a hand or a library
            // this seat cannot see: the name stays, the handle goes.
            // A report card's link to the table, only
            // to a card this board shows; then nothing hidden, under any key.
            // Last, every sentence on the board, tidied.
            long seatAdded = Timing.now();
            CardNamesKept.tidyTexts(snapshot, gameHost.cardNames.namesToKeep());
            WireIds.linkHand(snapshot, gameHost.seenCards.handWires(current, seat));
            HiddenIds.keepTableLinks(snapshot);
            HiddenIds.strip(snapshot, HiddenIds.hiddenZones(hiddenZones, seat));
            gameHost.seenCards.wireIds.sentFromHidden(seat, SeenCards.topsShown(snapshot));
            // Last: every card by the number it goes by for this seat.
            gameHost.seenCards.wireIds.board(seat, snapshot);
            gameHost.seenCards.wireIds.shows(seat, gameHost.seenCards.openHands(current, seat));
            long seatHidden = Timing.now();
            try {
                gameHost.snapshotSink.accept(seat, snapshot);
            } catch (RuntimeException e) {
                // A transport problem must not stop the game.
                System.err.println("proxic: snapshot not delivered: " + e);
            }
            seatMark(revision, seat, seat0, seatViewed, seatAdded, seatHidden);
        }
        // The public play log (what every player may see, as
        // "Bob drew a card"): kept while nobody watches, so the first
        // spectator gets the game's log so far with the public view.
        com.google.gson.JsonArray publicLines = logLines.get(GameHost.PUBLIC_SEAT);
        java.util.Set<String> outOfSight = new java.util.HashSet<>();
        for (Moves.Move move : moved) {
            if (WireIds.hidden(GameHost.PUBLIC_SEAT, move.to(), move.toSeat())) {
                outOfSight.add("card:" + move.card());
            }
        }
        synchronized (publicBacklog) {
            if (publicLines != null) {
                publicLines.forEach(publicBacklog::addLast);
            }
            // Back in sight later, it is another card to whoever starts watching.
            PlayLog.forgetIds(publicBacklog, outOfSight);
            while (publicBacklog.size() > PUBLIC_LOG_KEPT) {
                publicBacklog.removeFirst();
            }
        }
        // The public view, for spectators, as seat 0: built
        // with no viewer, so it holds only what every player can see.
        java.util.List<Integer> out = gameHost.seatOf.values().stream().filter(gameHost.gate::isOut).toList();
        if (gameHost.watched || !out.isEmpty()) {
            long public0 = Timing.now();
            com.google.gson.JsonObject everyone = ViewerSnapshot.of(
                    current, null, seatsByPlayer(current), revision, java.util.List.of(), gameHost.epoch.get(), gameHost.causes);
            long publicViewed = Timing.now();
            gameHost.hideDeclaring(current, everyone, GameHost.PUBLIC_SEAT, blockRefused.size() > 0);
            if (damage != null) {
                everyone.add("damage", damage.deepCopy());
            }
            if (life != null) {
                everyone.add("life", life.deepCopy());
            }
            addControlSources(everyone, current);
            gameHost.rests.mark(everyone);
            everyone.add("rolls", gameHost.rollsSoFar());
            everyone.add("payments", gameHost.payments.forViewer(null));
            if (!moved.isEmpty()) {
                everyone.add("moves", Moves.forViewer(moved, null, spentMoves));
            }
            if (phasedNow.size() > 0) {
                everyone.add("phased", phasedNow.deepCopy());
            }
            if (survivedNow.size() > 0) {
                everyone.add("survived", survivedNow.deepCopy());
            }
            if (leftJson.size() > 0) {
                everyone.add("left", leftJson.deepCopy());
            }
            addCandidates(everyone, GameHost.PUBLIC_SEAT, blockerCandidates, blockRefused.size() > 0);
            if (blockRefused.size() > 0) {
                everyone.add("blockRefused", blockRefused.deepCopy());
            }
            if (shuffles.size() > 0) {
                everyone.add("shuffles", shuffles.deepCopy());
            }
            if (crews.size() > 0) {
                everyone.add("crewed", crews.deepCopy());
            }
            com.google.gson.JsonArray lines = new com.google.gson.JsonArray();
            synchronized (publicBacklog) {
                publicBacklog.forEach(lines::add);
                if (gameHost.watched) {
                    publicBacklog.clear();
                }
            }
            if (lines.size() > 0) {
                PlayLog.keepShownIds(lines, PlayLog.cardIds(everyone));
                everyone.add("playLog", lines);
            }
            long publicAdded = Timing.now();
            CardNamesKept.tidyTexts(everyone, gameHost.cardNames.namesToKeep());
            HiddenIds.keepTableLinks(everyone);
            HiddenIds.strip(everyone, HiddenIds.hiddenZones(hiddenZones, null));
            gameHost.seenCards.wireIds.board(GameHost.PUBLIC_SEAT, everyone);
            long publicHidden = Timing.now();
            try {
                if (gameHost.watched) {
                    gameHost.snapshotSink.accept(GameHost.PUBLIC_SEAT, everyone);
                }
                int fresh = publicLines == null ? 0 : publicLines.size();
                for (int seat : out) {
                    // From their own side of the table, as they sat; the log
                    // up to now they have, so only this board's lines.
                    com.google.gson.JsonObject theirs = everyone.deepCopy();
                    com.google.gson.JsonArray told = theirs.getAsJsonArray("playLog");
                    while (told != null && told.size() > fresh) {
                        told.remove(0);
                    }
                    theirs.addProperty("viewFrom", seat);
                    gameHost.snapshotSink.accept(seat, theirs);
                }
            } catch (RuntimeException e) {
                System.err.println("proxic: public snapshot not delivered: " + e);
            }
            seatMark(revision, GameHost.PUBLIC_SEAT, public0, publicViewed, publicAdded, publicHidden);
        }
        if (Timing.on()) {
            long end = Timing.now();
            Timing.markAt("pub", round0, "rev", revision,
                    "prep", (seatsFrom == 0L ? end : seatsFrom) - round0, "dur", end - round0);
        }
    }

    /**
     * (test only) one seat's board in a round, timed: Forge's
     * view for that viewer, the history added to it, the hidden ids and
     * texts removed (HID-001: on the worker, before it leaves), and the
     * frame written to the server.
     */
    private static void seatMark(long revision, int seat, long start, long viewed, long added, long hidden) {
        if (!Timing.on()) {
            return;
        }
        Timing.markAt("seat", start, "rev", revision, "seat", seat,
                "view", viewed - start, "extras", added - viewed, "hide", hidden - added,
                "send", Timing.now() - hidden);
    }

    /** What may block, as it stood before the first block of this declaration was picked. */
    private volatile com.google.gson.JsonArray candidatesBefore = new com.google.gson.JsonArray();

    /** The creatures that may block, for [seat]: as they stood before the picks, while another player is still picking. */
    private void addCandidates(com.google.gson.JsonObject board, int seat, com.google.gson.JsonArray now, boolean refused) {
        com.google.gson.JsonArray told = !refused && gameHost.blocksChosenElsewhere(seat) ? candidatesBefore : now;
        if (!told.isEmpty()) {
            board.add("blockerCandidates", told.deepCopy());
        }
    }

    /**
     * Each card in the viewer's OWN hand that costs
     * something other than printed right now carries `costNow` ("{1}{R}")
     * and `costWhy` ("Costs {1} less (Goblin Warchief)"), on every
     * snapshot, not only with "what will you play". Only the viewer's own
     * hand: it is already theirs to see (HID-001), and the spectator view
     * has no hand. Worked out only on the game thread, because Forge's
     * test-mode cost check briefly sets a card's cast-from zone; a
     * snapshot sent from elsewhere (a spectator joining) reuses the last.
     */
    private final java.util.Map<Integer, com.google.gson.JsonObject> handCosts =
            new java.util.concurrent.ConcurrentHashMap<>();

    private void addHandCosts(com.google.gson.JsonObject snapshot, Player player) {
        if (!snapshot.has("hand") || !snapshot.get("hand").isJsonArray()) {
            return;
        }
        boolean onGameThread = Thread.currentThread() == gameHost.gameThread;
        java.util.Map<String, forge.game.card.Card> byId = new java.util.HashMap<>();
        for (forge.game.card.Card card : player.getCardsIn(forge.game.zone.ZoneType.Hand)) {
            byId.put("card:" + card.getId(), card);
        }
        for (com.google.gson.JsonElement element : snapshot.getAsJsonArray("hand")) {
            com.google.gson.JsonObject entry = element.getAsJsonObject();
            forge.game.card.Card card = entry.has("id") ? byId.get(entry.get("id").getAsString()) : null;
            if (card == null || !entry.has("manaCost")) {
                continue;
            }
            com.google.gson.JsonObject now;
            if (onGameThread) {
                now = CanPay.currentCost(card, player);
                if (now == null) {
                    handCosts.remove(card.getId());
                } else {
                    handCosts.put(card.getId(), now);
                }
            } else {
                now = handCosts.get(card.getId());
            }
            if (now != null) {
                entry.addProperty("costNow", now.get("cost").getAsString());
                entry.addProperty("costWhy", now.get("why").getAsString());
            }
        }
    }

    /** Forge player to Arena seat, rebuilt per snapshot round. */
    java.util.Map<Player, Integer> seatsByPlayer(Game current) {
        java.util.Map<Player, Integer> map = new java.util.IdentityHashMap<>();
        for (Player player : current.getRegisteredPlayers()) {
            Integer seat = gameHost.seatOf.get(player.getOriginalLobbyPlayer());
            if (seat != null) {
                map.put(player, seat);
            }
        }
        return map;
    }

    /**
     * The options of the searchable question outstanding, if any.
     *
     * Kept here rather than sent: naming a card offers ~30,000
     * names, and the player is shown only what they search for.
     */
    volatile Searchable searchable;

    record Searchable(long decisionId, int authorisedSeat,
                              java.util.List<String> ids, java.util.List<String> labels,
                              java.util.List<String> folded) {}

    public static final int SEARCH_LIMIT = 50;

    /**
     * A card name's mana cost and type line,
     * from Forge's card data, so a search result reads "Goblin Guide {R} ·
     * Creature — Goblin Scout". Null for a name Forge has no card for.
     */
    public static String[] cardFacts(String name) {
        forge.item.PaperCard paper = name == null ? null
                : forge.StaticData.instance().getCommonCards().getCard(name);
        if (paper == null) {
            return null;
        }
        forge.card.CardRules rules = paper.getRules();
        String cost = rules.getManaCost() == null || rules.getManaCost().isNoCost()
                ? null : rules.getManaCost().toString();
        String types = rules.getType() == null ? null : rules.getType().toString().replace(" - ", " \u2014 ");
        return new String[] {cost, types};
    }

    /**
     * Search the outstanding question's options.
     *
     * Null when there is nothing to search: no such question, or
     * the seat asking is not the one authorised to answer it. The
     * server checks both first; this is the gate's side of it, for
     * the same reason the gate re-checks every answer.
     *
     * Ranked as a person expects a card search to rank: the exact
     * name, then names that START with the text, then a word in
     * the name that starts with it, then anywhere. Case and accents
     * are ignored, so "mjolnir" finds Mjölnir and "oin" finds Óin.
     */
    public GameHost.Found search(long decisionId, int seat, String query) {
        Searchable current = searchable;
        DecisionGate.Pending pending = gameHost.gate.pending();
        if (current == null || pending == null
                || current.decisionId() != decisionId || pending.decisionId() != decisionId
                || current.authorisedSeat() != seat) {
            return null;
        }
        String needle = GameHost.fold(query == null ? "" : query.trim());
        java.util.LinkedHashMap<String, String> found = new java.util.LinkedHashMap<>();
        if (needle.isEmpty()) {
            return new GameHost.Found(found, 0);
        }
        java.util.List<java.util.List<Integer>> tiers = new java.util.ArrayList<>();
        for (int i = 0; i < 4; i++) {
            tiers.add(new java.util.ArrayList<>());
        }
        for (int i = 0; i < current.folded().size(); i++) {
            String name = current.folded().get(i);
            int at = name.indexOf(needle);
            if (at < 0) {
                continue;
            }
            int tier = name.equals(needle) ? 0
                    : at == 0 ? 1
                    : !Character.isLetterOrDigit(name.charAt(at - 1)) ? 2
                    : 3;
            tiers.get(tier).add(i);
        }
        int total = 0;
        for (java.util.List<Integer> tier : tiers) {
            total += tier.size();
            for (int i : tier) {
                if (found.size() < SEARCH_LIMIT) {
                    found.put(current.ids().get(i), current.labels().get(i));
                }
            }
        }
        return new GameHost.Found(found, total);
    }
}
