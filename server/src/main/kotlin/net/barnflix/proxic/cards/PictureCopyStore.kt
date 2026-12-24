package net.barnflix.proxic.cards

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import net.barnflix.proxic.inTransaction
import java.sql.Connection
import java.sql.ResultSet
import java.sql.Timestamp
import java.time.Instant
import java.util.UUID
import javax.sql.DataSource

// Spec 0269 (P13-02) -- the picture copy in PostgreSQL (V053__picture_copy.sql):
// which printings of the live card list still need their pictures, what was
// copied (card_picture, its files in the picture store with an art_asset row
// each), and the copy's own state (picture_copy_state).

/** One face to copy: Scryfall's PNG and art crop addresses. */
data class FaceSource(
    val face: Int,
    val png: String,
    val crop: String?,
)

/** A printing whose pictures are to be copied. */
data class PictureWork(
    val printingId: UUID,
    /** The front's PNG address with its date: what a copy is recorded against. */
    val source: String,
    val faces: List<FaceSource>,
    /** The copy held an older picture of it (Scryfall replaced it). */
    val replacing: Boolean,
)

/** One face made and placed in the picture store. */
data class StoredFace(
    val face: Int,
    val fullSha: String,
    val cropSha: String?,
    val fullBytes: Long,
    val tableBytes: Long,
    val cropBytes: Long,
)

/** A copied face: its close-up (and table picture) and art crop, by their store addresses. */
data class CopiedFace(
    val fullSha: String,
    val cropSha: String?,
)

/** The counts the Admin page shows. */
data class PictureCounts(
    /** Printings of the live list with a picture: the copy's whole. */
    val total: Int,
    /** Of those, copied with their current picture. */
    val done: Int,
    val usedBytes: Long,
    /** Printings Scryfall gives no picture (none, "missing" or "placeholder"). */
    val noPicture: Int,
    /** Of those, Art Series cards. */
    val noPictureArtSeries: Int,
)

/** picture_copy_state's one row. */
data class PictureCopyRecord(
    val stoppedBy: String? = null,
    val stoppedAt: Instant? = null,
    val freeAtStop: Long? = null,
    val fillDoneAt: Instant? = null,
    val topUpListDate: String? = null,
    val topUpAt: Instant? = null,
    val topUpNew: Int? = null,
    val topUpReplaced: Int? = null,
)

