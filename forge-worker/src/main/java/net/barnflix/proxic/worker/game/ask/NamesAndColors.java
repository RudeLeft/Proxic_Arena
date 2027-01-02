package net.barnflix.proxic.worker.game.ask;

import forge.game.player.Player;
import forge.game.spellability.SpellAbility;

import net.barnflix.proxic.worker.game.pay.NumberCosts;
import net.barnflix.proxic.worker.game.report.PlainWords;
import net.barnflix.proxic.worker.game.view.CardNames;

import java.util.List;

/**
 * Naming a card, a type, a color or a keyword.
 */
final class NamesAndColors {

    private final MatchController seat;
    private final Player player;

    NamesAndColors(MatchController seat) {
        this.seat = seat;
        this.player = seat.getPlayer();
    }

    /**
     * What the name-a-card window needs: its
     * title from the effect's own restriction ("Name a nonland card"), the
     * card's sentence about the name, and the cards this player can see
     * (on the battlefield, in a graveyard, face up in exile) whose names
     * the effect allows, by object id.
     */
    private com.google.gson.JsonObject nameLayout(SpellAbility sa, java.util.Set<String> allowed) {
        com.google.gson.JsonObject name = new com.google.gson.JsonObject();
        String desc = sa == null ? null : sa.getParam("ValidDescription");
        // Forge's ValidDescription through humanise; "a" / "an" by its sound.
        name.addProperty("title", desc == null || desc.isBlank() ? "Name a card"
                : "Name " + PlainWords.withArticle(PlainWords.lower(PlainWords.humanise(desc.trim()))) + " card");
        String says = sa == null || sa.getHostCard() == null ? null
                : NumberCosts.sentence(sa.getHostCard().getOracleText(),
                        "chosen name|that name|the named|with the name");
        if (says != null) {
            name.addProperty("says", says);
        }
        com.google.gson.JsonArray objects = new com.google.gson.JsonArray();
        for (Player owner : player.getGame().getPlayers()) {
            for (forge.game.zone.ZoneType zone : java.util.List.of(forge.game.zone.ZoneType.Battlefield,
                    forge.game.zone.ZoneType.Graveyard, forge.game.zone.ZoneType.Exile)) {
                for (forge.game.card.Card card : owner.getCardsIn(zone)) {
                    if (!card.isFaceDown() && allowed.contains(card.getName())) {
                        objects.add("card:" + card.getId());
                    }
                }
            }
        }
        name.add("objects", objects);
        com.google.gson.JsonObject how = new com.google.gson.JsonObject();
        how.add("name", name);
        return how;
    }

    /**
     * One card face out of a list Forge supplies -- which dungeon to
     * venture into (White Plume Adventurer takes the initiative, so
     * Forge offers the Undercity alone). A port of Forge's human
     * controller; one face is not a question.
     */
    public forge.card.ICardFace chooseSingleCardFace(
            SpellAbility sa, java.util.List<forge.card.ICardFace> faces, String message) {
        if (faces == null || faces.isEmpty()) {
            return null;
        }
        if (faces.size() == 1) {
            return faces.get(0);
        }
        java.util.List<String> names = new java.util.ArrayList<>();
        faces.forEach(face -> names.add(face.getName()));
        // A dungeon's rooms, in the game's own words,
        // so the choice says what each dungeon is.
        com.google.gson.JsonArray dungeons = new com.google.gson.JsonArray();
        for (forge.card.ICardFace face : faces) {
            com.google.gson.JsonObject one = OneChoice.dungeonRooms(face.getName(), face.getOracleText());
            if (one != null) {
                dungeons.add(one);
            }
        }
        com.google.gson.JsonObject how = new com.google.gson.JsonObject();
        if (dungeons.size() == faces.size()) {
            how.add("dungeons", dungeons);
        }
        int picked = seat.looking.arranged(how, () -> seat.askIndex("chooseSingleCardFace", names, true, message));
        return faces.get(Math.max(picked, 0));
    }

