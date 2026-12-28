package net.barnflix.proxic.worker.game.view;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import forge.game.Game;
import forge.game.card.Card;
import forge.game.card.CardView;
import forge.game.player.Player;
import forge.game.player.PlayerView;
import forge.game.zone.ZoneType;

import net.barnflix.proxic.worker.game.report.Causes;
import net.barnflix.proxic.worker.game.report.Copies;
import net.barnflix.proxic.worker.game.run.GameHost;
import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.hidden.SeenHands;

import java.util.Map;

/**
 * What ONE player can see — PHASE_06 §6.40–§6.48.
 *
 * §6.40: every snapshot is built for a specific authorised
 * viewer, and two players in the same game receive different
 * ones. This class is called once per seat, and the seat it is
 * called for is the only thing that decides what it contains.
 *
 * §6.42 is the rule that shapes it: hidden information is
 * REMOVED HERE, not hidden in the browser. A client that receives
 * an opponent's hand and declines to draw it has already lost the
 * information — anybody can open a developer console.
 *
 * §6.43 forbids the simplified version everyone writes first
 * ("hand is hidden, battlefield is visible"). Forge's own
 * visibility is used instead, through the view layer its own
 * clients use.
 *
 * §6.44 IS THE DANGEROUS PART, and Phase 0A measured both ways of
 * getting it wrong:
 *
 *   canBeShownTo          zone-level, and returns TRUE
 *                         UNCONDITIONALLY for the battlefield
 *   canFaceDownBeShownTo  identity-level, and the only thing that
 *                         governs a face-down permanent
 *
 *   [RUN] zone check only       -> 5 face-down creatures leaked
 *                                  their identity
 *   [RUN] trusting getName()    -> 650 nameless sightings; the
 *                                  card was blanked for its OWN
 *                                  controller
 *
 * So both are asked, per card, per viewer, and the NAME is read
 * only after they both pass. A player may look at their own
 * face-down permanents (CR 708.5), which the second check
 * already encodes — that is precisely why it is Forge's job and
 * not ours.
 */
public final class ViewerSnapshot {

    private ViewerSnapshot() {
    }

    /**
     * Build the snapshot one seat is allowed to see.
     *
     * @param seatOf maps a Forge player to the Arena seat number,
     *               because §6.46 forbids identifying anything by
     *               name and a display name is not unique.
     */
    public static JsonObject of(
            Game game,
            Player viewer,
            Map<Player, Integer> seatOf,
            long revision,
            java.util.List<String> notices,
            int gameEpoch,
            Causes causes) {
        return of(game, viewer, seatOf, revision, notices, gameEpoch, causes, null);
    }

