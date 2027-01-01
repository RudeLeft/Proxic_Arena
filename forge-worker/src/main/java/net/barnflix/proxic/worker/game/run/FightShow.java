package net.barnflix.proxic.worker.game.run;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import java.util.Collection;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * The game waits for the attacks (the owner's choice). The pages play a combat damage step's fights one after
 * another; until they have been shown, nobody, a person or a computer, is asked or passed for. How long that
 * takes is worked out here from the fights themselves. A page can only say that its player has seen them (they
 * ended, or a click hurried them): when everyone has, the game goes on. So a page can shorten the wait, never
 * lengthen it.
 */
final class FightShow {

    /** One fight's time on the page (fights.ts rawLength; arrivalsFit.test.ts pins these to it). */
    static final long BLOCKED_MS = 3001;
    /** A blocked attacker that tramples on to what it attacks. */
    static final long CARRIED_MS = 3746;
    static final long UNBLOCKED_MS = 1808;
    /** Past this, the fights speed up together, to at most FASTEST_PERCENT of their time. */
    static final long FIGHTS_MAX_MS = 8000;
    static final long FASTEST_PERCENT = 30;
    /** The board's way to the pages, and the table's light coming back. */
    static final long LEAD_MS = 600;

    /** The damage wave being shown, and for how long; null for none. */
    record Showing(long wave, long ms) {}

    private volatile Showing showing;
    /** The seats that have seen it. */
    private final Set<Integer> seen = ConcurrentHashMap.newKeySet();

    /** The boards now carry `damage`, wave number `wave`. */
    void sent(long wave, JsonObject damage) {
        long ms = lasts(damage);
        if (ms > 0) {
            seen.clear();
            showing = new Showing(wave, ms);
        }
    }

    /** `seat`'s page has shown wave `wave`. Anything else it names is an older one: nothing happens. */
    void seen(int seat, long wave) {
        Showing now = showing;
        if (now != null && now.wave() == wave) {
            seen.add(seat);
        }
    }

    boolean seenBy(Collection<Integer> people) {
        return seen.containsAll(people);
    }

    Showing showing() {
        return showing;
    }

    void over() {
        showing = null;
    }

    /** How long the pages take over one combat damage step; 0 when no fight of it has anything to show. */
    static long lasts(JsonObject damage) {
        if (!damage.has("combat") || !damage.has("fights")) {
            return 0;
        }
        long raw = 0;
        for (JsonElement each : damage.getAsJsonArray("fights")) {
            raw += lasts(each.getAsJsonObject(), damage.getAsJsonArray("hits"));
        }
        if (raw == 0) {
            return 0;
        }
        return Math.max(Math.min(raw, FIGHTS_MAX_MS), raw * FASTEST_PERCENT / 100) + LEAD_MS;
    }

    private static long lasts(JsonObject fight, JsonArray hits) {
        String attacker = fight.get("attacker").getAsString();
        JsonArray blockers = fight.getAsJsonArray("blockers");
        boolean any = false;
        boolean carried = false;
        for (JsonElement each : hits) {
            JsonObject hit = each.getAsJsonObject();
            JsonElement source = hit.get("source");
            if (source == null) {
                continue;
            }
            if (source.getAsString().equals(attacker)) {
                any = true;
                JsonObject target = hit.getAsJsonObject("target");
                carried |= target != null && target.equals(fight.get("defender"));
            } else {
                any |= blockers.contains(source);
            }
        }
        if (!any) {
            return 0;
        }
        return blockers.isEmpty() ? UNBLOCKED_MS : carried ? CARRIED_MS : BLOCKED_MS;
    }
}
