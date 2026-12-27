package net.barnflix.proxic.admin.update

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.base.warnCoded
import org.slf4j.LoggerFactory
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.time.Duration
import java.time.Instant
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit

// Spec 0146 — the server notices a release (owner: "Yes, automatic").
//
// Every few minutes (PROXIC_RELEASE_CHECK_MINUTES, 10 by default, 0 = never;
// off in tests unless set) the server asks GitHub for the newest PUBLISHED
// release of this project (`/releases/latest` leaves drafts and pre-releases
// out). A version newer than its own turns the automatic hold on; the same
// or older turns it off. The request carries nothing about the server or its
// players: a fixed address, a generic User-Agent (GitHub requires one) and,
// after the first answer, the ETag GitHub gave, so an unchanged answer is a
// 304 that does not count against the hourly limit (60 an hour without a
// token; this makes 6). A refusal for the rate limit waits until GitHub's
// reset time. Any failure leaves the hold as it was and logs one line.
//
// The same timer tells the administrators, once a minute, when the hold
// has made it safe (UpdateDesk.tellIfSafe).

const val RELEASES_LATEST_URL = "https://api.github.com/repos/RudeLeft/Proxic_Arena/releases/latest"

/** "1.83.0" or "v1.83.0" as three numbers; null when it is not a version. */
internal fun versionNumbers(text: String): List<Int>? =
    Regex("""^v?(\d+)\.(\d+)\.(\d+)""")
        .find(text.trim())
        ?.groupValues
        ?.drop(1)
        ?.map { it.toInt() }

/** True when [candidate] is a newer version than [current]; false when either is not a version. */
internal fun isNewer(
    candidate: String,
    current: String,
): Boolean {
    val a = versionNumbers(candidate) ?: return false
    val b = versionNumbers(current) ?: return false
    return a.zip(b).firstOrNull { (x, y) -> x != y }?.let { (x, y) -> x > y } ?: false
}

/** What one answer from GitHub said. */
sealed interface ReleaseAnswer {
    /** The newest published release's version ("1.83.0"). */
    data class Latest(
        val version: String,
    ) : ReleaseAnswer

    /** Nothing changed since the last answer (304). */
    data object Unchanged : ReleaseAnswer

    /** No answer this time; the hold stays as it was. */
    data class Failed(
        val why: String,
        /** GitHub's rate-limit reset, when it said so: no asking before then. */
        val quietUntil: Instant? = null,
    ) : ReleaseAnswer
}

/** Reads one release out of GitHub's JSON; null when it is not a published release with a version. */
internal fun releaseVersion(body: String): String? {
    val release = runCatching { Json.parseToJsonElement(body).jsonObject }.getOrNull() ?: return null
    if (release.flag("draft") || release.flag("prerelease")) return null
    val tag = release["tag_name"]?.jsonPrimitive?.content ?: return null
    val numbers = versionNumbers(tag) ?: return null
    return numbers.joinToString(".")
}

private fun JsonObject.flag(name: String) = this[name]?.jsonPrimitive?.booleanOrNull == true

