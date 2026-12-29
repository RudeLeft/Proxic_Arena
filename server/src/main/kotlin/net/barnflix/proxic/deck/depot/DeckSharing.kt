package net.barnflix.proxic.deck.depot

import net.barnflix.proxic.auth.accounts.AccountStatus
import net.barnflix.proxic.deck.DeckAuthorization
import java.sql.Connection
import java.util.UUID
import javax.sql.DataSource

// Deck sharing.
//
// Sharing is a row, not a copy: the deck, its entries and
// its artwork stay exactly where they were, owned by exactly who
// owned them. Everything here manipulates one small table.

/**
 * Somebody a deck could be shared with.
 * An id and a display name (unique since then), never an email (HID-001).
 */
@kotlinx.serialization.Serializable
data class ShareCandidate(
    val userId: String,
    val displayName: String,
)

/**
 * Who a deck is shared with.
 *
 * Returned to the OWNER only. A recipient has no need of the
 * sharing graph, and handing it over would tell them who else uses
 * this server.
 */
data class ShareRecipient(
    val userId: UUID,
    val displayName: String,
    val sharedAt: String,
    /** An active account's avatar name, as the lobby's Players list has it; else null. */
    val avatar: String? = null,
)

/** What a share attempt did, or why it did nothing. */
sealed interface ShareResult {
    data class Created(
        val recipient: ShareRecipient,
    ) : ShareResult

    /** Asking twice is not an error worth punishing. */
    data class AlreadyShared(
        val recipient: ShareRecipient,
    ) : ShareResult

    data class Rejected(
        val code: String,
        val detail: String,
    ) : ShareResult
}

