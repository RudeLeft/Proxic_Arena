package net.barnflix.proxic.worker.game.report;

import forge.game.card.Card;
import forge.game.player.Player;
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;

import net.barnflix.proxic.worker.game.ask.ActionWords;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The sentences of the report windows.
 */
public final class ReportWords {

    private ReportWords() {
    }

    /** Spec 0101, item 2 -- "Bob countered Prodigal Pyromancer's ability with Stifle." */
    static String abilityCounteredWords(String actor, String card, String spell) {
        return actor + " countered " + card + "'s ability with " + spell + ".";
    }

    /** Spec 0100, item 8 -- the sentence, to the spell's controller ("Bob changed your Lightning Bolt's target to Spellskite."). */
    static String retargetWords(String actor, String spell, String target) {
        return actor + " changed your " + spell + "'s target to " + target + ".";
    }

    /** Spec 0242 (S9 B) -- "Bob controls you while you search your library." */
    static String searchControlWords(String controller) {
        return controller + " controls you while you search your library.";
    }

    /**
     * Spec 0242 (S9 B) -- "Bob searched your library for you and exiled
     * Grizzly Bears.", "... and found nothing.", or, where a found card went
     * elsewhere ([putting]), "Bob searched your library for you, putting
     * Grizzly Bears into your hand."
     */
    static String searchedForWords(String controller, String exiled, String putting) {
        String words = controller + " searched your library for you";
        return words + (putting != null ? ", " + putting : exiled != null ? " and exiled " + exiled
                : " and found nothing") + ".";
    }

    /** Spec 0102, item 2 -- "Bob is playing your turn." ([player] null: the reader, who never reads it). */
    static String controlWords(String player) {
        return (player == null ? "You are" : player + " is") + " playing your turn.";
    }

    /**
     * Spec 0102, item 3 -- "Bob's Fatespinner: you skip your next combat." To
     * another reader: "Bob's Fatespinner: Alice skips their next combat."
     * ([card] the card that did it; [player] null: the reader; [step] null: a
     * whole turn, [turns] of them).
     */
    static String skipWords(String actor, String card, String player, String step, int turns) {
        // Spec 0113 (W1-156) -- the card by its name (Fatespinner is no spell), "next 2 turns".
        String what = step != null ? "next " + step
                : turns > 1 ? "next " + PlainWords.count(turns, "turn") : "next turn";
        String whose = card == null || card.isBlank() || card.startsWith("a face-down")
                ? actor + "'s face-down card" : actor + "'s " + card;
        return whose + ": " + (player == null ? "you skip your " : player + " skips their ") + what + ".";
    }

    /**
     * Spec 0102, item 3 -- "Bob ended the turn: the spells on the stack were
     * exiled." ([spells] false: nothing else was on the stack).
     */
    static String endTurnWords(String actor, boolean spells) {
        return actor + " ended the turn" + (spells ? ": the spells on the stack were exiled." : ".");
    }

    /** Spec 0215 (Canvas 37 S2) -- "Pat's companion is Lurrus of the Dream-Den." */
    static String companionWords(String owner, String card) {
        return owner + "'s companion is " + card + ".";
    }

    /** Spec 0214 -- "Lurrus of the Dream-Den can't be your companion: this deck has no sideboard." */
    static String noCompanionWords(List<String> names) {
        return PlainWords.and(names) + " can't be your companion: this deck has no sideboard.";
    }

    /** Spec 0214 (Decision 88's words) -- "Burning Wish found nothing: this deck has no sideboard." */
    public static String foundNothingWords(String card) {
        return foundNothingWords(card, false);
    }

    /**
     * Spec 0214, and spec 0215 for a deck that has a sideboard with no card
     * the effect can take: "Burning Wish found nothing: your sideboard has no
     * card it can take."
     */
    public static String foundNothingWords(String card, boolean hasSideboard) {
        return (card == null || card.isBlank() ? "Your card" : card) + " found nothing: "
                + (hasSideboard ? "your sideboard has no card it can take." : "this deck has no sideboard.");
    }

    static List<String> names(List<forge.item.PaperCard> cards) {
        List<String> out = new ArrayList<>();
        cards.forEach(card -> out.add(card.getName()));
        return out;
    }

    /**
     * Spec 0208, Canvas 32 v2 -- "Proxic can't do this yet: [cost]. Nothing
     * happened, and your [mana] is back." ([mana] empty: no mana was paid,
     * "Nothing happened.").
     */
    public static String cantPayYetWords(String cost, String mana) {
        String what = cost == null || cost.isBlank() ? "pay this cost" : cost.trim();
        if (what.endsWith(".")) {
            what = what.substring(0, what.length() - 1);
        }
        return "Proxic can't do this yet: " + what + ". Nothing happened"
                + (mana == null || mana.isBlank() ? "." : ", and your " + mana + " is back.");
    }