    /** The same, with who has seen which hand card (spec 0070, Amendment 1); null: nobody. */
    public static JsonObject of(
            Game game,
            Player viewer,
            Map<Player, Integer> seatOf,
            long revision,
            java.util.List<String> notices,
            int gameEpoch,
            Causes causes,
            SeenHands seen) {
        // Spec 0047 -- a null viewer is the PUBLIC view, for spectators:
        // nobody's hand, no library, nothing face down, no notices.
        PlayerView viewing = viewer == null ? null : viewer.getView();
        // Spec 0187 -- changes made from here on are new to the record.
        if (causes != null) {
            causes.boardRead();
        }

        JsonObject snapshot = new JsonObject();
        snapshot.addProperty("stateRevision", revision);
        // §6.70 — which game of the match this board belongs to.
        snapshot.addProperty("gameEpoch", gameEpoch);

        // P6-AM — what Forge told THIS viewer, most recent last.
        // Only this seat's own, because a notice can be private.
        // Since spec 0124 GameHost always passes none: the list stays
        // on the wire, empty (protocol/README.md).
        JsonArray told = new JsonArray();
        notices.forEach(told::add);
        snapshot.add("notices", told);
        snapshot.addProperty("turn", game.getPhaseHandler().getTurn());
        // EMPTY, not "null". There is no phase before the game
        // begins, and String.valueOf turns that into the four
        // letters n-u-l-l -- which the page then printed, because
        // the board now renders during the mulligans.
        forge.game.phase.PhaseType phase = game.getPhaseHandler().getPhase();
        snapshot.addProperty("phase", phase == null ? "" : phase.toString());
        // Spec 0213 (Decision 87) -- the steps a replacement skipped this
        // turn (Eon Hub), with the card when it can be said; public, absent
        // when none, so a delta sends it only when it changes.
        JsonArray skipped = Lasting.skipped(game);
        if (skipped != null) {
            snapshot.add("skipped", skipped);
        }
        // Spec 0252 -- combat phases still waiting this turn, absent when none.
        int extraCombats = Lasting.extraCombats(game);
        if (extraCombats > 0) {
            snapshot.addProperty("extraCombats", extraCombats);
        }
        Player active = game.getPhaseHandler().getPlayerTurn();
        snapshot.addProperty("activeSeat", active == null ? 0 : seatOf.getOrDefault(active, 0));
        // §7.61 B1 -- who may act now: the priority holder, Forge's own.
        // On your own turn the active player and the priority holder are
        // often different seats, and the board shows both (the canvas's
        // ring and dot).
        Player priority = game.getPhaseHandler().getPriorityPlayer();
        snapshot.addProperty("prioritySeat", priority == null ? 0 : seatOf.getOrDefault(priority, 0));
        if (viewer == null) {
            // Seat 0, nobody's; drawn from the first seat's side of the table.
            snapshot.addProperty("seat", GameHost.PUBLIC_SEAT);
            snapshot.addProperty("spectator", true);
            snapshot.addProperty("viewFrom", seatOf.values().stream().mapToInt(Integer::intValue).min().orElse(1));
        } else {
            snapshot.addProperty("seat", seatOf.getOrDefault(viewer, 0));
        }

        JsonArray players = new JsonArray();
        for (Player player : game.getRegisteredPlayers()) {
            JsonObject entry = new JsonObject();
            entry.addProperty("seat", seatOf.getOrDefault(player, 0));
            entry.addProperty("name", player.getName());
            entry.addProperty("life", player.getLife());
            // Spec 0103, item 5 -- "this turn" counts, Forge's own: spells this
            // player cast, life it gained, and whether a permanent it controlled
            // left the battlefield (revolt). Public. No mana spent (Decided 3:
            // Forge keeps none per player). Spec 0252 -- and the rest of the list.
            entry.add("thisTurn", thisTurn(player));
            // Spec 0101, row 7 -- "prevent the next N damage" to this player (public).
            int preventNext = player.getView().getPreventNextDamage();
            if (preventNext > 0) {
                entry.addProperty("preventNext", preventNext);
            }
            // Spec 0102, item 2 -- another player controls this one now
            // (Mindslaver; Forge's Player#getControllingPlayer): that seat.
            // Public, as whose turn it is and who acts in it are.
            Player controller = player.getControllingPlayer();
            if (controller != null && controller != player) {
                entry.addProperty("controlledBy", seatOf.getOrDefault(controller, 0));
            }
        // §7.61 B6 -- mana floating in the pool, by colour; absent when
        // the pool is empty. Public: mana in a pool is on the table.
        JsonObject pool = manaPool(player);
        if (pool != null) {
            entry.add("manaPool", pool);
            // Spec 0086, Amendment 1 -- which card made each floating mana
            // (Forge's own record), so its ball flies from there.
            JsonArray from = PlayerMarks.manaFrom(player);
            if (from != null) {
                entry.add("manaFrom", from);
            }
        }
            // COUNTS, not contents. A library is hidden from
            // everyone including its owner, and a hand is hidden
            // from the opponent; how MANY is public in both cases
            // and is most of what a player needs to read a board.
            entry.addProperty("handCount", player.getCardsIn(ZoneType.Hand).size());
            entry.addProperty("libraryCount", player.getCardsIn(ZoneType.Library).size());
            entry.addProperty("graveyardCount", player.getCardsIn(ZoneType.Graveyard).size());
            // Phase 9 W-15 -- how many times this player has mulliganed:
            // public, as in paper Magic (owner 2026-11-03).
            entry.addProperty("mulligans", player.getStats().getMulliganCount());

            // §6.96, P6-AO — Forge's PLAYER state beyond the zones,
            // carried generically rather than one field per rule:
            // every counter Forge keeps on the player (poison, energy,
            // experience, rad, tickets...), the designations Forge
            // assigns (monarch, initiative, the city's blessing), and
            // what sits in the command zone (a dungeon, an emblem, the
            // Ring). All public information.
            JsonArray playerCounters = new JsonArray();
            player.getCounters().entrySet().forEach(counter -> {
                JsonObject kind = new JsonObject();
                kind.addProperty("name", String.valueOf(counter.getElement()));
                kind.addProperty("count", counter.getCount());
                playerCounters.add(kind);
            });
            if (playerCounters.size() > 0) {
                entry.add("counters", playerCounters);
            }
            JsonArray designations = new JsonArray();
            if (game.getMonarch() == player) {
                designations.add("monarch");
            }
            if (game.getHasInitiative() == player) {
                designations.add("initiative");
            }
            if (player.hasBlessing()) {
                designations.add("city's blessing");
            }
            if (designations.size() > 0) {
                entry.add("designations", designations);
            }
            // Spec 0185 (Decision 50 D6) -- can't be targeted, can't lose,
            // life can't change: with the card the game links and how long.
            JsonArray states = PlayerStates.of(game, player, seatOf);
            if (states != null) {
                entry.add("states", states);
            }
            JsonArray command = new JsonArray();
            JsonArray commandWords = new JsonArray();
            // Spec 0086 -- each command-zone piece's id, one per `command`
            // entry, in order: a dungeon's room trigger and an emblem's
            // trigger rise from its map card or tile (Amendment 1).
            JsonArray commandIds = new JsonArray();
            for (Card card : player.getCardsIn(ZoneType.Command)) {
                // Emblems, dungeons and real cards -- not Forge's own
                // EFFECT pieces, which are how it keeps "Blight Mamba's
                // Regeneration" or "The Monarch" (already a designation
                // above). Seen on the board as "command zone: Blight
                // Mamba (62)'s Regeneration", which no player put there.
                // The Ring is one of those pieces to Forge, but to the
                // rules it is an emblem the player has (701.54a), and
                // it is public (Call of the Ring, 2026-10-20).
                if (effectPiece(card)) {
                    continue;
                }
                // Spec 0215 (Phase 12 Decision 90, S2 B) -- a chosen companion
                // waits as a small face-up card beside the plate (`companions`
                // below), never as a chip too.
                if (isCompanion(card)) {
                    continue;
                }
                // A dungeon with the room its venture marker is in:
                // "Undercity" alone does not say what the next venture
                // does (found by the White Plume Adventurer scenario,
                // check-tracked-state.py, 2026-10-20).
                String room = card.getType().isDungeon() ? card.getCurrentRoom() : null;
                command.add(room == null || room.isBlank() ? card.getName() : card.getName() + " (room: " + room + ")");
                commandWords.add(commandWords(card, room));
                commandIds.add("card:" + card.getId());
            }
            if (command.size() > 0) {
                entry.add("command", command);
                // Phase 9 W-21 (Amendment 18): what each one does, in the
                // game's own words, one entry per `command` entry, in order.
                entry.add("commandWords", commandWords);
                entry.add("commandIds", commandIds);
            }
            // The Ring: how many times it has tempted this player,
            // which decides what the Ring-bearer has (Call of the
            // Ring). The bearer itself is marked on its card.
            if (player.getNumRingTemptedYou() > 0) {
                entry.addProperty("ringTempted", player.getNumRingTemptedYou());
            }
            // Spec 0242 (Decision 105 S6 A) -- Rainbow Dash's score, public.
            int coolness = PlayerMarks.coolness(player);
            if (coolness > 0) {
                entry.addProperty("coolness", coolness);
            }
            JsonArray completed = new JsonArray();
            for (Card dungeon : player.getCompletedDungeons()) {
                completed.add(dungeon.getName());
            }
            if (completed.size() > 0) {
                entry.add("dungeonsCompleted", completed);
            }
            // Spec 0218 (Phase 12 Decision 92) -- the three sticker sheets the
            // game dealt this player, each sticker with whether it is used.
            // Public to every viewer (CR 123.2c; CardView#canBeShownTo shows
            // the StickerSheets zone to all). Absent for a deck with none.
            JsonArray stickerSheets = Stickers.sheets(player);
            if (stickerSheets != null) {
                entry.add("stickerSheets", stickerSheets);
            }
            players.add(entry);
        }
        snapshot.add("players", players);
        // Spec 0086 (8) -- each emblem with the card that made it, so its
        // tile wears that planeswalker's picture (MatchArt names it). Public.
        JsonArray emblems = PlayerMarks.emblems(game, seatOf);
        if (emblems.size() > 0) {
            snapshot.add("emblems", emblems);
        }

        // §6.96 — global state: day or night, once a daybound card has
        // made it one (Forge's null means neither yet).
        //
        // Forge's own isDay()/isNight(), NOT getDayTime(): its field is
        // TRUE FOR NIGHT, and reading it as "true = day" showed every
        // player day at night and night by day (found by the daybound
        // scenario, check-shapes.py, 2026-10-20).
        if (!game.isNeitherDayNorNight()) {
            snapshot.addProperty("dayTime", game.isDay() ? "day" : "night");
        }

        JsonArray battlefield = new JsonArray();
        // Spec 0085 (4 A) -- the exiled cards each permanent holds, as the
        // game links them (Marks.held): Banishing Light's, Fiend Hunter's,
        // an imprint, a Hideaway card. Ids only: each is in `exile`, named
        // there as this viewer may know it (a face-down one is a back).
        java.util.Map<Integer, JsonArray> holds = Marks.held(game);
        for (Player player : game.getRegisteredPlayers()) {
            // Spec 0080 -- phased-out permanents too (Forge's plain
            // getCardsIn leaves them out, and the page drew them exiled),
            // each flagged `phasedOut` by describe(). Public: they stay on
            // the battlefield, treated as though they don't exist.
            for (Card card : player.getCardsIn(ZoneType.Battlefield, false)) {
                JsonObject described = describe(card, viewing, seatOf);
                // Spec 0045 -- where its counters came from (public).
                JsonArray origins = causes == null || !described.has("counters")
                        ? null : causes.counterOrigins(card);
                if (origins != null) {
                    described.add("counterFrom", origins);
                }
                // Spec 0187 (Decision 50 D5) -- the parts of its power and
                // toughness, for the close-up's lines (Marks.pt): Forge's own
                // numbers; who made a resolved change only as Causes recorded
                // it. A card field: the per-card update sends it on change.
                if (card.isCreature() && described.has("power")) {
                    JsonObject parts = Marks.pt(card, causes);
                    if (parts.size() > 0) {
                        described.add("pt", parts);
                    }
                }
                // Spec 0046 -- what a land makes, from its mana abilities
                // as they are now (public: the card is on the table).
                if ("land".equals(described.has("kind") ? described.get("kind").getAsString() : null)) {
                    JsonArray makes = manaMade(card);
                    if (makes.size() > 0) {
                        described.add("makes", makes);
                    }
                }
                // Spec 0082 -- a creature that is prepared names its prepared
                // spell (Forge's own link; public: the spell waits in exile,
                // face up), and the link is kept for when the spell is cast.
                Card preparedSpell = card.getPreparedSpell();
                if (preparedSpell != null) {
                    Copies.of(game).notePrepared(card);
                    described.addProperty("prepared", "card:" + preparedSpell.getId());
                }
                JsonArray held = holds.get(card.getId());
                if (held != null && held.size() > 0) {
                    described.add("holds", held);
                }
                battlefield.add(described);
            }
        }
        snapshot.add("battlefield", battlefield);

        // The viewer's OWN hand. Not filtered in the browser:
        // nobody else's cards are put on the wire at all.
        JsonArray hand = new JsonArray();
        for (Card card : viewer == null ? java.util.List.<Card>of() : viewer.getCardsIn(ZoneType.Hand)) {
            hand.add(describe(card, viewing, seatOf));
        }
        // Spec 0070, Amendment 1 -- the eye on each of the viewer's own hand
        // cards another seat has seen, until it leaves the hand.
        int viewerSeat = viewer == null ? 0 : seatOf.getOrDefault(viewer, 0);
        if (seen != null && viewer != null) {
            seen.markOwnHand(hand, viewerSeat);
        }
        snapshot.add("hand", hand);

        // Spec 0215 (Phase 12 Decision 90, R4 and S3 A) -- the viewer's OWN
        // sideboard, for the Sideboard tile on their plate and its look
        // window. Forge decides who may see it (CardView#canBeShownTo: the
        // Sideboard zone is hidden from opponents, HID-002); another player's
        // sideboard, its count included, is never put on the wire (HID-001),
        // and a spectator sees none. Absent when the viewer has none.
        JsonArray sideboard = new JsonArray();
        for (Card card : viewer == null ? java.util.List.<Card>of() : viewer.getCardsIn(ZoneType.Sideboard)) {
            CardView view = card.getView();
            if (view.canBeShownTo(viewing) && view.canFaceDownBeShownTo(viewing)) {
                sideboard.add(describe(card, viewing, seatOf));
            }
        }
        if (sideboard.size() > 0) {
            snapshot.add("sideboard", sideboard);
        }

        // Spec 0215 (Phase 12 Decision 90, S2 B) -- each chosen companion,
        // waiting in its owner's command zone (the engine put it there,
        // Player#assignCompanion): public, as the rules have it (CR 702.139a,
        // it is revealed), so every viewer gets it, named as describe() names
        // any card; its {3} ability is in its owner's own options. Absent
        // when there is none.
        JsonArray companions = new JsonArray();
        for (Player player : game.getRegisteredPlayers()) {
            for (Card card : player.getCardsIn(ZoneType.Command)) {
                if (isCompanion(card)) {
                    companions.add(describe(card, viewing, seatOf));
                }
            }
        }
        if (companions.size() > 0) {
            snapshot.add("companions", companions);
        }

        // §6.37, §6.38 — OTHER players' hand cards, only those Forge
        // says this viewer may see. Under Mindslaver the controller
        // "sees all cards that player could see and makes all
        // decisions for the player"; with only the viewer's own hand
        // here, the controller answered every question about the
        // controlled player's turn without seeing their hand. Also
        // Telepathy-style "play with your hand revealed".
        //
        // Hidden cards are NOT sent as unknowns: a hidden card's id
        // is stable across zones, and an id on the wire is a card
        // that can be followed. The count is already public.
        JsonArray otherHands = new JsonArray();
        for (Player player : game.getRegisteredPlayers()) {
            if (player == viewer) {
                continue;
            }
            // Spec 0070, Amendment 1; spec 0245 (Decision 107 S9) -- the cards
            // of that hand Forge revealed to THIS viewer and they can still be
            // sure of: shown to them alone, face up, with the eye, as they
            // were seen. Read from what was seen and what everybody saw since
            // (SeenHands), never from the hand itself: the card missing there
            // names one cast face down.
            int ownerSeat = seatOf.getOrDefault(player, 0);
            java.util.Map<Integer, JsonObject> sure = seen == null || viewer == null
                    ? new java.util.HashMap<>() : seen.live(viewerSeat, ownerSeat);
            for (Card card : player.getCardsIn(ZoneType.Hand)) {
                if (maySee(card, viewing)) {
                    // describe() says whose hand it is: a hand card's
                    // `owner`, which `seat` (the controller) need not be.
                    JsonObject entry = describe(card, viewing, seatOf);
                    if (sure.remove(card.getId()) != null) {
                        entry.addProperty("seen", true);
                    }
                    otherHands.add(entry);
                }
            }
            sure.values().forEach(otherHands::add);
        }
        snapshot.add("otherHands", otherHands);
        // Spec 0245 (Decision 107 S9 B) -- a hand this viewer looked at and
        // can't be sure of any more: the list as it was seen, and what
        // everybody saw happen since. Not while Forge shows them the hand.
        JsonArray seenHands = new JsonArray();
        if (seen != null && viewer != null) {
            for (JsonElement one : seen.frozenFor(viewerSeat)) {
                int whose = one.getAsJsonObject().get("seat").getAsInt();
                boolean open = false;
                for (Player player : game.getRegisteredPlayers()) {
                    forge.game.card.CardCollectionView cards = player.getCardsIn(ZoneType.Hand);
                    open |= seatOf.getOrDefault(player, 0) == whose && !cards.isEmpty()
                            && cards.stream().allMatch(card -> maySee(card, viewing));
                }
                if (!open) {
                    seenHands.add(one);
                }
            }
        }
        if (seenHands.size() > 0) {
            snapshot.add("seenHands", seenHands);
        }

        // Spec 0087 -- which pile cards each player may still use (cast,
        // an ability, or suspended), from the game's own list; told to each
        // viewer as they may know it (PileUses: a card hidden from them is
        // in a fan only for a public reason, whatever it is).
        java.util.Map<Integer, java.util.List<PileUses.Use>> uses = PileUses.of(game, seatOf);
        JsonArray graveyard = new JsonArray();
        for (Player player : game.getRegisteredPlayers()) {
            for (Card card : player.getCardsIn(ZoneType.Graveyard)) {
                JsonObject entry = describe(card, viewing, seatOf);
                PileUses.mark(entry, card, uses.get(card.getId()));
                graveyard.add(entry);
            }
        }
        snapshot.add("graveyard", graveyard);

        // Exile is public, and it is where cards GO and WAIT: delve's
        // and Force of Will's payments, an Adventure creature to cast
        // later, a Karn-exiled card. It was missing from the snapshot,
        // so a player was never told (P6-AN, P6-AJ). Same rule as every
        // zone: describe() names only what this viewer may identify, so
        // a face-down exiled card (foretell) stays "Face-down".
        JsonArray exile = new JsonArray();
        for (Player player : game.getRegisteredPlayers()) {
            for (Card card : player.getCardsIn(ZoneType.Exile)) {
                JsonObject entry = describe(card, viewing, seatOf);
                // Phase 9 W-18 -- why it is here: the card that exiled it
                // (public, as that card was), and whether THIS viewer may
                // play it from exile (Light Up the Stage, an Adventure),
                // told only in this viewer's own snapshot.
                Card by = card.getExiledWith();
                if (entry.get("known").getAsBoolean() && by != null && !by.isFaceDown()
                        && by.getName() != null && !by.getName().isEmpty()) {
                    entry.addProperty("exiledBy", by.getName());
                }
                if (viewer != null && !card.mayPlay(viewer).isEmpty()) {
                    entry.addProperty("playable", true);
                }
                PileUses.mark(entry, card, uses.get(card.getId()));
                exile.add(entry);
            }
        }
        snapshot.add("exile", exile);

        // Spec 0088 (Q4 C) -- the top card of each library this viewer may
        // see: public (Courser of Kruphix, Future Sight: every player), or
        // looked at by its owner alone (Bolas's Citadel, Vizier of the
        // Menagerie). LibraryTops asks Forge's own CardView#canBeShownTo,
        // which reads the card's MayLookAt; nothing is sent to anyone else.
        JsonArray tops = new JsonArray();
        java.util.Set<Player> everyone = new java.util.HashSet<>(game.getRegisteredPlayers());
        for (Player player : game.getRegisteredPlayers()) {
            Card top = LibraryTops.topOf(player);
            if (top == null || !LibraryTops.shownTo(top, viewing, everyone)) {
                continue;
            }
            JsonObject entry = describe(top, viewing, seatOf);
            LibraryTops.mark(entry, top, everyone, seatOf);
            tops.add(entry);
        }
        if (tops.size() > 0) {
            snapshot.add("libraryTop", tops);
        }

        JsonArray stack = new JsonArray();
        game.getStack().forEach(instance -> {
            JsonObject entry = new JsonObject();
            // §6.46 — TYPED, and typed for a measured reason: a
            // stack instance's id counts from 1 independently of
            // Card.getId(), entirely inside the card range. One
            // Phase 0A run caught a stack instance whose id
            // equalled its own source card's.
            entry.addProperty("id", "stack:" + instance.getId());
            Card source = instance.getSourceCard();
            boolean hidden = source != null && source.isFaceDown()
                    && !(source.getView().canBeShownTo(viewing) && source.getView().canFaceDownBeShownTo(viewing));
            // Forge's own wording -- unless it is about a face-down card
            // this viewer may not identify: it starts with the card's name.
            // Spec 0057, item 1: no script shorthand ("Card.Green") reaches a player.
            // Spec 0108, item 12: nor Forge's "(Targeting: [[...]])" note (PlainWords#stackText).
            // Spec 0113 (W1-249) -- never Forge's "Name (115)->" or "Name - Creature 2 / 1" (PlainWords#stackDescription).
            entry.addProperty("description", hidden ? "Face-down spell" : PlainWords.humanise(PlainWords.stackDescription(
                    PlainWords.stackText(String.valueOf(instance)), source == null ? null : source.getName())));
            // §7.61 B2 -- the stack as cards: what it is, whose it is, and
            // where it came from, the name as this viewer may know it.
            if (source != null) {
                entry.addProperty("source", "card:" + source.getId());
                entry.addProperty("name", nameFor(source, viewing));
                // Spec 0230 (Phase 12 Decision 100) -- a card half (Stomp, Ice,
                // a prepared spell) by the whole card's name, for its picture;
                // a flipped card's ability marked flipped. Only for a card this
                // viewer may identify (a face-down one is neither).
                if (!hidden) {
                    halfOf(entry, source);
                }
                // Spec 0086, Amendment 1 -- the monarch's end-step draw and the
                // initiative's venture rise from the crown and the token.
                String designation = PlayerMarks.designation(source);
                if (designation != null) {
                    entry.addProperty("from", designation);
                }
                // The card's owner, whose deck its picture is in: a spell
                // cast from an opponent's library is the caster's spell
                // (`controller`) and still the opponent's card.
                entry.addProperty("owner", seatOf.getOrDefault(source.getOwner(), 0));
                // Spec 0079, item 1 -- a copied spell (Fork's copy, a storm
                // copy) is marked a copy, with the stack entry it copies
                // while that is still on the stack. Public: a copy is put on
                // the stack in front of everyone. Its picture is the copied
                // card's, in that card's owner's deck (`artOwner`).
                if (instance.isSpell() && source.isCopiedSpell()) {
                    entry.addProperty("copy", true);
                    forge.game.spellability.SpellAbilityStackInstance of = Copies.copiedEntry(game, source);
                    if (of != null) {
                        entry.addProperty("copyOf", "stack:" + of.getId());
                    }
                    Player artOwner = Copies.of(game).artOwner(game, source);
                    if (artOwner != null && !hidden) {
                        entry.addProperty("artOwner", seatOf.getOrDefault(artOwner, 0));
                    }
                } else if (!instance.isSpell() && instance.getSpellAbility() != null
                        && instance.getSpellAbility().isCopied()) {
                    // Spec 0082 -- a copy of an ability (Strionic Resonator
                    // copying a trigger) is marked too, naming the entry it
                    // copies (Forge's CR 707.10b link).
                    entry.addProperty("copy", true);
                    forge.game.spellability.SpellAbilityStackInstance of =
                            Copies.originalEntry(game, instance.getSpellAbility());
                    if (of != null) {
                        entry.addProperty("copyOf", "stack:" + of.getId());
                    }
                } else if (instance.isSpell() && Copies.of(game).isCastCopy(source)) {
                    // Spec 0082 -- a copy that was CAST (a prepared spell,
                    // "cast a copy"): a copy all the same, ending in motes.
                    entry.addProperty("copy", true);
                }
                // Spec 0082 -- the batch a copy was made in, so its "xN"
                // card keeps one identity while it ticks down.
                String group = Copies.of(game).groupOf(instance.getSpellAbility());
                if (group != null) {
                    entry.addProperty("group", group);
                    // And the id it had on its way (`copying`), so the board
                    // knows it is the same copy, now on the stack.
                    entry.addProperty("copyingId", "copying:" + instance.getSpellAbility().getId());
                }
                // A spell's printed cost, when this viewer may know the card.
                if (instance.isSpell() && !hidden) {
                    forge.card.mana.ManaCost printed = source.getManaCost();
                    if (printed != null && !printed.isNoCost()) {
                        entry.addProperty("manaCost", printed.toString());
                    }
                    // Spec 0230 (Decision 100) -- its words, as any card's
                    // (spec 0220), shown only where its picture does not load.
                    String words = rulesText(source.getView(), source.getView().getCurrentState(), source.getName());
                    if (words != null) {
                        entry.addProperty("rulesText", words);
                    }
                    // Spec 0083 (18 B) -- what the spell is, as Forge's rules
                    // apply it: split second (the keyword Forge's own
                    // MagicStack#isSplitSecondOnStack reads) and "can't be
                    // countered" (Forge's Spell#isCounterableBy, the
                    // replacement check its counterspells make). Public: the
                    // card is face up on the stack.
                    if (Polish.splitSecond(source)) {
                        entry.addProperty("splitSecond", true);
                    }
                    if (Polish.cantBeCountered(instance.getSpellAbility())) {
                        entry.addProperty("cantBeCountered", true);
                    }
                }
                // Spec 0100 -- what its caster chose as they cast it (X, the
                // modes, the extra costs, an overload's reach). Public once
                // cast; never for a face-down spell this viewer may not know.
                if (instance.isSpell()) {
                    SpellChoices.mark(entry, game, instance.getSpellAbility(), hidden);
                }
            }
            Player by = instance.getActivatingPlayer();
            entry.addProperty("controller", by == null ? 0 : seatOf.getOrDefault(by, 0));
            entry.addProperty("kind", instance.isSpell() ? "spell" : instance.isTrigger() ? "trigger" : "ability");
            // Spec 0101, row 6 -- a ward trigger: Forge's keyword origin on
            // the trigger (Keyword.WARD, CardFactoryUtil), never its words.
            if (instance.isTrigger() && Polish.isWard(instance.getSpellAbility())) {
                entry.addProperty("ward", true);
            }
            // §7.61 B3 -- what it targets, every part of it (Electrolyze's
            // second half has targets of its own).
            entry.add("targets", targetsOf(game, instance.getSpellAbility(), seatOf));
            // Spec 0045 -- why a trigger triggered, from what Forge
            // stored on it. Public: the trigger's cause is on the table.
            String why = causes == null || hidden ? null : causes.why(instance.getSpellAbility());
            if (why != null) {
                entry.addProperty("why", why);
            }
            stack.add(entry);
        });
        snapshot.add("stack", stack);

        // Spec 0042 -- the spell being CAST: Forge puts the card on the
        // stack zone first (CR 601.2a) and the spell on the stack only
        // once its targets and costs are chosen. In between it was in
        // no list at all, so the player paying could not see what they
        // were paying for. Public from that first step; describe()
        // still names only what this viewer may identify (a face-down
        // spell stays "Face-down").
        java.util.Set<Integer> onStack = new java.util.HashSet<>();
        game.getStack().forEach(instance -> {
            if (instance.getSourceCard() != null) {
                onStack.add(instance.getSourceCard().getId());
            }
        });
        JsonArray casting = new JsonArray();
        for (Card card : game.getCardsIn(ZoneType.Stack)) {
            // Spec 0082 -- a copy put straight onto the stack (storm's, Fork's)
            // is never cast: Forge holds it in the stack zone while its
            // maker resolves, and it read as a spell being cast (a loose
            // Grapeshot in the middle; a card seeming to leave her hand).
            // It is in `copying` below instead.
            if (!onStack.contains(card.getId()) && !card.isCopiedSpell()) {
                casting.add(describe(card, viewing, seatOf));
            }
        }
        snapshot.add("casting", casting);

        // Spec 0082 -- the copies on their way onto the stack: each while
        // it is asked "new target?" (`aiming`) and while Forge holds it
        // until its maker has resolved, in the order they will be on the
        // stack, top first. Shaped as stack entries. Public: a copy is put
        // on the stack in front of everyone, and its targets are announced.
        JsonArray copying = new JsonArray();
        Copies copies = Copies.of(game);
        for (forge.game.spellability.SpellAbility sa : copies.waiting(game)) {
            copying.add(copyingEntry(game, sa, copies, viewing, seatOf));
        }
        if (copying.size() > 0) {
            snapshot.add("copying", copying);
        }

        // Spec 0045 -- the cards Forge last showed THIS viewer (Goblin
        // Ringleader's four), face up because Forge revealed them to
        // this seat, each with where it went once that is settled.
        if (causes != null && viewer != null) {
            JsonObject reveal = causes.revealFor(seatOf.getOrDefault(viewer, 0),
                    card -> describe(card, viewing, seatOf, true));
            if (reveal != null) {
                snapshot.add("reveal", reveal);
            }
            // Phase 9 Amendment 12 -- who did it and what they did, in this
            // reader's words, with only the cards this reader may know.
            int readerSeat = seatOf.getOrDefault(viewer, 0);
            JsonObject action = causes.actions().reportReader.reportFor(viewer,
                    id -> causes.revealedTo(readerSeat, id),
                    card -> describe(card, viewing, seatOf, true),
                    who -> seatOf.getOrDefault(who, 0));
            if (action != null) {
                snapshot.add("action", action);
            }
        }
        // Spec 0083 (17) -- permanents whose identical replacement effects
        // just applied (two Leylines of the Void): pulsed gold. Public: face
        // up on the battlefield, so every viewer, spectators too.
        JsonObject pulse = causes == null ? null : causes.pulseFor();
        if (pulse != null) {
            snapshot.add("pulse", pulse);
        }

        // §7.61 B4 -- combat: who attacks what, who blocks whom. Public,
        // and Forge's own record of it, not inferred from the cards'
        // attacking/blocking flags.
        JsonObject fight = combatOf(game, seatOf);
        if (fight != null) {
            snapshot.add("combat", fight);
        }

        return snapshot;
    }

