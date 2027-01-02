package net.barnflix.proxic.worker.game.ask;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import forge.LobbyPlayer;
import forge.StaticData;
import forge.card.ICardFace;
import forge.deck.Deck;
import forge.game.Game;
import forge.game.Match;
import forge.game.card.Card;
import forge.game.card.CardFactory;
import forge.game.player.IGameEntitiesFactory;
import forge.game.player.Player;
import forge.game.player.PlayerController;
import forge.game.player.RegisteredPlayer;
import forge.game.spellability.SpellAbility;
import net.barnflix.proxic.worker.ForgeFiles;
import net.barnflix.proxic.worker.ForgeRuntime;
import net.barnflix.proxic.worker.game.run.GameHost;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.util.List;

/** A short list of names goes with its cards and with what choosing one does, read from the card's own effect. */
class ShortNameListTest {

    @BeforeAll
    static void loadForge() {
        new ForgeRuntime(ForgeFiles.res().toFile()).ensureLoaded();
    }

    private static final class TestSeat extends LobbyPlayer implements IGameEntitiesFactory {
        TestSeat() {
            super("Alice");
        }

        @Override
        public void hear(LobbyPlayer player, String message) {
        }

        @Override
        public PlayerController createMindSlaveController(Player master, Player slave) {
            return null;
        }

        @Override
        public Player createIngamePlayer(Game game, int id) {
            return new Player(getName(), game, id);
        }
    }

    private static Card card(String name) {
        List<RegisteredPlayer> regs = List.of(
                new RegisteredPlayer(new Deck()).setPlayer(new TestSeat()),
                new RegisteredPlayer(new Deck()).setPlayer(new TestSeat()));
        Game game = new Game(regs, GameHost.matchRules(), new Match(GameHost.matchRules(), regs, "test"));
        return CardFactory.getCard(StaticData.instance().getCommonCards().getCard(name), game.getPlayers().get(0), game);
    }

    /** "Cast a copy of the chosen card without paying": the name's click is the only one. */
    @Test
    void theDukeCastsTheCardChosen() {
        SpellAbility enters = card("The Duke of Midrange").getTriggers().get(0).ensureAbility();
        assertEquals("cast", NamesAndColors.doesWithTheName(enters));
        assertFalse(NamesAndColors.castsTheName(enters), "choosing the name is not the casting");
        assertTrue(NamesAndColors.castsTheName(enters.getSubAbility()));
    }

    /** Garth's copy is cast for its cost, if you like. */
    @Test
    void garthsCopyIsPaidFor() {
        for (SpellAbility ability : card("Garth One-Eye").getSpellAbilities()) {
            if (ability.getApi() == forge.game.ability.ApiType.NameCard) {
                assertEquals("mayPay", NamesAndColors.doesWithTheName(ability));
                return;
            }
        }
        throw new AssertionError("Garth One-Eye names no card");
    }

    /** An effect that only names a card promises nothing about it. */
    @Test
    void anEffectThatOnlyNamesSaysNothing() {
        for (SpellAbility ability : card("Pithing Needle").getSpellAbilities()) {
            assertEquals(null, NamesAndColors.doesWithTheName(ability));
        }
    }

    @Test
    void eachCardTravelsWithItsWords() {
        ICardFace bolt = StaticData.instance().getCommonCards().getFaceByName("Lightning Bolt");
        ICardFace lotus = StaticData.instance().getCommonCards().getFaceByName("Black Lotus");
        JsonObject named = NamesAndColors.namedCards(null, List.of(bolt, lotus)).getAsJsonObject("named");
        assertFalse(named.has("does"));
        JsonObject first = named.getAsJsonArray("cards").get(0).getAsJsonObject();
        assertEquals("Lightning Bolt", first.get("name").getAsString());
        assertEquals("Instant", first.get("types").getAsString());
        assertEquals("Lightning Bolt deals 3 damage to any target.", first.get("text").getAsString());
        assertEquals("Black Lotus", named.getAsJsonArray("cards").get(1).getAsJsonObject().get("name").getAsString());
    }
}
