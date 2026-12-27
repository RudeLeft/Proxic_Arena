package net.barnflix.proxic.lobby

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.JsonObject
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.hall.HallCache
import net.barnflix.proxic.web.slowWork
import org.slf4j.LoggerFactory
import java.time.Duration

/**
 * Tells every open page the standings: after a game or an account change,
 * and when only the clock or `arena-admin` changed them ([watch]).
 */
class StandingsDesk(
    private val hub: LobbyHub,
    private val hall: HallCache?,
    private val standings: () -> Standings?,
    /** The PLAYERS message as it stands now. */
    private val players: () -> JsonObject,
) {
    private val turns = Mutex()

    @Volatile
    private var told: Standings? = null

    /** One send at a time, each reading the newest, so an older answer never arrives last. */
    suspend fun tell() =
        turns.withLock {
            standings()?.let {
                told = it
                hub.broadcast(standingsMessage(it))
            }
        }

    /** A name, a picture or an account changed: the Players list again, and the standings. */
    suspend fun accountsChanged() {
        hall?.accountsMoved()
        hub.broadcast(players())
        tell()
    }

    /**
     * What nothing else announces: an account switched by `arena-admin`,
     * which is a program of its own, a season that ended, or a Belt that
     * fell due ([Standings.until] moves with both).
     */
    suspend fun look() {
        if (hall?.accountsMoved() == true) {
            accountsChanged()
        } else if (standings() != told) {
            tell()
        }
    }

    /** [look]s again and again, for as long as the server runs; one that fails is logged and the next goes on. */
    suspend fun watch(every: Duration = Duration.ofMinutes(1)) {
        while (true) {
            delay(every.toMillis())
            try {
                slowWork { look() }
            } catch (stopped: CancellationException) {
                throw stopped
            } catch (failed: Exception) {
                LoggerFactory
                    .getLogger(StandingsDesk::class.java)
                    .warnCoded("LOBBY_TIMER_FAILED", "the standings were not looked at; will look again", failed)
            }
        }
    }
}
