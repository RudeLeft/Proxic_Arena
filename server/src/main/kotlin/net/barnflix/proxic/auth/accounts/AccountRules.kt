package net.barnflix.proxic.auth.accounts

import java.sql.Connection
import java.util.Locale
import java.util.UUID

// What a sign-in name and a display name may be, and the refusal when one may not.

/**
 * How a typed sign-in email is compared: trimmed, and in
 * lower case. `Locale.ROOT` deliberately: Turkish locales lower-case `I`
 * to a dotless `ı`, so a server configured with a Turkish locale would
 * normalise "PAT@EXAMPLE.COM" differently from this one. (Usernames,
 * which this replaced, had the same rule)
 */
object SignInNames {
    fun normalize(typed: String): String = typed.trim().lowercase(Locale.ROOT)
}

/**
 * The owner's choice: what other players see: required, and at
 * most 12 characters, the longest every place a name shows can show in full.
 */
object DisplayNames {
    const val MAX = 12

    fun rejectionReason(displayName: String): String? {
        val trimmed = displayName.trim()
        return when {
            trimmed.isEmpty() -> "Choose a display name: it is what other players see."
            trimmed.length > MAX -> "A display name can be at most $MAX characters."
            hasHidden(trimmed) -> "A display name can't have invisible characters in it."
            else -> null
        }
    }

    /** Characters nobody sees, or that turn the text round: with one, a name reads as another player's. */
    private fun hasHidden(name: String): Boolean =
        name.codePoints().anyMatch { it in BLANKS || Character.getType(it).toByte() in HIDDEN }

    private val HIDDEN =
        setOf(
            Character.CONTROL,
            Character.FORMAT,
            Character.LINE_SEPARATOR,
            Character.PARAGRAPH_SEPARATOR,
            Character.UNASSIGNED,
            Character.PRIVATE_USE,
            Character.SURROGATE,
        )

    /** Letters and signs drawn as nothing: the Hangul fillers and the empty Braille sign. */
    private val BLANKS = setOf(0x115F, 0x1160, 0x3164, 0xFFA0, 0x2800)

    /** [column] as names are compared: capitals, wide letters and the spaces in it made one. */
    private fun compared(column: String) = "lower(normalize(trim(regexp_replace($column, '\\s+', ' ', 'g')), NFKC))"

    /** The owner's choice: the words when another account has the name. */
    const val TAKEN = "Someone already uses that name. Try another."

    /**
     * The owner's choice: whether another account than [except] already
     * has [displayName], capitals, extra spaces and wide letters ignored (the
     * unique index V045 adds ignores capitals and the spaces round it). Checked before every new name,
     * so the refusal has words; the index is what makes it true.
     */
    fun taken(
        connection: Connection,
        displayName: String,
        except: UUID? = null,
    ): Boolean =
        connection
            .prepareStatement(
                "SELECT 1 FROM app_user WHERE ${compared("display_name")} = ${compared("?")} " +
                    "AND (?::uuid IS NULL OR user_id <> ?::uuid) LIMIT 1",
            ).use {
                it.setString(1, displayName)
                it.setObject(2, except)
                it.setObject(3, except)
                it.executeQuery().use { rows -> rows.next() }
            }
}

/** Why an account could not be made or changed, in words the person can act on. */
class AccountRefused(
    val code: String,
    message: String,
) : IllegalArgumentException(message)
