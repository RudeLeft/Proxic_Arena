package net.barnflix.proxic.match.records

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull

// Each game's numbers.
//
// A small tally per game, fed with the boards the server already receives
// (MATCH_SNAPSHOT, through MatchDecisions) and saved once, at the end, as one
// row per player (MatchRecords.recordEnded, in the same transaction as the
// result). Nothing is parsed again: it reads the board the server has already
// parsed, and only a few public fields of it.
//
// ONE STREAM. The same change is on every seat's board (life is public), so
// the tally reads one seat's stream only -- the lowest seat a participant
// holds ([seat]) -- and counts each change once. Not the public view (seat
// 0): the worker builds it only while somebody watches (GameHost `watched`),
// so most games have none.
//
// HIDDEN INFORMATION (AGENTS HID rules). Read, and nothing else: each
// player's life, mulligan count and this turn's spells (`players`), the
// round's life and poison changes (`life`), the moves onto the battlefield
// from nowhere (a token being made; counted, the card never looked at), and,
// to tell whose card a change's source is, the seat of a card on the
// battlefield, the stack or in a graveyard. Never the hand, a library, exile
// or a face-down card's identity; and no card id is kept: the tally holds
// only counts.
//
// Four more counts come from the same boards and as public: the turns a
// player attacked in (`combat.attackers`, whose by the attacker's seat on the
// battlefield), the most creatures that died in one go (a board's moves from
// the battlefield to a graveyard carrying `last`, which only a creature's
// does), and each player's lands on the battlefield and their basic land
// types (a card's `types` line). A face-down permanent is passed over: its
// controller's board carries its real card, which the other player cannot see
// (and it is never a land).
//
// Runs on the pump thread (MatchDecisions), and is read there at the end
// (MatchEndings.finish, from the same thread's GAME_ENDED).

/** One player's numbers for one game, as saved (match_player_numbers). */
data class PlayerNumbers(
    val seat: Int,
    /** Damage dealt to the other players by a source this player controlled. */
    val damageDealt: Int = 0,
    val mostDamageInTurn: Int = 0,
    val highestLife: Int = 0,
    val lowestLife: Int = 0,
    /** Life lost: damage and other loss (paying life too). */
    val lifeLost: Int = 0,
    val lifeGained: Int = 0,
    val poisonGiven: Int = 0,
    val spellsCast: Int = 0,
    val mostSpellsInTurn: Int = 0,
    val tokensCreated: Int = 0,
    val mulligans: Int = 0,
    val lifeAtEnd: Int = 0,
    val opponentLifeAtEnd: Int = 0,
    /** Turns in which this player declared an attacker. */
    val attackTurns: Int = 0,
    /** The most creatures that died in one go in the game (both players' rows). */
    val mostDiedAtOnce: Int = 0,
    /** This player's lands on the battlefield as the game ended. */
    val landsAtEnd: Int = 0,
    /** The most basic land types among this player's lands at once (0-5). */
    val mostBasicTypes: Int = 0,
)

