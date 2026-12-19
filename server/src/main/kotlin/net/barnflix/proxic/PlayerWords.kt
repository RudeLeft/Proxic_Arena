package net.barnflix.proxic

import java.util.Locale
import kotlin.math.ceil
import kotlin.math.roundToLong

/**
 * Spec 0114 -- the server's sentences as a player reads them
 * (docs/architecture/PLAYER_WORDS.md): every count in our own words is
 * a digit (spec 0232, Phase 12 Decision 102 S1 A); no "(s)", no code words,
 * no dashes, never the engine's name. The page's twin is
 * `frontend/src/words.ts`; the worker's is `PlainWords`.
 *
 * Every sentence a page shows word for word (an error's `detail`, a
 * refusal, an email line) that holds a count or a wait uses these, so no
 * route keeps its own number table.
 */
object PlayerWords {
    private const val SECONDS_PER_MINUTE = 60
    private const val MINUTES_PER_HOUR = 60
    private const val A_FEW_SECONDS = 30
    private const val ABOUT_A_MINUTE = 90
    private const val BYTES_PER_MB = 1024.0 * 1024.0

    /** "one" for one thing, else digits ("2", "11", "1,000"; spec 0232). */
    fun number(n: Long): String = if (n == 1L) "one" else String.format(Locale.ROOT, "%,d", n)

    fun number(n: Int): String = number(n.toLong())

    /** "one card", "2 cards", "12 cards". */
    fun count(
        n: Int,
        noun: String,
        many: String = noun + "s",
    ): String = "${number(n)} ${if (n == 1) noun else many}"

    /** First letter up, to begin a sentence: "Cards". */
    fun capital(text: String): String = text.replaceFirstChar { it.titlecase(Locale.ROOT) }

    /**
     * How long a wait is, for "Try again in ...": "a few seconds", "a
     * minute", "about 15 minutes", "about an hour". Never "900 seconds"
     * and never "1 seconds".
     */
    fun waitWords(seconds: Long): String {
        if (seconds <= A_FEW_SECONDS) return "a few seconds"
        if (seconds <= ABOUT_A_MINUTE) return "a minute"
        val minutes = (seconds.toDouble() / SECONDS_PER_MINUTE).roundToLong()
        if (minutes < MINUTES_PER_HOUR) return "about ${number(minutes)} minutes"
        val hours = (minutes.toDouble() / MINUTES_PER_HOUR).roundToLong()
        return if (hours == 1L) "about an hour" else "about ${number(hours)} hours"
    }

    /** A size in whole megabytes, rounded up so a file one byte over its limit never reads as the limit. */
    fun megabytes(bytes: Long): String = "${ceil(bytes / BYTES_PER_MB).toLong()} MB"

    private val PICTURE_EXTENSIONS = setOf("png", "jpg", "jpeg", "webp", "avif", "gif", "svg", "ico")

    /**
     * The words for a missing `/assets/` file (owner 2026-11-29): a picture
     * is "no longer available"; a script, stylesheet or font is a page left
     * open across an update, and reloading fetches the new build's names.
     */
    fun missingAsset(path: String): String =
        if (path.substringAfterLast('/').substringAfterLast('.', "").lowercase() in PICTURE_EXTENSIONS) {
            ErrorWords.NO_PICTURE
        } else {
            "That file is no longer available. Reload the page."
        }

    /** Spec 0244 -- "Pat, Ash and Bree": a list always ends with "and". */
    fun andList(names: List<String>): String =
        if (names.size < 2) names.joinToString() else "${names.dropLast(1).joinToString(", ")} and ${names.last()}"
}
