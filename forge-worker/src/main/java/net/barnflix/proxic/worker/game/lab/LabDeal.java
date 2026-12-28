package net.barnflix.proxic.worker.game.lab;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import net.barnflix.proxic.worker.game.run.GameHost;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

/**
 * TEST ONLY -- the Mechanics Lab's deal (protocol/README.md, "Test-only:
 * the Lab's deal").
 *
 * A Lab scenario needs its moment, and a shuffle that never deals it
 * makes the scenario prove nothing (INCONCLUSIVE). So the Lab may name,
 * per seat, cards for the opening hand and the cards drawn after it, in
 * order. They are taken from the library AFTER Forge's own shuffle and
 * BEFORE the opening hand is drawn; everything else stays as Forge
 * shuffled it.
 *
 * Spec 0195 (Phase 12 Decisions 66 and 67) adds {@code battlefield}: cards
 * put onto the battlefield before turn 1, as if they had always been there
 * (no enters-the-battlefield triggers, no summoning sickness), taken from
 * the library after the shuffle like the rest. A Gate 9 check needs a board
 * that already holds, say, the creature an Aura goes on; playing it out
 * first costs turns and a shuffle. Placed by {@link GameHost}'s dealer
 * through Forge's public game actions (GameAction.moveTo with the trigger
 * handler's suppression, as Forge's own puzzle mode does); no Forge patch.
 *
 * Spec 0219 (Phase 12 Decision 93) adds the game's random picks a Gate 9
 * check needs fixed: {@code contraptions} and {@code attractions}, the top of
 * the seat's Contraption and Attraction decks after Forge shuffled them (which
 * Contraption Wrench-Rigger assembles, which Attraction Step Right Up opens),
 * and {@code dice}, the game's next die results ({@link LabDice}).
 *
 * Two locks keep it out of real games. The worker accepts the field only
 * when it was started with {@link #FLAG}, which the server's command line
 * carries only with spec 0098's test switch on (PROXIC_TEST_DEALS=true;
 * TestDeals.kt workerCommand builds it: java -jar jar res); and the
 * server builds START_GAME field by field (WorkerFrames.startGameFrame,
 * labDeal only from its own test-deal store), so nothing a player sends
 * can put the field in front of the worker. A START_GAME that carries it
 * without the flag is refused, loudly (LAB_DEAL_REFUSED).
 */
public final class LabDeal {

    /** The worker's command-line switch: scripts/lab/lab.py passes it, and the server only with PROXIC_TEST_DEALS=true. */
    public static final String FLAG = "--lab-deal";

    /** The START_GAME player field. */
    public static final String FIELD = "labDeal";

    /** Cards for the opening hand, by name. */
    public final List<String> hand;

    /** The cards drawn after the opening hand, in order, by name. */
    public final List<String> top;

    /** Spec 0195 -- cards put onto the battlefield before turn 1, by name. */
    public final List<String> battlefield;

    public LabDeal(List<String> hand, List<String> top) {
        this(hand, top, List.of());
    }

    /**
     * Spec 0208 -- cards, by name, whose exile cost the safety net takes
     * back as one Proxic can't pay yet, so the net can be seen in a game
     * while no real card reaches it (MatchCostDecision.refuse).
     */
    public final List<String> cantPayYet;

    public LabDeal(List<String> hand, List<String> top, List<String> battlefield) {
        this(hand, top, battlefield, List.of());
    }

    /**
     * Spec 0218 -- the sticker sheets, by name, this seat's deck brings
     * instead of ten at random (ForgeRuntime#giveStickerSheets), so a Lab
     * scenario knows its sheets; three named are the three dealt.
     */
    public final List<String> stickerSheets;

    public LabDeal(List<String> hand, List<String> top, List<String> battlefield, List<String> cantPayYet) {
        this(hand, top, battlefield, cantPayYet, List.of(), List.of(), List.of(), List.of());
    }

