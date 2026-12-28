package net.barnflix.proxic.worker.game.report;

import com.google.gson.JsonObject;
import forge.game.Game;
import forge.game.ability.ApiType;
import forge.game.card.Card;
import forge.game.player.Player;
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;

import net.barnflix.proxic.worker.game.ask.MatchController;
import net.barnflix.proxic.worker.game.view.ViewerSnapshot;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Reports that are not about one effect: extra turns and combats, skipped steps, who controls a turn, companions, dungeons, ante.
 */
public final class TurnReports {

    private final ActionReports reports;

    TurnReports(ActionReports reports) {
        this.reports = reports;
    }

    /**
     * Spec 0080 (Q2 A, with the window) -- "Bob's permanents phased out until
     * Bob's next turn.": whose they were (the first that is not the actor's,
     * else the actor's), and each one, public on the battlefield. They phase
     * in at their controller's next untap step (CR 702.26b).
     */
    ActionReports.Report phased(SpellAbility root, Player actor, Card host) {
        Player subject = reports.phasedOut.stream().map(Card::getController).filter(c -> c != null && c != actor)
                .findFirst().orElse(actor);
        List<ActionReports.Move> shown = new ArrayList<>();
        java.util.Map<Integer, String> where = new java.util.HashMap<>();
        for (Card card : reports.phasedOut) {
            if (card.getController() == subject) {
                shown.add(new ActionReports.Move(card.getId(), card.getOwner(), ZoneType.Battlefield, ZoneType.Battlefield,
                        card.isFaceDown()));
            }
        }
        // All of them: every permanent that player controls is phased out now.
        boolean all = subject.getCardsIn(ZoneType.Battlefield, false).stream().allMatch(Card::isPhasedOut);
        ActionReports.Report report = new ActionReports.Report(reports.keys.incrementAndGet(), actor, host == null ? "" : host.getName(), ActionReports.Kind.PHASE,
                subject, all ? -1 : shown.size(), shown, where, false, -1, 0);
        report.chooser = actor;
        report.lifeHeld = lifeHeldBy(reports.game, host, subject);
        for (ActionReports.Move move : shown) {
            Card card = reports.game.findById(move.cardId());
            if (card != null) {
                report.cards.put(move.cardId(), card);
            }
        }
        return report;
    }

    /**
     * Spec 0080 -- whether an effect [host] made (Forge's effect card, whose
     * effect source is [host]) holds a static ability of mode CantChangeLife
     * that applies to [player] now: Forge's own test (its conditions, and
     * StaticAbilityCantGainLosePayLife#applyCommonAbility's ValidPlayer).
     * Read from Forge's state, never from the card's name or text.
     */
    static boolean lifeHeldBy(Game game, Card host, Player player) {
        if (host == null || player == null) {
            return false;
        }
        for (Card effect : game.getCardsIn(ZoneType.STATIC_ABILITIES_SOURCE_ZONES)) {
            Card source = effect.getEffectSource();
            if (source == null || source.getId() != host.getId()) {
                continue;
            }
            for (forge.game.staticability.StaticAbility st : effect.getStaticAbilities()) {
                if (st.checkMode(forge.game.staticability.StaticAbilityMode.CantChangeLife) && st.checkConditions()
                        && forge.game.staticability.StaticAbilityCantGainLosePayLife.applyCommonAbility(st, player)) {
                    return true;
                }
            }
        }
        return false;
    }

    /**
     * Spec 0086 (10 B) -- the cards that gave each player an extra turn, the
     * newest last (Forge's extra turns are a stack too:
     * PhaseHandler#addExtraTurn). Kept as each AddTurn effect resolves, for
     * the players it names (Forge's own Defined, "You" when unsaid).
     */
    final java.util.Map<Player, java.util.Deque<Gift>> extraTurnsFrom = new java.util.HashMap<>();

    /**
     * Spec 0089, Amendment 1 / spec 0086, Amendment 4 (owner 2026-11-15) -- a
     * card that gave an extra turn or combat, and who played it: Forge's own
     * record of who activated the spell or ability that resolved
     * (SpellAbility#getActivatingPlayer), never a name. That player is not
     * told; everyone else is -- also when it is an opponent's turn or combat
     * they gave.
     */
    record Gift(Card card, Player by) {}