    /**
     * One of Forge's own EFFECT pieces in the command zone (what Channel leaves
     * for the turn): no player put it there and no board shows it. Not an
     * emblem, a dungeon or The Ring, which are shown.
     */
    public static boolean effectPiece(Card card) {
        return card.isImmutable() && !card.isEmblem() && !card.getType().isDungeon()
                && (card.getOwner() == null || card != card.getOwner().getTheRing());
    }

    /**
     * How an answer's id ends: "card:N", the card to click (GameHost#objectIdOf),
     * or "effect:N" for a piece no board shows, so the choice is its words alone.
     */
    public static String choiceId(Card card) {
        return (effectPiece(card) ? "effect:" : "card:") + card.getId();
    }

    /**
     * A card's name as [viewer] may know it, for question labels --
     * P6-I. Face up, its name. Face down, its real name and how it
     * lies for a viewer Forge lets identify it (its controller), and
     * "Face-down" for anybody else: a label is as much on the wire as
     * a snapshot.
     */
    public static String nameFor(Card card, PlayerView viewer) {
        // An effect piece is named by the card that made it: "Channel".
        if (effectPiece(card) && card.getEffectSource() != null) {
            return nameFor(card.getEffectSource(), viewer);
        }
        if (!card.isFaceDown()) {
            return cardName(card);
        }
        CardView view = card.getView();
        if (viewer == null || !(view.canBeShownTo(viewer) && view.canFaceDownBeShownTo(viewer))) {
            return "Face-down";
        }
        String real = card.getState(forge.card.CardStateName.Original).getName();
        return real == null || real.isEmpty() ? "Face-down" : real + " (face down)";
    }

