package net.barnflix.proxic.web

import io.ktor.server.application.ApplicationCallPipeline
import io.ktor.server.routing.Route
import io.ktor.server.routing.intercept
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

// Spec 0241 -- slow work leaves the request threads.
//
// A request starts on one of the web server's few threads, which many
// connections share. A database query, a password check (slow on purpose) or
// a deck check (a whole card checker started) that runs there holds up
// everything else waiting for that thread: one slow database froze another
// player's game on 2026-11-27 (AuthGates `authenticateOffLoop`). Each route
// was then to hand its own slow work over, and most never did.

/**
 * [block] on the threads kept for work that waits, and back. The caller
 * waits for it, so what is saved, sent and answered stays in the order it is
 * written in.
 */
suspend fun <T> slowWork(block: suspend CoroutineScope.() -> T): T = withContext(Dispatchers.IO, block)

/**
 * Every handler under this route runs as [slowWork], the ones added later
 * too: nobody has to remember. The whole handler moves, not its slow parts,
 * so it is still one thing after another for its own request.
 */
fun Route.onSlowThreads() {
    intercept(ApplicationCallPipeline.Setup) { slowWork { proceed() } }
}
