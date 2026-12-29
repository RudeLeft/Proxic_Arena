package net.barnflix.proxic.report

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import net.barnflix.proxic.report.Reports.Companion.KINDS
import net.barnflix.proxic.report.Reports.Companion.MAX_ANSWER
import net.barnflix.proxic.report.Reports.Companion.MAX_LOG
import net.barnflix.proxic.report.Reports.Companion.MAX_PICTURE
import net.barnflix.proxic.report.Reports.Companion.PICTURE_TOO_LARGE
import java.util.Base64

// Checking a report before it is saved.

/** Why a submission was refused, in the player's words. */
class ReportRefused(
    message: String,
) : Exception(message)

/** Refused, in the player's words, unless [ok]. */
private fun check(
    ok: Boolean,
    message: String,
) {
    if (!ok) throw ReportRefused(message)
}

/** A submission, checked: what is saved. */
internal class ValidReport(
    val kind: String,
    val summary: String,
    val answers: JsonObject,
    val context: JsonObject,
    val picture: ByteArray?,
    val log: String?,
)

private const val MAX_ANSWERS = 30

/** The forms' own names for their questions are all shorter. */
private const val MAX_ANSWER_NAME = 40
private const val MAX_CONTEXT = 8_000

private const val SUMMARY = 200

/** A submission checked whole: refused, in the player's words, or what to save. */
internal fun validated(submission: ReportSubmission): ValidReport {
    val kind = submission.kind.uppercase()
    check(kind in KINDS, "That is not a kind of report.")
    val answers = cleaned(submission.answers)
    val key = if (kind == "PROBLEM") "happened" else "title"
    val summary = (answers[key] as? JsonPrimitive)?.contentOrNull?.trim().orEmpty()
    check(summary.isNotEmpty(), if (kind == "PROBLEM") "Say what happened." else "Give your idea a few words.")
    check(submission.context.toString().length <= MAX_CONTEXT, "Too much was sent with it.")
    val log = submission.browserLog?.takeIf { it.isNotBlank() }
    check(log == null || log.length <= MAX_LOG, "The page's log is too large to send.")
    val context = textOnly(submission.context)
    return ValidReport(kind, summary.take(SUMMARY), answers, context, submission.picture?.let(::pictureBytes), log)
}

/** What the page knew, its text values only: anything else is not the form's. */
private fun textOnly(context: JsonObject): JsonObject =
    buildJsonObject {
        for ((key, value) in context) {
            val text = (value as? JsonPrimitive)?.contentOrNull ?: continue
            put(key.kept(), JsonPrimitive(text.kept()))
        }
    }

/** Without the one character the database can't keep. */
private fun String.kept(): String = replace("\u0000", "")

/** Strings (and lists of them) only, each bounded. */
internal fun cleaned(answers: JsonObject): JsonObject {
    check(answers.size <= MAX_ANSWERS, "Too many answers.")
    check(answers.keys.all { it.length <= MAX_ANSWER_NAME }, "That is not one of the form's questions.")
    return JsonObject(
        answers.entries.associate { (key, value) ->
            key.kept() to
                when (value) {
                    is JsonPrimitive -> {
                        JsonPrimitive((value.contentOrNull ?: "").kept().take(MAX_ANSWER))
                    }

                    is JsonArray -> {
                        JsonArray(
                            value.take(MAX_ANSWERS).map {
                                JsonPrimitive(
                                    (it as? JsonPrimitive)
                                        ?.contentOrNull
                                        .orEmpty()
                                        .kept()
                                        .take(MAX_ANSWER),
                                )
                            },
                        )
                    }

                    else -> {
                        throw ReportRefused("That answer is not one the form gives.")
                    }
                }
        },
    )
}

/** A data URL's image, checked to be a PNG or JPEG, bounded. */
internal fun pictureBytes(dataUrl: String): ByteArray {
    val base64 = dataUrl.substringAfter("base64,", "")
    check(base64.isNotEmpty(), "Pictures can be PNG or JPEG.")
    // Base64 is 4 characters for every 3 bytes: bounded before decoding.
    check(base64.length <= (MAX_PICTURE + 2) / 3 * 4, PICTURE_TOO_LARGE)
    val bytes = runCatching { Base64.getDecoder().decode(base64) }.getOrNull() ?: ByteArray(0)
    check(bytes.size <= MAX_PICTURE, PICTURE_TOO_LARGE)
    val png = bytes.size > 8 && bytes[0] == 0x89.toByte() && bytes[1] == 'P'.code.toByte()
    val jpeg = bytes.size > 3 && bytes[0] == 0xFF.toByte() && bytes[1] == 0xD8.toByte()
    check(png || jpeg, "Pictures can be PNG or JPEG.")
    return bytes
}
