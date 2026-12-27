package net.barnflix.proxic.auth.accounts

import kotlinx.coroutines.CancellationException
import net.barnflix.proxic.base.warnCoded
import org.slf4j.LoggerFactory
import java.util.UUID
import java.util.concurrent.CopyOnWriteArrayList

/**
 * Something about an account that other players see changed -- a display
 * name or an avatar (spec 0006). The lobby listens, and sends everybody
 * the Players list again, so nobody needs a reload to see it.
 */
class AccountChanges {
    private val log = LoggerFactory.getLogger(AccountChanges::class.java)
    private val listeners = CopyOnWriteArrayList<suspend () -> Unit>()
    private val renameListeners = CopyOnWriteArrayList<suspend (UUID) -> Unit>()

    fun onChange(listener: suspend () -> Unit) {
        listeners += listener
    }

    suspend fun changed() {
        listeners.forEach { listener -> quietly { listener() } }
    }

    /** Spec 0041 Amendment 3 — an administrator renamed this player: tell them, if they are here. */
    fun onRenamed(listener: suspend (UUID) -> Unit) {
        renameListeners += listener
    }

    suspend fun renamed(userId: UUID) {
        renameListeners.forEach { listener -> quietly { listener(userId) } }
    }

    /**
     * The change is saved, so a page that could not be told costs the news
     * and nothing else; the log says so (spec 0241: it used to say nothing).
     */
    private suspend fun quietly(tell: suspend () -> Unit) {
        try {
            tell()
        } catch (stopped: CancellationException) {
            throw stopped
        } catch (failed: Exception) {
            log.warnCoded("ACCOUNT_CHANGE_UNTOLD", "an account changed and the pages were not told", failed)
        }
    }
}
