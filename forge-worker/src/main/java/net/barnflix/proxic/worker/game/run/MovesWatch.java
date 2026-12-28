package net.barnflix.proxic.worker.game.run;

import forge.game.Game;
import forge.game.player.Player;

import net.barnflix.proxic.worker.game.ask.MatchController;
import net.barnflix.proxic.worker.game.combat.CombatChoices;
import net.barnflix.proxic.worker.game.report.ActionReports;
import net.barnflix.proxic.worker.game.report.Copies;
import net.barnflix.proxic.worker.game.report.DestroyWatch;
import net.barnflix.proxic.worker.game.report.Moves;
import net.barnflix.proxic.worker.game.report.StackLeft;
import net.barnflix.proxic.worker.game.report.Survivors;
import net.barnflix.proxic.worker.game.view.Lasting;
import net.barnflix.proxic.worker.game.view.Spent;
import net.barnflix.proxic.worker.game.view.ViewerSnapshot;

import java.util.ArrayList;
import java.util.List;

/**
 * Every card that moves, leaves the stack, phases or survives, as the engine tells it.
 */
public final class MovesWatch {

    private final GameHost gameHost;

    MovesWatch(GameHost gameHost) {
        this.gameHost = gameHost;
    }

    /**
     * Phase 10 A-00 -- the cards moved since the last snapshot round, as
     * Forge moved them (Moves). Sent with the round's snapshots, each seat
     * told only what it may see, then cleared.
     */
    final java.util.List<Moves.Move> movesMade =
            java.util.Collections.synchronizedList(new java.util.ArrayList<>());
    /** Spec 0129 -- the card Forge is destroying: it says so just before it moves it. */
    private final DestroyWatch destroying = new DestroyWatch();
    /** Sacrificed cards: Forge says so just BEFORE it moves them. */
    final java.util.Set<Integer> sacrificing =
            java.util.Collections.synchronizedSet(new java.util.HashSet<>());
    /** Spec 0084 -- of those, the ones spent (a cost, its own ability, a Saga): Spent.isSpent. */
    final java.util.Set<Integer> spending =
            java.util.Collections.synchronizedSet(new java.util.HashSet<>());
    /** Spec 0084 -- this round's moves that were spent, by card id (told with the move). */
    final java.util.Set<Integer> spentNow =
            java.util.Collections.synchronizedSet(new java.util.HashSet<>());
    /** Spec 0084, item 2 -- the seats whose library Forge shuffled this round. */
    final java.util.List<Integer> shuffledNow =
            java.util.Collections.synchronizedList(new java.util.ArrayList<>());
    /** Spec 0084, item 3 -- the vehicles crewed this round, and by what (Spent.crewed). */
    final java.util.List<com.google.gson.JsonObject> crewedNow =
            java.util.Collections.synchronizedList(new java.util.ArrayList<>());
    /** Spec 0084, item 4 -- this round's fight and bite spells' fights (Spent.addFight). */
    final com.google.gson.JsonArray spellFights = new com.google.gson.JsonArray();

