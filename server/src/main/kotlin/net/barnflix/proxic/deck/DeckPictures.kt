package net.barnflix.proxic.deck

import kotlinx.serialization.Serializable
import net.barnflix.proxic.PlayerWords
import net.barnflix.proxic.cards.PictureCopy
import net.barnflix.proxic.inTransaction
import net.barnflix.proxic.warnCoded
import org.slf4j.LoggerFactory
import java.sql.Connection
import java.time.Instant
import java.util.Locale
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import javax.sql.DataSource

// Spec 0289 (Phase 13 P13-02a; Decision 141 Q5, Canvas 90) -- every Deck Depot
// deck's pictures replaced once by the picture copy's sharp ones: checked
// first (nothing changes), then one deck at a time at the lowest priority, a
// deck in a running game last, when its game has ended. The old pictures stay
// until the administrator deletes them or puts them back.

/** One deck in the report. */
@Serializable
data class DeckPictureLine(
    val name: String,
    val player: String,
    val pictures: Int,
    val replaced: Int,
    val notes: List<String>,
    val done: Boolean,
)

/** Admin's Deck Pictures panel. */
@Serializable
data class DeckPicturesView(
    /** The picture copy is on and complete: the job can run. */
    val ready: Boolean = false,
    /** NEW, CHECKED, WORKING, STOPPED or DONE. */
    val state: String = "NEW",
    val at: String? = null,
    /** How many decks Deck Depot has. */
    val depotDecks: Int = 0,
    val decks: List<DeckPictureLine> = emptyList(),
    val swapped: Int = 0,
    val now: String? = null,
    val waiting: List<String> = emptyList(),
    val problem: String? = null,
    /** The old pictures' bytes on disk; null when there are none to put back. */
    val oldBytes: Long? = null,
)

/** What the job is made with. */
class DeckPictureParts(
    val dataSource: DataSource,
    val store: ArtStore,
    val resolver: CardResolver,
    val copy: PictureCopy?,
    val turn: TurnedPicture?,
    /** The decks of the games running now. */
    val inPlay: () -> Set<UUID>,
)

class DeckPictures(
    private val parts: DeckPictureParts,
    /** The picture copy is complete. */
    private val ready: () -> Boolean,
    private val waitMillis: Long = WAIT_MILLIS,
) {
    private val log = LoggerFactory.getLogger(DeckPictures::class.java)
    private val dataSource = parts.dataSource
    private val records = DeckPictureRecords(dataSource)
    private val planner = DeckPicturePlanner(dataSource, parts.copy, parts.turn)
    private val replacing =
        DeckPictureReplace(dataSource, planner, DepotReprint(dataSource, parts.resolver, parts.copy), records)
    private val halt = AtomicBoolean(false)
    private val worker =
        Executors.newSingleThreadExecutor { run ->
            Thread(run, "proxic-deck-pictures").apply {
                isDaemon = true
                priority = Thread.MIN_PRIORITY
            }
        }

    @Volatile private var now: String? = null

    /** After a restart: a job that was working carries on. */
    fun resume() {
        if (records.state() == WORKING) worker.execute(::work)
    }

    fun close() {
        halt.set(true)
        worker.shutdownNow()
    }

    fun view(): DeckPicturesView {
        val view = records.view(ready())
        val playing = if (view.state == WORKING) records.names(parts.inPlay()) else emptyList()
        val old =
            records.oldPictures()?.sumOf { sha ->
                listOf(parts.store.originalPath(sha), parts.store.displayPath(sha)).sumOf { it.length() }
            }
        return view.copy(now = now, waiting = playing, oldBytes = old)
    }

    /** What each deck would get; nothing changes. False when it can't be asked now. */
    @Synchronized
    fun check(): Boolean {
        if (!ready() || records.state() !in listOf(null, CHECKED)) return false
        val found = records.depotDecks().associateWith { planner.plan(it, fetch = false) }
        records.checked(found)
        return true
    }

    /** Replace the pictures of the checked decks, or carry on after a stop. */
    @Synchronized
    fun start(): Boolean {
        if (!ready() || records.state() !in listOf(CHECKED, STOPPED)) return false
        halt.set(false)
        records.state(WORKING)
        worker.execute(::work)
        return true
    }

    /** Stop after the deck in hand. */
    @Synchronized
    fun stop(): Boolean {
        if (records.state() != WORKING) return false
        halt.set(true)
        records.state(STOPPED)
        return true
    }

    /** Every old picture and printing back; the decks can be checked again. */
    @Synchronized
    fun putBack(): Boolean {
        if (records.state() !in listOf(STOPPED, DONE) || now != null) return false
        dataSource.inTransaction { c ->
            DeckPictureRows.putBack(c)
            records.clear(c)
        }
        return true
    }

    /** The old pictures let go: the weekly clean-up takes the files no deck uses. */
    @Synchronized
    fun deleteOld(): Boolean {
        if (records.state() != DONE) return false
        dataSource.connection.use { it.update("DELETE FROM deck_picture_old") }
        return true
    }

    private fun work() {
        val failed = mutableSetOf<UUID>()
        while (true) {
            // Stopped with decks left: never "done", even if Carry On is pressed at once.
            if (halt.get()) return
            val left = records.left() - failed
            if (left.isEmpty()) break
            val playing = parts.inPlay()
            val next = left.firstOrNull { it !in playing }
            if (next == null) {
                // The last decks are being played; interrupted: the server is stopping.
                if (runCatching { TimeUnit.MILLISECONDS.sleep(waitMillis) }.isFailure) return
                continue
            }
            now = records.names(setOf(next)).firstOrNull()
            runCatching { replacing.replace(next) }.onFailure {
                failed += next
                log.warnCoded("DECK_PICTURES_FAILED", "deck {}: pictures not replaced: {}", next, it.toString())
            }
            now = null
        }
        finish(failed)
    }

    @Synchronized
    private fun finish(failed: Set<UUID>) {
        if (halt.get()) return
        if (failed.isEmpty()) {
            records.state(DONE)
        } else {
            val names = PlayerWords.andList(records.names(failed))
            records.state(STOPPED, "Not done yet: $names. Something went wrong, so nothing in it changed.")
        }
        log.info("deck pictures: finished, {} not done", failed.size)
    }

    companion object {
        const val CHECKED = "CHECKED"
        const val WORKING = "WORKING"
        const val STOPPED = "STOPPED"
        const val DONE = "DONE"
        private const val WAIT_MILLIS = 15_000L
    }
}

