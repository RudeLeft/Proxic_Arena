package net.barnflix.proxic.deck

import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.sql.Connection
import java.sql.ResultSet
import java.util.Locale
import java.util.UUID

// Spec 0289 -- a Deck Depot deck's pictures as rows, and the backup of the
// ones replaced (deck_picture_old, V059).

/** Where a deck keeps a picture: a line's or a token's by line number, a face's or an art crop's by name. */
internal data class PicturePlace(
    val kind: Kind,
    val key: String,
) {
    enum class Kind { ENTRY, FACE, CROP, TOKEN }
}

/** A deck line's printing and the engine's answer for it: what a changed printing changes. */
@Serializable
internal data class LinePrinting(
    val cardName: String,
    val set: String?,
    val number: String?,
    val sourceText: String,
    val status: String,
    val resolvedSet: String?,
    val resolvedNumber: String?,
    val backFace: String?,
)

/** One place: the picture there, and the line or token it belongs to. */
internal data class PictureRow(
    val sha: String?,
    val line: LinePrinting? = null,
)

internal object DeckPictureRows {
    fun read(
        c: Connection,
        deckId: UUID,
    ): Map<PicturePlace, PictureRow> =
        c
            .prepareStatement(
                """
                SELECT 'ENTRY', line_number::text, art_sha256, card_name, set_code, collector_number, source_text,
                       resolution_status, resolved_set, resolved_number, back_face_name, line_number
                  FROM deck_entry WHERE deck_id = ?
                UNION ALL
                SELECT 'TOKEN', line_number::text, art_sha256, token_name, set_code, collector_number, source_text,
                       '', NULL, NULL, NULL, line_number
                  FROM deck_token WHERE deck_id = ?
                UNION ALL
                SELECT 'FACE', face_name, art_sha256, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0
                  FROM deck_face_art WHERE deck_id = ?
                UNION ALL
                SELECT 'CROP', face_name, art_sha256, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0
                  FROM deck_crop_art WHERE deck_id = ?
                 ORDER BY 1, 12, 2
                """.trimIndent(),
            ).use { s ->
                for (i in 1..4) s.setObject(i, deckId)
                s.executeQuery().use { r ->
                    buildMap {
                        while (r.next()) {
                            val place = PicturePlace(PicturePlace.Kind.valueOf(r.getString(1)), r.getString(2))
                            put(place, PictureRow(r.getString(3), r.getString(4)?.let { line(r) }))
                        }
                    }
                }
            }

    private fun line(r: ResultSet) =
        LinePrinting(
            cardName = r.getString(4),
            set = r.getString(5),
            number = r.getString(6),
            sourceText = r.getString(7),
            status = r.getString(8),
            resolvedSet = r.getString(9),
            resolvedNumber = r.getString(10),
            backFace = r.getString(11),
        )

    /** [picture] at [place], unless the place changed since it was read ([was]). */
    fun put(
        c: Connection,
        deckId: UUID,
        place: PicturePlace,
        was: String?,
        picture: StoredArt,
    ) {
        c.update(
            "INSERT INTO art_asset (content_sha256, byte_size) VALUES (?, ?) ON CONFLICT DO NOTHING",
            picture.sha256,
            picture.byteSize,
        )
        set(c, deckId, place, was, picture.sha256)
    }

    /** The picture at [place] becomes [sha] (null: none) where it is still [was]. */
    fun set(
        c: Connection,
        deckId: UUID,
        place: PicturePlace,
        was: String?,
        sha: String?,
    ): Int {
        val table = TABLES.getValue(place.kind)
        val byLine = place.kind == PicturePlace.Kind.ENTRY || place.kind == PicturePlace.Kind.TOKEN
        val at = if (byLine) "line_number = ?" else "face_name = ?"
        val key: Any = if (byLine) place.key.toInt() else place.key
        return when {
            byLine -> {
                c.update(
                    "UPDATE $table SET art_sha256 = ? WHERE deck_id = ? AND $at " +
                        "AND art_sha256 IS NOT DISTINCT FROM ?::char(64)",
                    sha,
                    deckId,
                    key,
                    was,
                )
            }

            sha == null -> {
                c.update("DELETE FROM $table WHERE deck_id = ? AND $at AND art_sha256 = ?", deckId, key, was)
            }

            was == null -> {
                c.update(
                    "INSERT INTO $table (deck_id, face_name, art_sha256) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
                    deckId,
                    key,
                    sha,
                )
            }

            else -> {
                c.update(
                    "UPDATE $table SET art_sha256 = ? WHERE deck_id = ? AND $at AND art_sha256 = ?",
                    sha,
                    deckId,
                    key,
                    was,
                )
            }
        }
    }

