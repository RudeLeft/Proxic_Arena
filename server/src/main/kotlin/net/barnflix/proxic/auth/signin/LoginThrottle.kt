package net.barnflix.proxic.auth.signin

import net.barnflix.proxic.auth.accounts.SignInNames
import java.net.Inet6Address
import java.net.InetAddress
import java.time.Duration
import java.time.Instant
import java.util.concurrent.ConcurrentHashMap

/**
 * Login attempt throttling.
 *
 * In-process and in-memory: at this project's scale — five concurrent
 * matches, two players — adding Redis to count login failures would be more
 * moving parts than the thing they protect.
 *
 * Never a permanent lockout. A failed-login counter that locks an account
 * is a denial-of-service tool handed to anyone who knows an email: they
 * cannot get in, but they can keep the owner out indefinitely. This
 * throttles and then forgets.
 *
 * Counted per (source, normalized email) pair, so one attacker hammering
 * one account cannot lock out everyone else from that address, and cannot
 * lock one account from every address. With [perSource], a source is counted
 * by itself too: one that tries a new email each time is slowed as well.
 */
class LoginThrottle(
    private val maxAttempts: Int = 10,
    window: Duration = Duration.ofMinutes(15),
    /** Wrong guesses one source may make in a [window], over every email; null counts emails only. */
    private val perSource: Int? = null,
    clock: () -> Instant = Instant::now,
) {
    private val counts = Counts(window, clock)

    /**
     * Counts a guess BEFORE it is checked, or answers the seconds to wait.
     * The check is slow on purpose: counted after it, any number of guesses
     * sent together were all let in. A right password clears the count
     * ([recordSuccess]); a check that never happened is given back ([giveBack]).
     */
    fun begin(
        source: String,
        email: String,
    ): Long? {
        val limits = limits(source, email)
        for ((at, limit) in limits.withIndex()) {
            val (key, most) = limit
            val wait = counts.add(key, most) ?: continue
            // Refused by this one, so it was no guess for the ones before; but asking counts as asking.
            limits.take(at).filter { it.first != everyCheck(source) }.forEach { counts.takeOff(it.first) }
            return wait
        }
        return null
    }

    /** A guess [begin] counted that could not be checked (the database did not answer). */
    fun giveBack(
        source: String,
        email: String,
    ) {
        counts.takeOff(keyOf(source, email))
        counts.takeOff(anyEmail(source))
    }

    /** True once for each limit [begin] refuses by: the first refusal is written down, not every one after it. */
    fun firstRefusal(
        source: String,
        email: String,
    ): Boolean = limits(source, email).count { (key, most) -> counts.firstFull(key, most) } > 0

    /** Seconds the caller must wait, or null when it may proceed. */
    fun retryAfter(
        source: String,
        email: String,
    ): Long? = counts.waitFor(keyOf(source, email), maxAttempts)

    fun recordFailure(
        source: String,
        email: String,
    ) {
        counts.add(keyOf(source, email), Int.MAX_VALUE)
    }

    /**
     * Clear the counter after a successful login.
     *
     * Without this, someone who mistypes nine times and then
     * succeeds stays one attempt from being throttled for the rest
     * of the window — punished for getting it right.
     */
    fun recordSuccess(
        source: String,
        email: String,
    ) {
        counts.clear(keyOf(source, email))
        counts.takeOff(anyEmail(source))
    }

    /** Entries older than the window, dropped so the map cannot grow forever. */
    fun evictExpired() = counts.evictExpired()

    internal fun size(): Int = counts.size()

    /** What a guess counts against, each with its most. */
    private fun limits(
        source: String,
        email: String,
    ): List<Pair<String, Int>> =
        listOfNotNull(
            // Right passwords count here too, but far more of them: each is slow to check.
            perSource?.let { everyCheck(source) to it * CHECKS_PER_GUESS },
            perSource?.let { anyEmail(source) to it },
            keyOf(source, email) to maxAttempts,
        )
}

/** Counts that start again a [window] after their first. */
private class Counts(
    private val window: Duration,
    private val clock: () -> Instant,
) {
    private data class Count(
        val count: Int,
        val first: Instant,
        /** Somebody has been told that this count is full. */
        val told: Boolean = false,
    )

    private val byKey = ConcurrentHashMap<String, Count>()

    /** One more, or the seconds until there is room when [key] has [most] already. */
    fun add(
        key: String,
        most: Int,
    ): Long? {
        var wait: Long? = null
        byKey.compute(key) { _, existing ->
            val now = clock()
            when {
                existing == null || over(existing, now) -> Count(1, now)
                existing.count < most -> existing.copy(count = existing.count + 1)
                else -> existing.also { wait = left(it, now) }
            }
        }
        return wait
    }

    fun waitFor(
        key: String,
        most: Int,
    ): Long? {
        val now = clock()
        // The window has passed; forget and start clean.
        val counted = byKey.computeIfPresent(key) { _, count -> count.takeUnless { over(it, now) } }
        return counted?.takeIf { it.count >= most }?.let { left(it, now) }
    }

    fun takeOff(key: String) {
        byKey.computeIfPresent(key) { _, counted ->
            if (counted.count <= 1) null else counted.copy(count = counted.count - 1)
        }
    }

    /** True the first time it is asked of a [key] that is full. */
    fun firstFull(
        key: String,
        most: Int,
    ): Boolean {
        var first = false
        byKey.computeIfPresent(key) { _, counted ->
            first = counted.count >= most && !counted.told
            if (first) counted.copy(told = true) else counted
        }
        return first
    }

    fun clear(key: String) {
        byKey.remove(key)
    }

    fun evictExpired() {
        val now = clock()
        byKey.entries.removeIf { over(it.value, now) }
    }

    fun size(): Int = byKey.size

    private fun over(
        count: Count,
        now: Instant,
    ) = Duration.between(count.first, now) >= window

    private fun left(
        count: Count,
        now: Instant,
    ): Long = (window - Duration.between(count.first, now)).seconds.coerceAtLeast(1)
}

private const val CHECKS_PER_GUESS = 6
private const val IPV6_NETWORK = 8

private fun keyOf(
    source: String,
    email: String,
) = "${network(source)}|${SignInNames.normalize(email)}"

private fun anyEmail(source: String) = "any email|${network(source)}"

private fun everyCheck(source: String) = "every check|${network(source)}"

/** One home has 18 quintillion IPv6 addresses, all with the same first half: that half is the source. */
private fun network(source: String): String {
    if (':' !in source) return source
    val address = runCatching { InetAddress.ofLiteral(source.substringBefore('%')) }.getOrNull()
    return if (address is Inet6Address) address.address.take(IPV6_NETWORK).joinToString(":") else source
}

/** One guess that [LoginThrottle.begin] let in, checked in its turn; given back when the check itself fails. */
internal suspend fun <T> LoginThrottle.guess(
    source: String,
    email: String,
    check: () -> T,
): T =
    runCatching { PasswordHasher.inTurn(check) }
        .onFailure { giveBack(source, email) }
        .getOrThrow()