    public LabDeal(List<String> hand, List<String> top, List<String> battlefield, List<String> cantPayYet,
            List<String> stickerSheets) {
        this(hand, top, battlefield, cantPayYet, stickerSheets, List.of(), List.of(), List.of());
    }

    /** Spec 0219 -- the top of the seat's Contraption deck, by name, in order, after Forge's shuffle. */
    public final List<String> contraptions;

    /** Spec 0219 -- the top of the seat's Attraction deck, by name, in order, after Forge's shuffle. */
    public final List<String> attractions;

    /**
     * Spec 0219 -- the game's next die results, in order ("d6:6": a six-sided
     * die showing 6), whoever rolls them; after them the dice are fair again
     * ({@link LabDice}).
     */
    public final List<LabDice.Die> dice;

    /** Spec 0243 -- cards in the seat's graveyard before turn 1, by name: costs that exile from it. */
    public final List<String> graveyard;

    /** Spec 0243 -- counters there before turn 1: "Ior Ruin Expedition:QUEST:3"; "me:ENERGY:4" on the seat. */
    public final List<String> counters;

    public LabDeal(List<String> hand, List<String> top, List<String> battlefield, List<String> cantPayYet,
            List<String> stickerSheets, List<String> contraptions, List<String> attractions,
            List<LabDice.Die> dice) {
        this(hand, top, battlefield, cantPayYet, stickerSheets, contraptions, attractions, dice,
                List.of(), List.of());
    }

    public LabDeal(List<String> hand, List<String> top, List<String> battlefield, List<String> cantPayYet,
            List<String> stickerSheets, List<String> contraptions, List<String> attractions,
            List<LabDice.Die> dice, List<String> graveyard, List<String> counters) {
        this.graveyard = List.copyOf(graveyard);
        this.counters = List.copyOf(counters);
        this.hand = List.copyOf(hand);
        this.top = List.copyOf(top);
        this.battlefield = List.copyOf(battlefield);
        this.cantPayYet = List.copyOf(cantPayYet);
        this.stickerSheets = List.copyOf(stickerSheets);
        this.contraptions = List.copyOf(contraptions);
        this.attractions = List.copyOf(attractions);
        this.dice = List.copyOf(dice);
    }

    /** Whether the worker's arguments switch the Lab's deal on. */
    public static boolean allowed(String[] args) {
        for (String arg : args) {
            if (FLAG.equals(arg)) {
                return true;
            }
        }
        return false;
    }

    /** The seat's deal, or null when the seat carries none (every real game). */
    public static LabDeal read(JsonObject seat) {
        if (!seat.has(FIELD) || seat.get(FIELD).isJsonNull()) {
            return null;
        }
        JsonObject deal = seat.getAsJsonObject(FIELD);
        List<LabDice.Die> dice = new ArrayList<>();
        for (String die : names(deal, "dice")) {
            dice.add(LabDice.Die.parse(die));
        }
        return new LabDeal(names(deal, "hand"), names(deal, "top"), names(deal, "battlefield"),
                names(deal, "cantPayYet"), names(deal, "stickerSheets"), names(deal, "contraptions"),
                names(deal, "attractions"), dice, names(deal, "graveyard"), names(deal, "counters"));
    }

    private static List<String> names(JsonObject deal, String key) {
        List<String> out = new ArrayList<>();
        if (deal.has(key) && !deal.get(key).isJsonNull()) {
            JsonArray array = deal.getAsJsonArray(key);
            for (JsonElement e : array) {
                out.add(e.getAsString());
            }
        }
        return out;
    }

    /**
     * Spec 0271 -- adds a deck entry to {@code counts} by its name and, for a
     * two-faced card ("Delver of Secrets // Insectile Aberration"), by its
     * front face's name too: the card in the library answers to its front
     * ("Delver of Secrets"), so a deal names it that way.
     */
    public static void count(Map<String, Integer> counts, String entryName, int quantity) {
        counts.merge(entryName, quantity, Integer::sum);
        int split = entryName.indexOf(" // ");
        if (split > 0) {
            counts.merge(entryName.substring(0, split), quantity, Integer::sum);
        }
    }