    /**
     * Spec 0205 -- "Alice put a card from their hand on the bottom of their
     * library.", "Alice shuffled two cards from their hand into their
     * library.", and on top as before.
     */
    static String putBackWords(String who, String its, String cards, int drew, String place) {
        String first = drew > 0 ? " drew " + PlainWords.some(drew, "card") + ", then " : " ";
        return switch (place == null ? "top" : place) {
            case "shuffled" -> who + first + "shuffled " + cards + " from " + its + " hand into " + its + " library.";
            case "bottom" -> who + first + "put " + cards + " from " + its + " hand on the bottom of " + its
                    + " library.";
            default -> who + first + "put " + cards + " from " + its + " hand on top of " + its + " library.";
        };
    }

    /** The reader's words for the players: "You", "Pat", "your", "their", "Bob's". */
    static final class Words {
        final Player reader;
        final Player actor;

        Words(Player reader, Player actor) {
            this.reader = reader;
            this.actor = actor;
        }

        String who(Player p) {
            return p == reader ? "You" : p.getName();
        }

        /** "your" for the reader, "their" for the actor's own, else "Bob's". */
        String whose(Player p) {
            if (p == reader) {
                return "your";
            }
            return p == actor ? "their" : p.getName() + "'s";
        }
    }

    /** The approved sentences (canvas table, Amendment 12). */
    static String sentence(ActionReports.Report r, Words w, List<String> named, int hidden, java.util.Set<Integer> visible) {
        String who = w.who(r.actor);
        String its = w.whose(r.subject);
        String cards = cardWords(named, hidden);
        String then = r.shuffled ? ", then shuffled" : "";
        // Spec 0113 (W1-140..W1-157) -- counts as words, "an Island", "the other card", "putting".
        return switch (r.kind) {
            case SEARCH -> r.moves.isEmpty()
                    ? who + " searched " + its + " library and found nothing" + then + "."
                    : who + " searched " + its + " library, " + putting(went(r, w, visible), 0) + then + ".";
            case DIG -> topWords(who, "looked at", its, r.count,
                    r.moves.isEmpty() ? "" : putting(went(r, w, visible), r.count - r.moves.size()));
            case REVEAL_TOP -> topWords(who, "revealed", its, r.count,
                    r.moves.isEmpty() ? "" : putting(went(r, w, visible), r.count - r.moves.size()));
            case REORDER -> reorderWords(who, its, r.count, r.actor == w.reader, r.shuffled);
            case SCRY -> scryWords(who, r.count, r.top, r.bottom);
            case SURVEIL -> surveilWords(who, its, r.count, r.moves.isEmpty() ? null : cards,
                    r.count - r.moves.size());
            case PUT_BACK -> putBackWords(who, its, cards, r.drew, r.moves.isEmpty() ? "top"
                    : r.where.getOrDefault(r.moves.get(0).cardId(), "top"));
            case LOOK_HAND -> who + " looked at " + its + " hand." + (r.emptyHand ? " It has no cards." : "");
            case CHOOSE_DISCARD -> r.emptyHand ? who + " looked at " + its + " hand. It has no cards."
                    : r.moves.isEmpty()
                    ? who + " looked at " + its + " hand and chose nothing."
                    : who + " looked at " + its + " hand and chose " + cards + " for "
                    + (r.subject == w.reader ? "you" : r.subject.getName()) + " to discard.";
            case DISCARD -> w.who(r.subject) + " discarded " + cards + ".";
            // Spec 0074, Amendment 1: one plain sentence; the cards are the pictures.
            case MILL -> w.who(r.subject) + " milled " + PlainWords.some(r.count, "card") + ".";
            case COUNTER -> counteredWords(who, its, named.stream().anyMatch(n -> n != null && !n.isBlank())
                    ? cards : null);
            case RETURN -> returned(r, w, visible);
            case BOUNCE -> bounced(r, w, visible);
            case CYCLE -> who + " cycled " + r.source + (r.drew > 0
                    ? " and drew " + PlainWords.some(r.drew, "card") : "") + ".";
            case CHOICE -> "";
            case FIZZLE -> r.unpaid != null
                    ? unpaidSentence(r.actor == w.reader ? null : r.actor.getName(), r.source, r.unpaid)
                    : fizzledWords(r, w);
            case PHASE -> phasedWords(r, w, named, hidden) + (r.lifeHeld
                    ? " " + lifeWords(r.subject == w.reader ? null : r.subject.getName()) : "");
            case EMPTY_LOOK -> who + " looked at " + its + " " + r.zone + ". It has no cards.";
            // Spec 0208, Canvas 32 v2 (A, the backstop of C), its own reader only.
            case CANT_PAY_YET -> r.cantPay;
            // Spec 0214 (Decision 88's words), its own reader only.
            case FOUND_NOTHING -> r.cantPay;
            // Spec 0215 (Canvas 37 S2), the other players only.
            case COMPANION -> r.cantPay;
            // Spec 0218 (Canvas 39 Q6 A), the other players only.
            case STICKER -> r.cantPay;
            // Spec 0214 -- rendered on its own (render), never through here.
            case NO_COMPANION -> noCompanionWords(names(r.ante));
            // Spec 0086 (10 B), the canvas's words.
            case EXTRA_TURN -> extraTurnWords(r.actor == w.reader ? null : r.actor.getName());
            case DUNGEON -> who + " completed " + r.source + ".";
            // Spec 0089 (Q3 A), the canvas's words.
            case EXTRA_COMBAT -> extraCombatWords(r.actor == w.reader ? null : r.actor.getName());
            // Spec 0097, item 4, the canvas's words.
            case RESTART -> restartWords(r.actor == w.reader ? null : r.actor.getName(), r.count);
            // Spec 0100, item 8, the spec's words.
            case RETARGET -> retargetWords(who, r.retargeted, targetWords(r.newTarget, w));
            case COUNTER_ABILITY -> abilityCounteredWords(who, r.retargeted, r.source);
            // Spec 0102, items 2 and 3, the spec's words.
            case CONTROL -> controlWords(r.actor == w.reader ? null : r.actor.getName());
            // Spec 0242 (S9 B), the canvas's words.
            case SEARCH_CONTROL -> searchControlWords(r.actor.getName());
            case SEARCHED_FOR -> searchedForWords(r.actor.getName(), r.moves.isEmpty() ? null : cards,
                    hidden == 0 && r.moves.stream().allMatch(m -> "exile".equals(r.where.get(m.cardId())))
                            ? null : putting(went(r, w, visible), 0));
            case END_TURN -> endTurnWords(who,
                    r.moves.stream().anyMatch(m -> m.from() == ZoneType.Stack && m.cardId() != r.hostId));
            case SKIP -> skipWords(r.actor.getName(), r.source, r.subject == w.reader ? null : r.subject.getName(),
                    r.skipped, r.count);
            // Spec 0104, the spec's words.
            case HAND_EXILE -> handExileWords(who, its, cards, r.moves.isEmpty() ? null : r.moves.get(0).to());
            // Spec 0107 (Q5c A), the spec's words.
            case TRAMPLE_KEPT -> trampleKeptWords(who, its, r);
            // Spec 0124 -- rendered on its own (render), never through here.
            case ANTE -> ActionWords.anteWords(names(r.ante));
        };
    }

