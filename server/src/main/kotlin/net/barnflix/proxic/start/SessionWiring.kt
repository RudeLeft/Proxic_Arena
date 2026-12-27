package net.barnflix.proxic.start

import io.ktor.server.application.ApplicationStopped
import io.ktor.server.application.log
import io.ktor.server.routing.Route
import io.ktor.server.routing.application
import net.barnflix.proxic.auth.links.OldLinks
import net.barnflix.proxic.auth.signin.LoginThrottle
import net.barnflix.proxic.auth.signin.SessionMaintenance
import net.barnflix.proxic.auth.signin.Sessions
import net.barnflix.proxic.auth.signin.SignInLog

// The sweep of ended sessions, old sign-in records and dead links, on its timer.

/** §3.90 -- expired rows are swept on a timer; PHASE_07 adds old sign-in records. */
internal fun Route.startSessionMaintenance(
    sessions: Sessions,
    throttle: LoginThrottle,
    signIns: SignInLog,
    oldLinks: OldLinks,
) {
    val maintenance =
        SessionMaintenance(
            sessions,
            throttle,
            application.log,
            alsoSweep =
                mapOf(
                    "old sign-in records" to { signIns.purge() },
                    // Spec 0246 — links that ended over 30 days ago; counts only, never an address.
                    "ended links" to {
                        val gone = oldLinks.purge()
                        if (gone.isNotEmpty()) {
                            application.log.info(
                                "deleted links that ended over 30 days ago: {}",
                                gone,
                            )
                        }
                    },
                ),
        )
    maintenance.start()
    application.monitor.subscribe(ApplicationStopped) {
        maintenance.stop()
    }
}
