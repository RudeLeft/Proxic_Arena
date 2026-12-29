package net.barnflix.proxic.worker.game.report;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import forge.game.Game;
import forge.game.ability.AbilityKey;
import forge.game.card.Card;
import forge.game.player.Player;
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;

import net.barnflix.proxic.worker.game.view.Marks;

/**
 * What caused what, read from Forge's own events as they
 * happen, never worked out afterwards from the board.
 *
 * Three things a player could not see before:
 * <ul>
 *   <li>where a counter came from ("+1/+1 from Ajani's Pridemate's
 *       trigger: RudeLeft gained 1 life (Soul Warden)") -- the stack
 *       object RESOLVING when Forge put the counter on;</li>
 *   <li>why a trigger on the stack triggered -- the triggering objects
 *       Forge stored on it;</li>
 *   <li>the cards a player was shown (Goblin Ringleader's four), with
 *       where each went once the reveal's effect finished.</li>
 * </ul>
 *
 * Public information only, except reveals, which are kept per seat and
 * filled only by the controller Forge told (MatchController#reveal):
 * Forge calls that on the controller of each player entitled to see.
 */
public final class Causes {

    /** How many counter origins a card keeps, newest last. */
    private static final int ORIGINS_KEPT = 4;

    private final java.util.Map<Integer, java.util.Deque<JsonObject>> counterFrom =
            new java.util.concurrent.ConcurrentHashMap<>();

    /**
     * Who made a resolved change (Forge's static id 0) and how
     * long it lasts, as recorded when Forge made it; both null when it was
     * made outside a resolution or before the record began (said as "an
     * effect", never guessed).
     */
    public record Made(String from, String until) {}

    private static final Made UNKNOWN = new Made(null, null);

    /** Card id -> each resolved change's timestamp -> who made it. */
    private final java.util.Map<Integer, java.util.Map<Long, Made>> made =
            new java.util.concurrent.ConcurrentHashMap<>();

    /**
     * Forge's timestamp when a board was last read: a change
     * stamped at or before it existed then, so a later resolution cannot
     * claim it.
     */
    private volatile long floor;

    /** A player's last life gain and what was resolving then. */
    private record Gain(int amount, String by) {}

    private final java.util.Map<Player, Gain> lastGain =
            java.util.Collections.synchronizedMap(new java.util.IdentityHashMap<>());

    /** One reveal, as one seat was shown it. */
    private static final class Reveal {
        final long key;
        final String title;
        final java.util.List<Integer> cards;
        /** Where each card went, fixed once the revealing effect finished. */
        java.util.Map<Integer, String> settled;
        /**
         * Where each card was as it was shown, for a reveal no effect made (a
         * cost): what an effect after it does with the card in secret is not
         * this seat's to know. Null while an effect resolves: it settles it.
         */
        java.util.Map<Integer, String> shownIn;
        /** Each card's face as this seat was first shown it. */
        java.util.Map<Integer, JsonObject> faces;

        /** Who revealed them and why, for a reveal paid as a cost. */
        final Told told;

        /** The turn it was made in: 0 before the game began. */
        final int turn;

        /** The cards are this seat's own (it revealed them). */
        final boolean own;

        Reveal(long key, String title, java.util.List<Integer> cards, Told told, int turn, boolean own) {
            this.key = key;
            this.title = title;
            this.cards = cards;
            this.told = told;
            this.turn = turn;
            this.own = own;
        }
    }

    /**
     * A reveal with its sentence: the seat that
     * revealed, the card it was for, "Pat revealed Llanowar Elves from their
     * hand", and why ("to cast Wren's Run Vanquisher for {1}{G} instead of
     * {4}{G}"). The page shows it as a report.
     * The owner's choice: [colour] a colour the report shows as its
     * plate ("white", a Specialize card's chosen colour), or null; [inPlace]
     * the cards changed where they are (specialized, flipped, turned face
     * up), so no card carries a "where it went" tag.
     */
    public record Told(int by, String source, String said, String why, String colour, boolean inPlace) {
        public Told(int by, String source, String said, String why) {
            this(by, source, said, why, null, false);
        }
    }