    /**
     * Spec 0230 (Phase 12 Decision 100) -- the states that are a part of
     * one printed card: a split card's half (CR 709.1), an adventure's or
     * an omen's spell (CR 716.1, 721.1; Forge's Secondary), a prepared spell (its
     * PreparedSpell copy, CR 723.1) and a flipped Kamigawa card (CR 710.2). Each is
     * printed on its card, so each wears that card's picture. Not a
     * transformed or modal back face (Backside), a meld result or a
     * specialized face: those are cards or faces of their own, and never
     * wear their front's picture (§7.59).
     */
    private static final java.util.Set<forge.card.CardStateName> HALVES = java.util.EnumSet.of(
            forge.card.CardStateName.LeftSplit, forge.card.CardStateName.RightSplit,
            forge.card.CardStateName.Secondary, forge.card.CardStateName.PreparedSpell,
            forge.card.CardStateName.Flipped);

    /**
     * Spec 0230 -- the name of the whole printed card [card]'s face is a
     * part of (its Original state's: "Bonecrusher Giant" for Stomp, "Fire //
     * Ice" for Ice, Akki Lavarunner for Tok-Tok), or null when its face is
     * the whole card or not a part of one ({@link #HALVES}). Only ever asked
     * of a face-up card the viewer may identify: the whole card names
     * nothing its half does not.
     */
    static String wholeName(Card card) {
        if (card == null || card.isFaceDown() || !HALVES.contains(card.getCurrentStateName())
                || !card.hasState(forge.card.CardStateName.Original)) {
            return null;
        }
        String whole = card.getState(forge.card.CardStateName.Original).getName();
        return whole == null || whole.isEmpty() || whole.equals(card.getName()) ? null : whole;
    }

    /** Spec 0230 -- `whole` and `flipped` on [entry] for [card], when they apply. */
    static void halfOf(JsonObject entry, Card card) {
        String whole = wholeName(card);
        if (whole != null) {
            entry.addProperty("whole", whole);
        }
        if (!card.isFaceDown() && card.getCurrentStateName() == forge.card.CardStateName.Flipped) {
            entry.addProperty("flipped", true);
        }
    }

    /**
     * Spec 0205 (Gate 9 B5-D3) -- a face-up card's name. A Room with both
     * doors locked wears Forge's EmptyRoom state, whose name is EMPTY
     * (CardUtil#getEmptyRoomCharacteristic) though the card is face up
     * (`faceDown` false); it is the Room's own name, "Bottomless Pool //
     * Locker Room", never "Face-down" -- an empty name never means face
     * down (the P6-I / §6.44 trap). Face-down cards are named by
     * {@link #nameFor}, never by this.
     */
    public static String cardName(Card card) {
        if (card.getCurrentStateName() == forge.card.CardStateName.EmptyRoom) {
            String room = card.getState(forge.card.CardStateName.Original).getName();
            if (room != null && !room.isEmpty()) {
                return room;
            }
        }
        return card.getName();
    }

