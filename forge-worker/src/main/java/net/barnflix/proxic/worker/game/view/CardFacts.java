package net.barnflix.proxic.worker.game.view;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;

import forge.game.card.Card;
import forge.game.card.CardView;
import forge.game.player.Player;
import forge.game.player.PlayerView;
import forge.game.zone.ZoneType;

import net.barnflix.proxic.worker.game.report.Copies;
import net.barnflix.proxic.worker.game.report.EngineWords;
import net.barnflix.proxic.worker.game.report.PlainWords;

import java.util.Map;

/**
 * One card as it is sent.
 */
public final class CardFacts {

    private CardFacts() {
    }

    /** The order a land's pill lists its mana in. */
    private static final java.util.List<String> MANA_ORDER = java.util.List.of("W", "U", "B", "R", "G", "C");

    /**
     * The mana a card's own mana abilities make, as symbols in
     * WUBRG order then C: a Plains {W}, Hallowed Fountain {W}{U}, Command
     * Tower what Forge says it makes. Read from the abilities it has NOW, so
     * Blood Moon's Fountain makes {R}. Nothing for a land with no mana
     * ability (a fetch land), and nothing for mana Forge only works out
     * when it is made ("Special" mana): not a guess.
     */
    static JsonArray manaMade(Card card) {
        java.util.Set<String> made = new java.util.HashSet<>();
        for (forge.game.spellability.SpellAbility ability : card.getManaAbilities()) {
            forge.game.spellability.AbilityManaPart part = ability.getManaPart();
            if (part == null || part.isSpecialMana()) {
                continue;
            }
            try {
                String produced = part.isAnyMana() ? "W U B R G" : part.mana(ability);
                for (String symbol : String.valueOf(produced).split("\\s+")) {
                    if (MANA_ORDER.contains(symbol)) {
                        made.add(symbol);
                    }
                }
            } catch (RuntimeException e) {
                // A mana ability Forge can only describe while it is being
                // activated: say nothing for it.
            }
        }
        JsonArray out = new JsonArray();
        MANA_ORDER.stream().filter(made::contains).forEach(out::add);
        return out;
    }

    /** A player's floating mana by colour, or null when the pool is empty. */
    static JsonObject manaPool(Player player) {
        forge.game.mana.ManaPool pool = player.getManaPool();
        if (pool == null || pool.totalMana() == 0) {
            return null;
        }
        JsonObject out = new JsonObject();
        // ManaAtom's codes, which are the pool's keys: MagicColor.COLORLESS
        // is 0, not the pool's colourless (32), and asking for it found
        // nothing -- Sol Ring's spare {C} floated unseen.
        byte[] colours = forge.card.mana.ManaAtom.MANATYPES;
        String[] letters = {"W", "U", "B", "R", "G", "C"};
        for (int i = 0; i < colours.length; i++) {
            int n = pool.getAmountOfColor(colours[i]);
            if (n > 0) {
                out.addProperty(letters[i], n);
            }
        }
        return out;
    }


    /**
     * What [player] did this turn, Forge's own
     * counts. How many cards were drawn, never which.
     */
    static JsonObject thisTurn(Player player) {
        JsonObject out = new JsonObject();
        out.addProperty("spells", player.getSpellsCastThisTurn());
        out.addProperty("drawn", player.getNumDrawnThisTurn());
        out.addProperty("landPlayed", player.getLandsPlayedThisTurn() > 0);
        out.addProperty("lifeGained", player.getLifeGainedThisTurn());
        out.addProperty("lifeLost", player.getLifeLostThisTurn());
        out.addProperty("attacked", !player.getCreaturesAttackedThisTurn().isEmpty());
        out.addProperty("leftBattlefield", player.hasRevolt());
        out.addProperty("crime", player.getCommittedCrimeThisTurn() > 0);
        return out;
    }

    /** A card as [viewer] may know it -- a question's "looking at" cards. */
    public static JsonObject describeFor(Card card, PlayerView viewer, Map<Player, Integer> seatOf) {
        return describe(card, viewer, seatOf);
    }

