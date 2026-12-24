package net.barnflix.proxic.cards

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull
import java.util.UUID

// Spec 0268 (P13-01) -- one Scryfall printing, as the card list keeps it.
//
// The worked-out search fields are the Windows Deck Builder's, computed the
// same way (its mtgdb/database/bulk_import.py `_extract_row` and
// semantics.py; knowledge, not code, ISO-002). CardRowTest compares every one
// of them with what that importer computed from the same cards. They are for
// search and deck building only (AGENTS CARD-001): nothing here says whether
// a card is playable or what it does. Scryfall's words are identity, never
// behaviour (ARCH-006).

/** A printing Scryfall's file cannot be kept without: the whole file is refused. */
class BadCardRecord(
    message: String,
) : IllegalArgumentException(message)

/** One printing, every column of `card_printing` but the slot and the set-wide crossover mark. */
data class CardRow(
    val id: UUID,
    val oracleId: UUID?,
    val name: String,
    val nameSearch: String,
    val manaCost: String,
    val cmc: Double,
    val typeLine: String,
    val rawTypeLine: String,
    val oracleText: String,
    val oracleTextSearch: String,
    val colors: String,
    val colorIdentity: String,
    val producedMana: String,
    val colorIndicator: String,
    val power: String?,
    val toughness: String?,
    val loyalty: String?,
    val defense: String?,
    val rarity: String?,
    val setCode: String,
    val setName: String?,
    val setType: String?,
    val collectorNumber: String,
    val lang: String,
    val releasedAt: String?,
    val paper: Boolean,
    val games: String,
    val promo: Boolean,
    val promoTypes: String,
    val frameEffects: String,
    val frame: String?,
    val borderColor: String?,
    val finishes: String,
    val artist: String,
    val reserved: Boolean,
    val fullArt: Boolean,
    val gameChanger: Boolean,
    val securityStamp: String?,
    val imageStatus: String?,
    val imageSmall: String?,
    val imageNormal: String?,
    val imagePng: String?,
    val imageArtCrop: String?,
    val legalities: String,
    val keywords: String,
    val relatedParts: String,
    val cardFaces: String,
    val layout: String?,
    val contentKind: String,
    val colorsMask: Int,
    val identityMask: Int,
    val producedMask: Int,
    val traitFlags: Int,
    /** W, U, B, R, G, C. */
    val pips: List<Int>,
    val backManaCost: String,
    val backPower: String?,
    val backToughness: String?,
    val backLoyalty: String?,
    val backDefense: String?,
    val backColors: String?,
    val backColorsMask: Int?,
) {
    /** Scryfall marks this printing's set as a crossover (read set-wide after the load). */
    val crossoverMark: Boolean
        get() = securityStamp == "triangle" || promoTypes.contains("\"universesbeyond\"")

    companion object {
        /** The printing in one of Scryfall's card objects; [BadCardRecord] when it lacks what is required. */
        fun from(card: JsonObject): CardRow {
            val id =
                card.text("id")?.let { runCatching { UUID.fromString(it) }.getOrNull() }
                    ?: throw BadCardRecord("a card has no Scryfall id")

            fun required(key: String) =
                card.text(key)?.takeIf { it.isNotEmpty() } ?: throw BadCardRecord("card $id has no $key")
            val name = required("name")
            val faces = (card["card_faces"] as? JsonArray)?.filterIsInstance<JsonObject>() ?: emptyList()
            val face = faces.firstOrNull() ?: JsonObject(emptyMap())

            fun either(key: String): String? = if (key in card) card.text(key) else face.text(key)
            val images =
                (card["image_uris"] as? JsonObject)?.takeIf { it.isNotEmpty() } ?: face["image_uris"] as? JsonObject
            val colors = (card["colors"].takeUnless { it == null || it is JsonNull } ?: face["colors"]).texts()
            val indicator = colorIndicator(card, faces, face)
            val manaCost = card.text("mana_cost").orEmpty().ifEmpty { face.text("mana_cost").orEmpty() }
            val power = either("power")
            val toughness = either("toughness")
            val back = faces.getOrNull(1)
            val backManaCost = if ("//" in manaCost) "" else back?.text("mana_cost").orEmpty()
            val backColors = back?.get("colors")?.takeUnless { it is JsonNull }?.let { it.texts().joinToString(",") }
            val allCosts = combinedManaCost(manaCost, backManaCost)
            val rawTypeLine = card.text("type_line").orEmpty().ifEmpty { face.text("type_line").orEmpty() }
            val identity = card["color_identity"].texts().sorted().joinToString(",")
            val produced = card["produced_mana"].texts().sorted().joinToString(",")
            val games = card["games"].texts()
            return CardRow(
                id = id,
                oracleId = card.text("oracle_id")?.let { runCatching { UUID.fromString(it) }.getOrNull() },
                name = name,
                nameSearch = foldSearchText(name),
                manaCost = manaCost,
                cmc = (card["cmc"] as? JsonPrimitive)?.doubleOrNull ?: 0.0,
                typeLine = completeTypeLine(card, rawTypeLine, faces),
                rawTypeLine = rawTypeLine,
                oracleText = card.text("oracle_text").orEmpty().ifEmpty { face.text("oracle_text").orEmpty() },
                oracleTextSearch = allOracleText(card, faces),
                colors = colors.joinToString(","),
                colorIdentity = identity,
                producedMana = produced,
                colorIndicator = indicator,
                power = power,
                toughness = toughness,
                loyalty = either("loyalty"),
                defense = either("defense"),
                rarity = card.text("rarity"),
                setCode = required("set"),
                setName = card.text("set_name"),
                setType = card.text("set_type"),
                collectorNumber = required("collector_number"),
                lang = required("lang"),
                releasedAt = card.text("released_at"),
                paper = "paper" in games,
                games = games.sorted().joinToString(","),
                promo = card.flag("promo"),
                promoTypes = card.json("promo_types", "[]"),
                frameEffects = card.json("frame_effects", "[]"),
                frame = card.text("frame"),
                borderColor = card.text("border_color"),
                finishes = card.json("finishes", "[]"),
                artist = artists(card, faces),
                reserved = card.flag("reserved"),
                fullArt = card.flag("full_art"),
                gameChanger = card.flag("game_changer"),
                securityStamp = card.text("security_stamp"),
                imageStatus = card.text("image_status"),
                imageSmall = images?.text("small"),
                imageNormal = images?.text("normal"),
                imagePng = images?.text("png"),
                imageArtCrop = images?.text("art_crop"),
                legalities = card.json("legalities", "{}"),
                keywords = card.json("keywords", "[]"),
                relatedParts = card.json("all_parts", "[]"),
                cardFaces = if (faces.isEmpty()) "[]" else card.getValue("card_faces").toString(),
                layout = card.text("layout"),
                contentKind = contentKind(card.text("layout")),
                colorsMask = colorMask(colors),
                identityMask = colorMask(identity.split(",")),
                producedMask = colorMask(produced.split(",")),
                traitFlags =
                    traitFlags(
                        multiFaced = faces.isNotEmpty(),
                        manaCost = allCosts,
                        stats = listOf(power to toughness, back?.text("power") to back?.text("toughness")),
                        colorIndicator = indicator,
                    ),
                pips = manaPips(allCosts),
                backManaCost = backManaCost,
                backPower = back?.text("power"),
                backToughness = back?.text("toughness"),
                backLoyalty = back?.text("loyalty"),
                backDefense = back?.text("defense"),
                backColors = backColors,
                backColorsMask = backColors?.let { colorMask(it.split(",")) },
            )
        }
    }
}

