package net.barnflix.proxic.worker.game.report;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import forge.LobbyPlayer;
import forge.game.card.Card;
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.game.run.DecisionGate;
import net.barnflix.proxic.worker.game.run.GameHost;
import net.barnflix.proxic.worker.game.run.RealCardsTest;

import java.util.Map;

/** The owner's choice: a card an effect reveals is a standard report, for the other player only. */
class RevealReportTest extends RealCardsTest {
    private Causes causes;

    private void newWatchedGame() throws ReflectiveOperationException {
        newGameWithControllers();
        causes = host.watchCauses(game);
        java.lang.reflect.Field seatOf = GameHost.class.getDeclaredField("seatOf");
        seatOf.setAccessible(true);
        @SuppressWarnings("unchecked")
        Map<LobbyPlayer, Integer> bySeat = (Map<LobbyPlayer, Integer>) seatOf.get(host);
        seats.forEach((player, seat) -> bySeat.put(player.getLobbyPlayer(), seat));
    }

    private JsonObject reportFor(int seat) {
        return causes.revealFor(seat, card -> {
            JsonObject face = new JsonObject();
            face.addProperty("name", card.getName());
            return face;
        });
    }

    /** [name]'s own trigger resolving for Alice. */
    private Thread resolves(String name) {
        Card card = put(alice, name, ZoneType.Battlefield);
        SpellAbility sa = card.getTriggers().get(0).ensureAbility();
        sa.setActivatingPlayer(alice);
        game.getStack().addAndUnfreeze(sa);
        return onItsOwnThread(() -> game.getStack().resolveStack());
    }

    @Test
    void delverAsksWithTheCardItselfAndTellsTheOtherOnlyOnceItIsShown() throws Exception {
        newWatchedGame();
        Card top = put(alice, "Brainstorm", ZoneType.Library);
        Thread resolving = resolves("Delver of Secrets");
        DecisionGate.Pending asked = nextQuestion();
        assertNotNull(asked);
        assertEquals("Reveal Brainstorm?", asked.prompt());
        assertTrue(top.mayPlayerLook(alice), "the question shows the card");
        assertNull(reportFor(1), "no window about her own card");
        assertNull(reportFor(2), "Bob is told nothing before she chose");
        answer(asked, "confirm:yes");
        resolving.join(5000);
        assertNull(reportFor(1));
        JsonObject bobs = reportFor(2);
        assertEquals("Alice revealed Brainstorm from the top of their library.", bobs.get("said").getAsString());
        assertEquals("Delver of Secrets", bobs.get("source").getAsString());
        assertEquals(1, bobs.get("by").getAsInt());
        assertEquals("Brainstorm",
                bobs.getAsJsonArray("cards").get(0).getAsJsonObject().get("name").getAsString());
    }

    @Test
    void notRevealedMeansNobodyIsTold() throws Exception {
        newWatchedGame();
        put(alice, "Brainstorm", ZoneType.Library);
        Thread resolving = resolves("Delver of Secrets");
        answer(nextQuestion(), "confirm:no");
        resolving.join(5000);
        assertNull(reportFor(1));
        assertNull(reportFor(2));
    }

    @Test
    void anExploredCardIsAskedAboutWithItsPicture() throws Exception {
        newWatchedGame();
        Card top = put(alice, "Shock", ZoneType.Library);
        Thread resolving = resolves("Merfolk Branchwalker");
        DecisionGate.Pending asked = nextQuestion();
        assertEquals("Put Shock into your graveyard?", asked.prompt());
        assertTrue(top.mayPlayerLook(alice), "the question shows the card");
        assertEquals("Alice revealed Shock from the top of their library.", reportFor(2).get("said").getAsString());
        answer(asked, "confirm:no");
        resolving.join(5000);
        assertNull(reportFor(1), "left on top, and she saw it in the question");
    }

    @Test
    void aLookAtYourOwnSaysWhatYouLookedAt() {
        assertEquals("You looked at the top card of your library.", EngineWords.lookedSaid(1, "your", "library", true));
        assertEquals("You looked at the top 3 cards of Bob's library.",
                EngineWords.lookedSaid(3, "Bob's", "library", true));
        assertEquals("You looked at Bob's hand.", EngineWords.lookedSaid(4, "Bob's", "hand", false));
    }
}