    private final java.util.Map<Integer, Reveal> reveals = new java.util.concurrent.ConcurrentHashMap<>();
    private final java.util.concurrent.atomic.AtomicLong revealKeys = new java.util.concurrent.atomic.AtomicLong();

    private final Game game;

    private final Shuffled mixed;

    /** Who did what, with this reveal's numbering. */
    private final ActionReports actions;

    public Causes(Game game) {
        this.game = game;
        this.mixed = new Shuffled(game);
        this.actions = new ActionReports(game, revealKeys);
    }

    public ActionReports actions() {
        return actions;
    }

    /** Forge's events, as it fires them (on the game thread). */
    public final class Listener {
        @com.google.common.eventbus.Subscribe
        public void on(forge.game.event.GameEvent event) {
            mixed.on(event);
            if (event instanceof forge.game.event.GameEventCardChangeZone moved && moved.card() != null
                    && moved.from() != null && moved.from().zoneType() == forge.game.zone.ZoneType.Battlefield) {
                forgetCounters(moved.card().getId());
            }
            if (event instanceof forge.game.event.GameEventCardCounters counted
                    && counted.newValue() > counted.oldValue()) {
                noteCounter(counted);
            } else if (event instanceof forge.game.event.GameEventPlayerLivesChanged lives
                    && lives.newLives() > lives.oldLives()) {
                Player who = playerOf(lives.player());
                if (who != null) {
                    lastGain.put(who, new Gain(lives.newLives() - lives.oldLives(), resolvingName()));
                }
            } else if (event instanceof forge.game.event.GameEventCardStatsChanged stats) {
                noteMade(stats);
            } else if (event instanceof forge.game.event.GameEventSpellResolved) {
                settleReveals();
            } else if (event instanceof forge.game.event.GameEventTurnBegan) {
                settleReveals();
                // A plain reveal is not cleared at the turn
                // line: it stays until its seat closes it (#closed), as the
                // report windows do. Appetite for Brains on a
                // hand with nothing to take shows Alice Bob's hand, and her
                // turn passing at once would take it away unread. A
                // reveal made before the game began (Chancellor of the Annex
                // from an opening hand) is kept through the first
                // turn, until the second begins.
                int now = game.getPhaseHandler().getTurn();
                reveals.values().removeIf(reveal -> reveal.turn == 0 && now > 1);
                // The pulse is kept: a cleanup discard exiled by two Leylines
                // is followed by the next turn before any board is sent. The
                // page pulses once per key.
            }
        }
    }

    private Player playerOf(forge.game.player.PlayerView view) {
        for (Player each : game.getRegisteredPlayers()) {
            if (each.getView().equals(view)) {
                return each;
            }
        }
        return null;
    }

    /** The card whose spell or ability is resolving now, or null. */
    private String resolvingName() {
        if (!game.getStack().isResolving() || game.getStack().isEmpty()) {
            return null;
        }
        SpellAbility sa = game.getStack().peekAbility();
        return sa == null || sa.getHostCard() == null ? null : PlainWords.said(sa.getHostCard());
    }

