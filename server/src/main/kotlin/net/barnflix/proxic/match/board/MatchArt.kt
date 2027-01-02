package net.barnflix.proxic.match.board

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.cards.NamedPictures
import net.barnflix.proxic.deck.frontFaceOf
import java.util.concurrent.ConcurrentHashMap

/**
 * Which artwork a viewer may see, and may fetch.
 *
 * From a card to its picture is five steps:
 *
 *     game object → visible identity → asset identity
 *                 → viewer authorization → secure retrieval
 *
 * The first step is already done and is not repeated here. A viewer's
 * snapshot names a card ONLY when Forge says that viewer may identify it,
 * so this class never decides what is visible — it decides what the
 * already-visible thing looks like. That is why hidden and face-down cards
 * need no code of their own here: a hidden card arrives with `known: false`
 * and no name, so there is nothing to look up and no reference to send. An
 * opponent cannot ask for the front of a face-down card because they were
 * never told which card it is.
 *
 * THE AUTHORIZATION IS THE SNAPSHOT. A viewer may fetch exactly the assets
 * that have been put in front of them, because the set is built BY sending
 * them. The point: seeing one card of an opponent's deck must not let you
 * walk the rest of it, and a viewer who has been shown four cards can fetch
 * four assets.
 *
 * The access ends by itself: this object lives with the live match and dies
 * with it, so the access does too. Nothing here touches Deck Depot sharing.
 */
