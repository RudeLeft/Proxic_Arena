package net.barnflix.proxic.admin.update

import net.barnflix.proxic.auth.mail.AccountEmails
import net.barnflix.proxic.auth.mail.Delivery
import net.barnflix.proxic.auth.mail.Mailer
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.room.Room
import net.barnflix.proxic.room.RoomStatus
import org.slf4j.LoggerFactory
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

// "Update coming": what the hold waits for, and telling the
// owner when it is safe.
//
// Safe is no games running AND no rooms open (owner: "makes sure that no one
// is playing a game or in a room"). A game always sits in a room (IN_MATCH),
// so the rooms count alone would do; the games are counted too because a
// game is what the stop must never cut short, and the runtime is where a
// game that is really being played is known.
//
// The email: once per release, to every administrator with an address,
// when the hold for that release first finds it safe, and only when the
// email account is set up. Kept in memory: a server that restarts before
// the update may say it once more.

class UpdateDesk(
    val hold: UpdateWaiting,
    /** The games being played now. */
    private val runningGames: () -> List<RunningGameView> = { emptyList() },
    /** The rooms those games are in. */
    private val gameRooms: () -> Set<UUID> = { emptySet() },
    /** Every room that is open, starting or in a game. */
    private val activeRooms: () -> List<Room> = { emptyList() },
    /** The administrators' email addresses. */
    private val adminAddresses: () -> List<String> = { emptyList() },
    private val mailer: Mailer = Mailer.NONE,
    /** Whether the email account is set up now. */
    private val mailReady: () -> Boolean = { false },
    /** Whether the release check runs at all (for the Admin page). */
    val releaseCheck: Boolean = false,
    /** The server's own address, at the foot of the email. */
    private val publicOrigin: () -> String = { "" },
) {
    private val log = LoggerFactory.getLogger(UpdateDesk::class.java)

    /** The releases the administrators have been told about, or were tried [TRIES] times. */
    private val told = ConcurrentHashMap.newKeySet<String>()
    private val tries = ConcurrentHashMap<String, Int>()

    /** No games running and no rooms open. */
    fun safe(): Boolean = runningGames().isEmpty() && activeRooms().isEmpty()

    /** The Admin page's panel. */
    fun view(): UpdateWaitingView {
        val games = runningGames()
        val rooms = activeRooms()
        val playing = gameRooms()
        val waiting =
            rooms
                .filter { it.roomId !in playing && it.status != RoomStatus.IN_MATCH }
                .map { room ->
                    WaitingRoomView(
                        roomId = room.roomId.toString(),
                        name = room.displayName(),
                        players = room.members.sortedBy { it.seatNumber }.joinToString(" and ") { it.displayName },
                        closesAt = hold.roomClosesAt(room.roomId)?.toString(),
                    )
                }
        return UpdateWaitingView(
            on = hold.on,
            games = games,
            manual = hold.manual,
            release = hold.release,
            cancelled = hold.cancelled,
            stopping = hold.stopping,
            rooms = waiting,
            roomsOpen = rooms.size,
            safe = games.isEmpty() && rooms.isEmpty(),
            releaseCheck = releaseCheck,
        )
    }

    /**
     * Once a minute (ReleaseCheck's timer): when the automatic hold for a
     * release has made it safe, the administrators are told, once. True
     * when the email went out now. When it went to nobody, the next minute
     * tries again, a few times.
     */
    fun tellIfSafe(): Boolean {
        val version = hold.release ?: return false
        if (!hold.on || hold.cancelled || version in told) return false
        if (!safe() || !mailReady()) return false
        val addresses = adminAddresses()
        val email = AccountEmails.updateReady(version, publicOrigin())
        var sent = 0
        for (address in addresses) {
            val delivery = mailer.send(address, email.subject, email.text, email.html, email.images)
            if (delivery ==
                Delivery.Sent
            ) {
                sent++
            } else {
                log.warnCoded("EMAIL_NOT_SENT", "update {} email not sent: {}", version, delivery)
            }
        }
        log.info("update {} is safe to install: told {} of {} administrator(s)", version, sent, addresses.size)
        if (sent > 0 || tries.merge(version, 1, Int::plus)!! >= TRIES) told += version
        return sent > 0
    }

    private companion object {
        /** Not for ever: a wrong password for the email account is not tried every minute. */
        const val TRIES = 5
    }
}
