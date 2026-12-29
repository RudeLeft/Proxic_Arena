package net.barnflix.proxic.base

import kotlinx.coroutines.time.delay
import java.time.Duration
import java.time.Instant
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

/**
 * How often one player may do a thing: [burst] at once, then one more every
 * [refillEvery]. A token bucket rather than a fixed window, because people
 * are bursty: three quick chat lines while arranging a game is normal,
 * thirty is not.
 *
 * In-process and per player, cleared by time (as LoginThrottle is): the one
 * limiter of the chat, the sockets and the busy addresses, each with
 * its own numbers, all far above what a person does.
 */
class PlayerLimit(
    private val burst: Int = 5,
    private val refillEvery: Duration = Duration.ofSeconds(2),
    private val clock: () -> Instant = Instant::now,
) {
    private data class Bucket(
        val tokens: Int,
        val lastRefill: Instant,
    )

    private val buckets = ConcurrentHashMap<UUID, Bucket>()

    /** True when this may be done; consumes a token. */
    fun allow(userId: UUID): Boolean {
        val now = clock()
        var allowed = false
        // One step: two of a player's tabs never spend the same token.
        buckets.compute(userId) { _, kept ->
            val bucket = kept ?: Bucket(burst, now)
            val refills = Duration.between(bucket.lastRefill, now).dividedBy(refillEvery).coerceAtMost(burst.toLong())
            val tokens = (bucket.tokens + refills.toInt()).coerceAtMost(burst)
            allowed = tokens > 0
            Bucket((tokens - 1).coerceAtLeast(0), if (refills > 0) now else bucket.lastRefill)
        }
        return allowed
    }

    /** Waits, holding no thread, until this may be done: nothing is refused or lost, only slowed. */
    suspend fun waitTurn(userId: UUID) {
        while (!allow(userId)) delay(refillEvery)
    }
}
