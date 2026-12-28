package net.barnflix.proxic.web

import io.ktor.server.application.createApplicationPlugin
import io.ktor.server.response.header

// Security headers and CSP.
//
// Cloudflare's own behaviour is left alone, and this adds protection
// against content-type sniffing, clickjacking and referrer leakage.
// Cloudflare already terminates TLS and sets HSTS; nothing here touches
// that.
//
// The CSP has to work with React, Vite's production output, same-origin
// APIs and WebSockets, and the card images Arena serves. It is never
// switched off globally because one dependency is awkward.

/**
 * The policy, with the reason for each relaxation.
 *
 * Every `'unsafe-*'` here is a liability, so each one states why it
 * exists and what would remove it.
 */
private val CONTENT_SECURITY_POLICY =
    listOf(
        // Nothing loads from anywhere else unless named below.
        "default-src 'self'",
        // Vite emits external script files, so no inline script is
        // needed and none is allowed. This is the directive that
        // actually stops injected markup from executing.
        "script-src 'self'",
        // 'unsafe-inline' is required for STYLE ATTRIBUTES, which React
        // produces from `style={{ ... }}` — the status indicator's
        // colour is one. It does not permit inline <script>.
        //
        // Removing it means moving those to classes; worth doing when
        // the UI settles, not worth a broken page now.
        "style-src 'self' 'unsafe-inline'",
        // Card art is same-origin. `data:` covers small generated
        // images; `blob:` the board bench's generated pictures
        // (/dev/bench, DevBenchPage `URL.createObjectURL`).
        "img-src 'self' data: blob:",
        // Same-origin API and WebSocket. A same-origin ws:// is covered
        // by 'self' in current browsers.
        "connect-src 'self'",
        "font-src 'self' data:",
        // No plugins, and no <base> element at all: no page uses one, so
        // 'none' shuts the door rather than leaving it open to same-origin.
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'self'",
        // Clickjacking, in its modern form. X-Frame-Options is also sent
        // below for older browsers.
        "frame-ancestors 'none'",
    ).joinToString("; ")

val SecurityHeaders =
    createApplicationPlugin(name = "SecurityHeaders") {
        onCallRespond { call ->
            // A response whose type is guessed is a response
            // that can be executed as something it is not.
            call.response.header("X-Content-Type-Options", "nosniff")

            // Clickjacking, for browsers predating frame-ancestors.
            call.response.header("X-Frame-Options", "DENY")

            // A deck id or asset hash in a Referer sent to another site
            // is a small leak that costs nothing to prevent.
            call.response.header("Referrer-Policy", "strict-origin-when-cross-origin")

            call.response.header("Content-Security-Policy", CONTENT_SECURITY_POLICY)
        }
    }

/** Exposed so a test can assert the policy's content directly. */
internal fun contentSecurityPolicy(): String = CONTENT_SECURITY_POLICY
