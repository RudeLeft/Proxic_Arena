package net.barnflix.proxic.worker.game.view;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import forge.card.MagicColor;
import forge.game.Game;
import forge.game.ability.AbilityUtils;
import forge.game.ability.ApiType;
import forge.game.card.Card;
import forge.card.CardType;
import forge.game.card.perpetual.PerpetualAbilities;
import forge.game.card.perpetual.PerpetualColors;
import forge.game.card.perpetual.PerpetualIncorporate;
import forge.game.card.perpetual.PerpetualInterface;
import forge.game.card.perpetual.PerpetualKeywords;
import forge.game.card.perpetual.PerpetualManaCost;
import forge.game.card.perpetual.PerpetualNewPT;
import forge.game.card.perpetual.PerpetualPTBoost;
import forge.game.card.perpetual.PerpetualTypes;
import forge.game.phase.PhaseType;
import forge.game.player.Player;
import forge.game.replacement.ReplacementEffect;
import forge.game.replacement.ReplacementType;
import forge.game.spellability.AbilitySub;
import forge.game.spellability.SpellAbility;
import forge.game.staticability.StaticAbilityMustBlock;
import forge.game.zone.Zone;
import forge.game.zone.ZoneType;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Spec 0213 (Phase 12 Decision 87, Canvas 36 Q4-Q5) -- the lasting changes the
 * game did not send before, read from Forge's own state (never a card's name or
 * its rules text, ARCH-006; no Forge change, VEND-001):
 *
 * <ul>
 * <li><b>must block</b>: the attackers this creature must block if able
 * ({@code Card#getMustBlockCards}, Hunt Down; Forge clears them at cleanup), or
 * "blocks each combat if able" (Forge's own {@code StaticAbilityMustBlock});</li>
 * <li><b>perpetual</b>: each perpetual change the card carries
 * ({@code Card#getPerpetual}, Davriel's Withering), in every zone;</li>
 * <li><b>changed text</b>: the colour and basic land type words a text change
 * replaced ({@code Card#getChangedTextColorWords} / {@code ...TypeWords}, Mind
 * Bend);</li>
 * <li><b>skipped steps</b>: a step whose beginning a replacement took this turn
 * (Eon Hub; Forge's {@code PhaseHandler} skips it and fires no event).</li>
 * </ul>
 *
 * The card that did it is never guessed: it is recorded only as the spell or
 * ability that made the change resolves (the event the worker already hears,
 * {@code GameEventSpellResolved}), and only when that spell or ability is of
 * the kind that makes the change (a MustBlock part; a ChangeText part, also one
 * of a "choose one"'s choices; a part lasting "Perpetual"), and named only face
 * up in a public zone (PlayerStates#said). How long a text change lasts is the
 * changing part's own Duration ("Permanent": for the rest of the game).
 */
public final class Lasting {

    private Lasting() {
    }

    /** One game's records. */
    static final class Book {
        /** card id -> the card that made it block (null: unnamed). */
        final Map<Integer, String> mustBlockFrom = new java.util.concurrent.ConcurrentHashMap<>();
        /** The turn [mustBlockFrom] is about. */
        volatile int mustBlockTurn = -1;
        /** card id -> the words it changed, and from what and how long. */
        final Map<Integer, Text> text = new java.util.concurrent.ConcurrentHashMap<>();
        /** a perpetual change's timestamp -> the card that made it ("" unnamed). */
        final Map<Long, String> perpetualFrom = new java.util.concurrent.ConcurrentHashMap<>();
        /** The steps skipped in [skippedTurn], in order. */
        final List<Skipped> skipped = java.util.Collections.synchronizedList(new ArrayList<>());
        volatile int skippedTurn = -1;
        /** The cards that gave each player an extra turn still to come, the first given first. */
        final Map<Player, List<Card>> extraTurns = new java.util.HashMap<>();
        /** The combat phases added to the turn [combatTurn]. */
        int combats;
        int combatTurn = -1;
    }

    /** The words a text change left, from what and how long (both may be null). */
    record Text(Map<String, String> words, String from, String how) {
    }

    /** A step skipped this turn: Forge's phase name, and the card whose replacement took it (null: unnamed). */
    record Skipped(String phase, Card by) {
    }

    private static final Map<Game, Book> BY_GAME =
            java.util.Collections.synchronizedMap(new java.util.WeakHashMap<>());

    static Book of(Game game) {
        synchronized (BY_GAME) {
            return BY_GAME.computeIfAbsent(game, g -> new Book());
        }
    }

    // --- recording ----------------------------------------------------------------

    /** Every part of [sa]: its sub-abilities, and a "choose one"'s choices with theirs. */
    static List<SpellAbility> parts(SpellAbility sa) {
        List<SpellAbility> out = new ArrayList<>();
        java.util.ArrayDeque<SpellAbility> todo = new java.util.ArrayDeque<>();
        if (sa != null) {
            todo.add(sa);
        }
        while (!todo.isEmpty() && out.size() < 64) {
            SpellAbility part = todo.poll();
            if (part == null || out.contains(part)) {
                continue;
            }
            out.add(part);
            if (part.getSubAbility() != null) {
                todo.add(part.getSubAbility());
            }
            for (List<AbilitySub> list : part.getAdditionalAbilityLists().values()) {
                todo.addAll(list);
            }
        }
        return out;
    }

    /** [card]'s name, if it can be said (face up in a public zone), else null. */
    static String said(Card card) {
        Card named = named(card);
        return named == null ? null : named.getName();
    }

    /** [card], or for an effect the card that made it, if it can be said (face up in a public zone), else null. */
    private static Card named(Card card) {
        if (card == null) {
            return null;
        }
        Card named = card.isImmutable() && card.getEffectSource() != null ? card.getEffectSource() : card;
        Zone zone = named.getZone();
        if (!PlayerStates.said(zone == null ? null : zone.getZoneType(), named.isFaceDown())
                || named.getName() == null || named.getName().isEmpty() || named.isImmutable()) {
            return null;
        }
        return named;
    }

    /** After [sa] resolved: the changes of the kinds it makes, recorded with its card. */
    static void resolved(Game game, SpellAbility sa) {
        if (game == null || sa == null) {
            return;
        }
        added(game, sa);
        List<SpellAbility> parts = parts(sa);
        boolean mustBlock = parts.stream().anyMatch(p -> p.getApi() == ApiType.MustBlock);
        List<SpellAbility> textParts = parts.stream().filter(p -> p.getApi() == ApiType.ChangeText).toList();
        boolean perpetual = parts.stream().anyMatch(p -> "Perpetual".equals(p.getParam("Duration")));
        if (!mustBlock && textParts.isEmpty() && !perpetual) {
            return;
        }
        String from = said(sa.getHostCard());
        Book book = of(game);
        // Spec 0236 (E16) -- Forge clears "must block" at cleanup: last turn's card is not this turn's.
        int turn = game.getPhaseHandler().getTurn();
        if (mustBlock && book.mustBlockTurn != turn) {
            book.mustBlockFrom.clear();
            book.mustBlockTurn = turn;
        }
        if (mustBlock || !textParts.isEmpty()) {
            String how = textHow(textParts);
            for (Card card : game.getCardsIn(ZoneType.Battlefield)) {
                if (mustBlock && !card.getMustBlockCards().isEmpty() && !book.mustBlockFrom.containsKey(card.getId())) {
                    book.mustBlockFrom.put(card.getId(), from == null ? "" : from);
                }
                if (!textParts.isEmpty()) {
                    Map<String, String> words = words(card);
                    Text was = book.text.get(card.getId());
                    if (!words.isEmpty() && (was == null || !was.words().equals(words))) {
                        book.text.put(card.getId(), new Text(words, from, how));
                    }
                }
            }
        }
        if (perpetual) {
            for (Card card : game.getCardsInGame()) {
                for (PerpetualInterface p : card.getPerpetual()) {
                    book.perpetualFrom.putIfAbsent(p.getTimestamp(), from == null ? "" : from);
                }
            }
        }
    }

    /** Spec 0252 -- the extra turns and combat phases [sa] just added, with its card. */
    private static void added(Game game, SpellAbility sa) {
        Book book = of(game);
        for (SpellAbility part = sa; part != null; part = part.getSubAbility()) {
            if (part.getApi() == ApiType.AddTurn) {
                Iterable<Player> who = part.usesTargeting()
                        ? part.getTargets().getTargetPlayers()
                        : AbilityUtils.getDefinedPlayers(part.getHostCard(), part.getParam("Defined"), part);
                int turns = AbilityUtils.calculateAmount(part.getHostCard(), part.getParam("NumTurns"), part);
                synchronized (book.extraTurns) {
                    for (Player player : who) {
                        book.extraTurns.computeIfAbsent(player, p -> new ArrayList<>())
                                .addAll(java.util.Collections.nCopies(turns, part.getHostCard()));
                    }
                }
            } else if (part.getApi() == ApiType.AddPhase && "Combat".equals(part.getParam("ExtraPhase"))
                    && part.metConditions()) {
                int turn = game.getPhaseHandler().getTurn();
                int more = part.hasParam("NumPhases")
                        ? AbilityUtils.calculateAmount(part.getHostCard(), part.getParam("NumPhases"), part) : 1;
                synchronized (book) {
                    book.combats = (book.combatTurn == turn ? book.combats : 0) + more;
                    book.combatTurn = turn;
                }
            }
        }
    }

    /** The text parts' one Duration, as the page says it (PlayerStates#how), or null when they differ. */
    static String textHow(List<SpellAbility> textParts) {
        String how = null;
        boolean first = true;
        for (SpellAbility part : textParts) {
            String each = PlayerStates.how(part.getParam("Duration"));
            if (first) {
                how = each;
                first = false;
            } else if (!java.util.Objects.equals(how, each)) {
                return null;
            }
        }
        return how;
    }

    /** A card moved: what was recorded for that object no longer holds (a perpetual change does, by its timestamp). */
    static void moved(Game game, int cardId) {
        Book book = of(game);
        book.mustBlockFrom.remove(cardId);
        book.text.remove(cardId);
    }

    /** The game began again: nothing recorded holds. */
    static void restarted(Game game) {
        synchronized (BY_GAME) {
            BY_GAME.remove(game);
        }
    }

    /**
     * Forge chose [chosen] to apply (MovesWatch#replacementChosen): a step's
     * beginning replaced is that step skipped this turn (PhaseHandler#onPhaseBegin
     * -- the phase is already the one beginning). Taken back if the step then
     * begins after all ({@link #began}).
     */
    public static void replaced(Game game, ReplacementEffect chosen) {
        if (game == null || chosen == null || chosen.getMode() != ReplacementType.BeginPhase) {
            return;
        }
        PhaseType phase = game.getPhaseHandler().getPhase();
        if (phase == null) {
            return;
        }
        Book book = of(game);
        int turn = game.getPhaseHandler().getTurn();
        synchronized (book.skipped) {
            if (book.skippedTurn != turn) {
                book.skipped.clear();
                book.skippedTurn = turn;
            }
            String name = phase.name();
            if (book.skipped.stream().noneMatch(s -> s.phase().equals(name))) {
                book.skipped.add(new Skipped(name, named(chosen.getHostCard())));
            }
        }
    }

    /** A step began (GameEventTurnPhase): it was not skipped after all. */
    static void began(Game game, PhaseType phase, int turn) {
        if (game == null || phase == null) {
            return;
        }
        Book book = of(game);
        synchronized (book.skipped) {
            if (book.skippedTurn == turn) {
                book.skipped.removeIf(s -> s.phase().equals(phase.name()));
            }
        }
    }

    // --- reading -----------------------------------------------------------------------

    /**
     * The cards behind [player]'s [waiting] extra turns, each once. The turn
     * given last is taken first (CR 500.7), so a turn already taken was the
     * last one's.
     */
    static List<Card> extraTurns(Game game, Player player, int waiting) {
        Book book = of(game);
        synchronized (book.extraTurns) {
            List<Card> by = book.extraTurns.getOrDefault(player, List.of());
            if (by.size() > waiting) {
                by.subList(waiting, by.size()).clear();
            }
            return by.stream().distinct().toList();
        }
    }

    /**
     * Combat phases still to come this turn past the one under way (or, before
     * any, past the turn's own). Whether there is one is Forge's
     * (PhaseHandler#hasExtraPhaseAfter); how many, the ones seen added less the
     * ones begun.
     */
    static int extraCombats(Game game) {
        forge.game.phase.PhaseHandler phases = game.getPhaseHandler();
        boolean waiting = java.util.Arrays.stream(PhaseType.values())
                .anyMatch(after -> phases.hasExtraPhaseAfter(after, PhaseType.COMBAT_BEGIN));
        if (!waiting) {
            return 0;
        }
        Book book = of(game);
        synchronized (book) {
            int added = book.combatTurn == phases.getTurn() ? book.combats : 0;
            return Math.max(1, added - Math.max(0, phases.getNumCombat() - 1));
        }
    }

    /** This turn's skipped steps, [{step, from?, card?}], or null when none. */
    static JsonArray skipped(Game game) {
        Book book = of(game);
        List<Skipped> now;
        synchronized (book.skipped) {
            if (book.skippedTurn != game.getPhaseHandler().getTurn() || book.skipped.isEmpty()) {
                return null;
            }
            now = new ArrayList<>(book.skipped);
        }
        JsonArray out = new JsonArray();
        for (Skipped s : now) {
            JsonObject one = new JsonObject();
            one.addProperty("step", s.phase());
            // Spec 0250 -- its card too, for the note's picture: still to be said now.
            String from = said(s.by());
            if (from != null) {
                one.addProperty("from", from);
                one.addProperty("card", "card:" + s.by().getId());
            }
            out.add(one);
        }
        return out;
    }

    /**
     * {attackers: ["card:N"], from?} -- the creatures on the battlefield it must
     * block this turn if able; {each: true} -- it blocks each combat if able;
     * both may be there; null for neither.
     */
    static JsonObject mustBlock(Card card) {
        JsonObject out = new JsonObject();
        JsonArray attackers = new JsonArray();
        for (Card attacker : card.getMustBlockCards()) {
            if (attacker != null && attacker.isInPlay() && !attackers.contains(new com.google.gson.JsonPrimitive("card:" + attacker.getId()))) {
                attackers.add("card:" + attacker.getId());
            }
        }
        if (attackers.size() > 0) {
            out.add("attackers", attackers);
            String from = of(card.getGame()).mustBlockFrom.get(card.getId());
            if (from != null && !from.isEmpty()) {
                out.addProperty("from", from);
            }
        }
        if (card.isCreature() && StaticAbilityMustBlock.blocksEachCombatIfAble(card)) {
            out.addProperty("each", true);
        }
        return out.size() == 0 ? null : out;
    }

    /** The colour and basic land type words now changed on [card]: was -> now, colours first. */
    static Map<String, String> words(Card card) {
        Map<String, String> out = new LinkedHashMap<>();
        // Only a word the card's text says (either way round): Mind Bend on a
        // card with no colour word in its text changes nothing a player reads.
        String says = card.getOracleText() == null ? "" : card.getOracleText();
        for (Map<String, String> map : List.of(card.getChangedTextColorWords(), card.getChangedTextTypeWords())) {
            for (Map.Entry<String, String> e : map.entrySet()) {
                if (e.getKey() != null && e.getValue() != null && !e.getKey().equalsIgnoreCase(e.getValue())
                        && (says(says, e.getKey()) || says(says, e.getValue()))) {
                    out.put(e.getKey(), e.getValue());
                }
            }
        }
        return out;
    }

    /** Whether [text] has [word] as a whole word, any case. */
    static boolean says(String text, String word) {
        return java.util.regex.Pattern.compile("\\b" + java.util.regex.Pattern.quote(word) + "\\b",
                java.util.regex.Pattern.CASE_INSENSITIVE).matcher(text).find();
    }

    /** {words: [{was, now}], from?, how?} -- the words a text change replaced on [card], or null. */
    static JsonObject changed(Card card) {
        Map<String, String> words = words(card);
        if (words.isEmpty()) {
            return null;
        }
        JsonObject out = new JsonObject();
        JsonArray list = new JsonArray();
        words.forEach((was, now) -> {
            JsonObject w = new JsonObject();
            w.addProperty("was", was);
            w.addProperty("now", now);
            list.add(w);
        });
        out.add("words", list);
        Text text = of(card.getGame()).text.get(card.getId());
        // Recorded for exactly these words, or the change is not the one recorded.
        // As a player's states (PlayerStates#json): no "how long" without the card.
        if (text != null && text.words().equals(words) && text.from() != null) {
            out.addProperty("from", text.from());
            if (text.how() != null) {
                out.addProperty("how", text.how());
            }
        }
        return out;
    }

    /** [card]'s perpetual changes, each {kind, ...what, from?}, oldest first; null for none. */
    static JsonArray perpetual(Card card) {
        if (!card.hasPerpetual()) {
            return null;
        }
        Book book = of(card.getGame());
        JsonArray out = new JsonArray();
        for (PerpetualInterface p : new ArrayList<>(card.getPerpetual())) {
            JsonObject one = perpetualOne(p);
            if (one == null) {
                continue;
            }
            String from = book.perpetualFrom.get(p.getTimestamp());
            if (from != null && !from.isEmpty()) {
                one.addProperty("from", from);
            }
            out.add(one);
        }
        return out.size() == 0 ? null : out;
    }

    /** One perpetual change in the page's terms (no Forge words); null for one with nothing to say. */
    static JsonObject perpetualOne(PerpetualInterface p) {
        JsonObject one = new JsonObject();
        if (p instanceof PerpetualPTBoost b) {
            one.addProperty("kind", "pt");
            one.addProperty("power", b.power() == null ? 0 : b.power());
            one.addProperty("toughness", b.toughness() == null ? 0 : b.toughness());
        } else if (p instanceof PerpetualNewPT n) {
            one.addProperty("kind", "basePt");
            if (n.power() != null) {
                one.addProperty("power", n.power());
            }
            if (n.toughness() != null) {
                one.addProperty("toughness", n.toughness());
            }
        } else if (p instanceof PerpetualKeywords k) {
            one.addProperty("kind", "keywords");
            one.add("add", plainKeywords(k.addKeywords()));
            one.add("remove", plainKeywords(k.removeKeywords()));
            if (k.removeAll()) {
                one.addProperty("removeAll", true);
            }
        } else if (p instanceof PerpetualColors c) {
            one.addProperty("kind", "colors");
            JsonArray colours = new JsonArray();
            if (c.colors() != null) {
                for (MagicColor.Color each : c.colors().getOrderedColors()) {
                    colours.add(each.getName());
                }
            }
            one.add("colors", colours);
            if (!c.overwrite()) {
                one.addProperty("also", true);
            }
        } else if (p instanceof PerpetualTypes t) {
            one.addProperty("kind", "types");
            one.add("add", typeWords(t.addTypes()));
            one.add("remove", typeWords(t.removeTypes()));
        } else if (p instanceof PerpetualManaCost m) {
            one.addProperty("kind", "cost");
            if (m.manaCost() != null) {
                one.addProperty("cost", m.manaCost().getSimpleString());
            }
        } else if (p instanceof PerpetualIncorporate i) {
            one.addProperty("kind", "incorporate");
            if (i.incorporate() != null) {
                one.addProperty("cost", i.incorporate().getSimpleString());
            }
        } else if (p instanceof PerpetualAbilities) {
            one.addProperty("kind", "abilities");
        } else {
            one.addProperty("kind", "other");
        }
        return one;
    }

    /** Keywords a player can read ("Flying", "Haste"); Forge's coded ones ("Protection:Card.Red:red") left out. */
    static JsonArray plainKeywords(List<String> keywords) {
        JsonArray out = new JsonArray();
        if (keywords == null) {
            return out;
        }
        for (String k : keywords) {
            if (k != null && !k.isBlank() && k.matches("[A-Za-z][A-Za-z ',-]*( \\d+)?")) {
                out.add(k.trim());
            }
        }
        return out;
    }

    /** A type change's words: core types and subtypes as Forge names them ("Creature", "Zombie"). */
    static JsonArray typeWords(CardType type) {
        JsonArray out = new JsonArray();
        if (type == null) {
            return out;
        }
        for (CardType.CoreType core : type.getCoreTypes()) {
            out.add(core.name());
        }
        for (String sub : type.getSubtypes()) {
            if (sub != null && sub.matches("[A-Z][A-Za-z' -]*")) {
                out.add(sub);
            }
        }
        return out;
    }
}