    final class MoveLog {
        @com.google.common.eventbus.Subscribe
        public void on(forge.game.event.GameEvent event) {
            // Spec 0101, item 2 -- what is resolving, and which entries left without resolving.
            stackLeft(event);
            if (event instanceof forge.game.event.GameEventCardSacrificed sacrificed && sacrificed.card() != null) {
                sacrificing.add(sacrificed.card().getId());
                // Spec 0084 -- spent (a cost, its own ability, a Saga), read
                // as Forge fires it: inside the sacrifice, before the move.
                if (Spent.isSpent(gameHost.game, sacrificed.card().getId())) {
                    spending.add(sacrificed.card().getId());
                }
            } else if (event instanceof forge.game.event.GameEventCardDestroyed) {
                Game now = gameHost.game;
                destroying.destroyed(now != null && now.getTracker().isFrozen());
            } else if (event instanceof forge.game.event.GameEventSpellResolved resolved) {
                spellResolved(resolved);
            } else if (event instanceof forge.game.event.GameEventCardPhased phased && phased.card() != null) {
                // Spec 0080 -- phased out (true) or in (false), as Forge did it.
                phases.add(new Survivors.Phase(phased.card().getId(), phased.phaseState()));
            } else if (event instanceof forge.game.event.GameEventCardRegenerated regenerated
                    && regenerated.cards() != null) {
                // Spec 0080 -- a regeneration shield used instead of the card.
                for (forge.game.card.CardView card : regenerated.cards()) {
                    if (card != null) {
                        survived.add(new Survivors.Survived(card.getId(), "regenerated"));
                    }
                }
            } else if (event instanceof forge.game.event.GameEventShuffle shuffle && shuffle.player() != null) {
                // Phase 10 A-14: Forge shuffled a library after cards went
                // into it this round (Chaos Warp: moved, then shuffled).
                Moves.shuffled(movesMade, gameHost.seatOfPlayer(shuffle.player()));
                // Spec 0084, item 2 -- and any shuffle at all is told (a
                // fetch land, a tutor, Rampant Growth): the page riffles.
                Integer shuffledSeat = gameHost.seatOfPlayer(shuffle.player());
                if (shuffledSeat != null && !shuffledNow.contains(shuffledSeat)) {
                    shuffledNow.add(shuffledSeat);
                }
                // Spec 0103, item 4 -- a shuffled library's order is nobody's.
                if (shuffledSeat != null) {
                    gameHost.seenCards.knownTops.shuffled(shuffledSeat);
                }
            } else if (event instanceof forge.game.event.GameEventCardChangeZone moved && moved.card() != null) {
                forge.game.card.CardView card = moved.card();
                String from = Moves.zoneName(moved.from() == null ? null : moved.from().zoneType());
                String to = Moves.zoneName(moved.to() == null ? null : moved.to().zoneType());
                // Spec 0129 -- taken from every move, so the mark never outlives its card.
                boolean destroyedNow = destroying.moved(from);
                // Spec 0103, item 4 -- a library's known top: a draw pops it,
                // anything else moved into or within that library forgets it.
                Integer fromSeat = seatOfZone(moved.from());
                Integer toSeat = seatOfZone(moved.to());
                if ("library".equals(from) && fromSeat != null
                        && !("library".equals(to) && fromSeat.equals(toSeat))) {
                    gameHost.seenCards.knownTops.movedOut(fromSeat, card.getId());
                }
                if ("library".equals(to) && toSeat != null) {
                    gameHost.seenCards.knownTops.movedIn(toSeat, card.getId());
                }
                // Spec 0082 -- a copy that was cast (a prepared spell, a "cast
                // a copy") is a token spell: Forge puts it into the graveyard
                // as it resolves and it ceases to exist there at once (CR
                // 704.5d). Told as what the player sees: it ends, nowhere.
                boolean ceases = Moves.ceasesOffStack(from, to, card.isToken());
                if (ceases) {
                    to = "nowhere";
                }
                String why = null;
                if ("battlefield".equals(from)) {
                    // A sacrificed card was noted as Forge sacrificed it; a
                    // destroyed one by DestroyWatch (destroyedNow), Forge
                    // 2.0.16 no longer marking the card itself.
                    if (sacrificing.remove(card.getId())) {
                        why = "sacrificed";
                        if (spending.remove(card.getId())) {
                            spentNow.add(card.getId());
                        }
                    } else if (destroyedNow) {
                        why = "destroyed";
                    }
                }
                Moves.Move move = new Moves.Move(card.getId(), from, seatOfZone(moved.from()), to,
                        ceases ? null : seatOfZone(moved.to()), card.isFaceDown(), why);
                if ("battlefield".equals(from)) {
                    // Spec 0078, item 4 -- its last size on the table.
                    int[] last = lastSize(card.getId());
                    if (last != null) {
                        move = move.withLast(last[0], last[1]);
                    }
                }
                String place = "library".equals(to) ? libraryPlace(moved.to(), card.getId()) : null;
                if (place != null) {
                    move = move.withWhere(place);
                }
                gameHost.seenCards.movedInSight(card, from, fromSeat, to, toSeat, place);
                // Spec 0079 -- a spell that fizzled, wherever it goes (a
                // graveyard; exile, cast with flashback): said so. The report
                // window explains it, so no tag rides on the card.
                if ("stack".equals(from) && fizzling.remove(card.getId())) {
                    move = move.withWhy("fizzled", ViewerSnapshot.cardName(card));
                } else if ("graveyard".equals(to)) {
                    // Spec 0061, item 4 -- why it went there, said on its way.
                    String reason = Moves.graveReason(graveFacts(card, from, moved.from(), why));
                    if (reason != null) {
                        move = move.withWhy(reason, ViewerSnapshot.cardName(card));
                    }
                }
                movesMade.add(move);
            }
        }
    }

