package net.barnflix.proxic.computer;

import forge.ai.AiCardMemory;
import forge.ai.ComputerUtilCard;
import forge.ai.NamedDiscard;
import forge.card.CardType;
import forge.game.Game;
import forge.game.card.Card;
import forge.game.card.CardCollection;
import forge.game.card.CardCollectionView;
import forge.game.card.CardLists;
import forge.game.card.CardPredicates;
import forge.game.player.Player;
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

/**
 * What the computer names when a card asks for a card name, a creature type or a color (the owner's choice: it guesses
 * fairly). The engine's own answer to these counts the other player's library and hand. This one counts only what has
 * been seen: the cards in the open and those shown to it this turn. Having seen nothing that fits, it goes by its own
 * deck. Each answer is empty when the engine's needs no hidden card, and then the engine's stands.
 */
final class SeenCards {
    private static final String IN_THEIR_DECK = "MostProminentInHumanDeck";
    private static final String THEIR_CREATURES = "MostProminentHumanCreatures";
    /** What the engine names when it knows nothing. */
    private static final String ANY_CARD = "Morphling";

    private final Player me;

    SeenCards(Player me) {
        this.me = me;
    }

    Optional<String> name(SpellAbility sa, String valid) {
        String logic = sa.getParam("AILogic");
        boolean discard = NamedDiscard.LOGIC.equals(logic) && NamedDiscard.discardTarget(sa) != me;
        if (logic != null && !logic.equals(IN_THEIR_DECK) && !discard) {
            return Optional.empty();
        }
        CardCollectionView fits = fitting(theirs(), sa, valid);
        CardCollectionView held = CardLists.filter(fits, c -> c.isInZone(ZoneType.Hand));
        String name = ComputerUtilCard.getMostProminentCardName(first(discard ? held : fits, fits,
                fitting(me.getAllCards(), sa, valid)));
        return Optional.of(name.isEmpty() ? ANY_CARD : name);
    }

    Optional<String> creatureType(SpellAbility sa, Collection<String> valid) {
        if (!"MostProminentOppControls".equals(sa.getParam("AILogic"))) {
            return Optional.empty();
        }
        for (CardCollectionView cards : List.of(me.getOpponents().getCardsIn(ZoneType.Battlefield), theirs(),
                me.getAllCards())) {
            String type = ComputerUtilCard.getMostProminentType(cards, valid);
            if (CardType.isACreatureType(type)) {
                return Optional.of(type);
            }
        }
        return valid.stream().findFirst();
    }

    Optional<String> color(SpellAbility sa, List<String> options) {
        String logic = sa.getParamOrDefault("AILogic", "");
        CardCollectionView seen = theirs();
        switch (logic) {
            case IN_THEIR_DECK:
                break;
            case "MostProminentInGame":
                seen = CardCollection.combine(seen, me.getAllCards());
                break;
            case THEIR_CREATURES:
                if (theyHaveCreatures()) {
                    return Optional.empty();
                }
                seen = CardLists.filter(seen, CardPredicates.CREATURES);
                break;
            case "MostProminentInActivePlayerHand":
                if (me.getGame().getPhaseHandler().isPlayerTurn(me)) {
                    return Optional.empty();
                }
                break;
            default:
                return Optional.empty();
        }
        return Optional.of(ComputerUtilCard.getMostProminentColor(first(seen, me.getAllCards()), options));
    }

    /** Protection from a color, with no creature of theirs and nothing on the stack to protect from. */
    Optional<String> protection(SpellAbility sa, List<String> options) {
        String logic = sa.getParam("AILogic");
        if (logic != null && !logic.equals(THEIR_CREATURES) || theyHaveCreatures() || !me.getGame().getStack().isEmpty()) {
            return Optional.empty();
        }
        return Optional.of(ComputerUtilCard.getMostProminentColor(first(theirs(), me.getAllCards())))
                .filter(options::contains);
    }

    private boolean theyHaveCreatures() {
        return !me.getOpponents().getCreaturesInPlay().isEmpty();
    }

    /** The other players' cards that any player in this seat could name: in the open, or shown to it this turn. */
    private CardCollection theirs() {
        Game game = me.getGame();
        return CardLists.filter(CardLists.filterControlledBy(game.getCardsInGame(), me.getOpponents()),
                c -> !c.isFaceDown() && (c.getView().canBeShownTo(me.getView())
                        || AiCardMemory.isRememberedCard(me, c, AiCardMemory.MemorySet.REVEALED_CARDS)));
    }

    private static CardCollectionView fitting(CardCollectionView cards, SpellAbility sa, String valid) {
        CardCollectionView spells = CardLists.filter(cards, CardPredicates.NON_LANDS);
        Card source = sa.getHostCard();
        return valid == null || valid.isEmpty() ? spells
                : CardLists.getValidCards(spells, valid, source.getController(), source, sa);
    }

    /** The first of these with a card in it, or the last. */
    private static CardCollectionView first(CardCollectionView... lists) {
        for (CardCollectionView list : lists) {
            if (!list.isEmpty()) {
                return list;
            }
        }
        return lists[lists.length - 1];
    }
}
