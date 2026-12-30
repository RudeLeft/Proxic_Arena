package net.barnflix.proxic.discord

import kotlinx.serialization.json.JsonObject
import net.barnflix.proxic.auth.accounts.Principal
import net.barnflix.proxic.base.PlayerLimit
import net.barnflix.proxic.base.warnCoded
import org.slf4j.LoggerFactory
import java.io.IOException
import java.net.URI
import java.net.URLEncoder
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.security.SecureRandom
import java.sql.SQLException
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.util.Base64
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

// The owner's choice: a player links their Discord account from the Account page, with Discord's
// own OAuth2 authorization code grant (checked 2026-12-06 against
// docs.discord.com/developers/topics/oauth2):
//
// - the page asks for a start: a `state` value, random, single-use, ten
//   minutes, tied to this player AND this signed-in session, and Discord's
//   authorize address (https://discord.com/oauth2/authorize, response_type
//   code, scope `identify` only, which "allows /users/@me without email";
//   never `email`);
// - Discord sends the player back to the redirect address with `code` and
//   `state` (the session cookie is SameSite=Lax, so it comes with that
//   top-level navigation);
// - the code is exchanged at {api}/oauth2/token (form-urlencoded only, the
//   client ID and Client Secret in the body), /users/@me read with the access
//   token, and only the Discord account's number, name and picture hash kept.
//   The access token is revoked at once and never stored.
//
// The client ID is the bot's application's ID (GET /applications/@me),
// so the owner pastes only the Client Secret.

/** How a link attempt ended, as the Account page's message says it (`?discord=`). */
enum class LinkOutcome(
    val word: String,
) {
    LINKED("linked"),
    CANCELLED("cancelled"),
    EXPIRED("expired"),
    TAKEN("taken"),
    FAILED("failed"),
}

/** The start of a link: Discord's page to send the player to, or why not. */
sealed interface LinkStart {
    data class Go(
        val url: String,
    ) : LinkStart

    data class Refused(
        val detail: String,
    ) : LinkStart
}

