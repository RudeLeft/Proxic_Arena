package net.barnflix.proxic.hall

import java.time.Instant
import java.util.UUID

// The Hall's badges: 48 in all, 12 in each tier. Some come from each game's
// numbers.
//
// Each badge has a tier the page draws as its medallion's ring: bronze for
// Common, silver for Rare, violet for Epic, glowing gold for Legendary
// (the owner's choice: "drawn medallions"), and says in words.
//
// Belt Holder and On Fire are "right now" badges, and Giant Slayer and Speed
// Demon are this season's; Never Conceded is lost by a concession, and
// Generous when the only share is taken back. Every other badge, once earned,
// is kept for ever with the date it was earned. (Games from before each kept
// its deck read their deck as it is now, so deleting or updating that deck
// can still change what they earned.) A game ended by a concession earns no
// badge of its own; the season's badges come from its table, which counts it.

enum class Tier { COMMON, RARE, EPIC, LEGENDARY }

/** One badge: its key on the wire, its name, and its tier ([GAMES] levels up and keeps its tier). */
enum class BadgeKind(
    val key: String,
    val title: String,
    val tier: Tier,
) {
    // Tiers re-set by difficulty, 12 in each (the owner's
    // choice): Nemesis, Iron Wall, Back from the Brink and
    // Against the Odds up to Legendary; Speed Demon, Giant Slayer, Loyal and
    // Library Burner up to Epic; On Fire down to Rare; Never Conceded,
    // Marathon and Swarm down to Common; Regular is Common at every level.
    BELT("belt", "Belt Holder", Tier.LEGENDARY),
    ON_FIRE("on-fire", "On Fire", Tier.RARE),
    GIANT_SLAYER("giant-slayer", "Giant Slayer", Tier.EPIC),
    SPEED_DEMON("speed-demon", "Speed Demon", Tier.EPIC),
    NEVER_CONCEDED("never-conceded", "Never Conceded", Tier.COMMON),
    DECK_MASTER("deck-master", "Deck Master", Tier.EPIC),
    FIRST_BLOOD("first-blood", "First Blood", Tier.COMMON),
    GAMES("games", "Regular", Tier.COMMON),
    USURPER("usurper", "Usurper", Tier.RARE),
    IRON_WALL("iron-wall", "Iron Wall", Tier.LEGENDARY),
    SEASON_CHAMPION("season-champion", "Season Champion", Tier.LEGENDARY),
    PODIUM("podium", "Podium", Tier.RARE),
    WOODEN_SPOON("wooden-spoon", "Wooden Spoon", Tier.COMMON),
    MARATHON("marathon", "Marathon", Tier.COMMON),
    UPSET("upset", "Upset", Tier.RARE),
    NEMESIS("nemesis", "Nemesis", Tier.LEGENDARY),
    LOYAL("loyal", "Loyal", Tier.EPIC),
    ALTERNATE_ENDING("alternate-ending", "Alternate Ending", Tier.EPIC),
    NIGHT_OWL("night-owl", "Night Owl", Tier.COMMON),
    IRON_MAN("iron-man", "Iron Man", Tier.COMMON),
    PEACEMAKER("peacemaker", "Peacemaker", Tier.RARE),

    // From each game's numbers (games before they were kept earn none).
    HAYMAKER("haymaker", "Haymaker", Tier.EPIC),
    OVERKILL("overkill", "Overkill", Tier.RARE),
    FLAWLESS("flawless", "Flawless", Tier.LEGENDARY),
    BACK_FROM_THE_BRINK("back-from-the-brink", "Back from the Brink", Tier.LEGENDARY),
    FOUNTAIN_OF_YOUTH("fountain-of-youth", "Fountain of Youth", Tier.RARE),
    VENOMOUS("venomous", "Venomous", Tier.RARE),
    LIBRARY_BURNER("library-burner", "Library Burner", Tier.EPIC),
    SWARM("swarm", "Swarm", Tier.COMMON),
    SPELLSLINGER("spellslinger", "Spellslinger", Tier.EPIC),
    AGAINST_THE_ODDS("against-the-odds", "Against the Odds", Tier.LEGENDARY),

    // Twelve from data already saved (they count past games at once)...
    PERFECT_SEASON("perfect-season", "Perfect Season", Tier.LEGENDARY),
    GRAND_SLAM("grand-slam", "Grand Slam", Tier.LEGENDARY),
    DYNASTY("dynasty", "Dynasty", Tier.LEGENDARY),
    CLEAN_SWEEP("clean-sweep", "Clean Sweep", Tier.LEGENDARY),
    INFINITE("infinite", "Infinite", Tier.LEGENDARY),
    BY_A_THREAD("by-a-thread", "By a Thread", Tier.EPIC),
    HAT_TRICK("hat-trick", "Hat-Trick", Tier.RARE),
    OLD_RIVALS("old-rivals", "Old Rivals", Tier.RARE),
    BLACKJACK("blackjack", "Blackjack", Tier.RARE),
    MONO_MAGE("mono-mage", "Mono Mage", Tier.COMMON),
    LIFE_TO_SPARE("life-to-spare", "Life to Spare", Tier.COMMON),
    GENEROUS("generous", "Generous", Tier.COMMON),

    // ...and five from the board counts kept since (V041: they start empty).
    PACIFIST("pacifist", "Pacifist", Tier.EPIC),
    BOARD_WIPE("board-wipe", "Board Wipe", Tier.EPIC),
    MANA_SCREWED("mana-screwed", "Mana Screwed", Tier.EPIC),
    DOMAIN("domain", "Domain", Tier.RARE),
    MANA_FLOODED("mana-flooded", "Mana Flooded", Tier.COMMON),
    ;

    companion object {
        /** Regular, Veteran, Centurion: games played to reach each level. */
        val GAME_LEVELS = listOf(10, 25, 100)
        private val LEVEL_NAMES = listOf("Regular", "Veteran", "Centurion")

        fun gamesName(level: Int): String = LEVEL_NAMES[level - 1]
    }
}

