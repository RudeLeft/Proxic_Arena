package net.barnflix.proxic.match.live

// Each seat's play log.

/** Spec 0064 — how many play log lines are kept per seat for a match. */
const val PLAY_LOG_KEPT = 2_000

/**
 * Spec 0064 — each seat's play log for the match, as the worker wrote it
 * for that seat (its `playLog` lines, each round's in that round's
 * snapshot). Kept so a refresh or a reconnect gets the whole log back: the
 * worker sends each line once. Per seat, and only ever sent to that seat's
 * own user (HID-001): never re-written or merged across seats. Bounded;
 * the oldest lines go first.
 */
class SeatPlayLogs {
    private val bySeat =
        java.util.concurrent.ConcurrentHashMap<Int, ArrayDeque<kotlinx.serialization.json.JsonElement>>()

    fun keep(
        seat: Int,
        state: kotlinx.serialization.json.JsonObject,
    ) {
        val lines = state["playLog"] as? kotlinx.serialization.json.JsonArray ?: return
        val kept = bySeat.computeIfAbsent(seat) { ArrayDeque() }
        synchronized(kept) {
            kept.addAll(lines)
            while (kept.size > PLAY_LOG_KEPT) kept.removeFirst()
        }
    }

    /** This seat's play log so far, oldest first. */
    fun of(seat: Int): kotlinx.serialization.json.JsonArray {
        val kept = bySeat[seat] ?: return kotlinx.serialization.json.JsonArray(emptyList())
        return synchronized(kept) { kotlinx.serialization.json.JsonArray(kept.toList()) }
    }

    companion object {
        /**
         * [log] with a card's `id` kept only where [board] (the snapshot it
         * is sent with) carries that card id. The name is history; the id is
         * a live handle, and a card named while it was public may be in a
         * hand now (the worker's PlayLog.keepShownIds, the same rule, for the
         * round's own lines). A reference check: no visibility is decided here.
         */
        fun shownOnly(
            log: kotlinx.serialization.json.JsonArray,
            board: kotlinx.serialization.json.JsonObject,
        ): kotlinx.serialization.json.JsonArray {
            val shown = mutableSetOf<String>()
            collectIds(kotlinx.serialization.json.JsonObject(board - "playLog"), shown)
            return kotlinx.serialization.json.JsonArray(log.map { line -> withoutHiddenIds(line, shown) })
        }

        private fun withoutHiddenIds(
            line: kotlinx.serialization.json.JsonElement,
            shown: Set<String>,
        ): kotlinx.serialization.json.JsonElement {
            val row = line as? kotlinx.serialization.json.JsonObject ?: return line
            val parts = row["parts"] as? kotlinx.serialization.json.JsonArray ?: return line
            val kept =
                parts.map { part ->
                    val card = part as? kotlinx.serialization.json.JsonObject
                    val id = (card?.get("id") as? kotlinx.serialization.json.JsonPrimitive)?.content
                    val hidden = card != null && id != null && id !in shown
                    if (hidden) kotlinx.serialization.json.JsonObject(card!! - "id") else part
                }
            return kotlinx.serialization.json.JsonObject(row + ("parts" to kotlinx.serialization.json.JsonArray(kept)))
        }

        /** Where a snapshot names a card by id: a card's own `id`, a stack entry's `source`. */
        private val ID_KEYS = setOf("id", "source")

        private fun collectIds(
            node: kotlinx.serialization.json.JsonElement,
            out: MutableSet<String>,
        ) {
            when (node) {
                is kotlinx.serialization.json.JsonArray -> {
                    node.forEach { collectIds(it, out) }
                }

                is kotlinx.serialization.json.JsonObject -> {
                    node.forEach { (key, value) ->
                        val text = (value as? kotlinx.serialization.json.JsonPrimitive)?.content ?: ""
                        if (key in ID_KEYS && text.startsWith("card:")) out += text
                        collectIds(value, out)
                    }
                }

                else -> {
                    Unit
                }
            }
        }
    }
}