    /**
     * Spec 0101, item 2 -- every entry on the stack, by its spell ability's
     * id, as Forge put it there (GameEventSpellAbilityCast); the entry that
     * was resolving as last seen (a Time Stop clears the stack, itself too,
     * before it says so); this round's entries that left without resolving;
     * and the stack ids the last boards showed.
     */
    private final java.util.Map<Integer, forge.game.spellability.SpellAbilityStackInstance> onStack =
            new java.util.HashMap<>();
    private forge.game.spellability.SpellAbility resolvingTop;
    final java.util.List<StackLeft.Left> leftNow =
            java.util.Collections.synchronizedList(new java.util.ArrayList<>());
    volatile java.util.Set<Integer> toldStack = java.util.Set.of();
    /** Spec 0101, item 3 -- attackers declared, blockers not yet (this combat). */
    volatile boolean attackersDeclared;
    volatile boolean blocksDeclared;

    private void stackLeft(forge.game.event.GameEvent event) {
        Game current = gameHost.game;
        if (current == null) {
            return;
        }
        // Spec 0101, item 3 -- between the attack and the blocks, the
        // blockers the game offers are told (CombatChoices#candidatesJson).
        if (event instanceof forge.game.event.GameEventAttackersDeclared) {
            attackersDeclared = true;
            blocksDeclared = false;
        } else if (event instanceof forge.game.event.GameEventBlockersDeclared) {
            blocksDeclared = true;
        } else if (event instanceof forge.game.event.GameEventCombatEnded) {
            attackersDeclared = false;
            blocksDeclared = false;
        }
        forge.game.zone.MagicStack stack = current.getStack();
        if (stack.isResolving() && stack.peek() != null) {
            resolvingTop = stack.peek().getSpellAbility();
        }
        if (event instanceof forge.game.event.GameEventSpellAbilityCast cast && cast.si() != null) {
            for (forge.game.spellability.SpellAbilityStackInstance each : stack) {
                if (each.getId() == cast.si().getId() && each.getSpellAbility() != null) {
                    onStack.put(each.getSpellAbility().getId(), each);
                }
            }
            return;
        }
        if (!(event instanceof forge.game.event.GameEventSpellRemovedFromStack removed)) {
            return;
        }
        forge.game.spellability.SpellAbility by = stack.isResolving() ? resolvingTop : null;
        String why = by == null ? null : StackLeft.why(by);
        int byCard = by == null || by.getHostCard() == null ? 0 : by.getHostCard().getId();
        if (removed.sa() == null) {
            // MagicStack#clear: everything on it went at once (Time Stop).
            if ("ended".equals(why)) {
                java.util.List<Integer> ids = new java.util.ArrayList<>();
                int self = -1;
                for (forge.game.spellability.SpellAbilityStackInstance each : onStack.values()) {
                    ids.add(each.getId());
                    if (each.getSpellAbility() == by) {
                        self = each.getId();
                    }
                }
                leftNow.addAll(StackLeft.ended(ids, self, byCard));
            }
            onStack.clear();
            return;
        }
        forge.game.spellability.SpellAbilityStackInstance gone = onStack.remove(removed.sa().getId());
        if (gone == null || by == null || gone.getSpellAbility() == by || removed.sa().getId() == by.getId()
                || !"countered".equals(why)) {
            return; // it resolved (or left some other way)
        }
        leftNow.add(new StackLeft.Left(gone.getId(), why, byCard));
        // Spec 0101, item 2's window -- a countered ABILITY has no card move,
        // so no COUNTER report from the moves: told to its controller here.
        if (!gone.isSpell()) {
            ActionReports reports = gameHost.actions();
            if (reports != null) {
                reports.targetWatch.abilityCountered(gone.getSpellAbility(), by);
            }
        }
    }