    /**
     * "Your choice of deathtouch or lifelink" -- Alchemist's Gift and the
     * other KWChoice pumps. A port of Forge's human controller: one answer
     * per keyword; a lone option needs no question.
     */
    public String chooseKeywordForPump(List<String> options, SpellAbility sa, String prompt,
            forge.game.card.Card tgtCard) {
        if (options.size() <= 1) {
            return options.isEmpty() ? null : options.get(0);
        }
        String card = sa.getHostCard() == null ? null : sa.getHostCard().getName();
        String who = tgtCard == null ? "it" : CardNames.nameFor(tgtCard, player.getView());
        return options.get(Math.max(0, seat.askIndex("chooseKeywordForPump", options, true,
                ActionWords.asked(card, "choose what " + who + " gains."))));
    }

    /**
     * Which door of a Room -- Keys to the House and Ghostly Dancers' "lock
     * or unlock a door". A port of Forge's human controller: one answer per
     * door, saying whether it is locked now; a lone door needs no question.
     */
    public forge.game.card.CardState chooseSingleCardState(SpellAbility sa, List<forge.game.card.CardState> states,
            String message, java.util.Map<String, Object> params) {
        if (states.size() <= 1) {
            return states.isEmpty() ? null : states.get(0);
        }
        forge.game.card.Card room = params != null && params.get("Object") instanceof forge.game.card.Card c ? c : null;
        java.util.List<String> labels = new java.util.ArrayList<>();
        for (forge.game.card.CardState state : states) {
            String door = state.getName();
            if (room != null) {
                door += room.getLockedRooms().contains(state.getStateName()) ? " (locked)" : " (unlocked)";
            }
            labels.add(door);
        }
        String card = sa.getHostCard() == null ? null : sa.getHostCard().getName();
        String what = message == null ? "choose one." : message.replace("Choose Room to ", "choose a door to ") + ".";
        return states.get(Math.max(0, seat.askIndex("chooseSingleCardState", labels, true, ActionWords.asked(card, what))));
    }

    // ---- values that are not game objects ------------------------------
    //
    // Everything above chooses a
    // THING on the board; these choose a word. Pithing Needle names
    // a card that may not be in the game at all, Adaptive Automaton
    // names a creature type, Mind Bend names a colour.
    //
    // The protocol carries them the same way it carries numbers
    // (see announceRequirements): one option per value, with the
    // value in the id (a whole-pool card name is the exception: its
    // id is its place in the list, name:N). Nothing here invents the list — Forge says
    // which types and which colours are allowed: its authoritative values
    // rather than a hand-maintained frontend rules list.

    /**
     * Name a type — creature, land, artifact, whatever Forge asks.
     *
     * FORGE supplies `validTypes`. It is the game's own list for
     * this effect, already filtered, and this adapter neither adds
     * to it nor sorts it into an opinion.
     *
     * Optional when Forge says so, and then passing is a real
     * answer rather than a cancel.
     */
    public String chooseSomeType(
            String kindOfType,
            SpellAbility sa,
            java.util.Collection<String> validTypes,
            boolean isOptional) {
        java.util.List<String> types = new java.util.ArrayList<>(validTypes);
        if (types.isEmpty()) {
            return null;
        }
        if (!isOptional && types.size() == 1) {
            return types.get(0);
        }
        String kind = kindOfType.toLowerCase(java.util.Locale.ROOT);
        String prompt = "Choose a " + kind + " type.";
        // A text change (Mind Bend) asks TWICE with the same words --
        // the type to replace, then its replacement -- and Forge's own
        // prompt cannot tell them apart. Which one this is follows
        // ChangeTextEffect's order: the first question of a resolution
        // is the word to replace (found 2026-10-20, check-text-effects).
        if (sa != null && sa.getApi() == forge.game.ability.ApiType.ChangeText) {
            boolean second = sa == changeTextAsked;
            changeTextAsked = second ? null : sa;
            prompt = sa.getHostCard().getName() + ": "
                    + (second ? "choose the new " + kind + " type to put in its place."
                              : "choose the " + kind + " type to replace.");
        }
        java.util.Map<String, Integer> yours = new java.util.HashMap<>();
        if ("creature".equals(kind)) {
            ownCreatureTypes().forEach((type, count) -> yours.put("value:" + type, count));
        }
        seat.host.questionFacts.offerYours(yours);
        return pickValue("chooseSomeType", prompt, types, isOptional, types.get(0));
    }

