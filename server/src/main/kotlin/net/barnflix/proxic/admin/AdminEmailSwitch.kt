package net.barnflix.proxic.admin

import kotlinx.serialization.Serializable
import net.barnflix.proxic.auth.EmailSwitch
import net.barnflix.proxic.auth.SwitchBlocker
import net.barnflix.proxic.warnCoded
import org.slf4j.LoggerFactory
import javax.sql.DataSource

// Spec 0154 decision 2 — "fill them in first". Before email becomes how
// everyone signs in, Admin lists every account with no email, an email
// another account shares, or a display name another account shares, and
// the owner fixes them with each account's own Manage menu (Change
// display name; Change or Add email address). Each fix asks [AdminEmailSwitch.afterFix],
// and the moment the list is empty the switch runs (EmailSwitch.kt). The
// list rides with the accounts (GET /api/admin/accounts, beforeEmailSignIn),
// so the page reads nothing more for it.

@Serializable
data class EmailSwitchView(
    /** True once everyone signs in with their email; the list is then empty. */
    val switched: Boolean,
    val accounts: List<SwitchBlocker>,
)

/** The switch, as the Admin page sees and nudges it. */
class AdminEmailSwitch(
    private val dataSource: DataSource,
) {
    private val log = LoggerFactory.getLogger(AdminEmailSwitch::class.java)

    fun view(): EmailSwitchView {
        val blockers = EmailSwitch.blockers(dataSource)
        return EmailSwitchView(EmailSwitch.switched(dataSource), blockers)
    }

    /**
     * After an account was fixed on Admin: switch now if nothing blocks it
     * any more. A failure is logged and changes nothing: the switch is one
     * transaction, and the next fix (or the next start) tries again.
     */
    fun afterFix() {
        runCatching { EmailSwitch.tryNow(dataSource) }
            .onFailure {
                log.warnCoded(
                    "EMAIL_SWITCH_FAILED",
                    "the email sign-in switch did not run: {}",
                    it.toString(),
                )
            }
    }
}