    /**
     * Spec 0079 (owner, Q4 A) -- "Alice's Lightning Bolt did nothing: its
     * target was gone." ("Your ..." to its caster; "Your copy of ..." for a
     * copy). A target still there but no longer allowed (it gained
     * protection) is said as that.
     */
    private static String fizzledWords(ActionReports.Report r, Words w) {
        return fizzleSentence(r.actor == w.reader ? null : r.actor.getName(), r.source, r.copy, r.gone,
                r.cards.size() > 2);
    }

    /**
     * Spec 0080 -- "Bob's permanents phased out until Bob's next turn." (to
     * Bob: "Your permanents ... your next turn."); someone else's doing:
     * "Alice phased out your Grizzly Bears until your next turn."
     */
    private static String phasedWords(ActionReports.Report r, Words w, List<String> named, int hidden) {
        String whose = r.subject == w.reader ? "your" : r.subject.getName() + "'s";
        String what = r.count < 0 ? "permanents" : owned(cardWords(named, hidden));
        String until = " until " + whose + " next turn.";
        if (r.actor == r.subject) {
            return capital(whose) + " " + what + " phased out" + until;
        }
        return w.who(r.actor) + " phased out " + whose + " " + what + until;
    }

    /**
     * Spec 0097, item 3 -- "Bob's Lightning Rift did nothing: they couldn't
     * pay {1}." ([controller] null: "Your ... you couldn't pay {1}.").
     */
    static String unpaidSentence(String controller, String card, String cost) {
        return (controller == null ? "Your" : controller + "'s") + " " + card + " did nothing: "
                + (controller == null ? "you" : "they") + " couldn't pay " + cost + ".";
    }

    /** Spec 0097, item 4 -- "Bob restarted the game. This is game 2." ([player] null: the reader). */
    static String restartWords(String player, int number) {
        return (player == null ? "You" : player) + " restarted the game. This is game " + number + ".";
    }

    /** Spec 0086 (10 B) -- "Extra turn: this is Alice's turn again." ([player] null: the reader's own). */
    public static String extraTurnWords(String player) {
        return "Extra turn: this is " + (player == null ? "your" : player + "'s") + " turn again.";
    }

    /** Spec 0089 (Q3 A) -- "Extra combat: Alice attacks again." ([player] null: the reader's own). */
    static String extraCombatWords(String player) {
        return "Extra combat: " + (player == null ? "you attack" : player + " attacks") + " again.";
    }