    /**
     * Spec 0205 -- the same for a face-up card's view (a reveal, a move):
     * a locked Room's two door names, as Forge's own card panel draws it.
     */
    public static String cardName(CardView view) {
        if (view.getCurrentState() != null
                && view.getCurrentState().getState() == forge.card.CardStateName.EmptyRoom) {
            CardView.CardStateView left = view.getLeftSplitState();
            CardView.CardStateView right = view.getRightSplitState();
            if (left != null && right != null && !left.getName().isEmpty() && !right.getName().isEmpty()) {
                return left.getName() + " // " + right.getName();
            }
        }
        return view.getName();
    }

    /**
     * Spec 0058, item 8 -- one card of a mutated pile by ITS OWN name. The
     * pile's permanent wears the top card's state (Forge's clone state), so
     * its current name is the top card's: the bottom Grizzly Bears read
     * "Gemrazer" (found by check-shapes.py). Its original state is its own.
     */
    public static String ownName(Card part, PlayerView viewer) {
        if (part.isFaceDown()) {
            return nameFor(part, viewer);
        }
        forge.game.card.CardState own = part.getOriginalState(part.getCurrentStateName());
        if (own == null) {
            own = part.getState(forge.card.CardStateName.Original);
        }
        String name = own == null ? null : own.getName();
        return name == null || name.isEmpty() ? nameFor(part, viewer) : name;
    }

    /** The order a land's pill lists its mana in. */
    private static final java.util.List<String> MANA_ORDER = java.util.List.of("W", "U", "B", "R", "G", "C");

    /**
     * Spec 0046 -- the mana a card's own mana abilities make, as symbols in
     * WUBRG order then C: a Plains {W}, Hallowed Fountain {W}{U}, Command
     * Tower what Forge says it makes. Read from the abilities it has NOW, so
     * Blood Moon's Fountain makes {R}. Nothing for a land with no mana
     * ability (a fetch land), and nothing for mana Forge only works out
     * when it is made ("Special" mana): not a guess.
     */
    static JsonArray manaMade(Card card) {
        java.util.Set<String> made = new java.util.HashSet<>();
        for (forge.game.spellability.SpellAbility ability : card.getManaAbilities()) {
            forge.game.spellability.AbilityManaPart part = ability.getManaPart();
            if (part == null || part.isSpecialMana()) {
                continue;
            }
            try {
                String produced = part.isAnyMana() ? "W U B R G" : part.mana(ability);
                for (String symbol : String.valueOf(produced).split("\\s+")) {
                    if (MANA_ORDER.contains(symbol)) {
                        made.add(symbol);
                    }
                }
            } catch (RuntimeException e) {
                // A mana ability Forge can only describe while it is being
                // activated: say nothing for it.
            }
        }
        JsonArray out = new JsonArray();
        MANA_ORDER.stream().filter(made::contains).forEach(out::add);
        return out;
    }

    /** A player's floating mana by colour, or null when the pool is empty. */
    private static JsonObject manaPool(Player player) {
        forge.game.mana.ManaPool pool = player.getManaPool();
        if (pool == null || pool.totalMana() == 0) {
            return null;
        }
        JsonObject out = new JsonObject();
        // ManaAtom's codes, which are the pool's keys: MagicColor.COLORLESS
        // is 0, not the pool's colourless (32), and asking for it found
        // nothing -- Sol Ring's spare {C} floated unseen (2026-10-22).
        byte[] colours = forge.card.mana.ManaAtom.MANATYPES;
        String[] letters = {"W", "U", "B", "R", "G", "C"};
        for (int i = 0; i < colours.length; i++) {
            int n = pool.getAmountOfColor(colours[i]);
            if (n > 0) {
                out.addProperty(letters[i], n);
            }
        }
        return out;
    }

    /**
     * Spec 0082 -- one copy on its way onto the stack, as a stack entry would
     * say it: id "copying:N" (its spell ability's id; its stack entry's id is
     * Forge's to give when it arrives), its card (`source`: a spell copy's
     * own card, an ability copy's host), `copy` and `copyOf` (the stack
     * entry it copies), the batch (`group`), its targets as they stand
     * (none while they are being chosen), and `aiming` while it is asked.
     */
    static JsonObject copyingEntry(Game game, forge.game.spellability.SpellAbility sa, Copies copies,
                                   PlayerView viewing, Map<Player, Integer> seatOf) {
        JsonObject entry = new JsonObject();
        entry.addProperty("id", "copying:" + sa.getId());
        Card source = sa.getHostCard();
        if (source != null) {
            entry.addProperty("source", "card:" + source.getId());
            entry.addProperty("name", nameFor(source, viewing));
            // Spec 0230 -- a card half's whole card, for its picture.
            if (!source.isFaceDown()) {
                halfOf(entry, source);
            }
            entry.addProperty("owner", seatOf.getOrDefault(source.getOwner(), 0));
            if (sa.isSpell()) {
                forge.card.mana.ManaCost printed = source.getManaCost();
                if (printed != null && !printed.isNoCost()) {
                    entry.addProperty("manaCost", printed.toString());
                }
                Player artOwner = copies.artOwner(game, source);
                if (artOwner != null) {
                    entry.addProperty("artOwner", seatOf.getOrDefault(artOwner, 0));
                }
                // Spec 0100 -- a copy carries the choices it copied.
                SpellChoices.mark(entry, game, sa, source.isFaceDown()
                        && !(source.getView().canBeShownTo(viewing) && source.getView().canFaceDownBeShownTo(viewing)));
            }
        }
        Player by = sa.getActivatingPlayer();
        entry.addProperty("controller", by == null ? 0 : seatOf.getOrDefault(by, 0));
        entry.addProperty("kind", sa.isSpell() ? "spell" : sa.isTrigger() ? "trigger" : "ability");
        String said = sa.getStackDescription();
        entry.addProperty("description", PlainWords.humanise(PlainWords.stackDescription(PlainWords.stackText(
                said == null || said.isBlank() ? String.valueOf(sa) : said),
                sa.getHostCard() == null ? null : sa.getHostCard().getName())));
        entry.addProperty("copy", true);
        forge.game.spellability.SpellAbilityStackInstance of = Copies.originalEntry(game, sa);
        if (of != null) {
            entry.addProperty("copyOf", "stack:" + of.getId());
        }
        String group = copies.groupOf(sa);
        if (group != null) {
            entry.addProperty("group", group);
        }
        entry.add("targets", targetsOf(game, sa, seatOf));
        if (copies.isAiming(sa)) {
            entry.addProperty("aiming", true);
        }
        return entry;
    }

    /** Everything a spell or ability targets, through its sub-abilities:
     *  {object: "card:N"}, {object: "stack:N"} or {player: seat}. */
    static JsonArray targetsOf(Game game, forge.game.spellability.SpellAbility sa,
                               Map<Player, Integer> seatOf) {
        JsonArray out = new JsonArray();
        java.util.Set<String> seen = new java.util.HashSet<>();
        for (forge.game.spellability.SpellAbility part = sa; part != null; part = part.getSubAbility()) {
            forge.game.spellability.TargetChoices chosen = part.getTargets();
            if (chosen == null) {
                continue;
            }
            // Spec 0100, item 4 -- the share of divided damage the caster
            // chose for each target (Arc Lightning's 2 and 1): Forge's own
            // TargetChoices#getDividedValue, only where the caster divides
            // it (DividedAsYouChoose; Fireball's even split has none).
            boolean divided = part.isDividedAsYouChoose();
            for (Card card : chosen.getTargetCards()) {
                // "Counter target spell" targets the CARD on the stack
                // (Forge's own model): name the stack entry it is, or the
                // line would point at a card id no board can find. Found
                // by check-board-data.py (Counterspell on a Bolt).
                forge.game.spellability.SpellAbilityStackInstance onStack = card.isInZone(ZoneType.Stack)
                        ? stackEntryOf(game, card) : null;
                JsonObject t = add(out, seen, "object", onStack != null ? "stack:" + onStack.getId() : "card:" + card.getId());
                amount(t, divided ? chosen.getDividedValue(card) : null);
            }
            for (Player player : chosen.getTargetPlayers()) {
                JsonObject t = new JsonObject();
                int seat = seatOf.getOrDefault(player, 0);
                if (seen.add("player:" + seat)) {
                    t.addProperty("player", seat);
                    amount(t, divided ? chosen.getDividedValue(player) : null);
                    out.add(t);
                }
            }
            for (forge.game.spellability.SpellAbility spell : chosen.getTargetSpells()) {
                forge.game.spellability.SpellAbilityStackInstance target =
                        game.getStack().getInstanceMatchingSpellAbilityID(spell);
                if (target != null) {
                    add(out, seen, "object", "stack:" + target.getId());
                }
            }
        }
        return out;
    }

    /** The stack entry a card on the stack is the source of (a spell). */
    private static forge.game.spellability.SpellAbilityStackInstance stackEntryOf(Game game, Card card) {
        for (forge.game.spellability.SpellAbilityStackInstance instance : game.getStack()) {
            if (instance.isSpell() && instance.getSourceCard() == card) {
                return instance;
            }
        }
        return null;
    }

