package net.barnflix.proxic.auth.links

import net.barnflix.proxic.auth.accounts.AccountStatus
import net.barnflix.proxic.auth.accounts.EmailAddresses
import net.barnflix.proxic.auth.accounts.NoEmailYet
import net.barnflix.proxic.auth.accounts.User
import net.barnflix.proxic.auth.mail.AccountEmail
import net.barnflix.proxic.auth.mail.AccountEmails
import net.barnflix.proxic.auth.mail.Delivery
import net.barnflix.proxic.auth.mail.Mailer
import net.barnflix.proxic.base.PlayerLimit
import net.barnflix.proxic.base.PlayerWords
import net.barnflix.proxic.base.warnCoded
import java.time.Duration
import java.time.Instant
import java.util.UUID

// Sending a reset or an email change: the link made, emailed, and dropped when the email fails.

/** What became of "Send password reset". */
sealed interface ResetSend {
    /** [to] is the address with most of it hidden: "p•••@gmail.com". */
    data class Sent(
        val to: String,
    ) : ResetSend

    data object NotFound : ResetSend

    data class Refused(
        val code: String,
        val detail: String,
    ) : ResetSend
}

/** "5 minutes", "5 resets": counts in digits. */
private val SPACING_WORDS = PlayerWords.count(PasswordResets.SPACING.toMinutes().toInt(), "minute")
private val PER_DAY_WORDS = PlayerWords.count(PasswordResets.PER_DAY, "reset")

/**
 * The emails half of a password reset: sends the reset link and the notices.
 * Like [InviteDesk], it is what the routes call; [PasswordResets] is the
 * storage.
 */
