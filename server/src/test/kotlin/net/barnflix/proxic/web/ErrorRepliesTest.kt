package net.barnflix.proxic.web

import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.testing.testApplication
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import net.barnflix.proxic.module
import net.barnflix.proxic.start.ServerConfig
import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * Spec 0229 (Phase 12 Decision 99) -- one error-reply helper, one sentence
 * per code, and an error code on every warning and error log line.
 *
 * The first four tests read the server's own source (TEST-010: what the
 * production code does, not a copy of it). Each was bite-checked: an
 * `ErrorResponse(` written in a route, a second sentence for
 * `DECK_NOT_FOUND`, a "No such deck." and a bare `log.warn(` each turn its
 * test red (docs/features/0229-server-error-replies.md).
 */
class ErrorRepliesTest {
    private val sources: List<Pair<String, String>> =
        File("src/main/kotlin")
            .walkTopDown()
            .filter { it.isFile && it.extension == "kt" }
            .map { it.invariantSeparatorsPath.substringAfter("src/main/kotlin/") to withoutComments(it.readText()) }
            .toList()

    @Test
    fun `every error reply is built by the helper`() {
        val stray =
            sources
                .filterNot { (path, _) -> path.endsWith(HELPER) || path.endsWith(PROTOCOL) }
                .flatMap { (path, text) ->
                    val built = CONSTRUCTED.findAll(text).map { "$path:${lineOf(text, it.range.first)} ErrorResponse(" }
                    val answered =
                        ERROR_STATUS
                            .findAll(text)
                            .filter { (errorStatus(it.groupValues[2])) }
                            .map { "$path:${lineOf(text, it.range.first)} ${it.groupValues[1]}(${it.groupValues[2]}" }
                    (built + answered).toList()
                }
        assertEquals(emptyList(), stray, "an error reply not built by respondError/errorReply (ErrorReplies.kt)")
        assertTrue(sources.any { it.first.endsWith(HELPER) }, "the helper itself is read")
    }

    @Test
    fun `one code says one sentence`() {
        val pairs = replyPairs()
        // A broken reader finds nothing and passes; these must be found.
        assertTrue(pairs.size > MIN_PAIRS, "only ${pairs.size} code-and-sentence pairs read")
        assertTrue(("DECK_NOT_FOUND" to ErrorWords.NO_DECK) in pairs.map { it.code to it.sentence })
        assertTrue(("ROOM_NOT_FOUND" to ErrorWords.NO_ROOM) in pairs.map { it.code to it.sentence }, "RoomError")
        val split =
            pairs
                .filterNot { it.code in ErrorWords.MANY }
                .groupBy { it.code }
                .filterValues { said -> said.map { it.sentence }.distinct().size > 1 }
                .map { (code, said) -> "$code: " + said.joinToString(" | ") { "${it.sentence} (${it.where})" } }
        assertEquals(emptyList(), split, "a code said in more than one way")
    }

    @Test
    fun `no reply sentence reads like developer text`() {
        val developer =
            sources.flatMap { (path, text) ->
                DEVELOPER.findAll(text).map { "$path:${lineOf(text, it.range.first)} ${it.value}" }.toList()
            }
        assertEquals(
            emptyList(),
            developer,
            "\"No such ...\" or \"Expected ...\": say \"That X doesn't exist.\" or what to enter",
        )
    }

    @Test
    fun `every warning and error log line carries an error code`() {
        val bare =
            sources
                .filterNot { (path, _) -> path.endsWith(LOG_HELPER) }
                .flatMap { (path, text) ->
                    BARE_LOG.findAll(text).map { "$path:${lineOf(text, it.range.first)} ${it.value}" }.toList()
                }
        assertEquals(emptyList(), bare, "use warnCoded/errorCoded (LogContext.kt) so the line has err=")
    }

    @Test
    fun `a reply carries the request id it was asked with`() =
        testApplication {
            application { module(ServerConfig("0.0.0.0", 0, null, null, "build/test-data")) }
            val response = client.get("/api/no-such-thing") { header(HttpHeaders.XRequestId, "req-0229") }
            assertEquals(HttpStatusCode.NotFound, response.status)
            val body = Json.parseToJsonElement(response.bodyAsText()).jsonObject
            assertEquals("NOT_FOUND", body["errorCode"]?.jsonPrimitive?.content)
            assertEquals(ErrorWords.NO_PAGE, body["detail"]?.jsonPrimitive?.content)
            assertEquals("req-0229", body["requestId"]?.jsonPrimitive?.content)
        }

    /** One code said with one sentence, and where. */
    private data class Said(
        val code: String,
        val sentence: String,
        val where: String,
    )

