package net.barnflix.proxic.auth.signin

import net.barnflix.proxic.auth.accounts.SignInNames
import java.time.Duration
import java.time.Instant
import java.util.concurrent.ConcurrentHashMap

/**
 * Login attempt throttling — PHASE_03 §3.45–§3.47.
 *
 * In-process and in-memory. §3.45 says so explicitly: at this
 * project's scale — five concurrent matches, two players — adding
 * Redis to count login failures would be more moving parts than the
 * thing they protect.
 *
 * §3.47 forbids permanent lockout. A failed-login counter that
 * locks an account is a denial-of-service tool handed to anyone who
 * knows an email: they cannot get in, but they can keep the owner
 * out indefinitely. This throttles and then forgets.
 *
 * Counted per (source, normalized email) pair, per §3.45 (the username
 * until spec 0154), so one
 * attacker hammering one account cannot lock out everyone else from
 * that address, and cannot lock one account from every address.
 */
class LoginThrottle(
    private val maxAttempts: Int = 10,
    private val window: Duration = Duration.ofMinutes(15),
    private val clock: () -> Instant = Instant::now,
) {
    private data class Attempts(
        val count: Int,
        val first: Instant,
    )

    private val failures = ConcurrentHashMap<String, Attempts>()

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
        var wait: Long? = null
        failures.compute(keyOf(source, email)) { _, existing ->
            val now = clock()
            val elapsed = existing?.let { Duration.between(it.first, now) }
            when {
                existing == null || elapsed == null || elapsed >= window -> Attempts(1, now)
                existing.count < maxAttempts -> existing.copy(count = existing.count + 1)
                else -> existing.also { wait = (window - elapsed).seconds.coerceAtLeast(1) }
            }
        }
        return wait
    }

    /** A guess [begin] counted that could not be checked (the database did not answer). */
    fun giveBack(
        source: String,
        email: String,
    ) {
        failures.computeIfPresent(keyOf(source, email)) { _, counted ->
            if (counted.count <= 1) null else counted.copy(count = counted.count - 1)
        }
    }

    /** Seconds the caller must wait, or null when it may proceed. */
    fun retryAfter(
        source: String,
        email: String,
    ): Long? {
        val key = keyOf(source, email)
        val attempts = failures[key] ?: return null
        val elapsed = Duration.between(attempts.first, clock())

        if (elapsed >= window) {
            // The window has passed; forget and start clean (§3.47).
            failures.remove(key)
            return null
        }
        if (attempts.count < maxAttempts) return null
        return (window - elapsed).seconds.coerceAtLeast(1)
    }

    fun recordFailure(
        source: String,
        email: String,
    ) {
        val key = keyOf(source, email)
        val now = clock()
        failures.compute(key) { _, existing ->
            when {
                existing == null -> Attempts(1, now)
                Duration.between(existing.first, now) >= window -> Attempts(1, now)
                else -> existing.copy(count = existing.count + 1)
            }
        }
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
        failures.remove(keyOf(source, email))
    }

    /** Entries older than the window, dropped so the map cannot grow forever. */
    fun evictExpired() {
        val now = clock()
        failures.entries.removeIf { Duration.between(it.value.first, now) >= window }
    }

    internal fun size(): Int = failures.size

    private fun keyOf(
        source: String,
        email: String,
    ) = "$source|${SignInNames.normalize(email)}"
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
