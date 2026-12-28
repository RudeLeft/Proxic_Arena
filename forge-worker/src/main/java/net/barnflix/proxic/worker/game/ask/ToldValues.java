package net.barnflix.proxic.worker.game.ask;

import forge.game.player.Player;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.report.ActionReports;
import net.barnflix.proxic.worker.game.report.EngineWords;
import net.barnflix.proxic.worker.game.report.PlainWords;

import java.util.List;

/**
 * A value the engine told a player ("Bob chose white."), in our words.
 */
public final class ToldValues {

    private final MatchController seat;
    private final Player player;

    ToldValues(MatchController seat) {
        this.seat = seat;
        this.player = seat.getPlayer();
    }

    /**
     * Spec 0206 -- the engine's own "targets refused" message
     * (lblInvalidTargetSpecification, which SpellAbility.setupTargets sends
     * with no ability), matched against the engine's own localised text.
     */
    static boolean isTargetsRefused(SpellAbility sa, String value) {
        return sa == null && value != null
                && value.equals(forge.util.Localizer.getInstance().getMessage("lblInvalidTargetSpecification"));
    }

    /** Spec 0092 -- a value Forge announces from a mana ability or a mana spell. */
    static boolean isManaValue(forge.game.spellability.SpellAbility sa) {
        return sa != null && (sa.isManaAbility() || sa.getApi() == forge.game.ability.ApiType.Mana);
    }

    /**
     * Forge is telling this player something — P6-AM.
     *
     * The result of a coin flip, a die roll, a choice, a name. This
     * used to be a no-op, which meant the game acted on a flip the
     * player never saw. Today nothing goes on a notice list: a die roll
     * tumbles in its own window (host.rolled), any other value becomes a
     * report window for the other player (ActionReports#valueTold, spec
     * 0075). A value with no report window is only logged; the colour a
     * mana ability made (spec 0092) is dropped (Forge's own client puts
     * it only in its game log).
     */
    public void notifyOfValue(
            forge.game.spellability.SpellAbility sa, forge.game.GameObject realtimeTarget,
            String value) {
        // Spec 0092 (owner 2026-11-16) -- the colour a mana ability or mana
        // spell made ("Bob picked {B}." for a gain land, Birds, a Signet) is
        // never a window or a notice for anyone: Forge's own client only logs
        // it. Real choices (Voice of All's colour, a flip, a name) still are.
        if (isManaValue(sa)) {
            return;
        }
        // Spec 0206 (Gate 9 B4-D4) -- the engine refused the targets just chosen
        // (SpellAbility.setupTargets: a "must target ... if able" rule broken)
        // and takes the spell back. Never dropped: said on this seat's next
        // question, as every other refused answer is (decision.refused).
        if (isTargetsRefused(sa, value)) {
            seat.host.questionFacts.offerRefused(seat.actedForSeat, seat.targeting.mustTargetRefused(seat.targeting.lastTargeted));
            return;
        }
        // Forge's own wording (forge-game's MessageUtil, which its
        // human controller uses): "You win the flip." / "Alice loses
        // the flip." rather than "Krark, the Thumbless: lose", which
        // did not say who flipped or that it was a flip (2026-10-20).
        String message = forge.util.MessageUtil.formatNotificationMessage(sa, player, realtimeTarget, value);
        // Spec 0075 (owner 2026-11-12) -- no grey line: a die tumbles in its
        // own window (below), and a choice or a coin flip is the report
        // window's, shown to the other player (ActionReports#valueTold).
        boolean dice = sa != null && sa.getApi() == forge.game.ability.ApiType.RollDice;
        ActionReports reports = seat.host.actions();
        if (!dice && reports != null && sa != null) {
            Player who = realtimeTarget instanceof Player p ? p : sa.getActivatingPlayer();
            reports.valueTold(player, sa, toldValue(sa, who, value, message));
        } else if (!dice) {
            // Spec 0097, item 9 -- no report window (no game yet, or Forge
            // named no ability): logged, never a grey notice.
            System.err.println("proxic: value with no report window, not shown: "
                    + (sa == null || sa.getHostCard() == null ? "?" : sa.getHostCard().getName()));
        }
        // Phase 9 W-17 -- a die roll, recorded once, by the roller's own
        // controller (Forge tells every player): the page tumbles a die.
        if (sa != null && sa.getApi() == forge.game.ability.ApiType.RollDice && realtimeTarget == player) {
            java.util.regex.Matcher m = ROLLED.matcher(value == null ? "" : value.split("\\R", 2)[0]);
            if (m.find()) {
                java.util.List<Integer> results = new java.util.ArrayList<>();
                for (String n : m.group(1).split(",\\s*")) {
                    results.add(Integer.parseInt(n.trim()));
                }
                int sides;
                try {
                    sides = Integer.parseInt(sa.getParamOrDefault("Sides", "6"));
                } catch (NumberFormatException e) {
                    sides = 6;
                }
                seat.host.rolled(seat.actedForSeat, sa.getHostCard(), sides, results);
            }
        }
    }

