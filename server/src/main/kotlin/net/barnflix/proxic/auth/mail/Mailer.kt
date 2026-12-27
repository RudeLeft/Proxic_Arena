package net.barnflix.proxic.auth.mail

import java.util.Locale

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
