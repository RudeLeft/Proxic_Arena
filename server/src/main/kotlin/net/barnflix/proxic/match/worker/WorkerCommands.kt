package net.barnflix.proxic.match.worker

import net.barnflix.proxic.match.live.concedeFrame
import net.barnflix.proxic.match.live.reportsClosedFrame
import net.barnflix.proxic.match.live.watchedFrame

// What a running game's worker is told.

/** §6.100 — forward an answer the server authorised. */
fun MatchWorker.answer(
    decisionId: Long,
    seat: Int,
    stateVersion: Long,
    actionId: String?,
): Boolean = forward(decisionResponseFrame(decisionId, seat, stateVersion, actionId), "an answer")

/** Spec 0047 — somebody is watching (or nobody now): the public view on or off. */
fun MatchWorker.watched(on: Boolean): Boolean = forward(watchedFrame(on), "watching")

/** §7.55 — forward a concession the server authorised. Forge ends the game. */
fun MatchWorker.concede(seat: Int): Boolean = forward(concedeFrame(seat), "a concession")

/** Spec 0088 (Q3 C) — a player's report window closed, up to [upTo], for their seat. */
fun MatchWorker.reportsClosed(
    seat: Int,
    upTo: Long,
): Boolean = forward(reportsClosedFrame(seat, upTo), "a closed report")

/** P6-AG — ask the worker what matches; the reply is a [WorkerEvent.Options]. */
fun MatchWorker.search(
    decisionId: Long,
    seat: Int,
    query: String,
): Boolean = forward(decisionSearchFrame(decisionId, seat, query), "a search")