private class DeckPictureReplace(
    private val dataSource: DataSource,
    private val planner: DeckPicturePlanner,
    private val reprints: DepotReprint,
    private val records: DeckPictureRecords,
) {
    /** One deck: its changed printings with the engine's answer, then its pictures, with the old ones kept. */
    fun replace(deckId: UUID) {
        val plan = planner.plan(deckId, fetch = true)
        check(plan.changes.values.none { it == null }) { "a picture could not be fetched" }
        val swaps =
            plan.swaps.map { (was, into) ->
                val new = reprints.prepared(was.cardName, into.set.uppercase(Locale.ROOT), into.number)
                check(new.problems.isEmpty()) { new.problems.joinToString() }
                Reprint(deckId, was, into.set.uppercase(Locale.ROOT), into.number) to new
            }
        dataSource.inTransaction { c ->
            c.prepareStatement("SELECT 1 FROM imported_deck WHERE deck_id = ? FOR UPDATE").use {
                it.setObject(1, deckId)
                it.executeQuery().close()
            }
            val before = DeckPictureRows.read(c, deckId)
            check(before == plan.rows) { "the deck changed meanwhile" }
            for ((place, picture) in plan.changes) {
                DeckPictureRows.put(c, deckId, place, before[place]?.sha, picture!!)
            }
            for ((pick, new) in swaps) DeckReprint.write(c, pick, new)
            DeckPictureRows.keepOld(c, deckId, before, DeckPictureRows.read(c, deckId))
            records.done(c, deckId, plan)
        }
    }
}

