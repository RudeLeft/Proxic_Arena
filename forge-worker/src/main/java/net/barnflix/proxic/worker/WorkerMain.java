package net.barnflix.proxic.worker;

import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import java.io.BufferedReader;
import java.io.File;
import java.io.InputStreamReader;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.util.Map;

/**
 * The Forge worker process — PHASE_01 §1.63–§1.67.
 *
 * Phase 1 (§1.64) gave it bootstrap verification, version reporting,
 * startup, shutdown, a health handshake, and resource availability.
 * Later phases added card resolution and deck building (Phase 2), the
 * card pool (spec 0021) and the game protocol (Phase 6 onward), all
 * on the same transport.
 *
 * TRANSPORT: line-delimited JSON on stdin/stdout, one object per
 * line. Chosen because it is the simplest thing a parent process can
 * supervise, and because Phase 0A proved process isolation is what
 * protects the server: one worker killed mid-run left the others
 * untouched.
 *
 * Two Phase 0A lessons are implemented here rather than rediscovered:
 *
 * 1. FORGE PRINTS TO STDOUT. Anything Forge or a dependency logs
 *    would land in the middle of the protocol stream and corrupt it.
 *    The original stdout is captured for protocol use and
 *    {@code System.out} is then pointed at stderr, so stray output is
 *    merely noisy instead of fatal.
 *
 * 2. STDOUT IS BLOCK-BUFFERED when it is a pipe, and an abrupt exit
 *    discards whatever is buffered. In Phase 0A a watchdog's entire
 *    report vanished this way, which looked identical to the watchdog
 *    never running. Every protocol line is flushed explicitly, and
 *    shutdown never uses {@code Runtime.halt()}.
 */
public final class WorkerMain {

    private static final Gson GSON = new Gson();

    /** The real stdout, reserved for protocol frames. */
    private static PrintStream protocol;

    /** Forge's card database, loaded lazily on first use. */
    private static ForgeRuntime runtime;

    /**
     * TEST ONLY -- started with --lab-deal (scripts/lab.py, or the server when
     * PROXIC_TEST_DEALS=true), so START_GAME may carry labDeal.
     */
    private static boolean LAB_DEAL;

