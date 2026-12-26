package net.barnflix.proxic.report

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import net.barnflix.proxic.PlayerWords
import net.barnflix.proxic.auth.AccountEmail
import net.barnflix.proxic.auth.Delivery
import net.barnflix.proxic.auth.EmailFrame
import net.barnflix.proxic.auth.InlineImage
import net.barnflix.proxic.auth.Mailer
import net.barnflix.proxic.warnCoded
import org.slf4j.LoggerFactory
import java.io.File
import java.time.Duration
import java.time.Instant
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import javax.sql.DataSource

// Spec 0148 (owner 2026-12-04) — every active administrator with an email
// address gets the full report (B on the canvas: the words, the screenshot
// in the email, a button to the report in Admin) straight after a player
// sends it.
//
// Never in the player's way: the route saves the report and answers, and
// only then hands the number to [ReportMail], which sends on its own
// thread. A send that fails is a log line. At most [ReportMail.LIMIT]
// emails an hour; past that the reports are counted, and when the hour is
// up one email says how many more came in.
//
// Player words reach the HTML only through [EmailFrame.escape]; the
// screenshot is the stored file, carried inside the email (`cid:`).

/** Admin → Reports, "Email new reports": kept in the database, on when never switched. */
class ReportEmailSwitch(
    private val dataSource: DataSource,
) {
    fun on(): Boolean =
        dataSource.connection.use { connection ->
            connection.createStatement().use { statement ->
                statement.executeQuery("SELECT email_on FROM report_email_switch WHERE id = 1").use { rows ->
                    if (rows.next()) rows.getBoolean(1) else true
                }
            }
        }

    /** True when it changed. */
    fun set(
        on: Boolean,
        by: UUID,
    ): Boolean {
        val was = on()
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    INSERT INTO report_email_switch (id, email_on, updated_at, updated_by) VALUES (1, ?, now(), ?)
                    ON CONFLICT (id) DO UPDATE SET email_on = EXCLUDED.email_on, updated_at = now(),
                        updated_by = EXCLUDED.updated_by
                    """.trimIndent(),
                ).use {
                    it.setBoolean(1, on)
                    it.setObject(2, by)
                    it.executeUpdate()
                }
        }
        return was != on
    }
}

/** What one report email is made from: the report as Admin reads it, and its stored screen. */
class ReportForEmail(
    val report: ReportDetail,
    val picture: File?,
)

/** Runs a task later, or now, off the caller's thread. */
fun interface Later {
    fun after(
        delay: Duration,
        task: () -> Unit,
    )

    companion object {
        /** One background thread: every send and the hour's summary take turns on it. */
        fun background(): Later {
            val executor =
                Executors.newSingleThreadScheduledExecutor { runnable ->
                    Thread(runnable, "report-emails").apply { isDaemon = true }
                }
            return Later { delay, task -> executor.schedule(task, delay.toMillis(), TimeUnit.MILLISECONDS) }
        }
    }
}

/** Sends the report emails: each straight away, at most [LIMIT] an hour, then one summary. */
class ReportMail(
    /** The report and its screen, by number; null when it is gone. */
    private val load: (Int) -> ReportForEmail?,
    /** Admin → Reports, "Email new reports". */
    private val switchOn: () -> Boolean,
    /** Whether an email account is set up now (the Email tab's, else the settings file's). */
    private val mailReady: () -> Boolean,
    /** Every active administrator's address. */
    private val addresses: () -> List<String>,
    private val mailer: Mailer,
    /** The Arena's public address, for the link to the report. */
    private val origin: String,
    private val clock: () -> Instant = Instant::now,
    private val later: Later = Later.background(),
) {
    private val log = LoggerFactory.getLogger(ReportMail::class.java)

    // Touched only by tasks on [later], which run one at a time.
    private var hourStart: Instant? = null
    private var sentThisHour = 0
    private var heldThisHour = 0

    /** A report was saved: email it in the background. Never throws. */
    fun reported(number: Int) {
        try {
            later.after(Duration.ZERO) { guarded("report #$number") { send(number) } }
        } catch (e: java.util.concurrent.RejectedExecutionException) {
            log.warnCoded("EMAIL_NOT_SENT", "report #{} not emailed: {}", number, e.toString())
        }
    }

    private fun send(number: Int) {
        val now = clock()
        endHourIfDue(now)
        val to = recipients("report #$number") ?: return
        val found = load(number) ?: return log.info("report #{} not emailed: it is gone", number)
        if (hourStart == null) {
            hourStart = now
            later.after(HOUR.plusSeconds(1)) { guarded("the hour's summary") { endHourIfDue(clock()) } }
        }
        if (sentThisHour >= LIMIT) {
            heldThisHour++
            log.info(
                "report #{} not emailed by itself: {} sent this hour, it goes in the hour's summary",
                number,
                LIMIT,
            )
            return
        }
        sentThisHour++
        val picture = found.picture?.takeIf { it.isFile && it.length() in 1..MAX_PICTURE }
        val email = ReportEmail.of(found.report, picture?.readBytes(), picture?.name, origin)
        deliver(to, email, "report #$number")
    }

    /** When the hour is up: one email saying how many more came in, if any did. */
    private fun endHourIfDue(now: Instant) {
        val start = hourStart ?: return
        if (now < start.plus(HOUR)) return
        val more = heldThisHour
        hourStart = null
        sentThisHour = 0
        heldThisHour = 0
        if (more == 0) return
        val to = recipients("the hour's summary") ?: return
        deliver(to, ReportEmail.more(more, origin), "the summary of $more more")
    }

    /** Who to email, or null (and why, in the log) when nothing is to be sent. */
    private fun recipients(what: String): List<String>? {
        val why =
            when {
                !switchOn() -> "Email new reports is off"
                !mailReady() -> "no email account is set up"
                else -> null
            }
        if (why != null) return null.also { log.info("{} not emailed: {}", what, why) }
        return addresses().takeIf { it.isNotEmpty() }
            ?: null.also { log.info("{} not emailed: no administrator has an email address", what) }
    }

    private fun deliver(
        to: List<String>,
        email: AccountEmail,
        what: String,
    ) {
        var sent = 0
        for (address in to) {
            val delivery =
                try {
                    mailer.send(address, email.subject, email.text, email.html, email.images)
                } catch (e: RuntimeException) {
                    Delivery.Failed(e.toString())
                }
            if (delivery ==
                Delivery.Sent
            ) {
                sent++
            } else {
                log.warnCoded("EMAIL_NOT_SENT", "{} email not sent: {}", what, delivery)
            }
        }
        log.info("{} emailed to {} of {} administrator(s)", what, sent, to.size)
    }

    private fun guarded(
        what: String,
        task: () -> Unit,
    ) {
        try {
            task()
        } catch (e: Exception) {
            log.warnCoded("EMAIL_NOT_SENT", "{} not emailed: {}", what, e.toString())
        }
    }

    companion object {
        /** Report emails an hour, before they are only counted. */
        const val LIMIT = 10
        val HOUR: Duration = Duration.ofHours(1)

        /**
         * The largest screen carried in an email: the largest a report takes
         * (Reports.MAX_PICTURE, 10 MB since 2026-12-06). Base64 in the email
         * makes it about 13.7 MB; Gmail's SMTP takes 25 MB a message.
         */
        const val MAX_PICTURE = Reports.MAX_PICTURE.toLong()
    }
}

/** The emails themselves: one report in full, and "N more came in". */
object ReportEmail {
    const val PICTURE_ID = "report-screen"

    private const val CARD = "background:#ffffff;padding:30px 40px 24px"
    private const val NOTE =
        "background:#f6f4ef;padding:18px 40px 20px;border-top:1px solid #ebe5d8;border-radius:0 0 6px 6px"
    private const val LEAD = "margin:0 0 14px;font-size:16px;line-height:1.6;color:#22262c"
    private const val H1 = "margin:0 0 18px;font-size:22px;line-height:1.35;color:#14171b"
    private const val LABEL = "margin:0 0 2px;font-size:14px;font-weight:bold;color:#6a6f77"
    private const val VALUE = "margin:0 0 14px;font-size:16px;line-height:1.55;color:#22262c"
    private const val SMALL = "margin:0;font-size:14px;line-height:1.6;color:#4b5058"
    private const val SUBJECT_WORDS = 120

    /** Each answer the form gives, with the form's own question, in the form's order. */
    private val PROBLEM_FIELDS =
        listOf(
            "where" to "Where were you?",
            "part" to "What part of the game?",
            "cards" to "Which cards?",
            "happened" to "What happened?",
            "expected" to "What did you expect?",
            "impact" to "How much did it get in the way?",
            "before" to "Has it happened before?",
            "when" to "When?",
        )
    private val IDEA_FIELDS =
        listOf(
            "about" to "What is it about?",
            "title" to "Your idea in a few words",
            "want" to "What would you like?",
            "helps" to "What would it help with?",
            "matters" to "How much would it matter to you?",
        )

    /** The report's page in Admin. */
    fun link(
        origin: String,
        number: Int,
    ) = "${origin.trimEnd('/')}/admin?tab=reports&report=$number"

    fun of(
        report: ReportDetail,
        picture: ByteArray?,
        pictureName: String?,
        origin: String,
    ): AccountEmail {
        val problem = report.kind == "PROBLEM"
        val oneLine = report.summary.replace(Regex("\\s+"), " ").trim()
        val subjectWords = if (oneLine.length > SUBJECT_WORDS) oneLine.take(SUBJECT_WORDS).trimEnd() + "…" else oneLine
        val subject = (if (problem) "New problem report: " else "New idea: ") + subjectWords
        val fields = fieldsOf(report)
        val lead = leadOf(report)
        val game = gameOf(report)
        val href = link(origin, report.number)
        val button = "Open report #${report.number} in Admin"
        val leftOut = leftOutOf(report)
        val image =
            picture?.let {
                InlineImage(PICTURE_ID, it, if (pictureName == Reports.PICTURE_JPEG) "image/jpeg" else "image/png")
            }

        val text =
            buildString {
                appendLine(lead.plain)
                appendLine()
                appendLine(report.summary)
                appendLine()
                game?.let { appendLine("In the game: $it").appendLine() }
                for ((label, value) in fields) appendLine(label).appendLine(value).appendLine()
                if (image != null) appendLine("Their screenshot is in the HTML version of this email.").appendLine()
                appendLine("$button:")
                appendLine(href)
                appendLine()
                appendLine(leftOut)
                appendLine()
                append(FOOTER)
            }

        val esc = EmailFrame::escape
        val rows =
            buildString {
                append("<tr><td style=\"$CARD\">")
                append("<p style=\"$LEAD\">${lead.html}</p>")
                append("<h1 style=\"$H1\">${multiline(report.summary)}</h1>")
                game?.let { append("<p style=\"$LABEL\">In the game</p><p style=\"$VALUE\">${esc(it)}</p>") }
                for ((label, value) in fields) {
                    append("<p style=\"$LABEL\">${esc(label)}</p><p style=\"$VALUE\">${multiline(value)}</p>")
                }
                if (image != null) {
                    append(
                        "<p style=\"$LABEL\">Their screenshot</p><p style=\"margin:0 0 20px\">" +
                            "<img src=\"cid:$PICTURE_ID\" width=\"520\" alt=\"The player's screenshot\" " +
                            "style=\"display:block;width:100%;max-width:520px;height:auto;border:1px solid #d0d7de;" +
                            "border-radius:4px\"></p>",
                    )
                }
                append(EmailFrame.button(button, href))
                append("<p style=\"margin:14px 0 0;font-size:14px;line-height:1.5;color:#6a6f77\">${esc(leftOut)}</p>")
                append("</td></tr>")
                append("<tr><td style=\"$NOTE\"><p style=\"$SMALL\">${esc(FOOTER)}</p></td></tr>")
            }
        val html = EmailFrame.page(subject, lead.plain, origin, rows)
        return AccountEmail(subject, text, html, listOfNotNull(EmailFrame.logo, image))
    }

    /** When the hour is up and more came in than were emailed. */
    fun more(
        count: Int,
        origin: String,
    ): AccountEmail {
        val words = if (count == 1) "1 more report came in" else "$count more reports came in"
        val subject = "Proxic Arena: $words"
        val href = "${origin.trimEnd('/')}/admin?tab=reports"
        val line = "$words this hour"
        val why = "Only ${ReportMail.LIMIT} reports are emailed one by one each hour."
        val text = "$line\n\n$why\n\nOpen Reports:\n$href\n\n$FOOTER"
        val rows =
            "<tr><td style=\"$CARD\"><h1 style=\"$H1\">${EmailFrame.escape(line)}</h1>" +
                "<p style=\"$LEAD\">${EmailFrame.escape(why)}</p>" +
                EmailFrame.button("Open Reports", href) +
                "</td></tr><tr><td style=\"$NOTE\"><p style=\"$SMALL\">${EmailFrame.escape(FOOTER)}</p></td></tr>"
        return AccountEmail(subject, text, EmailFrame.page(subject, why, origin, rows))
    }

    private const val FOOTER =
        "You get this because you are an administrator with an email address. " +
            "To stop these emails, switch off Email new reports on the Reports page in Admin."

    private class Lead(
        val plain: String,
        val html: String,
    )

    /**
     * "Pat reported a problem on Friday 4 December at 21:41 UTC, from a game
     * (Proxic Arena 1.83.0, Chrome on Windows)."
     */
    private fun leadOf(report: ReportDetail): Lead {
        val problem = report.kind == "PROBLEM"
        val what = if (problem) "a problem" else "an idea"
        val at = runCatching { EmailFrame.until(Instant.parse(report.createdAt)) }.getOrDefault(report.createdAt)
        val page = field(report.context, "page")
        val from =
            when (page?.lowercase()) {
                null, "somewhere else" -> ""
                "in a game" -> ", from a game"
                else -> ", from $page"
            }
        val about =
            listOfNotNull(
                field(report.context, "version")?.let { "Proxic Arena $it" },
                field(report.context, "browser"),
            ).joinToString(", ")
                .takeIf { it.isNotEmpty() }
                ?.let { " ($it)" }
                .orEmpty()
        val rest = " reported $what on $at$from$about."
        val kind = if (problem) "problem" else "idea"
        val esc = EmailFrame::escape
        return Lead(
            plain = report.displayName + rest,
            html =
                "<strong>${esc(report.displayName)}</strong> reported ${if (problem) "a" else "an"} " +
                    "<strong>$kind</strong> on ${esc(at)}${esc(from)}${esc(about)}.",
        )
    }

    /** "with Sam, turn 7, Pat's turn, Main 1", from what the page knew; null outside a game. */
    private fun gameOf(report: ReportDetail): String? {
        val context = report.context
        val game = field(context, "game") ?: return null
        // The page says "Your turn" to the player who reported: the email names them.
        val whose = field(context, "whose")?.let { if (it == "Your turn") "${report.displayName}'s turn" else it }
        return listOfNotNull(game, field(context, "turn")?.let { "turn $it" }, whose, field(context, "step"))
            .joinToString(", ")
    }

    /**
     * Every answer, labelled; any answer the form does not name goes last,
     * under its own key. The answer that is the email's heading (What
     * happened?, or the idea in a few words) is not said twice, unless the
     * heading had to cut it short.
     */
    private fun fieldsOf(report: ReportDetail): List<Pair<String, String>> {
        val known = if (report.kind == "PROBLEM") PROBLEM_FIELDS else IDEA_FIELDS
        val heading = if (report.kind == "PROBLEM") "happened" else "title"
        val names = known.map { it.first }.toSet()
        val labelled =
            known +
                report.answers.keys
                    .filter { it !in names }
                    .map { it to it }
        return labelled.mapNotNull { (key, label) ->
            valueOf(report.answers[key])
                ?.takeUnless { key == heading && it == report.summary.trim() }
                ?.let { label to it }
        }
    }

    /** What the email leaves in Admin, by what the report has. */
    private fun leftOutOf(report: ReportDetail): String {
        val names = report.files.map { it.name }.toSet()
        val parts =
            listOfNotNull(
                "the page log".takeIf { Reports.BROWSER_LOG in names },
                "the game record".takeIf { Reports.GAME_RECORD in names },
            )
        return when (parts.size) {
            0 -> "The report and its zip are on the Reports page in Admin."
            1 -> "${parts[0].replaceFirstChar { it.uppercase() }} is in the report's zip, on the Reports page in Admin."
            else -> "The page log and the game record are in the report's zip, on the Reports page in Admin."
        }
    }

    private fun field(
        context: JsonObject,
        key: String,
    ): String? = (context[key] as? JsonPrimitive)?.contentOrNull?.trim()?.takeIf { it.isNotEmpty() }

    private fun valueOf(value: JsonElement?): String? =
        when (value) {
            is JsonArray -> PlayerWords.andList(value.mapNotNull { (it as? JsonPrimitive)?.contentOrNull })
            is JsonPrimitive -> value.contentOrNull
            else -> null
        }?.trim()?.takeIf { it.isNotEmpty() }

    /** Escaped, with the player's line breaks kept. */
    private fun multiline(value: String): String = EmailFrame.escape(value).replace(Regex("\r?\n"), "<br>")
}
