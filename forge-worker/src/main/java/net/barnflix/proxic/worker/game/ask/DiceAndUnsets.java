package net.barnflix.proxic.worker.game.ask;

import forge.game.player.Player;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.pay.CostPicks;
import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.view.Stickers;
import net.barnflix.proxic.worker.game.view.ViewerSnapshot;

import java.util.List;

/**
 * Dice, coins, and the choices only Un-sets have: sectors, sprockets, stickers.
 */
public final class DiceAndUnsets {

    private final MatchController seat;
    private final Player player;

    DiceAndUnsets(MatchController seat) {
        this.seat = seat;
        this.player = seat.getPlayer();
    }

    /**
     * Which coin flip counts -- Krark's Thumb ("flip two coins and ignore
     * one"). A port of Forge's human controller: heads or tails when the
     * flip was a call, else win or lose. Was a loud stub.
     */
    public boolean chooseFlipResult(SpellAbility sa, Player flipper, boolean call) {
        java.util.List<String> labels = call ? java.util.List.of("Heads", "Tails") : java.util.List.of("Win the flip",
                "Lose the flip");
        String card = sa.getHostCard() == null ? "Coin flip" : sa.getHostCard().getName();
        return seat.askIndex("chooseFlipResult", labels, true, card + ": choose which flip counts.") == 0;
    }

    // ---- dice -------------------------------------------------------------
    //
    // Phase 8 Amendment 1: the dice questions, which only Un-set cards
    // reach -- rerolling (Monitor Monitor), nudging a roll (Xenosquirrels,
    // Night Shift of the Living Dead), swapping one with a creature's power
    // or toughness (Vedalken Squirrel-Whacker), ignoring one (Bamboozling
    // Beeble). Ports of Forge's human controller; a roll is offered as its
    // number, in the order rolled.

    /** Which dice to reroll: any of them, one click each, then Done. Was a loud stub. */
    public List<Integer> chooseDiceToReroll(List<Integer> rolls) {
        List<Integer> left = new java.util.ArrayList<>(rolls);
        List<Integer> chosen = new java.util.ArrayList<>();
        forge.game.card.CardCollection by = forge.game.ability.effects.RollDiceEffect.getRerollCards(player, MONITOR);
        String price = by.isEmpty() ? null : costWords(by.get(0).getSVar("RollRerollCost"));
        while (!left.isEmpty()) {
            List<Integer> offered = new java.util.ArrayList<>(left);
            int picked = seat.looking.arranged(diceLayout("reroll", offered, by, price), () -> seat.askIndex("chooseDiceToReroll",
                    rollLabels(offered), false, "You rolled " + rollList(rolls)
                    + ". Choose dice to reroll" + (chosen.isEmpty() ? ", or pass." : " (" + rollList(chosen)
                    + " chosen), or pass when done.")));
            if (picked < 0) {
                break;
            }
            chosen.add(left.remove(picked));
        }
        return chosen;
    }

    /** Which roll to change by one, or none. Was a loud stub. */
    public Integer chooseRollToModify(List<Integer> rolls) {
        List<forge.game.card.Card> by = forge.game.ability.effects.RollDiceEffect.getIncrementCards(player, XENO,
                NIGHT_SHIFT);
        int picked = seat.looking.arranged(diceLayout("nudge", rolls, by, null), () -> seat.askIndex("chooseRollToModify",
                rollLabels(rolls), false, "You rolled " + rollList(rolls) + ". Choose a roll to change by one, or pass."));
        return picked < 0 ? null : rolls.get(picked);
    }

    /** Which roll to ignore (one must be). Was a loud stub. */
    public Integer chooseRollToIgnore(List<Integer> rolls) {
        int picked = seat.looking.arranged(diceLayout("ignore", rolls, java.util.List.of(), null), () -> seat.askIndex(
                "chooseRollToIgnore", rollLabels(rolls), true, "You rolled " + rollList(rolls) + ". Choose a roll to ignore."));
        return rolls.get(Math.max(0, picked));
    }