    /** Spec 0100, item 8 -- a new target in the reader's words: "you", "Bob", "Spellskite". */
    private static String targetWords(Object target, Words w) {
        if (target instanceof Player p) {
            return p == w.reader ? "you" : p.getName();
        }
        if (target instanceof Card c) {
            return c.isFaceDown() ? "a face-down card" : c.getName();
        }
        if (target instanceof SpellAbility sa && sa.getHostCard() != null) {
            return sa.getHostCard().getName();
        }
        return "a new target";
    }

    /**
     * Spec 0104 -- "Alice exiled your Hill Giant." ([who] the chooser as the
     * reader names them, [whose] the hand's owner: "your"); a card put
     * anywhere else than exile: "Alice put your Hill Giant into your graveyard."
     */
    public static String handExileWords(String who, String whose, String cards, ZoneType to) {
        if (to == null || to == ZoneType.Exile) {
            return who + " exiled " + whose + " " + cards + ".";
        }
        return switch (to) {
            case Battlefield -> who + " put " + whose + " " + cards + " onto the battlefield.";
            case Graveyard -> who + " put " + whose + " " + cards + " into " + whose + " graveyard.";
            default -> who + " took " + whose + " " + cards + ".";
        };
    }

    /** Spec 0107 -- the kept split's sentence, each blocker by the name the reader knows it by. */
    private static String trampleKeptWords(String who, String whose, ActionReports.Report r) {
        List<String> names = new ArrayList<>();
        List<Integer> amounts = new ArrayList<>();
        for (int[] one : r.split) {
            Card card = r.cards.get(one[0]);
            names.add(card == null ? "creature" : card.isFaceDown() ? "face-down creature" : card.getName());
            amounts.add(one[1]);
        }
        return PlainWords.trampleKept(who, whose, names, amounts, r.over, r.damage);
    }

    /** Spec 0080 -- "Bob's life can't change." ("Your ..." to that player). */
    static String lifeWords(String player) {
        return (player == null ? "Your" : player + "'s") + " life can't change.";
    }

    private static String capital(String words) {
        return words.isEmpty() ? words : Character.toUpperCase(words.charAt(0)) + words.substring(1);
    }

    /** The fizzle sentence: [caster] null for the reader's own spell. */
    static String fizzleSentence(String caster, String spell, boolean copy, boolean gone, boolean many) {
        String whose = caster == null ? "Your" : caster + "'s";
        return whose + " " + (copy ? "copy of " : "") + spell + " did nothing: " + fizzleWhy(gone, many) + ".";
    }

    /** Spec 0113 (W1-172) -- the reason half of a fizzle, shared with the play log's line. */
    static String fizzleWhy(boolean gone, boolean many) {
        return gone
                ? (many ? "its targets were gone" : "its target was gone")
                : (many ? "its targets could no longer be chosen" : "its target could no longer be chosen");
    }

    /**
     * Spec 0074, Amendment 1 -- whether [reader] is shown the report. Spec
     * 0097, item 7 (owner, the 0086 A4 / 0089 A1 rule): a mill, a counter, a
     * return or a phasing is told to everyone but the player who did it (it
     * was told to both when the subject was the other player); the others as
     * before (Amendment 13, item 7: not to the one who chose).
     */
    public static <P> boolean tells(ActionReports.Kind kind, P reader, P actor, P subject, P chooser) {
        return switch (kind) {
            // Spec 0075: a bounce is told to the player whose card it was, when the other player did it.
            case BOUNCE -> reader == subject && reader != actor;
            // Spec 0075: choices are told by their values (each reader the other player's); the
            // empty look only to the one who looked (ActionReports#emptyLook).
            case CHOICE, EMPTY_LOOK, CANT_PAY_YET, FOUND_NOTHING, COMPANION, STICKER -> false;
            // Spec 0079 (owner, Q4 A): a fizzle is told to both players, its caster too.
            case FIZZLE -> true;
            // Spec 0086 (10 B), Amendment 4 (owner 2026-11-15): all but whoever played the card.
            case EXTRA_TURN -> reader != chooser;
            // Spec 0086 (8): a completed dungeon is told to the other player.
            case DUNGEON -> reader != actor;
            // Spec 0089 (Q3 A), Amendment 1 (owner 2026-11-15): all but whoever played the card.
            case EXTRA_COMBAT -> reader != chooser;
            // Spec 0097, item 4 (owner): a restart is told to the other player only.
            case RESTART -> reader != actor;
            // Spec 0100, item 8 (owner): the changed spell's controller, never the one who changed it.
            case RETARGET -> reader == subject && reader != actor;
            // Spec 0101, item 2 (owner, missed Q5 A): the countered ability's controller only.
            case COUNTER_ABILITY -> reader == subject && reader != actor;
            // Spec 0102, item 2 (owner, missed Q7 A): the controlled player only.
            case CONTROL, SEARCH_CONTROL, SEARCHED_FOR -> reader == subject && reader != actor;
            // Spec 0102, item 3 (owner, missed Q8 A): every player but the one who did it.
            case END_TURN, SKIP -> reader != actor;
            // Spec 0104 (owner 2026-11-19): the hand's owner only, never the one who chose.
            case HAND_EXILE -> reader == subject && reader != actor;
            // Spec 0107 (owner Q5c A): the defending player only, never the one who chose.
            case TRAMPLE_KEPT -> reader == subject && reader != actor;
            // Spec 0124 (owner Q3): the deck's owner only (made for them alone: releaseAnte).
            case ANTE, NO_COMPANION -> reader == subject;
            // Spec 0097, item 7 (owner): never a window for the one who did it.
            case MILL, COUNTER, RETURN, PHASE -> reader != actor;
            default -> reader != chooser;
        };
    }

