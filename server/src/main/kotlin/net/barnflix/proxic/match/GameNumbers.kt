package net.barnflix.proxic.match

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull

// Each game's numbers -- spec 0136.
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
// only counts (F-0136-D).
//
// Runs on the pump thread (MatchDecisions), and is read there at the end
// (MatchEndings.finish, from the same thread's GAME_ENDED).

/** One player's numbers for one game, as saved (match_player_numbers). */
data class PlayerNumbers(
    val seat: Int,
    /** Damage dealt to the opponent by a source this player controlled. */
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
    }

    private val players = LinkedHashMap<Int, Tally>()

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
        if (boardEpoch != epoch || boardTurn != turn) {
            endTurn()
            epoch = boardEpoch
            turn = boardTurn
        }
        (state["players"] as? JsonArray)?.forEach { entry -> player(entry as? JsonObject ?: return@forEach) }
        (state["life"] as? JsonObject)?.let { life -> changes(life["changes"] as? JsonArray, state) }
        (state["moves"] as? JsonArray)?.forEach { move -> made(move as? JsonObject ?: return@forEach) }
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
     * do -- or with one the board no longer shows, the opponent.
     */
    private fun dealer(
        hurt: Int,
        change: JsonObject,
        state: JsonObject,
    ): Int? {
        val source = (change["source"] as? JsonPrimitive)?.content
        val controller = source?.let { controllerOf(it, state) }
        if (controller != null) return controller.takeIf { it != hurt }
        return opponentOf(hurt)
    }

    /** The other player, in a two-player game; null when that is not one seat. */
    private fun opponentOf(seat: Int): Int? = players.keys.filter { it != seat }.singleOrNull()

    /** A token made: a move from nowhere onto the battlefield, to its controller's side. */
    private fun made(move: JsonObject) {
        val from = (move["from"] as? JsonObject)?.get("zone") as? JsonPrimitive ?: return
        val to = move["to"] as? JsonObject ?: return
        if (from.content != "nowhere" || (to["zone"] as? JsonPrimitive)?.content != "battlefield") return
        int(to["seat"])?.let { of(it).tokens++ }
    }

    /** A turn ended: its spells and damage are added up. */
    private fun endTurn() {
        for (tally in players.values) {
            tally.spells += tally.spellsThisTurn
            if (tally.spellsThisTurn > tally.mostSpells) tally.mostSpells = tally.spellsThisTurn
            if (tally.damageThisTurn > tally.mostDamage) tally.mostDamage = tally.damageThisTurn
            tally.spellsThisTurn = 0
            tally.damageThisTurn = 0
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
                opponentLifeAtEnd = opponentOf(who)?.let { players.getValue(it).life } ?: 0,
            )
        }
    }

    /** Everything the tally holds, as text: counts only (the hidden-information test reads it). */
    internal fun kept(): String =
        "seat=$seat epoch=$epoch turn=$turn " +
            players.entries.joinToString(" ") { (who, t) ->
                "$who:[${t.damage},${t.damageThisTurn},${t.mostDamage},${t.highest},${t.lowest},${t.life}," +
                    "${t.lost},${t.gained},${t.poison},${t.spells},${t.spellsThisTurn},${t.mostSpells}," +
                    "${t.tokens},${t.mulligans}]"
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
