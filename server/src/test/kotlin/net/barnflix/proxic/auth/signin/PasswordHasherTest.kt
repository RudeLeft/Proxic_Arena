package net.barnflix.proxic.auth.signin

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.joinAll
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue

/**
 * Password hashing.
 *
 * The failures these guard against are all silent: a hash that is
 * really plaintext, a salt that is really shared, a verify that
 * accepts anything. None of them announce themselves, and all of
 * them are discovered by someone else.
 */
class PasswordHasherTest {
    private val password = "correct horse battery staple"

    @Test
    fun `a hash verifies its own password and nothing else`() {
        val encoded = PasswordHasher.hash(password)
        assertTrue(PasswordHasher.verify(password, encoded))
        assertFalse(PasswordHasher.verify("wrong horse battery staple", encoded))
        assertFalse(PasswordHasher.verify("", encoded))
        // Off by one character at the end: the comparison is
        // constant-time, not prefix-based.
        assertFalse(PasswordHasher.verify(password + "x", encoded))
    }

    @Test
    fun `the password never appears in the hash`() {
        // The obvious catastrophe, asserted because it is obvious
        // only until someone "optimises" the encoding.
        val encoded = PasswordHasher.hash(password)
        assertFalse(encoded.contains(password))
        assertFalse(encoded.contains("horse"))
    }

    @Test
    fun `two hashes of one password differ`() {
        // A unique salt per hash. Identical hashes would
        // mean a shared salt, and a shared salt means one rainbow
        // table breaks every account at once.
        val first = PasswordHasher.hash(password)
        val second = PasswordHasher.hash(password)
        assertNotEquals(first, second)
        assertTrue(PasswordHasher.verify(password, first))
        assertTrue(PasswordHasher.verify(password, second))
    }

    @Test
    fun `the encoded form carries its own parameters`() {
        val encoded = PasswordHasher.hash(password)
        assertTrue(encoded.startsWith("\$argon2id\$v=19\$"), encoded)
        assertTrue(encoded.contains("m=65536"), encoded)
        assertTrue(encoded.contains("t=3"), encoded)
        assertTrue(encoded.contains("p=1"), encoded)
    }

    @Test
    fun `a hash made with weaker parameters still verifies`() {
        // Parameters travel with the hash, so raising the cost later does
        // not lock anybody out. This is what makes the upgrade at the next
        // sign-in possible at all.
        // Made once with these numbers, and kept as it came.
        val weak =
            "\$argon2id\$v=19\$m=8192,t=1,p=1\$c2FsdHNhbHRzYWx0c2FsdA\$" +
                "xwP/sUpncRUpT63+0aadhrYrW8PTzYL8TrQp/6Tj9lA"
        assertTrue(PasswordHasher.verify(password, weak), "an account made before the cost was raised is locked out")
        assertFalse(PasswordHasher.verify("wrong horse battery staple", weak))
        assertTrue(PasswordHasher.needsRehash(weak), "weaker parameters should be upgraded")
    }

    @Test
    fun `a current hash does not want rehashing`() {
        assertFalse(PasswordHasher.needsRehash(PasswordHasher.hash(password)))
    }

    @Test
    fun `a malformed hash fails the login instead of throwing`() {
        // A corrupt row must not 500 the server.
        for (broken in listOf("", "not-a-hash", "\$argon2id\$", "\$bcrypt\$v=19\$m=1,t=1,p=1\$a\$b")) {
            assertFalse(PasswordHasher.verify(password, broken), "accepted: $broken")
            assertTrue(PasswordHasher.needsRehash(broken))
        }
    }

    @Test
    fun `password rules are length only`() {
        // No composition requirements. "Must contain
        // uppercase" pushes people toward Password1! and away from
        // length, which is the only property that reliably helps.
        assertEquals(null, PasswordHasher.rejectionReason("a lamp by the stairs"))
        assertEquals(null, PasswordHasher.rejectionReason("all lower case and long"))
        assertEquals(null, PasswordHasher.rejectionReason("40718 62953 11846"))

        assertTrue(PasswordHasher.rejectionReason("short") != null)
        assertTrue(PasswordHasher.rejectionReason("a".repeat(2000)) != null)
        assertTrue(PasswordHasher.rejectionReason("            ") != null)
    }

    @Test
    fun `whitespace inside a password is preserved`() {
        // Trimming would silently change the password
        // someone chose, and they would never be able to log in
        // from a client that did not trim identically.
        val spaced = "  two  spaces  everywhere  "
        val encoded = PasswordHasher.hash(spaced)
        assertTrue(PasswordHasher.verify(spaced, encoded))
        assertFalse(PasswordHasher.verify(spaced.trim(), encoded))
    }

    @Test
    fun `hashing costs enough to be worth attacking slowly`() {
        // The parameters were chosen by benchmark. This is not a benchmark
        // — it is a floor: if someone lowers the cost to make tests faster,
        // this fails.
        // Warm the JIT, then measure five.
        repeat(2) { PasswordHasher.hash(password) }
        val samples =
            (1..5).map {
                val begin = System.nanoTime()
                PasswordHasher.hash(password)
                (System.nanoTime() - begin) / 1_000_000
            }
        val millis = samples.sorted()[2]
        println("ARGON2 median=${millis}ms samples=$samples")
        assertTrue(millis > 20, "hashing took ${millis}ms; the cost looks too low")
    }

    @Test
    fun `sign-ins waiting their turn hold up no other request`() {
        val release = java.util.concurrent.CountDownLatch(1)
        runBlocking {
            val signIns = List(200) { launch(Dispatchers.IO) { PasswordHasher.inTurn { release.await() } } }
            delay(300)
            val other = launch(Dispatchers.IO) { }
            val answered = withTimeoutOrNull(5_000) { other.join() } != null
            release.countDown()
            signIns.joinAll()
            assertTrue(answered, "every thread was taken by a waiting sign-in")
        }
    }

    @Test
    fun `a common password is refused whatever its capitals`() {
        val words = "That password is too common. Choose something harder to guess."
        for (common in listOf("password1234", "PassWord1234", "123456789012", "qwertyuiop123")) {
            assertEquals(words, PasswordHasher.rejectionReason(common), common)
        }
    }

    @Test
    fun `a password never holds its owner's name, their email's or Proxic`() {
        val words = "Don't use your name or email in your password."
        assertEquals(words, PasswordHasher.rejectionReason("my rudeleft lamp", "RudeLeft", "someone@example.com"))
        assertEquals(words, PasswordHasher.rejectionReason("my SomeOne lamp", "RudeLeft", "someone@example.com"))
        assertEquals("Don't use \"Proxic\" in your password.", PasswordHasher.rejectionReason("proxic arena lamp"))
        // The part after the @ is everybody's, and a name of two letters is in half of all passwords.
        assertEquals(null, PasswordHasher.rejectionReason("an example lamp", "Al", "al@example.com"))
    }
}
