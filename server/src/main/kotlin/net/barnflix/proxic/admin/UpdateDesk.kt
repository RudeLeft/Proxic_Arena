package net.barnflix.proxic.admin

import net.barnflix.proxic.auth.Delivery
import net.barnflix.proxic.auth.Mailer
import net.barnflix.proxic.room.Room
import net.barnflix.proxic.room.RoomStatus
import net.barnflix.proxic.warnCoded
import org.slf4j.LoggerFactory
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

// Spec 0146 — "Update coming": what the hold waits for, and telling the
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
) {
    private val log = LoggerFactory.getLogger(UpdateDesk::class.java)

    /** The releases the administrators have been told about. */
    private val told = ConcurrentHashMap.newKeySet<String>()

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
                        players = room.members.sortedBy { it.seatNumber }.joinToString(", ") { it.displayName },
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
     * when the email went out now.
     */
    fun tellIfSafe(): Boolean {
        val version = hold.release ?: return false
        if (!hold.on || hold.cancelled || version in told) return false
        if (!safe() || !mailReady()) return false
        told += version
        val addresses = adminAddresses()
        var sent = 0
        for (address in addresses) {
            val delivery = mailer.send(address, subject(version), text(version), html(version), emptyList())
            if (delivery ==
                Delivery.Sent
            ) {
                sent++
            } else {
                log.warnCoded("EMAIL_NOT_SENT", "update {} email not sent: {}", version, delivery)
            }
        }
        log.info("update {} is safe to install: told {} of {} administrator(s)", version, sent, addresses.size)
        return true
    }

    internal companion object {
        fun subject(version: String) = "Proxic Arena: update $version is ready, safe to update now"

        fun text(version: String) =
            "Update $version is ready, and it is safe to update now: " +
                "no games are being played and no rooms are open.\n\n" +
                "New rooms and games wait until the update is done. On Unraid: Docker, Compose, " +
                "Check for Updates, then Update Stack.\n"

        fun html(version: String) =
            "<p>Update <b>$version</b> is ready, and it is safe to update now: no games are being played " +
                "and no rooms are open.</p><p>New rooms and games wait until the update is done. On Unraid: " +
                "Docker, Compose, <b>Check for Updates</b>, then <b>Update Stack</b>.</p>"
    }
}
