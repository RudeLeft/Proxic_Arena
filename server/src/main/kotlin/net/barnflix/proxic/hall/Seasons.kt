package net.barnflix.proxic.hall

import java.time.Instant
import java.time.YearMonth
import java.time.ZoneId
import java.time.temporal.ChronoUnit
import java.util.UUID

// Seasons — spec 0018 H3; spec 0142 (owner 2026-12-03): two months.
//
// A season is a calendar month by the server's clock, up to November 2026;
// from December 2026 it is two calendar months (Dec-Jan, Feb-Mar, Apr-May,
// Jun-Jul, Aug-Sep, Oct-Nov). Everyone starts it at 1000; its trophies are
// its standings when it ends. Seasons are numbered from the first season
// with a finished game, so the games played before the page existed make
// Season 1, and the numbering runs on across the change. A season is named
// by its first month (a YearMonth), as it was when every season was one.

class Seasons(
    private val games: List<HallGame>,
    private val zone: ZoneId,
) {
    /** The season [at] falls in: its first month. */
    fun seasonOf(at: Instant): YearMonth = startOf(YearMonth.from(at.atZone(zone)))

    private val first: YearMonth? = games.firstOrNull()?.let { seasonOf(it.endedAt) }

    /** Season 1 is the first season with a finished game. */
    fun number(season: YearMonth): Int = first?.let { (ordinal(season) - ordinal(it) + 1).toInt() } ?: 1

    /** The seasons before [current] that had a game, oldest first. */
    fun pastSeasons(current: YearMonth): List<YearMonth> {
        val seasons = games.map { seasonOf(it.endedAt) }.distinct()
        return seasons.filter { it < current }
    }

    /** When [season] ends: the first moment of the month after its last. */
    fun endsAt(season: YearMonth): Instant =
        lastMonth(season)
            .plusMonths(1)
            .atDay(1)
            .atStartOfDay(zone)
            .toInstant()

    /**
     * The season's games that ended by [until]. Spec 0142: by the season's
     * first and last moments, not each game's month (a request reads this, so
     * it stays one comparison per game: HallMeasure).
     */
    fun gamesIn(
        season: YearMonth,
        until: Instant = Instant.MAX,
    ): List<HallGame> {
        val from = season.atDay(1).atStartOfDay(zone).toInstant()
        val to = endsAt(season)
        return games.filter { !it.endedAt.isBefore(from) && it.endedAt.isBefore(to) && !it.endedAt.isAfter(until) }
    }

    fun table(
        season: YearMonth,
        until: Instant = Instant.MAX,
    ): RatingTable = RatingTable.of(gamesIn(season, until))

    companion object {
        /** Games in a season before a player is ranked. */
        const val RANKED = 5

        /**
         * Spec 0142 -- the first two-month season begins with this month
         * (December 2026 + January 2027). Every month before it is a
         * one-month season, exactly as before, so Past seasons and the
         * badges earned in them do not change.
         */
        val TWO_MONTHS_FROM: YearMonth = YearMonth.of(2026, 12)

        /** Spec 0142 -- a season's length in months from [TWO_MONTHS_FROM] on. */
        const val MONTHS = 2

        /** The first month of the season [month] is in. */
        fun startOf(month: YearMonth): YearMonth {
            if (month < TWO_MONTHS_FROM) return month
            val since = ChronoUnit.MONTHS.between(TWO_MONTHS_FROM, month)
            return TWO_MONTHS_FROM.plusMonths(since - since % MONTHS)
        }

        /** The last month of the season that begins with [season]. */
        fun lastMonth(season: YearMonth): YearMonth =
            if (season < TWO_MONTHS_FROM) season else season.plusMonths(MONTHS - 1L)

        /**
         * The season as words for the page: "2026-11" (one month) or
         * "2026-12/2027-01" (two), as "Most wins in a season" carries it.
         */
        fun label(season: YearMonth): String =
            lastMonth(season).let { last -> if (last == season) "$season" else "$season/$last" }

        /** Seasons counted from [TWO_MONTHS_FROM]: negative before it, one per month; then one per two months. */
        private fun ordinal(season: YearMonth): Long =
            if (season < TWO_MONTHS_FROM) {
                -ChronoUnit.MONTHS.between(season, TWO_MONTHS_FROM)
            } else {
                ChronoUnit.MONTHS.between(TWO_MONTHS_FROM, season) / MONTHS
            }
    }
}

/** A season's four places: 1st to 3rd, and Last place (the lowest-ranked player not in the top three). */
data class Places(
    val podium: List<RatingLine>,
    val last: RatingLine?,
) {
    companion object {
        fun of(
            table: RatingTable,
            counted: (UUID) -> Boolean,
        ): Places {
            val ranked = table.ranked(Seasons.RANKED, counted)
            return Places(ranked.take(3), if (ranked.size >= 4) ranked.last() else null)
        }
    }
}
