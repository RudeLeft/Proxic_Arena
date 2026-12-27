package net.barnflix.proxic.discord

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.longOrNull
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.discord.GatewayPayloads.OP_ACK
import net.barnflix.proxic.discord.GatewayPayloads.OP_DISPATCH
import net.barnflix.proxic.discord.GatewayPayloads.OP_HEARTBEAT
import net.barnflix.proxic.discord.GatewayPayloads.OP_HELLO
import net.barnflix.proxic.discord.GatewayPayloads.OP_INVALID_SESSION
import net.barnflix.proxic.discord.GatewayPayloads.OP_RECONNECT
import org.slf4j.Logger
import java.net.URI
import java.net.http.HttpClient
import java.net.http.WebSocket
import java.time.Duration
import java.util.concurrent.CompletionStage
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicLong

// Spec 0155 — the bot's live connection to Discord (its gateway), so the
// Voice Chat box can say who is in voice. Over the JDK's own WebSocket
// client; checked against Discord's gateway documentation on 2026-12-05:
//
// - intents GUILDS (1) + GUILD_VOICE_STATES (128) = 129. Neither is
//   privileged. GUILD_CREATE then carries the server's voice_states and the
//   members in voice (Discord: without GUILD_PRESENCES, members "will only
//   contain your bot and users in voice channels" -- exactly the people this
//   needs); VOICE_STATE_UPDATE says when anyone joins, leaves or moves, with
//   their member (name, picture). The privileged Server Members intent is
//   NOT needed.
// - Hello (op 10) -> heartbeat (op 1) every heartbeat_interval, the first
//   after a random part of it; no ACK (op 11) before the next beat means a
//   dead connection: close and resume.
// - Identify (op 2) is limited to 1000 a day, so a lost connection resumes
//   (op 6, resume_gateway_url) when Discord allows, and reconnects are
//   spaced out (RETRY_SECONDS).
// - Who is TALKING is not on this connection at all: Discord only sends
//   "speaking" (op 5) on a voice connection, which means the bot joining
//   the channel with end-to-end voice encryption (DAVE, required since
//   2026-03-01). Not built; see the spec's As built.
//
// Everything here runs on the WebSocket's own thread or its scheduler;
// nothing a player does waits on it.