    /**
     * Spec 0075 -- the values a reader is shown: those another player chose
     * or flipped, and your own coin flips (your own choice: nothing).
     */
    static <P> boolean showsValue(P reader, P who, String mark) {
        // Owner 2026-11-12: a coin flip is luck, not a choice -- the flipper
        // is shown their own flip too.
        return reader != who || "coin".equals(mark);
    }

    /** Spec 0074, Amendment 1 -- "Bob returned Grizzly Bears to their hand", "You exiled 10 cards from Bob's graveyard". */
    private static String returned(ActionReports.Report r, Words w, java.util.Set<Integer> visible) {
        String who = w.who(r.actor);
        boolean allExiled = r.moves.stream().allMatch(m -> "exile".equals(r.where.get(m.cardId())));
        if (allExiled) {
            List<String> named = new ArrayList<>();
            int hidden = 0;
            for (ActionReports.Move move : r.moves) {
                Card card = r.cards.get(move.cardId());
                if (visible.contains(move.cardId()) && card != null) {
                    named.add(card.getName());
                } else {
                    hidden++;
                }
            }
            // Spec 0113 (W1-150) -- out of exile it is only "exiled" again, never "from exile".
            return exiledWords(who, cardWords(named, hidden),
                    r.moves.get(0).from() == ZoneType.Exile ? null
                            // Spec 0236 (E16) -- every graveyard emptied (Relic of Progenitus): never only one player's.
                            : r.moves.stream().map(ActionReports.Move::owner).distinct().count() > 1 ? "both graveyards"
                            : w.whose(r.subject) + " graveyard");
        }
        List<Went> went = new ArrayList<>();
        for (ActionReports.Move move : r.moves) {
            String to = r.where.get(move.cardId());
            String place = to == null ? null : switch (to) {
                case "hand" -> "to " + w.whose(move.owner()) + " hand";
                case "battlefield" -> "to the battlefield";
                case "graveyard" -> "to " + w.whose(move.owner()) + " graveyard";
                case "exile" -> EXILED;
                case "top" -> "on top of " + w.whose(move.owner()) + " library";
                case "bottom" -> "on the bottom of " + w.whose(move.owner()) + " library";
                default -> "into " + w.whose(move.owner()) + " library";
            };
            Card card = r.cards.get(move.cardId());
            went.add(new Went(visible.contains(move.cardId()) && card != null ? card.getName() : null, place, false));
        }
        return returnedWords(who, went);
    }

    /** Spec 0113 (W1-150) -- "You exiled 10 cards from Bob's graveyard." ([from] null: out of exile). */
    static String exiledWords(String who, String cards, String from) {
        return who + " exiled " + cards + (from == null ? "" : " from " + from) + ".";
    }

    /** The place a card "went" that is an exile: said as the verb "exiled", with no place after it. */
    static final String EXILED = "\u0000exiled";

    /**
     * Spec 0113 (W1-151) -- "Bob returned Grizzly Bears to their hand and
     * exiled Lightning Bolt." A place unknown is no place ("returned
     * Grizzly Bears."), never "somewhere"; into exile is "exiled".
     */
    static String returnedWords(String who, List<Went> went) {
        List<Went> back = new ArrayList<>();
        List<Went> exiled = new ArrayList<>();
        for (Went one : went) {
            (EXILED.equals(one.place()) ? exiled : back).add(one);
        }
        List<String> verbs = new ArrayList<>();
        if (!back.isEmpty()) {
            verbs.add("returned " + objects(back, false));
        }
        if (!exiled.isEmpty()) {
            List<Went> bare = exiled.stream().map(one -> new Went(one.name(), null, false)).toList();
            verbs.add("exiled " + objects(bare, false));
        }
        return who + " " + PlainWords.and(verbs) + ".";
    }

