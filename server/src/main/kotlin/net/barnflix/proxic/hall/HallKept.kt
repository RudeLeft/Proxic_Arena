package net.barnflix.proxic.hall

import java.time.Duration
import java.time.Instant
import java.time.YearMonth
import java.time.ZoneId
import java.util.UUID
import java.util.concurrent.atomic.AtomicReference

// What is worked out for the Hall is kept with the Hall's cached generation.
//
// Everything worked out from the finished games alone -- the one walk (the
// tables, every badge and record), the Belt, the badge wall, the records and
// the rivalries -- is worked out once and kept with the Hall it came from, for
// the stretch of time in which none of it can change: until the season ends,
// the Belt holder's defend-by date passes, or an open reign gains a day (the
// "Longest Belt reign" record counts whole days). The Hall is read again at
// each game end (HallCache), so this is worked out by the first view after a
// game end, never per request: a request puts the views together, and works out
// the season's table of a day ago for the leaderboard's marks.

/** The part of the Hall worked out from the finished games, valid from [holds]' first moment until its second. */
class Walked(
    val holds: Pair<Instant, Instant>,
    /** How many of the Hall's games it counts (those finished when it was worked out). */
    val count: Int,
    val belt: BeltState,
    val walk: HallWalk,
    val highlights: Highlights,
    counted: (UUID) -> Boolean,
) {
    val records: List<RecordView> =
        highlights.records(counted).map {
            RecordView(
                it.key,
                it.label,
                it.userId.toString(),
                it.value,
                it.detail,
                it.at?.toString(),
                it.from?.toString(),
                it.commander,
            )
        }
    val wall: List<BadgeWallView> = wallView(highlights, counted)
    val rivalries: List<Rivalry> = highlights.rivalries(counted)
}

class HallKept(
    /** Oldest first. */
    private val games: List<HallGame>,
    private val seasons: Seasons,
    private val zone: ZoneId,
    private val resets: List<Instant>,
    private val counted: (UUID) -> Boolean,
    /** (Generous) when each player first shared a deck. */
    private val shares: Map<UUID, Instant> = emptyMap(),
) {
    private val kept = AtomicReference<Walked?>(null)

    /** How many games had finished by [now]: a prefix, as they are oldest first. */
    private fun playedBy(now: Instant): Int {
        var low = 0
        var high = games.size
        while (low < high) {
            val mid = (low + high) ushr 1
            if (games[mid].endedAt.isAfter(now)) high = mid else low = mid + 1
        }
        return low
    }

    /**
     * The kept part for [now] (in [season], named by its first month): the
     * one kept while it still holds, else worked out again.
     */
    fun at(
        now: Instant,
        season: YearMonth,
    ): Walked {
        val count = playedBy(now)
        return held(now, count) ?: synchronized(this) { held(now, count) ?: walk(now, season, count) }
    }

    private fun held(
        now: Instant,
        count: Int,
    ): Walked? =
        kept
            .get()
            ?.takeIf { it.count == count && !now.isBefore(it.holds.first) && now.isBefore(it.holds.second) }

    /** One at a time: whoever asks meanwhile is given this one. */
    private fun walk(
        now: Instant,
        season: YearMonth,
        count: Int,
    ): Walked {
        val upToNow = games.subList(0, count)
        val belt = Belt(upToNow, seasons, resets).at(now)
        // The one walk: the season's and all time's tables, the
        // finished seasons, Latest's gains, and every badge's and record's counts.
        val walk = HallWalk(upToNow, seasons, season, zone, counted)
        walk.seasonBadges()
        walk.beltBadges(belt.reigns)
        walk.shareBadges(shares.filterValues { !it.isAfter(now) })
        walk.records.belt(belt.reigns, now)
        val nextDay =
            belt.reigns.lastOrNull()?.takeIf { it.to == null }?.let { reign ->
                reign.from.plus(Duration.ofDays(Duration.between(reign.from, now).toDays() + 1))
            }
        // The season's end is its own: a two-month season's is the end of its second month.
        val until = listOfNotNull(seasons.endsAt(season), belt.defendBy?.takeIf { it.isAfter(now) }, nextDay).min()
        val fresh = Walked(now to until, count, belt, walk, Highlights(upToNow, walk, belt), counted)
        kept.set(fresh)
        return fresh
    }
}