    /**
     * A card its owner put on top of its own library in
     * an order it chose (KnownTops): described as shown to that owner.
     */
    public static JsonObject describeShown(Card card, PlayerView owner, Map<Player, Integer> seatOf) {
        return describe(card, owner, seatOf, true);
    }

    public static JsonObject describe(Card card, PlayerView viewer, Map<Player, Integer> seatOf) {
        return describe(card, viewer, seatOf, false);
    }

    /**
     * The soulbond partner's id ("card:N"), or null: Forge's
     * current pair, and only when both cards are on the battlefield and in
     * play (not phased out).
     */
    static String pairedWith(Card card) {
        Card partner = card.getPairedWith();
        if (partner == null || partner.getId() == card.getId()) {
            return null;
        }
        if (!onTable(card) || !onTable(partner)) {
            return null;
        }
        return "card:" + partner.getId();
    }

    private static boolean onTable(Card card) {
        Card now = card.getGame() == null ? null : card.getGame().getCardState(card, null);
        Card real = now == null ? card : now;
        return real.isInPlay() && !real.isPhasedOut();
    }

    /**
     * One card, as this viewer may see it.
     *
     * The two checks (ViewerSnapshot), in order, and the name read only
     * if both pass. Everything else about the card — that it
     * exists, who controls it, whether it is tapped — is public
     * on the battlefield and is sent regardless, because hiding
     * it would misrepresent the board rather than protect
     * anything.
     *
     * {@code shown}: Forge revealed this card to this viewer,
     * so it is known to them wherever it now lies, unless it now lies
     * face down.
     */
    static JsonObject describe(Card card, PlayerView viewer, Map<Player, Integer> seatOf, boolean shown) {
        CardView view = card.getView();
        JsonObject entry = new JsonObject();

        // The SAME id a decision candidate uses, so
        // the browser never has to match things up by name.
        entry.addProperty("id", "card:" + card.getId());
        entry.addProperty("seat", seatOf.getOrDefault(card.getController(), 0));
        // Whose card it IS, which `seat` is not once control changes: a
        // creature taken with Control Magic sits on the thief's side but
        // came out of its owner's deck, and its picture is in that deck.
        // Public, as ownership of a card on the table always is.
        entry.addProperty("owner", seatOf.getOrDefault(card.getOwner(), 0));
        // When it arrived where it is, Forge's own game
        // timestamp: a row keeps arrival order.
        entry.addProperty("enteredAt", card.getGameTimestamp());
        // Identical tokens pile.
        if (card.isToken()) {
            entry.addProperty("token", true);
        }
        entry.addProperty("tapped", view.isTapped());
        entry.addProperty("faceDown", view.isFaceDown());
        // Public facts about a permanent, whatever it is:
        // phased out (Forge's own flag), its regeneration shields waiting
        // (Card#getShieldCount: made by a Regenerate ability, used by a
        // destroy, gone at cleanup), and indestructible (the keyword Forge
        // applies now). Only on the battlefield.
        if (card.isInPlay() || card.isPhasedOut()) {
            if (card.isPhasedOut()) {
                entry.addProperty("phasedOut", true);
            }
            if (card.getShieldCount() > 0) {
                entry.addProperty("shields", card.getShieldCount());
            }
            if (card.hasKeyword(forge.game.keyword.Keyword.INDESTRUCTIBLE)) {
                entry.addProperty("indestructible", true);
            }
            // "prevent the next N damage" waiting on it:
            // Forge's own total (GameEntityView#getPreventNextDamage, kept by
            // DamagePreventEffect and CardDamageTable). Public: announced.
            int preventNext = view.getPreventNextDamage();
            if (preventNext > 0) {
                entry.addProperty("preventNext", preventNext);
            }
        }
        // A soulbond pair: the partner's snapshot id (PROTO-001),
        // from Forge's current pair (Card#getPairedWith), only while BOTH are
        // on the battlefield: a card that has left can keep its link for a
        // moment (GameAction keeps a real token's), and an id of a card
        // elsewhere would name a card this viewer's board need not show.
        // Public: a pair is made by a trigger everyone saw, and both cards
        // are on the table; the same for both seats and a spectator, face
        // down or not (an id is not an identity; the page names it as the
        // viewer may know it).
        String partner = pairedWith(card);
        if (partner != null) {
            entry.addProperty("pairedWith", partner);
        }

        boolean maySee = viewer == null
                ? ViewerSnapshot.publicly(view, seatOf.keySet())
                : (shown && !view.isFaceDown())
                        || (view.canBeShownTo(viewer) && view.canFaceDownBeShownTo(viewer));
        entry.addProperty("known", maySee);

        if (!maySee) {
            // No identity of ANY kind. Not sent and then hidden
            // — never serialised at all. That includes
            // the things a board would like to draw: a
            // face-down creature's real power and toughness are
            // as hidden as its name, and sending them would let
            // anybody work out what it is.
            entry.addProperty("name", "Face-down");
            // The owner's choice: a face-down CREATURE is shown
            // as what the rules make public -- a nameless 2/2 creature,
            // with whatever has visibly happened to it (pumps, damage,
            // counters, combat). Forge's CURRENT state of a face-down
            // card is exactly that face-down state, so nothing of the
            // real card is read here: no name, printing, keywords or
            // faces, and no real power or toughness.
            CardView.CardStateView down = view.getCurrentState();
            if (view.isFaceDown() && down != null && down.isCreature()) {
                entry.addProperty("kind", "creature");
                entry.addProperty("types", String.valueOf(down.getType()));
                entry.addProperty("power", down.getPower());
                entry.addProperty("toughness", down.getToughness());
                entry.addProperty("damage", view.getDamage());
                CombatFacts.diesByPower(entry, card, down.getPower(), down.getToughness());
                entry.addProperty("sick", view.isSick());
                entry.addProperty("attacking", view.isAttacking());
                entry.addProperty("blocking", view.isBlocking());
                JsonArray counters = new JsonArray();
                card.getCounters().entrySet().forEach(counter -> {
                    JsonObject kind = new JsonObject();
                    kind.addProperty("name", String.valueOf(counter.getElement()));
                    kind.addProperty("count", counter.getCount());
                    counters.add(kind);
                });
                if (counters.size() > 0) {
                    entry.add("counters", counters);
                }
                // What the rules make public of a face-down
                // permanent: the keywords of its face-down state and what
                // effects gave it (a disguised card's ward {2}, a pump's
                // trample), and its public states. Forge's current state IS
                // the face-down one, so nothing of the real card is read.
                JsonArray downKeywords = new JsonArray();
                if (card.isInPlay()) {
                    for (forge.game.keyword.KeywordInterface keyword : card.getUnhiddenKeywords()) {
                        String title = Marks.title(keyword);
                        if (title != null) {
                            downKeywords.add(title);
                        }
                    }
                }
                if (downKeywords.size() > 0) {
                    entry.add("keywords", downKeywords);
                }
            } else {
                entry.addProperty("kind", "unknown");
            }
            JsonObject downStates = States.of(card, seatOf, false);
            if (downStates != null) {
                entry.add("states", downStates);
            }
            return entry;
        }

        CardView.CardStateView state = view.getCurrentState();
        // A locked Room by its own name (only face-up cards reach here).
        String name = view.isFaceDown() ? state.getName() : CardNames.cardName(card);
        // A face-down card's name comes back EMPTY, and code that
        // treated an empty name as "hidden" would blank cards for
        // their OWN controller (measured, 650 times). The visibility
        // answer above decides; the name is only read afterwards.
        //
        // Measured with a real morph: the CURRENT state of a
        // face-down card is the nameless 2/2, so its controller would be
        // shown "Face-down" for its own Willbender. Someone allowed
        // to know (above) is told what it is; `faceDown` says how it
        // is lying, and power and toughness stay the 2/2's.
        if (view.isFaceDown()) {
            String real = card.getState(forge.card.CardStateName.Original).getName();
            if (real != null && !real.isEmpty()) {
                name = real;
            }
        }
        entry.addProperty("name", name == null || name.isEmpty() ? "Face-down" : name);
        // The owner's choice: a card half or a flipped card:
        // the whole card's name, which its picture is filed under, and
        // `flipped` for a flipped Kamigawa card (its own card upside down).
        if (!view.isFaceDown()) {
            CardNames.halfOf(entry, card);
        }
        // The owner's choice: the name a name sticker
        // changed: the close-up's "Printed name", and the server finds the
        // card's picture by it. Only for a card this viewer may identify.
        String printedName = view.isFaceDown() ? null : Stickers.printedName(card);
        if (printedName != null) {
            entry.addProperty("printedName", printedName);
        }

        // The PRINTING Forge built this card from: the
        // set and collector number the import resolved, carried as
        // Forge holds it ("M10/242"). Identity, like the name, so only
        // for a card this viewer may identify (above). A token is not
        // left out: one made from Forge's token database carries its
        // PaperToken (TokenInfo.getProtoType -> CardFactory.getCard),
        // so it gets the token edition's code and collector number;
        // only a card with no edition gets none.
        // A copy of a face-down creature is itself face up, with no name; Forge
        // builds it from the real card, whose printing would give it away.
        boolean nameless = !view.isFaceDown() && (name == null || name.isEmpty());
        forge.item.IPaperCard paper = nameless ? null : card.getPaperCard();
        if (paper != null && paper.getEdition() != null && !paper.getEdition().isEmpty()) {
            entry.addProperty("printing", paper.getEdition() + "/" + paper.getCollectorNumber());
        }

        // WHICH face is up, and which faces the card
        // has, for a card with more than one: a transforming card, a
        // split card, an adventurer, a Room. Forge's own state names
        // (Original, Backside, LeftSplit, Secondary...), so the
        // browser never works out a face from printed text, and
        // nothing about one object implies one picture. Only ever
        // reached for a card this viewer may identify (above); the
        // face-down state is not a face anybody is shown.
        java.util.List<String> faces = new java.util.ArrayList<>();
        for (forge.card.CardStateName each : card.getStates()) {
            if (each == forge.card.CardStateName.FaceDown) {
                continue;
            }
            String faceName = card.getState(each).getName();
            if (faceName != null && !faceName.isEmpty() && !faces.contains(faceName)) {
                faces.add(faceName);
            }
        }
        if (faces.size() > 1) {
            entry.addProperty("face", String.valueOf(state.getState()));
            JsonArray named = new JsonArray();
            faces.forEach(named::add);
            entry.add("faces", named);
            // A Room on the battlefield: its doors still
            // locked, by name (Forge's own list), so the page draws a closed
            // door on that half and opens only that one as it unlocks.
            // Public, as the Room itself is.
            if (card.isRoom() && card.isInZone(ZoneType.Battlefield)) {
                JsonArray locked = new JsonArray();
                card.getLockedRoomNames().forEach(locked::add);
                if (locked.size() > 0) {
                    entry.add("locked", locked);
                }
            }
        }

        // What SORT of thing it is, so a board can group lands
        // away from creatures instead of showing one long row.
        entry.addProperty("kind", kindOf(state));
        entry.addProperty("types", String.valueOf(state.getType()));
        if (card.isToken()) {
            // Which of the tokens with its name it is, for its picture.
            entry.addProperty("colors", state.getColors().getSymbolsString().replaceAll("[^WUBRG]", ""));
        }
        // The printed mana cost of the face that is up, Forge's notation
        // ("{1}{R}"), for a card this viewer may identify (owner
        // Costs on cards in hand, on the stack, close up).
        // A land has none.
        forge.card.mana.ManaCost printed = state.getManaCost();
        if (printed != null && !printed.isNoCost()) {
            entry.addProperty("manaCost", printed.toString());
        }
        // The owner's choice: its rules text NOW, as
        // Forge's own client shows it (rulesText), for a card this viewer may
        // identify (above). The server keeps it only on a card it puts no
        // picture on (MatchArt `wearing` drops it), so the page is sent the
        // words only where the picture would have shown them.
        String rules = rulesText(view, state, name);
        if (rules != null) {
            entry.addProperty("rulesText", rules);
        }

        if (state.isCreature()) {
            entry.addProperty("power", state.getPower());
            entry.addProperty("toughness", state.getToughness());
            // Before counters and effects, for the
            // close-up's "printed 2/3, now 4/5".
            entry.addProperty("basePower", card.getBasePower());
            entry.addProperty("baseToughness", card.getBaseToughness());
            entry.addProperty("damage", view.getDamage());
            CombatFacts.diesByPower(entry, card, state.getPower(), state.getToughness());
            // A creature that cannot attack yet looks identical
            // to one that can, and the difference decides turns.
            entry.addProperty("sick", view.isSick());
            // The owner's choice: haste is shown only on the
            // turn it matters: it came under its controller's control this
            // turn and haste lets it attack anyway. Sent only then.
            if (Marks.hasteMatters(card.isInPlay(), view.isFirstTurnControlled(), view.isSick())) {
                entry.addProperty("hasty", true);
            }
            entry.addProperty("attacking", view.isAttacking());
            entry.addProperty("blocking", view.isBlocking());
        } else if (state.getType().hasSubtype("Vehicle")) {
            // The owner's choice: a Vehicle shows the size it fights with before it is crewed.
            entry.addProperty("idle", state.getPower() + "/" + state.getToughness());
        }

        // The keywords it has NOW, from Forge, after
        // every continuous effect: Humility takes Serra Angel's flying
        // away, an equipment gives one. The board shows these rather
        // than reading printed text, which is wrong exactly when it
        // matters. Forge's own titles ("Flying", "Protection
        // from red").
        JsonArray keywords = new JsonArray();
        for (forge.game.keyword.KeywordInterface keyword : card.getUnhiddenKeywords()) {
            String title = Marks.title(keyword);
            if (title != null) {
                keywords.add(title);
            }
        }
        if (keywords.size() > 0) {
            entry.add("keywords", keywords);
        }
        // On the battlefield: the keywords it has that its
        // face does not print (`gained`, Forge's titles, as above), a "can't
        // be blocked" it was given (`unblockable`), and, on a creature, that it
        // has lost all its abilities (`lostAbilities`: Humility). Public, as
        // the permanent is; only for a card this viewer may identify.
        if (card.isInPlay()) {
            JsonArray gained = Marks.gained(card);
            if (gained.size() > 0) {
                entry.add("gained", gained);
            }
            // The owner's choice: which card gives it which of
            // them, and which power and toughness: Forge's own records
            // (never guessed); a source in a hand or a library is not named.
            // A card field, so the per-card update sends it only
            // when it changes.
            JsonArray givenBy = Marks.givenBy(card);
            if (givenBy.size() > 0) {
                entry.add("givenBy", givenBy);
            }
            if (Marks.unblockable(card)) {
                entry.addProperty("unblockable", true);
            }
            if (state.isCreature() && Marks.lostAll(card)) {
                entry.addProperty("lostAbilities", true);
            }
            // Its states the page draws as state sigils (States).
            JsonObject states = States.of(card, seatOf, true);
            if (states != null) {
                entry.add("states", states);
            }
        }

        JsonArray counters = new JsonArray();
        card.getCounters().entrySet().forEach(counter -> {
            JsonObject kind = new JsonObject();
            kind.addProperty("name", String.valueOf(counter.getElement()));
            kind.addProperty("count", counter.getCount());
            counters.add(kind);
        });
        if (counters.size() > 0) {
            entry.add("counters", counters);
        }

        // A copy (Clone, a token copy) says so, and
        // which card it copied (`copyOf`, its id: stripped by HiddenIds if
        // that card is now somewhere this viewer cannot see), and whose
        // deck has the copied card's picture (`artOwner`, when not its own
        // owner's). Public: a copy's copiable values are on the table.
        if (Copies.isCopy(card)) {
            entry.addProperty("copy", true);
            Card original = Copies.of(card.getGame()).originalOf(card.getGame(), card);
            // Face down since it was copied: the link would say which card it is.
            if (original != null && original.getId() != card.getId() && !original.isFaceDown()) {
                entry.addProperty("copyOf", "card:" + original.getId());
            }
            Player artOwner = Copies.of(card.getGame()).artOwner(card.getGame(), card);
            if (artOwner != null) {
                entry.addProperty("artOwner", seatOf.getOrDefault(artOwner, 0));
            }
        }

        // Public, and the Ring's abilities belong to this creature
        // alone (legendary, can't be blocked by greater power...).
        if (card.isRingBearer()) {
            entry.addProperty("ringBearer", true);
        }
        // A commander, whoever controls it, and a permanent merged with one:
        // its combat damage counts to 21 (CR 903.10a).
        if (card.isCommander()) {
            entry.addProperty("commander", true);
        }

        // Un-sets (public): the sector a creature is
        // in (space sculptor) and the sprocket a Contraption is on.
        if (card.getSector() != null) {
            entry.addProperty("sector", card.getSector());
        }
        if (card.isContraption() && card.getSprocket() >= 1 && card.getSprocket() <= 3) {
            entry.addProperty("sprocket", card.getSprocket());
        }

        // Auras and equipment are drawn WITH what they modify,
        // which is the only arrangement that reads correctly: an
        // equipment in its own row tells you nothing about which
        // creature is now a 5/5.
        CardView attachedTo = view.getAttachedTo();
        if (attachedTo != null) {
            entry.addProperty("attachedTo", "card:" + attachedTo.getId());
        }
        // An Aura on a PLAYER (a Curse): the seat it
        // enchants. Public: it is on the battlefield, attached in view.
        if (card.getEntityAttachedTo() instanceof Player enchanted) {
            entry.addProperty("attachedToPlayer", seatOf.getOrDefault(enchanted, 0));
        }

        // The cards of a mutated creature, top first
        // (Forge's getMergedCards order). Public: a mutated pile's cards are
        // face up on the table. Only reached for a card this viewer may
        // identify (above). Each carries what a picture is found by.
        if (card.hasMergedCard() && card.getMergedCards().size() > 1) {
            JsonArray merged = new JsonArray();
            for (Card part : card.getMergedCards()) {
                JsonObject one = new JsonObject();
                one.addProperty("id", "card:" + part.getId());
                // A creature mutated onto while it was face down is still nobody's to know but its controller's.
                boolean down = part.isRealFaceDown() && !card.getController().getView().equals(viewer);
                one.addProperty("name", down ? "Face-down card" : CardNames.ownName(part, viewer));
                one.addProperty("known", !down);
                one.addProperty("seat", seatOf.getOrDefault(part.getController(), 0));
                one.addProperty("owner", seatOf.getOrDefault(part.getOwner(), 0));
                forge.item.IPaperCard partPaper = part.getPaperCard();
                if (!down && partPaper != null && partPaper.getEdition() != null && !partPaper.getEdition().isEmpty()) {
                    one.addProperty("printing", partPaper.getEdition() + "/" + partPaper.getCollectorNumber());
                }
                if (part.isToken()) {
                    one.addProperty("token", true);
                }
                merged.add(one);
            }
            entry.add("merged", merged);
        }
        return entry;
    }

