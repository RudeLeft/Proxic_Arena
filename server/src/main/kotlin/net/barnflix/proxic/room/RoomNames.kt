package net.barnflix.proxic.room

// What a room may be named.

/** Optional room names — PHASE_07 Amendment 9. */
object RoomNames {
    /**
     * Spec 0259 item 7 (owner 2026-12-21, Decision 125): the most letters that
     * stay on one line in the Lobby's Players box, measured with the widest
     * letter (W) at 1920 x 1080 in Chrome, Edge and Firefox: 17 in all three,
     * set by the narrowest row, a room member's as a third player sees it with
     * its button beside it (22 in a member's own row; was Amendment 9's 40,
     * which ran out of the box). A room already open
     * keeps its name; the limit holds for a new one.
     */
    const val MAX_LENGTH = 17

    /**
     * A name the host typed, cleaned; null for "no name" (blank).
     * Throws nothing: [valid] says whether a non-blank name can be one.
     */
    fun typed(raw: String?): String? = raw?.trim()?.takeIf { it.isNotEmpty() }

    /** One line, 1 to [MAX_LENGTH] characters, once trimmed. */
    fun valid(name: String): Boolean = name.length <= MAX_LENGTH && name.none { it.isISOControl() }
}