class MatchArt(
    /** Seat → (card name → content hash), from each seat's own deck. */
    decks: Map<Int, Map<String, String>>,
    /** What a token or a marker wears when no deck brought its picture. */
    private val common: CommonPictures = CommonPictures(),
    /** What a card wears when no deck brought its picture: one made in the game, or a deck's own without one. */
    private val real: NamedPictures = NamedPictures(),
) {
    /**
     * The same, findable by the name FORGE uses.
     *
     * A double-faced card is stored as written, "A // B", and Forge
     * names only the face that is up. So each "A // B" is
     * also filed under "A". Not under "B": the stored image is the
     * front, and a transformed card wearing it would be showing the
     * wrong card.
     */
    private val bySeat: Map<Int, Map<String, String>> =
        decks.mapValues { (_, entries) ->
            val names = entries.filterKeys { !it.startsWith(PRINTING) }
            // The owner's choice: each PRINTING its own
            // picture. Filed as "printing:SET/NUM|front name", so a
            // printing only matches while its FRONT face is up: a
            // two-faced card has one printing for both faces, and a
            // transformed one must not wear its front's picture.
            val printings =
                entries.filterKeys { it.startsWith(PRINTING) }.mapKeys { (key, _) ->
                    key.substringBefore("|") + "|" + frontFaceOf(key.substringAfter("|"))
                }
            names + names.mapKeys { (name, _) -> frontFaceOf(name) }.filterKeys { it !in names } + printings
        }

    /**
     * Seat → the assets that seat has actually been shown.
     *
     * Accumulated rather than replaced per snapshot. A card that
     * has left the battlefield may still be on screen for a moment,
     * and a browser is allowed to re-fetch something it was shown
     * legitimately a turn ago. What it may never do is ask for
     * something it was never shown.
     */
    private val shown = ConcurrentHashMap<Int, MutableSet<String>>()

    /**
     * Put an asset reference on every card this viewer may identify.
     *
     * Returns the state unchanged when nothing matched, which is
     * the ordinary case for a deck imported without artwork — the
     * exporter omits art it could not fetch and the import succeeds
     * anyway, so a missing reference is not an error and the
     * page falls back to its own presentation.
     *
     * A token wears a token picture a deck in this match brought, else
     * Arena's own ([common], read as the match starts). A card no deck has
     * a picture of wears Arena's own too ([real], each name looked up once,
     * as this viewer first sees it; a game goes on without when that fails).
     */
    fun annotate(
        state: JsonObject,
        viewerSeat: Int,
    ): JsonObject {
        val allowed = shown.computeIfAbsent(viewerSeat) { ConcurrentHashMap.newKeySet() }

        fun cards(value: kotlinx.serialization.json.JsonElement?): JsonArray? =
            (value as? JsonArray)?.let { cards ->
                JsonArray(cards.map { withParts(card(it.jsonObject, allowed), allowed) })
            }

        fun zone(key: String): JsonArray? = cards(state[key])

        return buildJsonObject {
            state.forEach { (key, value) ->
                val rewritten =
                    when (key) {
                        // The card being cast wears its picture too, and so
                        // does every other place a card is named to this
                        // viewer: an opponent's hand Forge lets them see,
                        // the graveyards, exile. Without them a revealed
                        // hand, a graveyard card looked at, a Reanimate
                        // target would be bare.
                        "battlefield", "hand", "casting", "otherHands", "graveyard", "exile" -> {
                            zone(key)
                        }

                        // The owner's choice: a hand as this seat saw it.
                        "seenHands" -> {
                            (value as? JsonArray)?.let { seenHands(it, ::cards) }
                        }

                        // An emblem's tile wears the picture of the card that
                        // made it. A library's top card is sent only to a viewer
                        // the game lets see it, and the cards a viewer put on top
                        // of its library, and its sideboard, to their owner alone.
                        "emblems", "libraryTop", "knownTop", "sideboard", "companions" -> {
                            zone(key)
                        }

                        // Each commander's box wears its picture, wherever the card is.
                        "commanders" -> {
                            (value as? JsonArray)?.let { all -> commanders(all) { card(it, allowed) } }
                        }

                        // A copy on its way onto the stack wears its picture as it will there.
                        "stack", "copying" -> {
                            (value as? JsonArray)?.map { stackArt(it.jsonObject, allowed) }?.let(::JsonArray)
                        }

                        // The cards Forge showed this seat;
                        // and a report's cards this seat may know.
                        "reveal", "action" -> {
                            (value as? JsonObject)?.let { reveal -> reportPictures(reveal, ::cards) }
                        }

                        // Each card a play log line names to this seat
                        // (the worker named it only if this seat may identify it)
                        // wears its picture, so pointing at the name shows the card.
                        "playLog" -> {
                            (value as? JsonArray)?.let { lines ->
                                JsonArray(lines.map { pictured(it) { part -> card(part, allowed) } })
                            }
                        }

                        else -> {
                            null
                        }
                    }
                put(key, rewritten ?: value)
            }
        }
    }

    /**
     * The same, for the cards a question shows the asked
     * player (a scry's, a surveil's top cards): sending them is what lets
     * that seat fetch their pictures, as for anything else it is shown.
     */
    fun annotateCards(
        cards: List<JsonObject>,
        viewerSeat: Int,
    ): List<JsonObject> {
        val allowed = shown.computeIfAbsent(viewerSeat) { ConcurrentHashMap.newKeySet() }
        return cards.map { card(it, allowed) }
    }

    /**
     * A mutated creature's cards (`merged`, top first)
     * each wear their own picture, as any card on the table does: the order
     * window shows the card that printed each trigger. The worker sends the
     * list only for a creature this viewer may identify.
     */
    private fun withParts(
        entry: JsonObject,
        allowed: MutableSet<String>,
    ): JsonObject {
        val parts = entry["merged"] as? JsonArray ?: return entry
        return buildJsonObject {
            entry.forEach { (key, value) ->
                put(key, if (key == "merged") JsonArray(parts.map { card(it.jsonObject, allowed) }) else value)
            }
        }
    }

    private fun card(
        sent: JsonObject,
        allowed: MutableSet<String>,
    ): JsonObject {
        // The owner's choice: a card half (Stomp, Ice, a prepared
        // spell's copy) or a flipped card (Tok-Tok) wears the picture of the
        // whole printed card it is part of, which the deck filed under that
        // card's name; the worker sends it as `whole` only for such a face.
        // Read here, never sent on: the page does not need it.
        val whole = filedAs(sent, sent[WHOLE]?.jsonPrimitive?.contentOrNull)
        val entry = withoutWhole(sent)
        // A card the viewer may not identify carries no
        // reference. `known` is the worker's own answer to "may
        // this viewer see what this is".
        if (entry["known"]?.jsonPrimitive?.booleanOrNull != true) {
            return entry
        }
        // The owner's choice: a card a name sticker renamed ("Minotaur
        // Goblin") wears the picture of the name it was printed with.
        val name =
            filedAs(entry, entry["printedName"]?.jsonPrimitive?.content ?: entry["name"]?.jsonPrimitive?.content)
                ?: return entry
        // A token wears only a TOKEN picture, never a card's or a face's of
        // the same name. A token that is a COPY of a card (Cackling
        // Counterpart's Serra Angel) wears that card's picture first, the
        // token picture otherwise.
        val token = entry["token"]?.jsonPrimitive?.booleanOrNull == true
        // And a prepared spell's token copy wears its creature's (`whole`).
        if (token && !looksLikeACard(entry, whole)) return tokenArt(entry, name, allowed)
        // The art belongs to the deck of whoever OWNS the card, not the
        // viewer: that is the whole reason this is a match-scoped route rather
        // than a Deck Depot one. The owner, not `seat`: `seat` is the
        // CONTROLLER, and a creature taken with Control Magic would be looked
        // for in the thief's deck. `seat` only for a snapshot from before
        // `owner`. A copy (a Clone of Bob's Serra Angel) looks like what it
        // copied: that card's picture is in ITS owner's deck (`artOwner`, sent
        // only when that is not the copy's own owner).
        val owner =
            seatOf(entry, "artOwner") ?: seatOf(entry, "owner") ?: seatOf(entry, "seat")
                ?: return if (token) tokenArt(entry, name, allowed) else entry
        // The exact printing first, when the deck carried art for
        // it; the name otherwise, as before.
        val printing = entry["printing"]?.jsonPrimitive?.content
        // A face that is not a front (a card turned over) has its
        // own picture when the deck carried one, by that face's name;
        // otherwise none -- never the front's.
        val art = bySeat[owner].orEmpty()
        val own = printing?.let { art["$PRINTING$it|$name"] } ?: art[name] ?: art[FACE + name.lowercase()]
        val pictured = whole.takeIf { own == null } ?: name
        val asset =
            own ?: wholeIn(art, whole, printing)
                ?: return (if (token) tokenArt(entry, name, allowed) else entry).takeIf { "art" in it }
                    ?: realArt(entry, name, whole, allowed)
        // The owner's choice: a two-faced card's other face, for
        // the close-up's Turn over: its own picture when the deck carried
        // one (a back by its face name, a front as above), never a guess.
        return wearing(entry, asset, cropIn(art, pictured, printing), allowed, backOf(entry, name, art, printing))
    }

    /**
     * The art crop filed under [name] (the face that is up, so
     * a card turned over never borrows its front's), or its front face's.
     * First its own [printing]'s, as the picture is.
     */
    private fun cropIn(
        art: Map<String, String>,
        name: String,
        printing: String?,
    ): String? =
        printing?.let { art[cropOfPrinting(it, frontFaceOf(name))] }
            ?: art[CROP + name.lowercase()]
            ?: art[CROP + frontFaceOf(name).lowercase()]

    /**
     * The owner's choice: no deck has its picture: Arena's own copy of the
     * real card, or of the marker ([CommonPictures.marker]). A half wears its
     * [whole] card's; a card turned over its back's, never its front's.
     */
    private fun realArt(
        entry: JsonObject,
        name: String,
        whole: String?,
        allowed: MutableSet<String>,
    ): JsonObject {
        common.marker(name)?.let { return wearing(entry, it.full, it.crop, allowed) }
        // MTG Arena's rebalanced "A-Cauldron Familiar" looks like the card it was made from.
        val called = whole ?: name
        val card = real.named(called) ?: real.named(called.removePrefix("A-")) ?: return entry
        val shown = card.of(name.removePrefix("A-"))
        return wearing(entry, shown.full, shown.crop, allowed, card.otherThan(shown)?.full)
    }

    /**
     * The owner's choice: a token's picture, by name only: from the deck
     * of the seat that controls it, then from the other seats', so Sam's
     * Ape from Pat's Pongify wears the Ape picture Pat brought.
     *
     * Forge names most tokens "Ape Token" and some by their own name
     * ("Avacyn"); a deck lists them as cards are printed, "Ape". So the name
     * matches as it is or without " Token". A token is on the table for
     * everyone, so its picture reveals nothing that is hidden.
     */
    private fun tokenArt(
        entry: JsonObject,
        name: String,
        allowed: MutableSet<String>,
    ): JsonObject {
        val controller = seatOf(entry, "seat") ?: return entry
        val keys =
            listOf(name, name.removeSuffix(TOKEN_SUFFIX))
                .map { TOKEN + frontFaceOf(it).lowercase() }
                .distinct()
        val seats = listOf(controller) + bySeat.keys.filter { it != controller }.sorted()
        val (art, key) =
            seats.firstNotNullOfOrNull { seat ->
                bySeat[seat]?.let { art -> keys.firstOrNull { it in art }?.let { art to it } }
            } ?: return common
                .token(entry, keys.map { it.removePrefix(TOKEN) })
                ?.let { wearing(entry, it.full, it.crop, allowed) } ?: entry
        // The crop the same deck brought for that token picture.
        return wearing(entry, art.getValue(key), art[CROP + key.removePrefix(TOKEN)], allowed)
    }

    /**
     * The owner's choice: a spell on the stack is drawn as its
     * card, so it wears its picture: from the deck of whoever owns the
     * card (it was the controller, and a spell cast from an
     * opponent's library is the caster's spell but the opponent's card).
     * The stack names an object only as this viewer may know it (a
     * face-down spell is "Face-down" to the opponent), so what is not
     * theirs to know matches nothing here.
     */
    private fun stackArt(
        sent: JsonObject,
        allowed: MutableSet<String>,
    ): JsonObject {
        // The owner's choice: Stomp, Ice, a prepared spell: the whole
        // card's picture. `whole` is read here, never sent on.
        val whole = filedAs(sent, sent[WHOLE]?.jsonPrimitive?.contentOrNull)
        val entry = withoutWhole(sent)
        val name = filedAs(entry, entry["name"]?.jsonPrimitive?.content) ?: return entry
        // A copied spell (Alice's Fork of Bob's Bolt) wears the
        // picture of the spell it copies, from that card's owner's deck.
        val owner = seatOf(entry, "artOwner") ?: seatOf(entry, "owner") ?: seatOf(entry, "controller") ?: return entry
        val art = bySeat[owner].orEmpty()
        val own = art[name] ?: art[FACE + name.lowercase()]
        val asset =
            own ?: wholeIn(art, whole, null)
                ?: return realArt(entry, name, whole, allowed)
        return wearing(entry, asset, cropIn(art, whole.takeIf { own == null } ?: name, null), allowed)
    }

    /**
     * Every picture this match's decks brought (cards, faces,
     * tokens, art crops), so the weekly clean-up never deletes one a game
     * in progress may still show.
     */
    fun pictures(): Set<String> = bySeat.values.flatMapTo(mutableSetOf()) { it.values }

    /**
     * May this seat fetch this asset?
     *
     * Only what they have been shown. Not "is it in a deck in this
     * match", which would hand an opponent's whole package to
     * anybody who could guess a hash, and not "is it in MY deck",
     * which would refuse the opponent's creature sitting on the
     * battlefield in front of them.
     */
    fun mayFetch(
        viewerSeat: Int,
        assetId: String,
    ): Boolean = shown[viewerSeat]?.contains(assetId) == true

    companion object {
        /** The key prefix records/SeatDecks.kt files a printing's art under. */
        const val PRINTING = "printing:"

        /** A face's own picture (a back face), by its lowercase name. */
        const val FACE = "face:"

        /** A token picture, by the token's lowercase name. */
        const val TOKEN = "token:"

        /** A picture's art crop, by the picture's lowercase name. */
        const val CROP = "crop:"

        /** The worker's name of the whole card a card half belongs to; read here, not sent on. */
        const val WHOLE = "whole"

        /**
         * The owner's choice: the name [entry]'s picture is filed
         * under: MTG Arena's rebalanced Cauldron Familiar is sent by its real
         * name and `rebalanced`, and a deck lists it as "A-Cauldron Familiar".
         */
        private fun filedAs(
            entry: JsonObject,
            name: String?,
        ): String? = if (name != null && entry["rebalanced"]?.jsonPrimitive?.booleanOrNull == true) "A-$name" else name

        /** How Forge ends most token names: "Ape Token". */
        private const val TOKEN_SUFFIX = " Token"

        /**
         * The picture of the other face of a card with exactly
         * two faces (the worker's `faces`: a transforming or modal two-faced
         * card, an adventurer), not a Room: a back by its face name, a front
         * as any card; null when the deck carried none. The worker sends
         * `faces` only for a card this viewer may identify.
         */
        private fun backOf(
            entry: JsonObject,
            name: String,
            art: Map<String, String>,
            printing: String?,
        ): String? {
            if (entry.containsKey("locked")) return null
            val faces = (entry["faces"] as? JsonArray)?.mapNotNull { it.jsonPrimitive.contentOrNull } ?: return null
            if (faces.size != 2 || name !in faces) return null
            val other = faces.first { it != name }
            return printing?.let { art["$PRINTING$it|$other"] } ?: art[other] ?: art[FACE + other.lowercase()]
        }

        /**
         * The key a printing's own art crop is filed under:
         * the printing as a snapshot names it ("DD1/59") and the front face.
         */
        fun cropOfPrinting(
            printing: String,
            front: String,
        ): String = CROP + PRINTING + printing + "|" + front.lowercase()

        /** A seat number the worker put on [entry] under [key]; 0 (nobody's) counts as none. */
        private fun seatOf(
            entry: JsonObject,
            key: String,
        ): Int? =
            entry[key]
                ?.jsonPrimitive
                ?.content
                ?.toIntOrNull()
                ?.takeIf { it > 0 }
    }
}