    /**
     * One word for how to draw it.
     *
     * Read off Forge's type line rather than guessed from the
     * name — the old project's client decided land-ness from
     * basic-land names and put every nonbasic in the wrong row.
     */
    private static String kindOf(CardView.CardStateView state) {
        if (state.isCreature()) {
            return "creature";
        }
        if (state.isLand()) {
            return "land";
        }
        return "other";
    }

    /**
     * A real card in the command zone with the companion keyword:
     * the companion the engine moved there at the game's start (it puts no
     * other companion there). Never one of the engine's own effect pieces, nor
     * a commander that has the keyword.
     */
    public static boolean isCompanion(Card card) {
        return card != null && !card.isImmutable() && !card.isCommander()
                && !card.getKeywords(forge.game.keyword.Keyword.COMPANION).isEmpty();
    }

    /**
     * What a command-zone piece does, in
     * Forge's own words, so the status tray's list can say it: an
     * emblem's abilities (Forge's card text, as its own clients show
     * it), or a dungeon's rooms -- each room's words and the rooms it
     * leads to, with the one the venture marker is in marked. Nothing is
     * typed here per card: a new set's emblem reads right without a
     * change. The Ring says nothing here; its four abilities are the
     * rules' (701.54c) and the page has them.
     */
    static JsonObject commandWords(Card card, String currentRoom) {
        JsonObject words = new JsonObject();
        words.addProperty("name", card.getName());
        if (card.getType().isDungeon()) {
            JsonArray rooms = new JsonArray();
            for (forge.game.trigger.Trigger trigger : card.getTriggers()) {
                forge.game.spellability.SpellAbility room = trigger.getOverridingAbility();
                if (room == null || !room.hasParam("RoomName")) {
                    continue;
                }
                JsonObject entry = new JsonObject();
                entry.addProperty("name", room.getParam("RoomName"));
                entry.addProperty("says", plain(room.getDescription()));
                JsonArray next = new JsonArray();
                if (room.hasParam("NextRoomName")) {
                    for (String name : room.getParam("NextRoomName").split(",")) {
                        next.add(name.trim());
                    }
                }
                entry.add("next", next);
                if (room.getParam("RoomName").equals(currentRoom)) {
                    entry.addProperty("here", true);
                }
                rooms.add(entry);
            }
            words.add("rooms", rooms);
        } else if (card != card.getController().getTheRing()) {
            words.addProperty("says", plain(card.getAbilityText()));
        }
        return words;
    }