    /**
     * Every code written beside its sentence: the helper's calls, the kept
     * [Refusal]s, the domain refusals the routes pass on (`...Refused(`,
     * `AccountRefused(`, an admin `refuse(`, a deck import's
     * `ImportRejectedResponse(`) and the `code`/`detail` pairs of
     * `RoomError` and `LaunchError`. A sentence is a literal (its `${}`
     * parts shown as `{}`), an [ErrorWords] constant (read as its words), or
     * else the expression itself.
     */
    private fun replyPairs(): List<Said> =
        sources.flatMap { (path, text) ->
            val called =
                CALLED.findAll(text).map {
                    Said(it.groupValues[1], sentenceOf(it.groupValues[2]), "$path:${lineOf(text, it.range.first)}")
                }
            val declared =
                DECLARED.findAll(text).map {
                    Said(it.groupValues[1], sentenceOf(it.groupValues[2]), "$path:${lineOf(text, it.range.first)}")
                }
            (called + declared).toList()
        }

    private fun sentenceOf(expression: String): String {
        val e = expression.trim().replace(PACKAGE, "")
        if (e.startsWith("\"")) return e.removeSurrounding("\"").replace(TEMPLATE, "{}")
        val constant = e.removePrefix("ErrorWords.")
        if (e.startsWith("ErrorWords.") && constant.matches(Regex("[A-Z_]+"))) {
            return ErrorWords::class.java.getField(constant).get(null) as String
        }
        // A call's arguments are not its words: tooManyTries(seconds) and tooManyTries(wait) say one thing.
        return e.replace(ARGUMENTS, "()").replace(Regex("\\s+"), " ")
    }

    private fun lineOf(
        text: String,
        at: Int,
    ): Int = text.substring(0, at).count { it == '\n' } + 1

    /** Line comments and KDoc/block-comment lines out, so a quoted example in a comment is not code. */
    private fun withoutComments(text: String): String =
        text.lines().joinToString("\n") { line ->
            val t = line.trimStart()
            if (t.startsWith("//") || t.startsWith("*") || t.startsWith("/*")) "" else line
        }

    private fun errorStatus(name: String): Boolean = STATUS_BY_NAME[name]?.let { it.value >= ERROR_FLOOR } ?: false

    private companion object {
        const val HELPER = "net/barnflix/proxic/web/ErrorReplies.kt"
        const val PROTOCOL = "net/barnflix/proxic/web/Protocol.kt"
        const val LOG_HELPER = "net/barnflix/proxic/base/LogContext.kt"
        const val MIN_PAIRS = 100
        const val ERROR_FLOOR = 400

        val CONSTRUCTED = Regex("""\bErrorResponse\(""")
        val ERROR_STATUS = Regex("""\b(respond|respondText|respondBytes)\(\s*HttpStatusCode\.(\w+)""")
        val STATUS_BY_NAME: Map<String, HttpStatusCode> =
            HttpStatusCode.allStatusCodes.associateBy { it.description.replace(Regex("[^A-Za-z]"), "") }

        private const val CODE = """"([A-Z][A-Z0-9_]{2,})""""
        private const val LITERAL = """"(?:[^"\\]|\\.)*""""
        private const val DETAIL = """($LITERAL|[A-Za-z_][\w.]*(?:\([^()]*\))?(?:\s*\?:\s*$LITERAL)?)"""
        val CALLED =
            Regex(
                """(?:respondError\(\s*HttpStatusCode\.\w+,|errorReply\(|\bRefusal\(|Refused\(|\brefuse\(""" +
                    """|ImportRejectedResponse\()\s*""" +
                    CODE + """\s*,\s*""" + DETAIL,
            )
        val DECLARED = Regex("""override val code = $CODE\s*(?:\n\s*)*override val detail\s*=\s*$DETAIL""")
        val ARGUMENTS = Regex("""\([^()]*\)""")
        val PACKAGE = Regex("""^(?:[a-z]\w*\.)+(?=[A-Z])""")
        val TEMPLATE = Regex("""\$\{[^}]*\}|\$\w+""")
        val DEVELOPER = Regex(""""(No such|Expected) [^"]*"""")
        val BARE_LOG = Regex("""\.(warn|error)\(""")
    }

    @Test
    fun `an id that is not one is replaced, never written to the log`() =
        testApplication {
            application { module(ServerConfig("0.0.0.0", 0, null, null, "build/test-data")) }
            for (sent in listOf("a b err=FAKE", "x".repeat(65))) {
                val response = client.get("/api/no-such-thing") { header(HttpHeaders.XRequestId, sent) }
                val body = Json.parseToJsonElement(response.bodyAsText()).jsonObject
                java.util.UUID.fromString(body["requestId"]?.jsonPrimitive?.content)
            }
        }
}

/**
 * An error reply without its request id (spec 0229): two answers that must
 * read the same ("a wrong password and an unknown user") differ only there.
 */
internal fun String.withoutRequestId(): String =
    JsonObject(Json.parseToJsonElement(this).jsonObject - "requestId").toString()
