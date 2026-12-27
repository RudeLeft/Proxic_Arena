package net.barnflix.proxic.start

import net.barnflix.proxic.auth.links.ResetDesk

// What reaches a player by email, built together.

/**
 * How an account is reached beyond the browser: the Email tab's settings
 * (spec 0014 amendment 1) and password resets that send with them (spec 0026).
 */
internal class AccountReach(
    val mail: net.barnflix.proxic.auth.MailSettings,
    val resets: ResetDesk,
)