    /**
     * Spec 0086 (10 B) -- the turn that just began is an extra one (Forge's
     * Player#isExtraTurn, set as it began): "Extra turn: this is Alice's turn
     * again.", to every player but whoever played the card (Amendment 4), with the card that gave it where it is now.
     */
    void extraTurn() {
        Player active = reports.game.getPhaseHandler().getPlayerTurn();
        if (active == null || !active.isExtraTurn()) {
            return;
        }
        java.util.Deque<Gift> from = extraTurnsFrom.get(active);
        Gift gift = from == null || from.isEmpty() ? null : from.pollLast();
        Card host = gift == null ? null : gift.card();
        List<ActionReports.Move> shown = new ArrayList<>();
        java.util.Map<Integer, String> where = new java.util.HashMap<>();
        if (host != null) {
            Card now = reports.game.findById(host.getId());
            Card card = now != null ? now : host;
            ZoneType zone = card.getZone() == null ? ZoneType.Graveyard : card.getZone().getZoneType();
            shown.add(new ActionReports.Move(card.getId(), card.getOwner(), ZoneType.Stack, zone, card.isFaceDown()));
            where.put(card.getId(), reports.reportReader.whereIs(card.getId()));
            host = card;
        }
        ActionReports.Report report = new ActionReports.Report(reports.keys.incrementAndGet(), active, host == null ? "" : host.getName(),
                ActionReports.Kind.EXTRA_TURN, active, shown.size(), shown, where, false, -1, 0);
        // Amendment 4 (0086): whoever played the card is not told.
        report.chooser = gift != null && gift.by() != null ? gift.by() : active;
        if (host != null) {
            report.cards.put(host.getId(), host);
        }
        reports.tell(report);
    }

    /**
     * Spec 0089 (Q3 A) -- the cards that gave each player an extra combat,
     * the newest last: kept as each AddPhase effect that adds a combat phase
     * resolves (Forge's own "ExtraPhase$ Combat" on the ability: Aurelia's
     * trigger, Relentless Assault), for the player who made it.
     */
    private final java.util.Map<Player, java.util.Deque<Gift>> extraCombatsFrom = new java.util.HashMap<>();

    void noteExtraCombats(SpellAbility root) {
        for (SpellAbility each = root; each != null; each = each.getSubAbility()) {
            if (each.getApi() != ApiType.AddPhase || !"Combat".equals(each.getParam("ExtraPhase"))) {
                continue;
            }
            // The combat is added to the turn now being played (AddPhaseEffect),
            // whoever played the card; that player is kept to leave out.
            Player turn = reports.game.getPhaseHandler().getPlayerTurn();
            Player by = root.getActivatingPlayer();
            if (turn != null && root.getHostCard() != null) {
                extraCombatsFrom.computeIfAbsent(turn, p -> new java.util.ArrayDeque<>())
                        .addLast(new Gift(root.getHostCard(), by));
            }
        }
    }

    /**
     * Spec 0089 (Q3 A) -- a combat phase begins and the turn has had one
     * already (Forge's PhaseHandler#getNumCombat: Forge counts a combat as it
     * begins, after this event): an extra combat. "Extra combat: Alice
     * attacks again.", to every player but whoever played the card (0089 Amendment 1), with the card that gave it where it is now.
     */
    void extraCombat() {
        forge.game.phase.PhaseHandler phases = reports.game.getPhaseHandler();
        Player active = phases.getPlayerTurn();
        if (active == null || phases.getNumCombat() < 1) {
            return;
        }
        java.util.Deque<Gift> from = extraCombatsFrom.get(active);
        Gift gift = from == null || from.isEmpty() ? null : from.pollLast();
        Card host = gift == null ? null : gift.card();
        List<ActionReports.Move> shown = new ArrayList<>();
        java.util.Map<Integer, String> where = new java.util.HashMap<>();
        if (host != null) {
            Card now = reports.game.findById(host.getId());
            Card card = now != null ? now : host;
            ZoneType zone = card.getZone() == null ? ZoneType.Graveyard : card.getZone().getZoneType();
            shown.add(new ActionReports.Move(card.getId(), card.getOwner(), ZoneType.Stack, zone, card.isFaceDown()));
            where.put(card.getId(), reports.reportReader.whereIs(card.getId()));
            host = card;
        }
        ActionReports.Report report = new ActionReports.Report(reports.keys.incrementAndGet(), active, host == null ? "" : host.getName(),
                ActionReports.Kind.EXTRA_COMBAT, active, shown.size(), shown, where, false, -1, 0);
        // Amendment 1 (0089): whoever played the card is not told.
        report.chooser = gift != null && gift.by() != null ? gift.by() : active;
        if (host != null) {
            report.cards.put(host.getId(), host);
        }
        reports.tell(report);
    }