class PictureCopyStore(
    private val dataSource: DataSource,
) {
    /** The next [limit] printings to copy after [after] (by id), from the live list. */
    fun work(
        after: UUID?,
        limit: Int,
    ): List<PictureWork> =
        dataSource.connection.use { c ->
            c.prepareStatement("$WORK AND p.id > ?::uuid ORDER BY p.id LIMIT ?").use { s ->
                s.setObject(1, after ?: UUID(0, 0))
                s.setInt(2, limit)
                s.executeQuery().use { r -> buildList { while (r.next()) add(workOf(r)) } }
            }
        }

    /** How many printings are still to copy. */
    fun remaining(): Int =
        dataSource.connection.use { c ->
            c.prepareStatement("SELECT count(*) FROM ($WORK) w").use { s ->
                s.executeQuery().use { r -> r.next().let { r.getInt(1) } }
            }
        }

    /**
     * A printing of the live list: its work (null when it has no picture),
     * or [NotInList] when the list does not have it.
     */
    fun printing(id: UUID): Lookup =
        dataSource.connection.use { c ->
            c
                .prepareStatement(
                    """
                    SELECT p.id, p.image_png, p.image_art_crop, p.card_faces::text, c.source, ($HAS_PICTURE) AS has
                      FROM card_printing p JOIN card_list_state s ON s.live_slot = p.slot
                      LEFT JOIN card_picture c ON c.printing_id = p.id AND c.face = 0
                     WHERE p.id = ?
                    """.trimIndent(),
                ).use { s ->
                    s.setObject(1, id)
                    s.executeQuery().use { r ->
                        when {
                            !r.next() -> NotInList
                            !r.getBoolean("has") -> NoPicture
                            else -> ToCopy(workOf(r))
                        }
                    }
                }
        }

    sealed interface Lookup

    data object NotInList : Lookup

    data object NoPicture : Lookup

    data class ToCopy(
        val work: PictureWork,
    ) : Lookup

    /** A face the copy holds, whatever picture date it was made from. */
    fun copied(
        printingId: UUID,
        face: Int,
    ): CopiedFace? =
        dataSource.connection.use { c ->
            c
                .prepareStatement(
                    "SELECT full_sha256, crop_sha256 FROM card_picture WHERE printing_id = ? AND face = ?",
                ).use { s ->
                    s.setObject(1, printingId)
                    s.setInt(2, face)
                    s.executeQuery().use { r -> if (r.next()) CopiedFace(r.getString(1), r.getString(2)) else null }
                }
        }

    /**
     * The printings, by set and number, of the live list that have a picture
     * (English first): Deck Depot's lines without a picture of their own.
     */
    fun printingsAt(places: Set<Pair<String, String>>): Map<Pair<String, String>, PrintingPicture> {
        if (places.isEmpty()) return emptyMap()
        return dataSource.connection.use { c ->
            c
                .prepareStatement(
                    """
                    SELECT DISTINCT ON (p.set_code, p.collector_number)
                           p.set_code, p.collector_number, p.id, c.full_sha256
                      FROM card_printing p JOIN card_list_state s ON s.live_slot = p.slot
                      LEFT JOIN card_picture c ON c.printing_id = p.id AND c.face = 0 AND c.source = p.image_png
                     WHERE ($HAS_PICTURE) AND (p.set_code, p.collector_number) IN
                           (SELECT * FROM unnest(?::text[], ?::text[]))
                     ORDER BY p.set_code, p.collector_number, (p.lang = 'en') DESC, p.id
                    """.trimIndent(),
                ).use { s ->
                    val list = places.toList()
                    s.setArray(1, c.createArrayOf("text", list.map { it.first.lowercase() }.toTypedArray()))
                    s.setArray(2, c.createArrayOf("text", list.map { it.second }.toTypedArray()))
                    s.executeQuery().use { r ->
                        buildMap {
                            while (r.next()) {
                                put(
                                    r.getString(1) to r.getString(2),
                                    PrintingPicture(r.getObject(3) as UUID, r.getString(4)),
                                )
                            }
                        }
                    }
                }
        }
    }

    /** A printing the list knows by set and number: its id, and its copied close-up when there is one. */
    data class PrintingPicture(
        val printingId: UUID,
        val fullSha: String?,
    )

    /**
     * Records a printing's copied faces, in one step: an `art_asset` row per
     * picture (so the weekly clean-up knows them, and a deck can share them)
     * and a `card_picture` row per face; faces it no longer has go.
     */
    fun save(
        work: PictureWork,
        faces: List<StoredFace>,
        by: String,
        at: Instant,
    ) = dataSource.inTransaction { c ->
        for (face in faces) {
            asset(c, face.fullSha, face.fullBytes)
            face.cropSha?.let { asset(c, it, face.cropBytes) }
            c
                .prepareStatement(
                    """
                    INSERT INTO card_picture (printing_id, face, full_sha256, crop_sha256, source, byte_size,
                                              copied_at, copied_by)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT (printing_id, face) DO UPDATE SET full_sha256 = excluded.full_sha256,
                        crop_sha256 = excluded.crop_sha256, source = excluded.source,
                        byte_size = excluded.byte_size, copied_at = excluded.copied_at,
                        copied_by = excluded.copied_by
                    """.trimIndent(),
                ).use { s ->
                    s.setObject(1, work.printingId)
                    s.setInt(2, face.face)
                    s.setString(3, face.fullSha)
                    s.setString(4, face.cropSha)
                    s.setString(5, work.source)
                    s.setLong(6, face.fullBytes + face.tableBytes + face.cropBytes)
                    s.setTimestamp(7, Timestamp.from(at))
                    s.setString(8, by)
                    s.executeUpdate()
                }
        }
        c.prepareStatement("DELETE FROM card_picture WHERE printing_id = ? AND face >= ?").use { s ->
            s.setObject(1, work.printingId)
            s.setInt(2, faces.size)
            s.executeUpdate()
        }
    }

    /** The Admin page's counts. */
    fun counts(): PictureCounts =
        dataSource.connection.use { c ->
            c
                .prepareStatement(
                    """
                    SELECT count(*) FILTER (WHERE $HAS_PICTURE),
                           count(*) FILTER (WHERE ($HAS_PICTURE) AND c.source = p.image_png),
                           count(*) FILTER (WHERE NOT ($HAS_PICTURE)),
                           count(*) FILTER (WHERE NOT ($HAS_PICTURE) AND p.content_kind = 'art'),
                           (SELECT coalesce(sum(byte_size), 0) FROM card_picture)
                      FROM card_printing p JOIN card_list_state s ON s.live_slot = p.slot
                      LEFT JOIN card_picture c ON c.printing_id = p.id AND c.face = 0
                    """.trimIndent(),
                ).use { s ->
                    s.executeQuery().use { r ->
                        r.next()
                        PictureCounts(r.getInt(1), r.getInt(2), r.getLong(5), r.getInt(3), r.getInt(4))
                    }
                }
        }

    /** Printings copied because someone opened them first, since [since]. */
    fun copiedOnLook(since: Instant): Int =
        dataSource.connection.use { c ->
            c
                .prepareStatement(
                    "SELECT count(DISTINCT printing_id) FROM card_picture WHERE copied_by = 'LOOK' AND copied_at >= ?",
                ).use { s ->
                    s.setTimestamp(1, Timestamp.from(since))
                    s.executeQuery().use { r -> r.next().let { r.getInt(1) } }
                }
        }

    /** Scryfall's date for the live card list; null before the first. */
    fun listDate(): String? =
        dataSource.connection.use { c ->
            c.prepareStatement("SELECT scryfall_date FROM card_list_state WHERE id = 1").use { s ->
                s.executeQuery().use { r -> if (r.next()) r.getString(1) else null }
            }
        }

    val record = PictureCopyState(dataSource)

    private fun asset(
        c: Connection,
        sha: String,
        bytes: Long,
    ) {
        c
            .prepareStatement(
                """
                INSERT INTO art_asset (content_sha256, byte_size) VALUES (?, ?)
                ON CONFLICT (content_sha256) DO UPDATE SET unused_since = NULL
                """.trimIndent(),
            ).use { s ->
                s.setString(1, sha)
                s.setLong(2, bytes)
                s.executeUpdate()
            }
    }

    companion object {
        /** A printing has a picture: Scryfall gives one, and not "missing" or "placeholder" (Decision 141). */
        const val HAS_PICTURE =
            "p.image_png IS NOT NULL AND coalesce(p.image_status, '') NOT IN ('missing', 'placeholder')"

        private val WORK =
            """
            SELECT p.id, p.image_png, p.image_art_crop, p.card_faces::text, c.source
              FROM card_printing p JOIN card_list_state s ON s.live_slot = p.slot
              LEFT JOIN card_picture c ON c.printing_id = p.id AND c.face = 0
             WHERE ($HAS_PICTURE) AND (c.source IS NULL OR c.source <> p.image_png)
            """.trimIndent()

        private fun workOf(r: ResultSet): PictureWork {
            val png = r.getString("image_png")
            return PictureWork(
                printingId = r.getObject("id") as UUID,
                source = png,
                faces = facesOf(png, r.getString("image_art_crop"), r.getString("card_faces")),
                replacing = r.getString("source") != null,
            )
        }

        /**
         * Each face with its own picture: a two-faced card whose faces carry
         * their own PNGs has one per face; any other has one, the card's.
         */
        internal fun facesOf(
            png: String,
            crop: String?,
            cardFaces: String,
        ): List<FaceSource> {
            val faces =
                (Json.parseToJsonElement(cardFaces) as? JsonArray)
                    ?.mapNotNull { (it as? JsonObject)?.get("image_uris") as? JsonObject }
                    .orEmpty()

            fun JsonObject.text(key: String) = (this[key] as? JsonPrimitive)?.content
            val own = faces.mapNotNull { uris -> uris.text("png")?.let { it to uris.text("art_crop") } }
            return if (own.size >= 2) {
                own.mapIndexed { i, (facePng, faceCrop) -> FaceSource(i, facePng, faceCrop) }
            } else {
                listOf(FaceSource(0, png, crop))
            }
        }
    }
}