/** A badge a player has: when it was earned, and its level (Regular 1, Veteran 2, Centurion 3; else 0). */
data class Earned(
    val kind: BadgeKind,
    val at: Instant,
    val level: Int = 0,
    /** On Fire's run, for its words ("On Fire: 4 wins in a row"). */
    val run: Int = 0,
)

/** How far a player is towards a badge they do not have yet ("31 / 100"). */
data class Progress(
    val kind: BadgeKind,
    val have: Int,
    val need: Int,
)

/** The leaderboard's order: the best tier first, then the newest. */
val BEST_FIRST: Comparator<Earned> = compareByDescending<Earned> { it.kind.tier }.thenByDescending { it.at }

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

/**
 * The badges a played-out game's numbers earn: Haymaker,
 * Fountain of Youth, Swarm, Spellslinger to anyone who did it; Overkill
 * (to the winner, as its words now say),
 * Flawless, Back from the Brink, Venomous, Library Burner and Against the
 * Odds to the winner. A game without numbers (from before) earns none.
 * Infinite, Blackjack, and from the board counts Board Wipe
 * (both players: the creatures died in their game) and Domain, to anyone; By
 * a Thread, Life to Spare, and from the board counts Pacifist, Mana Screwed
 * and Mana Flooded, to the winner. A game without board counts (from before
 * V041) earns none of the five.
 */
fun BadgeLedger.numbers(game: HallGame) {
    val at = game.endedAt
    for (seat in game.playedBy) {
        val n = seat.numbers ?: continue
        val above = if (game.commander) NumberLines.COMMANDER_EXTRA_LIFE else 0
        anyone(n, above, seat.userId, at)
        if (game.winnerSeat == seat.seat) winner(n, above, game.lossReason, seat.userId, at)
    }
}