    /** Which result to exchange with a creature's power or toughness, or none. Was a loud stub. */
    public forge.game.ability.effects.RollDiceEffect.DieRollResult chooseRollToSwap(
            List<forge.game.ability.effects.RollDiceEffect.DieRollResult> rolls) {
        List<String> labels = new java.util.ArrayList<>();
        rolls.forEach(r -> labels.add("Roll: " + r.getModifiedValue()));
        List<Integer> values = new java.util.ArrayList<>();
        rolls.forEach(r -> values.add(r.getModifiedValue()));
        int picked = seat.looking.arranged(diceLayout("swap", values, java.util.List.of(), null), () -> seat.askIndex(
                "chooseRollToSwap", labels, false,
                "Choose a roll to exchange with a creature's power or toughness, or pass."));
        return picked < 0 ? null : rolls.get(picked);
    }

    /** Exchange the roll with power or with toughness, or neither. Was a loud stub. */
    public String chooseRollSwapValue(List<String> swapChoices, Integer currentResult, int power, int toughness) {
        com.google.gson.JsonObject how = diceLayout("swapValue", java.util.List.of(currentResult),
                java.util.List.of(), null);
        how.getAsJsonObject("dice").addProperty("power", power);
        how.getAsJsonObject("dice").addProperty("toughness", toughness);
        int picked = seat.looking.arranged(how, () -> seat.askIndex("chooseRollSwapValue", swapChoices, false, "Exchange the roll of "
                + currentResult + " with power (" + power + ") or toughness (" + toughness + ")? Pass for neither."));
        return picked < 0 ? null : swapChoices.get(picked);
    }

    /**
     * A sector -- Unfinity's "space sculptor" (Space Beleren): each creature
     * is assigned to Alpha, Beta or Gamma by its controller, and some
     * effects pick one sector. A port of Forge's human controller: one
     * answer per sector. Phase 8 Amendment 1. Was a loud stub.
     */
    public String chooseSector(forge.game.card.Card assignee, String ai, List<String> sectors) {
        String prompt = assignee == null ? "Choose a sector."
                : "Assign " + ViewerSnapshot.nameFor(assignee, player.getView()) + " to a sector.";
        return sectors.get(Math.max(0, seat.askIndex("chooseSector", sectors, true, prompt)));
    }

    /**
     * Which sprocket a Contraption is assembled onto -- Unstable (Phase 8
     * Amendments 1 and 3). A port of Forge's human controller: one answer
     * per sprocket, each saying how many Contraptions are on it already
     * and which one is cranked next turn. Was a loud stub.
     */
    public int chooseSprocket(forge.game.card.Card assignee, List<Integer> sprockets) {
        int next = (player.getCrankCounter() % 3) + 1;
        List<String> labels = new java.util.ArrayList<>();
        for (int sprocket : sprockets) {
            int there = forge.game.card.CardLists.count(player.getCardsIn(forge.game.zone.ZoneType.Battlefield),
                    forge.game.card.CardPredicates.isContraptionOnSprocket(sprocket));
            labels.add("Sprocket " + sprocket + (there > 0 ? " (" + PlainWords.number(there) + " "
                    + (there == 1 ? "Contraption" : "Contraptions") + " on it)" : "")
                    + (sprocket == next ? ", cranks next turn" : ""));
        }
        // Phase 9 W-17 -- the sprocket the crank marker moves to next turn.
        return sprockets.get(Math.max(0, seat.looking.arranged(MatchController.layout("crankNext", String.valueOf(next)), () -> seat.askIndex(
                "chooseSprocket", labels, true,
                "Assemble " + ViewerSnapshot.nameFor(assignee, player.getView()) + " onto a sprocket."))));
    }

    /**
     * Which Contraptions on this turn's sprocket to crank -- Unstable. A
     * port of Forge's human controller: any of them, none included, one
     * click each, then Pass. Was a loud stub.
     */
    public List<forge.game.card.Card> chooseContraptionsToCrank(List<forge.game.card.Card> contraptions) {
        if (contraptions.isEmpty()) {
            return contraptions;
        }
        return seat.picks.pickSeveral("chooseContraptionsToCrank", contraptions, 0, contraptions.size(),
                "Crank which Contraptions on sprocket " + player.getCrankCounter() + "?", "", "or pass",
                CostPicks.CRANK);
    }

