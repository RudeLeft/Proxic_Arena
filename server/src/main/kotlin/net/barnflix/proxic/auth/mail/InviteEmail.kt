package net.barnflix.proxic.auth.mail

import java.time.Instant

// The words and the page of an invitation email.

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