    /** "Grizzly Bears to their hand and another card to your hand": the cards by place, hidden ones after the named. */
    private static String objects(List<Went> went, boolean otherBefore) {
        Map<String, List<String>> by = new LinkedHashMap<>();
        Map<String, Integer> backs = new LinkedHashMap<>();
        for (Went one : went) {
            String place = one.place() == null ? "" : one.place();
            if (one.name() != null && !one.name().isBlank()) {
                by.computeIfAbsent(place, k -> new ArrayList<>()).add(one.name());
            } else {
                backs.merge(place, 1, Integer::sum);
            }
        }
        boolean other = otherBefore || !by.isEmpty();
        List<String> parts = new ArrayList<>();
        by.forEach((place, names) -> parts.add(PlainWords.and(grouped(names)) + (place.isEmpty() ? "" : " " + place)));
        backs.forEach((place, n) -> parts.add(hiddenWords(n, other, false) + (place.isEmpty() ? "" : " " + place)));
        return PlainWords.and(parts);
    }

    /**
     * Spec 0075 -- "Bob returned your Grizzly Bears to your hand.", "Bob put
     * your Serra Angel on top of your library.", "Bob shuffled your Serra
     * Angel into your library." Spec 0113 (W1-152): a place unknown is "Bob
     * moved your Grizzly Bears.", never "somewhere"; counts as words.
     */
    private static String bounced(ActionReports.Report r, Words w, java.util.Set<Integer> visible) {
        Map<String, List<String>> by = new LinkedHashMap<>();
        Map<String, Integer> backs = new LinkedHashMap<>();
        for (ActionReports.Move move : r.moves) {
            String to = r.where.get(move.cardId());
            String whose = w.whose(move.owner());
            String[] verb = switch (to == null ? "" : to) {
                case "hand" -> new String[] {"returned", "to " + whose + " hand"};
                case "top" -> new String[] {"put", "on top of " + whose + " library"};
                case "bottom" -> new String[] {"put", "on the bottom of " + whose + " library"};
                case "shuffled" -> new String[] {"shuffled", "into " + whose + " library"};
                case "library" -> new String[] {"put", "into " + whose + " library"};
                default -> new String[] {"moved", ""};
            };
            String key = verb[0] + "\u0000" + whose + "\u0000" + verb[1];
            Card card = r.cards.get(move.cardId());
            if (visible.contains(move.cardId()) && card != null && !card.getName().isBlank()) {
                by.computeIfAbsent(key, k -> new ArrayList<>()).add(card.getName());
            } else {
                backs.merge(key, 1, Integer::sum);
            }
        }
        List<String[]> parts = new ArrayList<>();
        java.util.Set<String> keys = new java.util.LinkedHashSet<>(by.keySet());
        keys.addAll(backs.keySet());
        for (String key : keys) {
            String[] bits = key.split("\u0000", -1);
            List<String> names = by.getOrDefault(key, List.of());
            parts.add(new String[] {bits[0], bits[1], bits[2], String.join("\u0000", names),
                String.valueOf(backs.getOrDefault(key, 0))});
        }
        return bouncedWords(w.who(r.actor), parts);
    }

    /**
     * Spec 0113 (W1-152) -- the bounce sentence from its parts, each {verb,
     * whose, place, names joined by NUL, hidden count}: "Bob returned your
     * Grizzly Bears to your hand.", "Bob put 2 cards on top of your library."
     */
    static String bouncedWords(String who, List<String[]> parts) {
        List<String> said = new ArrayList<>();
        for (String[] bits : parts) {
            List<String> names = bits[3].isEmpty() ? List.of() : List.of(bits[3].split("\u0000"));
            List<String> what = new ArrayList<>(grouped(names));
            int n = Integer.parseInt(bits[4]);
            if (n > 0) {
                what.add(hiddenWords(n, !names.isEmpty(), false));
            }
            String whose = n == 0 ? bits[1] + " " : "";
            if (n == 0) {
                what.replaceAll(ReportWords::owned);
            }
            said.add(bits[0] + " " + whose + PlainWords.and(what) + (bits[2].isEmpty() ? "" : " " + bits[2]));
        }
        return who + " " + PlainWords.and(said) + ".";
    }

    /**
     * One card's move, for the words: [name] null when this reader may not
     * know it; [place] where it went ("into their hand"); [faceDownExile] a
     * card exiled face down (Hideaway), said with no name.
     */
    record Went(String name, String place, boolean faceDownExile) {}

    /** The moves of a search or a look at the top, in this reader's words. */
    private static List<Went> went(ActionReports.Report r, Words w, java.util.Set<Integer> visible) {
        List<Went> out = new ArrayList<>();
        for (ActionReports.Move move : r.moves) {
            String to = r.where.get(move.cardId());
            Card card = r.cards.get(move.cardId());
            String name = visible.contains(move.cardId()) && card != null && !card.getName().isBlank()
                    ? card.getName() : null;
            boolean faceDown = "exile".equals(to) && move.faceDown() && name == null;
            out.add(new Went(name, placeWords(to, w.whose(move.owner())), faceDown));
        }
        return out;
    }