    /**
     * Spec 0102, item 2 -- the cards that will make another player control
     * each player (Mindslaver), the newest last: kept as each ControlPlayer
     * effect resolves, for the players it targets, with who played it.
     */
    final java.util.Map<Player, java.util.Deque<Gift>> controlsFrom = new java.util.HashMap<>();
    /** Spec 0102, item 2 -- the card that made each controlled player's controller, while it lasts. */
    private final java.util.Map<Player, Card> controlSources = new java.util.concurrent.ConcurrentHashMap<>();
    /**
     * The controlled player last told, while that control lasts (once per
     * controlled turn: Forge gives control as the turn changes hands, a moment
     * before the turn's number moves on and GameEventTurnBegan fires).
     */
    private volatile Player controlToldFor;

    /**
     * Spec 0236 (AGENT-WORDS) -- [player] is controlled only while searching
     * (Opposition Agent), not for a turn: the chain round the plate, "X is
     * playing this turn", isn't theirs.
     */
    public boolean controlledForASearch(Player player) {
        return player.getControlledWhileSearching() != null && controlToldFor != player;
    }

    /** Spec 0242 (S9 B) -- one player's searches another player controlled, while one effect resolves. */
    static final class SearchedFor {
        final Player searcher;
        final Player controller;
        final String source;
        /** How many cards this effect had moved as the first search began: only later ones were found. */
        final int before;
        /** The "controls you" report while the search lasts, or 0. */
        long key;
        boolean over;

        SearchedFor(Player searcher, Player controller, String source, int before) {
            this.searcher = searcher;
            this.controller = controller;
            this.source = source;
            this.before = before;
        }
    }

    final List<SearchedFor> searches = new ArrayList<>();

    /**
     * Spec 0242 (Phase 12 Decision 105 S9 B) -- [player]'s control changed
     * while an effect resolves. Forge gives whoever has Opposition Agent
     * control as the search begins and takes it back as it ends
     * (ChangeZoneEffect), a GameEventPlayerControl each time. A player already
     * told "Bob is playing your turn." is not told this too.
     */
    void searchControlled(Player player) {
        if (player == null || !reports.game.getStack().isResolving()) {
            return;
        }
        for (SearchedFor each : searches) {
            if (each.searcher == player && !each.over) {
                endSearch(each);
                return;
            }
        }
        java.util.Map.Entry<Long, Player> control = player.getControlledWhileSearching();
        Player controller = player.getControllingPlayer();
        if (control == null || controller == null || controller == player || controller != control.getValue()) {
            return;
        }
        reports.noteResolving();
        for (SpellAbility each = reports.resolving; each != null; each = each.getSubAbility()) {
            if (each.getApi() == ApiType.ControlPlayer) {
                return;
            }
        }
        Card host = searchController(controller, player);
        SearchedFor search = new SearchedFor(player, controller, host == null ? "" : host.getName(), reports.moves.size());
        if (controlToldFor != player) {
            List<ActionReports.Move> shown = host == null ? List.of() : List.of(new ActionReports.Move(host.getId(), host.getOwner(),
                    ZoneType.Battlefield, ZoneType.Battlefield, host.isFaceDown()));
            ActionReports.Report report = new ActionReports.Report(reports.keys.incrementAndGet(), controller, search.source, ActionReports.Kind.SEARCH_CONTROL,
                    player, 0, shown, new java.util.HashMap<>(), false, -1, 0);
            report.chooser = controller;
            if (host != null) {
                report.cards.put(host.getId(), host);
            }
            search.key = report.key;
            // Not tell(): an effect's choices never merge into it.
            reports.book.add(report.key, null, report);
        }
        searches.add(search);
    }

    void endSearch(SearchedFor search) {
        search.over = true;
        if (search.key > 0) {
            reports.book.remove(search.key);
            search.key = 0;
        }
    }