    private void noteCounter(forge.game.event.GameEventCardCounters counted) {
        String from = null;
        if (game.getStack().isResolving() && !game.getStack().isEmpty()) {
            SpellAbility sa = game.getStack().peekAbility();
            if (sa != null && sa.getHostCard() != null) {
                String host = PlainWords.said(sa.getHostCard());
                String what = sa.isSpell() ? host : host + (sa.isTrigger() ? "'s trigger" : "'s ability");
                String why = why(sa);
                from = why == null ? what : what + ": " + why;
            }
        }
        if (from == null) {
            // Not from anything on the stack: a card that entered with
            // counters, a cost, a state-based action. Forge says no more.
            return;
        }
        JsonObject origin = new JsonObject();
        origin.addProperty("counter", String.valueOf(counted.type()));
        origin.addProperty("added", counted.newValue() - counted.oldValue());
        origin.addProperty("from", from);
        java.util.Deque<JsonObject> kept =
                counterFrom.computeIfAbsent(counted.card().getId(), id -> new java.util.ArrayDeque<>());
        synchronized (kept) {
            kept.addLast(origin);
            while (kept.size() > ORIGINS_KEPT) {
                kept.removeFirst();
            }
        }
    }

    /**
     * Forge changed these cards' power, toughness or abilities:
     * each resolved change (static id 0) not seen before is recorded with
     * the spell or ability resolving now (PumpEffect, ProtectEffect and the
     * rest fire this event as they apply) -- or as unknown outside a
     * resolution.
     */
    private void noteMade(forge.game.event.GameEventCardStatsChanged stats) {
        Made by = UNKNOWN;
        if (game.getStack().isResolving() && !game.getStack().isEmpty()) {
            SpellAbility sa = game.getStack().peekAbility();
            if (sa != null) {
                by = new Made(Marks.makerOf(sa), Marks.untilOf(sa));
            }
        }
        for (forge.game.card.CardView view : stats.cards()) {
            Card card = view == null ? null : game.findById(view.getId());
            if (card != null) {
                claim(card, by);
            }
        }
    }

    /** [card]'s resolved changes not recorded yet are [by]'s, if made since the last board. */
    private void claim(Card card, Made by) {
        java.util.Map<Long, Made> kept = made.computeIfAbsent(card.getId(),
                id -> new java.util.concurrent.ConcurrentHashMap<>());
        try {
            for (long stamp : Marks.resolvedStamps(card)) {
                kept.putIfAbsent(stamp, stamp > floor ? by : UNKNOWN);
            }
        } catch (RuntimeException e) {
            // Forge's tables changing as they are read: these stay unknown.
        }
    }

    /**
     * Who made [card]'s resolved change stamped [stamp], or null
     * when not known. A change seen first here (made without the event) is
     * kept as unknown, so no later resolution claims it; records of changes
     * Forge has since ended are dropped.
     */
    public Made madeOf(Card card, long stamp) {
        java.util.Map<Long, Made> kept = made.computeIfAbsent(card.getId(),
                id -> new java.util.concurrent.ConcurrentHashMap<>());
        Made by = kept.putIfAbsent(stamp, UNKNOWN);
        return by == null || by == UNKNOWN ? null : by;
    }

    /** A board is being read: drop ended changes and raise the floor. */
    public void boardRead() {
        floor = game.getTimestamp();
        made.forEach((id, kept) -> {
            Card card = game.findById(id);
            if (card == null) {
                made.remove(id);
            } else {
                try {
                    kept.keySet().retainAll(Marks.resolvedStamps(card));
                } catch (RuntimeException e) {
                    // Forge's tables changing as they are read: kept until the next board.
                }
            }
        });
    }

    /** It left the battlefield: its counters are gone, unless it keeps them (Skullbriar). */
    private void forgetCounters(int id) {
        Card now = game.findById(id);
        if (now == null || now.getCounters().isEmpty()) {
            counterFrom.remove(id);
        }
    }

    /** Where this card's counters came from, oldest first; null when unknown. */
    public JsonArray counterOrigins(Card card) {
        java.util.Deque<JsonObject> kept = counterFrom.get(card.getId());
        if (kept == null) {
            return null;
        }
        JsonArray out = new JsonArray();
        synchronized (kept) {
            kept.forEach(origin -> out.add(origin.deepCopy()));
        }
        return out;
    }

