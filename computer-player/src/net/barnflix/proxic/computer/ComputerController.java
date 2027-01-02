package net.barnflix.proxic.computer;

import com.google.common.collect.Multimap;
import forge.LobbyPlayer;
import forge.ai.ComputerUtilMana;
import forge.ai.PlayerControllerAi;
import forge.ai.simulation.ConsultationWin;
import forge.card.ColorSet;
import forge.card.ICardFace;
import forge.card.MagicColor;
import forge.card.mana.ManaCost;
import forge.deck.Deck;
import forge.deck.DeckSection;
import forge.game.Game;
import forge.game.GameObject;
import forge.game.card.Card;
import forge.game.card.CardCollectionView;
import forge.game.card.CardView;
import forge.game.combat.Combat;
import forge.game.cost.Cost;
import forge.game.cost.CostPartMana;
import forge.game.mana.Mana;
import forge.game.mana.ManaConversionMatrix;
import forge.game.mana.ManaCostBeingPaid;
import forge.game.phase.PhaseHandler;
import forge.game.player.Player;
import forge.game.player.PlayerView;
import forge.game.spellability.SpellAbility;
import forge.game.zone.CostPaymentStack;
import forge.game.zone.ZoneType;
import forge.item.PaperCard;

import net.barnflix.proxic.worker.game.ask.MatchController;
import net.barnflix.proxic.worker.game.combat.Attacks;
import net.barnflix.proxic.worker.game.pay.Payments;
import net.barnflix.proxic.worker.game.run.GameHost;
import net.barnflix.proxic.worker.game.run.StackRests;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Predicate;

/**
 * The engine's computer player at our table. The engine decides everything;
 * this only lets the other player follow it: each move waits until the one
 * before it has been seen, and what a player's seat tells the table (coins,
 * dice, reveals, combat) is told for this one too.
 */
final class ComputerController extends PlayerControllerAi {

    /** The owner's choice: about a second between two moves, the time the last one takes on the screen. */
    static final long BEAT_MS = 1000;
    /** As a player's own steps are paced when they have nothing to do in them. */
    private static final long STEP_MS = 400;

    private final GameHost host;
    private final int seat;
    /** A player's seat, for what it tells the table. It is never asked anything. */
    private final MatchController told;
    /** When the board was last sent by this seat (System.nanoTime), or 0 when a player has moved since. */
    private long shownAt;
    private final SeenCards seen;

    /** [seat]: the seat it plays for, its own or the one whose turn it took. */
    ComputerController(Game game, Player player, LobbyPlayer lobbyPlayer, GameHost host, int seat) {
        super(game, player, lobbyPlayer);
        this.host = host;
        this.seat = seat;
        this.seen = new SeenCards(player);
        this.told = new MatchController(game, player, lobbyPlayer, host, seat, seat);
    }

    @Override
    public List<SpellAbility> chooseSpellAbilityToPlay() {
        host.markRunning();
        host.showTheFights();
        shownAt = 0;
        PhaseHandler now = getGame().getPhaseHandler();
        boolean ownMain = now.isPlayerTurn(player) && now.getPhase() != null && now.getPhase().isMain();
        if (ownMain) {
            show(); // the last move, before thinking about the next
        }
        List<SpellAbility> chosen = super.chooseSpellAbilityToPlay();
        if (chosen == null || chosen.isEmpty()) {
            if (ownMain && getGame().getStack().isEmpty()) {
                host.stepPause(STEP_MS);
            }
            host.restBeforePass(seat);
            host.holdThePass();
            return null;
        }
        beat();
        host.rests().acted(StackRests.topOf(getGame()));
        return chosen;
    }

    @Override
    public void declareAttackers(Player attacker, Combat combat) {
        Attacks.refresh(combat);
        host.declaring(seat, false);
        try {
            super.declareAttackers(attacker, combat);
            if (!combat.getAttackers().isEmpty()) {
                beat();
            }
        } finally {
            host.declared();
        }
    }

    @Override
    public void declareBlockers(Player defender, Combat combat) {
        host.declaring(seat, true);
        try {
            super.declareBlockers(defender, combat);
        } finally {
            host.declared();
        }
        if (!combat.getAllBlockers().isEmpty()) {
            shownAt = 0;
            beat();
        }
    }

