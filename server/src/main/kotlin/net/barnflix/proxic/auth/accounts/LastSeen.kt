package net.barnflix.proxic.auth.accounts

import java.sql.Connection

/**
 * Spec 0144 — the last time a player was on the site, for the Lobby and Admin.
 *
 * The latest of their session activity, their last sign-in, and the time kept
 * with the account ([keepSessions], [keepSignIns]) from records the server
 * has since cleared. One expression, so the Lobby and Admin can never disagree.
 */
object LastSeen {
    /** The last-seen time of the `app_user` row aliased `u`; NULL if never seen. */
    const val OF_U =
        """GREATEST(
               u.last_seen_at,
               (SELECT max(s.last_active_at) FROM user_session s WHERE s.user_id = u.user_id),
               (SELECT max(e.at) FROM sign_in_event e
                 WHERE e.user_id = u.user_id AND e.kind = 'SIGNED_IN'))"""

    /** Before sessions matching [where] (on `s`) are deleted, keep their latest activity. */
    fun keepSessions(
        connection: Connection,
        where: String,
    ) = keep(
        connection,
        "SELECT s.user_id, max(s.last_active_at) AS at FROM user_session s " +
            "WHERE $where GROUP BY s.user_id",
    )

    /** Before sign-ins matching [where] (on `e`) are deleted, keep the latest one. */
    fun keepSignIns(
        connection: Connection,
        where: String,
        bind: (java.sql.PreparedStatement) -> Unit = {},
    ) = keep(
        connection,
        "SELECT e.user_id, max(e.at) AS at FROM sign_in_event e " +
            "WHERE e.kind = 'SIGNED_IN' AND e.user_id IS NOT NULL AND ($where) GROUP BY e.user_id",
        bind,
    )

    private fun keep(
        connection: Connection,
        latest: String,
        bind: (java.sql.PreparedStatement) -> Unit = {},
    ) = connection
        .prepareStatement(
            "UPDATE app_user u SET last_seen_at = GREATEST(u.last_seen_at, x.at) " +
                "FROM ($latest) x WHERE u.user_id = x.user_id",
        ).use {
            bind(it)
            it.executeUpdate()
        }
}