/**
 * [entry] with its picture and, when its deck brought one, its art crop:
 * both authorised, because both are now in front of the
 * viewer. A crop goes only where its picture goes.
 */
private fun wearing(
    entry: JsonObject,
    asset: String,
    crop: String?,
    allowed: MutableSet<String>,
    back: String? = null,
): JsonObject {
    allowed.add(asset)
    crop?.let(allowed::add)
    back?.let(allowed::add)
    return buildJsonObject {
        // The owner's choice: a pictured card keeps its rules text (`rulesText`), so the page can show the words
        // where its picture fails to load.
        entry.forEach { (key, value) -> put(key, value) }
        put("art", JsonPrimitive(asset))
        crop?.let { put("crop", JsonPrimitive(it)) }
        back?.let { put("backArt", JsonPrimitive(it)) }
    }
}

/**
 * The picture of the [whole] card a half is part of: its exact
 * [printing]'s first, then by name, "Bonecrusher Giant"; a split card as
 * the deck filed it, "Fire // Ice" or, as Deck Builder sends a split card's
 * one picture, its first half's name "Fire". Null without a [whole].
 */
private fun wholeIn(
    art: Map<String, String>,
    whole: String?,
    printing: String?,
): String? {
    if (whole == null) return null
    val front = frontFaceOf(whole)
    return printing?.let { art["${MatchArt.PRINTING}$it|$front"] } ?: art[whole] ?: art[front]
}