    @Override
    public boolean payManaCost(ManaCost toPay, CostPartMana part, SpellAbility sa, String prompt,
            ManaConversionMatrix matrix, boolean effect) {
        // The cost as written: the engine's sum adds the raises (Commander's too) that [toPay] already has.
        CostPaymentStack.Entry paying = player.getGame().costPaymentStack.peek();
        Cost written = paying == null ? new Cost(toPay, effect) : paying.payment().getCost();
        ManaCostBeingPaid due = ComputerUtilMana.calculateManaCost(written, sa, player, true, 0, effect);
        List<Mana> all = sa.getPayingMana();
        int already = all.size();
        boolean paid = super.payManaCost(toPay, part, sa, prompt, matrix, effect);
        if (paid && all.size() > already) {
            List<Mana> spent = all.subList(already, all.size());
            // A cost that an effect put in the written one's place is only in [toPay].
            tellPaid(sa, takes(due, spent) ? due : new ManaCostBeingPaid(toPay), spent);
        }
        return paid;
    }

    /** Whether every mana of [spent] pays a part of [due]. */
    private boolean takes(ManaCostBeingPaid due, List<Mana> spent) {
        ManaCostBeingPaid left = new ManaCostBeingPaid(due);
        for (Mana mana : spent) {
            if (!left.isNeeded(mana, player.getManaPool())) {
                return false;
            }
            left.payMana(mana, player.getManaPool());
        }
        return true;
    }

    /** The coins of a payment, all in one step: which symbol of [due] each mana paid, and the card it came from. */
    private void tellPaid(SpellAbility sa, ManaCostBeingPaid due, List<Mana> spent) {
        Payments.Payment payment = host.payments().open(sa, due.toString(), false);
        List<Payments.Mana> coins = new ArrayList<>();
        for (Mana mana : spent) {
            List<String> before = Payments.shards(due);
            // The coins only show what was paid: one that fits no symbol never ends a game.
            if (due.isNeeded(mana, player.getManaPool())) {
                due.payMana(mana, player.getManaPool());
            }
            Card from = mana.getSourceCard();
            coins.add(new Payments.Mana(Payments.colour(mana.getColor()), Payments.shardPaid(before, Payments.shards(due)),
                    from == null ? "pool" : "card:" + from.getId()));
        }
        host.paid(seat, payment, sa, due.toString(), coins);
    }

    @Override
    public String chooseCardName(SpellAbility sa, Predicate<ICardFace> allowed, String valid, String message) {
        String own = ConsultationWin.nameOutsideLibrary(player, sa); // a play with its own library, not a guess
        return own != null ? own : seen.name(sa, valid).orElseGet(() -> super.chooseCardName(sa, allowed, valid, message));
    }

    @Override
    public String chooseSomeType(String kind, SpellAbility sa, Collection<String> valid, boolean optional) {
        return (kind.equals("Creature") ? seen.creatureType(sa, valid) : Optional.<String>empty())
                .orElseGet(() -> super.chooseSomeType(kind, sa, valid, optional));
    }

    @Override
    public ColorSet chooseColors(String message, SpellAbility sa, int min, int max, ColorSet options) {
        List<String> names = options.stream().map(MagicColor.Color::getName).toList();
        return seen.color(sa, names).map(color -> ColorSet.fromNames(List.of(color)))
                .orElseGet(() -> super.chooseColors(message, sa, min, max, options));
    }

    @Override
    public String chooseProtectionType(SpellAbility sa, List<String> options) {
        return seen.protection(sa, options).orElseGet(() -> super.chooseProtectionType(sa, options));
    }

    @Override
    public void notifyOfValue(SpellAbility source, GameObject target, String value) {
        told.notifyOfValue(source, target, value);
    }

    @Override
    public void reveal(CardCollectionView cards, ZoneType zone, Player owner, String message, boolean addSuffix) {
        super.reveal(cards, zone, owner, message, addSuffix);
        told.reveal(cards, zone, owner, message, addSuffix);
    }

    @Override
    public void reveal(List<CardView> cards, ZoneType zone, PlayerView owner, String message, boolean addSuffix) {
        super.reveal(cards, zone, owner, message, addSuffix);
        told.reveal(cards, zone, owner, message, addSuffix);
    }

    @Override
    public void revealAnte(String message, Multimap<Player, PaperCard> removed) {
        told.revealAnte(message, removed);
    }

    /**
     * Nothing: the engine would announce these cards to the other player as the game starts, naming what is in this
     * deck. The host reads them in the room, before the start.
     */
    @Override
    public Map<DeckSection, List<? extends PaperCard>> complainCardsCantPlayWell(Deck myDeck) {
        return null;
    }

    private void show() {
        host.boardSender.publishSnapshots();
        shownAt = System.nanoTime();
    }

    /** Waits until the last move has been on the screen for a moment. */
    private void beat() {
        if (shownAt == 0) {
            show();
        }
        long left = BEAT_MS - (System.nanoTime() - shownAt) / 1_000_000;
        if (left > 0) {
            host.stepPause(left);
        }
    }
}
