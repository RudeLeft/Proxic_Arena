package net.barnflix.proxic.auth.signin

import kotlinx.coroutines.sync.withPermit
import org.bouncycastle.crypto.generators.Argon2BytesGenerator
import org.bouncycastle.crypto.params.Argon2Parameters
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import java.util.concurrent.Semaphore

// Password hashing.
//
// Argon2id through BouncyCastle. The primitive is never implemented by
// hand, which is not a style preference: a hand-rolled KDF is the single
// worst thing in this server to get subtly wrong, and the mistake is
// invisible until someone has the database.

/**
 * An encoded Argon2id hash, in the standard PHC string format.
 *
 * ```text
 * $argon2id$v=19$m=65536,t=3,p=1$<salt>$<hash>
 * ```
 *
 * The parameters travel WITH the hash, so raising them later does
 * not invalidate existing passwords: an old hash still verifies
 * against its own cost, and is hashed again at today's cost on the next
 * successful login.
 */
object PasswordHasher {
    /**
     * Cost parameters.
     *
     * ```text
     * [BENCHMARK] 2026-10-16, this development machine, JIT warm
     *             m=65536 (64 MB), t=3, p=1
     *             median 99 ms, samples 89/91/99/100/103
     * ```
     *
     * 64 MB and three passes is above OWASP's minimum Argon2id
     * settings (its Password Storage Cheat Sheet lists equal-strength
     * minimums such as 19 MiB with two passes, or 12 MiB with three;
     * checked 2026-12-07). ~100 ms is slow enough to make offline cracking
     * expensive and fast enough that a login does not feel stalled.
     *
     * The Unraid host is slower than this machine, so the real cost there
     * is higher — which is the safe direction. Raising these numbers later
     * costs nothing because the parameters are encoded per hash.
     */
    private const val MEMORY_KIB = 65_536
    private const val ITERATIONS = 3
    private const val PARALLELISM = 1

    /** 16 bytes is the Argon2 recommendation; unique per hash. */
    private const val SALT_BYTES = 16

    /** 32 bytes of output. */
    private const val HASH_BYTES = 32

    /** Length only. No composition rules. */
    const val MIN_PASSWORD_LENGTH = 12
    const val MAX_PASSWORD_LENGTH = 1024
    private const val SHORTEST_NAME = 3

    /**
     * How many passwords are worked out at once. Each takes
     * [MEMORY_KIB], and since sign-in left the request threads nothing else
     * bounds how many arrive together (64 at once would be 4 GB); the rest
     * wait their turn. One per core as the request threads had it, at most 8, and never more
     * than fit in a quarter of the memory the server may use.
     */
    private val most =
        Runtime.getRuntime().let { machine ->
            val fit = machine.maxMemory() / (4L * MEMORY_KIB * 1024)
            minOf(machine.availableProcessors().coerceIn(2, 8), fit.coerceIn(1, 8).toInt())
        }
    private val atOnce = Semaphore(most, true)
    private val turns = kotlinx.coroutines.sync.Semaphore(most)

    /**
     * A request's password work, in its turn. Waiting here holds no thread;
     * waiting for [atOnce] does, and sign-ins sent together took every thread
     * the other requests need.
     */
    suspend fun <T> inTurn(work: () -> T): T = turns.withPermit { work() }

    private val random = SecureRandom()
    private val encoder: Base64.Encoder = Base64.getEncoder().withoutPadding()
    private val decoder: Base64.Decoder = Base64.getDecoder()