class DiscordLinking(
    private val links: DiscordLinks,
    /** The address Discord sends the player back to (Admin's box shows it for the Developer Portal). */
    val redirectUrl: () -> String,
    private val client: HttpClient = DiscordRest.defaultClient(),
    private val clock: Clock = Clock.systemUTC(),
) {
    private class Pending(
        val userId: UUID,
        val sessionId: UUID,
        val until: Instant,
        val config: DiscordConfig,
        val clientId: String,
    )

    private val log = LoggerFactory.getLogger(DiscordLinking::class.java)
    private val pending = ConcurrentHashMap<String, Pending>()
    private val random = SecureRandom()

    /** The client ID found for one running Discord's settings (asked of Discord once). */
    @Volatile private var clientId: Pair<DiscordConfig, String>? = null

    private val starts = PlayerLimit(burst = 10, refillEvery = Duration.ofSeconds(10))

    /** Discord's authorize page for this player, with a fresh state; [config] is the running Discord's. */
    fun start(
        who: Principal,
        config: DiscordConfig?,
    ): LinkStart {
        if (!starts.allow(who.user.userId)) return LinkStart.Refused("That was a lot at once. Try again in a minute.")
        if (config == null || !config.configured || config.clientSecret() == null) {
            return LinkStart.Refused("Linking Discord isn't switched on here yet.")
        }
        val id =
            clientId?.takeIf { it.first === config }?.second
                ?: get(config, "/applications/@me", "Bot ${config.token()}")
                    ?.str("id")
                    ?.also { clientId = config to it }
                ?: return LinkStart.Refused("Discord could not be reached. Try again in a minute.")
        val now = clock.instant()
        // One start at a time for a sign-in: a new one takes the old one's place.
        pending.values.removeIf { it.until.isBefore(now) || it.sessionId == who.sessionId }
        val bytes = ByteArray(STATE_BYTES).also(random::nextBytes)
        val state = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)
        pending[state] = Pending(who.user.userId, who.sessionId, now.plus(STATE_LIFE), config, id)
        val query =
            listOf(
                "response_type" to "code",
                "client_id" to id,
                "scope" to "identify",
                "state" to state,
                "redirect_uri" to redirectUrl(),
            ).joinToString("&") { (k, v) -> "$k=${enc(v)}" }
        return LinkStart.Go("${config.authorizeUrl}?$query")
    }

    /** Discord sent the player back: the link made, or why not. Never throws. */
    fun finish(
        who: Principal,
        code: String?,
        state: String?,
        error: String?,
    ): LinkOutcome {
        // Single use: taken out whatever happens next.
        val started = state?.let { pending.remove(it) }
        val ours =
            started != null &&
                started.userId == who.user.userId &&
                started.sessionId == who.sessionId &&
                !started.until.isBefore(clock.instant())
        return when {
            !ours -> LinkOutcome.EXPIRED
            error != null || code.isNullOrBlank() -> LinkOutcome.CANCELLED
            else -> exchange(who.user.userId, code, started!!.config, started.clientId)
        }
    }

    private fun exchange(
        userId: UUID,
        code: String,
        config: DiscordConfig,
        clientId: String,
    ): LinkOutcome {
        val secret = config.clientSecret() ?: return LinkOutcome.FAILED
        val token =
            post(
                config,
                "/oauth2/token",
                mapOf(
                    "grant_type" to "authorization_code",
                    "code" to code,
                    "redirect_uri" to redirectUrl(),
                    "client_id" to clientId,
                    "client_secret" to secret,
                ),
            )?.str("access_token") ?: return LinkOutcome.FAILED
        try {
            val me = get(config, "/users/@me", "Bearer $token") ?: return LinkOutcome.FAILED
            val discordId = me.str("id")?.takeIf { it.matches(SNOWFLAKE) } ?: return LinkOutcome.FAILED
            val name = me.str("global_name") ?: me.str("username") ?: "Discord"
            val linked = links.link(DiscordLink(userId, discordId, name, me.str("avatar")))
            return if (linked) LinkOutcome.LINKED else LinkOutcome.TAKEN
        } catch (failure: SQLException) {
            log.warnCoded("DISCORD_LINK_FAILED", "linking Discord: the save gave {}", failure.javaClass.simpleName)
            return LinkOutcome.FAILED
        } finally {
            // Nothing keeps the access token: Discord is told to forget it too.
            post(
                config,
                "/oauth2/token/revoke",
                mapOf("token" to token, "client_id" to clientId, "client_secret" to secret),
            )
        }
    }

    private fun post(
        config: DiscordConfig,
        path: String,
        form: Map<String, String>,
    ): JsonObject? =
        send(
            HttpRequest
                .newBuilder(URI.create(config.apiBase + path))
                .timeout(TIMEOUT)
                .header("Content-Type", "application/x-www-form-urlencoded")
                .header("User-Agent", DiscordRest.USER_AGENT)
                .POST(
                    HttpRequest.BodyPublishers.ofString(
                        form.entries.joinToString("&") { "${it.key}=${enc(it.value)}" },
                    ),
                ).build(),
        )

    /**
     * A GET: /users/@me with the player's access token, or the bot's own
     * application (GET /applications/@me, "the application object associated
     * with the requesting bot user", docs.discord.com resources/application),
     * whose ID is the OAuth2 client ID.
     */
    private fun get(
        config: DiscordConfig,
        path: String,
        authorization: String,
    ): JsonObject? =
        send(
            HttpRequest
                .newBuilder(URI.create(config.apiBase + path))
                .timeout(TIMEOUT)
                .header("Authorization", authorization)
                .header("User-Agent", DiscordRest.USER_AGENT)
                .GET()
                .build(),
        )

    /**
     * The answer when it was a 2xx JSON object; null otherwise, and the log
     * says which call and why: the address's path and the status
     * or the failure's kind. Never a body, a header or the rest of the
     * address: they hold the secret, the code or the token.
     */
    private fun send(request: HttpRequest): JsonObject? =
        try {
            val answer = client.send(request, HttpResponse.BodyHandlers.ofString())
            val body = if (answer.statusCode() in OK) parseJson(answer.body()) as? JsonObject else null
            if (body == null && answer.statusCode() !in OK) {
                failed(request, "status ${answer.statusCode()}")
            }
            body
        } catch (failure: IOException) {
            failed(request, failure.javaClass.simpleName)
            null
        } catch (failure: InterruptedException) {
            Thread.currentThread().interrupt()
            null
        }

    private fun failed(
        request: HttpRequest,
        why: String,
    ) = log.warnCoded("DISCORD_LINK_FAILED", "linking Discord: {} gave {}", request.uri().path, why)

    private companion object {
        const val STATE_BYTES = 32
        val STATE_LIFE: Duration = Duration.ofMinutes(10)
        val TIMEOUT: Duration = Duration.ofSeconds(10)
        val OK = 200..299
        val SNOWFLAKE = Regex("[0-9]{15,22}")

        fun enc(value: String): String = URLEncoder.encode(value, Charsets.UTF_8)
    }
}

/** A Discord user's picture: their own, else Discord's default for their ID. */
internal fun discordPicture(
    cdnBase: String,
    userId: String,
    avatar: String?,
): String {
    if (avatar != null) return "$cdnBase/avatars/$userId/$avatar.png?size=64"
    val index = ((userId.toLongOrNull() ?: 0L) ushr DEFAULT_SHIFT) % DEFAULT_PICTURES
    return "$cdnBase/embed/avatars/$index.png"
}

private const val DEFAULT_SHIFT = 22
private const val DEFAULT_PICTURES = 6
