package net.barnflix.proxic.start

import io.ktor.server.application.log
import net.barnflix.proxic.auth.accounts.Accounts
import net.barnflix.proxic.auth.accounts.EmailAddresses
import net.barnflix.proxic.auth.links.InviteDesk
import net.barnflix.proxic.auth.links.PasswordResets
import net.barnflix.proxic.auth.links.ResetDesk
import net.barnflix.proxic.auth.signin.Sessions
import net.barnflix.proxic.base.Database

// What sends email: invitations, resets, email changes and reports.

/** Spec 0014 — invitations, emailed with the Email tab's account (else the settings file's). */
internal fun inviteDesk(
    config: ServerConfig,
    parts: AdminParts,
    settings: net.barnflix.proxic.auth.MailSettings,
): InviteDesk {
    val log = org.slf4j.LoggerFactory.getLogger("net.barnflix.proxic.invites")
    val state = settings.view().source
    log.info("invitation email: {}", if (state == "NONE") "not set up; links are copied by hand" else "set up ($state)")
    return InviteDesk(
        invites = parts.accounts.invites(),
        mailer =
            net.barnflix.proxic.auth
                .mailerFor(config.testMailDir, settings::current, log),
        emailReady = { settings.current().configured },
        publicOrigin = config.publicOrigin,
    )
}

/** [AccountReach]: password resets are emailed with the same account as invitations. */
internal fun accountReach(
    config: ServerConfig,
    database: Database,
    accounts: Accounts,
    sessions: Sessions,
): AccountReach {
    val settings = mailSettings(config, database)
    val log = org.slf4j.LoggerFactory.getLogger("net.barnflix.proxic.resets")
    val desk =
        ResetDesk(
            resets =
                PasswordResets(database.dataSource(), accounts, sessions),
            addresses =
                EmailAddresses(database.dataSource()),
            mailer =
                net.barnflix.proxic.auth
                    .mailerFor(config.testMailDir, settings::current, log),
            emailReady = { settings.current().configured },
            publicOrigin = config.publicOrigin,
        )
    return AccountReach(settings, desk)
}

/**
 * Spec 0148 — each saved report emailed to the administrators, in the
 * background, with the Email tab's account (else the settings file's).
 */
internal fun reportMail(
    config: ServerConfig,
    database: Database,
    reports: net.barnflix.proxic.report.Reports,
): net.barnflix.proxic.report.ReportMail {
    val settings = mailSettings(config, database)
    val log = org.slf4j.LoggerFactory.getLogger("net.barnflix.proxic.report.emails")
    return net.barnflix.proxic.report.ReportMail(
        load = { number ->
            reports.detail(number)?.let {
                net.barnflix.proxic.report
                    .ReportForEmail(it, reports.picture(number))
            }
        },
        switchOn =
            net.barnflix.proxic.report
                .ReportEmailSwitch(database.dataSource())::on,
        mailReady = { settings.current().configured },
        addresses =
            EmailAddresses(database.dataSource())::administrators,
        mailer =
            net.barnflix.proxic.auth
                .mailerFor(config.testMailDir, settings::current, log),
        origin = config.publicOrigin,
    )
}

/** Spec 0014 amendment 1 — the Email tab's settings, sealed with the server's secret. */
internal fun mailSettings(
    config: ServerConfig,
    database: Database,
) = net.barnflix.proxic.auth.MailSettings(
    database.dataSource(),
    config.sessionSecret(),
    net.barnflix.proxic.auth.MailConfig
        .fromEnvironment(),
)