    /**
     * Why a trigger triggered, in a player's words -- from the objects
     * Forge stored on it when it triggered. The common kinds are said
     * plainly; any other kind in Forge's own words. Null for a spell or
     * an activated ability, which nothing "caused".
     */
    public String why(SpellAbility sa) {
        if (sa == null || !sa.isTrigger() || sa.getTrigger() == null) {
            return null;
        }
        try {
            Object player = sa.getTriggeringObject(AbilityKey.Player);
            Object card = sa.getTriggeringObject(AbilityKey.Card);
            // A move into a hand or a
            // library, or of a face-down card, is no one else's to read: the
            // engine's note names the card ("Zone Changer: ..."), and this
            // sentence is sent to both seats. Said not at all.
            if (hiddenMove(sa.getTrigger().getMode(), sa.getTrigger().getParam("Destination"), card,
                    sa.getTriggeringObject(AbilityKey.Origin))) {
                return null;
            }
            switch (sa.getTrigger().getMode()) {
                case LifeGained -> {
                    Object amount = sa.getTriggeringObject(AbilityKey.LifeAmount);
                    if (player instanceof Player gainer && amount != null) {
                        Gain gain = lastGain.get(gainer);
                        String by = gain != null && gain.by() != null && String.valueOf(gain.amount()).equals(String.valueOf(amount))
                                ? " (" + gain.by() + ")" : "";
                        return gainer.getName() + " gained " + amount + " life" + by;
                    }
                }
                case ChangesZone, ChangesZoneAll -> {
                    if (card instanceof Card moved) {
                        String to = sa.getTrigger().getParam("Destination");
                        String from = sa.getTrigger().getParam("Origin");
                        if ("Battlefield".equals(to)) {
                            return PlainWords.capital(PlainWords.said(moved)) + " entered the battlefield";
                        }
                        if ("Graveyard".equals(to) && "Battlefield".equals(from)) {
                            return PlainWords.capital(PlainWords.said(moved)) + " died";
                        }
                    }
                }
                case Attacks -> {
                    Object attacker = sa.getTriggeringObject(AbilityKey.Attacker);
                    if (attacker instanceof Card attacking) {
                        return PlainWords.capital(PlainWords.said(attacking)) + " attacked";
                    }
                }
                case SpellCast, SpellCastOrCopy -> {
                    if (card instanceof Card cast) {
                        return PlainWords.capital(PlainWords.said(cast)) + " was cast";
                    }
                }
                case Drawn -> {
                    if (card instanceof Card drawn && drawn.getOwner() != null) {
                        return drawn.getOwner().getName() + " drew a card";
                    }
                }
                default -> {
                    // Forge's own words, below.
                }
            }
            String forge = sa.getTrigger().getImportantStackObjects(sa);
            if (forge == null || forge.isBlank()) {
                return null;
            }
            // Forge's card numbers ("Soul Warden (65)") are not for players.
            String plain = forge.replaceAll("\\s*\\(\\d+\\)", "").trim();
            // Never Forge's labels.
            Player controller = sa.getActivatingPlayer();
            return whyWords(sa.getTrigger().getMode().name(), labelled(plain),
                    "True".equalsIgnoreCase(sa.getTrigger().getParam("CombatDamage")),
                    sa.getTrigger().getParam("Phase"), controller == null ? null : controller.getName());
        } catch (RuntimeException e) {
            // A trigger kind with objects shaped otherwise: say nothing
            // rather than something wrong.
            return null;
        }
    }

