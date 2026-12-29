package net.barnflix.proxic.match.socket

import io.ktor.websocket.Frame
import io.ktor.websocket.close
import io.ktor.websocket.readText
import net.barnflix.proxic.auth.accounts.User
import net.barnflix.proxic.base.LogContext
import net.barnflix.proxic.match.live.LiveMatch
import net.barnflix.proxic.match.live.MatchRuntime
import net.barnflix.proxic.match.live.PUBLIC_SEAT
import net.barnflix.proxic.match.live.askingFor
import net.barnflix.proxic.match.worker.watched
import java.util.UUID

// A spectator's connection to a game.

/**
 * One spectator connection: the public view (now and as it
 * changes) and the steps; nothing they send is read. The players are
 * told how many people are watching as it changes.
 */
internal suspend fun io.ktor.server.websocket.DefaultWebSocketServerSession.spectate(
    matchId: UUID,
    user: User,
    runtime: MatchRuntime,
    hub: MatchHub,
    deltas: Boolean,
    /** The public board this page holds, when it came back and the switch is on; else null. */
    resumeFrom: ResumePoint? = null,
) = LogContext.withMatch(matchId) {
    val userId = user.userId
    val connectionId = "mwatch-${connectionSequence.incrementAndGet()}"
    hub.spectatorNames[userId] = user.displayName
    val live = runtime.liveMatch(matchId)
    // A spectator's connection has its own queue too: nothing waits on it.
    // Opened, greeted and given its first boards under the replay's lock (as a player's).
    val connection =
        synchronized(live?.replay ?: Any()) {
            val opened =
                hub.spectators.open(
                    matchId,
                    userId,
                    connectionId,
                    outgoing,
                    deltas,
                    hub.deltas.check,
                    scope = this,
                    behind = { stuck, waiting, oldest -> fellBehind(matchId, stuck, waiting, oldest) },
                )
            opened.offer(Outgoing.Message(matchHelloMessage(matchId, PUBLIC_SEAT)))
            // Spectators are told every pause under way too.
            hub.pauses.greeting(live).forEach { opened.offer(Outgoing.Message(it)) }
            // With the public play log so far. Or, coming
            // back (the switch on), the public boards missed: the public view's
            // own kept list, never a seat's.
            firstBoards(opened, spectatorResume(live, resumeFrom)) { live?.publicSnapshotWithLog() }
            hub.endings.ifEnded(matchId, opened)
            opened
        }
    val resyncs = Resyncs(matchId, connectionId)
    runtime.liveMatch(matchId)?.let { watching(it, hub, userId) }
    tellPlayers(matchId, runtime, hub)
    try {
        askingFor(runtime, matchId)?.let { asking -> connection.offer(Outgoing.Message(asking)) }
        for (frame in incoming) {
            hub.sockets.heard(userId)
            // A spectator changes nothing: whatever arrives is dropped, but for
            // MATCH_RESYNC (the public view again, whole).
            val text = (frame as? Frame.Text)?.readText() ?: continue
            if (resyncs.asked(text, connection)) {
                connection.offer(Outgoing.Resend(runtime.liveMatch(matchId)?.publicSnapshotWithLog()))
                askingFor(runtime, matchId)?.let { asking -> connection.offer(Outgoing.Message(asking)) }
            }
        }
    } finally {
        connection.queue.stop()
        hub.spectators.close(matchId, userId, connectionId)
        boardsSent(matchId, connection)
        runtime.liveMatch(matchId)?.let { watching(it, hub, userId) }
        tellPlayers(matchId, runtime, hub)
    }
}

/**
 * [userId] started or stopped watching: while they watch they may fetch the
 * public view's pictures, and the worker builds that view only while
 * somebody does. Read from the hub and told one at a time, so what is told
 * last is what is so.
 */
internal fun watching(
    live: LiveMatch,
    hub: MatchHub,
    userId: UUID,
    tell: (Boolean) -> Unit = { live.worker.watched(it) },
) {
    synchronized(live.spectators) {
        val here = hub.spectators.users(live.match.matchId)
        if (userId in here) live.spectators.add(userId) else live.spectators.remove(userId)
        // One more, or one fewer, changes nothing for the worker: each telling has it send every board again.
        if (here.isNotEmpty() == live.watched) return
        live.watched = here.isNotEmpty()
        tell(live.watched)
    }
}

private suspend fun tellPlayers(
    matchId: UUID,
    runtime: MatchRuntime,
    hub: MatchHub,
) {
    val players =
        runtime
            .liveMatch(matchId)
            ?.match
            ?.participants
            ?.map { it.userId }
            ?.distinct()
            .orEmpty()
    val message = watchingNow(matchId, hub)
    players.forEach { player -> hub.sendTo(matchId, player, message) }
}