    /**
     * How many cards of each creature type this player has: their deck's, and on the battlefield the
     * tokens and other players' creatures they control. Someone who plays this turn for them (Mindslaver)
     * may not see the deck, so then only the battlefield counts.
     */
    java.util.Map<String, Integer> ownCreatureTypes() {
        java.util.Map<String, Integer> count = new java.util.TreeMap<>();
        boolean ownTurn = !player.isControlled();
        if (ownTurn) {
            forge.deck.Deck deck = player.getRegisteredPlayer().getDeck();
            for (forge.deck.DeckSection part : List.of(forge.deck.DeckSection.Main, forge.deck.DeckSection.Commander)) {
                if (deck.has(part)) {
                    deck.get(part).forEach(entry -> entry.getKey().getRules().getType().getCreatureTypes()
                            .forEach(type -> count.merge(type, entry.getValue(), Integer::sum)));
                }
            }
        }
        for (forge.game.card.Card card : player.getCreaturesInPlay()) {
            if (!ownTurn || card.isToken() || card.getOwner() != player) {
                card.getType().getCreatureTypes().forEach(type -> count.merge(type, 1, Integer::sum));
            }
        }
        return count;
    }

    /** The text change whose first type question has been asked. */
    private SpellAbility changeTextAsked;

    /** Which kind of protection — the same shape, Forge's list. */
    public String chooseProtectionType(SpellAbility sa, List<String> choices) {
        if (choices == null || choices.isEmpty()) {
            return null;
        }
        if (choices.size() == 1) {
            return choices.get(0);
        }
        return pickValue(
                "chooseProtectionType",
                "Protection from what?",
                choices,
                false,
                choices.get(0));
    }

    /**
     * Name a colour.
     *
     * Forge's own short-circuits first, and they are not
     * optimisations: no colours is no question, and one colour is
     * not a choice either.
     */
    public byte chooseColor(String message, SpellAbility sa, forge.card.ColorSet colors) {
        return switch (colors.countColors()) {
            case 0 -> 0;
            case 1 -> colors.getColor();
            default -> {
                // Named, and beside its card (a Treasure's "Choose a color").
                seat.host.questionFacts.offerSubject(sa);
                yield askColor(message, colors, false);
            }
        };
    }

    /** The same, where colourless is itself an answer. */
    public byte chooseColorAllowColorless(
            String message, forge.game.card.Card c, forge.card.ColorSet colors) {
        if (colors.countColors() == 0) {
            return 0;
        }
        seat.host.questionFacts.offerSubject(c);
        return askColor(message, colors, true);
    }

    /**
     * Several colours at once.
     *
     * One at a time, like every other many-of-something here. The
     * first `min` cannot be declined and the rest can.
     */
    public forge.card.ColorSet chooseColors(
            String message,
            SpellAbility sa,
            int min,
            int max,
            forge.card.ColorSet options) {
        byte chosen = 0;
        int taken = 0;
        java.util.List<Byte> remaining = new java.util.ArrayList<>();
        for (byte color : forge.card.mana.ManaAtom.MANATYPES) {
            if (options.hasAnyColor(color)) {
                remaining.add(color);
            }
        }

        while (taken < max && !remaining.isEmpty()) {
            java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
            for (byte color : remaining) {
                labels.put("color:" + color, forge.card.MagicColor.toLongString(color));
            }
            boolean mandatory = taken < min;
            String answer =
                    seat.askOne(
                            "chooseColors",
                            // One colour, required: the message says it.
                            min == 1 && max == 1 ? message : message + (mandatory
                                    ? " (" + PlainWords.number(min - taken) + " more needed)"
                                    : " (up to " + PlainWords.number(max - taken) + " more, or pass)"),
                            labels,
                            mandatory);
            if (answer == null) {
                break;
            }
            byte picked = Byte.parseByte(answer.substring("color:".length()));
            chosen |= picked;
            taken++;
            remaining.remove(Byte.valueOf(picked));
        }
        return forge.card.ColorSet.fromMask(chosen);
    }

