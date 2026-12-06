package net.barnflix.proxic.admin

import net.barnflix.proxic.auth.User
import net.barnflix.proxic.auth.label
import net.barnflix.proxic.lobby.StoredLine
import javax.sql.DataSource

// Spec 0158 (owner, by prompt, 2026-12-06): an administrator may delete
// anybody's chat line, and that is recorded like every other admin action
// (PHASE_07 §7.67): who, CHAT_MESSAGE_DELETED, whose line (their account's
// email, as the account actions name an account), and in the detail which
// chat, the line's id and when it was sent.
//
// Never the line's words: they were deleted from the database on purpose,
// and copying them into the log and admin_action would keep exactly what
// the delete removed, and another player's words beyond what is needed.
// An administrator deleting their own line is not an admin action and is
// not recorded.

class ChatDeletions(
    private val dataSource: DataSource,
    private val actions: AdminActions = AdminActions(dataSource),
) {
    fun record(
        admin: User,
        line: StoredLine,
    ) {
        val where = line.matchId?.let { "game chat (game $it)" } ?: "lobby chat"
        actions.record(
            admin.userId,
            admin.label,
            AdminAction.CHAT_MESSAGE_DELETED,
            authorOf(line),
            "$where, message ${line.messageId} sent ${line.sentAt}",
        )
    }

    /** The author's email, or their display name for an account without one (User.label). */
    private fun authorOf(line: StoredLine): String =
        dataSource.connection.use { connection ->
            connection.prepareStatement("SELECT email FROM app_user WHERE user_id = ?").use {
                it.setObject(1, line.userId)
                it.executeQuery().use { rows -> if (rows.next()) rows.getString(1) else null }
            }
        } ?: line.displayName
}
