package net.barnflix.proxic.auth

import jakarta.mail.Authenticator
import jakarta.mail.Message
import jakarta.mail.PasswordAuthentication
import jakarta.mail.Session
import jakarta.mail.Transport
import jakarta.mail.internet.InternetAddress
import jakarta.mail.internet.MimeBodyPart
import jakarta.mail.internet.MimeMessage
import jakarta.mail.internet.MimeMultipart
import net.barnflix.proxic.warnCoded
import java.time.Instant
import java.util.Locale
import java.util.Properties

// The invitation email — spec 0014 (owner 2026-10-25).
//
// Any ordinary email account over SMTP (a Gmail app password, or a sending
// service on the owner's domain). Its settings come from the Admin page's
// Email tab (MailSettings.kt, spec 0014 amendment 1), else the server's
// environment (PROXIC_SMTP_*); the password is never logged. With none set,
// nothing is sent and the Admin page offers the link to copy.

/** SMTP settings. `toString` hides the password, as ServerConfig does. */
class MailConfig(
    val host: String?,
    val port: Int,
    val username: String?,
    private val password: String?,
    /** "Proxic Arena <invites@example.com>". */
    val from: String?,
    /** "starttls" (port 587, the default) or "ssl" (port 465). */
    val security: String,
) {
    val configured: Boolean get() = !host.isNullOrBlank() && !from.isNullOrBlank()

    fun password(): String? = password

    override fun toString(): String =
        "MailConfig(host=${host ?: "<unset>"}, port=$port, security=$security, " +
            "username=${username ?: "<unset>"}, password=${if (password.isNullOrBlank()) "<unset>" else "<set>"})"

    companion object {
        private const val STARTTLS_PORT = 587

        fun fromEnvironment(getenv: (String) -> String? = System::getenv): MailConfig =
            MailConfig(
                host = getenv("PROXIC_SMTP_HOST")?.takeIf { it.isNotBlank() },
                port = getenv("PROXIC_SMTP_PORT")?.toIntOrNull() ?: STARTTLS_PORT,
                username = getenv("PROXIC_SMTP_USERNAME")?.takeIf { it.isNotBlank() },
                password = getenv("PROXIC_SMTP_PASSWORD")?.takeIf { it.isNotBlank() },
                from = getenv("PROXIC_SMTP_FROM")?.takeIf { it.isNotBlank() },
                security = getenv("PROXIC_SMTP_SECURITY")?.lowercase(Locale.ROOT) ?: "starttls",
            )
    }
}

/** What became of one email. */
sealed interface Delivery {
    data object Sent : Delivery

    /** No email account is set up. */
    data object NotSetUp : Delivery

    /** Why, in words an administrator can act on; never a password. */
    data class Failed(
        val why: String,
    ) : Delivery
}

/** A picture the HTML shows as `cid:<contentId>`, carried inside the email itself. */
class InlineImage(
    val contentId: String,
    val bytes: ByteArray,
    val mimeType: String = "image/png",
)

/** Sends one email. */
fun interface Mailer {
    fun send(
        to: String,
        subject: String,
        text: String,
        html: String,
        images: List<InlineImage>,
    ): Delivery

    companion object {
        /** No email account set up: nothing is sent. */
        val NONE = Mailer { _, _, _, _, _ -> Delivery.NotSetUp }
    }
}

