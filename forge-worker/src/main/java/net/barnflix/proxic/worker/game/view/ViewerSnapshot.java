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

import net.barnflix.proxic.worker.game.hidden.SeenHands;
import net.barnflix.proxic.worker.game.report.Causes;
import net.barnflix.proxic.worker.game.report.Copies;
import net.barnflix.proxic.worker.game.report.EngineWords;
import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.report.StackLeft;
import net.barnflix.proxic.worker.game.run.GameHost;

import java.util.Map;

/**
 * What ONE player can see.
 *
 * Every snapshot is built for a specific authorised
 * viewer, and two players in the same game receive different
 * ones. This class is called once per seat, and the seat it is
 * called for is the only thing that decides what it contains.
 *
 * One rule shapes it (AGENTS HID-001): hidden information is
 * REMOVED HERE, not hidden in the browser. A client that receives
 * an opponent's hand and declines to draw it has already lost the
 * information — anybody can open a developer console.
 *
 * Never the simplified version everyone writes first
 * ("hand is hidden, battlefield is visible"). Forge's own
 * visibility is used instead, through the view layer its own
 * clients use.
 *
 * FACE-DOWN CARDS ARE THE DANGEROUS PART. Measured, both ways of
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
     *               because nothing may be identified by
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

    /** The same, with who has seen which hand card; null: nobody. */
    public static JsonObject of(
            Game game,
            Player viewer,
            Map<Player, Integer> seatOf,
            long revision,
            java.util.List<String> notices,
            int gameEpoch,
            Causes causes,
            SeenHands seen) {
        // A null viewer is the PUBLIC view, for spectators:
        // nobody's hand, no library, nothing face down, no notices.
        PlayerView viewing = viewer == null ? null : viewer.getView();
        // Changes made from here on are new to the record.
        if (causes != null) {
            causes.boardRead();
        }

        JsonObject snapshot = new JsonObject();
        snapshot.addProperty("stateRevision", revision);
        // Which game of the match this board belongs to.
        snapshot.addProperty("gameEpoch", gameEpoch);

        // What Forge told THIS viewer, most recent last.
        // Only this seat's own, because a notice can be private.
        // GameHost always passes none: the list stays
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
        // The owner's choice: the steps a replacement skipped this
        // turn (Eon Hub), with the card when it can be said; public, absent
        // when none, so a delta sends it only when it changes.
        JsonArray skipped = Lasting.skipped(game);
        if (skipped != null) {
            snapshot.add("skipped", skipped);
        }
        // Combat phases still waiting this turn, absent when none.
        int extraCombats = Lasting.extraCombats(game);
        if (extraCombats > 0) {
            snapshot.addProperty("extraCombats", extraCombats);
        }
        Player active = game.getPhaseHandler().getPlayerTurn();
        snapshot.addProperty("activeSeat", active == null ? 0 : seatOf.getOrDefault(active, 0));
        // Who may act now: the priority holder, Forge's own.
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
            // Out of a game the others play on, and why (Forge's name for it).
            // A game for 2 is over then, and says why at its end.
            if (game.getRegisteredPlayers().size() > 2 && player.hasLost()) {
                entry.addProperty("out", player.getOutcome().lossState.name());
            }
            // The card that made it lose (Pact of Negation), and whether by a cost not paid. Public.
            String lostTo = player.hasLost() ? player.getOutcome().loseConditionSpell : null;
            if (lostTo != null) {
                entry.addProperty("lostTo", lostTo);
                if (EngineWords.losesUnlessPaid(lostTo)) {
                    entry.addProperty("unpaid", true);
                }
            }
            // "this turn" counts, Forge's own: spells this
            // player cast, life it gained, and whether a permanent it controlled
            // left the battlefield (revolt). Public. No mana spent:
            // Forge keeps none per player. And the rest of the list.
            entry.add("thisTurn", CardFacts.thisTurn(player));
            // "prevent the next N damage" to this player (public).
            int preventNext = player.getView().getPreventNextDamage();
            if (preventNext > 0) {
                entry.addProperty("preventNext", preventNext);
            }
            // Another player controls this one now
            // (Mindslaver; Forge's Player#getControllingPlayer): that seat.
            // Public, as whose turn it is and who acts in it are.
            Player controller = player.getControllingPlayer();
            if (controller != null && controller != player) {
                entry.addProperty("controlledBy", seatOf.getOrDefault(controller, 0));
            }
        // Mana floating in the pool, by colour; absent when
        // the pool is empty. Public: mana in a pool is on the table.
        JsonObject pool = CardFacts.manaPool(player);
        if (pool != null) {
            entry.add("manaPool", pool);
            // Which card made each floating mana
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
            // How many times this player has mulliganed:
            // public, as in paper Magic (the owner's choice).
            entry.addProperty("mulligans", player.getStats().getMulliganCount());

            // Forge's PLAYER state beyond the zones,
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
            // The owner's choice: can't be targeted, can't lose,
            // life can't change: with the card the game links and how long.
            JsonArray states = PlayerStates.of(game, player, seatOf);
            if (states != null) {
                entry.add("states", states);
            }
            JsonArray command = new JsonArray();
            JsonArray commandWords = new JsonArray();
            // Each command-zone piece's id, one per `command`
            // entry, in order: a dungeon's room trigger and an emblem's
            // trigger rise from its map card or tile.
            JsonArray commandIds = new JsonArray();
            for (Card card : player.getCardsIn(ZoneType.Command)) {
                // Emblems, dungeons and real cards -- not Forge's own
                // EFFECT pieces, which are how it keeps "Blight Mamba's
                // Regeneration" or "The Monarch" (already a designation
                // above). Seen on the board as "command zone: Blight
                // Mamba (62)'s Regeneration", which no player put there.
                // The Ring is one of those pieces to Forge, but to the
                // rules it is an emblem the player has (701.54a), and
                // it is public (Call of the Ring).
                if (CardNames.effectPiece(card)) {
                    continue;
                }
                // The owner's choice: a chosen companion
                // waits as a small face-up card beside the plate (`companions`
                // below), never as a chip too.
                if (CardFacts.isCompanion(card)) {
                    continue;
                }
                // A commander has its own box (`commanders` below).
                if (card.isCommander()) {
                    continue;
                }
                // A dungeon with the room its venture marker is in:
                // "Undercity" alone does not say what the next venture
                // does (found by the White Plume Adventurer scenario,
                // check-tracked-state.py).
                String room = card.getType().isDungeon() ? card.getCurrentRoom() : null;
                command.add(room == null || room.isBlank() ? card.getName() : card.getName() + " (room: " + room + ")");
                commandWords.add(CardFacts.commandWords(card, room));
                commandIds.add("card:" + card.getId());
            }
            if (command.size() > 0) {
                entry.add("command", command);
                // What each one does, in the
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
            // The owner's choice: Rainbow Dash's score, public.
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
            // The owner's choice: the three sticker sheets the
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
        // Each emblem with the card that made it, so its
        // tile wears that planeswalker's picture (MatchArt names it). Public.
        JsonArray emblems = PlayerMarks.emblems(game, seatOf);
        if (emblems.size() > 0) {
            snapshot.add("emblems", emblems);
        }

        // Global state: day or night, once a daybound card has
        // made it one (Forge's null means neither yet).
        //
        // Forge's own isDay()/isNight(), NOT getDayTime(): its field is
        // TRUE FOR NIGHT, and reading it as "true = day" showed every
        // player day at night and night by day (found by the daybound
        // scenario, check-shapes.py).
        if (!game.isNeitherDayNorNight()) {
            snapshot.addProperty("dayTime", game.isDay() ? "day" : "night");
        }

        JsonArray battlefield = new JsonArray();
        // The exiled cards each permanent holds, as the
        // game links them (Marks.held): Banishing Light's, Fiend Hunter's,
        // an imprint, a Hideaway card. Ids only: each is in `exile`, named
        // there as this viewer may know it (a face-down one is a back).
        java.util.Map<Integer, JsonArray> holds = Marks.held(game);
        for (Player player : game.getRegisteredPlayers()) {
            // Phased-out permanents too (Forge's plain
            // getCardsIn leaves them out, and the page drew them exiled),
            // each flagged `phasedOut` by describe(). Public: they stay on
            // the battlefield, treated as though they don't exist.
            for (Card card : player.getCardsIn(ZoneType.Battlefield, false)) {
                JsonObject described = CardFacts.describe(card, viewing, seatOf);
                // Where its counters came from (public).
                JsonArray origins = causes == null || !described.has("counters")
                        ? null : causes.counterOrigins(card);
                if (origins != null) {
                    described.add("counterFrom", origins);
                }
                // The owner's choice: the parts of its power and
                // toughness, for the close-up's lines (Marks.pt): Forge's own
                // numbers; who made a resolved change only as Causes recorded
                // it. A card field: the per-card update sends it on change.
                if (card.isCreature() && described.has("power")) {
                    JsonObject parts = Marks.pt(card, causes);
                    if (parts.size() > 0) {
                        described.add("pt", parts);
                    }
                }
                // What a land makes, from its mana abilities
                // as they are now (public: the card is on the table).
                if ("land".equals(described.has("kind") ? described.get("kind").getAsString() : null)) {
                    JsonArray makes = CardFacts.manaMade(card);
                    if (makes.size() > 0) {
                        described.add("makes", makes);
                    }
                }
                // A creature that is prepared names its prepared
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
            hand.add(CardFacts.describe(card, viewing, seatOf));
        }
        // The eye on each of the viewer's own hand
        // cards another seat has seen, until it leaves the hand.
        int viewerSeat = viewer == null ? 0 : seatOf.getOrDefault(viewer, 0);
        if (seen != null && viewer != null) {
            seen.markOwnHand(hand, viewerSeat);
        }
        snapshot.add("hand", hand);

        // The owner's choice: the viewer's OWN
        // sideboard, for the Sideboard tile on their plate and its look
        // window. Forge decides who may see it (CardView#canBeShownTo: the
        // Sideboard zone is hidden from opponents, HID-002); another player's
        // sideboard, its count included, is never put on the wire (HID-001),
        // and a spectator sees none. Absent when the viewer has none.
        JsonArray sideboard = new JsonArray();
        for (Card card : viewer == null ? java.util.List.<Card>of() : viewer.getCardsIn(ZoneType.Sideboard)) {
            CardView view = card.getView();
            if (view.canBeShownTo(viewing) && view.canFaceDownBeShownTo(viewing)) {
                sideboard.add(CardFacts.describe(card, viewing, seatOf));
            }
        }
        if (sideboard.size() > 0) {
            snapshot.add("sideboard", sideboard);
        }

        // The owner's choice: each chosen companion,
        // waiting in its owner's command zone (the engine put it there,
        // Player#assignCompanion): public, as the rules have it (CR 702.139a,
        // it is revealed), so every viewer gets it, named as describe() names
        // any card; its {3} ability is in its owner's own options. Absent
        // when there is none.
        JsonArray companions = new JsonArray();
        for (Player player : game.getRegisteredPlayers()) {
            for (Card card : player.getCardsIn(ZoneType.Command)) {
                if (CardFacts.isCompanion(card)) {
                    companions.add(CardFacts.describe(card, viewing, seatOf));
                }
            }
        }
        if (companions.size() > 0) {
            snapshot.add("companions", companions);
        }
        JsonArray commanders = Commanders.of(game, viewer, seatOf);
        if (commanders.size() > 0) {
            snapshot.add("commanders", commanders);
        }

        // OTHER players' hand cards, only those Forge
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
            // The owner's choice: the cards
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
                    JsonObject entry = CardFacts.describe(card, viewing, seatOf);
                    if (sure.remove(card.getId()) != null) {
                        entry.addProperty("seen", true);
                    }
                    otherHands.add(entry);
                }
            }
            sure.values().forEach(otherHands::add);
        }
        snapshot.add("otherHands", otherHands);
        // The owner's choice: a hand this viewer looked at and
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

        // Which pile cards each player may still use (cast,
        // an ability, or suspended), from the game's own list; told to each
        // viewer as they may know it (PileUses: a card hidden from them is
        // in a fan only for a public reason, whatever it is).
        java.util.Map<Integer, java.util.List<PileUses.Use>> uses = PileUses.of(game, seatOf);
        JsonArray graveyard = new JsonArray();
        for (Player player : game.getRegisteredPlayers()) {
            for (Card card : player.getCardsIn(ZoneType.Graveyard)) {
                JsonObject entry = CardFacts.describe(card, viewing, seatOf);
                PileUses.mark(entry, card, uses.get(card.getId()));
                graveyard.add(entry);
            }
        }
        snapshot.add("graveyard", graveyard);

        // Exile is public, and it is where cards GO and WAIT: delve's
        // and Force of Will's payments, an Adventure creature to cast
        // later, a Karn-exiled card. It was missing from the snapshot,
        // so a player was never told. Same rule as every
        // zone: describe() names only what this viewer may identify, so
        // a face-down exiled card (foretell) stays "Face-down".
        JsonArray exile = new JsonArray();
        for (Player player : game.getRegisteredPlayers()) {
            for (Card card : player.getCardsIn(ZoneType.Exile)) {
                JsonObject entry = CardFacts.describe(card, viewing, seatOf);
                // Why it is here: the card that exiled it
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

        // The top card of each library this viewer may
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
            JsonObject entry = CardFacts.describe(top, viewing, seatOf);
            LibraryTops.mark(entry, top, everyone, seatOf);
            tops.add(entry);
        }
        if (tops.size() > 0) {
            snapshot.add("libraryTop", tops);
        }

        JsonArray stack = new JsonArray();
        game.getStack().forEach(instance -> {
            JsonObject entry = new JsonObject();
            // TYPED, and typed for a measured reason: a
            // stack instance's id counts from 1 independently of
            // Card.getId(), entirely inside the card range: a run
            // caught a stack instance whose id
            // equalled its own source card's.
            entry.addProperty("id", "stack:" + instance.getId());
            Card source = instance.getSourceCard();
            boolean hidden = source != null && source.isFaceDown()
                    && !(source.getView().canBeShownTo(viewing) && source.getView().canFaceDownBeShownTo(viewing));
            // Forge's own wording -- unless it is about a face-down card
            // this viewer may not identify: it starts with the card's name.
            // No script shorthand ("Card.Green") reaches a player.
            // Nor Forge's "(Targeting: [[...]])" note (PlainWords#stackText).
            // Never Forge's "Name (115)->" or "Name - Creature 2 / 1" (PlainWords#stackDescription).
            entry.addProperty("description", hidden ? "Face-down spell" : PlainWords.humanise(PlainWords.stackDescription(
                    PlainWords.stackText(EngineWords.copiesItself(EngineWords.promised(String.valueOf(instance), source), instance.getSpellAbility())), source == null ? null : source.getName())));
            // The stack as cards: what it is, whose it is, and
            // where it came from, the name as this viewer may know it.
            if (source != null) {
                if (!PlayerMarks.faceDownNow(source)) {
                    entry.addProperty("source", "card:" + source.getId());
                }
                entry.addProperty("name", CardNames.nameFor(source, viewing));
                // The owner's choice: a card half (Stomp, Ice,
                // a prepared spell) by the whole card's name, for its picture;
                // a flipped card's ability marked flipped. Only for a card this
                // viewer may identify (a face-down one is neither).
                if (!hidden) {
                    CardNames.halfOf(entry, source);
                }
                // The monarch's end-step draw and the
                // initiative's venture rise from the crown and the token.
                String designation = PlayerMarks.designation(source);
                if (designation != null) {
                    entry.addProperty("from", designation);
                }
                // The card's owner, whose deck its picture is in: a spell
                // cast from an opponent's library is the caster's spell
                // (`controller`) and still the opponent's card.
                entry.addProperty("owner", seatOf.getOrDefault(source.getOwner(), 0));
                // A copied spell (Fork's copy, a storm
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
                    // A copy of an ability (Strionic Resonator
                    // copying a trigger) is marked too, naming the entry it
                    // copies (Forge's CR 707.10b link).
                    entry.addProperty("copy", true);
                    forge.game.spellability.SpellAbilityStackInstance of =
                            Copies.originalEntry(game, instance.getSpellAbility());
                    if (of != null) {
                        entry.addProperty("copyOf", "stack:" + of.getId());
                    }
                } else if (instance.isSpell() && Copies.of(game).isCastCopy(source)) {
                    // A copy that was CAST (a prepared spell,
                    // "cast a copy"): a copy all the same, ending in motes.
                    entry.addProperty("copy", true);
                }
                // The batch a copy was made in, so its "xN"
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
                    // The owner's choice: its words, as any card's,
                    // shown only where its picture does not load.
                    String words = CardFacts.rulesText(source.getView(), source.getView().getCurrentState(), source.getName());
                    if (words != null) {
                        entry.addProperty("rulesText", words);
                    }
                    // What the spell is, as Forge's rules
                    // apply it: split second (the keyword Forge's own
                    // MagicStack#isSplitSecondOnStack reads) and "can't be
                    // countered" (Forge's Spell#isCounterableBy, the
                    // replacement check its counterspells make). Public: the
                    // card is face up on the stack.
                    if (StackLeft.counters(instance.getSpellAbility())) {
                        entry.addProperty("counters", true);
                    }
                    if (Polish.splitSecond(source)) {
                        entry.addProperty("splitSecond", true);
                    }
                    if (Polish.cantBeCountered(instance.getSpellAbility())) {
                        entry.addProperty("cantBeCountered", true);
                    }
                }
                // What its caster chose as they cast it (X, the
                // modes, the extra costs, an overload's reach). Public once
                // cast; never for a face-down spell this viewer may not know.
                if (instance.isSpell()) {
                    SpellChoices.mark(entry, game, instance.getSpellAbility(), hidden);
                }
            }
            Player by = instance.getActivatingPlayer();
            entry.addProperty("controller", by == null ? 0 : seatOf.getOrDefault(by, 0));
            entry.addProperty("kind", instance.isSpell() ? "spell" : instance.isTrigger() ? "trigger" : "ability");
            // A ward trigger: Forge's keyword origin on
            // the trigger (Keyword.WARD, CardFactoryUtil), never its words.
            if (instance.isTrigger() && Polish.isWard(instance.getSpellAbility())) {
                entry.addProperty("ward", true);
            }
            // What it targets, every part of it (Electrolyze's
            // second half has targets of its own).
            entry.add("targets", StackEntries.targetsOf(game, instance.getSpellAbility(), seatOf));
            // Why a trigger triggered, from what Forge
            // stored on it. Public: the trigger's cause is on the table.
            String why = causes == null || hidden ? null : causes.why(instance.getSpellAbility());
            if (why != null) {
                entry.addProperty("why", why);
            }
            stack.add(entry);
        });
        snapshot.add("stack", stack);

        // The spell being CAST: Forge puts the card on the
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
            // A copy put straight onto the stack (storm's, Fork's)
            // is never cast: Forge holds it in the stack zone while its
            // maker resolves, and it read as a spell being cast (a loose
            // Grapeshot in the middle; a card seeming to leave her hand).
            // It is in `copying` below instead.
            if (!onStack.contains(card.getId()) && !card.isCopiedSpell()) {
                casting.add(CardFacts.describe(card, viewing, seatOf));
            }
        }
        snapshot.add("casting", casting);

        // The copies on their way onto the stack: each while
        // it is asked "new target?" (`aiming`) and while Forge holds it
        // until its maker has resolved, in the order they will be on the
        // stack, top first. Shaped as stack entries. Public: a copy is put
        // on the stack in front of everyone, and its targets are announced.
        JsonArray copying = new JsonArray();
        Copies copies = Copies.of(game);
        for (forge.game.spellability.SpellAbility sa : copies.waiting(game)) {
            copying.add(StackEntries.copyingEntry(game, sa, copies, viewing, seatOf));
        }
        if (copying.size() > 0) {
            snapshot.add("copying", copying);
        }

        // The cards Forge last showed THIS viewer (Goblin
        // Ringleader's four), face up because Forge revealed them to
        // this seat, each with where it went once that is settled.
        if (causes != null && viewer != null) {
            JsonObject reveal = causes.revealFor(seatOf.getOrDefault(viewer, 0),
                    card -> CardFacts.describe(card, viewing, seatOf, true));
            if (reveal != null) {
                snapshot.add("reveal", reveal);
            }
            // Who did it and what they did, in this
            // reader's words, with only the cards this reader may know.
            JsonObject action = causes.actions().reportReader.reportFor(viewer,
                    card -> CardFacts.describe(card, viewing, seatOf, true),
                    who -> seatOf.getOrDefault(who, 0));
            if (action != null) {
                snapshot.add("action", action);
            }
        }
        // Permanents whose identical replacement effects
        // just applied (two Leylines of the Void): pulsed gold. Public: face
        // up on the battlefield, so every viewer, spectators too.
        JsonObject pulse = causes == null ? null : causes.pulseFor();
        if (pulse != null) {
            snapshot.add("pulse", pulse);
        }

        // Combat: who attacks what, who blocks whom. Public,
        // and Forge's own record of it, not inferred from the cards'
        // attacking/blocking flags.
        JsonObject fight = CombatFacts.combatOf(game, seatOf);
        if (fight != null) {
            snapshot.add("combat", fight);
        }

        return snapshot;
    }

    /** Forge's two questions (HID-002) of [card] for [viewer]. */
    public static boolean maySee(Card card, PlayerView viewer) {
        CardView view = card.getView();
        return view.canBeShownTo(viewer) && view.canFaceDownBeShownTo(viewer);
    }

    /**
     * May ANYBODY see this card: Forge says EVERY player may
     * (both questions, HID-002), so it is on the table for all. Forge
     * answers "no" for a viewer of nobody, so the public view asks it per
     * player: a hand card (its owner only) and a face-down creature (its
     * controller only) stay hidden.
     */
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

}
