package net.barnflix.proxic.deck.check

import java.io.File

/**
 * Spec 0126 -- a stand-in card checker, started as a real process.
 *
 * Test sources only: production never sees it. Each start reads how many
 * times it has been started from [args] 0 (a file), and does the action
 * at that position of the comma-separated script in [args] 1:
 *
 * - `exit`: write two lines to stderr and exit with code 3 before saying
 *   WORKER_READY (a checker that died).
 * - `crash`: say WORKER_READY, then what Java prints as it crashes, where the
 *   answer belongs, and exit with code 134 (spec 0248).
 * - `loud`: write ~100 KB to stderr, then exit with code 4 (the tail is kept, not all of it).
 * - `hang`: say WORKER_READY, read the request, then say nothing (a silent checker).
 * - `slow`: say WORKER_READY only after 2 seconds, then as `hang`.
 * - `half`: say WORKER_READY, read the request, then begin a line and never end it.
 * - `built`: answer DECK_BUILT with nothing unresolved.
 * - `refuse`: answer DECK_BUILT naming the first card as not found (a real refusal).
 * - `words`: answer CARDS_RESOLVED for every card asked, each a creature with
 *   a type line and two lines of rules text (spec 0233).
 * - `notfound`: as `words`, but the first card asked is NOT_FOUND (spec 0272).
 * - `nogroup`: as `words`, but no card has a category.
 * - `firstred`: as `words`, but every card after the first is blue.
 */
object FakeChecker {
    @JvmStatic
    fun main(args: Array<String>) {
        val state = File(args[0])
        val attempt =
            state
                .takeIf { it.isFile }
                ?.readText()
                ?.trim()
                ?.toIntOrNull() ?: 0
        state.writeText((attempt + 1).toString())
        when (args[1].split(",").getOrElse(attempt) { "exit" }) {
            "exit" -> {
                System.err.println("fake checker: loading cards")
                System.err.println("fake checker: out of memory, giving up")
                System.err.flush()
                kotlin.system.exitProcess(3)
            }

            "crash" -> {
                say(READY)
                readlnOrNull()
                say("#\n# A fatal error has been detected by the Java Runtime Environment:")
                kotlin.system.exitProcess(134)
            }

            "loud" -> {
                repeat(2000) { System.err.println("fake checker noise line $it ..............................") }
                System.err.println("fake checker: last words")
                System.err.flush()
                kotlin.system.exitProcess(4)
            }

            "hang" -> {
                say(READY)
                readlnOrNull()
                Thread.sleep(60_000)
            }

            "slow" -> {
                Thread.sleep(2_000)
                say(READY)
                Thread.sleep(60_000)
            }

            "half" -> {
                say(READY)
                readlnOrNull()
                print("{")
                System.out.flush()
                Thread.sleep(60_000)
            }

            "built" -> {
                answer(refuse = false)
            }

            "refuse" -> {
                answer(refuse = true)
            }

            "words" -> {
                words()
            }

            "notfound" -> {
                words(firstNotFound = true)
            }

            "nogroup" -> {
                words(category = "NONE")
            }

            "firstred" -> {
                words(othersColor = "U")
            }
        }
    }

    private const val READY = """{"type":"WORKER_READY"}"""

    private fun answer(refuse: Boolean) {
        say(READY)
        val request = readlnOrNull().orEmpty()
        val first = Regex("\"name\":\"([^\"]+)\"").find(request)?.groupValues?.get(1) ?: "?"
        val unresolved = if (refuse) "[\"$first (NOT_FOUND)\"]" else "[]"
        say("""{"type":"DECK_BUILT","totalCards":60,"countsByName":{},"unresolved":$unresolved,"sections":{}}""")
        readlnOrNull()
    }

    /** Spec 0233 -- every card asked resolves, with Forge's words for it. */
    private fun words(
        firstNotFound: Boolean = false,
        category: String = "CREATURE",
        othersColor: String = "R",
    ) {
        say(READY)
        val request = readlnOrNull().orEmpty()
        val cards =
            Regex("\"name\":\"([^\"]+)\"").findAll(request).withIndex().joinToString(",") { (i, it) ->
                val name = it.groupValues[1]
                val status = if (firstNotFound && i == 0) "NOT_FOUND" else "RESOLVED"
                val color = if (i == 0) "R" else othersColor
                """{"name":"$name","status":"$status","category":"$category","colors":"$color",""" +
                    """"typeLine":"Creature - Giant","rulesText":"$name's first line.\nIts second line."}"""
            }
        say("""{"type":"CARDS_RESOLVED","cards":[$cards]}""")
        readlnOrNull()
    }

    private fun say(line: String) {
        println(line)
        System.out.flush()
    }
}

/**
 * The command that starts [FakeChecker] in place of the worker jar: this
 * JVM's java with only the test classes and the Kotlin library on its
 * class path (the whole test class path can exceed Windows' command limit).
 */
internal fun fakeChecker(
    state: File,
    script: String,
): (File) -> List<String> =
    {
        val java = File(File(System.getProperty("java.home"), "bin"), "java").path
        val classPath =
            listOf(FakeChecker::class.java, Unit::class.java)
                .map {
                    File(
                        it.protectionDomain.codeSource.location
                            .toURI(),
                    ).path
                }.distinct()
                .joinToString(File.pathSeparator)
        listOf(java, "-cp", classPath, FakeChecker::class.java.name, state.path, script)
    }