class ResetDesk(
    val resets: PasswordResets,
    val addresses: EmailAddresses,
    private val mailer: Mailer,
    /** Whether an email account is set up now. */
    private val emailReady: () -> Boolean,
    private val publicOrigin: () -> String,
    private val clock: () -> Instant = Instant::now,
    /** The owner's choice: a player's own email change, confirmed from the new address. */
    val changes: EmailChanges = EmailChanges(resets.dataSource, resets.clock),
) {
    private val log = org.slf4j.LoggerFactory.getLogger(ResetDesk::class.java)
    private val emailAsks = PlayerLimit(burst = 10, refillEvery = Duration.ofMinutes(5), clock = clock)

    /** The code goes after "#": a browser never sends it to the server or to Cloudflare's logs. */
    fun linkFor(token: String): String = "${publicOrigin().trimEnd('/')}/reset#$token"

    /** The confirmation link, the same way. */
    fun confirmLinkFor(token: String): String = "${publicOrigin().trimEnd('/')}/confirm-email#$token"

    /** "Send password reset" on the Admin page. Blocking: call it off the request thread. */
    fun send(
        userId: UUID,
        by: UUID?,
    ): ResetSend {
        val user = addresses.user(userId) ?: return ResetSend.NotFound
        if (user.status != AccountStatus.ACTIVE) {
            return ResetSend.Refused("ACCOUNT_DISABLED", "${user.displayName} is disabled. Enable the account first.")
        }
        val email =
            addresses.of(userId)
                ?: return ResetSend.Refused("NO_EMAIL", "${user.displayName} has no email address. Add one first.")
        if (!emailReady()) {
            return ResetSend.Refused("EMAIL_NOT_SET_UP", "No email account is set up. Add one under Email Account.")
        }
        val now = clock()
        if (resets.sentSince(userId, now.minus(PasswordResets.SPACING)) > 0) {
            return ResetSend.Refused(
                "TOO_SOON",
                "A reset was sent to ${user.displayName} in the last $SPACING_WORDS. " +
                    "Wait a few minutes before sending another.",
            )
        }
        if (resets.sentSince(userId, now.minus(Duration.ofDays(1))) >= PasswordResets.PER_DAY) {
            return ResetSend.Refused(
                "TOO_MANY",
                "${user.displayName} has been sent $PER_DAY_WORDS today. Try again tomorrow.",
            )
        }
        val (token, expiresAt) =
            resets.create(userId, by, email)
                ?: return ResetSend.Refused("EMAIL_CHANGED", "Their email address has just changed. Try again.")
        val message = AccountEmails.passwordReset(linkFor(token), expiresAt, publicOrigin())
        val delivery = mailer.send(email, message.subject, message.text, message.html, message.images)
        // A link nobody received is no use to anyone, and must not count against the limit.
        if (delivery != Delivery.Sent) resets.discard(token)
        return when (delivery) {
            Delivery.Sent -> {
                ResetSend.Sent(PasswordResets.mask(email))
            }

            Delivery.NotSetUp -> {
                ResetSend.Refused("EMAIL_NOT_SET_UP", "No email account is set up. Add one under Email Account.")
            }

            is Delivery.Failed -> {
                ResetSend.Refused("EMAIL_FAILED", "The email didn't go: ${delivery.why}")
            }
        }
    }

    /** After every password change. Best effort: a notice that fails is logged, not shown. */
    fun passwordChanged(user: User) {
        val to = addresses.of(user.userId) ?: return
        notify(to, AccountEmails.passwordChanged(clock(), publicOrigin()))
    }

    /** To the address that was replaced: it says what it became. */
    fun emailChanged(
        oldEmail: String,
        newEmail: String,
    ) {
        if (NoEmailYet.isOne(oldEmail)) return
        notify(oldEmail, AccountEmails.emailChanged(newEmail, clock(), publicOrigin()))
    }

    /**
     * The owner's choice: the Account page's "change my email": a link to
     * the new address, and nothing changes until it is clicked. Refused when
     * the address is another account's, or no email can be sent (then an
     * administrator changes it). Blocking: call it off the request thread.
     */
    fun requestEmailChange(
        user: User,
        newEmail: String,
        /** The session it was asked on. */
        session: UUID? = null,
    ): EmailChangeSend {
        // Counted before anything is looked up or sent, whatever comes of it: a refusal
        // says whether an address has an account, and an email that fails still went out.
        if (!emailAsks.allow(user.userId)) {
            return EmailChangeSend.Refused("TOO_MANY", "You've tried that a lot. Wait a few minutes and try again.")
        }
        if (addresses.usedByAnother(newEmail, user.userId)) {
            return EmailChangeSend.Refused("EMAIL_TAKEN", EmailAddresses.TAKEN)
        }
        if (!emailReady()) {
            return EmailChangeSend.Refused(
                "EMAIL_NOT_SET_UP",
                "This server can't send email yet. Ask the person who runs it to change your email.",
            )
        }
        val now = clock()
        if (changes.sentSince(user.userId, now.minus(EmailChanges.SPACING)) > 0) {
            return EmailChangeSend.Refused("TOO_SOON", "A link was just sent. Wait a minute before asking again.")
        }
        if (changes.sentSince(user.userId, now.minus(Duration.ofDays(1))) >= EmailChanges.PER_DAY) {
            return EmailChangeSend.Refused("TOO_MANY", "That's enough email changes for today. Try again tomorrow.")
        }
        val token =
            changes.create(user.userId, newEmail, session)
                ?: return EmailChangeSend.Refused("NOT_SENT", "That didn't go through. Try again in a minute.")
        val message = AccountEmails.confirmEmail(newEmail, confirmLinkFor(token), publicOrigin())
        val delivery = mailer.send(newEmail, message.subject, message.text, message.html, message.images)
        if (delivery != Delivery.Sent) changes.discard(token)
        return when (delivery) {
            Delivery.Sent -> {
                EmailChangeSend.Sent(newEmail)
            }

            Delivery.NotSetUp -> {
                EmailChangeSend.Refused(
                    "EMAIL_NOT_SET_UP",
                    "This server can't send email yet. Ask the person who runs it to change your email.",
                )
            }

            is Delivery.Failed -> {
                EmailChangeSend.Refused("EMAIL_FAILED", "The email didn't go. Try again later.")
            }
        }
    }

    private fun notify(
        to: String,
        email: AccountEmail,
    ) {
        val delivery = mailer.send(to, email.subject, email.text, email.html, email.images)
        if (delivery is Delivery.Failed) log.warnCoded("EMAIL_NOT_SENT", "account notice not sent: {}", delivery.why)
    }
}