    /** Spec 0080 -- this round's phase changes, and its survivors (Survivors). */
    final java.util.List<Survivors.Phase> phases =
            java.util.Collections.synchronizedList(new java.util.ArrayList<>());
    final java.util.List<Survivors.Survived> survived =
            java.util.Collections.synchronizedList(new java.util.ArrayList<>());
    /** Spec 0080 -- damage events a prevention effect was chosen for, not yet told. */
    final java.util.List<Survivors.Pending> preventing =
            java.util.Collections.synchronizedList(new java.util.ArrayList<>());

    /**
     * Spec 0080, item 6 -- Forge asks a controller which replacement to apply
     * to damage (MatchController#chooseSingleReplacementEffect) before it
     * applies it: when it is a prevention, the damage events it will act on
     * are noted (their would-be amounts), to be told as prevented hits.
     */
    public void replacementChosen(forge.game.replacement.ReplacementEffect chosen) {
        Game current = gameHost.game;
        if (current == null) {
            return;
        }
        // Spec 0213 (Decision 87) -- a step's beginning replaced (Eon Hub):
        // that step is skipped this turn, for the turn bar.
        Lasting.replaced(current, chosen);
        // Spec 0089 (Q4 B) -- umbra armor: the Aura is destroyed instead of
        // its creature. Told as a survivor only (the page's shield); no
        // report window (spec 0101's rule for every survive look, owner
        // 2026-11-18).
        forge.game.card.Card[] umbra = Survivors.umbraSave(chosen);
        if (umbra != null) {
            survived.add(new Survivors.Survived(umbra[1].getId(), "umbra", umbra[0].getId()));
            return;
        }
        // Spec 0101, row 3 -- a shield counter removed instead of the card being destroyed.
        forge.game.card.Card shielded = Survivors.shieldSave(chosen);
        if (shielded != null) {
            survived.add(new Survivors.Survived(shielded.getId(), "shield"));
            return;
        }
        if (!Survivors.isPrevention(chosen)) {
            return;
        }
        String preventedBy = Survivors.preventedBy(chosen);
        java.util.Map<Player, Integer> seats = gameHost.boardSender.seatsByPlayer(current);
        synchronized (gameHost.damageWatch.damageDealt) {
            for (Object[] event : Survivors.preventing(current, chosen)) {
                if (preventing.stream().anyMatch(p -> p.event() == event[0])) {
                    continue;
                }
                String source = event[1] instanceof forge.game.card.Card card ? "card:" + card.getId() : null;
                com.google.gson.JsonObject target = new com.google.gson.JsonObject();
                if (event[2] instanceof Player player) {
                    target.addProperty("player", seats.getOrDefault(player, 0));
                } else if (event[2] instanceof forge.game.card.Card card) {
                    target.addProperty("object", "card:" + card.getId());
                } else {
                    continue;
                }
                preventing.add(new Survivors.Pending(event[0], source, target, (Integer) event[3],
                        gameHost.damageWatch.damageDealt.size(), preventedBy));
            }
        }
    }

