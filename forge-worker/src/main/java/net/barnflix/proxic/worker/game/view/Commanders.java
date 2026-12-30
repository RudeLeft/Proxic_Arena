package net.barnflix.proxic.worker.game.view;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import forge.game.Game;
import forge.game.card.Card;
import forge.game.player.Player;
import forge.game.zone.ZoneType;
import forge.item.IPaperCard;
import net.barnflix.proxic.worker.game.report.Moves;

import java.util.Map;

/**
 * Each player's commanders, for the box beside the plate: always there,
 * wherever the card is. Which card it is, how often it was cast from the
 * command zone (each adds {2}, CR 903.8) and the combat damage it dealt each
 * player (CR 903.10a) are public.
 *
 * <p>Where it is stops being public in a hand or a library, and for a card
 * the viewer sees only the back of: then the place is "hidden" and the entry
 * has no card id, so a commander shuffled away and drawn again is told to
 * nobody.
 */
final class Commanders {

    private Commanders() {
    }

    static JsonArray of(Game game, Player viewer, Map<Player, Integer> seatOf) {
        JsonArray out = new JsonArray();
        for (Player owner : game.getRegisteredPlayers()) {
            for (Card commander : owner.getCommanders()) {
                out.add(entry(game, owner, commander, viewer, seatOf));
            }
        }
        return out;
    }

    private static JsonObject entry(Game game, Player owner, Card commander, Player viewer, Map<Player, Integer> seatOf) {
        // The engine makes a new card object at each move; under a merged permanent, the pile is what is seen.
        Card now = game.getCardState(commander);
        if (now.getMergedToCard() != null) {
            now = now.getMergedToCard();
        }
        // The second half of a melded pair is in no zone: the pair is what is seen.
        for (Card pair : game.getCardsIn(ZoneType.Battlefield)) {
            if (commander.equals(pair.getMeldedWith())) {
                now = pair;
            }
        }
        JsonObject entry = new JsonObject();
        entry.addProperty("seat", seatOf.getOrDefault(owner, 0));
        String place = place(now, owner, viewer);
        entry.addProperty("place", place);
        if (!"hidden".equals(place) && !"library".equals(place)) {
            entry.addProperty("id", "card:" + now.getId());
        }
        // The card as its owner registered it, never as it is now: a close-up reads it wherever it went.
        JsonObject card = CardFacts.describe(commander, viewer == null ? null : viewer.getView(), seatOf, true);
        card.remove("id");
        entry.add("card", card);
        IPaperCard paper = commander.getPaperCard();
        entry.addProperty("name", paper.getName());
        entry.addProperty("printing", paper.getEdition() + "/" + paper.getCollectorNumber());
        entry.addProperty("manaCost", paper.getRules().getManaCost().toString());
        entry.addProperty("casts", owner.getCommanderCast(commander));
        JsonArray damage = new JsonArray();
        for (Player hit : game.getRegisteredPlayers()) {
            int dealt = hit.getCommanderDamage(commander);
            if (dealt > 0) {
                JsonObject one = new JsonObject();
                one.addProperty("seat", seatOf.getOrDefault(hit, 0));
                one.addProperty("dealt", dealt);
                damage.add(one);
            }
        }
        entry.add("damage", damage);
        return entry;
    }

    private static String place(Card card, Player owner, Player viewer) {
        ZoneType zone = card.getZone() == null ? null : card.getZone().getZoneType();
        if (zone == ZoneType.Hand || zone == ZoneType.Library) {
            return owner == viewer ? Moves.zoneName(zone) : "hidden";
        }
        boolean seen = !card.isFaceDown()
                || viewer != null && card.getView().canFaceDownBeShownTo(viewer.getView());
        return zone == null || !seen ? "hidden" : Moves.zoneName(zone);
    }
}
