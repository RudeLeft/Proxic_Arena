package net.barnflix.proxic.hall

import java.time.Instant
import java.util.UUID

// The Hall's badges -- spec 0018 H4 (today's six), spec 0135 (fifteen more,
// and a tier for every one).
//
// Each badge has a tier the page draws as its medallion's ring: bronze for
// Common, silver for Rare, violet for Epic, glowing gold for Legendary
// (owner decision 3, "drawn medallions"), and says in words.
//
// Belt Holder and On Fire are "right now" badges, and Giant Slayer and Speed
// Demon are this season's, as they always were; Never Conceded is lost by a
// concession. Every other badge, once earned, is kept for ever with the date
// it was earned. None is earned by a game ended by a concession (spec 0134).

enum class Tier { COMMON, RARE, EPIC, LEGENDARY }

/** One badge: its key on the wire, its name, and its tier ([GAMES] levels up: see [gamesTier]). */
enum class BadgeKind(
    val key: String,
    val title: String,
    val tier: Tier,
) {
    BELT("belt", "Belt Holder", Tier.LEGENDARY),
    ON_FIRE("on-fire", "On Fire", Tier.EPIC),
    GIANT_SLAYER("giant-slayer", "Giant Slayer", Tier.RARE),
    SPEED_DEMON("speed-demon", "Speed Demon", Tier.RARE),
    NEVER_CONCEDED("never-conceded", "Never Conceded", Tier.RARE),
    DECK_MASTER("deck-master", "Deck Master", Tier.EPIC),
    FIRST_BLOOD("first-blood", "First Blood", Tier.COMMON),
    GAMES("games", "Regular", Tier.COMMON),
    USURPER("usurper", "Usurper", Tier.RARE),
    IRON_WALL("iron-wall", "Iron Wall", Tier.EPIC),
    SEASON_CHAMPION("season-champion", "Season Champion", Tier.LEGENDARY),
    PODIUM("podium", "Podium", Tier.RARE),
    WOODEN_SPOON("wooden-spoon", "Wooden Spoon", Tier.COMMON),
    MARATHON("marathon", "Marathon", Tier.RARE),
    UPSET("upset", "Upset", Tier.RARE),
    NEMESIS("nemesis", "Nemesis", Tier.EPIC),
    LOYAL("loyal", "Loyal", Tier.RARE),
    ALTERNATE_ENDING("alternate-ending", "Alternate Ending", Tier.EPIC),
    NIGHT_OWL("night-owl", "Night Owl", Tier.COMMON),
    IRON_MAN("iron-man", "Iron Man", Tier.COMMON),
    PEACEMAKER("peacemaker", "Peacemaker", Tier.RARE),
    ;

    companion object {
        /** Regular, Veteran, Centurion: games played to reach each level. */
        val GAME_LEVELS = listOf(10, 25, 100)
        private val LEVEL_NAMES = listOf("Regular", "Veteran", "Centurion")
        private val LEVEL_TIERS = listOf(Tier.COMMON, Tier.RARE, Tier.EPIC)

        fun gamesName(level: Int): String = LEVEL_NAMES[level - 1]

        fun gamesTier(level: Int): Tier = LEVEL_TIERS[level - 1]
    }
}

/** A badge a player has: when it was earned, and its level (Regular 1, Veteran 2, Centurion 3; else 0). */
data class Earned(
    val kind: BadgeKind,
    val at: Instant,
    val level: Int = 0,
    /** On Fire's run, for its words ("On Fire: four wins in a row"). */
    val run: Int = 0,
) {
    val tier: Tier get() = if (kind == BadgeKind.GAMES) BadgeKind.gamesTier(level) else kind.tier
}

/** How far a player is towards a badge they do not have yet ("31 / 100"). */
data class Progress(
    val kind: BadgeKind,
    val have: Int,
    val need: Int,
)

/** The leaderboard's order: the best tier first, then the newest. */
val BEST_FIRST: Comparator<Earned> = compareByDescending<Earned> { it.tier }.thenByDescending { it.at }

/**
 * Badges kept for ever, as the walk earns them: the first time only, so the
 * date is when it was earned. A levelled badge keeps each level's date and
 * shows the highest.
 */
class BadgeLedger {
    private val earned = HashMap<UUID, LinkedHashMap<BadgeKind, Earned>>()

    fun earn(
        userId: UUID,
        kind: BadgeKind,
        at: Instant,
        level: Int = 0,
    ) {
        val mine = earned.getOrPut(userId) { LinkedHashMap() }
        val before = mine[kind]
        if (before == null || level > before.level) mine[kind] = Earned(kind, at, level)
    }

    fun of(userId: UUID): Collection<Earned> = earned[userId]?.values.orEmpty()

    val players: Set<UUID> get() = earned.keys
}