    /**
     * Spec 0079, item 1 -- a spell that fizzled (CR 608.2b: every target
     * gone or no longer legal), as Forge says when it resolves it
     * (GameEventSpellResolved's hasFizzled, fired before Forge takes the
     * spell off the stack): its move off the stack says so, "fizzled". Not a
     * bestowed or mutating spell -- Forge resolves those as creature spells
     * instead (MagicStack#resolveStack).
     */
    private final java.util.Set<Integer> fizzling =
            java.util.Collections.synchronizedSet(new java.util.HashSet<>());

    private void spellResolved(forge.game.event.GameEventSpellResolved resolved) {
        Game current = gameHost.game;
        if (current == null) {
            return;
        }
        forge.game.spellability.SpellAbility sa = Copies.resolved(current, resolved);
        // Spec 0080 -- a destroy that failed on an indestructible permanent
        // (Forge says nothing): spells and abilities alike.
        if (sa != null && !resolved.hasFizzled()) {
            try {
                for (forge.game.card.Card stood : Survivors.stoodDestroy(current, sa)) {
                    survived.add(new Survivors.Survived(stood.getId(), "indestructible"));
                }
            } catch (RuntimeException e) {
                System.err.println("proxic: indestructible survivors not read: " + e);
            }
        }
        // Spec 0084, item 3 -- a crew ability resolved: what crewed it.
        com.google.gson.JsonObject crew = Spent.crewed(sa);
        if (crew != null) {
            crewedNow.add(crew);
        }
        forge.game.card.Card host = sa == null ? null : sa.getHostCard();
        if (host == null || !sa.isSpell()) {
            return;
        }
        boolean fizzled = resolved.hasFizzled() && !sa.isBestow() && !sa.isMutate();
        if (host.isCopiedSpell()) {
            // A copy ends where it is: Forge's ceaseToExist reports no move
            // (MagicStack#removeCardFromStack), so the round says it -- off
            // the stack to nowhere, never into a graveyard.
            forge.game.zone.Zone zone = host.getZone();
            Integer seat = host.getController() == null ? null
                    : gameHost.seatOf.get(host.getController().getOriginalLobbyPlayer());
            if (zone != null && zone.getZoneType() == forge.game.zone.ZoneType.Stack) {
                movesMade.add(new Moves.Move(host.getId(), "stack", seat, "nowhere", null, false,
                        fizzled ? "fizzled" : null));
            }
            return;
        }
        if (fizzled) {
            fizzling.add(host.getId());
        }
    }

    /**
     * Spec 0078, item 4 -- a creature that just left the battlefield: its
     * power and toughness as it last was there, {power, toughness}, from
     * Forge's last-known information for it (GameAction#changeZone records
     * that copy in Game#getLeftBattlefieldThisTurn before it reports the
     * move; the event bus is synchronous). A creature killed by Grasp of
     * Darkness reads 0/0 here, though the card in the graveyard is a 4/4
     * again. Null when it was not a creature or Forge kept no copy.
     */
    private int[] lastSize(int cardId) {
        Game current = gameHost.game;
        if (current == null) {
            return null;
        }
        java.util.List<forge.game.card.Card> left = current.getLeftBattlefieldThisTurn();
        for (int i = left.size() - 1; i >= 0; i--) {
            forge.game.card.Card lki = left.get(i);
            if (lki != null && lki.getId() == cardId) {
                return lki.isCreature() ? new int[] {lki.getNetPower(), lki.getNetToughness()} : null;
            }
        }
        return null;
    }

    /**
     * Spec 0061, item 4 -- the card whose cycling ability is being played
     * now (MatchController#playChosenSpellAbility), so its discard -- the
     * cycling cost -- is told as "Cycled". -1 for none.
     */
    private volatile int cycling = -1;

    public void cycling(int cardId) {
        cycling = cardId;
    }