    public static void main(String[] args) throws Exception {
        LAB_DEAL = net.barnflix.proxic.worker.game.lab.LabDeal.allowed(args);
        protocol = new PrintStream(new java.io.FileOutputStream(java.io.FileDescriptor.out),
                false, StandardCharsets.UTF_8);
        // See (1) above.
        System.setOut(new PrintStream(new java.io.FileOutputStream(java.io.FileDescriptor.err),
                true, StandardCharsets.UTF_8));

        File resRoot = resolveResRoot(args);
        runtime = new ForgeRuntime(resRoot);

        // Announced unprompted, so a parent that spawns the worker
        // learns what it got without having to ask first (§1.65).
        sendReady(resRoot);

        BufferedReader in = new BufferedReader(
                new InputStreamReader(System.in, StandardCharsets.UTF_8));
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isBlank()) {
                continue;
            }
            if (!handled(line, resRoot)) {
                break;
            }
        }
        // Clean shutdown (§1.64): fall off the end of main so the JVM
        // exits normally and buffers flush.
        protocol.flush();
    }

    /**
     * Spec 0236 (E2) -- one message this worker can't act on (a field missing,
     * or of the wrong kind) is refused; it never ends the worker, and with it
     * a game two people are playing.
     */
    private static boolean handled(String line, File resRoot) {
        try {
            return handle(line, resRoot);
        } catch (RuntimeException e) {
            e.printStackTrace();
            send(error("MALFORMED_MESSAGE", e.getClass().getSimpleName()));
            return true;
        }
    }

    /**
     * @return false when the worker should stop.
     */
    private static boolean handle(String line, File resRoot) {
        // P11-D0 (test only): when the line was read; 0 while timing is off.
        long read = net.barnflix.proxic.worker.game.lab.Timing.now();
        JsonObject request;
        try {
            request = JsonParser.parseString(line).getAsJsonObject();
        } catch (RuntimeException e) {
            send(error("MALFORMED_MESSAGE", "not a JSON object"));
            return true;
        }

        String type = request.has("type") ? request.get("type").getAsString() : "";
        String messageId = request.has("messageId") ? request.get("messageId").getAsString() : null;

        switch (type) {
            case "PING" -> {
                JsonObject pong = frame("PONG", messageId);
                send(pong);
            }
            case "VERSION" -> sendReady(resRoot);
            case "VERIFY_RESOURCES" -> {
                JsonObject response = frame("RESOURCES", messageId);
                JsonObject checks = new JsonObject();
                for (Map.Entry<String, String> entry
                        : new ForgeResources(resRoot).inspect().entrySet()) {
                    checks.addProperty(entry.getKey(), entry.getValue());
                }
                response.add("checks", checks);
                response.addProperty("usable", new ForgeResources(resRoot).usable());
                send(response);
            }
            case "RESOLVE_CARDS" -> {
                // PHASE_02 2.46-2.49. The first request that needs
                // the card database pays the ~2.8 s load; a worker
                // only asked for its version never does.
                JsonObject response = frame("CARDS_RESOLVED", messageId);
                JsonArray out = new JsonArray();
                try {
                    JsonArray requested = request.getAsJsonArray("cards");
                    for (int i = 0; i < requested.size(); i++) {
                        JsonObject one = requested.get(i).getAsJsonObject();
                        String name = one.get("name").getAsString();
                        String set = one.has("set") && !one.get("set").isJsonNull()
                                ? one.get("set").getAsString() : null;
                        String number = one.has("number") && !one.get("number").isJsonNull()
                                ? one.get("number").getAsString() : null;

                        ForgeRuntime.Resolution resolution = runtime.resolve(name, set, number);
                        JsonObject item = new JsonObject();
                        item.addProperty("name", name);
                        item.addProperty("status", resolution.status);
                        if (resolution.detail != null) {
                            item.addProperty("detail", resolution.detail);
                        }
                        if (resolution.actualSet != null) {
                            item.addProperty("actualSet", resolution.actualSet);
                            item.addProperty("actualNumber", resolution.actualNumber);
                        }
                        if (resolution.category != null) {
                            item.addProperty("category", resolution.category);
                        }
                        if (resolution.section != null) {
                            item.addProperty("section", resolution.section.toUpperCase(java.util.Locale.ROOT));
                        }
                        if (resolution.backFace != null) {
                            item.addProperty("backFace", resolution.backFace);
                        }
                        if (resolution.colors != null) {
                            item.addProperty("colors", resolution.colors);
                        }
                        if (resolution.printingMatters) {
                            item.addProperty("printingMatters", true);
                        }
                        // Spec 0215: how the card uses a sideboard (USES or
                        // COMPANION), so the server keeps a sideboard only when
                        // something in the deck can use it.
                        if (resolution.sideboard != null) {
                            item.addProperty("sideboard", resolution.sideboard);
                        }
                        // Spec 0233: the printed card's type line and rules
                        // text, kept with the deck for the Deck Depot's words
                        // when a card's picture fails to load.
                        if (resolution.typeLine != null) {
                            item.addProperty("typeLine", resolution.typeLine);
                        }
                        if (resolution.rulesText != null) {
                            item.addProperty("rulesText", resolution.rulesText);
                        }
                        out.add(item);
                    }
                    response.add("cards", out);
                    send(response);
                } catch (RuntimeException e) {
                    // A malformed request, or Forge failing to load,
                    // must not kill the worker: the parent is waiting
                    // on a line and would hang (1.66).
                    send(error("RESOLVE_FAILED", e.getClass().getSimpleName()));
                }
            }
            case "CARD_POOL" -> {
                // Spec 0021: every card and printing this Forge
                // accepts, for the deck rules the Deck Builder reads.
                try {
                    JsonObject response = frame("CARD_POOL", messageId);
                    CardPool.describe(runtime).entrySet()
                            .forEach(part -> response.add(part.getKey(), part.getValue()));
                    send(response);
                } catch (RuntimeException e) {
                    send(error("CARD_POOL_FAILED", e.getClass().getSimpleName()));
                }
            }
            case "BUILD_DECK" -> {
                // PHASE_02 2.92-2.94: prove an imported deck becomes
                // a Forge deck, and report what FORGE sees.
                try {
                    JsonArray requested = request.getAsJsonArray("cards");
                    java.util.List<ForgeRuntime.DeckRequest> entries = new java.util.ArrayList<>();
                    for (int i = 0; i < requested.size(); i++) {
                        JsonObject one = requested.get(i).getAsJsonObject();
                        entries.add(deckRequest(one));
                    }

                    ForgeRuntime.DeckBuild built = runtime.buildDeck(entries);
                    JsonObject response = frame("DECK_BUILT", messageId);
                    response.addProperty("totalCards", built.totalCards);
                    JsonObject counts = new JsonObject();
                    built.countsByName.forEach(counts::addProperty);
                    response.add("countsByName", counts);
                    JsonArray unresolved = new JsonArray();
                    built.unresolved.forEach(unresolved::add);
                    response.add("unresolved", unresolved);
                    // Phase 8 Amendment 3: contraption and attraction cards,
                    // which are not in the main deck's count.
                    JsonObject sections = new JsonObject();
                    built.sections.forEach(sections::addProperty);
                    response.add("sections", sections);
                    send(response);
                } catch (RuntimeException e) {
                    send(error("BUILD_FAILED", e.getClass().getSimpleName()));
                }
            }
            case "START_GAME" -> {
                // PHASE_06 §6.17, §6.20 — LAUNCHING to RUNNING.
                //
                // The answer is sent only once the game has reached
                // its first priority window. A worker that replied
                // as soon as the game was CONSTRUCTED would report
                // RUNNING for a game that throws during its first
                // upkeep, which is the §6.17 distinction between
                // LAUNCHING and RUNNING made meaningless.
                try {
                    JsonArray players = request.getAsJsonArray("players");
                    java.util.List<net.barnflix.proxic.worker.game.run.GameHost.Seat> seats =
                            new java.util.ArrayList<>();
                    // Spec 0035 — the seats the stops rule applies to.
                    java.util.Set<Integer> stops = new java.util.HashSet<>();
                    JsonArray unresolvedAll = new JsonArray();
                    String dealRefused = null;

                    for (int i = 0; i < players.size(); i++) {
                        JsonObject seat = players.get(i).getAsJsonObject();
                        java.util.List<ForgeRuntime.DeckRequest> entries =
                                new java.util.ArrayList<>();
                        JsonArray cards = seat.getAsJsonArray("cards");
                        for (int c = 0; c < cards.size(); c++) {
                            JsonObject one = cards.get(c).getAsJsonObject();
                            entries.add(deckRequest(one));
                        }
                        String name = seat.get("displayName").getAsString();
                        PLAYERS.add(name);
                        // §6.36 — the SERVER's seat number travels
                        // with the seat. Falling back to the array
                        // index keeps an older server working, but
                        // an explicit number is what the protocol
                        // routes on: display names are not unique.
                        int seatNumber = seat.has("seatNumber")
                                ? seat.get("seatNumber").getAsInt() : i + 1;
                        ForgeRuntime.BuiltDeck built =
                                runtime.buildDeckObject(entries, name + "'s deck");
                        built.unresolved.forEach(unresolvedAll::add);
                        // TEST ONLY -- the Mechanics Lab's deal. Accepted only
                        // from a worker started with --lab-deal (the Lab's
                        // command line, or the server's when
                        // PROXIC_TEST_DEALS=true -- spec 0098's test switch).
                        net.barnflix.proxic.worker.game.lab.LabDeal deal =
                                net.barnflix.proxic.worker.game.lab.LabDeal.read(seat);
                        if (deal != null) {
                            if (!LAB_DEAL) {
                                dealRefused = "labDeal is test-only: this worker was not started with "
                                        + net.barnflix.proxic.worker.game.lab.LabDeal.FLAG;
                            } else {
                                java.util.Map<String, Integer> counts = new java.util.HashMap<>();
                                // Spec 0215: dealt from the deck, never the sideboard.
                                entries.stream().filter(e -> !e.sideboard())
                                        .forEach(e -> net.barnflix.proxic.worker.game.lab.LabDeal.count(counts, e.name, e.quantity));
                                String problem = deal.problem(counts, 7);
                                if (problem != null) {
                                    dealRefused = problem;
                                }
                            }
                        }
                        // Spec 0218 (Phase 12 Decision 92, Q7 A) -- a deck with a
                        // card that uses stickers is given ten of the game's sticker
                        // sheets at random, no copies; the engine deals three of them
                        // as the game begins (CR 123.2a). The Lab's deal may name the
                        // sheets instead (TEST ONLY, behind --lab-deal as the rest).
                        java.util.List<String> namedSheets = deal != null && LAB_DEAL
                                ? deal.stickerSheets : java.util.List.of();
                        try {
                            runtime.giveStickerSheets(built.deck, namedSheets, new java.security.SecureRandom());
                        } catch (IllegalArgumentException e) {
                            dealRefused = e.getMessage();
                        }
                        seats.add(new net.barnflix.proxic.worker.game.run.GameHost.Seat(
                                name, seatNumber, built.deck, deal));
                        // Spec 0035 — present (whatever its value): this seat
                        // follows the one stops rule. Absent: asked every
                        // time (the Mechanics Lab).
                        if (seat.has("stops") && !seat.get("stops").isJsonNull()) {
                            stops.add(seatNumber);
                        }
                    }

                    // A deck Forge could not fully build is not a
                    // deck to start a match with. Phase 5's
                    // preflight should have caught this; if it
                    // reaches here, something changed in between
                    // and starting anyway would be playing a game
                    // with cards missing.
                    if (dealRefused != null) {
                        send(error("LAB_DEAL_REFUSED", dealRefused));
                        break;
                    }
                    if (unresolvedAll.size() > 0) {
                        JsonObject failed = error("DECK_UNRESOLVED", "cards did not resolve");
                        failed.add("unresolved", unresolvedAll);
                        send(failed);
                        break;
                    }

                    GAME = new net.barnflix.proxic.worker.game.run.GameHost();
                    stops.forEach(GAME.stops()::follow);
                    // Spec 0120 -- a HOLD that came before the game: held from its start.
                    if (HELD) {
                        GAME.hold();
                    }
                    // §6.99 — a decision becomes a frame. Sent from
                    // Forge's own thread, inside the blocked call,
                    // so this writes and returns rather than waiting
                    // for anything.
                    GAME.onDecision((pending, labels) -> {
                        JsonObject ask = frame("DECISION_REQUEST", null);
                        ask.addProperty("decisionId", pending.decisionId());
                        // §6.38 — BOTH seats. The server needs the
                        // second one to decide whose connection may
                        // answer, and must not infer it from the
                        // first (§6.37).
                        ask.addProperty("actedForSeat", pending.actedForSeat());
                        ask.addProperty("authorisedSeat", pending.authorisedSeat());
                        ask.addProperty("kind", pending.kind());
                        ask.addProperty("stateVersion", pending.stateVersion());
                        // §6.70 — which game of the match this question is in.
                        ask.addProperty("gameEpoch", GAME.epoch());
                        // Some decisions have no "no" -- discarding
                        // to hand size is the plain case. The client
                        // must not offer a Pass the gate will refuse.
                        ask.addProperty("mandatory", pending.mandatory());
                        // Spec 0097 -- why the last answer was refused (an attack a
                        // rule forbids, a name the card won't take), on the question
                        // asked again, for the seat it was refused for.
                        String refusedWords = GAME.questionFacts.takeRefused(pending.actedForSeat());
                        if (refusedWords != null) {
                            ask.addProperty("refused", GAME.cardNames.tidy(refusedWords));
                        }
                        // Forge's own wording, when it has any.
                        if (pending.prompt() != null && !pending.prompt().isBlank()) {
                            // Spec 0057, item 1 -- never Forge's script shorthand.
                            // Spec 0113 -- then the cleanup, safety net 2.
                            ask.addProperty("prompt", GAME.cardNames.tidy(net.barnflix.proxic.worker.game.report.EngineWords.forgeWords(
                                    net.barnflix.proxic.worker.game.report.PlainWords.humanise(pending.prompt()))));
                        }
                        JsonArray options = new JsonArray();
                        if (pending.searchable()) {
                            // Too many to send (naming any card is
                            // ~30,000). The player searches them with
                            // DECISION_SEARCH; the gate holds them all.
                            ask.addProperty("searchable", true);
                            ask.addProperty("optionCount", pending.options().size());
                            ask.add("options", options);
                            // Phase 9 W-12 -- the card asking, and the window's
                            // title, words and the cards it may name.
                            if (GAME.questionFacts.subject() != null) {
                                ask.add("about", GAME.cardNames.tidyAbout(GAME.questionFacts.subject()));
                            }
                            // Spec 0173 -- the resolving stack entry it belongs to.
                            String resolvingNow = GAME.questionFacts.resolving();
                            if (resolvingNow != null) {
                                ask.addProperty("resolving", resolvingNow);
                            }
                            if (GAME.questionFacts.arrange() != null) {
                                ask.add("arrange", GAME.questionFacts.arrange());
                            }
                            send(GAME.seenCards.wired(pending.authorisedSeat(), ask));
                            return;
                        }
                        for (String id : pending.options()) {
                            // Spec 0070 -- a take-back is an answer, not an option:
                            // it travels in `picking`.
                            if (net.barnflix.proxic.worker.game.pay.CostPicks.isUnpick(id)) {
                                continue;
                            }
                            JsonObject option = new JsonObject();
                            option.addProperty("actionId", id);
                            option.addProperty("label",
                                    GAME.cardNames.tidy(net.barnflix.proxic.worker.game.report.EngineWords.forgeWords(
                                            net.barnflix.proxic.worker.game.report.PlainWords.humanise(labels.get(id)))));
                            // Spec 0172 (proposal 3d rule 2) -- a yes/no question's
                            // yes and no told as roles, so the page never reads
                            // them from a label's first word.
                            String role = net.barnflix.proxic.worker.game.run.QuestionFacts.roleOf(id);
                            if (role != null) {
                                option.addProperty("role", role);
                            }
                            // §7.61 B5 -- what this option is about.
                            String object = GAME.questionFacts.objectIdOf(id);
                            if (object != null) {
                                option.addProperty("objectId", object);
                            }
                            // §7.61 B8 -- present only when Forge says it
                            // cannot be paid now (dimmed, still choosable).
                            if (!GAME.questionFacts.payable(id)) {
                                option.addProperty("payable", false);
                            }
                            // What a spell costs right now (Forge's reckoning).
                            String cost = GAME.questionFacts.costOf(id);
                            if (cost != null) {
                                option.addProperty("cost", cost);
                            }
                            // Spec 0057, item 5 -- what this option does with a
                            // card that can be played or discarded for something.
                            JsonObject use = GAME.questionFacts.useOf(id);
                            if (use != null) {
                                option.add("use", use);
                            }
                            // Spec 0107 -- "Change split": the fight it changes. Its
                            // attacker is in the fight, so it is about no object (the
                            // board draws it as its own button, not a card's action).
                            JsonObject fight = GAME.fightOf(id);
                            if (fight != null) {
                                option.add("fight", fight);
                                option.remove("objectId");
                            }
                            options.add(option);
                        }
                        ask.add("options", options);
                        // B7 -- why the player's other cards cannot act now.
                        java.util.Map<String, String> why = GAME.questionFacts.unavailable();
                        if (!why.isEmpty()) {
                            JsonObject reasons = new JsonObject();
                            why.forEach((k, v) -> reasons.addProperty(k, GAME.cardNames.tidy(v)));
                            ask.add("unavailable", reasons);
                        }
                        // Phase 9 W-16 -- abilities not offered now, and why.
                        java.util.Map<String, java.util.List<String[]>> notNow = GAME.questionFacts.notNow();
                        if (!notNow.isEmpty()) {
                            JsonObject byObject = new JsonObject();
                            notNow.forEach((objectId, list) -> {
                                JsonArray rows = new JsonArray();
                                for (String[] row : list) {
                                    JsonObject one = new JsonObject();
                                    one.addProperty("label", GAME.cardNames.tidy(net.barnflix.proxic.worker.game.report.EngineWords
                                            .forgeWords(net.barnflix.proxic.worker.game.report.PlainWords.humanise(row[0]))));
                                    one.addProperty("why", GAME.cardNames.tidy(row[1]));
                                    // Spec 0061, item 1 -- the play a card
                                    // can't make now ("land" or "spell").
                                    if (row.length > 2 && row[2] != null) {
                                        one.addProperty("use", row[2]);
                                    }
                                    rows.add(one);
                                }
                                byObject.add(objectId, rows);
                            });
                            ask.add("notNow", byObject);
                        }
                        // Phase 9 Amendment 13 -- the mana still due, as its own
                        // field (the buttons no longer repeat it).
                        if (GAME.questionFacts.owing() != null) {
                            ask.addProperty("owing", GAME.questionFacts.owing());
                        }
                        // What backing out of this question undoes (owner 2026-10-22).
                        if (GAME.questionFacts.subject() != null) {
                            ask.add("about", GAME.cardNames.tidyAbout(GAME.questionFacts.subject()));
                        }
                        // Spec 0173 (Decision 35) -- the stack entry this question
                        // belongs to while it resolves: its window points at that card.
                        String resolving = GAME.questionFacts.resolving();
                        if (resolving != null) {
                            ask.addProperty("resolving", resolving);
                        }
                        // Spec 0005 -- a response window: the asked player's own
                        // spell or trigger is on top, and their page counts down.
                        if (GAME.questionFacts.responseWindow()) {
                            ask.addProperty("window", true);
                        }
                        // Spec 0001 D3 -- the library cards this player is looking at.
                        if (GAME.questionFacts.looking() != null) {
                            ask.add("looking", GAME.questionFacts.looking());
                        }
                        // Phase 9 W-07..W-10 -- how the tray lays the question out.
                        if (GAME.questionFacts.arrange() != null) {
                            ask.add("arrange", GAME.questionFacts.arrange());
                        }
                        // Spec 0070 -- the cards picked so far for a cost, and what it does to them.
                        if (GAME.questionFacts.picking() != null) {
                            ask.add("picking", GAME.questionFacts.picking());
                        }
                        // Spec 0112 -- an "each player" sacrifice: the seats asked
                        // after this one (the server's, for the waiting line) and
                        // what the players before them sacrificed.
                        JsonObject turns = GAME.questionFacts.sacrificeTurns();
                        if (turns != null) {
                            turns.entrySet().forEach(e -> ask.add(e.getKey(), e.getValue()));
                        }
                        // Spec 0245 -- each card by the number it goes by for the seat asked (WireIds).
                        send(GAME.seenCards.wired(pending.authorisedSeat(), ask));
                    });
                    // §6.40 — one snapshot per viewer, and the
                    // seat it is for is on the frame. The server
                    // routes it to that seat and nobody else.
                    // AMENDMENT 13 — a step nobody is asked at: public, small.
                    GAME.onStep(step -> {
                        JsonObject frame = frame("MATCH_STEP", null);
                        frame.add("state", step);
                        send(frame);
                    });
                    GAME.onSnapshot((seat, snapshot) -> {
                        JsonObject frame = frame("MATCH_SNAPSHOT", null);
                        frame.addProperty("seat", seat);
                        frame.add("state", snapshot);
                        send(frame);
                    });
                    // §6.151 — the ending is ANNOUNCED, not polled.
                    // The server has a sequence to run when a game
                    // finishes (persist the result, give the room
                    // back, shut the worker down) and it cannot run
                    // any of it if it has to ask.
                    // §7.56 — for the server's game record only.
                    GAME.onGameLog(entries -> {
                        JsonObject frame = frame("GAME_LOG", null);
                        frame.add("entries", entries);
                        send(frame);
                    });
                    GAME.onEnded(result -> {
                        JsonObject ended = frame("GAME_ENDED", null);
                        ended.addProperty("outcome", result.kind());
                        // §6.149 — a SEAT. Forge names the winning
                        // player, and a display name is not an
                        // identity.
                        if ("WINNER".equals(result.kind())) {
                            ended.addProperty("winningSeat", result.winningSeat());
                        }
                        ended.addProperty("turn", result.turn());
                        addCounters(ended);
                        // §6.105, §6.106 — the evidence travels
                        // with the ending. Safe text only: a
                        // method name and a message, never a
                        // stack trace or game state.
                        if (result.detail() != null) {
                            ended.addProperty("detail", result.detail());
                        }
                        // P6-AP — Forge's own words for why it ended.
                        if (result.reason() != null) {
                            ended.addProperty("reason", result.reason());
                        }
                        // §7.55 — the seat that conceded, from Forge.
                        if (result.concededSeat() > 0) {
                            ended.addProperty("concededSeat", result.concededSeat());
                        }
                        // Spec 0045 -- why the loser lost, by Forge's name.
                        if (result.lossReason() != null) {
                            ended.addProperty("lossReason", result.lossReason());
                        }
                        send(ended);
                    });
                    GAME.start(seats, request.has("matchId")
                            ? request.get("matchId").getAsString() : "match");

                    // WAITED FOR ON ANOTHER THREAD, and that is not
                    // tidiness. This method runs on the only thread
                    // that reads stdin, so waiting here stops the
                    // worker answering anything until the game is
                    // RUNNING -- and RUNNING means the first
                    // priority window, which is AFTER the mulligans.
                    //
                    // A pregame question therefore deadlocked the
                    // match outright: the game thread blocked on an
                    // answer, and the only thread that could read
                    // that answer was blocked waiting for the game.
                    // Nothing in the logs, no exception, just 120
                    // seconds of silence and GAME_START_FAILED. It
                    // went unnoticed because no decision was ever
                    // raised before the first priority window until
                    // mulligans became real decisions.
                    final String startId = messageId;
                    Thread announce = new Thread(() -> {
                        try {
                            // §6.29: "Human gameplay decisions do not use
                            // this startup timeout." The budget is FORGE's
                            // time: it runs only while nobody is being
                            // asked anything. A player thinking over a
                            // mulligan for three minutes is a player, not a
                            // hung start -- and counting it once failed a
                            // real match mid-mulligan (CI, Delver spec,
                            // 2026-10-20). Configurable for tests.
                            long budget = java.util.concurrent.TimeUnit.SECONDS.toNanos(
                                    Long.getLong("proxic.startBudgetSeconds", 120L));
                            long last = System.nanoTime();
                            boolean running;
                            while (!(running = GAME.awaitRunning(250,
                                    java.util.concurrent.TimeUnit.MILLISECONDS))) {
                                if (GAME.failure() != null) {
                                    break;
                                }
                                long now = System.nanoTime();
                                if (GAME.gate().pending() == null) {
                                    budget -= now - last;
                                }
                                last = now;
                                if (budget <= 0) {
                                    break;
                                }
                            }
                            if (!running) {
                                Throwable failure = GAME.failure();
                                send(error("GAME_START_FAILED", failure == null
                                        ? "no priority window within the start budget"
                                        : failure.getClass().getSimpleName()));
                                return;
                            }
                            JsonObject started = frame("GAME_STARTED", startId);
                            started.addProperty("turn", GAME.turn());
                            send(started);
                        } catch (InterruptedException e) {
                            Thread.currentThread().interrupt();
                        }
                    }, "proxic-started");
                    announce.setDaemon(true);
                    announce.start();
                } catch (RuntimeException e) {
                    send(error("GAME_START_FAILED", e.getClass().getSimpleName()));
                }
            }
            case "DECISION_RESPONSE" -> {
                // §6.101-§6.104 — every check happens in the gate,
                // BEFORE the value can reach the blocked waiter. A
                // late or duplicated answer that slipped through
                // would not be ignored; it would become the answer
                // to whatever Forge asks next.
                if (GAME == null) {
                    send(error("NO_GAME", "no game has been started"));
                    break;
                }
                net.barnflix.proxic.worker.game.run.DecisionGate.Response answer =
                        new net.barnflix.proxic.worker.game.run.DecisionGate.Response(
                                request.get("decisionId").getAsLong(),
                                request.get("seat").getAsInt(),
                                request.get("stateVersion").getAsLong(),
                                GAME.seenCards.unwired(request.get("seat").getAsInt(),
                                        request.has("actionId") && !request.get("actionId").isJsonNull()
                                                ? request.get("actionId").getAsString() : null));

                net.barnflix.proxic.worker.game.lab.Timing.markAt("rx", read,
                        "decisionId", answer.decisionId(), "seat", answer.seat(),
                        "parse", net.barnflix.proxic.worker.game.lab.Timing.now() - read);
                net.barnflix.proxic.worker.game.run.DecisionGate.Reject refused =
                        GAME.gate().submit(answer);
                net.barnflix.proxic.worker.game.lab.Timing.mark("gate",
                        "decisionId", answer.decisionId(), "accepted", refused == null);
                if (refused == null) {
                    JsonObject ok = frame("DECISION_ACCEPTED", messageId);
                    ok.addProperty("decisionId", answer.decisionId());
                    send(ok);
                } else {
                    JsonObject no = error("DECISION_REFUSED", refused.name());
                    no.addProperty("decisionId", answer.decisionId());
                    send(no);
                }
            }
            case "DECISION_SEARCH" -> {
                // P6-AG — search a question's options rather than
                // send them all. NOT an answer: it changes nothing in
                // the game and the gate is not touched. `seat` is the
                // server's, resolved from the authenticated user.
                if (GAME == null) {
                    send(error("NO_GAME", "no game has been started"));
                    break;
                }
                long decisionId = request.get("decisionId").getAsLong();
                net.barnflix.proxic.worker.game.run.GameHost.Found found =
                        GAME.boardSender.search(decisionId, request.get("seat").getAsInt(),
                                request.has("query") ? request.get("query").getAsString() : "");
                if (found == null) {
                    JsonObject no = error("SEARCH_REFUSED", "not the searchable question outstanding");
                    no.addProperty("decisionId", decisionId);
                    send(no);
                    break;
                }
                JsonObject reply = frame("DECISION_OPTIONS", messageId);
                reply.addProperty("decisionId", decisionId);
                reply.addProperty("seat", request.get("seat").getAsInt());
                reply.addProperty("query", request.has("query") ? request.get("query").getAsString() : "");
                reply.addProperty("total", found.total());
                JsonArray options = new JsonArray();
                found.options().forEach((id, label) -> {
                    JsonObject option = new JsonObject();
                    option.addProperty("actionId", id);
                    option.addProperty("label", label);
                    // Phase 9 W-12 -- what the card costs and is.
                    String[] facts = net.barnflix.proxic.worker.game.run.BoardSender.cardFacts(label);
                    if (facts != null && facts[0] != null) {
                        option.addProperty("cost", facts[0]);
                    }
                    if (facts != null && facts[1] != null) {
                        option.addProperty("types", facts[1]);
                    }
                    options.add(option);
                });
                reply.add("options", options);
                send(reply);
            }
            case "REPORTS_CLOSED" -> {
                // Spec 0088 (Q3 C) -- a player closed the report window: the
                // reports up to `upTo` are gone for that seat (`seat` is the
                // server's, resolved from the authenticated user). Not an
                // answer: nothing in the game changes, and no reply.
                if (GAME != null && request.has("seat") && request.has("upTo")) {
                    GAME.reportsClosed(request.get("seat").getAsInt(), request.get("upTo").getAsLong());
                }
            }
            case "HOLD", "GO" -> {
                // Spec 0120 (G2) -- the game is paused while a player's
                // connection is down (HOLD), and goes on (GO). They name no
                // seat; only Arena's own waits stop (DecisionGate#waitOut).
                // No reply.
                HELD = "HOLD".equals(type);
                if (GAME != null) {
                    if (HELD) {
                        GAME.hold();
                    } else {
                        GAME.go();
                    }
                }
            }
            case "WATCHED" -> {
                // Spec 0047 -- the server has spectators for this game (or
                // no longer has): build the public view, sent as seat 0.
                if (GAME != null) {
                    GAME.setWatched(request.has("on") && request.get("on").getAsBoolean());
                }
            }
            case "CONCEDE" -> {
                // PHASE_07 §7.55 — `seat` is the server's, resolved
                // from the authenticated user. Forge's concession;
                // the game then ends through GAME_ENDED as any other.
                if (GAME == null) {
                    send(error("NO_GAME", "no game has been started"));
                    break;
                }
                int seat = request.get("seat").getAsInt();
                String refused = GAME.gameEnd.concede(seat);
                if (refused == null) {
                    JsonObject ok = frame("CONCEDE_ACCEPTED", messageId);
                    ok.addProperty("seat", seat);
                    send(ok);
                } else {
                    JsonObject no = error("CONCEDE_REFUSED", refused);
                    no.addProperty("seat", seat);
                    send(no);
                }
            }
            case "GAME_RESULT" -> {
                // Diagnostics: wait for the game to finish and report
                // what FORGE said (§6.149). Sent by
                // scripts/survey-decisions.py; the server never sends it.
                try {
                    if (GAME == null) {
                        send(error("NO_GAME", "no game has been started"));
                        break;
                    }
                    int seconds = request.has("timeoutSeconds")
                            ? request.get("timeoutSeconds").getAsInt() : 300;
                    boolean finished =
                            GAME.awaitFinished(seconds, java.util.concurrent.TimeUnit.SECONDS);
                    JsonObject result = frame("GAME_RESULT", messageId);
                    result.addProperty("finished", finished);
                    result.addProperty("turn", GAME.turn());
                    result.addProperty("outcome",
                            GAME.outcome() == null ? "none" : GAME.outcome());
                    if (GAME.failure() != null) {
                        result.addProperty("failure", GAME.failure().getClass().getSimpleName());
                    }
                    // Same counters as the ending carries, because a
                    // game that has NOT ended is exactly when they
                    // are wanted: a survey asks "what has been
                    // reached so far" without needing somebody to
                    // win first. `timeoutSeconds: 0` makes this an
                    // immediate read rather than a wait.
                    addCounters(result);
                    send(result);
                } catch (InterruptedException e) {
                    send(error("GAME_RESULT_FAILED", "interrupted"));
                }
            }
            case "SHUTDOWN" -> {
                send(frame("SHUTTING_DOWN", messageId));
                return false;
            }
            default -> send(error("UNKNOWN_TYPE", type));
        }
        return true;
    }

    private static void sendReady(File resRoot) {
        JsonObject ready = frame("WORKER_READY", null);
        ready.addProperty("forgeCommit", WorkerInfo.forgeCommit());
        ready.addProperty("forgeRelease", WorkerInfo.forgeRelease());
        ready.addProperty("workerVersion", WorkerInfo.workerVersion());
        ready.addProperty("javaVersion", System.getProperty("java.version"));
        ready.addProperty("pid", ProcessHandle.current().pid());

        ForgeResources resources = new ForgeResources(resRoot);
        ready.addProperty("resourcesUsable", resources.usable());
        if (!resources.usable()) {
            // Named, not just flagged: "resources missing" without
            // WHICH one is a support ticket rather than an answer.
            ready.addProperty("resourceProblems", String.join(",", resources.problems()));
        }
        send(ready);
    }

    /**
     * The game this worker is running, if any.
     *
     * One per process, because Phase 0A chose one JVM per match and
     * nothing here should quietly make that untrue.
     */
    private static net.barnflix.proxic.worker.game.run.GameHost GAME;

    /** Spec 0120 -- the server's last word was HOLD (the game is paused), not GO. */
    private static volatile boolean HELD;

    /** Spec 0245 -- this game's players' names, which no card's wording touches. */
    private static final java.util.List<String> PLAYERS = new java.util.concurrent.CopyOnWriteArrayList<>();

    /**
     * One deck line of BUILD_DECK or START_GAME: name, printing, quantity and
     * (spec 0215) its section, "SIDEBOARD" for a sideboard card. Any other
     * section word, or none, is the deck.
     */
    static ForgeRuntime.DeckRequest deckRequest(JsonObject one) {
        String section = one.has("section") && !one.get("section").isJsonNull()
                && ForgeRuntime.DeckRequest.SIDEBOARD.equals(one.get("section").getAsString())
                ? ForgeRuntime.DeckRequest.SIDEBOARD : null;
        return new ForgeRuntime.DeckRequest(
                one.get("name").getAsString(),
                one.has("set") && !one.get("set").isJsonNull() ? one.get("set").getAsString() : null,
                one.has("number") && !one.get("number").isJsonNull() ? one.get("number").getAsString() : null,
                one.get("quantity").getAsInt(),
                section);
    }

    private static JsonObject frame(String type, String correlatesTo) {
        JsonObject frame = new JsonObject();
        frame.addProperty("protocolVersion", WorkerInfo.protocolVersion());
        frame.addProperty("type", type);
        if (correlatesTo != null) {
            frame.addProperty("messageId", correlatesTo);
        }
        return frame;
    }

    private static JsonObject error(String code, String detail) {
        JsonObject frame = frame("ERROR", null);
        frame.addProperty("errorCode", code);
        frame.addProperty("detail", detail);
        return frame;
    }

    /**
     * Write one frame.
     *
     * SYNCHRONIZED since Phase 6: the game runs on its own thread
     * and publishes DECISION_REQUEST from inside Forge's blocked
     * call, while the main thread answers commands. Two unguarded
     * writers on one stdout interleave, and half a JSON object
     * followed by half another is not a frame anybody can parse —
     * it would look like a protocol bug on the server.
     */
    private static synchronized void send(JsonObject frame) {
        long start = net.barnflix.proxic.worker.game.lab.Timing.now();
        String text = GSON.toJson(frame);
        // Spec 0245 (Decision 107 S10) -- a rebalanced card by its real name.
        if (frame.has("type") && net.barnflix.proxic.worker.game.ask.Rebalanced.touches(
                frame.get("type").getAsString(), text)) {
            text = GSON.toJson(net.barnflix.proxic.worker.game.ask.Rebalanced.plain(frame, PLAYERS));
        }
        protocol.print(text);
        protocol.print('\n');
        // See (2) above. Without this the parent can wait forever for
        // a line that was written and never left the buffer.
        protocol.flush();
        if (net.barnflix.proxic.worker.game.lab.Timing.on()) {
            try {
                sentMark(frame, text.length(), start);
            } catch (RuntimeException e) {
                // A mark must never stop a frame or the game.
                System.err.println("proxic: timing mark failed: " + e);
            }
        }
    }

    /** P11-D0 (test only) -- frames written so far, by type (the server counts its reads the same way). */
    private static final java.util.Map<String, Integer> SENT = new java.util.HashMap<>();

    /**
     * P11-D0 (test only) -- one frame written: its type and ordinal among
     * frames of that type, the seat and board revision or decision it
     * carries, its length, and how long serialising and writing took.
     * Called inside the synchronized send, so the ordinals follow the
     * pipe's order.
     */
    private static void sentMark(JsonObject frame, int chars, long start) {
        String type = frame.has("type") ? frame.get("type").getAsString() : "?";
        int n = SENT.merge(type, 1, Integer::sum);
        Object seat = number(frame, "seat");
        Object revision = frame.has("state") && frame.get("state").isJsonObject()
                ? number(frame.getAsJsonObject("state"), "stateRevision") : null;
        Object decision = number(frame, "decisionId");
        net.barnflix.proxic.worker.game.lab.Timing.markAt("sent", start, "type", type, "n", n,
                "seat", seat, "rev", revision, "decisionId", decision, "chars", chars,
                "dur", net.barnflix.proxic.worker.game.lab.Timing.now() - start);
    }

    /** A number field of [object], or null when it is absent or not a number. */
    private static Long number(JsonObject object, String key) {
        com.google.gson.JsonElement value = object.get(key);
        return value != null && value.isJsonPrimitive() && value.getAsJsonPrimitive().isNumber()
                ? value.getAsLong() : null;
    }

    /**
     * What this run has been ASKED FOR — §6.105, §6.106.
     *
     * Three counts, and the difference between them is the point.
     * `asked` is every decision the adapter ANSWERED: evidence of
     * what works. `stubsReached` and `costsReached` are decision
     * kinds the adapter does NOT implement. On a normal run those
     * two stay empty: reaching one records it and throws, and the
     * match fails loudly with the method name.
     *
     * Under -Dproxic.survey=true they are the whole point: nothing
     * throws, the run continues past the first wall, and what comes
     * back is a measured list of what is still missing instead of
     * the one thing that happened to come first. A surveyed run's
     * GAME RESULT IS MEANINGLESS — returning a default to the engine
     * is not answering it — so this sizes remaining work and proves
     * nothing about correctness.
     */
    private static void addCounters(JsonObject frame) {
        JsonObject stubs = new JsonObject();
        net.barnflix.proxic.worker.game.ask.GeneratedControllerBase.REACHED_STUBS
                .forEach(stubs::addProperty);
        frame.add("stubsReached", stubs);
        JsonObject costs = new JsonObject();
        net.barnflix.proxic.worker.game.pay.GeneratedCostDecisionBase.REACHED_COSTS
                .forEach(costs::addProperty);
        frame.add("costsReached", costs);
        JsonObject asked = new JsonObject();
        if (GAME != null) {
            GAME.decisionCounts().forEach(asked::addProperty);
        }
        frame.add("asked", asked);
    }

    /**
     * Forge's resource root: the first argument (unless it is the
     * --lab-deal flag), else PROXIC_FORGE_RES.
     * Absent rather than guessed — a default pointing at a directory
     * that happens to exist would report healthy nonsense.
     */
    private static File resolveResRoot(String[] args) {
        if (args.length > 0 && !args[0].isBlank()
                && !net.barnflix.proxic.worker.game.lab.LabDeal.FLAG.equals(args[0])) {
            return new File(args[0]);
        }
        String env = System.getenv("PROXIC_FORGE_RES");
        return (env == null || env.isBlank()) ? null : new File(env);
    }
}