    /**
     * Whether a zone-change trigger's cause would name a card
     * that is hidden from someone: the card ([moved], the trigger's
     * Card object) face down, as it moved or now, or now in a hand or a
     * library having come from a zone nobody else sees ([origin], the
     * engine's zone name; a card bounced from the battlefield was public);
     * for a trigger on several cards (ChangesZoneAll), a [destination] that
     * is a hand or a library, or none given. Any other kind of trigger: false.
     */
    boolean hiddenMove(forge.game.trigger.TriggerType mode, String destination, Object moved, Object origin) {
        if (mode != forge.game.trigger.TriggerType.ChangesZone && mode != forge.game.trigger.TriggerType.ChangesZoneAll) {
            return false;
        }
        if (mode == forge.game.trigger.TriggerType.ChangesZoneAll) {
            return destination == null || destination.contains("Hand") || destination.contains("Library");
        }
        if (!(moved instanceof Card card)) {
            return destination == null || destination.contains("Hand") || destination.contains("Library");
        }
        Card now = game.getCardState(card, null);
        if (card.isFaceDown() || (now != null && now.isFaceDown())) {
            return true;
        }
        String from = origin == null ? "" : String.valueOf(origin);
        if (from.equals("Battlefield") || from.equals("Graveyard") || from.equals("Stack")
                || (from.equals("Exile") && !card.isFaceDown())) {
            return false;
        }
        Card where = now != null ? now : card;
        return where.getZone() != null
                && (where.getZone().is(ZoneType.Hand) || where.getZone().is(ZoneType.Library));
    }

    /** A reveal tray's title: "Revealed by Goblin Ringleader". */
    static String revealedBy(String card) {
        return "Revealed by " + card;
    }

    /** Forge's labels in a trigger's stored objects (Trigger*.getImportantStackObjects), longest first. */
    private static final java.util.regex.Pattern LABEL = java.util.regex.Pattern.compile(
            "(?:^|,\\s*|\\s+)(Damage Source|Damaged|Amount|Removed from|Zone Changer|Player|Card|Phase|Mutates|Room"
                    + "|Source|Target|Attackers|Attacker|Defenders|Defender|Blockers|Blocker|Cause|Spell|Activator"
                    + "|Sacrificed|Destroyed|Counter Type|Cards|Life Amount|Transformer|Discarded|Explorer)\\s*:\\s*");

    /** "Damage Source: Grizzly Bears, Damaged: Bob, Amount: 2" -> {Damage Source=Grizzly Bears, Damaged=Bob, Amount=2}. */
    static java.util.Map<String, String> labelled(String forge) {
        java.util.Map<String, String> out = new java.util.LinkedHashMap<>();
        if (forge == null) {
            return out;
        }
        java.util.regex.Matcher m = LABEL.matcher(forge);
        String label = null;
        int from = 0;
        while (m.find()) {
            if (label != null) {
                out.put(label, forge.substring(from, m.start()).replaceAll("[,\\s]+$", "").trim());
            } else if (m.start() > 0 && !forge.substring(0, m.start()).isBlank()) {
                out.put("", forge.substring(0, m.start()).replaceAll("[,\\s]+$", "").trim());
            }
            label = m.group(1);
            from = m.end();
        }
        if (label != null) {
            out.put(label, forge.substring(from).replaceAll("[,\\s]+$", "").trim());
        } else if (!forge.isBlank()) {
            out.put("", forge.trim());
        }
        return out;
    }