class DiscordGateway(
    private val config: DiscordConfig,
    /** Where to connect (GET /gateway/bot); asked again on a fresh start. */
    private val gatewayUrl: () -> String,
    private val scheduler: ScheduledExecutorService,
    private val log: Logger,
    /** Who is in voice changed, or the connection came or went. */
    private val changed: () -> Unit,
    /** A channel was deleted in Discord (by anybody). */
    private val channelDeleted: (String) -> Unit = {},
    /** Discord sent the server afresh (a new session): channels may have changed meanwhile. */
    private val guildAgain: () -> Unit = {},
    private val client: HttpClient = HttpClient.newHttpClient(),
    /** The longest a connection may take to open and say hello. */
    private val helloWait: Duration = Duration.ofSeconds(30),
) {
    /** Who is in voice, as last told. */
    val voice = VoiceStates(config)

    /** Connected and told who is in voice: the list is live. */
    @Volatile
    var live: Boolean = false
        private set

    /** Why it is not connected, in words; null when it is. */
    @Volatile
    var problem: String? = null
        private set

    @Volatile private var socket: WebSocket? = null

    @Volatile private var stopped = false

    @Volatile private var sessionId: String? = null

    @Volatile private var resumeUrl: String? = null

    private val sequence = AtomicLong(-1)

    @Volatile private var acked = true

    /** The next beat; until the hello, the end of the wait for it. */
    @Volatile private var heartbeat: ScheduledFuture<*>? = null

    @Volatile private var failures = 0

    /** Bumped per connection, so a dead socket's late callbacks change nothing. */
    private val generation = AtomicLong()

    fun start() {
        scheduler.execute { connect(resume = false) }
    }

    fun stop() {
        stopped = true
        // Spec 0155 Amendment 1 — a stop is no longer only at shutdown (a
        // Save in Admin's Discord box replaces this connection): late
        // callbacks from this connection change nothing.
        generation.incrementAndGet()
        heartbeat?.cancel(false)
        socket?.sendClose(WebSocket.NORMAL_CLOSURE, "stopping")
    }

    private fun connect(resume: Boolean) {
        if (stopped) return
        val mine = generation.incrementAndGet()
        val base =
            try {
                resumeUrl?.takeIf { resume } ?: gatewayUrl()
            } catch (failure: DiscordFailure) {
                lost(mine, failure.message ?: "Discord did not answer.", resumable = false)
                return
            }
        val uri = URI.create("$base${if (base.contains('?')) "&" else "?"}v=10&encoding=json")
        socket = null
        heartbeat?.cancel(false)
        // No hello in time: given up, and tried again as any lost connection.
        val silent =
            Runnable {
                if (mine == generation.get()) {
                    socket?.abort()
                    lost(mine, "The live connection to Discord did not open.", resumable = false)
                }
            }
        heartbeat = scheduler.schedule(silent, helloWait.toMillis(), TimeUnit.MILLISECONDS)
        client
            .newWebSocketBuilder()
            .buildAsync(uri, Listener(mine, resume && sessionId != null))
            .whenComplete { ws, failure ->
                if (failure != null) {
                    // Next time a fresh start, from Discord's own address (a resume address can go stale).
                    lost(mine, "The live connection to Discord did not open.", resumable = false)
                } else {
                    if (mine == generation.get()) socket = ws
                    // Given up or stopped while it was opening: no connection is left behind.
                    if (mine != generation.get()) ws.abort()
                }
            }
    }

    /** The connection ended: the list is no longer live; try again after a wait. */
    private fun lost(
        of: Long,
        why: String,
        resumable: Boolean,
        fatal: Boolean = false,
    ) {
        if (of != generation.get()) return
        generation.incrementAndGet()
        heartbeat?.cancel(false)
        val wasLive = live
        live = false
        if (problem != why) log.warnCoded("DISCORD_FAILED", "Discord live connection: {}", why)
        problem = why
        if (wasLive) changed()
        if (fatal || stopped) return
        if (!resumable) {
            sessionId = null
            resumeUrl = null
        }
        val wait = RETRY_SECONDS[failures.coerceAtMost(RETRY_SECONDS.size - 1)]
        failures += 1
        runCatching { scheduler.schedule({ connect(resume = resumable) }, wait, TimeUnit.SECONDS) }
    }

    private fun send(
        ws: WebSocket,
        payload: JsonObject,
    ) {
        synchronized(ws) { ws.sendText(payload.toString(), true).join() }
    }

    private fun beat(
        of: Long,
        ws: WebSocket,
    ) {
        if (of != generation.get()) return
        if (!acked) {
            // Discord's "zombied connection": close it and resume.
            ws.abort()
            lost(of, "Discord stopped answering the live connection.", resumable = true)
            return
        }
        acked = false
        runCatching { send(ws, GatewayPayloads.heartbeat(sequence.get())) }
    }

    private fun handle(
        of: Long,
        ws: WebSocket,
        resuming: Boolean,
        message: JsonObject,
    ) {
        if (of != generation.get()) return
        message.int("s")?.let { sequence.set(it.toLong()) }
        when (message.int("op")) {
            OP_HELLO -> {
                val interval = (message.obj("d")?.get("heartbeat_interval") as? JsonPrimitive)?.longOrNull
                hello(of, ws, resuming, interval ?: DEFAULT_INTERVAL)
            }

            OP_ACK -> {
                acked = true
            }

            OP_HEARTBEAT -> {
                runCatching { send(ws, GatewayPayloads.heartbeat(sequence.get())) }
            }

            OP_RECONNECT, OP_INVALID_SESSION -> {
                // Reconnect: resume. Invalid session: resume only when Discord says it can be.
                val resumable =
                    message.int("op") == OP_RECONNECT || (message["d"] as? JsonPrimitive)?.booleanOrNull == true
                ws.abort()
                lost(of, "Discord asked the bot to connect again.", resumable = resumable)
            }

            OP_DISPATCH -> {
                message.obj("d")?.let { dispatch(message.str("t"), it) }
            }
        }
    }

    private fun hello(
        of: Long,
        ws: WebSocket,
        resuming: Boolean,
        interval: Long,
    ) {
        acked = true
        heartbeat?.cancel(false)
        val first = (interval * Math.random()).toLong()
        heartbeat = scheduler.scheduleAtFixedRate({ beat(of, ws) }, first, interval, TimeUnit.MILLISECONDS)
        send(
            ws,
            if (resuming) {
                GatewayPayloads.resume(config.token(), sessionId, sequence.get())
            } else {
                GatewayPayloads.identify(config.token())
            },
        )
    }

    private fun dispatch(
        type: String?,
        d: JsonObject,
    ) {
        val ours = (d.str("guild_id") ?: d.str("id")) == config.guildId
        when {
            type == "READY" -> {
                sessionId = d.str("session_id")
                resumeUrl = d.str("resume_gateway_url")
            }

            type == "RESUMED" -> {
                becameLive()
            }

            !ours -> {
                Unit
            }

            type == "GUILD_CREATE" -> {
                voice.load(d)
                guildAgain()
                becameLive()
            }

            type == "VOICE_STATE_UPDATE" -> {
                if (voice.update(d)) changed()
            }

            type == "CHANNEL_DELETE" -> {
                d.str("id")?.let(channelDeleted)
            }

            type == "GUILD_DELETE" -> {
                live = false
                problem = "Discord says the server is unavailable."
                changed()
            }
        }
    }

    private fun becameLive() {
        failures = 0
        problem = null
        live = true
        changed()
    }

    private inner class Listener(
        private val of: Long,
        private val resuming: Boolean,
    ) : WebSocket.Listener {
        private val text = StringBuilder()

        override fun onText(
            ws: WebSocket,
            data: CharSequence,
            last: Boolean,
        ): CompletionStage<*>? {
            text.append(data)
            if (last) {
                val whole = text.toString()
                text.setLength(0)
                val message = runCatching { Json.parseToJsonElement(whole) as? JsonObject }.getOrNull()
                if (message != null) {
                    try {
                        handle(of, ws, resuming, message)
                    } catch (failure: RuntimeException) {
                        log.warnCoded("DISCORD_FAILED", "Discord live connection: a message could not be read", failure)
                    }
                }
            }
            ws.request(1)
            return null
        }

        override fun onClose(
            ws: WebSocket,
            statusCode: Int,
            reason: String,
        ): CompletionStage<*>? {
            val fatal = statusCode in FATAL_CLOSES
            val why =
                when (statusCode) {
                    AUTHENTICATION_FAILED -> "Discord refused the bot's key. Paste a new one."
                    DISALLOWED_INTENTS -> "Discord refused what the bot asked to see (its intents)."
                    else -> "The live connection to Discord closed ($statusCode)."
                }
            lost(of, why, resumable = statusCode !in FRESH_START_CLOSES && !fatal, fatal = fatal)
            return null
        }

        override fun onError(
            ws: WebSocket,
            error: Throwable,
        ) {
            lost(of, "The live connection to Discord failed (${error.javaClass.simpleName}).", resumable = true)
        }
    }

    companion object {
        private const val DEFAULT_INTERVAL = 41_250L
        private const val AUTHENTICATION_FAILED = 4004
        private const val DISALLOWED_INTENTS = 4014

        /** Discord's close codes after which reconnecting cannot help. */
        private val FATAL_CLOSES = setOf(AUTHENTICATION_FAILED, 4010, 4011, 4012, 4013, DISALLOWED_INTENTS)

        /** Closes after which the session cannot be resumed (a fresh Identify instead). */
        private val FRESH_START_CLOSES = setOf(4007, 4009)

        /** Seconds between tries; the last repeats (Identify is limited to 1000 a day). */
        private val RETRY_SECONDS = longArrayOf(1, 5, 15, 30, 60)
    }
}
