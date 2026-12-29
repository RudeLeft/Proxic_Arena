package net.barnflix.proxic.auth.signin

import java.nio.ByteBuffer
import java.security.MessageDigest

/**
 * The passwords too many people use, of 12 characters and more: the ones an
 * attacker tries first. Only fingerprints are kept (`common-passwords.bin`:
 * the first 8 bytes of each one's SHA-256 in lower case, in order), so no
 * leaked password stands in the program. Where it came from and how it is
 * made again: docs/operations/SOFTWARE_INDEX.md.
 */
internal object CommonPasswords {
    private val known: LongArray by lazy {
        val bytes =
            checkNotNull(javaClass.getResourceAsStream("/common-passwords.bin")) { "no common-passwords.bin" }
                .use { it.readBytes() }
        val longs = ByteBuffer.wrap(bytes).asLongBuffer()
        LongArray(longs.remaining()).also(longs::get).also { it.sort() }
    }

    fun has(password: String): Boolean {
        val digest = MessageDigest.getInstance("SHA-256").digest(password.lowercase().toByteArray())
        return known.binarySearch(ByteBuffer.wrap(digest).long) >= 0
    }
}