    /** One colour, asked. */
    private byte askColor(String message, forge.card.ColorSet colors, boolean allowColorless) {
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        if (allowColorless) {
            labels.put("color:0", "Colorless");
        }
        for (byte color : forge.card.mana.ManaAtom.MANATYPES) {
            if (colors.hasAnyColor(color)) {
                labels.put("color:" + color, forge.card.MagicColor.toLongString(color));
            }
        }
        String answer = seat.askOne("chooseColor", message, labels, true);
        if (answer == null) {
            return allowColorless ? 0 : colors.getColor();
        }
        return Byte.parseByte(answer.substring("color:".length()));
    }

    /**
     * Name a card.
     *
     * This overload is the answerable one: Forge hands over the
     * faces it will accept, and they become the options, each shown as its
     * card with what the choice does (the owner's choice).
     */
    public String chooseCardName(
            SpellAbility sa, List<forge.card.ICardFace> faces, String message) {
        if (faces == null || faces.isEmpty()) {
            return null;
        }
        java.util.List<String> names = new java.util.ArrayList<>();
        for (forge.card.ICardFace face : faces) {
            names.add(face.getName());
        }
        if (names.size() == 1) {
            return names.get(0);
        }
        seat.host.questionFacts.offerSubject(sa);
        return seat.looking.arranged(namedCards(sa, faces),
                () -> pickValue("chooseCardName", message, names, false, names.get(0)));
    }

    /** The short list's cards (type line, rules text) and what choosing one does, when the effect says. */
    static com.google.gson.JsonObject namedCards(SpellAbility sa, List<forge.card.ICardFace> faces) {
        com.google.gson.JsonArray cards = new com.google.gson.JsonArray();
        for (forge.card.ICardFace face : faces) {
            com.google.gson.JsonObject card = new com.google.gson.JsonObject();
            card.addProperty("name", face.getName());
            card.addProperty("types", String.valueOf(face.getType()));
            if (face.getOracleText() != null) {
                card.addProperty("text", face.getOracleText().replace("\\n", "\n"));
            }
            cards.add(card);
        }
        com.google.gson.JsonObject named = new com.google.gson.JsonObject();
        named.add("cards", cards);
        String does = doesWithTheName(sa);
        if (does != null) {
            named.addProperty("does", does);
        }
        com.google.gson.JsonObject how = new com.google.gson.JsonObject();
        how.add("named", named);
        return how;
    }

    /**
     * What happens to the card named: "cast" (a copy, free), "mayCast", "mayPay" (a copy, its cost paid),
     * or the zone it is made in ("hand", "battlefield"); null when the effect does something else with it.
     */
    static String doesWithTheName(SpellAbility sa) {
        for (SpellAbility step = sa; step != null; step = step.getSubAbility()) {
            if (castsTheName(step)) {
                if (!step.hasParam("WithoutManaCost")) {
                    return "mayPay";
                }
                return step.hasParam("Optional") ? "mayCast" : "cast";
            }
            if (step.getApi() == forge.game.ability.ApiType.MakeCard) {
                String zone = step.getParamOrDefault("Zone", "").toLowerCase(java.util.Locale.ROOT);
                return zone.equals("hand") || zone.equals("battlefield") ? zone : null;
            }
        }
        return null;
    }

    /** "Cast a copy of the chosen card" (The Duke of Midrange, Garth One-Eye). */
    static boolean castsTheName(SpellAbility sa) {
        return sa != null && sa.getApi() == forge.game.ability.ApiType.Play && sa.hasParam("CopyFromChosenName");
    }