class GameNumbers(
    /** The seat whose boards are read (the lowest participant seat). */
    val seat: Int,
) {
    private class Tally {
        var damage = 0
        var damageThisTurn = 0
        var mostDamage = 0
        var highest = Int.MIN_VALUE
        var lowest = Int.MAX_VALUE
        var life = 0
        var lost = 0
        var gained = 0
        var poison = 0
        var spells = 0
        var spellsThisTurn = 0
        var mostSpells = 0
        var tokens = 0
        var mulligans = 0

        // For the four counts read off the board.
        var attackedThisTurn = false
        var attackTurns = 0
        var lands = 0
        var mostBasicTypes = 0
    }

    private val players = LinkedHashMap<Int, Tally>()

    /** The most creatures that died in one board's moves. */
    private var mostDied = 0

    /** The game and turn the counts "this turn" belong to (Karn's restart is a new game). */
    private var epoch = -1
    private var turn = -1

    private fun of(seat: Int) = players.getOrPut(seat) { Tally() }

    /** A board of [seat]'s stream. Boards of any other seat are not this tally's. */
    fun board(
        boardSeat: Int,
        state: JsonObject,
    ) {
        if (boardSeat != seat) return
        val boardEpoch = int(state["gameEpoch"]) ?: 0
        val boardTurn = int(state["turn"]) ?: 0
        val turned = boardEpoch != epoch || boardTurn != turn
        if (turned) {
            endTurn()
            epoch = boardEpoch
            turn = boardTurn
        }
        (state["players"] as? JsonArray)?.forEach { entry -> player(entry as? JsonObject ?: return@forEach) }
        (state["life"] as? JsonObject)?.let { life -> changes(life["changes"] as? JsonArray, state) }
        val moves = state["moves"] as? JsonArray
        var died = 0
        // The lands change only with a move onto or off the battlefield (a
        // land played, a Blood Moon or a Prismatic Omen arriving): the
        // battlefield is read on such a board, and at each turn's start.
        var landsMoved = turned
        moves?.forEach { move ->
            val one = move as? JsonObject ?: return@forEach
            BoardCounts.made(one)?.let { of(it).tokens++ }
            if (BoardCounts.died(one)) died++
            if (!landsMoved && BoardCounts.touches(one)) landsMoved = true
        }
        if (died > mostDied) mostDied = died
        val battlefield = state["battlefield"] as? JsonArray
        if (landsMoved) lands(battlefield)
        (state["combat"] as? JsonObject)?.let { combat ->
            BoardCounts.attackers(combat, battlefield).forEach { of(it).attackedThisTurn = true }
        }
    }

    /**
     * Each player's lands on the battlefield now, and the most
     * basic land types among them at once ([BoardCounts.lands]).
     */
    private fun lands(battlefield: JsonArray?) {
        val (count, basics) = BoardCounts.lands(battlefield)
        for ((who, tally) in players) {
            if (who !in 0 until BoardCounts.SEATS) continue
            tally.lands = count[who]
            val kinds = Integer.bitCount(basics[who])
            if (kinds > tally.mostBasicTypes) tally.mostBasicTypes = kinds
        }
    }

    private fun player(entry: JsonObject) {
        val who = int(entry["seat"]) ?: return
        val tally = of(who)
        int(entry["life"])?.let { life ->
            tally.life = life
            if (life > tally.highest) tally.highest = life
            if (life < tally.lowest) tally.lowest = life
        }
        int(entry["mulligans"])?.let { if (it > tally.mulligans) tally.mulligans = it }
        // Forge's count of this turn's spells: it only grows in a turn, and
        // starts again at the next (summed at each turn change, endTurn).
        int((entry["thisTurn"] as? JsonObject)?.get("spells"))?.let {
            if (it > tally.spellsThisTurn) tally.spellsThisTurn = it
        }
    }

    private fun changes(
        list: JsonArray?,
        state: JsonObject,
    ) {
        for (item in list ?: return) {
            val change = item as? JsonObject ?: continue
            val who = int(change["player"]) ?: continue
            val amount = int(change["amount"])?.takeIf { it > 0 } ?: continue
            when ((change["kind"] as? JsonPrimitive)?.content) {
                "damage" -> {
                    of(who).lost += amount
                    dealer(who, change, state)?.let { by ->
                        val tally = of(by)
                        tally.damage += amount
                        tally.damageThisTurn += amount
                    }
                }

                "loss" -> {
                    of(who).lost += amount
                }

                "gain" -> {
                    of(who).gained += amount
                }

                "poison" -> {
                    dealer(who, change, state)?.let { of(it).poison += amount }
                }
            }
        }
    }

    /**
     * Who dealt a change to [hurt]: the controller of its source when the board
     * shows the source (on the battlefield, the stack or in a graveyard), and
     * nobody when that is [hurt] itself (a pain land, its own Pestilence).
     * Without a source -- Forge names none when several hit at once, as attackers
     * do -- or with one the board no longer shows, the opponent; in a game for 3 or 4,
     * the player whose turn it is.
     */
    private fun dealer(
        hurt: Int,
        change: JsonObject,
        state: JsonObject,
    ): Int? {
        val source = (change["source"] as? JsonPrimitive)?.content
        val controller = source?.let { controllerOf(it, state) }
        if (controller != null) return controller.takeIf { it != hurt }
        return others(hurt).keys.singleOrNull() ?: int(state["activeSeat"])?.takeIf { it != hurt && it in players }
    }

    /** The other players of the game: 1 in a game for 2. */
    private fun others(seat: Int): Map<Int, Tally> = players.filterKeys { it != seat }

    /** A turn ended: its spells and damage are added up. */
    private fun endTurn() {
        for (tally in players.values) {
            tally.spells += tally.spellsThisTurn
            if (tally.spellsThisTurn > tally.mostSpells) tally.mostSpells = tally.spellsThisTurn
            if (tally.damageThisTurn > tally.mostDamage) tally.mostDamage = tally.damageThisTurn
            tally.spellsThisTurn = 0
            tally.damageThisTurn = 0
            if (tally.attackedThisTurn) tally.attackTurns++
            tally.attackedThisTurn = false
        }
    }

    /** Each player's numbers as the game ended (the last turn added up). */
    fun rows(): List<PlayerNumbers> {
        endTurn()
        return players.map { (who, tally) ->
            PlayerNumbers(
                seat = who,
                damageDealt = tally.damage,
                mostDamageInTurn = tally.mostDamage,
                highestLife = if (tally.highest == Int.MIN_VALUE) tally.life else tally.highest,
                lowestLife = if (tally.lowest == Int.MAX_VALUE) tally.life else tally.lowest,
                lifeLost = tally.lost,
                lifeGained = tally.gained,
                poisonGiven = tally.poison,
                spellsCast = tally.spells,
                mostSpellsInTurn = tally.mostSpells,
                tokensCreated = tally.tokens,
                mulligans = tally.mulligans,
                lifeAtEnd = tally.life,
                // The lowest of them, in a game for 3 or 4.
                opponentLifeAtEnd = others(who).values.minOfOrNull { it.life } ?: 0,
                attackTurns = tally.attackTurns,
                mostDiedAtOnce = mostDied,
                landsAtEnd = tally.lands,
                mostBasicTypes = tally.mostBasicTypes,
            )
        }
    }

    /** Everything the tally holds, as text: counts only (the hidden-information test reads it). */
    internal fun kept(): String =
        "seat=$seat epoch=$epoch turn=$turn died=$mostDied " +
            players.entries.joinToString(" ") { (who, t) ->
                "$who:[${t.damage},${t.damageThisTurn},${t.mostDamage},${t.highest},${t.lowest},${t.life}," +
                    "${t.lost},${t.gained},${t.poison},${t.spells},${t.spellsThisTurn},${t.mostSpells}," +
                    "${t.tokens},${t.mulligans},${t.attackedThisTurn},${t.attackTurns},${t.lands},${t.mostBasicTypes}]"
            }

    private companion object {
        /** Where a change's source may be shown to every seat: never a hand, a library or exile. */
        val SOURCE_ZONES = listOf("battlefield", "stack", "graveyard")

        fun int(element: kotlinx.serialization.json.JsonElement?): Int? = (element as? JsonPrimitive)?.intOrNull

        /** The seat of the card [id] where every seat sees it ([SOURCE_ZONES]); null when not there. */
        fun controllerOf(
            id: String,
            state: JsonObject,
        ): Int? {
            for (zone in SOURCE_ZONES) {
                val cards = state[zone] as? JsonArray ?: continue
                for (card in cards) {
                    val described = card as? JsonObject ?: continue
                    if ((described["id"] as? JsonPrimitive)?.content == id) return int(described["seat"])
                }
            }
            return null
        }
    }
}