    /**
     * Spec 0218 (Phase 12 Decision 92, Q1 A) -- which sticker goes on
     * [target]: a port of Forge's human controller, one answer per sticker
     * the engine offers (PutStickerEffect#availableStickers: free, affordable,
     * of the card's kind), a pass only when the card says "may"
     * ([isOptional]). The window draws the player's three sheets as on paper
     * from `arrange.stickers` (Stickers#window): each sticker an answer, used,
     * or dimmed with the engine's own reason. A name sticker's report waits
     * for its place in the name (chooseStickerNamePosition); every other
     * kind is reported to the other player here (Q6 A). Was a loud stub.
     */
    public forge.game.card.sticker.Sticker chooseSticker(java.util.List<forge.game.card.sticker.Sticker> options,
            forge.game.card.Card target, SpellAbility sa, boolean isOptional) {
        if (options == null || options.isEmpty()) {
            return null;
        }
        boolean free = sa != null && sa.hasParam("NoTicketCost");
        java.util.List<String> labels = new java.util.ArrayList<>();
        options.forEach(s -> labels.add(Stickers.label(s, free)));
        com.google.gson.JsonObject how = new com.google.gson.JsonObject();
        how.add("stickers", Stickers.window(player, options, target, sa));
        String on = target == null ? "it" : ViewerSnapshot.nameFor(target, player.getView());
        if (sa != null) {
            seat.host.questionFacts.offerSubject(sa, player.getView());
        }
        int picked = seat.looking.arranged(how, () -> seat.askIndex("chooseSticker", labels, !isOptional,
                "Choose a sticker. It goes on " + on + "."));
        forge.game.card.sticker.Sticker chosen = picked < 0
                ? (isOptional ? null : options.get(0)) : options.get(picked);
        if (chosen != null && target != null && chosen.getKind() != forge.game.card.sticker.StickerKind.NAME) {
            // A face-down permanent is not named to the other player (HID-001).
            seat.host.stickerPut(player, target, Stickers.reportWords(player.getName(),
                    target.isFaceDown() ? "a face-down permanent" : target.getName(),
                    chosen.getKind(), chosen.getWord(), chosen.getText(), chosen.getPower(), chosen.getToughness(),
                    null));
        }
        return chosen;
    }

    /**
     * Spec 0218 (Phase 12 Decision 92, Q2 A) -- where a name sticker's word
     * goes: a port of Forge's human controller. A name with a blank
     * ("_____ Goblin") fills its blank with no question (CR 123.6a); any
     * other name is asked, each answer the finished name ("Hot Dog
     * Aerialephant", "Aerialephant Hot Dog"), never skipped (CR 123.6b).
     * The other player's report goes from here, with the new name (Q6 A).
     */
    public int chooseStickerNamePosition(forge.game.card.sticker.Sticker sticker, forge.game.card.Card target) {
        String name = target == null ? "" : target.getName();
        int position = 0;
        if (target != null && !(name == null || name.isBlank() || target.stickerWouldFillBlank())) {
            int words = name.split(" ").length;
            java.util.List<String> names = new java.util.ArrayList<>();
            for (int at = 0; at <= words; at++) {
                names.add(forge.game.card.Card.addStickerWord(name, sticker.getWord(), at));
            }
            com.google.gson.JsonObject how = new com.google.gson.JsonObject();
            com.google.gson.JsonObject facts = new com.google.gson.JsonObject();
            facts.addProperty("word", sticker.getWord());
            facts.addProperty("target", "card:" + target.getId());
            how.add("stickerName", facts);
            position = Math.max(0, seat.looking.arranged(how, () -> seat.askIndex("chooseStickerNamePosition", names, true,
                    "Where does \"" + sticker.getWord() + "\" go? Choose the card's new name.")));
        }
        if (target != null) {
            String after = name == null || name.isBlank() ? sticker.getWord()
                    : forge.game.card.Card.addStickerWord(name, sticker.getWord(), position);
            boolean hidden = target.isFaceDown();
            seat.host.stickerPut(player, target, Stickers.reportWords(player.getName(),
                    hidden ? "a face-down permanent" : name, sticker.getKind(), sticker.getWord(), null, 0, 0,
                    hidden ? null : after));
        }
        return position;
    }

