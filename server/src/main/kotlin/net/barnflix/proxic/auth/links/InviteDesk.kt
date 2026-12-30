package net.barnflix.proxic.auth.links

import net.barnflix.proxic.auth.mail.AccountEmails
import net.barnflix.proxic.auth.mail.Delivery
import net.barnflix.proxic.auth.mail.InviteEmail
import net.barnflix.proxic.auth.mail.Mailer

// What the routes of invitations work with.

/** Sends invitations and makes their links: the Admin page's half. */
class InviteDesk(
    val invites: Invites,
    private val mailer: Mailer,
    /** Whether an email account is set up now; without one the Admin page copies the link. */
    private val emailReady: () -> Boolean,
    private val publicOrigin: () -> String,
) {
    /** The code goes after "#": a browser never sends it to the server or to Cloudflare's logs. */
    fun linkFor(token: String): String = "${publicOrigin().trimEnd('/')}/join#$token"

    fun emailReady(): Boolean = emailReady.invoke()

    /** Emails the link when it can. */
    fun deliver(invite: NewInvite): Delivery {
        val link = linkFor(invite.token)
        return mailer.send(
            invite.email,
            InviteEmail.SUBJECT,
            InviteEmail.text(link, invite.expiresAt),
            InviteEmail.html(link, invite.expiresAt, publicOrigin()),
            listOf(InviteEmail.logo),
        )
    }

    /** The Email Account box's "Send a test email". */
    fun test(to: String): Delivery {
        val email = AccountEmails.test(publicOrigin())
        return mailer.send(to, email.subject, email.text, email.html, email.images)
    }
}