    /** What changed between two readings of a deck, kept as its backup; a place already kept keeps its first. */
    fun keepOld(
        c: Connection,
        deckId: UUID,
        before: Map<PicturePlace, PictureRow>,
        after: Map<PicturePlace, PictureRow>,
    ) {
        for ((place, now) in after) {
            val was = before[place]
            val sha = now.sha
            if (sha == null || (was?.sha == sha && was.line == now.line)) continue
            c.update(
                """
                INSERT INTO deck_picture_old (deck_id, place, key, old_sha256, new_sha256, old_line)
                VALUES (?, ?, ?, ?, ?, ?::jsonb) ON CONFLICT DO NOTHING
                """.trimIndent(),
                deckId,
                place.kind.name,
                place.key,
                was?.sha,
                sha,
                was?.line?.takeIf { it != now.line }?.let { Json.encodeToString(it) },
            )
        }
    }

    /** Every old picture back in its place, where the new one is still there; the backup is then empty. */
    fun putBack(c: Connection) {
        for (old in kept(c)) {
            if (set(c, old.deckId, old.place, old.new, old.old) == 0) continue
            old.line?.let { line(c, old.deckId, old.place.key.toInt(), it) }
        }
        c.update("DELETE FROM deck_picture_old")
    }

    private class Kept(
        val deckId: UUID,
        val place: PicturePlace,
        val old: String?,
        val new: String,
        val line: LinePrinting?,
    )

    private fun kept(c: Connection): List<Kept> =
        c.prepareStatement("SELECT deck_id, place, key, old_sha256, new_sha256, old_line FROM deck_picture_old").use {
            it.executeQuery().use { r ->
                buildList {
                    while (r.next()) {
                        add(
                            Kept(
                                r.getObject(1) as UUID,
                                PicturePlace(PicturePlace.Kind.valueOf(r.getString(2)), r.getString(3)),
                                r.getString(4),
                                r.getString(5),
                                r.getString(6)?.let { json -> Json.decodeFromString<LinePrinting>(json) },
                            ),
                        )
                    }
                }
            }
        }

    /** A line's old printing back, in the deck and in the working deck made from it. */
    private fun line(
        c: Connection,
        deckId: UUID,
        number: Int,
        was: LinePrinting,
    ) {
        c.update(
            """
            UPDATE working_deck_line w SET set_code = ?, collector_number = ?
              FROM deck_entry e, working_deck d
             WHERE e.deck_id = ? AND e.line_number = ? AND d.origin_deck_id = e.deck_id
               AND w.working_deck_id = d.working_deck_id AND lower(w.card_name) = lower(e.card_name)
               AND lower(w.set_code) = lower(e.set_code) AND w.collector_number = e.collector_number
            """.trimIndent(),
            was.set,
            was.number,
            deckId,
            number,
        )
        c.update(
            """
            UPDATE deck_entry SET set_code = ?, collector_number = ?, source_text = ?, resolution_status = ?,
                   resolved_set = ?, resolved_number = ?, back_face_name = ?
             WHERE deck_id = ? AND line_number = ?
            """.trimIndent(),
            was.set,
            was.number,
            was.sourceText,
            was.status,
            was.resolvedSet,
            was.resolvedNumber,
            was.backFace,
            deckId,
            number,
        )
    }

    /** The printing key or name a picture is filed under, lowercase. */
    fun nameKey(name: String): String = name.trim().lowercase(Locale.ROOT)

    private val TABLES =
        mapOf(
            PicturePlace.Kind.ENTRY to "deck_entry",
            PicturePlace.Kind.TOKEN to "deck_token",
            PicturePlace.Kind.FACE to "deck_face_art",
            PicturePlace.Kind.CROP to "deck_crop_art",
        )
}

/** One statement with its values in order; how many rows it changed. */
internal fun Connection.update(
    sql: String,
    vararg values: Any?,
): Int =
    prepareStatement(sql).use { s ->
        values.forEachIndexed { i, value -> s.setObject(i + 1, value) }
        s.executeUpdate()
    }
