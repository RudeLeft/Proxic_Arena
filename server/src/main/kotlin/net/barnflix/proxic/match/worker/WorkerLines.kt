package net.barnflix.proxic.match.worker

import java.io.Reader

/** The longest line a worker may say: far above any board or question. */
internal const val LONGEST_LINE = 64 * 1024 * 1024

private const val CHUNK = 16 * 1024

/** Each line of this reader; one longer than [most] ends the reading, not the server every game shares. */
internal fun Reader.eachLine(
    most: Int = LONGEST_LINE,
    each: (String) -> Unit,
) {
    val chunk = CharArray(CHUNK)
    val line = StringBuilder()
    while (true) {
        val n = read(chunk)
        if (n < 0) break
        var from = 0
        for (i in 0 until n) {
            if (chunk[i] != '\n') continue
            line.append(chunk, from, i - from)
            each(line.toString().removeSuffix("\r"))
            line.setLength(0)
            from = i + 1
        }
        line.append(chunk, from, n - from)
        check(line.length <= most) { "a line of more than $most characters" }
    }
    if (line.isNotEmpty()) each(line.toString())
}