    /**
     * Why a trigger triggered, from the
     * objects Forge stored, in our words: "Grizzly Bears dealt combat damage
     * to Bob", "A counter was removed from Invasion of Zendikar", "Alice
     * unlocked a door of Grand Entryway", "Bob took the initiative", "It is
     * Alice's upkeep", "Trumpeting Gnarr mutated", "Alice entered Trapped
     * Entry", "Lightning Bolt targeted The Serpent Society", "Goblin Token
     * moved". [mode] the trigger's mode (TriggerType's name); [phase] its
     * Phase param; [controller] the trigger's controller. Any other kind:
     * the values alone, never the labels; null for nothing.
     */
    static String whyWords(String mode, java.util.Map<String, String> f, boolean combat, String phase,
            String controller) {
        String player = f.get("Player");
        switch (mode == null ? "" : mode) {
            case "DamageDone", "DamageDoneOnce", "DamageDoneOnceByController" -> {
                String source = f.get("Damage Source");
                String damaged = f.get("Damaged");
                if (source != null && damaged != null) {
                    String amount = f.get("Amount");
                    return source + " dealt " + (combat ? "combat damage"
                            : amount != null && amount.matches("\\d+") ? amount + " damage" : "damage") + " to " + damaged;
                }
            }
            case "CounterRemoved", "CounterRemovedOnce" -> {
                String from = f.get("Removed from");
                if (from != null) {
                    String amount = f.get("Amount");
                    int n = amount != null && amount.matches("\\d+") ? Integer.parseInt(amount) : 1;
                    return n == 1 ? "A counter was removed from " + from
                            : PlainWords.capitalNumber(n) + " counters were removed from " + from;
                }
            }
            case "UnlockDoor" -> {
                String card = f.get("Card");
                if (player != null && card != null) {
                    return player + " unlocked a door of " + card.split(" // ", 2)[0];
                }
            }
            case "TakesInitiative" -> {
                if (player != null && !player.isBlank()) {
                    return player + " took the initiative";
                }
            }
            case "BecomeMonarch" -> {
                if (player != null && !player.isBlank()) {
                    return player + " became the monarch";
                }
            }
            case "Phase" -> {
                String whose = f.get("Phase");
                if (whose != null && !whose.isBlank()) {
                    String step = phase == null ? null : Skips.stepWords(phase.split(",", 2)[0]);
                    return "It is " + whose + "'s " + (step == null ? "turn" : step);
                }
            }
            case "Mutates" -> {
                String card = f.get("Mutates");
                if (card != null) {
                    return card + " mutated";
                }
            }
            case "RoomEntered" -> {
                String room = f.get("Room");
                if (room != null) {
                    return (controller == null ? "A player" : controller) + " entered " + room;
                }
            }
            case "BecomesTarget", "BecomesTargetOnce" -> {
                String source = f.get("Source");
                String target = f.get("Target");
                if (source != null && target != null) {
                    return source + " targeted " + target;
                }
            }
            default -> {
                // The values alone, below.
            }
        }
        String changer = f.get("Zone Changer");
        if (changer != null && !changer.isBlank()) {
            return changer + " moved";
        }
        java.util.List<String> values = new java.util.ArrayList<>();
        for (String value : f.values()) {
            if (value != null && !value.isBlank()) {
                values.add(value);
            }
        }
        return values.isEmpty() ? null : String.join(", ", values);
    }

    /**
     * Identical replacement effects that applied without a
     * question (two Leylines of the Void exiling a card): their permanents,
     * which the page pulses gold as the card moves. The latest only; a new
     * key each time. Was a grey notice ("they do the same thing here...").
     */
    private record Pulse(long key, java.util.List<Integer> cards) {}

    private volatile Pulse pulse;
    private final java.util.concurrent.atomic.AtomicLong pulseKeys = new java.util.concurrent.atomic.AtomicLong();

    public void sameReplaced(java.util.List<Card> hosts) {
        java.util.List<Integer> ids = new java.util.ArrayList<>();
        for (Card host : hosts) {
            if (host != null && !ids.contains(host.getId())) {
                ids.add(host.getId());
            }
        }
        if (!ids.isEmpty()) {
            pulse = new Pulse(pulseKeys.incrementAndGet(), java.util.List.copyOf(ids));
        }
    }

    /**
     * The latest pulse, as the cards' ids that are face up on the battlefield
     * now -- public, so the same for every viewer -- or null.
     */
    public JsonObject pulseFor() {
        Pulse now = pulse;
        if (now == null) {
            return null;
        }
        JsonArray cards = new JsonArray();
        for (int id : now.cards()) {
            Card card = game.findById(id);
            if (card != null && card.isInZone(ZoneType.Battlefield) && !card.isFaceDown()) {
                cards.add("card:" + id);
            }
        }
        if (cards.isEmpty()) {
            return null;
        }
        JsonObject out = new JsonObject();
        out.addProperty("key", "pulse:" + now.key());
        out.add("cards", cards);
        return out;
    }