    /**
     * Spec 0075 -- the report window's sentence for a value Forge told this
     * player: "Bob chose white." (the colour a picture), "Bob flipped a coin
     * and lost." (a coin), "Bob named Lightning Bolt."; anything else in
     * Forge's own words. Which kind it is comes from the ability, not the words.
     */
    private ActionReports.Value toldValue(SpellAbility sa, Player who, String value, String forgeWords) {
        String name = who == null ? "A player" : (who == player ? "You" : who.getName());
        String said = value == null ? "" : value.trim();
        forge.game.ability.ApiType api = sa.getApi();
        if (api == forge.game.ability.ApiType.FlipCoin) {
            // Forge's value is its own "win" / "lose" (FlipCoinEffect).
            String low = said.toLowerCase(java.util.Locale.ROOT);
            boolean won = low.startsWith("win") || low.startsWith("won");
            return new ActionReports.Value(who, name + " flipped a coin and " + (won ? "won" : "lost") + ".", "coin",
                    won ? "won" : "lost");
        }
        if (api == forge.game.ability.ApiType.ChooseColor && !said.isEmpty()) {
            String colours = said.toLowerCase(java.util.Locale.ROOT);
            boolean one = java.util.List.of("white", "blue", "black", "red", "green").contains(colours);
            // Spec 0113 (W1-158) -- "Bob chose white and blue."
            return new ActionReports.Value(who, name + " chose "
                    + PlainWords.and(java.util.Arrays.stream(colours.split("\\s*,\\s*")).toList()) + ".",
                    one ? "color" : null, one ? colours : null);
        }
        if (api == forge.game.ability.ApiType.NameCard && !said.isEmpty()) {
            return new ActionReports.Value(who, name + " named " + said + ".", null, null);
        }
        // Spec 0113 (W1-159, W1-316..W1-320) -- the values Forge only has its
        // own words for, in ours; never "X effect's value for Y is Z".
        String card = sa.getHostCard() == null ? null
                : sa.getHostCard().isFaceDown() ? "a face-down card" : sa.getHostCard().getName();
        String ours = valueWords(name, card, said);
        if (ours != null) {
            return new ActionReports.Value(who, ours, null, null);
        }
        // Spec 0224 -- Forge's "Alice picked Goblin" says our verb, "chose".
        String words = EngineWords.chose(PlainWords.humanise(forgeWords == null ? "" : forgeWords.trim()));
        if (words.isEmpty() || words.contains(" effect's value for ")) {
            words = name + " chose " + PlainWords.tidy(said.split("\\R", 2)[0]);
        } else {
            // Spec 0172 (proposal 3d rule 4) -- the engine's own sentence reached
            // the report: recorded for the discovery list.
            EngineWords.recordFallback("toldValue", card, words);
        }
        return new ActionReports.Value(who, words.endsWith(".") ? words : words + ".", null, null);
    }

