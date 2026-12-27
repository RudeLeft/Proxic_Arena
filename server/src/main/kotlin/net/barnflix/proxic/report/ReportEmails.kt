package net.barnflix.proxic.report

import net.barnflix.proxic.auth.mail.AccountEmail
import net.barnflix.proxic.auth.mail.Delivery
import net.barnflix.proxic.auth.mail.Mailer
import net.barnflix.proxic.base.warnCoded
import org.slf4j.LoggerFactory
import java.io.File
import java.time.Duration
import java.time.Instant
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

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