    /**
     * A seat was shown these cards. The title is a cost reveal's sentence
     * ([told]), else names what showed them -- the card
     * resolving -- or, outside a resolution, Forge's own words.
     */
    public void revealed(int seat, java.util.List<Integer> cardIds, String forgeWords, Told told, boolean own) {
        if (cardIds.isEmpty()) {
            return;
        }
        // (test 3) a card shown while an effect resolves:
        // that effect's report window carries a hidden fact and stays.
        actions.revealedNow(seat, cardIds);
        String by = resolvingName();
        // "Revealed by Goblin Ringleader".
        String title = told != null ? told.said() : by != null ? revealedBy(by) : forgeWords;
        Reveal reveal = new Reveal(revealKeys.incrementAndGet(), title, java.util.List.copyOf(cardIds), told,
                game.getPhaseHandler().getTurn(), own);
        if (!game.getStack().isResolving()) {
            reveal.shownIn = placesOf(reveal);
        }
        reveals.put(seat, reveal);
    }

    /**
     * The owner's choice: a plain reveal of [seat]'s own cards that
     * another seat was shown too (Goblin Ringleader's four: Forge reveals to
     * every player) is the other player's tray only; the one who revealed
     * them sees them on the table. A look shown to this seat alone (a peek)
     * stays: nobody else was shown it. So does a reveal whose cards went
     * back into the library (the top card shown and left there): the other
     * player knows it, and so must the one who revealed it.
     */
    private boolean shownToAnother(int seat, Reveal reveal) {
        if (!reveal.own) {
            return false;
        }
        for (int id : reveal.cards) {
            Card card = game.findById(id);
            if (card == null || card.getZone() == null || card.getZone().is(ZoneType.Library)) {
                return false;
            }
        }
        for (java.util.Map.Entry<Integer, Reveal> other : reveals.entrySet()) {
            if (other.getKey() != seat && other.getValue().turn == reveal.turn
                    && new java.util.HashSet<>(other.getValue().cards).equals(new java.util.HashSet<>(reveal.cards))) {
                return true;
            }
        }
        return false;
    }

    /**
     * [seat] closed its window, which showed everything up to
     * [upTo] (the stamp reveals share with the reports): its reveal, when no
     * newer, is gone from its next boards.
     */
    public void closed(int seat, long upTo) {
        reveals.computeIfPresent(seat, (at, reveal) -> closes(reveal.key, upTo) ? null : reveal);
    }

    /** The newest stamp given to a reveal or a report so far. */
    public long latestStamp() {
        return revealKeys.get();
    }

    /** Whether closing up to [upTo] closes the reveal stamped [key]. */
    public static boolean closes(long key, long upTo) {
        return key <= upTo;
    }

    /** The revealing effect finished: where each card went is now fixed. */
    private void settleReveals() {
        try {
            settleEach();
        } finally {
            mixed.clear();
        }
    }

    private void settleEach() {
        for (Reveal reveal : reveals.values()) {
            if (reveal.settled == null) {
                java.util.Map<Integer, String> where = placesOf(reveal);
                if (reveal.shownIn != null) {
                    where.replaceAll((id, now) -> ReportReader.publicZone(now) && !game.findById(id).isFaceDown() ? now
                            : reveal.shownIn.get(id));
                }
                reveal.settled = where;
            }
        }
    }

    private java.util.Map<Integer, String> placesOf(Reveal reveal) {
        java.util.Map<Integer, String> where = new java.util.HashMap<>();
        for (int id : reveal.cards) {
            where.put(id, whereIs(id, reveal.cards));
        }
        return where;
    }