    /** The permanent whose static ability gives [controller] [player]'s searches (Opposition Agent), or null. */
    private Card searchController(Player controller, Player player) {
        for (Card card : controller.getCardsIn(ZoneType.STATIC_ABILITIES_SOURCE_ZONES)) {
            for (forge.game.staticability.StaticAbility st : card.getStaticAbilities()) {
                if (st.hasParam("ControlOpponentsSearchingLibrary") && st.checkConditions()
                        && st.matchesValidParam("Affected", player)) {
                    return card;
                }
            }
        }
        return null;
    }

    /** The zones this effect searched, its library among them: a tutor may look through a graveyard too. */
    private static java.util.Set<ZoneType> searched(SpellAbility root) {
        java.util.Set<ZoneType> out = java.util.EnumSet.of(ZoneType.Library);
        for (SpellAbility each = root; each != null; each = each.getSubAbility()) {
            if (each.getApi() == ApiType.ChangeZone && each.hasParam("Origin")) {
                List<ZoneType> from = ZoneType.listValueOf(each.getParam("Origin"));
                if (from.contains(ZoneType.Library)) {
                    out.addAll(from);
                }
            }
        }
        return out;
    }

    /** Spec 0242 (S9 B) -- what each player whose search another controlled is told, now that it is over. */
    List<ActionReports.Report> searchedFor(SpellAbility root) {
        List<ActionReports.Report> out = new ArrayList<>();
        java.util.Set<Player> done = new java.util.HashSet<>();
        for (SearchedFor search : searches) {
            endSearch(search);
            if (!done.add(search.searcher)) {
                continue;
            }
            java.util.Set<ZoneType> zones = searched(root);
            // A card drawn or milled by the same effect was not found: then only what was exiled was.
            boolean others = false;
            for (SpellAbility each = root; each != null; each = each.getSubAbility()) {
                others |= each.getApi() != null && switch (each.getApi()) {
                    case Draw, Dig, DigUntil, Mill, Surveil, Discover -> true;
                    default -> false;
                };
            }
            java.util.Map<Integer, ActionReports.Move> found = new java.util.LinkedHashMap<>();
            for (ActionReports.Move move : reports.moves.subList(Math.min(search.before, reports.moves.size()), reports.moves.size())) {
                if (move.owner() == search.searcher && zones.contains(move.from())
                        && (!others || move.to() == ZoneType.Exile)) {
                    found.putIfAbsent(move.cardId(), move);
                }
            }
            java.util.Map<Integer, String> where = new java.util.HashMap<>();
            List<ActionReports.Move> all = List.copyOf(found.values());
            for (ActionReports.Move move : all) {
                where.put(move.cardId(), reports.reportReader.whereIs(move.cardId(), all));
            }
            ActionReports.Report report = new ActionReports.Report(reports.keys.incrementAndGet(), search.controller, search.source, ActionReports.Kind.SEARCHED_FOR,
                    search.searcher, all.size(), all, where, false, -1, 0);
            report.chooser = search.controller;
            for (ActionReports.Move move : all) {
                Card card = reports.game.findById(move.cardId());
                if (card != null) {
                    report.cards.put(move.cardId(), card);
                }
            }
            out.add(report);
        }
        return out;
    }

    void noteControls(SpellAbility root) {
        for (SpellAbility each = root; each != null; each = each.getSubAbility()) {
            if (each.getApi() != ApiType.ControlPlayer || each.getTargets() == null) {
                continue;
            }
            for (Player target : each.getTargets().getTargetPlayers()) {
                controlsFrom.computeIfAbsent(target, p -> new java.util.ArrayDeque<>())
                        .addLast(new Gift(root.getHostCard(), root.getActivatingPlayer()));
            }
        }
    }

    /**
     * Spec 0102, item 2 -- the card that made [player] controlled by another
     * player now (Mindslaver, where it is now), or null: for the chain round
     * that player's plate.
     */
    public Card controlSource(Player player) {
        if (player == null || !player.isControlled()) {
            return null;
        }
        Card card = controlSources.get(player);
        if (card == null) {
            return null;
        }
        Card now = reports.game.findById(card.getId());
        return now != null ? now : card;
    }

