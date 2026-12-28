package net.barnflix.proxic.worker.game.view;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonPrimitive;
import forge.game.Game;
import forge.game.GameEntity;
import forge.game.StaticEffect;
import forge.game.ability.AbilityFactory;
import forge.game.ability.ApiType;
import forge.game.card.Card;
import forge.game.combat.CombatUtil;
import forge.game.keyword.Keyword;
import forge.game.keyword.KeywordInterface;
import forge.game.player.Player;
import forge.game.spellability.SpellAbility;
import forge.game.staticability.StaticAbility;
import forge.game.staticability.StaticAbilityAdditionalActivations;
import forge.game.staticability.StaticAbilityCantAttackBlock;
import forge.game.staticability.StaticAbilityMode;
import forge.game.staticability.StaticAbilityMustAttack;
import forge.game.trigger.Trigger;
import forge.game.trigger.TriggerType;
import forge.game.zone.ZoneType;

import net.barnflix.proxic.worker.game.report.Copies;
import net.barnflix.proxic.worker.game.report.PlainWords;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Spec 0186 (Phase 12 Standard 6 step e; Decisions 49-52) -- the states of a
 * permanent the game did not send before, read from Forge's own state (never
 * a card's name or its rules text, ARCH-006), for the page's state sigils:
 *
 * <ul>
 * <li>can't attack, can't block, must attack, must be blocked (lure): the
 * statics and hidden keywords Forge's own combat checks read
 * (StaticAbilityCantAttackBlock, StaticAbilityMustAttack,
 * CombatUtil#attackerLureSatisfied);</li>
 * <li>goaded (by whom), detained, doesn't untap, exerted;</li>
 * <li>borrowed: controlled by someone other than its owner, with how long
 * and from what, only when the worker saw the effect that did it resolve, or
 * a lasting effect (Control Magic) gives it now -- never guessed;</li>
 * <li>monstrous, renowned, suspected, saddled;</li>
 * <li>a Class's level, a chosen colour or creature type, a chosen card
 * name (spec 0196) (known cards only);</li>
 * <li>leaves at a set time: unearthed, cast for dash, blitz or warp, or its
 * own end-step trigger that sacrifices or exiles it with no condition.</li>
 * <li>spec 0213 (Decision 87, {@link Lasting}): must block (the attackers and
 * the card that did it, public); perpetual changes and a changed text (known
 * cards only).</li>
 * </ul>
 *
 * All of it is public (Standard 6 item 11): each state is announced or seen
 * as it happens, on a permanent on the battlefield. The face-down branch of
 * the snapshot gets only the ones that say nothing of what the card is
 * ({@link #of} with {@code known} false: no Class level, no chosen colour,
 * type or name). Sent as one {@code states} object, only when the card has one, so
 * the per-card update (P11-D4) sends it only when it changes.
 */
public final class States {

    private States() {
    }

    /**
     * [card]'s states as the page reads them, or null for none. [known]: the
     * viewer may identify the card (the face-down branch passes false).
     */
    public static JsonObject of(Card card, Map<Player, Integer> seatOf, boolean known) {
        if (card == null || !card.isInPlay() || card.isPhasedOut()) {
            return null;
        }
        JsonObject out = new JsonObject();
        // Spec 0205 (B4-D1) -- each state read on its own: one read Forge
        // can't answer loses only its own sigil, said loudly (STUB-002),
        // never every sigil of the card silently, as one catch around them
        // all did.
        if (card.isCreature()) {
            read("combat", card, () -> combat(card, out));
            read("goaded", card, () -> {
                if (card.isGoaded()) {
                    JsonArray by = new JsonArray();
                    for (Player p : card.getGoaded()) {
                        by.add(seatOf.getOrDefault(p, 0));
                    }
                    out.add("goadedBy", by);
                }
            });
        }
        // Spec 0213 (Decision 87) -- must block: public, as the requirement
        // was announced (Hunt Down's targets) or is on the battlefield.
        read("mustBlock", card, () -> {
            JsonObject mustBlock = Lasting.mustBlock(card);
            if (mustBlock != null) {
                out.add("mustBlock", mustBlock);
            }
        });
        read("detained", card, () -> {
            if (card.isDetained()) {
                out.addProperty("detained", true);
            }
        });
        boolean[] exerted = {false};
        read("exerted", card, () -> {
            for (Player p : seatOf.keySet()) {
                exerted[0] |= card.isExertedBy(p);
            }
            if (exerted[0]) {
                out.addProperty("exerted", true);
            }
        });
        read("noUntap", card, () -> {
            String noUntap = noUntap(card, card.getController(), exerted[0]);
            if (noUntap != null) {
                out.addProperty("noUntap", noUntap);
            }
        });
        read("borrowed", card, () -> {
            JsonObject borrowed = borrowed(card, seatOf);
            if (borrowed != null) {
                out.add("borrowed", borrowed);
            }
        });
        read("monstrous", card, () -> {
            if (card.isMonstrous()) {
                out.addProperty("monstrous", true);
            }
            if (card.isRenowned()) {
                out.addProperty("renowned", true);
            }
            if (card.isSuspected()) {
                out.addProperty("suspected", true);
            }
            if (card.isSaddled()) {
                out.addProperty("saddled", true);
            }
        });
        read("leaves", card, () -> {
            JsonObject leaves = leaves(card);
            if (leaves != null) {
                out.add("leaves", leaves);
            }
        });
        if (known) {
            read("classLevel", card, () -> {
                if (card.getType().hasSubtype("Class") && card.getClassLevel() > 0) {
                    out.addProperty("classLevel", card.getClassLevel());
                }
            });
            read("chosen", card, () -> {
                JsonArray colours = new JsonArray();
                for (String c : card.getChosenColors()) {
                    if (c != null && !c.isBlank()) {
                        colours.add(c);
                    }
                }
                if (colours.size() > 0) {
                    out.add("chosenColors", colours);
                }
                String type = card.getChosenType();
                if (type != null && !type.isBlank()) {
                    out.addProperty("chosenType", type);
                }
                // Spec 0196: the card name it named (Pithing Needle, Meddling
                // Mage), announced as it was chosen; known cards only, like the
                // chosen colour and type.
                JsonArray names = new JsonArray();
                List<String> named = card.getNamedCards();
                if (named != null) {
                    for (String n : named) {
                        if (n != null && !n.isBlank() && !names.contains(new JsonPrimitive(n))) {
                            names.add(n);
                        }
                    }
                }
                if (names.size() > 0) {
                    out.add("chosenNames", names);
                }
            });
            // Spec 0197 (Decision 69, Canvas 23): a solved Case, a harnessed
            // card, a battle's protector, and the once-only abilities used.
            read("solved", card, () -> {
                if (card.isSolved()) {
                    out.addProperty("solved", true);
                }
                if (card.isHarnessed()) {
                    out.addProperty("harnessed", true);
                }
            });
            read("protector", card, () -> {
                if (card.isBattle()) {
                    Player protector = card.getProtectingPlayer();
                    Integer seat = protector == null ? null : seatOf.get(protector);
                    if (seat != null) {
                        out.addProperty("protector", seat);
                    }
                }
            });
            read("onceOnly", card, () -> {
                JsonArray once = onceOnly(card);
                if (once != null) {
                    out.add("onceOnly", once);
                }
            });
            // Spec 0213 (Decision 87): its perpetual changes, and the words a
            // text change replaced -- known cards only (what they change says
            // what the card is).
            read("perpetual", card, () -> {
                JsonArray perpetual = Lasting.perpetual(card);
                if (perpetual != null) {
                    out.add("perpetual", perpetual);
                }
            });
            read("changed", card, () -> {
                JsonObject changed = Lasting.changed(card);
                if (changed != null) {
                    out.add("changed", changed);
                }
            });
            // Spec 0218 (Phase 12 Decision 92, Q5 A): its stickers, oldest
            // first, with their sheets -- the name bar's word, the sticker
            // sigil and the close-up's Stickers section. Known cards only.
            read("stickers", card, () -> {
                JsonArray stickers = Stickers.onCard(card);
                if (stickers != null) {
                    out.add("stickers", stickers);
                }
            });
        }
        return out.size() == 0 ? null : out;
    }

    /** Each state read that failed, said once per kind of failure (not once per board). */
    private static final Set<String> SAID = java.util.concurrent.ConcurrentHashMap.newKeySet();

    /** How many state reads have failed (tests read it). */
    public static final java.util.concurrent.atomic.AtomicInteger FAILED = new java.util.concurrent.atomic.AtomicInteger();

    /**
     * Spec 0205 -- one state read; if Forge can't answer it, that sigil is
     * left out (a sigil is presentation) and the failure is said on the
     * worker's log, once per state and error, with the card.
     */
    public static void read(String what, Card card, Runnable reading) {
        try {
            reading.run();
        } catch (RuntimeException e) {
            FAILED.incrementAndGet();
            if (SAID.add(what + "|" + e.getClass().getName() + "|" + e.getMessage())) {
                System.err.println("States: the " + what + " state of " + card + " could not be read: " + e);
                e.printStackTrace();
            }
        }
    }

    // --- once-only abilities (spec 0197) ----------------------------------------

    /** The reminder Forge's scripts put after an exhaust or power-up ability. */
    private static final java.util.regex.Pattern ONCE_REMINDER = java.util.regex.Pattern.compile(
            "\\s*\\((?:Activate|Use) each (?:exhaust|power-up)[^)]*\\)", java.util.regex.Pattern.CASE_INSENSITIVE);

    /**
     * Spec 0197 (Decision 69): the card's exhaust and power-up abilities, each
     * {kind, text, used}, or null when none of them is used. Used is Forge's own
     * test for activating it again (SpellAbilityRestriction): its activations
     * this game -- the count lives on this card object, so it starts again when
     * the card changes zone -- against the limit any static allows
     * (StaticAbilityAdditionalActivations, 1 by default). Never per turn.
     */
    static JsonArray onceOnly(Card card) {
        JsonArray all = new JsonArray();
        boolean anyUsed = false;
        for (SpellAbility sa : card.getSpellAbilities()) {
            if (sa == null || !sa.isActivatedAbility() || !(sa.isExhaust() || sa.isPowerUp())) {
                continue;
            }
            int limit = StaticAbilityAdditionalActivations.getLimit(card, sa, card.getController());
            boolean used = sa.getActivationsThisGame() >= limit;
            anyUsed |= used;
            JsonObject one = new JsonObject();
            one.addProperty("kind", sa.isExhaust() ? "exhaust" : "powerUp");
            one.addProperty("text", onceText(sa, card));
            one.addProperty("used", used);
            all.add(one);
        }
        return anyUsed ? all : null;
    }

    /** "{2}{R}: Discard up to two cards, ..." -- the ability's own words, its keyword and reminder left out. */
    static String onceText(SpellAbility sa, Card card) {
        String text = sa.getDescription() == null ? "" : sa.getDescription().trim();
        text = PlainWords.named(text, card.getName());
        text = text.replaceFirst("^(?:Exhaust|Power-[Uu]p)\\s*[\u2014-]+\\s*", "");
        text = ONCE_REMINDER.matcher(text).replaceAll("").trim();
        return PlainWords.tidy(text);
    }

    // --- can't / must ---------------------------------------------------------

    /** The hidden keywords Forge's own combat checks read for "can't attack" and "can't block". */
    static final String CANT_ATTACK = "CARDNAME can't attack.";
    static final String CANT_BLOCK = "CARDNAME can't block.";
    static final String CANT_EITHER = "CARDNAME can't attack or block.";

    private static void combat(Card card, JsonObject out) {
        // Detained says "can't attack or block" itself (its own sigil).
        if (cantAttack(card)) {
            out.addProperty("cantAttack", true);
        }
        if (cantBlock(card)) {
            out.addProperty("cantBlock", true);
        }
        if (!StaticAbilityMustAttack.entitiesMustAttack(card).isEmpty()) {
            out.addProperty("mustAttack", true);
        }
        String lure = lure(card);
        if (lure != null) {
            out.addProperty("lure", lure);
        }
    }

    /**
     * Forge says [card] can't attack ANY of the defenders it could attack now
     * (StaticAbilityCantAttackBlock#applyCantAttackAbility, per defender), by
     * a static or a hidden keyword -- not by defender (the defender sigil says
     * that) and not by being detained (its own sigil). "Can't attack you" in a
     * game with no planeswalker is "can't attack" now; with one, it is not.
     */
    static boolean cantAttack(Card card) {
        if (card.hasKeyword(CANT_ATTACK) || card.hasKeyword(CANT_EITHER)) {
            return true;
        }
        Player controller = card.getController();
        if (controller == null) {
            return false;
        }
        List<GameEntity> defenders = new ArrayList<>();
        CombatUtil.getAllPossibleDefenders(controller).forEach(defenders::add);
        if (defenders.isEmpty()) {
            return false;
        }
        for (Card source : card.getGame().getCardsIn(ZoneType.STATIC_ABILITIES_SOURCE_ZONES)) {
            for (StaticAbility st : source.getStaticAbilities()) {
                if (!st.checkConditions(StaticAbilityMode.CantAttack) || st.isKeyword(Keyword.DEFENDER)) {
                    continue;
                }
                boolean all = true;
                for (GameEntity defender : defenders) {
                    if (!StaticAbilityCantAttackBlock.applyCantAttackAbility(st, card, defender)) {
                        all = false;
                        break;
                    }
                }
                if (all) {
                    return true;
                }
            }
        }
        return false;
    }

    /**
     * Forge says [card] can't block (StaticAbilityCantAttackBlock#applyCantBlockAbility
     * over the same cards as its cantBlock, or the hidden keywords CombatUtil
     * reads) -- not by decayed (its own sigil) and not by being detained.
     */
    static boolean cantBlock(Card card) {
        if (card.hasKeyword(CANT_BLOCK) || card.hasKeyword(CANT_EITHER)) {
            return true;
        }
        List<Card> sources = new ArrayList<>();
        sources.add(card);
        for (Card c : card.getGame().getCardsIn(ZoneType.STATIC_ABILITIES_SOURCE_ZONES)) {
            if (c != card) {
                sources.add(c);
            }
        }
        for (Card source : sources) {
            for (StaticAbility st : source.getStaticAbilities()) {
                if (!st.checkConditions(StaticAbilityMode.CantBlock) || st.isKeyword(Keyword.DECAYED)) {
                    continue;
                }
                if (StaticAbilityCantAttackBlock.applyCantBlockAbility(st, card)) {
                    return true;
                }
            }
        }
        return false;
    }

    /**
     * Must be blocked, as CombatUtil#attackerLureSatisfied reads it: "all"
     * (all creatures able to block it do so), "able" (it must be blocked if
     * able), "one" (by exactly one), "two" (by two or more), "by" (certain
     * creatures must block it), or null.
     */
    static String lure(Card card) {
        if (card.hasStartOfKeyword("All creatures able to block CARDNAME do so.")) {
            return "all";
        }
        if (card.hasStartOfKeyword("CARDNAME must be blocked by exactly one creature if able.")) {
            return "one";
        }
        if (card.hasStartOfKeyword("CARDNAME must be blocked by two or more creatures if able.")) {
            return "two";
        }
        if (card.hasStartOfKeyword("CARDNAME must be blocked if able.")) {
            return "able";
        }
        for (KeywordInterface k : card.getKeywords()) {
            String original = k.getOriginal();
            if (original != null && original.startsWith("MustBeBlockedByAll")) {
                return "all";
            }
            if (original != null && original.startsWith("MustBeBlockedBy ")) {
                return "by";
            }
        }
        return null;
    }

    /** The hidden keyword Forge's untap step reads (Card#canUntap, Untap#doUntap). */
    static final String NO_UNTAP_NEXT = "This card doesn't untap during your next untap step.";

    /**
     * "next": it won't untap during its controller's next untap step (Frost
     * Breath); "always": Forge's untap replacement says it doesn't untap there
     * (Mana Vault, Meekstone), asked as Forge's untap step asks
     * (Card#canUntap with that player, predicting). Only while it is tapped
     * (it matters only then; STUB-005), and not when exerted (its own sigil,
     * which Card#canUntap reads first).
     */
    static String noUntap(Card card, Player controller, boolean exerted) {
        if (!card.isTapped() || exerted || controller == null) {
            return null;
        }
        if (card.hasKeyword(NO_UNTAP_NEXT)) {
            return "next";
        }
        return card.canUntap(controller, true) ? null : "always";
    }

    // --- borrowed (D8c) ---------------------------------------------------------

    /**
     * Owner and controller differ: {"until": [...], "from": "Act of Treason"},
     * the parts only when known (an empty object when not). "until" holds
     * Forge's own LoseControl words (EOT, EndOfCombat,
     * UntilTheEndOfYourNextTurn, LeavesPlay, LoseControl, Untap,
     * UntilSourceUnattached), or "Static" for a lasting effect (Control
     * Magic). Who owns it is the card's `owner`, already sent.
     */
    static JsonObject borrowed(Card card, Map<Player, Integer> seatOf) {
        Player owner = card.getOwner();
        Player controller = card.getController();
        if (owner == null || controller == null || owner == controller) {
            // Spec 0236 (E16) -- back with its owner: that loan is over, and the next has its own card to name.
            Lends.of(card.getGame()).forget(card.getId());
            return null;
        }
        JsonObject out = new JsonObject();
        // A lasting effect holding it now (Control Magic) outlasts an earlier "until end of turn".
        Lend lend = byStatic(card);
        if (lend == null) {
            lend = Lends.of(card.getGame()).now(card);
        }
        if (lend != null) {
            if (!lend.until().isEmpty()) {
                JsonArray until = new JsonArray();
                lend.until().forEach(until::add);
                out.add("until", until);
            }
            if (lend.from() != null) {
                out.addProperty("from", lend.from());
            }
        }
        return out;
    }

    /** How a control change lasts, and the face-up card that made it. */
    record Lend(Player to, List<String> until, String from) {
    }

    /** The LoseControl words the page can say. */
    static final Set<String> UNTIL = Set.of("EOT", "EndOfCombat", "UntilTheEndOfYourNextTurn", "LeavesPlay",
            "LoseControl", "Untap", "UntilSourceUnattached");

    /** Forge's LoseControl param, kept to the words the page can say, in Forge's order. */
    static List<String> until(String loseControl) {
        List<String> out = new ArrayList<>();
        if (loseControl == null) {
            return out;
        }
        for (String each : loseControl.split(",")) {
            String w = each.trim();
            if (UNTIL.contains(w) && !out.contains(w)) {
                out.add(w);
            }
        }
        return out;
    }

    /** A lasting effect giving control of [card] now (Control Magic's static): its face-up source. */
    private static Lend byStatic(Card card) {
        for (StaticEffect effect : card.getGame().getStaticEffects().getEffects()) {
            if (!effect.hasParam("GainControl") || !effect.getAffectedCards().contains(card)) {
                continue;
            }
            Card source = effect.getSource();
            String from = source != null && !source.isFaceDown() ? source.getName() : null;
            return new Lend(card.getController(), List.of("Static"), from);
        }
        return null;
    }

    /**
     * Each game's record of the control changes the worker saw resolve:
     * card id -> who it went to, how long, and from what. Read only while
     * that player still controls it; dropped when the card moves.
     */
    static final class Lends {
        private static final Map<Game, Lends> BY_GAME =
                java.util.Collections.synchronizedMap(new java.util.WeakHashMap<>());
        private final Map<Integer, Lend> byCard = new java.util.concurrent.ConcurrentHashMap<>();

        static Lends of(Game game) {
            synchronized (BY_GAME) {
                return BY_GAME.computeIfAbsent(game, g -> new Lends());
            }
        }

        Lend now(Card card) {
            Lend lend = byCard.get(card.getId());
            return lend != null && lend.to() == card.getController() ? lend : null;
        }

        void record(int card, Lend lend) {
            byCard.put(card, lend);
        }

        void forget(int card) {
            byCard.remove(card);
        }

        void clear() {
            byCard.clear();
        }
    }

    /** Forge's events: a control change resolving is recorded; a card that moves is forgotten. */
    public static final class Listener {
        private final Game game;

        public Listener(Game game) {
            this.game = game;
        }

        @com.google.common.eventbus.Subscribe
        public void on(forge.game.event.GameEvent event) {
            if (event instanceof forge.game.event.GameEventSpellResolved resolved) {
                SpellAbility sa = Copies.resolved(game, resolved);
                recordControl(game, sa);
                // Spec 0213 -- must block, a text change, a perpetual change: their card.
                read("lasting", null, () -> Lasting.resolved(game, sa));
            } else if (event instanceof forge.game.event.GameEventCardChangeZone moved && moved.card() != null) {
                Lends.of(game).forget(moved.card().getId());
                Lasting.moved(game, moved.card().getId());
            } else if (event instanceof forge.game.event.GameEventTurnPhase began) {
                // Spec 0213 -- a step that begins after all was not skipped.
                Lasting.began(game, began.phase(), game.getPhaseHandler().getTurn());
            } else if (event instanceof forge.game.event.GameEventGameRestarted) {
                Lends.of(game).clear();
                Lasting.restarted(game);
            }
        }
    }

    /**
     * After [sa] resolved: each card it targeted to gain control of (as
     * PlayLog's line reads it) that its new controller now holds, with
     * LoseControl's words and the face-up source's name.
     */
    static void recordControl(Game game, SpellAbility sa) {
        for (SpellAbility part = sa; part != null; part = part.getSubAbility()) {
            if (part.getApi() != ApiType.GainControl || part.getTargets() == null) {
                continue;
            }
            Card host = part.getHostCard();
            String from = host != null && !host.isFaceDown() ? host.getName() : null;
            for (Card target : part.getTargets().getTargetCards()) {
                Card now = game.findById(target.getId());
                if (now == null || !now.isInPlay() || now.getOwner() == null || now.getController() == null
                        || now.getController() == now.getOwner()) {
                    continue;
                }
                Lends.of(game).record(now.getId(),
                        new Lend(now.getController(), until(part.getParam("LoseControl")), from));
            }
        }
    }

    // --- leaves at a set time -----------------------------------------------------

    /**
     * When it leaves and where to, only where Forge's state says so exactly:
     * {"at": "end", "to": "exile" | "hand" | "sacrifice"}. Unearthed (exiled
     * at the next end step); cast for dash (to the hand), blitz (sacrificed)
     * or warp (exiled) -- PermanentEffect marks those on the card; or its own
     * end-step trigger that sacrifices or exiles it, with no condition (Ball
     * Lightning, a token made "sacrifice it at end of turn" by AtEOTTrig).
     * Known limit (STUB-005): a delayed "at end of turn" made by another
     * card's effect (Sneak Attack, Kiki-Jiki) lives in Forge's private
     * delayed-trigger list, which the worker does not read (no reflection
     * without the owner's approval, VEND-004); it is not shown.
     */
    static JsonObject leaves(Card card) {
        String to = null;
        if (card.isUnearthed()) {
            to = "exile";
        } else {
            String cast = castFor(card);
            if ("Dash".equals(cast)) {
                to = "hand";
            } else if ("Blitz".equals(cast)) {
                to = "sacrifice";
            } else if ("Warp".equals(cast)) {
                to = "exile";
            } else {
                to = ownEndStep(card);
            }
        }
        if (to == null) {
            return null;
        }
        JsonObject out = new JsonObject();
        out.addProperty("at", "end");
        out.addProperty("to", to);
        return out;
    }

    /**
     * Spec 0205 (B4-D1) -- "Dash", "Blitz" or "Warp" when the card was cast
     * that way, else Forge's SVar. Measured with a real dash and blitz cast
     * (Gate 9 b4-dash.py): Forge's PermanentEffect first registers the
     * delayed trigger, which marks the card "EndOfTurnLeavePlay" = "AtEOT"
     * at one timestamp, then marks it "Dash" at a later one, and
     * Card#getSVar answers the EARLIEST mark -- "AtEOT" -- so the sigil never
     * came. The spell it was cast with is Forge's own fact (CardProperty's
     * "dashed" and "blitzed" read it the same way).
     */
    static String castFor(Card card) {
        SpellAbility cast = card.getCastSA();
        if (cast != null) {
            if (cast.isDash()) {
                return "Dash";
            }
            if (cast.isBlitz()) {
                return "Blitz";
            }
            if (cast.isWarp()) {
                return "Warp";
            }
        }
        return card.getSVar("EndOfTurnLeavePlay");
    }

    /** The trigger params an unconditional end-step "sacrifice / exile it" may carry. */
    private static final Set<String> PLAIN = Set.of("Mode", "Phase", "TriggerZones", "Execute",
            "TriggerDescription", "Secondary", "Static");

    /** Its own unconditional "at the beginning of the end step, sacrifice / exile it": where to. */
    private static String ownEndStep(Card card) {
        for (Trigger t : card.getTriggers()) {
            if (t.getMode() != TriggerType.Phase || !"End of Turn".equalsIgnoreCase(t.getParam("Phase"))
                    || !PLAIN.containsAll(t.getMapParams().keySet())) {
                continue;
            }
            Map<String, String> ability = abilityOf(card, t);
            if (ability == null || ability.containsKey("SubAbility") || ability.containsKey("ConditionCheckSVar")
                    || ability.containsKey("Optional")) {
                continue;
            }
            String api = ability.get("DB");
            if ("Sacrifice".equals(api) && ("Self".equals(ability.get("SacValid"))
                    || "Self".equals(ability.get("Defined")))) {
                return "sacrifice";
            }
            if ("ChangeZone".equals(api) && "Self".equals(ability.get("Defined"))
                    && "Exile".equals(ability.get("Destination"))) {
                return "exile";
            }
        }
        return null;
    }

    /** The trigger's ability as Forge's params, without making it (no Forge state changed). */
    private static Map<String, String> abilityOf(Card card, Trigger t) {
        SpellAbility over = t.getOverridingAbility();
        if (over != null) {
            Map<String, String> params = new java.util.HashMap<>(over.getMapParams());
            if (over.getApi() != null && !params.containsKey("DB")) {
                params.put("DB", over.getApi().name());
            }
            if (over.getSubAbility() != null) {
                params.put("SubAbility", "yes");
            }
            return params;
        }
        if (!t.hasParam("Execute")) {
            return null;
        }
        String script = card.getSVar(t.getParam("Execute"));
        if (script == null || script.isBlank()) {
            return null;
        }
        Map<String, String> params = new java.util.HashMap<>(AbilityFactory.getMapParams(script));
        if (!params.containsKey("DB") && params.containsKey("AB")) {
            params.put("DB", params.get("AB"));
        }
        return params;
    }

    /** For a test's eyes: the codes the page knows, in one place. */
    static final List<String> LURE = Arrays.asList("all", "able", "one", "two", "by");
}
