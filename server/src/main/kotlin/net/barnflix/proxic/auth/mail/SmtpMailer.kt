package net.barnflix.proxic.auth.mail

import jakarta.mail.Authenticator
import jakarta.mail.Message
import jakarta.mail.PasswordAuthentication
import jakarta.mail.Session
import jakarta.mail.Transport
import jakarta.mail.internet.AddressException
import jakarta.mail.internet.InternetAddress
import jakarta.mail.internet.MimeBodyPart
import jakarta.mail.internet.MimeMessage
import jakarta.mail.internet.MimeMultipart
import net.barnflix.proxic.base.warnCoded
import java.util.Properties

// Sending an email over SMTP.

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
                    setRecipient(Message.RecipientType.TO, onlyAddress(to))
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

    /** [to] as one address and nothing else: no name, no second address. */
    private fun onlyAddress(to: String): InternetAddress =
        InternetAddress.parse(to, true).singleOrNull()?.takeIf { it.address == to }
            ?: throw AddressException("not one address")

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

                // The class name is in the log line above, never in the sentence.
                else -> {
                    "The email server refused the message. Check the settings and try again."
                }
            }
        }
    }
}