    /**
     * Why this deal cannot be dealt from a deck holding these counts by
     * name, or null when it can.
     */
    public String problem(Map<String, Integer> countsByName, int handSize) {
        if (hand.size() > handSize) {
            return "labDeal names " + hand.size() + " cards for a " + handSize + "-card hand";
        }
        Map<String, Integer> wanted = new HashMap<>();
        for (String name : hand) {
            wanted.merge(name, 1, Integer::sum);
        }
        for (String name : top) {
            wanted.merge(name, 1, Integer::sum);
        }
        for (String name : graveyard) {
            wanted.merge(name, 1, Integer::sum);
        }
        for (String name : battlefield) {
            wanted.merge(name, 1, Integer::sum);
        }
        // Spec 0219: the Contraptions and Attractions are filed under their own
        // decks (ForgeRuntime), but the deck sent names them with the rest.
        for (String name : contraptions) {
            wanted.merge(name, 1, Integer::sum);
        }
        for (String name : attractions) {
            wanted.merge(name, 1, Integer::sum);
        }
        for (Map.Entry<String, Integer> e : wanted.entrySet()) {
            int have = countsByName.getOrDefault(e.getKey(), 0);
            if (have < e.getValue()) {
                return "labDeal wants " + e.getValue() + " " + e.getKey() + ", the deck has " + have;
            }
        }
        return null;
    }

    /**
     * Spec 0195 -- the cards to put onto the battlefield, taken out of
     * {@code library} (which loses them): the first card of each name, in
     * the order named.
     *
     * @throws IllegalArgumentException when a named card is not there
     */
    public <T> List<T> takeBattlefield(List<T> library, Function<T, String> nameOf) {
        return take(library, battlefield, nameOf);
    }

    /** Spec 0243 -- the cards to put into the graveyard, the same way. */
    public <T> List<T> takeGraveyard(List<T> library, Function<T, String> nameOf) {
        return take(library, graveyard, nameOf);
    }

    /**
     * The library in its dealt order, top first: the named hand cards,
     * the rest of the hand from the top of Forge's shuffle, then the
     * named next draws, then the rest as Forge shuffled it.
     *
     * @throws IllegalArgumentException when a named card is not there
     */
    public <T> List<T> arrange(List<T> library, Function<T, String> nameOf, int handSize) {
        List<T> rest = new ArrayList<>(library);
        List<T> handCards = take(rest, hand, nameOf);
        List<T> topCards = take(rest, top, nameOf);
        int fill = Math.min(Math.max(0, handSize - handCards.size()), rest.size());
        List<T> out = new ArrayList<>(library.size());
        out.addAll(handCards);
        List<T> fillers = rest.subList(0, fill);
        out.addAll(fillers);
        fillers.clear();
        out.addAll(topCards);
        out.addAll(rest);
        return Collections.unmodifiableList(out);
    }

    /**
     * Spec 0219 -- a Contraption or Attraction deck in its dealt order, top
     * first: the named cards, then the rest as Forge shuffled it.
     *
     * @throws IllegalArgumentException when a named card is not there
     */
    public static <T> List<T> onTop(List<T> deck, List<String> names, Function<T, String> nameOf) {
        List<T> rest = new ArrayList<>(deck);
        List<T> out = new ArrayList<>(take(rest, names, nameOf));
        out.addAll(rest);
        return Collections.unmodifiableList(out);
    }

    private static <T> List<T> take(List<T> from, List<String> names, Function<T, String> nameOf) {
        List<T> out = new ArrayList<>();
        for (String name : names) {
            T found = null;
            for (T card : from) {
                if (name.equals(nameOf.apply(card))) {
                    found = card;
                    break;
                }
            }
            if (found == null) {
                throw new IllegalArgumentException("labDeal: no " + name + " left in the library");
            }
            from.remove(found);
            out.add(found);
        }
        return out;
    }
}
