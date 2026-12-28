package net.barnflix.proxic.worker.game.lab;

import net.barnflix.proxic.worker.game.run.GameHost;

import java.security.SecureRandom;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.List;
import java.util.Optional;
import java.util.Random;

/**
 * TEST ONLY -- spec 0219 (Phase 12 Decision 93): the Lab's dice. A Gate 9
 * check of a card that waits on a die (Pick-a-Beeble's prize needs six luck
 * counters from its visit rolls) reaches its moment by chance, or not at all,
 * unless the Lab may say what the dice show. This lets a {@link LabDeal}
 * name the game's next die results, in order, whoever rolls them; after the
 * last one the dice are fair again.
 *
 * <p>How, without a Forge patch (VEND-001): Forge draws every random number
 * from {@code forge.util.MyRandom}, and its public {@code setRandom(Random)}
 * ("used for deterministic simulation", as Forge's own simulators use it)
 * puts another source behind it. {@link #install} puts this one there, and
 * only {@link GameHost} calls it, only for a game whose deal names dice --
 * which only a worker started with {@link LabDeal#FLAG} accepts (the Lab, or
 * the server with spec 0098's test switch on). Every draw is fair
 * ({@link SecureRandom}, as Forge's own default) except a die roll the deal
 * fixed.
 *
 * <p>Forge internals this depends on (VEND-004), each checked when it is
 * used, so a Forge update that changes one fails the Lab game loudly
 * ({@link #check}) instead of rolling something else:
 * <ul>
 *   <li>A die is rolled in {@code RollDiceEffect.rollAction}, as
 *       {@code MyRandom.getRandom().nextInt(sides) + 1}, once per die, and
 *       Forge fires {@code GameEventRollDie(sides, result)} right after it.
 *       Read here by name from the call stack ({@link #ROLLER},
 *       {@link #ROLL}, {@link StackWalker}): the first frame outside
 *       {@code java.*} and {@code forge.util.MyRandom} must be that method.</li>
 *   <li>{@code MyRandom.setRandom} wraps the source in Forge's own counting
 *       {@code Random}, whose {@code next(bits)} is
 *       {@code source.nextInt() >>> (32 - bits)}; {@code nextInt(bound)} is
 *       {@code java.util.Random}'s, specified by its Javadoc. So the
 *       {@code nextInt()} that yields a chosen result is {@link #draw}.</li>
 * </ul>
 * If either changes, {@link #check} sees a roll that is not the one planned
 * and the game fails ("the Lab's dice": what was planned, what was rolled).
 * Covered by {@code LabDiceTest} (Forge's counting Random really rolls the
 * planned results; nothing else is touched) and the Lab's
 * {@code check-groups-5.py} MECH:ClaimThePrize.
 */
public final class LabDice extends Random {

    private static final long serialVersionUID = 1L;

    /** The class whose method rolls a die (Forge's RollDiceEffect). */
    static final String ROLLER = "forge.game.ability.effects.RollDiceEffect";

    /** The method of {@link #ROLLER} that draws each die. */
    static final String ROLL = "rollAction";

    /** A die and what it shows: "d6:6". */
    public record Die(int sides, int result) {
        public Die {
            if (sides < 2 || result < 1 || result > sides) {
                throw new IllegalArgumentException("labDeal dice: no d" + sides + " shows " + result);
            }
        }

        /** "d6:6" -- a six-sided die showing 6. */
        public static Die parse(String text) {
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("d(\\d{1,3}):(\\d{1,3})").matcher(text.trim());
            if (!m.matches()) {
                throw new IllegalArgumentException("labDeal dice: " + text + " is not dN:R (d6:6)");
            }
            return new Die(Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)));
        }

        @Override
        public String toString() {
            return "d" + sides + ":" + result;
        }
    }

    private final transient Random fair = new SecureRandom();

    private final Deque<Die> planned;

    /** Served to a roll, waiting for Forge's GameEventRollDie to confirm it. */
    private final Deque<Die> served = new ArrayDeque<>();

    /** Why a roll was not the one planned, once {@link #check} saw one: every later draw throws it. */
    private String broken;

    LabDice(List<Die> dice) {
        this.planned = new ArrayDeque<>(dice);
    }

    /**
     * Puts the dice behind Forge's MyRandom for this worker's game. Called
     * only by {@link GameHost}, only when a seat's deal names dice
     * (scripts/records/check-test-switch.py holds both).
     */
    public static LabDice install(List<Die> dice) {
        LabDice labDice = new LabDice(dice);
        forge.util.MyRandom.setRandom(labDice);
        return labDice;
    }

    /** The dice not rolled yet. */
    synchronized List<Die> left() {
        return List.copyOf(planned);
    }

    @Override
    public synchronized int nextInt() {
        if (broken != null) {
            throw new IllegalStateException(broken);
        }
        if (!planned.isEmpty() && rollingADie()) {
            Die die = planned.removeFirst();
            served.addLast(die);
            return draw(die);
        }
        return fair.nextInt();
    }

    @Override
    protected int next(int bits) {
        return nextInt() >>> (32 - bits);
    }

    /**
     * The {@code nextInt()} for which Forge's counting Random's
     * {@code nextInt(die.sides)} answers {@code die.result - 1}:
     * {@code java.util.Random.nextInt(bound)} reads {@code r = next(31)}
     * (here {@code value >>> 1}) and answers {@code (bound * r) >> 31} for a
     * power of two, else {@code r % bound}.
     */
    static int draw(Die die) {
        int k = die.result() - 1;
        int sides = die.sides();
        int r31 = (sides & (sides - 1)) == 0 ? k << (31 - Integer.numberOfTrailingZeros(sides)) : k;
        return r31 << 1;
    }

    /** Whether the draw being made is Forge's roll of a die (the first frame outside the Random wrappers). */
    private static boolean rollingADie() {
        Optional<StackWalker.StackFrame> caller = StackWalker.getInstance().walk(frames -> frames
                .filter(f -> !f.getClassName().startsWith("java.")
                        && !f.getClassName().startsWith("forge.util.MyRandom")
                        && !f.getClassName().equals(LabDice.class.getName()))
                .findFirst());
        return caller.isPresent() && ROLLER.equals(caller.get().getClassName())
                && ROLL.equals(caller.get().getMethodName());
    }

    /**
     * Forge's GameEventRollDie, after each roll: a roll these dice served
     * must show what was planned. Returns why not, or null; once not, every
     * later draw throws (the game stops on its own thread, loudly).
     */
    public synchronized String check(int sides, int result) {
        Die want = served.pollFirst();
        if (want == null) {
            return null;
        }
        if (want.sides() != sides || want.result() != result) {
            broken = "the Lab's dice: planned " + want + ", Forge rolled d" + sides + ":" + result;
            return broken;
        }
        return null;
    }
}
