package net.barnflix.proxic.hall

import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.util.UUID

// The Hall of Champions, assembled.
//
// One pass over the finished games builds every view the page has: the
// season (its tables now and a day ago, for the ▲/▼), all time, the
// Belt, badges, records, rivalries, the latest results and the past
// seasons' places. Disabled accounts ([counted] false) are left off the
// current boards, the badge wall, the records and the rivalries; their games
// still count for the players they played. What is finished is kept as it
// was: a past season's places and the Belt's history count every account.

class Hall(
    games: List<HallGame>,
    private val zone: ZoneId,
    /** The admin's belt resets, oldest first. */
    private val resets: List<Instant> = emptyList(),
    /** (Generous) when each player first shared a deck with another player. */
    private val shares: Map<UUID, Instant> = emptyMap(),
    /** The finished games against the computer: they count for nothing here, only on a deck's own line. */
    val testGames: List<HallGame> = emptyList(),
    private val counted: (UUID) -> Boolean,
) {
    /** Every finished game, oldest first (the lobby's latest results read it). */
    val games = games.sortedWith(compareBy<HallGame> { it.endedAt }.thenBy { it.matchId })
    private val seasons = Seasons(this.games, zone)

    /** This season's four places, for the lobby's rings (STANDINGS); the season may be two months. */
    fun places(now: Instant): Places {
        val season = seasons.seasonOf(now)
        return Places.of(seasons.table(season, now), counted)
    }

    /**
     * The first moment after [now] at which [places] or [belt] can
     * give a different answer with no new game, reset or account change: the
     * season's end, or the holder's defend-by date if that is still to come.
     * (A defend-by date already past changes nothing by itself: the Belt
     * waits for the next game.)
     */
    fun steadyUntil(now: Instant): Instant {
        val seasonEnds = seasons.endsAt(seasons.seasonOf(now))
        val defendBy = belt(now).defendBy?.takeIf { it.isAfter(now) } ?: return seasonEnds
        return minOf(seasonEnds, defendBy)
    }

    /** The Belt as it stands: holder, since, defend-by. */
    fun belt(now: Instant): BeltState {
        val played = games.filter { !it.endedAt.isAfter(now) }
        return Belt(played, seasons, resets).at(now)
    }

    /** The part worked out from the finished games alone, kept with this Hall ([HallKept]). */
    private val kept = HallKept(this.games, seasons, zone, resets, counted, shares)

    fun view(
        now: Instant,
        viewer: UUID,
    ): HallView {
        val season = seasons.seasonOf(now)
        val kept = kept.at(now, season)
        val upToNow = games.subList(0, kept.count)
        val belt = kept.belt
        val walk = kept.walk
        val highlights = kept.highlights
        val seasonGames = walk.seasonGames
        val table = walk.season
        val dayAgo = seasons.table(season, now.minus(DAY))
        val rivalries = kept.rivalries
        return HallView(
            season = seasonView(season, table, counted),
            belt =
                BeltView(
                    belt.holder?.toString(),
                    belt.since?.toString(),
                    belt.defences,
                    belt.defendBy?.toString(),
                    Belt.IDLE.toDays().toInt(),
                ),
            board =
                rows(
                    table.ranked(Seasons.RANKED, counted),
                    dayAgo.ranked(Seasons.RANKED, counted),
                    highlights,
                ),
            allTime = rows(walk.allTime.ranked(Seasons.RANKED, counted), null, highlights),
            qualifying = qualifyingRows(table, seasonGames, counted),
            records = kept.records,
            rivalries = rivalries.take(RIVALRIES).map { it.toView() },
            rival =
                rivalries
                    .filter { it.a == viewer || it.b == viewer }
                    .maxByOrNull { it.games }
                    ?.let { if (it.a == viewer) it else Rivalry(it.b, it.a, it.bWins, it.aWins, it.draws, it.last) }
                    ?.toView(),
            latest = latest(upToNow, belt, walk.gains),
            past = walk.finished.map { (past, itsTable) -> seasonView(past, itsTable) { true } },
            badges = kept.wall,
            progress = highlights.progress(viewer).map { BadgeProgressView(it.kind.key, it.have, it.need) },
        )
    }

    private fun seasonView(
        season: java.time.YearMonth,
        table: RatingTable,
        counted: (UUID) -> Boolean,
    ): SeasonView {
        val places = Places.of(table, counted)
        val views =
            places.podium.mapIndexed { index, line -> line.toPlace(index + 1) } +
                listOfNotNull(places.last?.toPlace(LAST_PLACE))
        return SeasonView(
            seasons.number(season),
            season.toString(),
            seasons.endsAt(season).toString(),
            views,
            table.games,
            // A two-month season names its second month too.
            Seasons.lastMonth(season).takeIf { it != season }?.toString(),
        )
    }

    private fun rows(
        ranked: List<RatingLine>,
        before: List<RatingLine>?,
        highlights: Highlights,
    ): List<RowView> =
        ranked.mapIndexed { index, line ->
            val was = before?.indexOfFirst { it.userId == line.userId }?.takeIf { it >= 0 }
            RowView(
                userId = line.userId.toString(),
                rank = index + 1,
                move = was?.let { it - index },
                rating = line.rating,
                change = line.lastChange,
                wins = line.wins,
                losses = line.losses,
                draws = line.draws,
                form = line.form.takeLast(FORM).toString(),
                badges = highlights.earned(line.userId).map { it.toView() },
                deck = line.favourite?.let { DeckView(it.name, it.icon, it.colors) },
            )
        }

    /** The newest results, each win with the winner's season gain, and the Belt passing on without a game. */
    private fun latest(
        upToNow: List<HallGame>,
        belt: BeltState,
        gains: Map<UUID, Int>,
    ): List<LatestView> {
        val taken =
            belt.events
                .filter { it.change == BeltChange.TAKEN }
                .map { it.at to it.to }
                .toSet()
        val results =
            upToNow.takeLast(LATEST).map { game ->
                val at = game.endedAt.toString()
                val winner = game.winner
                game.endedAt to
                    if (winner == null) {
                        LatestView(at, "draw", game.seats.map { it.userId.toString() }, game.turn)
                    } else {
                        LatestView(
                            at = at,
                            kind = "win",
                            players = (listOf(winner) + game.losers).map { it.userId.toString() },
                            turn = game.turn,
                            change = gains[game.matchId],
                            beltTaken = (game.endedAt to winner.userId) in taken,
                        )
                    }
            }
        val handed =
            belt.events.filter { it.change == BeltChange.VACATED }.map {
                it.at to LatestView(it.at.toString(), "belt", listOfNotNull(it.to?.toString(), it.from?.toString()))
            }
        // By the moments themselves; in the same moment the Belt passed on after the game.
        return (results + handed)
            .sortedBy { (at, _) -> at }
            .asReversed()
            .take(LATEST)
            .map { (_, line) -> line }
    }

    private fun RatingLine.toPlace(place: Int) = PlaceView(place, userId.toString(), rating)

    private fun Rivalry.toView() =
        RivalryView(
            a.toString(),
            b.toString(),
            aWins,
            bWins,
            draws,
            last?.winner?.userId?.toString(),
            last?.turn,
            last?.endedAt?.toString(),
        )

    companion object {
        const val LAST_PLACE = 4
        internal const val FORM = 5
        private const val LATEST = 8
        private const val RIVALRIES = 5
        private val DAY: Duration = Duration.ofDays(1)
    }
}