    /**
     * Spec 0113 (W1-140, W1-141, W1-142, W1-337) -- "putting an Island into
     * their graveyard and the other card into their hand", "putting Goblin
     * Matron into their hand and the other three on the bottom", "exiling one
     * face down and putting the other three cards on the bottom of their
     * library". [rest] the cards left on the bottom without a move of their own.
     */
    static String putting(List<Went> went, int rest) {
        Map<String, List<String>> by = new LinkedHashMap<>();
        Map<String, Integer> backs = new LinkedHashMap<>();
        int faceDown = 0;
        for (Went one : went) {
            if (one.faceDownExile()) {
                faceDown++;
            } else if (one.name() == null || one.name().isBlank()) {
                backs.merge(one.place(), 1, Integer::sum);
            } else {
                by.computeIfAbsent(one.place(), k -> new ArrayList<>()).add(one.name());
            }
        }
        List<String> doing = new ArrayList<>();
        if (faceDown > 0) {
            doing.add("exiling " + PlainWords.number(faceDown) + " face down");
        }
        boolean other = faceDown > 0 || !by.isEmpty();
        List<String> put = new ArrayList<>();
        by.forEach((place, names) -> put.add(PlainWords.and(grouped(names)) + " " + place));
        backs.forEach((place, n) -> put.add(hiddenWords(n, other, true) + " " + place));
        if (rest > 0) {
            put.add((!backs.isEmpty() ? "the rest" : rest == 1 ? "the other card" : "the other " + PlainWords.number(rest))
                    + " on the bottom");
        }
        if (!put.isEmpty()) {
            doing.add("putting " + PlainWords.and(put));
        }
        return PlainWords.and(doing);
    }

    /**
     * Spec 0113 (W1-141, W1-142) -- "RudeLeft looked at the top two cards of
     * their library, putting ..." / "Bob revealed the top card of their
     * library." ([putting] "" when nothing moved).
     */
    static String topWords(String who, String verb, String its, int count, String putting) {
        return who + " " + verb + " " + topCards(count) + " of " + its + " library"
                + (putting == null || putting.isEmpty() ? "" : ", " + putting) + ".";
    }

    /** "the top card", "the top 2 cards". */
    static String topCards(int count) {
        return count == 1 ? "the top card" : "the top " + PlainWords.count(count, "card");
    }

    /**
     * Spec 0113 (W1-143) -- "Bob looked at the top three cards of their
     * library and put them back in the order they chose." / "... the top
     * card of their library and put it back."
     */
    static String reorderWords(String who, String its, int count, boolean you, boolean shuffled) {
        return who + " looked at " + topCards(count) + " of " + its + " library and put "
                + (count == 1 ? "it back" : "them back in the order " + (you ? "you" : "they") + " chose")
                + (shuffled ? ", then shuffled" : "") + ".";
    }

    /** "it", "both", "them all": the cards of a scry or a surveil kept together. */
    private static String allOf(int count) {
        return count == 1 ? "it" : count == 2 ? "both" : "them all";
    }

    /**
     * Spec 0113 (W1-144, W1-145) -- "Bob scried 2 and kept both on top.",
     * "Bob scried 3, keeping one on top and putting 2 on the bottom."
     * ("Scry 2" keeps its digit: a printed game term.)
     */
    static String scryWords(String who, int count, int top, int bottom) {
        if (bottom == 0) {
            return who + " scried " + count + " and kept " + allOf(count) + " on top.";
        }
        if (top == 0) {
            return who + " scried " + count + " and put " + allOf(count) + " on the bottom.";
        }
        return who + " scried " + count + ", keeping " + PlainWords.number(top) + " on top and putting "
                + PlainWords.number(bottom) + " on the bottom.";
    }

    /**
     * Spec 0113 (W1-146) -- "Bob surveilled 2, putting an Island into their
     * graveyard and keeping the other card on top." ([cards] null: none went
     * to the graveyard; [kept] the cards left on top.)
     */
    static String surveilWords(String who, String its, int count, String cards, int kept) {
        if (cards == null) {
            return who + " surveilled " + count + " and kept " + allOf(count) + " on top.";
        }
        if (kept <= 0) {
            return who + " surveilled " + count + " and put " + cards + " into " + its + " graveyard.";
        }
        return who + " surveilled " + count + ", putting " + cards + " into " + its + " graveyard and keeping "
                + hiddenWords(kept, true, true) + " on top.";
    }

    /**
     * Spec 0113 (W1-149) -- "Alice countered your Grizzly Bears."; a spell the
     * reader never saw ([cards] null): "Alice countered a spell of yours."
     */
    static String counteredWords(String who, String its, String cards) {
        if (cards == null) {
            String whose = switch (its) {
                case "your" -> "yours";
                case "their" -> "theirs";
                default -> its;
            };
            return who + " countered a spell of " + whose + ".";
        }
        return who + " countered " + its + " " + cards + ".";
    }

