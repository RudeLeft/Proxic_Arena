package net.barnflix.proxic.start

import io.ktor.http.*
import io.ktor.server.application.*
import io.ktor.server.request.*
import io.ktor.server.response.*
import io.ktor.server.routing.*
import net.barnflix.proxic.Dependencies
import net.barnflix.proxic.auth.accounts.Role
import net.barnflix.proxic.auth.signin.SIGNED_IN
import net.barnflix.proxic.auth.signin.installSignedInGate
import net.barnflix.proxic.base.PlayerWords
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.web.ErrorWords
import net.barnflix.proxic.web.Liveness
import net.barnflix.proxic.web.OWN_NOT_FOUND_WORDS
import net.barnflix.proxic.web.PlayerVersionInfo
import net.barnflix.proxic.web.VersionInfo
import net.barnflix.proxic.web.onSlowThreads
import net.barnflix.proxic.web.resolveStaticFile
import net.barnflix.proxic.web.respondError
import net.barnflix.proxic.web.respondPage
import net.barnflix.proxic.web.routedPath
import net.barnflix.proxic.web.systemWebSocket
import java.io.File

// The routes that need no database: health, version, status and the built pages. It mounts the rest too.

internal fun Application.installRoutes(
    config: ServerConfig,
    dependencies: Dependencies,
) {
    val health = dependencies.health
    routing {
        route("/api") {
            // §1.23 — alive, regardless of dependencies.
            get("/health/live") {
                call.respond(Liveness())
            }

            // §1.24 — can we actually do our job right now?
            get("/health/ready") {
                val result = health.readiness()
                val code =
                    if (result.status == "ok") {
                        HttpStatusCode.OK
                    } else {
                        HttpStatusCode.ServiceUnavailable
                    }
                call.respond(code, result)
            }

            // §1.25. Spec 0114: the engine fields go to an administrator
            // only. With no database there are no accounts and no gate
            // (Phase 1's foundation server), so everything is answered.
            get("/version") {
                val signedIn = call.attributes.getOrNull(SIGNED_IN)
                if (signedIn == null || signedIn.user.role == Role.ADMIN) {
                    call.respond(VersionInfo())
                } else {
                    call.respond(PlayerVersionInfo())
                }
            }

            // §1.26 — never secrets, never traces.
            get("/system/status") {
                call.respond(health.systemStatus())
            }
        }

        // §1.29 — infrastructure WebSocket. No Magic messages.
        // §1.29 handler lives in its own function: detekt was
        // right that installRoutes had grown past readable.
        systemWebSocket(config)

        // PHASE_02 onwards — everything that needs a database.
        // Registered only when one exists: every route in there
        // needs it, and a 404 is a better answer than a 500 for a
        // server that was never configured to store anything.
        //
        // Its own function because detekt was right that
        // installRoutes had grown past readable -- for the third
        // time, which is the point at which the seam is real.
        // Spec 0241 -- every route under /api, whoever adds it: no database
        // query, password or deck check holds a request thread.
        route("/api") { onSlowThreads() }
        dependencies.database?.let { databaseRoutes(config, it, health) }

        // §1.27 — production static serving. In development Vite
        // serves the app and proxies here (§1.28), so this directory
        // legitimately does not exist and must not break startup.
        val staticDir = File(config.staticRoot)
        val indexHtml = File(staticDir, "index.html")

        // SPA fallback. React owns /play and /settings; there is no
        // file at either path, and a 404 would be wrong.
        //
        // The guard is the point: Ktor picks this wildcard for an
        // unmatched /api/* or /ws/* path too, and answering those with
        // index.html would hand a client HTML where it expected JSON
        // and turn a typo'd endpoint into a silent, confusing success.
        get("{...}") {
            // Spec 0241: as the gates read it (routing has already refused
            // an address whose codes cannot be read).
            val path = call.routedPath().orEmpty()
            if (path.startsWith("/api") || path.startsWith("/ws")) {
                call.respondError(HttpStatusCode.NotFound, "NOT_FOUND", ErrorWords.NO_PAGE)
                return@get
            }
            // A real built file (/assets/index-abc.js, /favicon.ico)
            // is served as itself; everything else is a client-side
            // route and gets the app.
            val file = resolveStaticFile(staticDir, path)
            if (file != null) {
                if (file.name == "index.html") call.respondPage(file) else call.respondFile(file)
            } else if (path.startsWith("/assets/")) {
                // A MISSING build asset must 404. Falling back to
                // index.html here answers a script request with HTML,
                // and the browser reports it as a syntax error in the
                // bundle -- a stale cached page looks like a code bug.
                // Spec 0060: it says no-store (installSignedInGate), so no
                // browser or cache keeps the failure.
                // Owner 2026-11-29: mostly a script or stylesheet a page
                // left open across an update still names, so a picture
                // keeps the picture words and anything else says reload.
                call.attributes.put(OWN_NOT_FOUND_WORDS, Unit)
                call.respondError(HttpStatusCode.NotFound, "NOT_FOUND", PlayerWords.missingAsset(path))
            } else if (indexHtml.isFile) {
                // The page names THIS build's scripts by their hashed
                // names; a cached copy names the last build's, and a
                // player kept the old screens after an update
                // (2026-10-21). Always asked for again; the hashed
                // scripts themselves may be kept for ever.
                // P11-E3: with an ETag, so an unchanged page is a 304.
                call.respondPage(indexHtml)
            } else {
                // Honest about WHY, per §1.71: the frontend was never
                // built, which is not the same as a missing route. Where it
                // was looked for is the owner's to know (spec 0241).
                log.warnCoded("FRONTEND_NOT_BUILT", "no built frontend at {}", config.staticRoot)
                call.respondError(
                    HttpStatusCode.ServiceUnavailable,
                    "FRONTEND_NOT_BUILT",
                    "This page isn't working right now. Try again in a moment.",
                )
            }
        }
    }
}
