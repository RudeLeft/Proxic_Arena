package net.barnflix.proxic.cards

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

// Spec 0268, Decision 145 -- the Scryfall words Arena knows, one committed file
// (resources/cards/scryfall-known.json). The server reads which catalogs it
// keeps and which card shapes are tokens, emblems or art cards; the weekly
// GitHub check (scripts/upkeep/scryfall-weekly.py) reports any word Scryfall uses
// that the file doesn't hold.

internal object ScryfallKnown {
    private val file: JsonObject by lazy {
        val text =
            checkNotNull(ScryfallKnown::class.java.getResourceAsStream("/cards/scryfall-known.json")) {
                "cards/scryfall-known.json is missing"
            }.use { it.readBytes().decodeToString() }
        Json.parseToJsonElement(text).jsonObject
    }

    /** The catalog names, in the file's order. */
    val catalogs: List<String> by lazy {
        file
            .getValue("catalogs")
            .jsonObject.keys
            .toList()
    }

    /** Each known card shape (layout) and its kind: card, token, emblem or art. */
    val layoutKinds: Map<String, String> by lazy {
        file
            .getValue("layouts")
            .jsonObject
            .flatMap { (kind, shapes) ->
                shapes.jsonArray.map { it.jsonPrimitive.content to kind }
            }.toMap()
    }
}