    /** Spec 0113 (W1-155) -- a zone in our own words ("hand", "command zone"), never Forge's translated name. */
    public static String zoneWords(ZoneType zone) {
        return switch (zone) {
            case Hand -> "hand";
            case Library -> "library";
            case Graveyard -> "graveyard";
            case Exile -> "exile";
            case Battlefield -> "battlefield";
            case Command -> "command zone";
            case Sideboard -> "sideboard";
            case Stack -> "stack";
            default -> zone.name().replaceAll("([a-z])([A-Z])", "$1 $2").toLowerCase(java.util.Locale.ROOT);
        };
    }

    /** Spec 0079 -- "Bob's hand", "your graveyard", "exile": where a card the spell aimed at is now. */
    static String inWords(String place, String whose) {
        return switch (place) {
            case "hand" -> whose + " hand";
            case "graveyard" -> whose + " graveyard";
            case "battlefield" -> "play";
            case "exile" -> "exile";
            case "top", "bottom", "library" -> whose + " library";
            default -> place;
        };
    }

    private static String placeWords(String to, String whose) {
        if (to == null) {
            return "somewhere";
        }
        return switch (to) {
            case "hand" -> "into " + whose + " hand";
            case "battlefield" -> "onto the battlefield";
            case "graveyard" -> "into " + whose + " graveyard";
            case "exile" -> "into exile";
            case "top" -> "on top of " + whose + " library";
            case "bottom" -> "on the bottom of " + whose + " library";
            default -> "into " + whose + " library";
        };
    }

    /**
     * Spec 0113 (W1-157) -- "Goblin Matron", "an Island", "three Goblin
     * Pikers", "2 copies of Light Up the Stage", in the order first met
     * (never the times sign inside a sentence).
     */
    static List<String> grouped(List<String> names) {
        Map<String, Integer> counts = new LinkedHashMap<>();
        names.forEach(name -> counts.merge(name, 1, Integer::sum));
        List<String> out = new ArrayList<>();
        counts.forEach((name, n) -> out.add(named(name, n)));
        return out;
    }

    /** Spec 0236 (E16) -- words after "your" or "Bob's": "an Island" is "your Island", "a card" "your card". */
    static String owned(String words) {
        return words.replaceFirst("^an? ", "");
    }

    /** The basic lands' names: said with "a" / "an" ("an Island"), as a kind of card, not one card's name. */
    private static final java.util.Set<String> BASICS = java.util.Set.of("Plains", "Island", "Swamp", "Mountain",
            "Forest", "Wastes", "Snow-Covered Plains", "Snow-Covered Island", "Snow-Covered Swamp",
            "Snow-Covered Mountain", "Snow-Covered Forest", "Snow-Covered Wastes");

    /** A basic land's name, said with "a" / "an" as a kind of card ("an Island"). */
    static boolean isBasic(String name) {
        return BASICS.contains(name);
    }

    /** Spec 0113 (W1-141, W1-157) -- [n] cards of one name: "an Island", "Goblin Matron", "three Goblin Pikers". */
    static String named(String name, int n) {
        if (n == 1) {
            return BASICS.contains(name) ? PlainWords.withArticle(name) : name;
        }
        return PlainWords.number(n) + " " + pluralName(name);
    }

    /** A plain name of capitalised words ("Goblin Piker", "Snow-Covered Island"): its last word can take an "s". */
    private static final java.util.regex.Pattern PLAIN_NAME =
            java.util.regex.Pattern.compile("[A-Z][A-Za-z'-]*(?: [A-Z][A-Za-z'-]*){0,3}");

    /** "Goblin Pikers", "Grizzly Bears" (as it is), "Elves"; a name that would read wrong: "copies of Fact or Fiction". */
    public static String pluralName(String name) {
        if (name.endsWith("s")) {
            return name;
        }
        if (PLAIN_NAME.matcher(name).matches() && !name.contains("'")) {
            return PlainWords.plural(name);
        }
        return "copies of " + name;
    }

    /**
     * Spec 0113 (W1-141, W1-157, W1-164) -- cards the reader may not see: "a
     * card", "2 cards"; beside named ones ([other]) "the other card", "the
     * other 2 cards" ([the]), else "another card", "2 other cards".
     */
    static String hiddenWords(int hidden, boolean other, boolean the) {
        if (!other) {
            return PlainWords.some(hidden, "card");
        }
        if (the) {
            return hidden == 1 ? "the other card" : "the other " + PlainWords.count(hidden, "card");
        }
        return hidden == 1 ? "another card" : PlainWords.number(hidden) + " other cards";
    }

    /** "an Island, Goblin Matron and 2 other cards", "a card", "nothing": a blank name is a hidden card. */
    static String cardWords(List<String> named, int hidden) {
        List<String> names = new ArrayList<>();
        for (String name : named) {
            if (name == null || name.isBlank()) {
                hidden++;
            } else {
                names.add(name);
            }
        }
        List<String> parts = grouped(names);
        if (hidden > 0) {
            parts.add(hiddenWords(hidden, !names.isEmpty(), false));
        }
        return parts.isEmpty() ? "nothing" : PlainWords.and(parts);
    }
}