/** The numbers badges anyone in the game can earn. */
private fun BadgeLedger.anyone(
    n: HallNumbers,
    above: Int,
    who: UUID,
    at: Instant,
) {
    if (n.mostDamageInTurn >= NumberLines.HAYMAKER) earn(who, BadgeKind.HAYMAKER, at)
    if (n.highestLife >= NumberLines.FOUNTAIN + above) earn(who, BadgeKind.FOUNTAIN_OF_YOUTH, at)
    if (n.tokensCreated >= NumberLines.SWARM) earn(who, BadgeKind.SWARM, at)
    if (n.mostSpellsInTurn >= NumberLines.SPELLSLINGER) earn(who, BadgeKind.SPELLSLINGER, at)
    // The badges for an unusual game.
    if (n.damageDealt >= NumberLines.INFINITE || n.lifeGained >= NumberLines.INFINITE) earn(who, BadgeKind.INFINITE, at)
    if (n.damageDealt == NumberLines.BLACKJACK) earn(who, BadgeKind.BLACKJACK, at)
    val board = n.board ?: return
    if (board.mostDiedAtOnce >= NumberLines.BOARD_WIPE) earn(who, BadgeKind.BOARD_WIPE, at)
    if (board.mostBasicTypes >= NumberLines.DOMAIN) earn(who, BadgeKind.DOMAIN, at)
}

/** The numbers badges only the winner earns. */
private fun BadgeLedger.winner(
    n: HallNumbers,
    above: Int,
    lossReason: String?,
    who: UUID,
    at: Instant,
) {
    // The owner's choice: "Won with your opponent at -10 life or below" -- the winner.
    if (n.opponentLifeAtEnd <= NumberLines.OVERKILL) earn(who, BadgeKind.OVERKILL, at)
    if (n.lifeAtEnd == NumberLines.BY_A_THREAD) earn(who, BadgeKind.BY_A_THREAD, at)
    if (n.lifeAtEnd >= NumberLines.LIFE_TO_SPARE + above) earn(who, BadgeKind.LIFE_TO_SPARE, at)
    n.board?.let { won(it, who, at) }
    if (n.lifeLost == 0) earn(who, BadgeKind.FLAWLESS, at)
    if (n.lowestLife <= NumberLines.BRINK) earn(who, BadgeKind.BACK_FROM_THE_BRINK, at)
    if (lossReason == NumberLines.POISONED) earn(who, BadgeKind.VENOMOUS, at)
    if (lossReason == NumberLines.MILLED) earn(who, BadgeKind.LIBRARY_BURNER, at)
    if (n.mulligans >= NumberLines.AGAINST_THE_ODDS) earn(who, BadgeKind.AGAINST_THE_ODDS, at)
}

/** The board counts' badges a winner earns: Pacifist, Mana Screwed, Mana Flooded. */
private fun BadgeLedger.won(
    board: HallBoard,
    who: UUID,
    at: Instant,
) {
    if (board.attackTurns == 0) earn(who, BadgeKind.PACIFIST, at)
    if (board.landsAtEnd <= NumberLines.MANA_SCREWED) earn(who, BadgeKind.MANA_SCREWED, at)
    if (board.landsAtEnd >= NumberLines.MANA_FLOODED) earn(who, BadgeKind.MANA_FLOODED, at)
}

/** Where each numbers badge starts. */
object NumberLines {
    // The lines a game's numbers must reach.
    const val HAYMAKER = 15
    const val OVERKILL = -10
    const val FOUNTAIN = 40

    /**
     * Commander starts at 40 life, not 20: Fountain of Youth and Life to
     * Spare are as far above the start in both (the owner's choice).
     */
    const val COMMANDER_EXTRA_LIFE = 20
    const val SWARM = 10
    const val SPELLSLINGER = 5
    const val BRINK = 3

    /** Two mulligans: down to five cards. */
    const val AGAINST_THE_ODDS = 2

    /** Forge's GameLossReason names (GAME_ENDED's lossReason). */
    const val POISONED = "Poisoned"
    const val MILLED = "Milled"

    // The lines of the badges for an unusual game.
    const val INFINITE = 100
    const val BLACKJACK = 21
    const val BY_A_THREAD = 1
    const val LIFE_TO_SPARE = 30
    const val BOARD_WIPE = 5
    const val DOMAIN = 5
    const val MANA_SCREWED = 2
    const val MANA_FLOODED = 12
}
