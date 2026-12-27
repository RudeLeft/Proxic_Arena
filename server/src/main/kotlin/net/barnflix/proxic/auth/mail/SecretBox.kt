package net.barnflix.proxic.auth.mail

import java.nio.ByteBuffer
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.Mac
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

// Sealing a password before it is stored, and opening it to use it.

/** AES-256-GCM, keyed from the server's secret. A sealed value is nonce + ciphertext. */
class SecretBox(
    secret: String,
    /** What the key is for: each use derives its own key (spec 0155 Amendment 1 seals the Discord bot's key). */
    purpose: String = MAIL_PURPOSE,
) {
    private val key = SecretKeySpec(derive(secret, purpose), "AES")
    private val random = SecureRandom()

    fun seal(plain: String): ByteArray {
        val nonce = ByteArray(NONCE_BYTES).also(random::nextBytes)
        val cipher = Cipher.getInstance(ALGORITHM)
        cipher.init(Cipher.ENCRYPT_MODE, key, GCMParameterSpec(TAG_BITS, nonce))
        val sealed = cipher.doFinal(plain.toByteArray(Charsets.UTF_8))
        return ByteBuffer
            .allocate(nonce.size + sealed.size)
            .put(nonce)
            .put(sealed)
            .array()
    }

    /** Null when it cannot be opened: the server's secret changed since it was saved. */
    fun open(sealed: ByteArray): String? =
        runCatching {
            val nonce = sealed.copyOfRange(0, NONCE_BYTES)
            val cipher = Cipher.getInstance(ALGORITHM)
            cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(TAG_BITS, nonce))
            String(cipher.doFinal(sealed, NONCE_BYTES, sealed.size - NONCE_BYTES), Charsets.UTF_8)
        }.getOrNull()

    private companion object {
        const val ALGORITHM = "AES/GCM/NoPadding"
        const val NONCE_BYTES = 12
        const val TAG_BITS = 128

        /** A key for this one purpose, never the secret itself. */
        fun derive(
            secret: String,
            purpose: String,
        ): ByteArray =
            Mac.getInstance("HmacSHA256").run {
                init(SecretKeySpec(secret.toByteArray(Charsets.UTF_8), "HmacSHA256"))
                doFinal(purpose.toByteArray(Charsets.UTF_8))
            }
    }
}
