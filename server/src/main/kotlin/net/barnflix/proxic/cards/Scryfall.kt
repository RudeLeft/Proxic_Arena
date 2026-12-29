package net.barnflix.proxic.cards

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import java.io.File
import java.io.IOException
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.time.Duration
import java.time.Instant
import java.util.concurrent.ExecutionException
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException

// Talking to Scryfall as its rules allow (AGENTS CARD-002).
//
// Every request carries an accurate User-Agent (Arena's name and version) and
// an Accept header. Card data comes from the bulk file, never card by card.
// Requests to the API host are spaced at least 100 ms apart (10 a second; the
// bulk-data and catalog routes are not search-type routes, whose limit is 2).
// A 429 stops every request, to any Scryfall host, for at least 30 seconds
// (longer when Scryfall's Retry-After says so, up to ten minutes); the request
// is then tried again, up to [TRIES] times. An answer that goes silent, or
// never ends, is given up. Any other failure is a failure: the caller
// records "could not check", never "nothing new".
//
// The unit tests give [api] a stand-in's address so they answer the same every
// run (a test-design choice; the owner's choice); a local stack may name one too
// (PROXIC_TEST_SCRYFALL_URL) or talk to Scryfall itself.

const val SCRYFALL_API = "https://api.scryfall.com"

/** Scryfall's catalogs the list keeps (card types, subtype lists, ability words): cards/scryfall-known.json's. */
val SCRYFALL_CATALOGS: List<String> get() = ScryfallKnown.catalogs

/**
 * A request to Scryfall (or the Comprehensive Rules) that did not give what
 * was asked; the message is the Admin line's plain words ("Scryfall didn't
 * answer", "the download stopped at 61%").
 */
class SourceFailed(
    message: String,
) : IOException(message)

/** Scryfall's description of its current bulk file. */
data class BulkFile(
    /** Scryfall's date for it (`updated_at`, as given). */
    val date: String,
    val downloadUri: String,
)

/** Waits between requests: the pace, and the 30 seconds after a 429. Shared by every request. */
class ScryfallGate(
    private val clock: () -> Instant = Instant::now,
    private val sleep: (Duration) -> Unit = { Thread.sleep(it.toMillis()) },
) {
    private var nextApiRequest: Instant = Instant.EPOCH
    private var quietUntil: Instant = Instant.EPOCH

    @Synchronized
    fun beforeRequest(api: Boolean) {
        val now = clock()
        val ready = if (api) maxOf(nextApiRequest, quietUntil) else quietUntil
        if (ready.isAfter(now)) sleep(Duration.between(now, ready))
        if (api) nextApiRequest = maxOf(clock(), ready).plus(API_SPACING)
    }

    @Synchronized
    fun tooMany(retryAfterSeconds: Long?) {
        val asked = Duration.ofSeconds((retryAfterSeconds ?: 0).coerceIn(0, MOST_QUIET.seconds))
        val wait = maxOf(QUIET, asked)
        quietUntil = clock().plus(wait)
    }

    companion object {
        val API_SPACING: Duration = Duration.ofMillis(100)
        val QUIET: Duration = Duration.ofSeconds(30)

        /** The longest one answer can hold up every request; a longer ask ends in a failure that is tried again. */
        val MOST_QUIET: Duration = Duration.ofMinutes(10)
    }
}

