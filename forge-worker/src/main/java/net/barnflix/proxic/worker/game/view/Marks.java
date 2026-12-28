package net.barnflix.proxic.worker.game.view;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import forge.game.Game;
import forge.game.ability.ApiType;
import forge.game.card.Card;
import forge.game.keyword.KeywordInterface;
import forge.game.keyword.KeywordsChange;
import forge.game.spellability.SpellAbility;
import forge.game.staticability.StaticAbility;
import forge.game.staticability.StaticAbilityMode;
import forge.game.zone.ZoneType;

import net.barnflix.proxic.worker.game.report.Causes;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Spec 0085 -- what a permanent has gained, what it has lost, and what it is
 * holding, read from Forge's own state (never a card name, never rules
 * text). All of it is public: it is about a permanent on the table, and the
 * held cards are in exile, where the snapshot already lists them as each
 * viewer may see them.
 *
 * <ul>
 * <li>{@link #gained}: the keywords it has now that its face does not print
 * (Forge's continuous effects: Run Amok's trample, Heroic Intervention's
 * hexproof, Rancor's, Mother of Runes' protection). The titles are Forge's,
 * as `keywords` sends them.</li>
 * <li>{@link #unblockable}: a "can't be blocked" it was given (Rogue's
 * Passage, Distortion Strike): a CantBlockBy static that applies to it with
 * no blocker named, not printed on the card itself.</li>
 * <li>{@link #lostAll}: it has lost all its abilities (Humility, Turn to
 * Frog, Kenrith's Transformation): Forge's own "remove all" keyword change
 * on the card.</li>
 * <li>{@link #held}: the exiled cards it holds -- "until it leaves" (Banishing
 * Light, Oblivion Ring, Fiend Hunter), imprinted (Chrome Mox, Isochron
 * Scepter) or hidden away (Hideaway) -- as Forge links them
 * (Card#getExiledWith and the holder's own lists).</li>
 * </ul>
 */
public final class Marks {

    private Marks() {
    }

    /**
     * Spec 0178 (Decision 49 D1) -- haste matters on the battlefield this
     * turn: the creature came under its controller's control this turn
     * (Forge's raw summoning sickness) yet is not sick, because haste lets
     * it attack and tap. Off the battlefield, Forge's view still says
     * "first turn", so that never counts.
     */
    static boolean hasteMatters(boolean inPlay, boolean firstTurnControlled, boolean sick) {
        return inPlay && firstTurnControlled && !sick;
    }

    /** Forge's "Protection from from red" (KeywordWithType), as ViewerSnapshot fixes it. */
    private static final String DOUBLED_FROM = "Protection from from ";

    /** A keyword's title as the snapshot sends it, or null for none. */
    static String title(KeywordInterface keyword) {
        String title = keyword.getTitle();
        if (title != null && title.startsWith(DOUBLED_FROM)) {
            title = "Protection from " + title.substring(DOUBLED_FROM.length());
        }
        return title == null || title.isBlank() ? null : title;
    }

    /**
     * The titles in [now] that are not in [printed], in [now]'s order, once
     * each. Pure: the page marks these as gained.
     */
    static List<String> gainedTitles(List<String> now, Set<String> printed) {
        Set<String> out = new LinkedHashSet<>();
        for (String t : now) {
            if (t != null && !printed.contains(t)) {
                out.add(t);
            }
        }
        return new ArrayList<>(out);
    }

    /** The keywords [card] has now that its face does not print. */
    static JsonArray gained(Card card) {
        JsonArray out = new JsonArray();
        try {
            Set<String> printed = new LinkedHashSet<>();
            for (KeywordInterface k : card.getCurrentState().getIntrinsicKeywords()) {
                String t = title(k);
                if (t != null) {
                    printed.add(t);
                }
            }
            List<String> now = new ArrayList<>();
            for (KeywordInterface k : card.getUnhiddenKeywords()) {
                now.add(title(k));
            }
            gainedTitles(now, printed).forEach(out::add);
        } catch (RuntimeException e) {
            // A mark is presentation: if Forge's lists cannot be read, no mark.
            return new JsonArray();
        }
        return out;
    }

    /**
     * Spec 0182 (Standard 6 item 4, Decision 50 D3) -- one card that gives
     * [card] something: its id and name as this viewer may know them (null
     * when it may not), whether it is attached to [card] (an Aura or
     * Equipment: its tab), the keywords it gives (Forge's titles, in the
     * order [card] has them) and the power and toughness it adds.
     */
    record Given(String id, String name, boolean attached, List<String> keywords, int power, int toughness) {
    }

    /** The zones a giving card may be named from: every one but a hand and a library. */
    static boolean publicZone(ZoneType zone) {
        return zone == ZoneType.Battlefield || zone == ZoneType.Graveyard || zone == ZoneType.Exile
                || zone == ZoneType.Command || zone == ZoneType.Stack;
    }

    /**
     * What a source is called on the card it gives to: its own id and name
     * when it is somewhere public and face up; a face-down one keeps its id
     * (the board shows its back) but no name; one in a hand or a library, or
     * nowhere, gives no entry at all (null) -- the page then says "given by
     * an effect", never a guess. Pure, for MarksTest.
     */
    static String[] shownAs(int id, String name, ZoneType zone, boolean faceDown) {
        if (zone == null || !publicZone(zone)) {
            return null;
        }
        return new String[] {"card:" + id, faceDown ? null : name};
    }

    /** The entries as the snapshot sends them: empty parts left out, in the order given. Pure. */
    static JsonArray givenJson(List<Given> given) {
        JsonArray out = new JsonArray();
        for (Given g : given) {
            if (g.keywords().isEmpty() && g.power() == 0 && g.toughness() == 0) {
                continue;
            }
            JsonObject one = new JsonObject();
            one.addProperty("id", g.id());
            if (g.name() != null) {
                one.addProperty("name", g.name());
            }
            if (g.attached()) {
                one.addProperty("attached", true);
            }
            if (!g.keywords().isEmpty()) {
                JsonArray kw = new JsonArray();
                g.keywords().forEach(kw::add);
                one.add("keywords", kw);
            }
            if (g.power() != 0) {
                one.addProperty("power", g.power());
            }
            if (g.toughness() != 0) {
                one.addProperty("toughness", g.toughness());
            }
            out.add(one);
        }
        return out;
    }

    /** One source's parts while they are gathered. */
    private static final class Gathering {
        final Card source;
        final List<String> keywords = new ArrayList<>();
        int power;
        int toughness;

        Gathering(Card source) {
            this.source = source;
        }
    }

    /**
     * The card a static ability's change is shown as coming from: its host,
     * or for an effect Forge made (a command-zone effect card that is not an
     * emblem) the card that made it. Null when there is none.
     */
    private static Card sourceOf(StaticAbility st) {
        if (st == null) {
            return null;
        }
        Card host = st.getHostCard();
        if (host != null && host.isImmutable() && !host.isEmblem()) {
            host = host.getEffectSource();
        }
        return host;
    }

    /**
     * Spec 0182 -- who gives [card] what, read from Forge's own records,
     * never inferred: each keyword it has that a static ability of ANOTHER
     * card added (KeywordInterface#getStatic: Rancor, Goblin King, an
     * Equipment), and each power/toughness boost a static ability of another
     * card added (Card#getPTBoostTable, keyed by that ability's id:
     * Bonesplitter's +2/+0). A pump that resolved (Giant Growth: static id
     * 0), the card's own abilities and its keyword counters (its own static)
     * name no source. Public parts only (shownAs).
     */
    static JsonArray givenBy(Card card) {
        try {
            Map<Integer, Gathering> by = new LinkedHashMap<>();
            for (KeywordInterface k : card.getUnhiddenKeywords()) {
                Card source = sourceOf(k.getStatic());
                String t = title(k);
                if (source == null || t == null || source.getId() == card.getId()) {
                    continue;
                }
                List<String> kws = by.computeIfAbsent(source.getId(), x -> new Gathering(source)).keywords;
                if (!kws.contains(t)) {
                    kws.add(t);
                }
            }
            var boosts = card.getPTBoostTable();
            if (!boosts.isEmpty()) {
                Map<Long, StaticAbility> statics = null;
                for (var cell : boosts.cellSet()) {
                    long staticId = cell.getColumnKey();
                    if (staticId == 0) {
                        continue;
                    }
                    if (statics == null) {
                        statics = staticsById(card.getGame());
                    }
                    Card source = sourceOf(statics.get(staticId));
                    if (source == null || source.getId() == card.getId()) {
                        continue;
                    }
                    Gathering g = by.computeIfAbsent(source.getId(), x -> new Gathering(source));
                    g.power += cell.getValue().getLeft();
                    g.toughness += cell.getValue().getRight();
                }
            }
            List<Given> out = new ArrayList<>();
            for (Gathering gathered : by.values()) {
                // A static ability's host can be a copy Forge kept from an
                // earlier zone (no zone of its own); the card as it is now is
                // the one with the same id.
                Card now = card.getGame().getCardState(gathered.source, null);
                Card source = now != null ? now : gathered.source;
                String[] shown = shownAs(source.getId(), source.getName(),
                        source.getZone() == null ? null : source.getZone().getZoneType(), source.isFaceDown());
                if (shown == null) {
                    continue;
                }
                boolean attached = source.getEntityAttachedTo() != null
                        && source.getEntityAttachedTo().getId() == card.getId()
                        && source.getEntityAttachedTo() instanceof Card;
                out.add(new Given(shown[0], shown[1], attached, gathered.keywords, gathered.power,
                        gathered.toughness));
            }
            return givenJson(out);
        } catch (RuntimeException e) {
            // A mark is presentation: if Forge's records cannot be read, no source.
            return new JsonArray();
        }
    }

    /**
     * Spec 0187 (Standard 6 item 6, Decision 50 D5) -- the timestamps of the
     * changes a resolved effect made to [card] (Forge's static id 0: Giant
     * Growth's +3/+3, Seasoned Dungeoneer's protection, Mutavault's 2/2), in
     * Forge's three tables. Causes records who made each as it happens.
     */
    public static Set<Long> resolvedStamps(Card card) {
        Set<Long> out = new java.util.TreeSet<>();
        for (var cell : card.getPTBoostTable().cellSet()) {
            if (cell.getColumnKey() == 0) {
                out.add(cell.getRowKey());
            }
        }
        for (var cell : card.getChangedCardKeywords().cellSet()) {
            if (cell.getColumnKey() == 0) {
                out.add(cell.getRowKey());
            }
        }
        for (var cell : card.getSetPTTable().cellSet()) {
            if (cell.getColumnKey() == 0) {
                out.add(cell.getRowKey());
            }
        }
        return out;
    }

    /**
     * Spec 0187 -- how long a resolved change lasts, from the ability part's
     * own Duration (Forge's addUntilCommand): none is until end of turn. Only
     * the kinds a player reads plainly; any other (Permanent, Perpetual, an
     * upkeep, a step) is null -- left out, never guessed. [whose]: the
     * ability's controller, [host]: its card, for the kinds that name them.
     * Pure, for MarksTest.
     */
    static String untilWords(String duration, String whose, String host) {
        if (duration == null) {
            return "until end of turn";
        }
        return switch (duration) {
            case "UntilEndOfCombat" -> "until end of combat";
            case "UntilYourNextTurn" -> whose == null ? null : "until " + whose + "'s next turn";
            case "UntilTheEndOfYourNextTurn" -> whose == null ? null : "until the end of " + whose + "'s next turn";
            case "UntilHostLeavesPlay" -> host == null ? null : "for as long as " + host + " stays on the battlefield";
            default -> null;
        };
    }

    /** The ability kinds whose Duration says how long their change lasts. */
    private static final Set<ApiType> LASTING = Set.of(ApiType.Pump, ApiType.PumpAll, ApiType.Protection,
            ApiType.ProtectionAll, ApiType.Animate, ApiType.AnimateAll, ApiType.Debuff);

    /**
     * Spec 0187 -- how long the change [sa] made lasts: the Duration of its
     * parts that make such changes (a later "then it gains trample" part
     * included). When they differ, or none of its parts is such a kind, null:
     * which part made which change is not known, so nothing is said.
     */
    public static String untilOf(SpellAbility sa) {
        Set<String> durations = new LinkedHashSet<>();
        int parts = 0;
        for (SpellAbility part = sa; part != null; part = part.getSubAbility()) {
            if (part.getApi() != null && LASTING.contains(part.getApi())) {
                parts++;
                durations.add(String.valueOf(part.getParam("Duration")));
            }
        }
        if (parts == 0 || durations.size() != 1) {
            return null;
        }
        String duration = durations.iterator().next();
        Card host = sa.getHostCard();
        return untilWords("null".equals(duration) ? null : duration,
                sa.getActivatingPlayer() == null ? null : sa.getActivatingPlayer().getName(),
                host == null || host.isFaceDown() ? null : host.getName());
    }

    /**
     * Spec 0187 -- what a resolving [sa] is called as the maker of a change:
     * "Giant Growth", "Seasoned Dungeoneer's trigger", "Mutavault's ability",
     * "a copy of Giant Growth". Null for a face-down card's (hidden).
     */
    public static String makerOf(SpellAbility sa) {
        Card host = sa == null ? null : sa.getHostCard();
        if (host == null || host.isFaceDown()) {
            return null;
        }
        String what = sa.isSpell() ? host.getName()
                : host.getName() + (sa.isTrigger() ? "'s trigger" : "'s ability");
        return sa.isCopied() ? "a copy of " + what : what;
    }

    /** One resolved change while it is gathered, by its timestamp. */
    private static final class Pumped {
        int power;
        int toughness;
        final List<String> keywords = new ArrayList<>();
    }

    private static JsonArray pair(int p, int t) {
        JsonArray out = new JsonArray();
        out.add(p);
        out.add(t);
        return out;
    }

    /**
     * Spec 0187 (Decision 50 D5) -- the parts of [card]'s power and toughness
     * that Forge keeps apart, for the close-up's "Power and toughness" lines.
     * Every number is Forge's own: <ul>
     * <li>`counters`: what its counters add (Card#getPowerBonusFromCounters);</li>
     * <li>`own`: what its own static abilities add (Wolfir Silverheart's own
     * +4/+4 while paired);</li>
     * <li>`set`: a value set by an effect (Humility's 1/1, Mutavault's 2/2, a
     * characteristic-defining star: `own`), and who set it when known;</li>
     * <li>`switched`: its power and toughness are switched;</li>
     * <li>`pumps`: each resolved change (Giant Growth's +3/+3, a protection),
     * oldest first, with who made it and how long it lasts when Causes
     * recorded that as it happened -- never inferred.</li></ul>
     * Boosts from other cards' statics are in `givenBy`. Empty when it has
     * none of these. Public, as the permanent is.
     */
    static JsonObject pt(Card card, Causes causes) {
        JsonObject out = new JsonObject();
        try {
            int cp = card.getPowerBonusFromCounters();
            int ct = card.getToughnessBonusFromCounters();
            if (cp != 0 || ct != 0) {
                out.add("counters", pair(cp, ct));
            }
            Map<Long, StaticAbility> statics = null;
            Map<Long, Pumped> pumps = new java.util.TreeMap<>();
            int op = 0;
            int ot = 0;
            for (var cell : card.getPTBoostTable().cellSet()) {
                if (cell.getColumnKey() == 0) {
                    Pumped p = pumps.computeIfAbsent(cell.getRowKey(), x -> new Pumped());
                    p.power += cell.getValue().getLeft();
                    p.toughness += cell.getValue().getRight();
                    continue;
                }
                if (statics == null) {
                    statics = staticsById(card.getGame());
                }
                Card source = sourceOf(statics.get(cell.getColumnKey()));
                if (source != null && source.getId() == card.getId()) {
                    op += cell.getValue().getLeft();
                    ot += cell.getValue().getRight();
                }
            }
            if (op != 0 || ot != 0) {
                out.add("own", pair(op, ot));
            }
            Set<String> has = new LinkedHashSet<>();
            for (KeywordInterface k : card.getUnhiddenKeywords()) {
                has.add(title(k));
            }
            for (var cell : card.getChangedCardKeywords().cellSet()) {
                if (cell.getColumnKey() != 0 || cell.getValue().getKeywords() == null) {
                    continue;
                }
                for (KeywordInterface k : cell.getValue().getKeywords()) {
                    String t = title(k);
                    if (t != null && has.contains(t)) {
                        List<String> kws = pumps.computeIfAbsent(cell.getRowKey(), x -> new Pumped()).keywords;
                        if (!kws.contains(t)) {
                            kws.add(t);
                        }
                    }
                }
            }
            JsonObject set = setBy(card, causes);
            if (set != null) {
                out.add("set", set);
            }
            if (card.getAmountOfKeyword("CARDNAME's power and toughness are switched") % 2 != 0) {
                out.addProperty("switched", true);
            }
            JsonArray made = new JsonArray();
            for (Map.Entry<Long, Pumped> each : pumps.entrySet()) {
                Pumped p = each.getValue();
                if (p.power == 0 && p.toughness == 0 && p.keywords.isEmpty()) {
                    continue;
                }
                JsonObject one = new JsonObject();
                if (p.power != 0) {
                    one.addProperty("power", p.power);
                }
                if (p.toughness != 0) {
                    one.addProperty("toughness", p.toughness);
                }
                if (!p.keywords.isEmpty()) {
                    JsonArray kw = new JsonArray();
                    p.keywords.forEach(kw::add);
                    one.add("keywords", kw);
                }
                // Spec 0218 (Q5 A) -- an ability sticker's keyword names the sticker.
                String sticker = Stickers.fromStamp(card, each.getKey());
                Causes.Made by = sticker != null || causes == null ? null : causes.madeOf(card, each.getKey());
                if (sticker != null) {
                    one.addProperty("from", sticker);
                    one.addProperty("sticker", true);
                } else if (by != null && by.from() != null) {
                    one.addProperty("from", by.from());
                }
                if (by != null && by.until() != null) {
                    one.addProperty("until", by.until());
                }
                made.add(one);
            }
            if (made.size() > 0) {
                out.add("pumps", made);
            }
        } catch (RuntimeException e) {
            // Presentation: if Forge's records cannot be read, no parts (the
            // close-up then shows the printed and total lines only).
            return new JsonObject();
        }
        return out;
    }

    /**
     * Spec 0187 -- a power or toughness an effect SET (Forge's layer 7a/7b
     * tables, read in Forge's own order: the latest wins), with who set it:
     * `own` for its own characteristic-defining ability or static, `from` for
     * another card's static (as givenBy names it) or a recorded resolved
     * effect. Null when nothing sets it.
     */
    private static JsonObject setBy(Card card, Causes causes) {
        if (card.getSetPTTable().isEmpty() && card.getSetPTCharacterDefiningTable().isEmpty()) {
            return null;
        }
        Integer power = null;
        Integer toughness = null;
        boolean own = false;
        String from = null;
        boolean sticker = false;
        Map<Long, StaticAbility> statics = null;
        List<Map.Entry<Boolean, com.google.common.collect.Table.Cell<Long, Long,
                org.apache.commons.lang3.tuple.Pair<Integer, Integer>>>> cells = new ArrayList<>();
        card.getSetPTCharacterDefiningTable().cellSet().forEach(c -> cells.add(Map.entry(true, c)));
        card.getSetPTTable().cellSet().forEach(c -> cells.add(Map.entry(false, c)));
        for (var each : cells) {
            var cell = each.getValue();
            if (cell.getValue().getLeft() == null && cell.getValue().getRight() == null) {
                continue;
            }
            if (cell.getValue().getLeft() != null) {
                power = cell.getValue().getLeft();
            }
            if (cell.getValue().getRight() != null) {
                toughness = cell.getValue().getRight();
            }
            own = false;
            from = null;
            sticker = false;
            if (each.getKey()) {
                own = true;
            } else if (cell.getColumnKey() == 0 && Stickers.fromStamp(card, cell.getRowKey()) != null) {
                // Spec 0218 (Q5 A) -- a size sticker sets the base power and toughness.
                from = Stickers.fromStamp(card, cell.getRowKey());
                sticker = true;
            } else if (cell.getColumnKey() == 0) {
                Causes.Made by = causes == null ? null : causes.madeOf(card, cell.getRowKey());
                from = by == null ? null : by.from();
            } else {
                if (statics == null) {
                    statics = staticsById(card.getGame());
                }
                Card source = sourceOf(statics.get(cell.getColumnKey()));
                if (source != null && source.getId() == card.getId()) {
                    own = true;
                } else if (source != null) {
                    Card now = card.getGame().getCardState(source, null);
                    Card shown = now != null ? now : source;
                    String[] as = shownAs(shown.getId(), shown.getName(),
                            shown.getZone() == null ? null : shown.getZone().getZoneType(), shown.isFaceDown());
                    from = as == null ? null : as[1];
                }
            }
        }
        if (power == null && toughness == null) {
            return null;
        }
        JsonObject out = new JsonObject();
        if (power != null) {
            out.addProperty("power", power);
        }
        if (toughness != null) {
            out.addProperty("toughness", toughness);
        }
        if (own) {
            out.addProperty("own", true);
        } else if (from != null) {
            out.addProperty("from", from);
        }
        if (sticker) {
            out.addProperty("sticker", true);
        }
        return out;
    }

    /** Every static ability in the zones Forge reads them from, by id. */
    private static Map<Long, StaticAbility> staticsById(Game game) {
        Map<Long, StaticAbility> out = new LinkedHashMap<>();
        for (Card c : game.getCardsIn(ZoneType.STATIC_ABILITIES_SOURCE_ZONES)) {
            for (StaticAbility st : c.getStaticAbilities()) {
                out.put((long) st.getId(), st);
            }
        }
        return out;
    }

    /**
     * True when a "can't be blocked" applies to [card] that it was given: a
     * CantBlockBy static whose attacker is this card, that names no blocker
     * (so no creature at all can block it), and that is not the card's own
     * printed ability (Phantom Warrior's is in the close-up, not marked).
     * Known limit (STUB-005): "can't be blocked except by..." and "by more
     * than one" are not marked -- they name blockers.
     */
    static boolean unblockable(Card card) {
        try {
            Game game = card.getGame();
            List<Card> sources = new ArrayList<>();
            sources.add(card);
            for (Card c : game.getCardsIn(ZoneType.STATIC_ABILITIES_SOURCE_ZONES)) {
                if (c != card) {
                    sources.add(c);
                }
            }
            for (Card source : sources) {
                for (StaticAbility st : source.getStaticAbilities()) {
                    if (!st.checkConditions(StaticAbilityMode.CantBlockBy)) {
                        continue;
                    }
                    if (st.hasParam("ValidBlocker") || st.hasParam("ValidBlockerRelative")
                            || st.hasParam("ValidAttackerRelative") || st.hasParam("ValidDefender")) {
                        continue;
                    }
                    if (!st.matchesValidParam("ValidAttacker", card)) {
                        continue;
                    }
                    if (st.getHostCard() == card && st.isIntrinsic()) {
                        continue;
                    }
                    return true;
                }
            }
        } catch (RuntimeException e) {
            return false;
        }
        return false;
    }

    /** True when Forge has removed all of [card]'s abilities (a "remove all" keyword change). */
    static boolean lostAll(Card card) {
        try {
            for (KeywordsChange change : card.getChangedCardKeywords().values()) {
                if (change.isRemoveAllKeywords()) {
                    return true;
                }
            }
        } catch (RuntimeException e) {
            return false;
        }
        return false;
    }

    /** One card in exile and how the game links it to a permanent, for [holdersOf]. */
    record Link(int card, int holder, boolean untilLeaves, boolean imprinted, boolean moved) {
    }

    /**
     * Each holder's held cards, in exile order: a card is held when the game
     * says it is (exiled "until it leaves", imprinted) or when the holder's
     * own ability moved it there from anywhere but a graveyard (Oblivion
     * Ring, Fiend Hunter, Hideaway, Karn). A graveyard eaten by Bojuka Bog or
     * Scavenging Ooze, and a creature spell's delve, are not held: Forge
     * records them on the card too, and they were never "held".
     */
    static Map<Integer, List<Integer>> holdersOf(List<Link> links, Set<Integer> onTable) {
        Map<Integer, List<Integer>> out = new LinkedHashMap<>();
        for (Link l : links) {
            if (!onTable.contains(l.holder()) || l.holder() == l.card()) {
                continue;
            }
            if (l.untilLeaves() || l.imprinted() || l.moved()) {
                out.computeIfAbsent(l.holder(), k -> new ArrayList<>()).add(l.card());
            }
        }
        return out;
    }

    /** Whether [sa] moved a card into exile from a zone that is not a graveyard. */
    private static boolean movedNotFromGraveyard(SpellAbility sa) {
        if (sa == null || sa.isSpell()) {
            return false;
        }
        ApiType api = sa.getApi();
        if (api != ApiType.ChangeZone && api != ApiType.ChangeZoneAll && api != ApiType.Dig
                && api != ApiType.DigUntil) {
            return false;
        }
        String origin = sa.hasParam("Origin") ? sa.getParam("Origin") : "";
        return !origin.contains("Graveyard");
    }

    /** Every battlefield permanent's held cards ("card:N" ids), by holder id. */
    static Map<Integer, JsonArray> held(Game game) {
        Map<Integer, JsonArray> out = new LinkedHashMap<>();
        try {
            Map<Integer, Card> table = new LinkedHashMap<>();
            for (Card c : game.getCardsIn(ZoneType.Battlefield)) {
                table.put(c.getId(), c);
            }
            List<Link> links = new ArrayList<>();
            for (Card c : game.getCardsIn(ZoneType.Exile)) {
                Card with = c.getExiledWith();
                if (with == null) {
                    continue;
                }
                Card holder = table.get(with.getId());
                if (holder == null) {
                    continue;
                }
                links.add(new Link(c.getId(), holder.getId(),
                        holder.getUntilLeavesBattlefield().contains(c),
                        holder.getImprintedCards().contains(c),
                        movedNotFromGraveyard(c.getExiledSA())));
            }
            for (Map.Entry<Integer, List<Integer>> e : holdersOf(links, table.keySet()).entrySet()) {
                JsonArray ids = new JsonArray();
                e.getValue().forEach(id -> ids.add("card:" + id));
                out.put(e.getKey(), ids);
            }
        } catch (RuntimeException e) {
            return new LinkedHashMap<>();
        }
        return out;
    }
}
