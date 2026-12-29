package net.barnflix.proxic.deck.check

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.base.childProgram
import net.barnflix.proxic.base.warnCoded
import java.io.File
import java.io.InputStream
import java.util.Optional
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.Semaphore
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

// Why a card checker gave no answer, for the log only.
//
// A deck check that got no DECK_BUILT once said nothing at all: the
// checker's stderr was discarded and the null was silent (CI run
// 46174852258, match-stolen-picture). These pieces keep just enough to
// say why: the last few KB of what the checker wrote to stderr, and a
// one-line account of how the exchange ended. No player sees any of it.

/** How much of the checker's stderr is kept: the tail only, never all of it. */
internal const val STDERR_TAIL_BYTES = 4096

private const val EXIT_MILLIS = 500L

/** The default card-checker command: this JVM's java, the worker jar, and Forge's res folder. */
internal fun workerCommand(
    jar: File,
    resRoot: String?,
): List<String> =
    buildList {
        add(javaExecutable())
        add("-jar")
        add(jar.absolutePath)
        resRoot?.let { add(it) }
    }

private fun javaExecutable(): String {
    val home = System.getProperty("java.home")
    val name = if (System.getProperty("os.name").startsWith("Windows")) "java.exe" else "java"
    val candidate = File(File(home, "bin"), name)
    return if (candidate.isFile) candidate.absolutePath else "java"
}

/**
 * Drains a process's stderr on a daemon thread, keeping only the last
 * [limit] bytes. Draining matters as much as keeping: an undrained pipe
 * fills and stalls the process that writes to it.
 */
internal class StderrTail(
    stream: InputStream,
    private val limit: Int = STDERR_TAIL_BYTES,
) {
    private val ring = ByteArray(limit)
    private var written = 0L
    private val lock = Any()
    private val thread =
        Thread {
            runCatching {
                val chunk = ByteArray(1024)
                while (true) {
                    val n = stream.read(chunk)
                    if (n < 0) break
                    synchronized(lock) {
                        for (i in 0 until n) {
                            ring[(written % limit).toInt()] = chunk[i]
                            written++
                        }
                    }
                }
            }
        }.apply {
            isDaemon = true
            name = "card-checker-stderr"
            start()
        }

    /**
     * The kept tail as one log-safe line: lines joined with " | ",
     * control characters dropped. Waits up to [waitMillis] for the
     * stream to end first, so a checker that just died has said its
     * last words.
     */
    fun text(waitMillis: Long = 1000): String {
        // join(0) would wait forever: only wait when asked to.
        if (waitMillis > 0) thread.join(waitMillis)
        val bytes =
            synchronized(lock) {
                if (written <= limit) {
                    ring.copyOf(written.toInt())
                } else {
                    val start = (written % limit).toInt()
                    ring.copyOfRange(start, limit) + ring.copyOfRange(0, start)
                }
            }
        return String(bytes, Charsets.UTF_8)
            .lines()
            .map { line -> line.filter { it >= ' ' }.trim() }
            .filter { it.isNotEmpty() }
            .joinToString(" | ")
    }
}

/**
 * What a checker says, a line at a time, read on a thread of its own: a line
 * begun and never ended holds up that thread, not whoever waits for it. The
 * thread ends with the process.
 */
internal class CheckerLines(
    stream: InputStream,
) {
    /** Each line whole; the empty one last, when the checker says no more. */
    private val lines = LinkedBlockingQueue<Optional<String>>()

    init {
        thread(isDaemon = true, name = "card-checker-stdout") {
            runCatching { stream.bufferedReader().forEachLine { lines.put(Optional.of(it)) } }
            lines.put(Optional.empty())
        }
    }

    /** The next line, waited for until [deadlineNanos]; null when there is none by then or ever. */
    fun next(deadlineNanos: Long): String? =
        lines.poll(deadlineNanos - System.nanoTime(), TimeUnit.NANOSECONDS)?.orElse(null)
}

