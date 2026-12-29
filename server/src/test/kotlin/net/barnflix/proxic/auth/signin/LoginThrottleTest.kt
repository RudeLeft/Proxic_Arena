package net.barnflix.proxic.auth.signin

import java.time.Duration
import java.time.Instant
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * Login throttling.
 *
 * Carry-forward C4: every limit in this project is tested with its
 * NEGATIVE CONTROL. A throttle that refuses everybody passes "too
 * many attempts are blocked" perfectly while locking the owner out
 * of their own server.
 */
class LoginThrottleTest {
    private var now = Instant.parse("2026-10-16T12:00:00Z")

    private fun throttle(
        max: Int = 10,
        window: Duration = Duration.ofMinutes(15),
    ) = LoginThrottle(maxAttempts = max, window = window, clock = { now })

    @Test
    fun `an honest user is never throttled`() {
        // THE negative control. If this fails, nobody can log in.
        val throttle = throttle()
        repeat(50) {
            assertNull(throttle.retryAfter("10.0.0.1", "RudeLeft"), "a clean login was throttled")
            throttle.recordSuccess("10.0.0.1", "RudeLeft")
        }
    }

    @Test
    fun `a few mistakes do not throttle`() {
        // Mistyping a password three times is normal, not an attack.
        val throttle = throttle()
        repeat(3) { throttle.recordFailure("10.0.0.1", "RudeLeft") }
        assertNull(throttle.retryAfter("10.0.0.1", "RudeLeft"))
    }

    @Test
    fun `enough failures throttle, and the wait is reported`() {
        val throttle = throttle(max = 5)
        repeat(5) { throttle.recordFailure("10.0.0.1", "RudeLeft") }

        val wait = throttle.retryAfter("10.0.0.1", "RudeLeft")
        assertNotNull(wait, "repeated failures were not throttled")
        assertTrue(wait in 1..900, "implausible wait: $wait")
    }

    @Test
    fun `the throttle forgets, rather than locking the account`() {
        // A counter that locks an account is a
        // denial-of-service tool handed to anyone who knows a
        // username: they cannot get in, but they can keep the owner
        // out indefinitely.
        val throttle = throttle(max = 5, window = Duration.ofMinutes(15))
        repeat(5) { throttle.recordFailure("10.0.0.1", "RudeLeft") }
        assertNotNull(throttle.retryAfter("10.0.0.1", "RudeLeft"))

        now = now.plus(Duration.ofMinutes(16))
        assertNull(throttle.retryAfter("10.0.0.1", "RudeLeft"), "the account stayed locked")
    }

    @Test
    fun `succeeding clears the counter`() {
        // Otherwise someone who mistypes nine times and then gets it
        // right stays one attempt from being throttled for the rest
        // of the window — punished for succeeding.
        val throttle = throttle(max = 10)
        repeat(9) { throttle.recordFailure("10.0.0.1", "RudeLeft") }
        throttle.recordSuccess("10.0.0.1", "RudeLeft")

        repeat(9) { throttle.recordFailure("10.0.0.1", "RudeLeft") }
        assertNull(throttle.retryAfter("10.0.0.1", "RudeLeft"), "the counter was not cleared")
    }

    @Test
    fun `one attacker cannot lock out everyone else`() {
        // Counted per source AND the email tried (sign-in is by email; these tests pass any string). Without the
        // pair, an attacker hammering one account would throttle
        // every other user from that address, or lock one account
        // from every address.
        val throttle = throttle(max = 5)
        repeat(5) { throttle.recordFailure("10.0.0.1", "RudeLeft") }

        assertNotNull(throttle.retryAfter("10.0.0.1", "RudeLeft"))
        assertNull(throttle.retryAfter("10.0.0.1", "SomeoneElse"), "another user was throttled")
        assertNull(throttle.retryAfter("10.0.0.9", "RudeLeft"), "another address was throttled")
    }

    @Test
    fun `email case and spaces do not create a separate bucket`() {
        // Otherwise an attacker gets a fresh allowance per casing:
        // RudeLeft@x, rudeleft@x, RUDELEFT@X and so on (the
        // throttle is keyed on the normalized email).
        val throttle = throttle(max = 5)
        repeat(3) { throttle.recordFailure("10.0.0.1", "RudeLeft@Example.com") }
        repeat(2) { throttle.recordFailure("10.0.0.1", " RUDELEFT@EXAMPLE.COM ") }
        assertNotNull(throttle.retryAfter("10.0.0.1", "rudeleft@example.com"), "casing bypassed the throttle")
    }

    @Test
    fun `the map does not grow forever`() {
        val throttle = throttle(window = Duration.ofMinutes(15))
        repeat(100) { throttle.recordFailure("10.0.0.$it", "user$it") }
        assertEquals(100, throttle.size())

        now = now.plus(Duration.ofMinutes(16))
        throttle.evictExpired()
        assertEquals(0, throttle.size(), "expired entries were kept")
    }

    private fun guesses(throttle: LoginThrottle) = { source: String, email: String -> throttle.begin(source, email) }

    @Test
    fun `one address trying a new email each time is slowed, and a home with several players is not`() {
        val throttle = LoginThrottle(perSource = 50, clock = { now })
        val guess = guesses(throttle)
        repeat(50) { assertNull(guess("10.0.0.1", "somebody$it@example.com")) }
        assertNotNull(guess("10.0.0.1", "one.more@example.com"), "the 51st email from one address")
        assertNull(guess("10.0.0.2", "one.more@example.com"), "another address is not theirs")

        // Right passwords, over and over: a home of players signing in all evening.
        repeat(200) {
            assertNull(guess("10.0.0.3", "player${it % 4}@example.com"), "sign-in $it")
            throttle.recordSuccess("10.0.0.3", "player${it % 4}@example.com")
        }
        // Each is slow to check, so even right ones end somewhere.
        repeat(100) {
            throttle.begin("10.0.0.3", "pat@example.com").also { throttle.recordSuccess("10.0.0.3", "pat@example.com") }
        }
        assertNotNull(guess("10.0.0.3", "pat@example.com"))
    }

    @Test
    fun `one email's limit does not use up the whole address`() {
        val throttle = LoginThrottle(perSource = 50, clock = { now })
        repeat(200) { throttle.begin("10.0.0.1", "pat@example.com") }
        assertNull(throttle.begin("10.0.0.1", "rude@example.com"), "somebody else at the same address")
    }

    @Test
    fun `an IPv6 home is one address however many it uses`() {
        val throttle = throttle(max = 5)
        repeat(5) { throttle.begin("2001:db8:1:2::$it", "pat@example.com") }
        assertNotNull(
            throttle.begin("2001:db8:1:2:ffff::9", "pat@example.com"),
            "the same home, another of its addresses",
        )
        assertNull(throttle.begin("2001:db8:1:3::1", "pat@example.com"), "the home next door")
    }

    @Test
    fun `a limit is written down when it is first reached, not at every guess after it`() {
        val throttle = LoginThrottle(maxAttempts = 5, perSource = 50, clock = { now })
        repeat(5) { throttle.begin("10.0.0.1", "pat@example.com") }
        val written =
            (1..20).count {
                throttle.begin("10.0.0.1", "pat@example.com") != null &&
                    throttle.firstRefusal("10.0.0.1", "pat@example.com")
            }
        assertEquals(1, written)

        now = now.plus(Duration.ofMinutes(16))
        repeat(6) { throttle.begin("10.0.0.1", "pat@example.com") }
        assertTrue(throttle.firstRefusal("10.0.0.1", "pat@example.com"), "the next time it is reached is news again")
    }
}