/** A row's badge: its label only where it is not the badge's name. */
internal fun Earned.toView() = BadgeView(kind.key, label().takeIf { it != kind.title })

/** Players still playing their way in, as full rows (one pass over the season for the last games). */
internal fun qualifyingRows(
    table: RatingTable,
    seasonGames: List<HallGame>,
    counted: (UUID) -> Boolean,
): List<QualifyingView> {
    val lines =
        table.all
            .filter { counted(it.userId) && it.games < Seasons.RANKED }
            .sortedWith(compareByDescending<RatingLine> { it.games }.thenBy { it.userId })
    if (lines.isEmpty()) return emptyList()
    val lastGame = HashMap<UUID, HallGame>()
    for (game in seasonGames) game.seats.forEach { lastGame[it.userId] = game }
    return lines.map { line ->
        val last =
            lastGame[line.userId]?.let { game ->
                val others = game.seats.map { it.userId } - line.userId
                // Who they lost to, else everybody else in the game.
                val met =
                    game.winner
                        ?.userId
                        ?.takeIf { it != line.userId }
                        ?.let(::listOf) ?: others
                LastGameView(
                    result =
                        when (game.winner?.userId) {
                            null -> "draw"
                            line.userId -> "win"
                            else -> "loss"
                        },
                    opponents = met.filter(counted).map { it.toString() },
                    turn = game.turn,
                    at = game.endedAt.toString(),
                )
            }
        QualifyingView(
            userId = line.userId.toString(),
            games = line.games,
            wins = line.wins,
            losses = line.losses,
            draws = line.draws,
            form = line.form.takeLast(Hall.FORM).toString(),
            last = last,
        )
    }
}

/** The badge wall: every badge somebody on the boards has, in the catalogue's order. */
internal fun wallView(
    highlights: Highlights,
    counted: (UUID) -> Boolean,
): List<BadgeWallView> {
    val wall = highlights.wall(counted)
    return BadgeKind.entries.mapNotNull { kind ->
        wall[kind]?.let { holders ->
            BadgeWallView(
                kind.key,
                holders.map { (who, earned) ->
                    BadgeHolderView(
                        who.toString(),
                        earned.at.toString(),
                        earned.level.takeIf { it > 0 },
                        earned.run.takeIf { it > 0 },
                    )
                },
            )
        }
    }
}