/** GitHub over HTTPS, with the ETag kept between asks. */
class GitHubReleases(
    private val url: String = RELEASES_LATEST_URL,
    private val client: HttpClient =
        HttpClient
            .newBuilder()
            .connectTimeout(Duration.ofSeconds(TIMEOUT_SECONDS))
            .followRedirects(HttpClient.Redirect.NORMAL)
            .build(),
) {
    @Volatile
    private var etag: String? = null

    fun ask(): ReleaseAnswer =
        try {
            val request =
                HttpRequest
                    .newBuilder(URI.create(url))
                    .timeout(Duration.ofSeconds(TIMEOUT_SECONDS))
                    .header("Accept", "application/vnd.github+json")
                    .header("X-GitHub-Api-Version", "2022-11-28")
                    .header("User-Agent", "proxic-arena-release-check")
                    .apply { etag?.let { header("If-None-Match", it) } }
                    .GET()
                    .build()
            val response = client.send(request, HttpResponse.BodyHandlers.ofString())
            answer(response.statusCode(), response.body(), response.headers().firstValue("ETag").orElse(null)) {
                response.headers().firstValue(it).orElse(null)
            }
        } catch (e: java.io.IOException) {
            ReleaseAnswer.Failed("GitHub could not be reached (${e.javaClass.simpleName})")
        } catch (e: InterruptedException) {
            Thread.currentThread().interrupt()
            ReleaseAnswer.Failed("interrupted (${e.javaClass.simpleName})")
        } catch (e: IllegalArgumentException) {
            ReleaseAnswer.Failed("the release address is not usable (${e.javaClass.simpleName})")
        }

    private fun answer(
        status: Int,
        body: String,
        newEtag: String?,
        header: (String) -> String?,
    ): ReleaseAnswer =
        when {
            status == HTTP_NOT_MODIFIED -> {
                ReleaseAnswer.Unchanged
            }

            status == HTTP_OK -> {
                val version = releaseVersion(body)
                if (version == null) {
                    ReleaseAnswer.Failed("the newest release has no version number")
                } else {
                    etag = newEtag
                    ReleaseAnswer.Latest(version)
                }
            }

            status == HTTP_FORBIDDEN || status == HTTP_TOO_MANY -> {
                val reset = header("x-ratelimit-reset")?.toLongOrNull()?.let(Instant::ofEpochSecond)
                val retry = header("retry-after")?.toLongOrNull()?.let { Instant.now().plusSeconds(it) }
                ReleaseAnswer.Failed("GitHub said to wait (HTTP $status)", retry ?: reset)
            }

            else -> {
                ReleaseAnswer.Failed("GitHub answered HTTP $status")
            }
        }

    private companion object {
        const val TIMEOUT_SECONDS = 20L
        const val HTTP_OK = 200
        const val HTTP_NOT_MODIFIED = 304
        const val HTTP_FORBIDDEN = 403
        const val HTTP_TOO_MANY = 429
    }
}

/**
 * Spec 0146 — asks [ask] for the newest release every [every], and the
 * desk whether it is safe every minute. [checkOnce] is the whole of one ask,
 * for tests.
 */
class ReleaseCheck(
    private val ownVersion: String,
    private val hold: UpdateWaiting,
    private val ask: () -> ReleaseAnswer,
    private val every: Duration = Duration.ofMinutes(DEFAULT_MINUTES),
    private val desk: UpdateDesk? = null,
    private val clock: () -> Instant = Instant::now,
) {
    private val log = LoggerFactory.getLogger(ReleaseCheck::class.java)

    @Volatile
    private var quietUntil: Instant? = null

    /** The newest published version GitHub gave, once it has answered. */
    @Volatile
    var latest: String? = null
        private set

    private val executor: ScheduledExecutorService =
        Executors.newSingleThreadScheduledExecutor { runnable ->
            Thread(runnable, "proxic-release-check").apply { isDaemon = true }
        }

    fun start() {
        log.info("release check: every {} minute(s); this server is {}", every.toMinutes(), ownVersion)
        executor.scheduleWithFixedDelay(::checkQuietly, FIRST_ASK_SECONDS, every.seconds, TimeUnit.SECONDS)
        desk?.let { executor.scheduleWithFixedDelay({ tellQuietly(it) }, 1, 1, TimeUnit.MINUTES) }
    }

    fun stop() {
        executor.shutdownNow()
    }

    /** One ask. True when the hold changed. */
    fun checkOnce(): Boolean {
        quietUntil?.let { if (clock().isBefore(it)) return false }
        return when (val answer = ask()) {
            is ReleaseAnswer.Latest -> {
                latest = answer.version
                val newer = answer.version.takeIf { isNewer(it, ownVersion) }
                runBlocking { hold.releaseFound(newer) }.also { changed ->
                    if (changed) {
                        log.info(
                            "release check: newest release {}, this server {}",
                            answer.version,
                            ownVersion,
                        )
                    }
                }
            }

            ReleaseAnswer.Unchanged -> {
                false
            }

            is ReleaseAnswer.Failed -> {
                quietUntil = answer.quietUntil
                log.info("release check: no answer this time: {}", answer.why)
                false
            }
        }
    }

    /** Spec 0241 -- a failure to tell was dropped: the update waited on and the log said nothing. */
    private fun tellQuietly(desk: UpdateDesk) {
        runCatching { desk.tellIfSafe() }
            .onFailure { log.warnCoded("RELEASE_CHECK_FAILED", "safe-to-update check failed; will try again", it) }
    }

    private fun checkQuietly() {
        // scheduleWithFixedDelay stops for good if the task throws.
        runCatching {
            checkOnce()
        }.onFailure { log.warnCoded("RELEASE_CHECK_FAILED", "release check failed; will try again", it) }
    }

    companion object {
        const val DEFAULT_MINUTES = 10L
        private const val FIRST_ASK_SECONDS = 30L
    }
}
