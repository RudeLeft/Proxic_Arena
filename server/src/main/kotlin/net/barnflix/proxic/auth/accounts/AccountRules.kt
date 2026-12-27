package net.barnflix.proxic.auth.accounts

import java.sql.Connection
import java.util.Locale
import java.util.UUID

// What a sign-in name and a display name may be, and the refusal when one may not.

/**
 * Spec 0154 — how a typed sign-in email is compared: trimmed, and in
 * lower case. `Locale.ROOT` deliberately: Turkish locales lower-case `I`
 * to a dotless `ı`, so a server configured with a Turkish locale would
 * normalise "PAT@EXAMPLE.COM" differently from this one. (Usernames,
 * which this replaced, had the same rule, §3.5.)
 */
object SignInNames {
    fun normalize(typed: String): String = typed.trim().lowercase(Locale.ROOT)
}

/**
 * Spec 0041 (owner 2026-10-30) — what other players see: required, and at
 * most 12 characters, the longest every place a name shows can show in full.
 */
object DisplayNames {
    const val MAX = 12

    fun rejectionReason(displayName: String): String? {
        val trimmed = displayName.trim()
        return when {
            trimmed.isEmpty() -> "Choose a display name: it is what other players see."
            trimmed.length > MAX -> "A display name can be at most $MAX characters."
            else -> null
        }
    }

    /** Spec 0154 decision 1 — the words when another account has the name. */
    const val TAKEN = "Someone already uses that name. Try another."

    /**
     * Spec 0154 decision 1 — whether another account than [except] already
     * has [displayName], capitals and the spaces round it ignored (as the
     * unique index V045 adds compares them). Checked before every new name,
     * so the refusal has words; the index is what makes it true.
     */
    fun taken(
        connection: Connection,
        displayName: String,
        except: UUID? = null,
    ): Boolean =
        connection
            .prepareStatement(
                "SELECT 1 FROM app_user WHERE lower(trim(display_name)) = lower(trim(?)) " +
                    "AND (?::uuid IS NULL OR user_id <> ?::uuid) LIMIT 1",
            ).use {
                it.setString(1, displayName)
                it.setObject(2, except)
                it.setObject(3, except)
                it.executeQuery().use { rows -> rows.next() }
            }
}

/** Spec 0154 — why an account could not be made or changed, in words the person can act on. */
class AccountRefused(
    val code: String,
    message: String,
) : IllegalArgumentException(message)
