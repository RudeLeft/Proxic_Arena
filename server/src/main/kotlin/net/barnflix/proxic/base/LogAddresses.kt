package net.barnflix.proxic.base

import ch.qos.logback.classic.encoder.PatternLayoutEncoder
import ch.qos.logback.classic.spi.ILoggingEvent
import org.slf4j.LoggerFactory

// No whole email address in the server's log -- spec 0246 (owner
// 2026-12-18, "Hide it everywhere"). An address reads "p***@example.com":
// the first letter and where it is from, enough to follow one person
// through the lines, not enough to write to them.
//
// Done where the lines leave, not where they are written: an address also
// arrives inside an exception's message (PostgreSQL names the value two
// accounts share, the mail library the address it was refused for), and a
// call that forgets is exactly what this is for. The two ways out of the
// log are [AddressHidingEncoder] (the server's output) and
// report/RecentLogLines (the lines a player's report carries).
//
// Admin's own pages and the emails are not the log: they keep the whole
// address.

/**
 * [text] with every email address in it hidden. A run of the letters an
 * address may have, "@" (or "%40", as in a web address), and a name with a
 * dot in it; so "Session@1f2e3d", an object's own name, stays readable.
 */
fun hideAddresses(text: String): String {
    if ('@' !in text && "%40" !in text) return text
    return ADDRESS.replace(text) { found ->
        val before = found.groupValues[1]
        // The quote or bracket an address may stand in is not its first letter.
        val lead = before.takeWhile { !it.isLetterOrDigit() }
        val first = before.drop(lead.length).take(1)
        "$lead$first$HIDDEN@${found.groupValues[2]}"
    }
}

/**
 * What somebody typed as their email, for the log: hidden as an address
 * is, and whatever it is. People type half an address, an old name or
 * their password there, so anything else shows its first letter only.
 */
fun hiddenAccount(typed: String): String {
    val first = typed.trim().take(1).filter { it.isLetterOrDigit() }
    val domain = typed.trim().substringAfterLast('@', "")
    return if (DOMAIN.matches(domain)) "$first$HIDDEN@$domain" else "$first$HIDDEN"
}

/** The server's output (logback.xml's STDOUT): each finished line, its exception included, with addresses hidden. */
class AddressHidingEncoder : PatternLayoutEncoder() {
    override fun encode(event: ILoggingEvent): ByteArray =
        hideAddresses(layout.doLayout(event)).toByteArray(charset ?: Charsets.UTF_8)
}

/**
 * An error that nothing caught ends its thread, and Java writes it straight
 * to the container's output, past the log. Through the log instead, so it
 * has its time and its fields, and no whole address. Called once, by `main`.
 */
internal fun logStrayFailures() =
    Thread.setDefaultUncaughtExceptionHandler { thread, error ->
        LoggerFactory
            .getLogger("net.barnflix.proxic.Stray")
            .errorCoded("INTERNAL_ERROR", "thread {} ended by an error", thread.name, error)
    }

private const val HIDDEN = "***"

private const val HOST = "[\\p{L}\\p{N}][\\p{L}\\p{N}._-]*\\.[\\p{L}\\p{N}][\\p{L}\\p{N}-]*"

private val DOMAIN = Regex(HOST)

/**
 * What an address may have before the "@" ([net.barnflix.proxic.auth.links.Emails]
 * refuses only spaces and a second "@"), less the "=", "/", ":", "," and ";"
 * the log puts in front of one. Looked for from where the run starts, so a
 * long line costs one pass, and with nothing in it that Java's regex does
 * by recursion: a line of a million letters must not overflow the stack.
 */
private const val LOCAL = "\\p{L}\\p{N}.!#$&'*+?^_`{|}~\"()<>\\[\\]\\\\-"

private val ADDRESS = Regex("(?:(?<![%$LOCAL])|(?<=%40))((?:(?!%40)[%$LOCAL])++)(?:@|%40)($HOST)")