    /**
     * Name a card out of the WHOLE POOL.
     *
     * Pithing Needle, Meddling Mage, Cabal Therapy: any card name,
     * in the game or not. Forge's human path lists every face in
     * the database that its predicate accepts and lets the player
     * search them; this is that, faithfully, with the search done
     * over the protocol (the owner's choice: search, then
     * pick).
     *
     * EVERY allowed name is an option, held by the gate, so an
     * answer is checked exactly as any other: it must be one of the
     * names Forge allowed. The question goes out marked searchable
     * and without them -- ~30,000 names is not a list to send -- and
     * the player is sent what they search for, fifty at a time.
     * Nothing here decides which cards are worth naming.
     *
     * Then Forge's own second check, also ported: the name must
     * also satisfy the effect's `valid` restriction ("a nonland
     * card name"), tested on a real card instance, and a name that
     * fails is asked for again -- Forge's loop, not a guess.
     */
    public String chooseCardName(
            SpellAbility sa,
            java.util.function.Predicate<forge.card.ICardFace> faces,
            String valid,
            String message) {
        forge.StaticData data = forge.StaticData.instance();
        data.ensureAllCardsLoaded();
        java.util.List<String> names =
                data.getCommonCards().streamAllFaces()
                        .filter(faces)
                        .map(forge.card.ICardFace::getName)
                        .distinct()
                        .sorted()
                        .collect(java.util.stream.Collectors.toList());
        if (names.isEmpty()) {
            return "";
        }
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        for (String name : names) {
            labels.put("name:" + labels.size(), name);
        }

        // The window's title and the card's
        // own words, and the cards this player can see whose names are
        // allowed: they glow, and a click names one.
        com.google.gson.JsonObject how = nameLayout(sa, new java.util.HashSet<>(names));
        seat.host.questionFacts.offerSubject(sa);
        while (true) {
            String choice;
            com.google.gson.JsonObject before = seat.host.questionFacts.arrange();
            seat.host.questionFacts.arranging(how);
            try {
                // Mandatory: Forge's chooser has no cancel here.
                choice = seat.host.gate().ask(
                        seat.actedForSeat, seat.authorisedSeat, "chooseCardName",
                        new java.util.ArrayList<>(labels.keySet()),
                        true, message, true,
                        pending -> seat.host.publishDecision(pending, labels));
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return "";
            } finally {
                seat.host.questionFacts.arranging(before);
            }
            String name = labels.get(choice);
            if (name == null) {
                return "";
            }
            if (valid == null || valid.isBlank()) {
                return name;
            }
            forge.item.PaperCard paper = data.getCommonCards().getCard(name);
            if (paper == null) {
                return name;
            }
            forge.game.card.Card instance = forge.game.card.Card.fromPaperCard(paper, player);
            forge.game.card.CardUtil.turnToRightFace(name, instance);
            if (instance.isValid(valid.split(","), sa.getHostCard().getController(),
                    sa.getHostCard(), sa)) {
                return name;
            }
            // Not a name this effect accepts. Forge asks again;
            // the naming window asking again says why, in red.
            seat.host.questionFacts.offerRefused(seat.actedForSeat, nameRefused(name));
        }
    }

    /** The canvas's words, said in red in the naming window asking again. */
    static String nameRefused(String name) {
        return name + " can't be named here. Try another card.";
    }

    /** One value out of a list of words. */
    private String pickValue(
            String kind,
            String prompt,
            java.util.List<String> values,
            boolean optional,
            String fallback) {
        java.util.LinkedHashMap<String, String> labels = new java.util.LinkedHashMap<>();
        for (String value : values) {
            // The value IS the id. These are not game objects, so
            // there is no object id to carry (the protocol types it all
            // the same way regardless).
            labels.put("value:" + value, value);
        }
        String answer = seat.askOne(kind, prompt, labels, !optional);
        if (answer == null) {
            return optional ? null : fallback;
        }
        return answer.substring("value:".length());
    }
}