    /** Adds one target, once; the new entry, or null when it was already there (it keeps its first amount). */
    private static JsonObject add(JsonArray out, java.util.Set<String> seen, String key, String id) {
        if (seen.add(id)) {
            JsonObject t = new JsonObject();
            t.addProperty(key, id);
            out.add(t);
            return t;
        }
        return null;
    }

    /** Spec 0100, item 4 -- a target's share of divided damage, when there is one. */
    private static void amount(JsonObject target, Integer amount) {
        if (target != null && amount != null) {
            target.addProperty("amount", amount);
        }
    }

    /** Forge's combat, or null outside one. */
    private static JsonObject combatOf(Game game, Map<Player, Integer> seatOf) {
        forge.game.combat.Combat combat = game.getCombat();
        if (combat == null || combat.getAttackers().isEmpty()) {
            return null;
        }
        JsonArray attackers = new JsonArray();
        JsonArray blocks = new JsonArray();
        for (Card attacker : combat.getAttackers()) {
            JsonObject a = new JsonObject();
            a.addProperty("id", "card:" + attacker.getId());
            forge.game.GameEntity defender = combat.getDefenderByAttacker(attacker);
            JsonObject target = new JsonObject();
            if (defender instanceof Player player) {
                target.addProperty("player", seatOf.getOrDefault(player, 0));
            } else if (defender instanceof Card card) {
                target.addProperty("object", "card:" + card.getId());
            }
            a.add("target", target);
            attackers.add(a);
            for (Card blocker : combat.getBlockers(attacker)) {
                JsonObject b = new JsonObject();
                b.addProperty("blocker", "card:" + blocker.getId());
                b.addProperty("attacker", "card:" + attacker.getId());
                blocks.add(b);
            }
        }
        JsonObject out = new JsonObject();
        out.add("attackers", attackers);
        out.add("blocks", blocks);
        return out;
    }

    private static final String DOUBLED_FROM = "Protection from from ";

    /**
     * Spec 0047 -- may ANYBODY see this card: Forge says EVERY player may
     * (both questions, HID-002), so it is on the table for all. Forge
     * answers "no" for a viewer of nobody, so the public view asks it per
     * player: a hand card (its owner only) and a face-down creature (its
     * controller only) stay hidden.
     */
    /** Forge's two questions (HID-002) of [card] for [viewer]. */
    public static boolean maySee(Card card, PlayerView viewer) {
        CardView view = card.getView();
        return view.canBeShownTo(viewer) && view.canFaceDownBeShownTo(viewer);
    }

    public static boolean publicly(CardView view, java.util.Set<Player> players) {
        if (players.isEmpty()) {
            return false;
        }
        for (Player each : players) {
            PlayerView who = each.getView();
            if (!(view.canBeShownTo(who) && view.canFaceDownBeShownTo(who))) {
                return false;
            }
        }
        return true;
    }

    /**
     * Specs 0103 (item 5) and 0252 -- what [player] did this turn, Forge's own
     * counts. How many cards were drawn, never which.
     */
    static JsonObject thisTurn(Player player) {
        JsonObject out = new JsonObject();
        out.addProperty("spells", player.getSpellsCastThisTurn());
        out.addProperty("drawn", player.getNumDrawnThisTurn());
        out.addProperty("landPlayed", player.getLandsPlayedThisTurn() > 0);
        out.addProperty("lifeGained", player.getLifeGainedThisTurn());
        out.addProperty("lifeLost", player.getLifeLostThisTurn());
        out.addProperty("attacked", !player.getCreaturesAttackedThisTurn().isEmpty());
        out.addProperty("leftBattlefield", player.hasRevolt());
        out.addProperty("crime", player.getCommittedCrimeThisTurn() > 0);
        return out;
    }

    /** A card as [viewer] may know it -- a question's "looking at" cards (spec 0001 D3). */
    public static JsonObject describeFor(Card card, PlayerView viewer, Map<Player, Integer> seatOf) {
        return describe(card, viewer, seatOf);
    }

    /**
     * Spec 0103, item 4 -- a card its owner put on top of its own library in
     * an order it chose (KnownTops): described as shown to that owner.
     */
    public static JsonObject describeShown(Card card, PlayerView owner, Map<Player, Integer> seatOf) {
        return describe(card, owner, seatOf, true);
    }

    public static JsonObject describe(Card card, PlayerView viewer, Map<Player, Integer> seatOf) {
        return describe(card, viewer, seatOf, false);
    }

    /**
     * Spec 0111 -- the soulbond partner's id ("card:N"), or null: Forge's
     * current pair, and only when both cards are on the battlefield and in
     * play (not phased out).
     */
    static String pairedWith(Card card) {
        Card partner = card.getPairedWith();
        if (partner == null || partner.getId() == card.getId()) {
            return null;
        }
        if (!onTable(card) || !onTable(partner)) {
            return null;
        }
        return "card:" + partner.getId();
    }

    private static boolean onTable(Card card) {
        Card now = card.getGame() == null ? null : card.getGame().getCardState(card, null);
        Card real = now == null ? card : now;
        return real.isInPlay() && !real.isPhasedOut();
    }

