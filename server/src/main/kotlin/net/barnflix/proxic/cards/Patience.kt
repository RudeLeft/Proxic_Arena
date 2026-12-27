package net.barnflix.proxic.cards

import java.io.FilterInputStream
import java.io.InputStream
import java.time.Duration
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit

/**
 * How long [Scryfall] waits for another site. The HTTP client's own limit
 * ends when an answer's headers are in, so a connection that goes silent
 * after them would hold its thread for good.
 */
class Patience(
    /** Until an answer begins. */
    val answer: Duration = Duration.ofMinutes(1),
    /** Until a text answer (a catalog, the rules) is in whole. */
    val text: Duration = Duration.ofMinutes(5),
    /** Between two pieces of a download. */
    private val silence: Duration = Duration.ofMinutes(1),
    /** Until a download is in whole. */
    private val download: Duration = Duration.ofMinutes(30),
) {
    /** [read] with [body], which is closed after it, or as soon as it is silent or takes too long: the read fails. */
    fun <T> watched(
        body: InputStream,
        read: (InputStream) -> T,
    ): T {
        val began = System.nanoTime()
        val heard = Heard(body)
        val every = (silence.toMillis() / LOOKS).coerceAtLeast(1)
        val watch =
            clock.scheduleWithFixedDelay({
                val now = System.nanoTime()
                if (now - heard.last > silence.toNanos() || now - began > download.toNanos()) {
                    runCatching { body.close() }
                }
            }, every, every, TimeUnit.MILLISECONDS)
        try {
            return heard.use(read)
        } finally {
            watch.cancel(false)
        }
    }

    /** [body], and when a piece of it last came. */
    private class Heard(
        body: InputStream,
    ) : FilterInputStream(body) {
        @Volatile var last = System.nanoTime()
            private set

        override fun read(
            into: ByteArray,
            from: Int,
            most: Int,
        ): Int = super.read(into, from, most).also { last = System.nanoTime() }
    }

    private companion object {
        const val LOOKS = 4
        val clock: ScheduledExecutorService =
            Executors.newSingleThreadScheduledExecutor {
                Thread(it, "proxic-download-watch").apply { isDaemon = true }
            }
    }
}