/** The job's own rows (deck_picture_job, deck_picture_deck). */
internal class DeckPictureRecords(
    private val dataSource: DataSource,
) {
    fun state(): String? = dataSource.query("SELECT state FROM deck_picture_job") { it.getString(1) }.firstOrNull()

    fun state(
        state: String,
        problem: String? = null,
    ) {
        dataSource.connection.use {
            it.update("UPDATE deck_picture_job SET state = ?, at = now(), problem = ?", state, problem)
        }
    }

    fun depotDecks(): List<UUID> =
        dataSource.query("SELECT deck_id FROM imported_deck ORDER BY imported_at, deck_id") { it.getObject(1) as UUID }

    /** The decks still to do, in the report's order. */
    fun left(): List<UUID> =
        dataSource.query(
            "SELECT p.deck_id FROM deck_picture_deck p JOIN imported_deck d USING (deck_id) " +
                "WHERE p.done_at IS NULL ORDER BY d.imported_at, d.deck_id",
        ) { it.getObject(1) as UUID }

    fun names(decks: Set<UUID>): List<String> =
        dataSource
            .query(
                "SELECT d.deck_id, d.display_name FROM deck_picture_deck p JOIN imported_deck d USING (deck_id) " +
                    "WHERE p.done_at IS NULL ORDER BY d.display_name",
            ) { it.getObject(1) as UUID to it.getString(2) }
            .filter { it.first in decks }
            .map { it.second }

    fun checked(found: Map<UUID, DeckPicturePlan>) {
        dataSource.inTransaction { c ->
            clear(c)
            c.update("INSERT INTO deck_picture_job (id, state, at) VALUES (1, 'CHECKED', now())")
            for ((deckId, plan) in found) {
                c.update(
                    "INSERT INTO deck_picture_deck (deck_id, pictures, replaced, swapped, notes) " +
                        "VALUES (?, ?, ?, ?, ?)",
                    deckId,
                    plan.pictures,
                    plan.replaced,
                    plan.swaps.size,
                    c.createArrayOf("text", plan.notes(done = false).toTypedArray()),
                )
            }
        }
    }

    fun done(
        c: Connection,
        deckId: UUID,
        plan: DeckPicturePlan,
    ) {
        c.update(
            "UPDATE deck_picture_deck SET pictures = ?, replaced = ?, swapped = ?, notes = ?, done_at = now() " +
                "WHERE deck_id = ?",
            plan.pictures,
            plan.replaced,
            plan.swaps.size,
            c.createArrayOf("text", plan.notes(done = true).toTypedArray()),
            deckId,
        )
    }

    fun clear(c: Connection) {
        c.update("DELETE FROM deck_picture_deck")
        c.update("DELETE FROM deck_picture_job")
    }

    /** The old pictures nothing else uses; null when there is no backup. */
    fun oldPictures(): Set<String>? {
        if (dataSource.query("SELECT 1 FROM deck_picture_old LIMIT 1") { it.getInt(1) }.isEmpty()) return null
        return dataSource
            .query(
                """
                SELECT DISTINCT o.old_sha256 FROM deck_picture_old o WHERE o.old_sha256 IS NOT NULL
                   AND NOT EXISTS (SELECT 1 FROM card_picture p WHERE o.old_sha256 IN (p.full_sha256, p.crop_sha256))
                   AND NOT EXISTS (SELECT 1 FROM deck_entry e WHERE e.art_sha256 = o.old_sha256)
                   AND NOT EXISTS (SELECT 1 FROM deck_token t WHERE t.art_sha256 = o.old_sha256)
                   AND NOT EXISTS (SELECT 1 FROM deck_face_art f WHERE f.art_sha256 = o.old_sha256)
                   AND NOT EXISTS (SELECT 1 FROM deck_crop_art k WHERE k.art_sha256 = o.old_sha256)
                """.trimIndent(),
            ) { it.getString(1) }
            .toSet()
    }

    fun view(ready: Boolean): DeckPicturesView {
        val decks =
            dataSource.query(
                """
                SELECT d.display_name, u.display_name, p.pictures, p.replaced, p.notes, p.done_at IS NOT NULL
                  FROM deck_picture_deck p JOIN imported_deck d USING (deck_id)
                  JOIN app_user u ON u.user_id = d.owner_user_id ORDER BY d.imported_at, d.deck_id
                """.trimIndent(),
            ) { r ->
                val notes = (r.getArray(5).array as Array<*>).map { it as String }
                DeckPictureLine(r.getString(1), r.getString(2), r.getInt(3), r.getInt(4), notes, r.getBoolean(6))
            }
        val view =
            DeckPicturesView(
                ready = ready,
                depotDecks = dataSource.query("SELECT count(*) FROM imported_deck") { it.getInt(1) }.single(),
                decks = decks,
                swapped =
                    dataSource
                        .query(
                            "SELECT coalesce(sum(swapped), 0) FROM deck_picture_deck",
                        ) { it.getInt(1) }
                        .single(),
            )
        val job =
            dataSource
                .query("SELECT state, at, problem FROM deck_picture_job") {
                    Triple(it.getString(1), it.getTimestamp(2).toInstant(), it.getString(3))
                }.firstOrNull() ?: return view
        val at: Instant = job.second
        return view.copy(state = job.first, at = at.toString(), problem = job.third)
    }
}

private fun <T> DataSource.query(
    sql: String,
    row: (java.sql.ResultSet) -> T,
): List<T> =
    connection.use { c ->
        c.prepareStatement(sql).use { s ->
            s.executeQuery().use { r -> buildList { while (r.next()) add(row(r)) } }
        }
    }