    /**
     * Where a card is now: a zone, and for a library its top or bottom --
     * counting the other revealed cards: Goblin Ringleader puts the rest on
     * the bottom TOGETHER, so a card with only revealed cards below it is
     * on the bottom too.
     */
    private String whereIs(int id, java.util.List<Integer> revealed) {
        Card card = game.findById(id);
        if (card == null || card.getZone() == null) {
            return null;
        }
        ZoneType zone = card.getZone().getZoneType();
        if (zone == ZoneType.Library) {
            if (mixed.holds(id)) {
                return "shuffled";
            }
            java.util.List<Card> library = new java.util.ArrayList<>(card.getZone().getCards());
            int at = library.indexOf(card);
            boolean belowAllRevealed = library.subList(at + 1, library.size()).stream()
                    .allMatch(other -> revealed.contains(other.getId()));
            boolean aboveAllRevealed = library.subList(0, at).stream()
                    .allMatch(other -> revealed.contains(other.getId()));
            if (aboveAllRevealed == belowAllRevealed) {
                // In the middle, or a library of nothing but these cards:
                // which end is not knowable from where it lies.
                return "library";
            }
            return aboveAllRevealed ? "top" : "bottom";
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

    /**
     * This seat's latest reveal, for its snapshot, or null (also when it
     * is the seat's own cards shown to the other: #shownToAnother). The cards are
     * described as SHOWN to this seat (Forge revealed them to it), and
     * each carries where it went once that is settled.
     */
    public JsonObject revealFor(int seat, java.util.function.Function<Card, JsonObject> shown) {
        Reveal reveal = reveals.get(seat);
        if (reveal == null || shownToAnother(seat, reveal)) {
            return null;
        }
        JsonObject out = new JsonObject();
        out.addProperty("key", "reveal:" + reveal.key);
        // The newer of a reveal and a report is the one shown.
        out.addProperty("stamp", reveal.key);
        out.addProperty("title", reveal.title);
        if (reveal.told != null) {
            out.addProperty("by", reveal.told.by());
            out.addProperty("source", reveal.told.source());
            out.addProperty("said", reveal.told.said());
            if (reveal.told.why() != null) {
                out.addProperty("why", reveal.told.why());
            }
            // The owner's choice: the chosen colour's plate.
            if (reveal.told.colour() != null) {
                JsonArray marks = new JsonArray();
                JsonObject mark = new JsonObject();
                mark.addProperty("kind", "color");
                mark.addProperty("color", reveal.told.colour());
                marks.add(mark);
                out.add("marks", marks);
            }
        }
        boolean inPlace = reveal.told != null && reveal.told.inPlace();
        JsonArray cards = new JsonArray();
        int n = 0;
        // (E11, HID-001) the faces as they were SHOWN, read once:
        // read again at every board, they would follow the cards (one put back
        // and played face down, or changed, since).
        if (reveal.faces == null) {
            java.util.Map<Integer, JsonObject> faces = new java.util.HashMap<>();
            for (int id : reveal.cards) {
                Card card = game.findById(id);
                if (card != null) {
                    JsonObject face = shown.apply(card);
                    ActionReports.withoutCardIds(face);
                    faces.put(id, face);
                }
            }
            reveal.faces = faces;
        }
        for (int id : reveal.cards) {
            JsonObject face = reveal.faces.get(id);
            if (face == null) {
                continue;
            }
            JsonObject entry = face.deepCopy();
            // NOT the card's own id: a revealed card can go back into a hand,
            // and its id there would let this viewer follow that very card
            // (the hidden-hand gate caught it). The tray needs
            // only its face and where it went.
            entry.addProperty("id", "revealed:" + reveal.key + ":" + n++);
            // A card that changed in place went nowhere: no "-> battlefield".
            String to = reveal.settled == null || inPlace ? null : reveal.settled.get(id);
            if (to != null) {
                entry.addProperty("to", to);
            }
            cards.add(entry);
        }
        out.add("cards", cards);
        return out;
    }
}