class Scryfall(
    /** Scryfall's API, or a stand-in's address. */
    private val api: String = SCRYFALL_API,
    private val userAgent: String,
    private val gate: ScryfallGate = ScryfallGate(),
    private val client: HttpClient =
        HttpClient
            .newBuilder()
            .connectTimeout(Duration.ofSeconds(TIMEOUT_SECONDS))
            .followRedirects(HttpClient.Redirect.NORMAL)
            .build(),
    private val patience: Patience = Patience(),
) {
    private val apiOrigin = origin(api)

    /** The `default_cards` file: its date and where to download it. */
    fun bulkFile(): BulkFile {
        val body = json(get("$api/bulk-data/default_cards", api = true, HttpResponse.BodyHandlers.ofString()))
        val date = (body["updated_at"] as? JsonPrimitive)?.content
        // Scryfall's answer named the file `download_uri` (a JSON array) until
        // December 2026; since then only `jsonl_download_uri` (one card a line, gzip).
        val uri =
            (body["jsonl_download_uri"] as? JsonPrimitive)?.content
                ?: (body["download_uri"] as? JsonPrimitive)?.content
        if (date.isNullOrBlank() ||
            uri.isNullOrBlank()
        ) {
            throw SourceFailed("Scryfall's answer gave no date or address for the card file")
        }
        if (!safeDownload(uri)) throw SourceFailed("Scryfall's card file address is not one of Scryfall's own")
        return BulkFile(date, uri)
    }

    /** One catalog's values; an empty or unreadable one is a failure. */
    fun catalog(name: String): List<String> {
        val body = json(get("$api/catalog/$name", api = true, HttpResponse.BodyHandlers.ofString()))
        val values = (body["data"] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.content }.orEmpty()
        if (values.isEmpty()) throw SourceFailed("Scryfall's $name list came empty")
        return values
    }

    /**
     * The bulk file (its [BulkFile.downloadUri]), or one card picture (a PNG
     * or an art crop from `cards.scryfall.io`), into [into], whole: a body
     * shorter than Scryfall said (Content-Length), or one that breaks off, is
     * a failure ("the download stopped at 61%"). [percent] hears how much is
     * in, as it comes. Kept as sent; gzip is read as gzip. Only an `https`
     * address (or the stand-in's own) is fetched.
     */
    fun download(
        url: String,
        into: File,
        percent: (Int) -> Unit = {},
    ) {
        if (!safeDownload(url)) throw SourceFailed("the download address is not one of Scryfall's own")
        into.parentFile.mkdirs()
        val response = get(url, api = false, HttpResponse.BodyHandlers.ofInputStream())
        val promised = response.headers().firstValueAsLong("Content-Length").orElse(-1)
        var got = 0L
        var said = -1

        fun stopped() =
            SourceFailed("the download stopped" + if (promised > 0) " at ${got * PERCENT / promised}%" else "")
        val broke =
            try {
                patience.watched(response.body()) { body ->
                    into.outputStream().use { out ->
                        val buffer = ByteArray(BUFFER)
                        while (got <= MOST_BYTES) {
                            val n = body.read(buffer)
                            if (n < 0) break
                            out.write(buffer, 0, n)
                            got += n
                            val now = if (promised > 0) (got * PERCENT / promised).toInt() else -1
                            if (now != said) percent(now.also { said = it })
                        }
                    }
                }
                null
            } catch (e: IOException) {
                e
            }
        val whole = promised < 0 || promised == got
        if (broke != null || !whole || got > MOST_BYTES) {
            throw stopped().apply { broke?.let(::initCause) }
        }
    }

    /** A plain text page (the Comprehensive Rules and their page): the same headers and the same 429 rule. */
    fun text(url: String): String = get(url, api = false, HttpResponse.BodyHandlers.ofString()).body()

    /** Scryfall's own files only, whatever address its answer gives. */
    private fun safeDownload(uri: String): Boolean {
        if (origin(uri) == apiOrigin) return true
        val host = runCatching { URI(uri).host }.getOrNull().orEmpty().lowercase()
        return uri.startsWith("https://") && (host.endsWith(".scryfall.io") || host.endsWith(".scryfall.com"))
    }

    private fun <T> get(
        url: String,
        api: Boolean,
        handler: HttpResponse.BodyHandler<T>,
    ): HttpResponse<T> {
        val request = request(url)
        repeat(TRIES) {
            gate.beforeRequest(api)
            val response = send(request, handler)
            when (response.statusCode()) {
                HTTP_OK -> {
                    return response
                }

                HTTP_TOO_MANY -> {
                    gate.tooMany(
                        response
                            .headers()
                            .firstValue("Retry-After")
                            .orElse(null)
                            ?.toLongOrNull(),
                    )
                }

                else -> {
                    throw SourceFailed("${who(request)} answered with an error (HTTP ${response.statusCode()})")
                }
            }
        }
        throw SourceFailed("${who(request)} kept asking us to slow down")
    }

    /** "Scryfall", or the other site's name (the Comprehensive Rules' page). */
    private fun who(request: HttpRequest): String {
        val host =
            request
                .uri()
                .host
                .orEmpty()
                .lowercase()
        val scryfall =
            origin(request.uri().toString()) == apiOrigin || host.endsWith("scryfall.com") ||
                host.endsWith("scryfall.io")
        return if (scryfall) "Scryfall" else host
    }

    private fun request(url: String): HttpRequest =
        try {
            HttpRequest
                .newBuilder(URI.create(url))
                .timeout(patience.answer)
                .header("User-Agent", userAgent)
                .header("Accept", ACCEPT)
                .GET()
                .build()
        } catch (e: IllegalArgumentException) {
            throw SourceFailed("the address $url is not usable (${e.javaClass.simpleName})")
        }

    private fun <T> send(
        request: HttpRequest,
        handler: HttpResponse.BodyHandler<T>,
    ): HttpResponse<T> {
        // The request's own time limit ends when the headers are in; this one holds until a text answer is whole.
        val answer = client.sendAsync(request, handler)
        val failure =
            try {
                return answer.get(patience.text.toMillis(), TimeUnit.MILLISECONDS)
            } catch (e: InterruptedException) {
                Thread.currentThread().interrupt()
                SourceFailed("the check was interrupted").apply { initCause(e) }
            } catch (e: ExecutionException) {
                SourceFailed("${who(request)} didn't answer").apply { initCause(e.cause) }
            } catch (e: TimeoutException) {
                SourceFailed("${who(request)} didn't answer").apply { initCause(e) }
            }
        answer.cancel(true)
        throw failure
    }

    private fun json(response: HttpResponse<String>): JsonObject =
        runCatching { Json.parseToJsonElement(response.body()).jsonObject }.getOrNull()
            ?: throw SourceFailed("Scryfall's answer could not be read")

    companion object {
        const val TRIES = 3
        private const val PERCENT = 100

        /** Several times the largest file asked for. */
        private const val MOST_BYTES = 4L * 1024 * 1024 * 1024
        private const val BUFFER = 64 * 1024
        private const val TIMEOUT_SECONDS = 30L
        private const val HTTP_OK = 200
        private const val HTTP_TOO_MANY = 429
        const val ACCEPT = "application/json;q=0.9,*/*;q=0.8"

        internal fun origin(url: String): String? =
            runCatching { URI.create(url) }.getOrNull()?.let { "${it.scheme}://${it.authority}" }
    }
}