// -- reading Scryfall's JSON ------------------------------------------------

/** A string field (a number's text too); null when absent or JSON null. */
internal fun JsonObject.text(key: String): String? =
    (this[key] as? JsonPrimitive)?.takeUnless { it is JsonNull }?.content

private fun JsonObject.flag(key: String): Boolean = (this[key] as? JsonPrimitive)?.booleanOrNull == true

/** The field's JSON as given, or [empty] when absent or null. */
private fun JsonObject.json(
    key: String,
    empty: String,
): String = this[key]?.takeUnless { it is JsonNull }?.toString() ?: empty

private fun JsonElement?.texts(): List<String> =
    (this as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.takeUnless { p -> p is JsonNull }?.content }
        ?: emptyList()

private fun colorIndicator(
    card: JsonObject,
    faces: List<JsonObject>,
    face: JsonObject,
): String {
    val own = card["color_indicator"]
    val gathered =
        if (own == null || own is JsonNull) {
            faces.flatMap { it["color_indicator"].texts() }.distinct()
        } else {
            own.texts()
        }
    return gathered.ifEmpty { face["color_indicator"].texts() }.joinToString(",")
}

private fun artists(
    card: JsonObject,
    faces: List<JsonObject>,
): String =
    (listOf(card.text("artist")) + faces.map { it.text("artist") })
        .map { it.orEmpty().trim() }
        .filter { it.isNotEmpty() }
        .distinct()
        .joinToString(", ")