    /**
     * Spec 0102, item 2 (owner, missed Q7 A) -- the turn that began (or the
     * control that came during it) is played by another player (Forge's
     * Player#isControlled): "Bob is playing your turn.", to the controlled
     * player only, with the card that did it as it was. Once a turn.
     */
    void controlled() {
        forge.game.phase.PhaseHandler phases = reports.game.getPhaseHandler();
        Player active = phases.getPlayerTurn();
        if (active == null || !active.isControlled()) {
            controlToldFor = null;
            return;
        }
        if (controlToldFor == active) {
            return;
        }
        if (active.getControlledWhileSearching() != null && reports.game.getStack().isResolving()) {
            // Spec 0236 (AGENT-WORDS) -- Opposition Agent controls this one search
            // (CR 724.2): nobody else plays the turn, so nobody is told so.
            return;
        }
        controlToldFor = active;
        Player controller = active.getControllingPlayer();
        java.util.Deque<Gift> from = controlsFrom.get(active);
        Gift gift = from == null || from.isEmpty() ? null : from.pollLast();
        Card host = gift == null ? null : gift.card();
        List<ActionReports.Move> shown = new ArrayList<>();
        if (host != null) {
            controlSources.put(active, host);
            shown.add(new ActionReports.Move(host.getId(), host.getOwner(), ZoneType.Battlefield, ZoneType.Battlefield, false));
        }
        ActionReports.Report report = new ActionReports.Report(reports.keys.incrementAndGet(), controller, host == null ? "" : host.getName(),
                ActionReports.Kind.CONTROL, active, 0, shown, new java.util.HashMap<>(), false, -1, 0);
        report.chooser = controller;
        if (host != null) {
            report.cards.put(host.getId(), host);
        }
        reports.tell(report);
    }

    /** Spec 0102, item 3 -- the effect cards of skips made while this effect resolved. */
    final List<Card> skipEffects = new ArrayList<>();

    /**
     * Spec 0102, item 3 (owner, Decided 2) -- a skip effect resolved: Forge
     * put a turn or step replacement into the skipping player's command zone
     * (SkipTurnEffect, SkipPhaseEffect). "Bob's Fatespinner: you skip your
     * next combat.", "Bob's Meditate: Bob skips their next turn.", told now, to
     * every player but its controller; the card that did it as its picture.
     */
    ActionReports.Report skipped(SpellAbility sa) {
        if (skipEffects.isEmpty()) {
            return null;
        }
        Card effect = skipEffects.get(0);
        Skips.Skip what = Skips.of(effect);
        if (what == null) {
            return null;
        }
        Player actor = sa.getActivatingPlayer();
        Card host = sa.getHostCard();
        ZoneType zone = host.getZone() == null ? ZoneType.Stack : host.getZone().getZoneType();
        List<ActionReports.Move> shown = List.of(new ActionReports.Move(host.getId(), host.getOwner(), zone, zone, host.isFaceDown()));
        ActionReports.Report report = new ActionReports.Report(reports.keys.incrementAndGet(), actor, host.isFaceDown() ? "a face-down card" : host.getName(),
                ActionReports.Kind.SKIP, effect.getOwner(), what.turns(), shown, new java.util.HashMap<>(), false, -1, 0);
        report.chooser = actor;
        report.skipped = what.step();
        report.cards.put(host.getId(), host);
        return report;
    }

    /** Spec 0086 (8) -- how many dungeons each player had completed, as last seen. */
    private final java.util.Map<Player, Integer> dungeonsDone = new java.util.HashMap<>();

    /**
     * Spec 0086 (8) -- a player completed a dungeon (Forge's
     * Player#getCompletedDungeons grew, GameAction#completeDungeon): a report
     * to the other player, "Alice completed Tomb of Annihilation.", with the
     * dungeon's map as its picture. Forge sends no event for it, so it is
     * looked for as each event arrives (the game thread only).
     */
    void noteDungeons() {
        for (Player player : reports.game.getRegisteredPlayers()) {
            List<Card> done = player.getCompletedDungeons();
            int was = dungeonsDone.getOrDefault(player, 0);
            if (done.size() == was) {
                continue;
            }
            dungeonsDone.put(player, done.size());
            if (done.size() < was || done.isEmpty()) {
                continue;
            }
            Card dungeon = done.get(done.size() - 1);
            ActionReports.Report report = new ActionReports.Report(reports.keys.incrementAndGet(), player, dungeon.getName(), ActionReports.Kind.DUNGEON, player, 0,
                    List.of(), new java.util.HashMap<>(), false, -1, 0);
            report.chooser = player;
            reports.tell(report);
        }
    }

