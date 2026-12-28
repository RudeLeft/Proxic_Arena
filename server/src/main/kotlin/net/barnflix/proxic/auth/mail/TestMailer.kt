package net.barnflix.proxic.auth.mail

import net.barnflix.proxic.base.warnCoded

// The test folder for emails, and which mailer a server uses.

/**
 * TEST ONLY -- spec 0154 (PROXIC_TEST_MAIL_DIR). Instead of sending, every
 * email is written to [folder] as a text file: who it was to, its subject
 * and its plain text, links and all. Only once an email account is set up
 * (as the real one): with none, nothing is "sent", as [SmtpMailer] says.
 * For the real-click run, which follows a new email's confirmation link;
 * never in production (scripts/records/check-test-switch.py).
 */
class TestMailer(
    private val settings: () -> MailConfig,
    private val folder: java.io.File,
) : Mailer {
    private val count =
        java.util.concurrent.atomic
            .AtomicInteger()

    override fun send(
        to: String,
        subject: String,
        text: String,
        html: String,
        images: List<InlineImage>,
    ): Delivery {
        if (!settings().configured) return Delivery.NotSetUp
        folder.mkdirs()
        val name = "%d-%03d.txt".format(System.currentTimeMillis(), count.incrementAndGet())
        java.io.File(folder, name).writeText("To: $to\nSubject: $subject\n\n$text\n", Charsets.UTF_8)
        return Delivery.Sent
    }
}

/** The mailer for [settings]: SMTP, or (TEST ONLY) [TestMailer] when the stack names a test mail folder. */
fun mailerFor(
    testMailDir: String?,
    settings: () -> MailConfig,
    log: org.slf4j.Logger,
): Mailer =
    if (testMailDir == null) {
        SmtpMailer(settings, log)
    } else {
        log.warnCoded(
            "TEST_SWITCH_ON",
            "PROXIC_TEST_MAIL_DIR is on: emails are written to {} and not sent. Never in production.",
            testMailDir,
        )
        TestMailer(settings, java.io.File(testMailDir))
    }