    /**
     * The owner's choice: a face-up card's rules text now: the
     * face that is up's own text (CardStateView#getRulesText, the "Text$" a
     * few cards carry) and its abilities as Forge's own client shows them
     * (CardStateView#getAbilityText, kept by Forge on every change: given
     * keywords, a text change, Humility), without markup and with
     * "CARDNAME" as its name. Null for a face-down card (its back is all
     * anyone sees on the table; never the real card's words, HID-001) and
     * for a card with no text (a vanilla creature, a basic land's mana is
     * its type's).
     */
    public static String rulesText(CardView view, CardView.CardStateView state, String name) {
        if (view == null || state == null || view.isFaceDown()) {
            return null;
        }
        StringBuilder text = new StringBuilder();
        String own = state.getRulesText();
        if (own != null && !own.isBlank()) {
            text.append(own).append('\n');
        }
        String abilities = state.getAbilityText();
        if (abilities != null) {
            text.append(abilities);
        }
        String plainText = PlainWords.named(plain(text.toString()), name);
        return plainText == null || plainText.isEmpty() ? null : plainText;
    }

    /**
     * Forge's card text without its markup (the grey reminder tags), and no
     * blank lines. Also without what Forge's
     * text holds that no card prints: a "[Developer's note: ...]" some
     * scripts carry as their Text$ (Mountain Mover, Goblin Polka Band), the
     * double spaces and line-end spaces Forge leaves where it joins a
     * card's parts ("Exchange your hand and graveyard.  Exile Harness
     * Infinity.", "Forecast —  {0}"), and the English Forge's cost text
     * gets wrong as it builds it ("Untap two tapped creaturess",
     * EngineWords#brokenEnglish, as every other cost the worker says).
     */
    static String plain(String text) {
        if (text == null) {
            return "";
        }
        // CARDNAME is already the card's name in Forge's text.
        String words = text.replaceAll("<[^>]+>", "")
                .replace("\r\n", "\n")
                .replaceAll("\\[Developer's note:[^\\]]*\\]", "")
                .replaceAll("[ \\t\\u00a0]{2,}", " ")
                .replaceAll(" *\n *", "\n")
                .replaceAll("\n{2,}", "\n")
                .trim();
        return EngineWords.brokenEnglish(words);
    }
}