    /**
     * Spec 0097, item 4 (owner) -- [who] restarted the game, which is now
     * game [number] of the match: "Bob restarted the game. This is game 2.",
     * to the other player only, with the card that did it (the ability last
     * seen on top of the stack: Karn Liberated).
     */
    public void restarted(forge.game.player.PlayerView who, int number) {
        SpellAbility by = reports.lastTop;
        Player actor = null;
        for (Player each : reports.game.getRegisteredPlayers()) {
            if (who != null && each.getView().equals(who)) {
                actor = each;
            }
        }
        if (actor == null && by != null) {
            actor = by.getActivatingPlayer();
        }
        if (actor == null) {
            return;
        }
        Card host = by == null ? null : by.getHostCard();
        List<ActionReports.Move> shown = new ArrayList<>();
        if (host != null) {
            shown.add(new ActionReports.Move(host.getId(), host.getOwner(), ZoneType.Battlefield, ZoneType.Battlefield,
                    false));
        }
        ActionReports.Report report = new ActionReports.Report(reports.keys.incrementAndGet(), actor, host == null ? "" : host.getName(),
                ActionReports.Kind.RESTART, actor, number, shown, new java.util.HashMap<>(), false, -1, 0);
        report.chooser = actor;
        if (host != null) {
            report.cards.put(host.getId(), host);
        }
        reports.tell(report);
    }

    /** Spec 0124 -- the ante cards taken out, by owner, until the opening hands are kept (releaseAnte). */
    final Map<Player, List<forge.item.PaperCard>> anteWaiting = new java.util.concurrent.ConcurrentHashMap<>();

    /**
     * Spec 0124 (A5, owner Q3 "Report window") -- Forge took [cards] out of
     * [owner]'s deck before the game (MatchController#revealAnte, before the
     * opening hand): kept until the game's first turn (releaseAnte), so the
     * window never covers the opening hand's.
     */
    public void anteRemoved(Player owner, java.util.Collection<forge.item.PaperCard> cards) {
        if (owner == null || cards == null || cards.isEmpty()) {
            return;
        }
        // Forge takes out every copy; one picture of each name, in name order.
        Map<String, forge.item.PaperCard> one = new java.util.TreeMap<>();
        cards.forEach(card -> one.putIfAbsent(card.getName(), card));
        anteWaiting.merge(owner, new ArrayList<>(one.values()), (a, b) -> {
            List<forge.item.PaperCard> both = new ArrayList<>(a);
            b.stream().filter(card -> a.stream().noneMatch(x -> x.getName().equals(card.getName())))
                    .forEach(both::add);
            return both;
        });
    }

    /**
     * Spec 0124 -- the game has reached its first turn (every opening hand
     * kept, every "start in play" asked): each waiting ante report is made,
     * for its deck's owner alone (ReportBook's onlyFor). Cheap when none wait.
     */
    public void releaseAnte() {
        if (!companionsChecked) {
            companionsChecked = true;
            tellCompanions();
        }
        if (anteWaiting.isEmpty()) {
            return;
        }
        for (Player owner : reports.game.getRegisteredPlayers()) {
            List<forge.item.PaperCard> cards = anteWaiting.remove(owner);
            if (cards == null) {
                continue;
            }
            ActionReports.Report report = new ActionReports.Report(reports.keys.incrementAndGet(), owner, PlainWords.and(ReportWords.names(cards)), ActionReports.Kind.ANTE,
                    owner, cards.size(), List.of(), new java.util.HashMap<>(), false, -1, 0);
            report.chooser = owner;
            report.ante = List.copyOf(cards);
            reports.book.add(report.key, owner, report);
        }
    }

    /** Spec 0214 -- the companion check is made once a game, at its first turn (a restart does not repeat it). */
    private volatile boolean companionsChecked;

