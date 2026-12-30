package net.barnflix.proxic.start

import io.ktor.server.routing.Route
import io.ktor.server.routing.application
import io.ktor.server.routing.route
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.signin.LoginThrottle
import net.barnflix.proxic.auth.signin.Sessions
import net.barnflix.proxic.auth.signin.SignInLog
import net.barnflix.proxic.auth.signin.installSignedInGate
import net.barnflix.proxic.setup.FirstAccount
import net.barnflix.proxic.setup.SETUP_POSTS
import net.barnflix.proxic.setup.installSetupSignposts
import net.barnflix.proxic.setup.setupRoutes
import java.io.File

// Who may come in without signing in. On a server started by one of the files
// in install/ (PROXIC_HOME_INSTALL) that is also whoever makes its first account.

internal fun Route.openTheDoor(
    config: ServerConfig,
    accounts: Accounts,
    sessions: Sessions,
    throttle: LoginThrottle,
    signIns: SignInLog,
) {
    val home = config.homeInstall
    application.installSignedInGate(
        sessions,
        File(config.staticRoot),
        alsoOpen = if (home) SETUP_POSTS else emptySet(),
    )
    if (!home) return
    config.address.load(accounts.dataSource)
    val first = FirstAccount(accounts, sessions, File(config.setupCodeFile.orEmpty()))
    application.installSetupSignposts(config.address, first)
    route("/api") { setupRoutes(config, first, throttle, signIns) }
}