    /**
     * Why a password is unacceptable, or null when it is fine.
     *
     * No composition rules — "must contain uppercase" and friends push
     * people toward `Password1!` and away from length, which is the only
     * property that reliably helps.
     */
    fun rejectionReason(
        password: String,
        // Whose password it is: their display name and email.
        vararg whose: String?,
    ): String? =
        when {
            password.length < MIN_PASSWORD_LENGTH -> {
                "A password must be at least $MIN_PASSWORD_LENGTH characters long."
            }

            // Whitespace is NOT stripped — a space is a character
            // like any other, and trimming would silently change the
            // password someone chose. But an all-whitespace password is
            // a mistake, not a choice.
            password.isBlank() -> {
                "A password can't be only spaces."
            }

            // An unbounded password is a denial-of-service vector: Argon2
            // cost grows with input, and at least 128 characters must be
            // accepted. 1024 is well past any real passphrase.
            password.length > MAX_PASSWORD_LENGTH -> {
                "A password may be at most $MAX_PASSWORD_LENGTH characters."
            }

            CommonPasswords.has(password) -> {
                "That password is too common. Choose something harder to guess."
            }

            password.contains("proxic", ignoreCase = true) -> {
                "Don't use \"Proxic\" in your password."
            }

            whose.any { it != null && names(password, it.substringBefore('@')) } -> {
                "Don't use your name or email in your password."
            }

            else -> {
                null
            }
        }

    /** A name of one or two letters is in half of all passwords, so it counts for nothing. */
    private fun names(
        password: String,
        name: String,
    ): Boolean = name.length >= SHORTEST_NAME && password.contains(name, ignoreCase = true)

    /** Hash a password with a fresh random salt. */
    fun hash(password: String): String {
        val salt = ByteArray(SALT_BYTES).also(random::nextBytes)
        val hash = derive(password, salt, MEMORY_KIB, ITERATIONS, PARALLELISM)
        return "\$argon2id\$v=19\$m=$MEMORY_KIB,t=$ITERATIONS,p=$PARALLELISM" +
            "\$${encoder.encodeToString(salt)}\$${encoder.encodeToString(hash)}"
    }

    /**
     * Verify a password against an encoded hash.
     *
     * Returns false for a malformed hash rather than throwing: a
     * corrupt row must fail the login, not 500 the server.
     */
    fun verify(
        password: String,
        encoded: String,
    ): Boolean {
        val parsed = parse(encoded) ?: return false
        val candidate =
            derive(
                password,
                parsed.salt,
                parsed.memoryKib,
                parsed.iterations,
                parsed.parallelism,
            )
        // Constant-time. A byte-by-byte comparison that returns early
        // leaks how much of the hash matched, which is measurable
        // over enough attempts.
        return MessageDigest.isEqual(candidate, parsed.hash)
    }

    /**
     * Does this hash use weaker parameters than we now use?
     *
     * The caller re-hashes on the next successful login, which is the
     * only moment the plaintext is available.
     */
    fun needsRehash(encoded: String): Boolean {
        val parsed = parse(encoded) ?: return true
        return parsed.memoryKib < MEMORY_KIB ||
            parsed.iterations < ITERATIONS ||
            parsed.parallelism != PARALLELISM
    }

    private fun derive(
        password: String,
        salt: ByteArray,
        memoryKib: Int,
        iterations: Int,
        parallelism: Int,
    ): ByteArray {
        val parameters =
            Argon2Parameters
                .Builder(Argon2Parameters.ARGON2_id)
                .withVersion(Argon2Parameters.ARGON2_VERSION_13)
                .withMemoryAsKB(memoryKib)
                .withIterations(iterations)
                .withParallelism(parallelism)
                .withSalt(salt)
                .build()
        val generator = Argon2BytesGenerator().apply { init(parameters) }
        val out = ByteArray(HASH_BYTES)
        atOnce.acquire()
        try {
            generator.generateBytes(password.toCharArray(), out)
        } finally {
            atOnce.release()
        }
        return out
    }

    private data class Parsed(
        val memoryKib: Int,
        val iterations: Int,
        val parallelism: Int,
        val salt: ByteArray,
        val hash: ByteArray,
    )

    private fun parse(encoded: String): Parsed? =
        runCatching {
            val parts = encoded.split("$")
            // ["", "argon2id", "v=19", "m=...,t=...,p=...", salt, hash]
            if (parts.size != 6 || parts[1] != "argon2id") return null
            val costs =
                parts[3].split(",").associate {
                    val (key, value) = it.split("=")
                    key to value.toInt()
                }
            Parsed(
                memoryKib = costs.getValue("m"),
                iterations = costs.getValue("t"),
                parallelism = costs.getValue("p"),
                salt = decoder.decode(parts[4]),
                hash = decoder.decode(parts[5]),
            )
        }.getOrNull()
}
