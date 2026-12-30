package net.barnflix.proxic.setup

import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.time.Duration
import java.util.Base64
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

// Does the address an administrator typed reach THIS server? Saved wrong, it
// would lock everybody out, so the server asks the address a question only
// it can answer, over https, before saving.

class AddressCheck(
    /** For connecting, for the answer to begin, and for all of it to come. */
    private val wait: Duration = Duration.ofSeconds(10),
    private val client: HttpClient =
        HttpClient
            .newBuilder()
            .connectTimeout(wait)
            .followRedirects(HttpClient.Redirect.NEVER)
            .build(),
) {
    private val key = random(KEY_BYTES)

    /** This server's answer to [question] asked at [host]; another server, or this one restarted, gives another. */
    fun answer(
        question: String,
        host: String,
    ): String {
        val mac = Mac.getInstance(ALGORITHM)
        mac.init(SecretKeySpec(key, ALGORITHM))
        return encode(mac.doFinal("$question $host".toByteArray()))
    }

    /** Asks [origin]. False for no answer, no certificate, a redirect or another server. */
    fun reaches(origin: String): Boolean {
        val question = encode(random(KEY_BYTES))
        val request =
            HttpRequest
                .newBuilder(URI("$origin$ADDRESS_CHECK_PATH"))
                .timeout(wait)
                .POST(HttpRequest.BodyPublishers.ofString(question))
                .build()
        val right = answer(question, origin.substringAfter("://"))
        return runCatching {
            val response = client.send(request, HttpResponse.BodyHandlers.ofInputStream())
            // Only as much as the answer is long: the address may be anybody's.
            // The request's own limit ends where the answer begins, and one that then
            // goes silent would hold this for good: closing it ends the reading.
            CompletableFuture
                .delayedExecutor(wait.toMillis(), TimeUnit.MILLISECONDS)
                .execute { response.body().close() }
            response.body().use { response.statusCode() == OK && String(it.readNBytes(MOST)) == right }
        }.getOrDefault(false)
    }

    companion object {
        const val ADDRESS_CHECK_PATH = "/api/setup/address-check"

        /** The longest question answered. */
        const val MOST = 100
        private const val KEY_BYTES = 32
        private const val OK = 200
        private const val ALGORITHM = "HmacSHA256"
        private val secure = java.security.SecureRandom()

        private fun random(size: Int) = ByteArray(size).also(secure::nextBytes)

        private fun encode(bytes: ByteArray) = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)
    }
}