    private static final java.util.regex.Pattern VALUE_REVEALS =
            java.util.regex.Pattern.compile("^(.+?) reveals (.+)$");
    private static final java.util.regex.Pattern VALUE_PILE =
            java.util.regex.Pattern.compile("^(.+?) chooses Pile (\\d+)", java.util.regex.Pattern.CASE_INSENSITIVE);
    private static final java.util.regex.Pattern VALUE_BID =
            java.util.regex.Pattern.compile("^topped bid with (\\d+) life", java.util.regex.Pattern.CASE_INSENSITIVE);
    private static final java.util.regex.Pattern VALUE_VOTES =
            java.util.regex.Pattern.compile("Current Votes:\\s*\\{(.*)\\}", java.util.regex.Pattern.DOTALL);
    private static final java.util.regex.Pattern ONE_TALLY =
            java.util.regex.Pattern.compile("([^=,{}\\[\\]]+?)=\\[([^\\]]*)\\]");

    /**
     * Spec 0113 (W1-316..W1-320) -- a value Forge told in its own words
     * ("win", "Alice reveals Bob", "Alice chooses Pile 2: ...", "topped bid
     * with 3 life", a vote with its tally), as our sentence; null for any
     * other value. [name] the player as the reader names them ("You", "Bob");
     * [card] the card whose ability it was.
     */
    public static String valueWords(String name, String card, String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String v = value.trim();
        String low = v.toLowerCase(java.util.Locale.ROOT);
        // A coin flipped as a cost (Karplusan Minotaur): Forge's "win" / "lose".
        if (low.equals("win") || low.equals("won")) {
            return name + " won the flip.";
        }
        if (low.equals("lose") || low.equals("lost")) {
            return name + " lost the flip.";
        }
        java.util.regex.Matcher pile = VALUE_PILE.matcher(v);
        if (pile.find()) {
            int n = Integer.parseInt(pile.group(2));
            return pile.group(1).trim() + " took " + (n == 1 ? "the first pile" : n == 2 ? "the second pile"
                    : "pile " + n) + ".";
        }
        java.util.regex.Matcher bid = VALUE_BID.matcher(v);
        if (bid.find()) {
            return name + " raised the bid to " + bid.group(1) + " life.";
        }
        java.util.regex.Matcher votes = VALUE_VOTES.matcher(v);
        if (votes.find()) {
            String choice = PlainWords.tidy(v.substring(0, votes.start()).trim());
            java.util.List<String> tallies = new java.util.ArrayList<>();
            java.util.regex.Matcher each = ONE_TALLY.matcher(votes.group(1));
            while (each.find()) {
                java.util.List<String> voters = new java.util.ArrayList<>();
                for (String voter : each.group(2).split("\\s*,\\s*")) {
                    if (!voter.isBlank()) {
                        voters.add(voter.trim());
                    }
                }
                tallies.add(PlainWords.tidy(each.group(1).trim()) + ", " + PlainWords.number(voters.size())
                        + " (" + PlainWords.and(voters) + ")");
            }
            return name + " voted for " + choice + "."
                    + (tallies.isEmpty() ? "" : " Votes so far: " + String.join("; ", tallies) + ".");
        }
        java.util.regex.Matcher reveals = VALUE_REVEALS.matcher(v);
        if (reveals.find() && !v.contains("\n")) {
            String revealer = reveals.group(1).trim();
            boolean you = "You".equals(name) && revealer.equals(name);
            return revealer + " revealed the opponent " + (you ? "you" : "they") + " chose"
                    + (card == null ? "" : " for " + card) + ": " + reveals.group(2).trim() + ".";
        }
        return null;
    }

    /** Forge's "Alice rolled 4, 5" (lblPlayerRolledResult): the final results. */
    private static final java.util.regex.Pattern ROLLED = java.util.regex.Pattern.compile("(\\d+(?:,\\s*\\d+)*)\\s*$");
}