    /**
     * One card, as this viewer may see it.
     *
     * The two checks of §6.44, in order, and the name read only
     * if both pass. Everything else about the card — that it
     * exists, who controls it, whether it is tapped — is public
     * on the battlefield and is sent regardless, because hiding
     * it would misrepresent the board rather than protect
     * anything.
     *
     * {@code shown}: Forge revealed this card to this viewer (spec 0045),
     * so it is known to them wherever it now lies, unless it now lies
     * face down.
     */
    private static JsonObject describe(Card card, PlayerView viewer, Map<Player, Integer> seatOf, boolean shown) {
        CardView view = card.getView();
        JsonObject entry = new JsonObject();

        // §6.46, §6.47 — the SAME id a decision candidate uses, so
        // the browser never has to match things up by name.
        entry.addProperty("id", "card:" + card.getId());
        entry.addProperty("seat", seatOf.getOrDefault(card.getController(), 0));
        // Whose card it IS, which `seat` is not once control changes: a
        // creature taken with Control Magic sits on the thief's side but
        // came out of its owner's deck, and its picture is in that deck.
        // Public, as ownership of a card on the table always is.
        entry.addProperty("owner", seatOf.getOrDefault(card.getOwner(), 0));
        // §7.61 B11 -- when it arrived where it is, Forge's own game
        // timestamp: a row keeps arrival order (§7.52a L6).
        entry.addProperty("enteredAt", card.getGameTimestamp());
        // §7.61 B12 -- identical tokens pile (§7.52a L5).
        if (card.isToken()) {
            entry.addProperty("token", true);
        }
        entry.addProperty("tapped", view.isTapped());
        entry.addProperty("faceDown", view.isFaceDown());
        // Spec 0080 -- public facts about a permanent, whatever it is:
        // phased out (Forge's own flag), its regeneration shields waiting
        // (Card#getShieldCount: made by a Regenerate ability, used by a
        // destroy, gone at cleanup), and indestructible (the keyword Forge
        // applies now). Only on the battlefield.
        if (card.isInPlay() || card.isPhasedOut()) {
            if (card.isPhasedOut()) {
                entry.addProperty("phasedOut", true);
            }
            if (card.getShieldCount() > 0) {
                entry.addProperty("shields", card.getShieldCount());
            }
            if (card.hasKeyword(forge.game.keyword.Keyword.INDESTRUCTIBLE)) {
                entry.addProperty("indestructible", true);
            }
            // Spec 0101, row 7 -- "prevent the next N damage" waiting on it:
            // Forge's own total (GameEntityView#getPreventNextDamage, kept by
            // DamagePreventEffect and CardDamageTable). Public: announced.
            int preventNext = view.getPreventNextDamage();
            if (preventNext > 0) {
                entry.addProperty("preventNext", preventNext);
            }
        }
        // Spec 0111 -- a soulbond pair: the partner's snapshot id (PROTO-001),
        // from Forge's current pair (Card#getPairedWith), only while BOTH are
        // on the battlefield: a card that has left can keep its link for a
        // moment (GameAction keeps a real token's), and an id of a card
        // elsewhere would name a card this viewer's board need not show.
        // Public: a pair is made by a trigger everyone saw, and both cards
        // are on the table; the same for both seats and a spectator, face
        // down or not (an id is not an identity; the page names it as the
        // viewer may know it).
        String partner = pairedWith(card);
        if (partner != null) {
            entry.addProperty("pairedWith", partner);
        }

        boolean maySee = viewer == null
                ? publicly(view, seatOf.keySet())
                : (shown && !view.isFaceDown())
                        || (view.canBeShownTo(viewer) && view.canFaceDownBeShownTo(viewer));
        entry.addProperty("known", maySee);

        if (!maySee) {
            // No identity of ANY kind. Not sent and then hidden
            // (§6.42) — never serialised at all. That includes
            // the things a board would like to draw: a
            // face-down creature's real power and toughness are
            // as hidden as its name, and sending them would let
            // anybody work out what it is.
            entry.addProperty("name", "Face-down");
            // Owner decision 2026-10-20: a face-down CREATURE is shown
            // as what the rules make public -- a nameless 2/2 creature,
            // with whatever has visibly happened to it (pumps, damage,
            // counters, combat). Forge's CURRENT state of a face-down
            // card is exactly that face-down state, so nothing of the
            // real card is read here: no name, printing, keywords or
            // faces, and no real power or toughness.
            CardView.CardStateView down = view.getCurrentState();
            if (view.isFaceDown() && down != null && down.isCreature()) {
                entry.addProperty("kind", "creature");
                entry.addProperty("types", String.valueOf(down.getType()));
                entry.addProperty("power", down.getPower());
                entry.addProperty("toughness", down.getToughness());
                entry.addProperty("damage", view.getDamage());
                diesByPower(entry, card, down.getPower(), down.getToughness());
                entry.addProperty("sick", view.isSick());
                entry.addProperty("attacking", view.isAttacking());
                entry.addProperty("blocking", view.isBlocking());
                JsonArray counters = new JsonArray();
                card.getCounters().entrySet().forEach(counter -> {
                    JsonObject kind = new JsonObject();
                    kind.addProperty("name", String.valueOf(counter.getElement()));
                    kind.addProperty("count", counter.getCount());
                    counters.add(kind);
                });
                if (counters.size() > 0) {
                    entry.add("counters", counters);
                }
                // Spec 0186 -- what the rules make public of a face-down
                // permanent: the keywords of its face-down state and what
                // effects gave it (a disguised card's ward {2}, a pump's
                // trample), and its public states. Forge's current state IS
                // the face-down one, so nothing of the real card is read.
                JsonArray downKeywords = new JsonArray();
                if (card.isInPlay()) {
                    for (forge.game.keyword.KeywordInterface keyword : card.getUnhiddenKeywords()) {
                        String title = Marks.title(keyword);
                        if (title != null) {
                            downKeywords.add(title);
                        }
                    }
                }
                if (downKeywords.size() > 0) {
                    entry.add("keywords", downKeywords);
                }
            } else {
                entry.addProperty("kind", "unknown");
            }
            JsonObject downStates = States.of(card, seatOf, false);
            if (downStates != null) {
                entry.add("states", downStates);
            }
            return entry;
        }

        CardView.CardStateView state = view.getCurrentState();
        // Spec 0205: a locked Room by its own name (only face-up cards reach here).
        String name = view.isFaceDown() ? state.getName() : cardName(card);
        // §6.44's second measured failure: a face-down card's
        // name comes back EMPTY, and code that treated an empty
        // name as "hidden" blanked cards for their OWN
        // controller 650 times. The visibility answer above
        // decides; the name is only read afterwards.
        //
        // P6-I, measured with a real morph: the CURRENT state of a
        // face-down card is the nameless 2/2, so its controller was
        // shown "Face-down" for its own Willbender. Someone allowed
        // to know (above) is told what it is; `faceDown` says how it
        // is lying, and power and toughness stay the 2/2's.
        if (view.isFaceDown()) {
            String real = card.getState(forge.card.CardStateName.Original).getName();
            if (real != null && !real.isEmpty()) {
                name = real;
            }
        }
        entry.addProperty("name", name == null || name.isEmpty() ? "Face-down" : name);
        // Spec 0230 (Phase 12 Decision 100) -- a card half or a flipped card:
        // the whole card's name, which its picture is filed under, and
        // `flipped` for a flipped Kamigawa card (its own card upside down).
        if (!view.isFaceDown()) {
            halfOf(entry, card);
        }
        // Spec 0218 (Phase 12 Decision 92, Q5 A) -- the name a name sticker
        // changed: the close-up's "Printed name", and the server finds the
        // card's picture by it. Only for a card this viewer may identify.
        String printedName = view.isFaceDown() ? null : Stickers.printedName(card);
        if (printedName != null) {
            entry.addProperty("printedName", printedName);
        }

        // P6-BD, §6.33 — the PRINTING Forge built this card from: the
        // set and collector number the import resolved, carried as
        // Forge holds it ("M10/242"). Identity, like the name, so only
        // for a card this viewer may identify (above). A token is not
        // left out: one made from Forge's token database carries its
        // PaperToken (TokenInfo.getProtoType -> CardFactory.getCard),
        // so it gets the token edition's code and collector number;
        // only a card with no edition gets none.
        forge.item.IPaperCard paper = card.getPaperCard();
        if (paper != null && paper.getEdition() != null && !paper.getEdition().isEmpty()) {
            entry.addProperty("printing", paper.getEdition() + "/" + paper.getCollectorNumber());
        }

        // §6.79, P6-BF — WHICH face is up, and which faces the card
        // has, for a card with more than one: a transforming card, a
        // split card, an adventurer, a Room. Forge's own state names
        // (Original, Backside, LeftSplit, Secondary...), so the
        // browser never works out a face from printed text, and
        // nothing about one object implies one picture. Only ever
        // reached for a card this viewer may identify (above); the
        // face-down state is not a face anybody is shown.
        java.util.List<String> faces = new java.util.ArrayList<>();
        for (forge.card.CardStateName each : card.getStates()) {
            if (each == forge.card.CardStateName.FaceDown) {
                continue;
            }
            String faceName = card.getState(each).getName();
            if (faceName != null && !faceName.isEmpty() && !faces.contains(faceName)) {
                faces.add(faceName);
            }
        }
        if (faces.size() > 1) {
            entry.addProperty("face", String.valueOf(state.getState()));
            JsonArray named = new JsonArray();
            faces.forEach(named::add);
            entry.add("faces", named);
            // Spec 0083 (15 A) -- a Room on the battlefield: its doors still
            // locked, by name (Forge's own list), so the page draws a closed
            // door on that half and opens only that one as it unlocks.
            // Public, as the Room itself is.
            if (card.isRoom() && card.isInZone(ZoneType.Battlefield)) {
                JsonArray locked = new JsonArray();
                card.getLockedRoomNames().forEach(locked::add);
                if (locked.size() > 0) {
                    entry.add("locked", locked);
                }
            }
        }

        // What SORT of thing it is, so a board can group lands
        // away from creatures instead of showing one long row.
        entry.addProperty("kind", kindOf(state));
        entry.addProperty("types", String.valueOf(state.getType()));
        // The printed mana cost of the face that is up, Forge's notation
        // ("{1}{R}"), for a card this viewer may identify (owner
        // 2026-10-21: costs on cards in hand, on the stack, close up).
        // A land has none.
        forge.card.mana.ManaCost printed = state.getManaCost();
        if (printed != null && !printed.isNoCost()) {
            entry.addProperty("manaCost", printed.toString());
        }
        // Spec 0220 (Phase 12 Decision 95 S4 A) -- its rules text NOW, as
        // Forge's own client shows it (rulesText), for a card this viewer may
        // identify (above). The server keeps it only on a card it puts no
        // picture on (MatchArt `wearing` drops it), so the page is sent the
        // words only where the picture would have shown them.
        String rules = rulesText(view, state, name);
        if (rules != null) {
            entry.addProperty("rulesText", rules);
        }

        if (state.isCreature()) {
            entry.addProperty("power", state.getPower());
            entry.addProperty("toughness", state.getToughness());
            // Phase 9 W-19 -- before counters and effects, for the
            // close-up's "printed 2/3, now 4/5".
            entry.addProperty("basePower", card.getBasePower());
            entry.addProperty("baseToughness", card.getBaseToughness());
            entry.addProperty("damage", view.getDamage());
            diesByPower(entry, card, state.getPower(), state.getToughness());
            // A creature that cannot attack yet looks identical
            // to one that can, and the difference decides turns.
            entry.addProperty("sick", view.isSick());
            // Spec 0178 (Decision 49 D1) -- haste is shown only on the
            // turn it matters: it came under its controller's control this
            // turn and haste lets it attack anyway. Sent only then.
            if (Marks.hasteMatters(card.isInPlay(), view.isFirstTurnControlled(), view.isSick())) {
                entry.addProperty("hasty", true);
            }
            entry.addProperty("attacking", view.isAttacking());
            entry.addProperty("blocking", view.isBlocking());
        }

        // §6.85, P6-AL — the keywords it has NOW, from Forge, after
        // every continuous effect: Humility takes Serra Angel's flying
        // away, an equipment gives one. The board shows these rather
        // than reading printed text, which is wrong exactly when it
        // matters (§6.83). Forge's own titles ("Flying", "Protection
        // from red").
        JsonArray keywords = new JsonArray();
        for (forge.game.keyword.KeywordInterface keyword : card.getUnhiddenKeywords()) {
            String title = keyword.getTitle();
            // A printed "Protection from black" is titled "Protection from
            // from black" by Forge (KeywordWithType keeps the card's own
            // "from", Protection.getTitle adds another) -- found by Phase
            // 8's Mind Bend game. Words only: the rules read the keyword.
            if (title != null && title.startsWith(DOUBLED_FROM)) {
                title = "Protection from " + title.substring(DOUBLED_FROM.length());
            }
            if (title != null && !title.isBlank()) {
                keywords.add(title);
            }
        }
        if (keywords.size() > 0) {
            entry.add("keywords", keywords);
        }
        // Spec 0085 (2 B) -- on the battlefield: the keywords it has that its
        // face does not print (`gained`, Forge's titles, as above), a "can't
        // be blocked" it was given (`unblockable`), and, on a creature, that it
        // has lost all its abilities (`lostAbilities`: Humility). Public, as
        // the permanent is; only for a card this viewer may identify.
        if (card.isInPlay()) {
            JsonArray gained = Marks.gained(card);
            if (gained.size() > 0) {
                entry.add("gained", gained);
            }
            // Spec 0182 (Decision 50 D3) -- which card gives it which of
            // them, and which power and toughness: Forge's own records
            // (never guessed); a source in a hand or a library is not named.
            // A card field, so the per-card update (P11-D4) sends it only
            // when it changes.
            JsonArray givenBy = Marks.givenBy(card);
            if (givenBy.size() > 0) {
                entry.add("givenBy", givenBy);
            }
            if (Marks.unblockable(card)) {
                entry.addProperty("unblockable", true);
            }
            if (state.isCreature() && Marks.lostAll(card)) {
                entry.addProperty("lostAbilities", true);
            }
            // Spec 0186 -- its states the page draws as state sigils (States).
            JsonObject states = States.of(card, seatOf, true);
            if (states != null) {
                entry.add("states", states);
            }
        }

        JsonArray counters = new JsonArray();
        card.getCounters().entrySet().forEach(counter -> {
            JsonObject kind = new JsonObject();
            kind.addProperty("name", String.valueOf(counter.getElement()));
            kind.addProperty("count", counter.getCount());
            counters.add(kind);
        });
        if (counters.size() > 0) {
            entry.add("counters", counters);
        }

        // Spec 0079, item 1 -- a copy (Clone, a token copy) says so, and
        // which card it copied (`copyOf`, its id: stripped by HiddenIds if
        // that card is now somewhere this viewer cannot see), and whose
        // deck has the copied card's picture (`artOwner`, when not its own
        // owner's). Public: a copy's copiable values are on the table.
        if (Copies.isCopy(card)) {
            entry.addProperty("copy", true);
            Card original = Copies.of(card.getGame()).originalOf(card.getGame(), card);
            if (original != null && original.getId() != card.getId()) {
                entry.addProperty("copyOf", "card:" + original.getId());
            }
            Player artOwner = Copies.of(card.getGame()).artOwner(card.getGame(), card);
            if (artOwner != null) {
                entry.addProperty("artOwner", seatOf.getOrDefault(artOwner, 0));
            }
        }

        // Public, and the Ring's abilities belong to this creature
        // alone (legendary, can't be blocked by greater power...).
        if (card.isRingBearer()) {
            entry.addProperty("ringBearer", true);
        }

        // Phase 8 Amendment 1, Un-sets (public): the sector a creature is
        // in (space sculptor) and the sprocket a Contraption is on.
        if (card.getSector() != null) {
            entry.addProperty("sector", card.getSector());
        }
        if (card.isContraption() && card.getSprocket() >= 1 && card.getSprocket() <= 3) {
            entry.addProperty("sprocket", card.getSprocket());
        }

        // Auras and equipment are drawn WITH what they modify,
        // which is the only arrangement that reads correctly: an
        // equipment in its own row tells you nothing about which
        // creature is now a 5/5.
        CardView attachedTo = view.getAttachedTo();
        if (attachedTo != null) {
            entry.addProperty("attachedTo", "card:" + attachedTo.getId());
        }
        // Spec 0100, item 6 -- an Aura on a PLAYER (a Curse): the seat it
        // enchants. Public: it is on the battlefield, attached in view.
        if (card.getEntityAttachedTo() instanceof Player enchanted) {
            entry.addProperty("attachedToPlayer", seatOf.getOrDefault(enchanted, 0));
        }

        // Spec 0058, item 8 -- the cards of a mutated creature, top first
        // (Forge's getMergedCards order). Public: a mutated pile's cards are
        // face up on the table. Only reached for a card this viewer may
        // identify (above). Each carries what a picture is found by.
        if (card.hasMergedCard() && card.getMergedCards().size() > 1) {
            JsonArray merged = new JsonArray();
            for (Card part : card.getMergedCards()) {
                JsonObject one = new JsonObject();
                one.addProperty("id", "card:" + part.getId());
                one.addProperty("name", ownName(part, viewer));
                one.addProperty("known", true);
                one.addProperty("seat", seatOf.getOrDefault(part.getController(), 0));
                one.addProperty("owner", seatOf.getOrDefault(part.getOwner(), 0));
                forge.item.IPaperCard partPaper = part.getPaperCard();
                if (partPaper != null && partPaper.getEdition() != null && !partPaper.getEdition().isEmpty()) {
                    one.addProperty("printing", partPaper.getEdition() + "/" + partPaper.getCollectorNumber());
                }
                if (part.isToken()) {
                    one.addProperty("token", true);
                }
                merged.add(one);
            }
            entry.add("merged", merged);
        }
        return entry;
    }