/**
 * What one board says for the board counts, read only from what
 * every seat sees: a move's zones and `last` (a creature's last size), a
 * permanent's seat and `types` line (a face-down one passed over), a combat's
 * attackers. No state: the tally keeps the counts, never a card's id.
 */
internal object BoardCounts {
    /**
     * Seats counted for lands, indexed by seat number: a game seats
     * up to four (FMT-005); eight leaves room past both.
     */
    const val SEATS = 8

    private val EMPTY = JsonArray(emptyList())

    /** The five basic land types (Domain). */
    private val BASIC_TYPES = listOf("Plains", "Island", "Swamp", "Mountain", "Forest")

    private fun zoneOf(end: JsonElement?): String? = ((end as? JsonObject)?.get("zone") as? JsonPrimitive)?.content

    private fun seatOf(card: JsonObject): Int? = (card["seat"] as? JsonPrimitive)?.intOrNull

    /**
     * A token made: a move from nowhere onto the battlefield, to
     * its controller's side (the card never looked at); the seat, or null.
     */
    fun made(move: JsonObject): Int? {
        if (zoneOf(move["from"]) != "nowhere" || zoneOf(move["to"]) != "battlefield") return null
        return ((move["to"] as? JsonObject)?.get("seat") as? JsonPrimitive)?.intOrNull
    }

