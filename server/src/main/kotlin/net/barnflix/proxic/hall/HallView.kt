package net.barnflix.proxic.hall

import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable

// What GET /api/hall answers — spec 0018. Players by id only: names
// come from the PLAYERS list the page already has (as spec 0011's
// STANDINGS do), so a renamed player is renamed here too; since P11-E2
// their pictures come with the answer (HallView.avatars).

@Serializable
data class DeckView(
    val name: String,
    val icon: String? = null,
    val colors: String? = null,
)

/** A season place: 1, 2, 3, or 4 for Last place. */
@Serializable
data class PlaceView(
    val place: Int,
    val userId: String,
    val rating: Int,
    val wins: Int,
    val games: Int,
)

@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class SeasonView(
    val number: Int,
    /** "2026-11": the season's first month. */
    val month: String,
    val endsAt: String,
    val places: List<PlaceView>,
    /** Spec 0141 -- the season's finished games (Past seasons' cards). */
    val games: Int = 0,
    /** Spec 0142 -- "2027-01": the season's last month, left out for a one-month season. */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val lastMonth: String? = null,
)

@Serializable
data class BeltView(
    val holder: String? = null,
    val since: String? = null,
    val defences: Int = 0,
    /** Spec 0048 -- when the holder must finish a game by. */
    val defendBy: String? = null,
    /** Spec 0048 -- the rule's days, for the Hall's one plain line (3 since spec 0142). */
    val idleDays: Int = 0,
)

/**
 * A leaderboard row's badge. Spec 0141: a row now carries every badge its
 * player has (3A), so a badge says only what the page's catalogue does not:
 * [label] only when it differs from the badge's name (On Fire's run,
 * Veteran), [tier] only when it differs from the badge's own. Left out, not
 * null, on the wire (the Hall's answer at 10,000 games grew 40% with the 17
 * new badges, and its per-request time with it: HallMeasure, spec 0141).
 */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class BadgeView(
    val key: String,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val label: String? = null,
    /** Spec 0135 -- "common", "rare", "epic" or "legendary": the medallion's ring. */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val tier: String? = null,
)

/** Spec 0135 -- a player who has a badge, and when they earned it (Regular/Veteran/Centurion: [level] 1-3). */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class BadgeHolderView(
    val userId: String,
    val at: String,
    /** Left out when there is none (spec 0141: every holder is sent, 48 badges). */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val level: Int? = null,
)

/** Spec 0135 -- one badge on the wall: who has it, newest first. */
@Serializable
data class BadgeWallView(
    val key: String,
    val holders: List<BadgeHolderView>,
)

/** Spec 0135 -- how far the viewer is towards a badge they do not have yet ("31 / 100"). */
@Serializable
data class BadgeProgressView(
    val key: String,
    val have: Int,
    val need: Int,
)

@Serializable
data class RowView(
    val userId: String,
    val rank: Int,
    /** Places gained (+) or lost (-) since a day ago; null when new to the board. */
    val move: Int? = null,
    val rating: Int,
    val change: Int,
    val wins: Int,
    val losses: Int,
    val draws: Int,
    /** The last five, oldest first: W, L or D. */
    val form: String,
    val badges: List<BadgeView>,
    val deck: DeckView? = null,
)

/** Spec 0134 -- a qualifying player's last game this season, as their row's last line says it. */
@Serializable
data class LastGameView(
    /** "win", "loss" or "draw" */
    val result: String,
    /** The other player; null for one no longer on the boards (a disabled account). */
    val opponent: String? = null,
    val turn: Int? = null,
    val at: String,
)

@Serializable
data class QualifyingView(
    val userId: String,
    val games: Int,
    val wins: Int,
    /** Spec 0134 -- a full row: the record, the last five and the last game. */
    val losses: Int = 0,
    val draws: Int = 0,
    /** The last five, oldest first: W, L or D. */
    val form: String = "",
    val last: LastGameView? = null,
)

@Serializable
data class RecordView(
    val key: String,
    val label: String,
    val userId: String,
    val value: Int,
    /** A deck's name, or for "longest game" the beaten player's id. */
    val detail: String,
    /** Spec 0134 -- when it was set (a run: its last game). */
    val at: String? = null,
    /** Spec 0134 -- a run's first game. */
    val from: String? = null,
)

@Serializable
data class RivalryView(
    val a: String,
    val b: String,
    val aWins: Int,
    val bWins: Int,
    val draws: Int,
    /** Spec 0141 -- the last game between them: who won (null: a draw), on which turn, and when. */
    val lastWinner: String? = null,
    val lastTurn: Int? = null,
    val lastAt: String? = null,
)

/** One line of Latest: a win, a draw, or the Belt passing on without a game. */
@Serializable
data class LatestView(
    val at: String,
    /** "win", "draw" or "belt" */
    val kind: String,
    val players: List<String>,
    val turn: Int? = null,
    /** The winner's rating gain. */
    val change: Int? = null,
    /** The win took the Belt. */
    val beltTaken: Boolean = false,
)

@Serializable
data class HallView(
    val season: SeasonView,
    val belt: BeltView,
    val board: List<RowView>,
    val allTime: List<RowView>,
    val qualifying: List<QualifyingView>,
    val records: List<RecordView>,
    val rivalries: List<RivalryView>,
    /** The viewer's most-played opponent, with the viewer as [RivalryView.a]. */
    val rival: RivalryView? = null,
    val latest: List<LatestView>,
    val past: List<SeasonView>,
    /**
     * P11-E2 — each named player's avatar ("avatar-07", or null for the
     * default), for those whose account is active (as the lobby's Players
     * list has them; anybody else shows the default, as before), so the
     * Hall's faces don't wait for the lobby connection. Names still come
     * from that list.
     */
    val avatars: Map<String, String?> = emptyMap(),
    /**
     * Spec 0135 -- the badge wall: each badge somebody has, with who and when.
     * Its players are not added to [named] (no new faces): the page draws a
     * face only for a player [avatars] already has, and counts the rest.
     */
    val badges: List<BadgeWallView> = emptyList(),
    /** Spec 0135 -- the viewer's progress towards the badges that count. */
    val progress: List<BadgeProgressView> = emptyList(),
) {
    /** Every player this Hall names, by id. */
    fun named(): Set<String> =
        buildSet {
            (listOf(season) + past).forEach { s -> s.places.forEach { add(it.userId) } }
            belt.holder?.let(::add)
            (board + allTime).forEach { add(it.userId) }
            // Spec 0134: a qualifying row's last opponent is not added here. They
            // played this season, so they are already on the board or qualifying
            // (or, disabled, not sent at all): no new face for the Hall to fetch.
            qualifying.forEach { add(it.userId) }
            records.forEach { add(it.userId) }
            (rivalries + listOfNotNull(rival)).forEach {
                add(it.a)
                add(it.b)
            }
            latest.forEach { addAll(it.players) }
        }
}
