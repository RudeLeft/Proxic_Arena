package net.barnflix.proxic.worker.game.view;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import forge.game.card.Card;
import forge.game.card.CounterEnumType;
import forge.game.card.sticker.AppliedSticker;
import forge.game.card.sticker.Sticker;
import forge.game.card.sticker.StickerKind;
import forge.game.card.sticker.StickerSheet;
import forge.game.player.Player;
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;

import java.util.ArrayList;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Spec 0218 (Phase 12 Decision 92) -- Unfinity's stickers, as the page reads
 * them. Everything here is read from the engine's own records (the player's
 * StickerSheets zone, StickerSheet's stickers, Card#getStickers, the
 * resolving PutSticker ability's parameters); nothing is worked out of rules
 * text, and which stickers may be chosen is the engine's list alone
 * (PutStickerEffect#availableStickers, ARCH-002). Pure helpers: MatchController
 * asks the three questions with them, ViewerSnapshot sends the sheets and a
 * card's stickers, ActionReports words the other player's report.
 *
 * <p>Hidden information: sheets are public (CR 123.2c; the engine's own view
 * rule shows the StickerSheets zone to every player), and so are the stickers
 * on a permanent (CR 123.3). A card loses its stickers when it goes to a hidden
 * zone (CR 123.5, GameAction#changeZone), and a card the viewer may not
 * identify is never described past "face down" (ViewerSnapshot), so a
 * sticker never says what a hidden card is.
 */
public final class Stickers {

    private Stickers() {
    }

    /** CR 123.5 -- the zones a sticker stays on a card in: the engine's own test (StickerSheet). */
    private static final EnumSet<ZoneType> PUBLIC_ZONES = publicZones();

    private static EnumSet<ZoneType> publicZones() {
        EnumSet<ZoneType> out = EnumSet.noneOf(ZoneType.class);
        for (ZoneType z : ZoneType.values()) {
            if (!z.isHidden()) {
                out.add(z);
            }
        }
        return out;
    }

    /** The page's word for a sticker's kind: "name", "art", "ability", "pt". */
    static String kind(StickerKind kind) {
        return kind.name().toLowerCase(Locale.ROOT);
    }

    /** A player's word for a sticker's kind: "name", "art", "ability", "size". */
    static String kindWords(StickerKind kind) {
        return kind == StickerKind.PT ? "size" : kind(kind);
    }

    /** CR 123.3a -- a sticker is its sheet and its slot, never its text (the engine's identity). */
    static String identity(Sticker s) {
        return s.getSheet().getId() + "/" + s.getSlot();
    }

    /** The stickers on objects [owner] owns, in public zones (CR 123.3c): each is used. */
    static Set<String> used(Player owner) {
        Set<String> out = new HashSet<>();
        for (Card c : owner.getCardsIn(PUBLIC_ZONES)) {
            for (AppliedSticker applied : c.getStickers()) {
                out.add(identity(applied.getSticker()));
            }
        }
        return out;
    }

    /** One sticker as the page draws it on a sheet. */
    static JsonObject sticker(Sticker s) {
        JsonObject out = new JsonObject();
        out.addProperty("slot", s.getSlot());
        out.addProperty("kind", kind(s.getKind()));
        switch (s.getKind()) {
            case NAME -> out.addProperty("word", s.getWord() == null ? "" : s.getWord());
            case ABILITY -> out.addProperty("text", s.getText() == null ? "" : s.getText());
            case PT -> {
                out.addProperty("power", s.getPower());
                out.addProperty("toughness", s.getToughness());
            }
            case ART -> {
            }
        }
        if (s.getTickets() > 0) {
            out.addProperty("tickets", s.getTickets());
        }
        return out;
    }

    /**
     * Each of [owner]'s sticker sheets (the three the game dealt), each
     * sticker with whether it is used. Public (CR 123.2c). Null when the
     * player has none (a deck with no sticker card), so the field is absent.
     */
    static JsonArray sheets(Player owner) {
        List<Card> sheets = new ArrayList<>(owner.getCardsIn(ZoneType.StickerSheets));
        if (sheets.isEmpty()) {
            return null;
        }
        Set<String> used = used(owner);
        JsonArray out = new JsonArray();
        for (Card sheet : sheets) {
            JsonObject one = new JsonObject();
            one.addProperty("name", sheet.getName());
            JsonArray list = new JsonArray();
            for (Sticker s : StickerSheet.getStickers(sheet)) {
                JsonObject st = sticker(s);
                if (used.contains(identity(s))) {
                    st.addProperty("used", true);
                }
                list.add(st);
            }
            one.add("stickers", list);
            out.add(one);
        }
        return out;
    }

    /**
     * Spec 0218 (Q1 A) -- the sticker window's facts: [owner]'s three sheets
     * as on paper, each sticker either one of the engine's [options] (its
     * answer, "chooseSticker:N"), used, or not offered with the reason the
     * engine's own parameters give (too dear, the wrong kind); the card it
     * goes on; the owner's tickets.
     */
    public static JsonObject window(Player owner, List<Sticker> options, Card target, SpellAbility sa) {
        JsonObject out = new JsonObject();
        if (target != null) {
            out.addProperty("target", "card:" + target.getId());
            out.addProperty("targetName", target.getName());
        }
        int tickets = owner.getCounters(CounterEnumType.TICKET);
        out.addProperty("tickets", tickets);
        boolean free = sa != null && sa.hasParam("NoTicketCost");
        if (free) {
            out.addProperty("free", true);
        }
        StickerKind only = sa != null && sa.hasParam("Kind") ? StickerKind.smartValueOf(sa.getParam("Kind")) : null;
        if (only != null) {
            out.addProperty("only", kind(only));
        }
        Integer max = null;
        if (sa != null && sa.hasParam("MaxTickets")) {
            try {
                max = forge.game.ability.AbilityUtils.calculateAmount(sa.getHostCard(), sa.getParam("MaxTickets"), sa);
            } catch (RuntimeException e) {
                max = null;
            }
        }
        String host = sa == null || sa.getHostCard() == null ? "This card" : sa.getHostCard().getName();
        Set<String> used = used(owner);
        JsonArray sheets = new JsonArray();
        for (Card sheet : owner.getCardsIn(ZoneType.StickerSheets)) {
            JsonObject one = new JsonObject();
            one.addProperty("name", sheet.getName());
            JsonArray list = new JsonArray();
            for (Sticker s : StickerSheet.getStickers(sheet)) {
                JsonObject st = sticker(s);
                int at = indexOf(options, s);
                if (at >= 0) {
                    st.addProperty("option", "chooseSticker:" + at);
                } else if (used.contains(identity(s))) {
                    st.addProperty("used", true);
                } else {
                    st.addProperty("why", whyNot(s, only, tickets, free, max, host));
                }
                list.add(st);
            }
            one.add("stickers", list);
            sheets.add(one);
        }
        out.add("sheets", sheets);
        return out;
    }

    private static int indexOf(List<Sticker> options, Sticker s) {
        for (int i = 0; i < options.size(); i++) {
            if (identity(options.get(i)).equals(identity(s))) {
                return i;
            }
        }
        return -1;
    }

    /**
     * Why the engine did not offer an unused sticker, from the same
     * parameters it filtered by (PutStickerEffect#availableStickers): the
     * wrong kind, more tickets than the card allows, more tickets than the
     * player has, or a sticker the game cannot use yet. Pure, for the test.
     */
    static String whyNot(Sticker s, StickerKind only, int tickets, boolean free, Integer max, String host) {
        if (only != null && s.getKind() != only) {
            return host + " puts only " + article(kindWords(only)) + " " + kindWords(only) + " sticker.";
        }
        if (!s.isImplemented()) {
            return "This sticker can't be used in a game yet.";
        }
        if (max != null && s.getTickets() > max) {
            return host + " allows a ticket cost of " + max + " or less.";
        }
        if (!free && s.getTickets() > tickets) {
            return "Needs " + s.getTickets() + " " + (s.getTickets() == 1 ? "ticket" : "tickets") + ". You have "
                    + tickets + ".";
        }
        return "Not offered now.";
    }

    private static String article(String word) {
        return "aeiou".indexOf(Character.toLowerCase(word.charAt(0))) >= 0 ? "an" : "a";
    }

    /** One answer's words (the button's label; the page draws the sheet): "Minotaur (name)", "5/4 (size), 5 tickets". */
    public static String label(Sticker s, boolean free) {
        String what = switch (s.getKind()) {
            case NAME -> s.getWord();
            case ART -> "Art sticker " + s.getSlot().replaceAll("[^0-9]", "");
            case ABILITY -> s.getText();
            case PT -> s.getPower() + "/" + s.getToughness();
        };
        String cost = !free && s.getTickets() > 0
                ? ", " + s.getTickets() + " " + (s.getTickets() == 1 ? "ticket" : "tickets") : "";
        // Spec 0224 -- the sheet after a comma: a middle dot is only WHO · CARD
        // (Decision 29), and "List choices" shows this label whole.
        return what + " (" + kindWords(s.getKind()) + ")" + cost + ", from " + s.getSheet().getName();
    }

    /**
     * Spec 0218 (Q5 A) -- the stickers on [card], oldest first, for the name
     * bar, the sticker sigil and the close-up's Stickers section; null for
     * none. Each with its sheet's name (public, as the sheet is).
     */
    static JsonArray onCard(Card card) {
        if (card == null || !card.isStickered()) {
            return null;
        }
        JsonArray out = new JsonArray();
        List<AppliedSticker> list = new ArrayList<>(card.getStickers());
        list.sort(java.util.Comparator.comparingLong(AppliedSticker::getTimestamp));
        for (AppliedSticker applied : list) {
            JsonObject one = sticker(applied.getSticker());
            one.remove("slot");
            one.addProperty("sheet", applied.getSticker().getSheet().getName());
            out.add(one);
        }
        return out;
    }

    /**
     * Spec 0218 (Q5 A) -- the name [card] was printed with, when a name
     * sticker changed it ("_____ Goblin" under "Minotaur Goblin"); null
     * otherwise. The server finds the card's picture by it.
     */
    static String printedName(Card card) {
        if (card == null || !card.isStickered()) {
            return null;
        }
        boolean named = false;
        for (AppliedSticker applied : card.getStickers()) {
            named |= applied.getKind() == StickerKind.NAME;
        }
        if (!named) {
            return null;
        }
        String printed = card.getCurrentState() == null ? null : card.getCurrentState().getName();
        return printed == null || printed.isEmpty() || printed.equals(card.getName()) ? null : printed;
    }

    /**
     * The sticker on [card] whose change has the engine timestamp [stamp]
     * (a size sticker's base power and toughness, an ability sticker's
     * keywords), as "a sticker (Sheet Name)"; null when none.
     */
    static String fromStamp(Card card, long stamp) {
        if (card == null || !card.isStickered()) {
            return null;
        }
        for (AppliedSticker applied : card.getStickers()) {
            if (applied.getTimestamp() == stamp) {
                return "a sticker (" + applied.getSticker().getSheet().getName() + ")";
            }
        }
        return null;
    }

    /**
     * Spec 0218 (Q6 A) -- the other player's report: "Pat put a size sticker
     * on Aerialephant. It's now 5/4." [before] is the card's name before the
     * sticker; [after] its new name (a name sticker) or null. Pure.
     */
    public static String reportWords(String actor, String before, StickerKind kind, String word, String text, int power,
            int toughness, String after) {
        String put = actor + " put " + article(kindWords(kind)) + " " + kindWords(kind) + " sticker on " + before + ".";
        return switch (kind) {
            case NAME -> after == null || after.equals(before) ? put : put + " It's now " + after + ".";
            case PT -> put + " It's now " + power + "/" + toughness + ".";
            case ABILITY -> text == null || text.isBlank() ? put : put + " It now has " + abilityWords(text) + ".";
            case ART -> put;
        };
    }

    /** "Flying" -> "flying"; a whole sentence stays as said, in quotes. */
    static String abilityWords(String text) {
        String t = text.trim();
        if (t.endsWith(".")) {
            t = t.substring(0, t.length() - 1);
        }
        if (t.split("\\s+").length <= 3 && !t.contains(",")) {
            return t.substring(0, 1).toLowerCase(Locale.ROOT) + t.substring(1);
        }
        return "\"" + t + "\"";
    }
}