    /**
     * Spec 0218 (Phase 12 Decision 92, Q3 A) -- which card of a merged
     * (mutated) or melded permanent keeps its stickers as it leaves the
     * battlefield (CR 123.5c): a port of Forge's human controller, asked of
     * the owner in today's choosing window, one card, no pass. Was a loud stub.
     */
    public forge.game.card.Card chooseCardToKeepStickers(forge.game.card.CardCollectionView options) {
        if (options == null || options.isEmpty()) {
            return null;
        }
        forge.game.card.Card chosen = seat.oneChoice.chooseOne(options, null, null, "Choose the card that keeps the stickers.",
                false, false);
        return chosen == null ? options.get(0) : chosen;
    }

    // Forge's own words for the cards that change a roll (RollDiceEffect).
    private static final String MONITOR = "Once each turn, you may pay {1} to reroll one or more dice you rolled.";
    private static final String XENO = "After you roll a die, you may remove a +1/+1 counter from Xenosquirrels. If you"
            + " do, increase or decrease the result by 1.";
    private static final String NIGHT_SHIFT = "After you roll a die, you may pay 1 life. If you do, increase or"
            + " decrease the result by 1. Do this only once each turn.";

    /**
     * Phase 9 W-17 (Amendment 19) -- what a roll question's window draws:
     * the dice offered and how many sides they have (from the ability
     * rolling, on the stack: Ebony Fly's d6), and the cards letting this
     * player change the roll, with the price when there is one.
     */
    private com.google.gson.JsonObject diceLayout(String how, List<Integer> rolls,
            List<forge.game.card.Card> by, String price) {
        com.google.gson.JsonObject dice = new com.google.gson.JsonObject();
        dice.addProperty("how", how);
        dice.addProperty("sides", rollingSides());
        com.google.gson.JsonArray values = new com.google.gson.JsonArray();
        rolls.forEach(values::add);
        dice.add("rolls", values);
        com.google.gson.JsonArray cards = new com.google.gson.JsonArray();
        for (forge.game.card.Card card : by) {
            com.google.gson.JsonObject one = new com.google.gson.JsonObject();
            one.addProperty("id", "card:" + card.getId());
            one.addProperty("name", ViewerSnapshot.nameFor(card, player.getView()));
            cards.add(one);
        }
        dice.add("by", cards);
        if (price != null) {
            dice.addProperty("price", price);
        }
        com.google.gson.JsonObject layout = new com.google.gson.JsonObject();
        layout.add("dice", dice);
        return layout;
    }

    /** The sides of the die the resolving ability rolls; a d6 when it doesn't say. */
    private int rollingSides() {
        SpellAbility top = player.getGame().getStack().isEmpty() ? null
                : player.getGame().getStack().peekAbility();
        for (SpellAbility sa = top; sa != null; sa = sa.getSubAbility()) {
            if (sa.getApi() == forge.game.ability.ApiType.RollDice) {
                try {
                    return Integer.parseInt(sa.getParamOrDefault("Sides", "6"));
                } catch (NumberFormatException e) {
                    return 6;
                }
            }
        }
        return 6;
    }

    /** "1" -> "{1}": a cost SVar as mana symbols, the way the page reads them. */
    private static String costWords(String svar) {
        if (svar == null || svar.isBlank()) {
            return null;
        }
        return svar.matches("\\d+") ? "{" + svar + "}" : svar;
    }

    private static List<String> rollLabels(List<Integer> rolls) {
        List<String> labels = new java.util.ArrayList<>();
        rolls.forEach(r -> labels.add("Roll: " + r));
        return labels;
    }

    /** Spec 0113 (W1-203) -- "4 and 5", "3, 4 and 6" (a roll keeps its digit). */
    public static String rollList(List<Integer> rolls) {
        return PlainWords.and(rolls.stream().map(String::valueOf).toList());
    }

    /** As payCostToPreventEffect, for a cost paid during a die roll (a reroll's or a nudge's price, RollDiceEffect), as Forge's human controller does. */
    public boolean payCostDuringRoll(forge.game.cost.Cost cost, SpellAbility sa) {
        return seat.costsPaid.payWhileResolving(cost, sa, null);
    }
}
