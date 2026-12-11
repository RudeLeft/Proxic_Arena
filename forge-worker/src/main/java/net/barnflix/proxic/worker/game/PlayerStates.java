package net.barnflix.proxic.worker.game;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;

import forge.game.Game;
import forge.game.StaticEffect;
import forge.game.ability.AbilityKey;
import forge.game.card.Card;
import forge.game.keyword.KeywordInterface;
import forge.game.player.Player;
import forge.game.replacement.ReplacementEffect;
import forge.game.replacement.ReplacementLayer;
import forge.game.replacement.ReplacementType;
import forge.game.spellability.SpellAbility;
import forge.game.staticability.StaticAbility;
import forge.game.staticability.StaticAbilityMode;
import forge.game.zone.Zone;
import forge.game.zone.ZoneType;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Spec 0185 (Phase 12 Standard 6 items 7, 10 and 11; Decision 50 D6) -- the
 * states a PLAYER is in that the plate shows as player sigils, read from
 * Forge's own state, never from a card's name or rules text:
 *
 * <ul>
 * <li>{@code hexproof}, {@code shroud}, {@code protection} -- the keyword is
 * on the player now (Forge's {@code Player#getKeywords}: Leyline of
 * Sanctity, True Believer, Teferi's Protection's "protection from
 * everything").</li>
 * <li>{@code cantLose} -- a "can't happen" replacement stops this player
 * losing the game ({@code Player#cantLoseCheck}'s own list: Platinum Angel,
 * Angel's Grace).</li>
 * <li>{@code lifeCantChange} -- a {@code CantChangeLife} static applies to
 * this player (Teferi's Protection, Platinum Emperion).</li>
 * </ul>
 *
 * Each entry: {@code {kind, what?, from?, how?, until?}}. {@code from} is the
 * name of the card the game links to the state -- the static's or
 * replacement's own card, or, for an effect Forge made, the card that made it
 * (Card#getEffectSource) -- and only when that card is face up in a public
 * zone (HID rules): never guessed, never read from a log. A keyword given by
 * a one-shot "pump" has no card linked to it in Forge, so it has no
 * {@code from}. {@code how} is Forge's own duration: "while" (a permanent's
 * ability, while it stays on the battlefield), "eot" (until end of turn),
 * "nextTurn" (until {@code until}'s next turn) or "game" (for the rest of
 * the game); a duration the game does not say is left out.
 *
 * Public: every state here is on the table. The list is absent when empty,
 * so a player with none costs nothing; the board's delta sends a player whole
 * only when something on it changed (P11-D4).
 */
final class PlayerStates {

    private PlayerStates() {
    }

    /** The plate's kinds, in the order the plate draws them. */
    static final List<String> KINDS = List.of("hexproof", "shroud", "protection", "cantLose", "lifeCantChange");

    /** One state with what the game links to it. */
    record State(String kind, String what, String from, String how, Integer until) {}

    /** Forge's Duration param to the page's "how long", or null when the game does not say. */
    static String how(String duration) {
        if (duration == null) {
            return "eot";
        }
        return switch (duration) {
            case "Permanent" -> "game";
            case "UntilYourNextTurn" -> "nextTurn";
            case "UntilHostLeavesPlay" -> "while";
            default -> null;
        };
    }

    /** A card's name can be said when it is face up in a zone everyone sees. */
    static boolean said(ZoneType zone, boolean faceDown) {
        if (zone == null || faceDown) {
            return false;
        }
        return zone == ZoneType.Battlefield || zone == ZoneType.Graveyard || zone == ZoneType.Exile
                || zone == ZoneType.Command || zone == ZoneType.Stack;
    }

    /** A protection keyword's title to what it names: "Protection from everything" -> "everything". */
    static String protectionWhat(String title) {
        if (title == null) {
            return null;
        }
        String t = title.trim();
        String lead = "Protection from ";
        if (t.regionMatches(true, 0, lead, 0, lead.length()) && t.length() > lead.length()) {
            return t.substring(lead.length());
        }
        return null;
    }

    /** The kind of a player keyword the plate shows, or null. */
    static String keywordKind(String title) {
        if (title == null) {
            return null;
        }
        String t = title.trim().toLowerCase(java.util.Locale.ROOT);
        if (t.equals("hexproof") || t.startsWith("hexproof:") || t.startsWith("hexproof from")) {
            return "hexproof";
        }
        if (t.equals("shroud")) {
            return "shroud";
        }
        if (t.startsWith("protection")) {
            return "protection";
        }
        return null;
    }

    /** The states as JSON, each kind and source once, in the plate's order; null when there are none. */
    static JsonArray json(List<State> states) {
        List<State> kept = new ArrayList<>();
        for (State s : states) {
            if (kept.stream().noneMatch(k -> k.equals(s))) {
                kept.add(s);
            }
        }
        kept.sort(java.util.Comparator.comparingInt(s -> KINDS.indexOf(s.kind())));
        if (kept.isEmpty()) {
            return null;
        }
        JsonArray out = new JsonArray();
        for (State s : kept) {
            JsonObject entry = new JsonObject();
            entry.addProperty("kind", s.kind());
            if (s.what() != null) {
                entry.addProperty("what", s.what());
            }
            if (s.from() != null) {
                entry.addProperty("from", s.from());
                if (s.how() != null) {
                    entry.addProperty("how", s.how());
                    if (s.until() != null) {
                        entry.addProperty("until", s.until());
                    }
                }
            }
            out.add(entry);
        }
        return out;
    }

    /** [player]'s states, or null when it has none. */
    static JsonArray of(Game game, Player player, Map<Player, Integer> seatOf) {
        List<State> out = new ArrayList<>();
        for (KeywordInterface kw : player.getKeywords().getValues()) {
            String title = kw.getOriginal();
            String kind = keywordKind(title);
            if (kind == null) {
                continue;
            }
            String what = kind.equals("protection") ? protectionWhat(title) : null;
            Card host = keywordHost(game, player, title);
            out.add(state(kind, what, host, host == null ? null : sourceDuration(host), seatOf));
        }
        Map<AbilityKey, Object> lose = AbilityKey.mapFromAffected(player);
        lose.put(AbilityKey.LoseReason, null);
        for (ReplacementEffect re : game.getReplacementHandler()
                .getReplacementList(ReplacementType.GameLoss, lose, ReplacementLayer.CantHappen)) {
            Card host = re.getHostCard();
            out.add(state("cantLose", null, host, sourceDuration(host), seatOf));
        }
        for (Card card : game.getCardsIn(ZoneType.STATIC_ABILITIES_SOURCE_ZONES)) {
            for (StaticAbility st : card.getStaticAbilities()) {
                if (st.checkMode(StaticAbilityMode.CantChangeLife) && st.checkConditions()
                        && st.matchesValidParam("ValidPlayer", player)) {
                    out.add(state("lifeCantChange", null, card, sourceDuration(card), seatOf));
                }
            }
        }
        return json(out);
    }

    /**
     * The card whose continuous effect puts [title] on [player] now (Forge's
     * StaticEffect: its source, its affected players, its AddKeyword), or
     * null when none does (a one-shot pump, which Forge links to no card).
     */
    private static Card keywordHost(Game game, Player player, String title) {
        for (StaticEffect se : game.getStaticEffects().getEffects()) {
            List<Player> affected = se.getAffectedPlayers();
            String add = se.getParam("AddKeyword");
            if (affected == null || !affected.contains(player) || add == null) {
                continue;
            }
            for (String each : add.split(" & ")) {
                if (each.trim().equalsIgnoreCase(title)) {
                    return se.getSource();
                }
            }
        }
        return null;
    }

    /** A source's "how long" and whose turn: [how, seat-or-null]. */
    private static Object[] sourceDuration(Card host) {
        if (host == null) {
            return null;
        }
        SpellAbility made = host.getEffectSourceAbility();
        if (host.isImmutable() && made != null) {
            String how = how(made.getParam("Duration"));
            Player whose = host.getController();
            return new Object[] {how, "nextTurn".equals(how) ? whose : null};
        }
        if (host.isInPlay()) {
            return new Object[] {"while", null};
        }
        return null;
    }

    private static State state(String kind, String what, Card host, Object[] duration, Map<Player, Integer> seatOf) {
        Card named = host;
        if (host != null && host.isImmutable() && host.getEffectSource() != null) {
            named = host.getEffectSource();
        }
        String from = null;
        if (named != null) {
            Zone zone = named.getZone();
            if (said(zone == null ? null : zone.getZoneType(), named.isFaceDown())
                    && named.getName() != null && !named.getName().isEmpty()
                    && !(named.isImmutable() && named == host)) {
                from = named.getName();
            }
        }
        String how = duration == null ? null : (String) duration[0];
        Integer until = duration == null || duration[1] == null ? null
                : seatOf.getOrDefault((Player) duration[1], 0);
        return new State(kind, what, from, how, until);
    }
}
