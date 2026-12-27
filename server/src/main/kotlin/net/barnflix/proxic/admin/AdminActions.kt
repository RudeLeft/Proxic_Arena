package net.barnflix.proxic.admin

import net.barnflix.proxic.base.warnCoded
import org.slf4j.LoggerFactory
import java.util.UUID
import javax.sql.DataSource

// Every admin action, recorded — PHASE_07 §7.67, owner decision 16:
// who, what, to which account or room, when; in the server log and in
// the database. The record is written AFTER the action succeeded, so
// it never claims something that did not happen, and a failure to
// write it never undoes the action (the log line is still there).
//
// Never a password, in any form: a password reset is recorded as
// having happened, and that is all.

enum class AdminAction {
    CREATE_ACCOUNT,
    DISABLE_ACCOUNT,
    ENABLE_ACCOUNT,
    MAKE_ADMIN,
    MAKE_PLAYER,
    RESET_PASSWORD,
    SIGN_OUT_EVERYWHERE,
    FORCE_CLOSE_ROOM,

    // Spec 0014 — invitations.
    INVITE_SENT,
    INVITE_RESENT,
    INVITE_CANCELLED,
    EMAIL_SETTINGS_SAVED,
    EMAIL_SETTINGS_REMOVED,

    // Spec 0026 — RESET_PASSWORD above stays for the records already
    // written; no route sets a password now.
    PASSWORD_RESET_SENT,
    EMAIL_CHANGED,

    // Spec 0027 — kept for the records already written (spec 0291).
    COMPUTER_REMOVED,

    // Spec 0048 — the Belt and records tab.
    BELT_RESET,
    PURGE,

    // Spec 0041 Amendment 3 — a player renamed from the Admin page.
    DISPLAY_NAME_CHANGED,

    // Spec 0056 — "Update waiting" switched on or off.
    UPDATE_WAITING_ON,
    UPDATE_WAITING_OFF,

    // Spec 0148 — Admin → Reports, "Email new reports" switched on or off.
    REPORT_EMAILS_ON,
    REPORT_EMAILS_OFF,

    // Spec 0155 Amendment 1 — Admin's Discord box. Never the bot's key.
    DISCORD_SETTINGS_SAVED,
    DISCORD_TURNED_OFF,

    // Spec 0158 — an administrator deleted somebody else's chat line. Never its words.
    CHAT_MESSAGE_DELETED,
}

class AdminActions(
    private val dataSource: DataSource,
) {
    private val log = LoggerFactory.getLogger(AdminActions::class.java)

    fun record(
        adminUserId: UUID,
        adminUsername: String,
        action: AdminAction,
        target: String,
        detail: String? = null,
    ) {
        log.info(
            "admin action={} by={} target={}{}",
            action.name,
            adminUsername,
            target,
            detail?.let { " detail=$it" } ?: "",
        )
        runCatching {
            dataSource.connection.use { connection ->
                connection
                    .prepareStatement(
                        "INSERT INTO admin_action (admin_user_id, action, target, detail) VALUES (?, ?, ?, ?)",
                    ).use {
                        it.setObject(1, adminUserId)
                        it.setString(2, action.name)
                        it.setString(3, target)
                        it.setString(4, detail)
                        it.executeUpdate()
                    }
            }
        }.onFailure { log.warnCoded("RECORD_NOT_WRITTEN", "an admin action was not recorded: {}", it.toString()) }
    }
}