/**
 * One started checker, watched: when it started and the
 * tail of its stderr, so a silent exchange can say how it ended.
 */
internal class CheckerRun(
    private val request: String,
    val process: Process,
    private val timeoutSeconds: Long,
) {
    private val startedNanos = System.nanoTime()
    private val stderr = StderrTail(process.errorStream)

    /**
     * One line: what was asked, which step got nothing, how long it took,
     * whether the checker exited (and its code) or was still running at
     * the deadline, and its stderr tail. Call it BEFORE the process is
     * shut down, or every checker looks like it exited.
     */
    fun silence(step: String): String {
        val millis = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - startedNanos)
        // One that closed its output is about to exit: a moment, so it is not called still running.
        val alive = !process.waitFor(EXIT_MILLIS, TimeUnit.MILLISECONDS)
        val ending =
            if (alive) {
                "still running after ${timeoutSeconds}s (timed out)"
            } else {
                "exited with code ${process.exitValue()}"
            }
        // A live checker's stderr has not ended: take what is there now.
        val tail = stderr.text(waitMillis = if (alive) 0 else 1000).ifEmpty { "(none)" }
        return "card checker gave no answer: request=$request step=$step after=${millis}ms " +
            "checker $ending; stderr tail: $tail"
    }
}

/**
 * Send one request to a fresh worker and return its reply frame.
 *
 * One process per exchange. Forge costs ~2.8 s and ~611 MB to
 * load, so the caller asks for a whole deck at once rather than
 * a card at a time. [timeoutSeconds] is for the whole of it, the start included.
 */
internal fun CardResolver.exchange(
    request: JsonObject,
    jar: File,
    timeoutSeconds: Long,
): JsonObject? {
    val from = System.nanoTime()
    if (!checkers.tryAcquire(timeoutSeconds, TimeUnit.SECONDS)) {
        log.warnCoded("CARD_CHECKER_SILENT", "no card checker was free for {}s", timeoutSeconds)
        return null
    }
    try {
        return exchangeNow(request, jar, timeoutSeconds - TimeUnit.NANOSECONDS.toSeconds(System.nanoTime() - from))
    } finally {
        checkers.release()
    }
}

/** Every player's checkers together: ~611 MB each. */
private val checkers = Semaphore(4, true)

private fun CardResolver.exchangeNow(
    request: JsonObject,
    jar: File,
    timeoutSeconds: Long,
): JsonObject? {
    // The tail of stderr is kept (a few KB) so a silent
    // checker can say why; it was discarded before.
    val run =
        CheckerRun(
            request = request["type"]?.jsonPrimitive?.content ?: "?",
            process = childProgram(command(jar)).start(),
            timeoutSeconds = timeoutSeconds,
        )
    val process = run.process
    val deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(timeoutSeconds)
    try {
        val said = CheckerLines(process.inputStream)
        val writer = process.outputStream.bufferedWriter()
        // The worker announces WORKER_READY unprompted.
        if (said.next(deadline) == null) {
            log.warnCoded("CARD_CHECKER_SILENT", run.silence("WORKER_READY"))
            return null
        }
        writer.write(json.encodeToString(JsonObject.serializer(), request))
        writer.write("\n")
        writer.flush()
        val reply = said.next(deadline)
        val frame = reply?.let { runCatching { json.parseToJsonElement(it).jsonObject }.getOrNull() }
        if (frame == null) {
            val step = if (reply == null) "reply" else "unreadable reply"
            log.warnCoded("CARD_CHECKER_SILENT", run.silence(step))
        }
        return frame
    } finally {
        shutdown(process)
    }
}

private fun shutdown(process: Process) {
    runCatching {
        process.outputStream.use { it.write("{\"type\":\"SHUTDOWN\"}\n".toByteArray()) }
    }
    if (!process.waitFor(5, TimeUnit.SECONDS)) {
        // ~611 MB per worker: a leaked one is not a small leak.
        process.destroyForcibly()
    }
}