/**
 * A token that wears a card's picture: a copy of a card, or a card half's
 * token copy (a prepared spell), which names its [whole].
 */
private fun looksLikeACard(
    entry: JsonObject,
    whole: String?,
): Boolean = whole != null || entry["copy"]?.jsonPrimitive?.booleanOrNull == true

/** [entry] without the worker's `whole`: the page is never sent it. */
private fun withoutWhole(entry: JsonObject): JsonObject =
    if (MatchArt.WHOLE in entry) JsonObject(entry - MatchArt.WHOLE) else entry

/** One play log line, each card part it names given its picture by [card]. */
private fun pictured(
    line: kotlinx.serialization.json.JsonElement,
    card: (JsonObject) -> JsonObject,
): kotlinx.serialization.json.JsonElement {
    val row = line as? JsonObject ?: return line
    val parts = row["parts"] as? JsonArray ?: return line
    val withArt = parts.map { part -> (part as? JsonObject)?.takeIf { "name" in it }?.let(card) ?: part }
    return JsonObject(row + ("parts" to JsonArray(withArt)))
}

/**
 * A reveal's or a report's cards wear their pictures, and so do the cards
 * of each older report gathered with it (`gathered`), which the window
 * shows as rows and opens in full on a click.
 */
private fun reportPictures(
    report: JsonObject,
    cards: (kotlinx.serialization.json.JsonElement?) -> JsonArray?,
): JsonObject =
    buildJsonObject {
        report.forEach { (key, value) ->
            val rewritten =
                when (key) {
                    "cards" -> {
                        cards(value)
                    }

                    "gathered" -> {
                        (value as? JsonArray)?.let { rows ->
                            JsonArray(
                                rows.map { row -> (row as? JsonObject)?.let { reportPictures(it, cards) } ?: row },
                            )
                        }
                    }

                    else -> {
                        null
                    }
                }
            put(key, rewritten ?: value)
        }
    }

/** The owner's choice: each hand this seat has seen, its cards pictured by [cards]. */
private fun seenHands(
    hands: JsonArray,
    cards: (kotlinx.serialization.json.JsonElement?) -> JsonArray?,
): JsonArray =
    JsonArray(
        hands.map { hand ->
            val shown = cards(hand.jsonObject["cards"]) ?: JsonArray(emptyList())
            JsonObject(hand.jsonObject + ("cards" to shown))
        },
    )

/** Each commander's entry with its `card` pictured. */
private fun commanders(
    entries: JsonArray,
    picture: (JsonObject) -> JsonObject,
): JsonArray =
    JsonArray(
        entries.map { entry ->
            val sent = (entry as? JsonObject)?.get("card") as? JsonObject
            if (sent == null) entry else JsonObject(entry.jsonObject + ("card" to picture(sent)))
        },
    )
