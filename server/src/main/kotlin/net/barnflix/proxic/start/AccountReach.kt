package net.barnflix.proxic.start

import net.barnflix.proxic.auth.links.ResetDesk
import net.barnflix.proxic.auth.mail.MailSettings

// What reaches a player by email, built together.

/**
 * How an account is reached beyond the browser: the Email tab's settings
 * and password resets that send with them.
 */
internal class AccountReach(
    val mail: MailSettings,
    val resets: ResetDesk,
)