/** SMTP with whichever settings are current when it sends (the Email tab's, else the settings file's). */
class SmtpMailer(
    private val settings: () -> MailConfig,
    private val log: org.slf4j.Logger,
) : Mailer {
    override fun send(
        to: String,
        subject: String,
        text: String,
        html: String,
        images: List<InlineImage>,
    ): Delivery {
        val config = settings()
        if (!config.configured) return Delivery.NotSetUp
        val properties =
            Properties().apply {
                put("mail.smtp.host", config.host)
                put("mail.smtp.port", config.port.toString())
                put("mail.smtp.auth", (config.username != null).toString())
                put("mail.smtp.connectiontimeout", TIMEOUT_MS)
                put("mail.smtp.timeout", TIMEOUT_MS)
                put("mail.smtp.writetimeout", TIMEOUT_MS)
                if (config.security == "ssl") {
                    put("mail.smtp.ssl.enable", "true")
                } else {
                    put("mail.smtp.starttls.enable", "true")
                    put("mail.smtp.starttls.required", "true")
                }
                put("mail.smtp.ssl.checkserveridentity", "true")
            }
        val session =
            Session.getInstance(
                properties,
                object : Authenticator() {
                    override fun getPasswordAuthentication(): PasswordAuthentication =
                        PasswordAuthentication(config.username, config.password())
                },
            )
        return try {
            val message =
                MimeMessage(session).apply {
                    setFrom(InternetAddress(config.from))
                    setRecipients(Message.RecipientType.TO, InternetAddress.parse(to, true))
                    setSubject(subject, "UTF-8")
                    setContent(
                        MimeMultipart("alternative").apply {
                            addBodyPart(MimeBodyPart().apply { setText(text, "UTF-8") })
                            addBodyPart(htmlPart(html, images))
                        },
                    )
                }
            Transport.send(message)
            Delivery.Sent
        } catch (e: jakarta.mail.MessagingException) {
            // Why, for whoever runs the server; never the password, never the link.
            log.warnCoded("EMAIL_NOT_SENT", "email to {} not sent: {}", to.substringAfter('@'), e.javaClass.simpleName)
            Delivery.Failed(reasonFor(e))
        }
    }

    internal companion object {
        private const val TIMEOUT_MS = "15000"

        /**
         * The HTML, with its pictures beside it in one multipart/related, so a
         * logo shows without the mail program fetching anything from the web.
         */
        fun htmlPart(
            html: String,
            images: List<InlineImage>,
        ): MimeBodyPart {
            val page = MimeBodyPart().apply { setContent(html, "text/html; charset=UTF-8") }
            if (images.isEmpty()) return page
            val related =
                MimeMultipart("related").apply {
                    addBodyPart(page)
                    for (image in images) {
                        addBodyPart(
                            MimeBodyPart().apply {
                                dataHandler =
                                    jakarta.activation.DataHandler(
                                        jakarta.mail.util.ByteArrayDataSource(image.bytes, image.mimeType),
                                    )
                                contentID = "<${image.contentId}>"
                                disposition = jakarta.mail.Part.INLINE
                                fileName = image.contentId + if (image.mimeType == "image/jpeg") ".jpg" else ".png"
                            },
                        )
                    }
                }
            return MimeBodyPart().apply { setContent(related) }
        }

        /** The cause in words, from the kind of failure; the server's own text can echo a username. */
        internal fun reasonFor(e: jakarta.mail.MessagingException): String {
            val causes = generateSequence<Throwable>(e) { it.cause }.toList()
            return when {
                e is jakarta.mail.AuthenticationFailedException -> {
                    "The email server refused the username or password. For Gmail, use an app password."
                }

                causes.any { it is java.net.UnknownHostException } -> {
                    "Couldn't find that email server. Check its address."
                }

                causes.any { it is java.net.ConnectException || it is java.net.SocketTimeoutException } -> {
                    "Couldn't reach the email server. Check the address, the port and the security choice."
                }

                causes.any { it is javax.net.ssl.SSLException } -> {
                    "The secure connection failed. Port 587 goes with STARTTLS, port 465 with SSL."
                }

                e is jakarta.mail.SendFailedException -> {
                    "The email server refused that address."
                }

                // The class name is in the log line above, never in the sentence (spec 0115, W3-024).
                else -> {
                    "The email server refused the message. Check the settings and try again."
                }
            }
        }
    }
}

/**
 * The invitation itself, in plain text and HTML — spec 0014, redone by the owner 2026-10-28.
 *
 * The welcome and the sign-up link, nothing more (owner, Decision 168: decks
 * are built in Arena itself). The HTML is tables and inline styles, which is what
 * mail programs (Outlook above all) draw reliably; the logo travels inside
 * the email as [LOGO_ID], so it shows without fetching anything. It
 * does not name who sent the invitation (owner 2026-10-28).
 */
object InviteEmail {
    const val LOGO_ID = EmailFrame.LOGO_ID

    val logo: InlineImage get() = EmailFrame.logo

    const val SUBJECT = "Your invitation to Proxic Arena"

    fun text(
        link: String,
        expiresAt: Instant,
    ): String =
        """
        Welcome to Proxic Arena

        You have an invitation to play Magic on Proxic Arena.

        Create your account:

        $link

        This link works once and expires on ${until(expiresAt)}.
        """.trimIndent()

    fun html(
        link: String,
        expiresAt: Instant,
        origin: String,
    ): String {
        val home = origin.trimEnd('/')
        val href = escape(link)
        val expires = escape(until(expiresAt))
        val rows =
            """
                  <tr><td style="background:#ffffff;padding:36px 40px 8px">
                    <h1 style="margin:0 0 14px;font-size:22px;line-height:1.3;color:#14171b">Welcome to Proxic Arena</h1>
                    <p style="margin:0 0 24px;font-size:16px;line-height:1.6;color:#22262c">You have an invitation to play Magic on Proxic Arena.</p>
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
                      <td style="background:${EmailFrame.GOLD};border-radius:4px"><a href="$href" style="display:inline-block;padding:14px 30px;color:${EmailFrame.INK};text-decoration:none;font-weight:bold;font-size:16px">Create your account</a></td>
                    </tr></table>
                    <p style="margin:14px 0 30px;font-size:14px;line-height:1.5;color:#6a6f77">This link works once and expires on $expires.</p>
                  </td></tr>
                  <tr><td style="background:#ffffff;padding:22px 40px 26px;border-radius:0 0 6px 6px;border-top:1px solid #e3e5e9">
                    <p style="margin:0;font-size:12px;line-height:1.5;color:#6a6f77">Button not working? Paste this into your browser:<br><span style="word-break:break-all;color:#22262c">$href</span></p>
                  </td></tr>
            """
        val preview = "You have an invitation to play Magic on Proxic Arena."
        return EmailFrame.page("Welcome to Proxic Arena", preview, home, rows)
    }

    private fun until(expiresAt: Instant): String = EmailFrame.until(expiresAt)

    private fun escape(value: String): String = EmailFrame.escape(value)
}

/**
 * TEST ONLY -- spec 0154 (PROXIC_TEST_MAIL_DIR). Instead of sending, every
 * email is written to [folder] as a text file: who it was to, its subject
 * and its plain text, links and all. Only once an email account is set up
 * (as the real one): with none, nothing is "sent", as [SmtpMailer] says.
 * For the real-click run, which follows a new email's confirmation link;
 * never in production (scripts/check-test-switch.py).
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