    /**
     * Spec 0214 (Phase 12 Decision 88) -- a companion starts outside the game
     * (CR 702.139a, 103.2b), and the engine looks for companions in the sideboard
     * alone (Match#prepareAllZones, Player#assignCompanion). A deck with no
     * sideboard (spec 0215: optional, FMT-002 as amended) whose own cards hold one
     * with the companion keyword is told, once, with its picture: "Lurrus of the
     * Dream-Den can't be your companion: this deck has no sideboard." It plays as
     * the card it is. Never told to the other player (it is in the owner's library
     * or hand: HID-001). A companion chosen from a sideboard is told to the other
     * player instead (chosenCompanions).
     */
    void tellCompanions() {
        for (Player owner : reports.game.getRegisteredPlayers()) {
            chosenCompanions(owner);
            // Spec 0215: a deck with a sideboard, or a companion chosen from it
            // (its sideboard may now be empty), is never told this.
            if (!owner.getCardsIn(ZoneType.Sideboard).isEmpty() || hasCompanion(owner)) {
                continue;
            }
            Map<String, forge.item.PaperCard> one = new java.util.TreeMap<>();
            for (Card card : reports.game.getCardsInGame()) {
                if (card.getOwner() == owner && !card.isToken()
                        && card.getPaperCard() instanceof forge.item.PaperCard paper
                        && card.hasKeyword(forge.game.keyword.Keyword.COMPANION)) {
                    one.putIfAbsent(card.getName(), paper);
                }
            }
            if (one.isEmpty()) {
                continue;
            }
            List<forge.item.PaperCard> cards = new ArrayList<>(one.values());
            ActionReports.Report report = new ActionReports.Report(reports.keys.incrementAndGet(), owner, PlainWords.and(ReportWords.names(cards)),
                    ActionReports.Kind.NO_COMPANION, owner, cards.size(), List.of(), new java.util.HashMap<>(), false, -1, 0);
            report.chooser = owner;
            report.ante = List.copyOf(cards);
            reports.book.add(report.key, owner, report);
        }
    }

    /** Spec 0215 -- the owner has a chosen companion waiting in the command zone. */
    private static boolean hasCompanion(Player owner) {
        for (Card card : owner.getCardsIn(ZoneType.Command)) {
            if (ViewerSnapshot.isCompanion(card)) {
                return true;
            }
        }
        return false;
    }

    /**
     * Spec 0215 (Phase 12 Decision 90, S2 B) -- [owner] chose a companion
     * before the opening hands (the engine moved it to the command zone,
     * Player#assignCompanion): every other player is told, once, "Pat's
     * companion is Lurrus of the Dream-Den.", with the card itself (public:
     * CR 702.139a reveals it). The owner chose it and gets no window.
     */
    private void chosenCompanions(Player owner) {
        for (Card card : owner.getCardsIn(ZoneType.Command)) {
            if (!ViewerSnapshot.isCompanion(card)) {
                continue;
            }
            for (Player reader : reports.game.getRegisteredPlayers()) {
                if (reader == owner) {
                    continue;
                }
                List<ActionReports.Move> shown = new ArrayList<>();
                shown.add(new ActionReports.Move(card.getId(), owner, ZoneType.Command, ZoneType.Command, false));
                ActionReports.Report report = new ActionReports.Report(reports.keys.incrementAndGet(), owner, card.getName(), ActionReports.Kind.COMPANION, owner, 0,
                        shown, new java.util.HashMap<>(), false, -1, 0);
                report.chooser = owner;
                report.cantPay = ReportWords.companionWords(owner.getName(), card.getName());
                report.cards.put(card.getId(), card);
                reports.book.add(report.key, reader, report);
            }
        }
    }

    /**
     * Spec 0124 -- one ante card as the report shows it: face up (it is the
     * reader's own deck's), by its printing, never an id from the game (it
     * was never in it). MatchArt gives it its picture from the owner's deck.
     */
    static JsonObject anteCard(forge.item.PaperCard paper, int ownerSeat, String id) {
        JsonObject entry = new JsonObject();
        entry.addProperty("id", id);
        entry.addProperty("seat", ownerSeat);
        entry.addProperty("owner", ownerSeat);
        entry.addProperty("faceDown", false);
        entry.addProperty("known", true);
        entry.addProperty("name", paper.getName());
        if (paper.getEdition() != null && !paper.getEdition().isEmpty()) {
            entry.addProperty("printing", paper.getEdition() + "/" + paper.getCollectorNumber());
        }
        forge.card.CardRules rules = paper.getRules();
        if (rules != null) {
            forge.card.CardType type = rules.getType();
            entry.addProperty("kind", type.isCreature() ? "creature" : type.isLand() ? "land" : "other");
            entry.addProperty("types", String.valueOf(type));
            forge.card.mana.ManaCost cost = rules.getManaCost();
            if (cost != null && !cost.isNoCost()) {
                entry.addProperty("manaCost", cost.toString());
            }
        }
        entry.addProperty("to", "out");
        return entry;
    }
}