    /**
     * Spec 0061, item 4 -- Forge's facts about a card moving to a graveyard,
     * read as Forge reports the move (the event bus is synchronous, so the
     * game is as the move left it). A discard: Forge records the card in its
     * player's discards just before moving it (Player#discard). Countered:
     * it leaves the stack while ANOTHER card's spell or ability resolves (a
     * counterspell; Forge removes the target from the stack, then moves it).
     */
    private Moves.GraveFacts graveFacts(forge.game.card.CardView card, String from,
                                        forge.game.zone.ZoneView fromZone, String why) {
        Game current = gameHost.game;
        boolean discarded = false;
        boolean cleanup = false;
        String counteredBy = null;
        if (current != null && "hand".equals(from)) {
            Player owner = gameHost.playerOf(fromZone == null ? null : fromZone.player());
            java.util.List<forge.game.card.Card> discards = owner == null ? java.util.List.of()
                    : owner.getDiscardedThisTurn();
            discarded = !discards.isEmpty() && discards.get(discards.size() - 1).getId() == card.getId();
            cleanup = current.getPhaseHandler().getPhase() == forge.game.phase.PhaseType.CLEANUP;
        }
        if (current != null && "stack".equals(from) && current.getStack().isResolving()) {
            forge.game.spellability.SpellAbility top = current.getStack().peekAbility();
            forge.game.card.Card by = top == null ? null : top.getHostCard();
            if (by != null && by.getId() != card.getId()) {
                counteredBy = by.isFaceDown() ? "a face-down card" : by.getName();
            }
        }
        boolean creature = card.getCurrentState() != null && card.getCurrentState().isCreature();
        return new Moves.GraveFacts(from, discarded, discarded && cycling == card.getId(), cleanup, counteredBy,
                "sacrificed".equals(why), "destroyed".equals(why), creature);
    }

    /**
     * Phase 10 A-10 -- each card that is part of a permanent on the
     * battlefield, mapped to that permanent: a melded permanent's partner
     * (Forge's `getMeldedWith`, set by MeldEffect before the melded card
     * returns), and a mutated permanent's other cards (`getMergedCards`,
     * set by MutateEffect, over or under). Read as the round is sent, so
     * the merge has finished whatever order Forge fired its moves in (a
     * meld's partner is exiled before Forge records the meld).
     */
    static java.util.Map<Integer, Integer> mergedInto(Game current) {
        java.util.Map<Integer, Integer> hostOf = new java.util.HashMap<>();
        for (Player player : current.getRegisteredPlayers()) {
            for (forge.game.card.Card permanent : player.getCardsIn(forge.game.zone.ZoneType.Battlefield)) {
                forge.game.card.Card partner = permanent.getMeldedWith();
                if (partner != null) {
                    hostOf.put(partner.getId(), permanent.getId());
                }
                if (permanent.hasMergedCard()) {
                    for (forge.game.card.Card part : permanent.getMergedCards()) {
                        if (part.getId() != permanent.getId()) {
                            hostOf.put(part.getId(), permanent.getId());
                        }
                    }
                }
            }
        }
        return hostOf;
    }

    /** The Arena seat whose zone this is (a battlefield, a hand...). */
    private Integer seatOfZone(forge.game.zone.ZoneView zone) {
        return zone == null ? null : gameHost.seatOfPlayer(zone.player());
    }

    /**
     * Phase 10 A-14 -- "top" or "bottom": where the card is in the library
     * Forge just put it in, read from that library as Forge reports the
     * move (the card is already in it: GameAction adds it, then fires the
     * event, on the same thread). Null anywhere else, or if not found.
     */
    private String libraryPlace(forge.game.zone.ZoneView zone, int cardId) {
        Player owner = zone == null ? null : gameHost.playerOf(zone.player());
        if (owner == null) {
            return null;
        }
        forge.game.card.CardCollectionView library =
                owner.getZone(forge.game.zone.ZoneType.Library).getCards(false);
        for (int i = 0; i < library.size(); i++) {
            if (library.get(i).getId() == cardId) {
                return Moves.libraryPlace(i, library.size());
            }
        }
        return null;
    }
}