/** picture_copy_state: whether the copy is stopped and why, the first fill, the last top-up. */
class PictureCopyState(
    private val dataSource: DataSource,
) {
    fun read(): PictureCopyRecord =
        dataSource.connection.use { c ->
            c.prepareStatement("SELECT * FROM picture_copy_state WHERE id = 1").use { s ->
                s.executeQuery().use { r ->
                    r.next()

                    fun at(column: String) = r.getTimestamp(column)?.toInstant()

                    fun int(column: String) = (r.getObject(column) as? Number)?.toInt()
                    PictureCopyRecord(
                        stoppedBy = r.getString("stopped_by"),
                        stoppedAt = at("stopped_at"),
                        freeAtStop = (r.getObject("free_at_stop") as? Number)?.toLong(),
                        fillDoneAt = at("fill_done_at"),
                        topUpListDate = r.getString("topup_list_date"),
                        topUpAt = at("topup_at"),
                        topUpNew = int("topup_new"),
                        topUpReplaced = int("topup_replaced"),
                    )
                }
            }
        }

    /** Stopped by [by] (ADMIN or DISK_FLOOR) at [at]; [free] the free bytes on the floor. */
    fun stopped(
        by: String,
        at: Instant,
        free: Long?,
    ) = update("stopped_by = ?, stopped_at = ?, free_at_stop = ?") {
        it.setString(1, by)
        it.setTimestamp(2, Timestamp.from(at))
        it.setObject(3, free)
    }

    fun resumed() = update("stopped_by = NULL, stopped_at = NULL, free_at_stop = NULL") {}

    fun fillDone(at: Instant) =
        update("fill_done_at = COALESCE(fill_done_at, ?)") { it.setTimestamp(1, Timestamp.from(at)) }

    /** A top-up after the list of [listDate]: its counts add to an earlier part-run after the same list. */
    fun toppedUp(
        listDate: String?,
        at: Instant,
        new: Int,
        replaced: Int,
    ) = update(
        """
        topup_new = CASE WHEN topup_list_date IS NOT DISTINCT FROM ? THEN coalesce(topup_new, 0) + ? ELSE ? END,
        topup_replaced = CASE WHEN topup_list_date IS NOT DISTINCT FROM ? THEN coalesce(topup_replaced, 0) + ? ELSE ? END,
        topup_list_date = ?, topup_at = ?
        """.trimIndent(),
    ) {
        it.setString(1, listDate)
        it.setInt(2, new)
        it.setInt(3, new)
        it.setString(4, listDate)
        it.setInt(5, replaced)
        it.setInt(6, replaced)
        it.setString(7, listDate)
        it.setTimestamp(8, Timestamp.from(at))
    }

    private fun update(
        set: String,
        bind: (java.sql.PreparedStatement) -> Unit,
    ) {
        dataSource.connection.use { c ->
            c.prepareStatement("UPDATE picture_copy_state SET $set WHERE id = 1").use {
                bind(it)
                it.executeUpdate()
            }
        }
    }
}