class DeckSharing(
    private val dataSource: DataSource,
    private val authorization: DeckAuthorization,
) {
    /**
     * Share a deck with a user, picked by id from the owner's list of
     * players.
     *
     * The caller must own the deck; the route checks that first and this
     * re-checks, because "one authorization service" only holds if the
     * service itself does not take permission on trust from its caller.
     */
    fun share(
        deckId: UUID,
        ownerId: UUID,
        recipientId: UUID?,
    ): ShareResult {
        if (!authorization.accessFor(ownerId, deckId).mayManage()) {
            return ShareResult.Rejected("DECK_OWNER_REQUIRED", "Only the owner can share this deck.")
        }

        val recipient =
            recipientId?.let(::findUser)
                ?: return ShareResult.Rejected("SHARE_USER_NOT_FOUND", "Choose a player from the list.")

        // The owner already has it, and a share row to
        // themselves would make accessFor ambiguous.
        if (recipient.userId == ownerId) {
            return ShareResult.Rejected(
                "CANNOT_SHARE_WITH_OWNER",
                "This deck is already yours.",
            )
        }

        // No NEW share to a disabled account. An existing
        // one survives the account being disabled and works again if
        // it is re-enabled; that is the account's state talking, not
        // the share's.
        if (recipient.status != AccountStatus.ACTIVE) {
            return ShareResult.Rejected(
                "SHARE_USER_DISABLED",
                "That account is disabled.",
            )
        }

        return dataSource.connection.use { connection ->
            existingShare(connection, deckId, recipient.userId)?.let { return ShareResult.AlreadyShared(it) }
            val inserted =
                connection
                    .prepareStatement(
                        "INSERT INTO deck_share (share_id, deck_id, shared_with_user_id, created_by_user_id) " +
                            "VALUES (?, ?, ?, ?) ON CONFLICT (deck_id, shared_with_user_id) DO NOTHING",
                    ).use { statement ->
                        statement.setObject(1, UUID.randomUUID())
                        statement.setObject(2, deckId)
                        statement.setObject(3, recipient.userId)
                        statement.setObject(4, ownerId)
                        statement.executeUpdate()
                    }
            // ON CONFLICT DO NOTHING rather than a second check: two share
            // requests racing both pass a check-then-insert, and that must
            // end in one row rather than an error. Only the request whose
            // row went in says Created; the one that lost the race says
            // AlreadyShared, as a repeat does. The row is read back so the
            // answer describes what IS.
            val stored = existingShare(connection, deckId, recipient.userId)
            when {
                stored == null -> ShareResult.Rejected("SHARE_FAILED", "That share could not be created.")
                inserted == 0 -> ShareResult.AlreadyShared(stored)
                else -> ShareResult.Created(stored)
            }
        }
    }

    /**
     * Revoke by recipient, which is what the owner's
     * UI actually knows. Idempotent: revoking a share that is not
     * there is a success, because the end state is the one asked for.
     */
    fun revoke(
        deckId: UUID,
        ownerId: UUID,
        recipientId: UUID,
    ): ShareResult? {
        if (!authorization.accessFor(ownerId, deckId).mayManage()) {
            return ShareResult.Rejected("DECK_OWNER_REQUIRED", "Only the owner can manage this deck.")
        }
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    "DELETE FROM deck_share WHERE deck_id = ? AND shared_with_user_id = ?",
                ).use { statement ->
                    statement.setObject(1, deckId)
                    statement.setObject(2, recipientId)
                    statement.executeUpdate()
                }
        }
        return null
    }

    /** For the owner's eyes only; the route enforces that. */
    fun recipientsOf(deckId: UUID): List<ShareRecipient> =
        dataSource.connection.use { connection -> recipientsOf(connection, deckId) }

    private fun recipientsOf(
        connection: Connection,
        deckId: UUID,
    ): List<ShareRecipient> =
        connection
            .prepareStatement(
                """
                SELECT u.user_id, u.display_name, s.created_at,
                       CASE WHEN u.status = 'ACTIVE' THEN u.avatar END
                  FROM deck_share s
                  JOIN app_user u ON u.user_id = s.shared_with_user_id
                 WHERE s.deck_id = ?
                 ORDER BY s.created_at
                """.trimIndent(),
            ).use { statement ->
                statement.setObject(1, deckId)
                statement.executeQuery().use { rows ->
                    buildList {
                        while (rows.next()) {
                            add(
                                ShareRecipient(
                                    userId = rows.getObject(1, UUID::class.java),
                                    displayName = rows.getString(2),
                                    sharedAt = rows.getTimestamp(3).toInstant().toString(),
                                    avatar = rows.getString(4),
                                ),
                            )
                        }
                    }
                }
            }

    /**
     * Who the owner could share this deck with: every active account except
     * the owner and the people who already hold it. Ids and display names
     * only, which every signed-in player may see (the owner's choice);
     * never an email, a role, a status or anything about their decks.
     */
    fun candidatesFor(
        deckId: UUID,
        ownerId: UUID,
    ): List<ShareCandidate> =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    """
                    SELECT u.user_id, u.display_name
                      FROM app_user u
                     WHERE u.status = 'ACTIVE'
                       AND u.user_id <> ?
                       AND NOT EXISTS (
                           SELECT 1 FROM deck_share s
                            WHERE s.deck_id = ? AND s.shared_with_user_id = u.user_id)
                     ORDER BY lower(u.display_name), u.user_id
                    """.trimIndent(),
                ).use { statement ->
                    statement.setObject(1, ownerId)
                    statement.setObject(2, deckId)
                    statement.executeQuery().use { rows ->
                        buildList { while (rows.next()) add(ShareCandidate(rows.getString(1), rows.getString(2))) }
                    }
                }
        }

    /** On the caller's connection: a second one, asked for while holding the first, could wait for ever. */
    private fun existingShare(
        connection: Connection,
        deckId: UUID,
        recipientId: UUID,
    ): ShareRecipient? = recipientsOf(connection, deckId).firstOrNull { it.userId == recipientId }

    private data class FoundUser(
        val userId: UUID,
        val status: AccountStatus,
    )

    /** The account [userId], with only what sharing needs. */
    private fun findUser(userId: UUID): FoundUser? =
        dataSource.connection.use { connection ->
            connection
                .prepareStatement(
                    "SELECT user_id, status FROM app_user WHERE user_id = ?",
                ).use { statement ->
                    statement.setObject(1, userId)
                    statement.executeQuery().use { rows ->
                        if (!rows.next()) {
                            null
                        } else {
                            FoundUser(
                                rows.getObject(1, UUID::class.java),
                                AccountStatus.valueOf(rows.getString(2)),
                            )
                        }
                    }
                }
        }
}
