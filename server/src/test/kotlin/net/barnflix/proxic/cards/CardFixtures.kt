package net.barnflix.proxic.cards

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import java.io.ByteArrayOutputStream
import java.util.zip.GZIPInputStream
import java.util.zip.GZIPOutputStream

// Spec 0268 -- the test files in src/test/resources/cards (their README says
// where each came from).

object CardFixtures {
    fun bytes(name: String): ByteArray =
        requireNotNull(CardFixtures::class.java.getResourceAsStream("/cards/$name")) {
            "no test file $name"
        }.use { it.readBytes() }

    fun text(name: String): String = String(bytes(name), Charsets.UTF_8)

    /** The 2,081 printings, as Scryfall's file (gzip). */
    val sliceGz: ByteArray by lazy { bytes("default-cards-slice.json.gz") }

    /** The same printings, as plain JSON. */
    val sliceJson: ByteArray by lazy { GZIPInputStream(sliceGz.inputStream()).use { it.readBytes() } }

    /** The same printings as Scryfall sends them since December 2026: one a line, gzip. */
    val sliceJsonlGz: ByteArray by lazy {
        val out = ByteArrayOutputStream()
        GZIPOutputStream(out).use { gz -> cards.forEach { gz.write("$it\n".toByteArray()) } }
        out.toByteArray()
    }

    val cards: List<JsonObject> by lazy {
        Json.parseToJsonElement(String(sliceJson, Charsets.UTF_8)).jsonArray.map { it.jsonObject }
    }

    private val expected: JsonObject by lazy {
        Json
            .parseToJsonElement(
                String(GZIPInputStream(bytes("expected-derived.json.gz").inputStream()).readBytes(), Charsets.UTF_8),
            ).jsonObject
    }

    /** What the Windows Deck Builder's importer worked out, by Scryfall id. */
    val expectedRows: Map<String, JsonObject> by lazy {
        expected.getValue("rows").jsonArray.associate { row -> row.jsonObject.string("id")!! to row.jsonObject }
    }

    /** Its counts: card, token, emblem, art. */
    val expectedCounts: Map<String, Int> by lazy {
        expected.getValue("counts").jsonObject.mapValues { (it.value as JsonPrimitive).content.toInt() }
    }

    val catalogs: Map<String, List<String>> by lazy {
        Json.parseToJsonElement(text("catalogs.json")).jsonObject.mapValues { (_, v) ->
            v.jsonArray.map { (it as JsonPrimitive).content }
        }
    }
}

internal fun JsonObject.string(key: String): String? =
    (this[key] as? JsonPrimitive)
        ?.takeUnless {
            it is JsonNull
        }?.content