    /** A creature died: from the battlefield to a graveyard, with its last size (only a creature's move has it). */
    fun died(move: JsonObject): Boolean =
        move.containsKey("last") && zoneOf(move["from"]) == "battlefield" && zoneOf(move["to"]) == "graveyard"

    /** The move went onto or off the battlefield: the lands may have changed. */
    fun touches(move: JsonObject): Boolean =
        zoneOf(move["from"]) == "battlefield" || zoneOf(move["to"]) == "battlefield"

    /** Per seat: the lands on the battlefield, and a bit for each basic land type among them. */
    fun lands(battlefield: JsonArray?): Pair<IntArray, IntArray> {
        val count = IntArray(SEATS)
        val basics = IntArray(SEATS)
        for (entry in battlefield ?: EMPTY) {
            val card = entry as? JsonObject ?: continue
            val (seat, types) = land(card) ?: continue
            count[seat]++
            basics[seat] = basics[seat] or types
        }
        return count to basics
    }

    /** A face-up land's seat and its basic types as bits; null for anything else. */
    private fun land(card: JsonObject): Pair<Int, Int>? {
        if ((card["faceDown"] as? JsonPrimitive)?.content == "true") return null
        val types = (card["types"] as? JsonPrimitive)?.content ?: return null
        val dash = types.indexOf(" - ")
        if (types.indexOf("Land") !in 0 until (if (dash < 0) types.length else dash)) return null
        val seat = seatOf(card)?.takeIf { it in 0 until SEATS } ?: return null
        var mask = 0
        if (dash >= 0) {
            BASIC_TYPES.forEachIndexed { bit, name -> if (types.indexOf(name, dash) >= 0) mask = mask or (1 shl bit) }
        }
        return seat to mask
    }

    /** The seats of a combat's attackers, found on the battlefield. */
    fun attackers(
        combat: JsonObject,
        battlefield: JsonArray?,
    ): List<Int> {
        val ids =
            (combat["attackers"] as? JsonArray)?.mapNotNull {
                ((it as? JsonObject)?.get("id") as? JsonPrimitive)?.content
            }
        if (ids.isNullOrEmpty() || battlefield == null) return emptyList()
        return battlefield.mapNotNull { entry ->
            val card = entry as? JsonObject ?: return@mapNotNull null
            if ((card["id"] as? JsonPrimitive)?.content in ids) seatOf(card) else null
        }
    }
}
