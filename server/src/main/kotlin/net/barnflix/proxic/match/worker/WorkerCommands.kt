package net.barnflix.proxic.match.worker

import net.barnflix.proxic.match.live.concedeFrame
import net.barnflix.proxic.match.live.fightsSeenFrame
import net.barnflix.proxic.match.live.reportsClosedFrame
import net.barnflix.proxic.match.live.restOverFrame
import net.barnflix.proxic.match.live.watchedFrame

// What a running game's worker is told.

/** Forward an answer the server authorised. */
fun MatchWorker.answer(
    decisionId: Long,
    seat: Int,
    stateVersion: Long,
    actionId: String?,
): Boolean = forward(decisionResponseFrame(decisionId, seat, stateVersion, actionId), "an answer")

/** Somebody is watching (or nobody now): the public view on or off. */
fun MatchWorker.watched(on: Boolean): Boolean = forward(watchedFrame(on), "watching")

/** Forward a concession the server authorised. Forge ends the game. */
fun MatchWorker.concede(seat: Int): Boolean = forward(concedeFrame(seat), "a concession")

/** A player's report window closed, up to [upTo], for their seat. */
fun MatchWorker.reportsClosed(
    seat: Int,
    upTo: Long,
): Boolean = forward(reportsClosedFrame(seat, upTo), "a closed report")

/** The one person at a table with computers doesn't wait for stack entry [entry] to finish resting. */
fun MatchWorker.restOver(
    seat: Int,
    entry: Int,
): Boolean = forward(restOverFrame(seat, entry), "going on")

/** The page of [seat] has shown the attacks of damage wave [wave]. */
fun MatchWorker.fightsSeen(
    seat: Int,
    wave: Long,
): Boolean = forward(fightsSeenFrame(seat, wave), "the attacks seen")

/** Ask the worker what matches; the reply is a [WorkerEvent.Options]. */
fun MatchWorker.search(
    decisionId: Long,
    seat: Int,
    query: String,
): Boolean = forward(decisionSearchFrame(decisionId, seat, query), "a search")