    /**
     * One word for how to draw it.
     *
     * Read off Forge's type line rather than guessed from the
     * name — the old project's client decided land-ness from
     * basic-land names and put every nonbasic in the wrong row.
     */
    private static String kindOf(CardView.CardStateView state) {
        if (state.isCreature()) {
            return "creature";
        }
        if (state.isLand()) {
            return "land";
        }
        return "other";
    }

    /**
     * Spec 0215 -- a real card in the command zone with the companion keyword:
     * the companion the engine moved there at the game's start (it puts no
     * other companion there). Never one of the engine's own effect pieces.
     */
    public static boolean isCompanion(Card card) {
        return card != null && !card.isImmutable()
                && !card.getKeywords(forge.game.keyword.Keyword.COMPANION).isEmpty();
    }

    /**
     * Phase 9 W-21 (Amendment 18) -- what a command-zone piece does, in
     * Forge's own words, so the status tray's list can say it: an
     * emblem's abilities (Forge's card text, as its own clients show
     * it), or a dungeon's rooms -- each room's words and the rooms it
     * leads to, with the one the venture marker is in marked. Nothing is
     * typed here per card: a new set's emblem reads right without a
     * change. The Ring says nothing here; its four abilities are the
     * rules' (701.54c) and the page has them.
     */
    static JsonObject commandWords(Card card, String currentRoom) {
        JsonObject words = new JsonObject();
        words.addProperty("name", card.getName());
        if (card.getType().isDungeon()) {
            JsonArray rooms = new JsonArray();
            for (forge.game.trigger.Trigger trigger : card.getTriggers()) {
                forge.game.spellability.SpellAbility room = trigger.getOverridingAbility();
                if (room == null || !room.hasParam("RoomName")) {
                    continue;
                }
                JsonObject entry = new JsonObject();
                entry.addProperty("name", room.getParam("RoomName"));
                entry.addProperty("says", plain(room.getDescription()));
                JsonArray next = new JsonArray();
                if (room.hasParam("NextRoomName")) {
                    for (String name : room.getParam("NextRoomName").split(",")) {
                        next.add(name.trim());
                    }
                }
                entry.add("next", next);
                if (room.getParam("RoomName").equals(currentRoom)) {
                    entry.addProperty("here", true);
                }
                rooms.add(entry);
            }
            words.add("rooms", rooms);
        } else if (card != card.getController().getTheRing()) {
            words.addProperty("says", plain(card.getAbilityText()));
        }
        return words;
    }

    /**
     * Spec 0220 (Decision 95 S4 A) -- a face-up card's rules text now: the
     * face that is up's own text (CardStateView#getRulesText, the "Text$" a
     * few cards carry) and its abilities as Forge's own client shows them
     * (CardStateView#getAbilityText, kept by Forge on every change: given
     * keywords, a text change, Humility), without markup and with
     * "CARDNAME" as its name. Null for a face-down card (its back is all
     * anyone sees on the table; never the real card's words, HID-001) and
     * for a card with no text (a vanilla creature, a basic land's mana is
     * its type's).
     */
    public static String rulesText(CardView view, CardView.CardStateView state, String name) {
        if (view == null || state == null || view.isFaceDown()) {
            return null;
        }
        StringBuilder text = new StringBuilder();
        String own = state.getRulesText();
        if (own != null && !own.isBlank()) {
            text.append(own).append('\n');
        }
        String abilities = state.getAbilityText();
        if (abilities != null) {
            text.append(abilities);
        }
        String plainText = PlainWords.named(plain(text.toString()), name);
        return plainText == null || plainText.isEmpty() ? null : plainText;
    }

    /**
     * Forge's card text without its markup (the grey reminder tags), and no
     * blank lines. Also (CI 50076178219, the first full run after spec 0220:
     * check-wording found 1115 hits in these words) without what Forge's
     * text holds that no card prints: a "[Developer's note: ...]" some
     * scripts carry as their Text$ (Mountain Mover, Goblin Polka Band), the
     * double spaces and line-end spaces Forge leaves where it joins a
     * card's parts ("Exchange your hand and graveyard.  Exile Harness
     * Infinity.", "Forecast —  {0}"), and the English Forge's cost text
     * gets wrong as it builds it ("Untap two tapped creaturess",
     * PlainWords#brokenEnglish, as every other cost the worker says).
     */
    static String plain(String text) {
        if (text == null) {
            return "";
        }
        // CARDNAME is already the card's name in Forge's text.
        String words = text.replaceAll("<[^>]+>", "")
                .replace("\r\n", "\n")
                .replaceAll("\\[Developer's note:[^\\]]*\\]", "")
                .replaceAll("[ \\t\\u00a0]{2,}", " ")
                .replaceAll(" *\n *", "\n")
                .replaceAll("\n{2,}", "\n")
                .trim();
        return PlainWords.brokenEnglish(words);
    }

    /**
     * Spec 0243 (Phase 12 Decision 106, S8 D) -- a creature whose lethal damage
     * the game counts from its power (Zilortha, Strength Incarnate) and whose
     * power and toughness differ: the damage it dies at and, unless it can't be
     * destroyed, what is left to deal. Public, as her ability is. Deathtouch and
     * toughness 0 are no part of it (CR 704.5f, 704.5h).
     */
    static void diesByPower(JsonObject entry, Card card, int power, int toughness) {
        if (!card.isLethalDamageByPower() || power == toughness) {
            return;
        }
        JsonObject dies = new JsonObject();
        dies.addProperty("at", Math.max(0, card.getLethal()));
        if (!card.hasKeyword(forge.game.keyword.Keyword.INDESTRUCTIBLE)) {
            // At least 1: no damage at all destroys nothing (CR 704.5g).
            dies.addProperty("left", Math.max(1, card.getLethal() - card.getDamage()));
        }
        entry.add("dies", dies);
    }
}
