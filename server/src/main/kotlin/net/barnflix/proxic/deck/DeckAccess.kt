package net.barnflix.proxic.deck

import io.ktor.http.HttpStatusCode
import io.ktor.server.application.call
import io.ktor.server.routing.RoutingContext
import net.barnflix.proxic.base.warnCoded
import net.barnflix.proxic.deck.depot.DeckLibrary
import net.barnflix.proxic.deck.depot.DeckSummary
import net.barnflix.proxic.start.callerId
import net.barnflix.proxic.web.ErrorWords
import net.barnflix.proxic.web.respondError
import org.slf4j.LoggerFactory
import java.sql.Connection
import java.util.UUID
import javax.sql.DataSource

private val deckLog = LoggerFactory.getLogger("net.barnflix.proxic.deck.DeckAuthorization")

// Deck authorization.
//
// ONE place that answers "may this user touch this deck". Ownership
// comparisons are never scattered across routes, because horizontal
// authorization fails when one route out of eight forgets, and the
// forgetful route is never the one anybody tests.

/**
 * What a user may do with a deck.
 *
 * Deliberately three states rather than a boolean. "May view" and
 * "may delete" are different questions with different answers for a
 * share recipient, and a boolean forces each caller to re-derive the
 * difference — which is how the answers drift apart.
 */
enum class DeckAccess {
    /** Uploaded it. May view, use, share, revoke and delete. */
    OWNER,

    /** Shared with them. May view and use; may not manage. */
    SHARED,

    /** No relationship. Must not learn the deck exists. */
    NO_ACCESS,

    ;

    /** Owner and recipient alike may play it. */
    fun mayView(): Boolean = this != NO_ACCESS

    /** May they play with it? What a room and a match ask. */
    fun mayUse(): Boolean = this != NO_ACCESS

    /** Share, revoke, delete. Owner only. */
    fun mayManage(): Boolean = this == OWNER
}

/**
 * Whether the caller owns [deckId]; when not, the refusal is sent here. A
 * stranger is told there is no such deck. Somebody it is shared with
 * can see it, so they are told it is not theirs to change.
 */
internal suspend fun RoutingContext.ownsOrRefused(
    authorization: DeckAuthorization,
    deckId: UUID,
): Boolean {
    val access = authorization.accessFor(callerId(), deckId)
    when (access) {
        DeckAccess.OWNER -> {
            Unit
        }

        DeckAccess.SHARED -> {
            call.respondError(HttpStatusCode.Forbidden, "DECK_OWNER_REQUIRED", ErrorWords.DECK_OWNER_ONLY)
        }

        DeckAccess.NO_ACCESS -> {
            call.respondError(HttpStatusCode.NotFound, "DECK_NOT_FOUND", ErrorWords.NO_DECK)
        }
    }
    return access == DeckAccess.OWNER
}

/**
 * The authorization service.
 *
 * Every answer comes from the database on the asking, never from a
 * cached map and never from anything the client said. A share
 * revoked a second ago must not still be in force.
 */
class DeckAuthorization(
    private val dataSource: DataSource,
) {
    /**
     * The single entry point.
     *
     * One statement, so a deck that is both owned and (somehow)
     * shared cannot produce two different answers depending on which
     * query ran first. Ownership wins, which matters for: a
     * share to the owner should never exist, and if one ever did,
     * the owner would not be demoted by it.
     */
    fun accessFor(
        userId: UUID,
        deckId: UUID,
        // Log a turn-away when the deck exists but is not this user's. The
        // per-picture asset check passes false: a denied picture is noise.
        audit: Boolean = true,
    ): DeckAccess = dataSource.connection.use { accessFor(it, userId, deckId, audit) }

    private fun accessFor(
        connection: Connection,
        userId: UUID,
        deckId: UUID,
        audit: Boolean = true,
    ): DeckAccess =
        connection
            .prepareStatement(
                """
                SELECT CASE
                         WHEN d.owner_user_id = ? THEN 'OWNER'
                         WHEN s.share_id IS NOT NULL THEN 'SHARED'
                         ELSE 'NO_ACCESS'
                       END
                  FROM imported_deck d
                  LEFT JOIN deck_share s
                         ON s.deck_id = d.deck_id AND s.shared_with_user_id = ?
                 WHERE d.deck_id = ?
                """.trimIndent(),
            ).use { statement ->
                statement.setObject(1, userId)
                statement.setObject(2, userId)
                statement.setObject(3, deckId)
                statement.executeQuery().use { rows ->
                    // No row at all means the deck does not exist,
                    // which the caller must not be able to tell apart
                    // from "not yours". Both are NO_ACCESS
                    // here, and both answer 404 at the route.
                    if (!rows.next()) {
                        DeckAccess.NO_ACCESS
                    } else {
                        DeckAccess.valueOf(rows.getString(1)).also { access ->
                            // A row means the deck exists; NO_ACCESS here is a
                            // real turn-away (exists but not theirs), worth a
                            // trace. The 404 the route sends is unchanged, so a
                            // stranger still cannot tell this from "no such deck".
                            if (audit && access == DeckAccess.NO_ACCESS) {
                                deckLog.warnCoded(
                                    "FORBIDDEN",
                                    "deck turn-away: {} has no access to deck {}",
                                    userId,
                                    deckId,
                                )
                            }
                        }
                    }
                }
            }

    /**
     * May this user see this artwork, under this deck?
     *
     * Two conditions, not one:
     *
     *   1. the caller may access the deck, AND
     *   2. the asset is actually referenced by that deck.
     *
     * The second is the part the URL shape only pretends to do. Art
     * is content-addressed and shared between decks, so
     * "is this asset yours" is not a meaningful question — the asset
     * id is a SHA-256 of image bytes that many decks may use. The
     * meaningful question is whether it belongs to a deck you may
     * see.
     *
     * Measured before this existed: a valid asset id requested under
     * a deck id that did not exist returned 200 and the whole image.
     */
    fun mayViewAsset(
        userId: UUID,
        deckId: UUID,
        assetSha256: String,
    ): Boolean {
        if (!accessFor(userId, deckId, audit = false).mayView()) return false
        return dataSource.connection.use { connection ->
            // A deck's back faces are its pictures too;
            // and its token pictures; and its art
            // crops (left out, while ownedPictures counted
            // them).
            connection
                .prepareStatement(
                    """
                    SELECT 1 FROM deck_entry WHERE deck_id = ? AND art_sha256 = ?
                    UNION ALL
                    SELECT 1 FROM deck_face_art WHERE deck_id = ? AND art_sha256 = ?
                    UNION ALL
                    SELECT 1 FROM deck_token WHERE deck_id = ? AND art_sha256 = ?
                    UNION ALL
                    SELECT 1 FROM deck_crop_art WHERE deck_id = ? AND art_sha256 = ?
                     LIMIT 1
                    """.trimIndent(),
                ).use { statement ->
                    statement.setObject(1, deckId)
                    statement.setString(2, assetSha256)
                    statement.setObject(3, deckId)
                    statement.setString(4, assetSha256)
                    statement.setObject(5, deckId)
                    statement.setString(6, assetSha256)
                    statement.setObject(7, deckId)
                    statement.setString(8, assetSha256)
                    statement.executeQuery().use { it.next() }
                }
        }
    }

    /**
     * May this user put this deck on a table?
     *
     * Exposed by name because later phases are told to rely on it:
     * the lobby and the match runtime must ask the server whether a
     * deck may be used, and a browser saying it may is not an
     * answer. It is deliberately a thin wrapper over [accessFor] so
     * there is one rule, not two that drift.
     *
     * It does NOT consider format legality. A deck you may
     * use can still be an illegal deck.
     *
     * Asked on the caller's own [connection], inside the transaction
     * that acts on the answer.
     */
    fun canUseDeck(
        connection: Connection,
        userId: UUID,
        deckId: UUID,
    ): Boolean = accessFor(connection, userId, deckId).mayUse()

    /**
     * My decks and Shared with me
     *
     * The one place the library is read (the route and the
     * tests had a copy each). Two queries rather than a UNION: they sort
     * differently (yours by import date, theirs by when they were shared
     * with you) and a UNION that happened to work would hide that.
     */
    fun library(userId: UUID): DeckLibrary =
        DeckLibrary(
            mine =
                summaries(
                    """
                    SELECT d.deck_id, d.display_name, d.total_cards, d.distinct_cards,
                           d.imported_at, u.display_name,
                           (SELECT count(*) FROM deck_share s WHERE s.deck_id = d.deck_id),
                           d.colors, d.icon, $COMMANDERS
                      FROM imported_deck d
                      JOIN app_user u ON u.user_id = d.owner_user_id
                     WHERE d.owner_user_id = ?
                     ORDER BY d.imported_at DESC
                    """.trimIndent(),
                    userId,
                ),
            sharedWithMe =
                summaries(
                    """
                    SELECT d.deck_id, d.display_name, d.total_cards, d.distinct_cards,
                           d.imported_at, u.display_name, 0, d.colors, d.icon,
                           $COMMANDERS
                      FROM imported_deck d
                      JOIN deck_share s ON s.deck_id = d.deck_id
                      JOIN app_user u ON u.user_id = d.owner_user_id
                     WHERE s.shared_with_user_id = ?
                     ORDER BY s.created_at DESC
                    """.trimIndent(),
                    userId,
                ),
        )

    private companion object {
        const val COMMANDERS =
            "(SELECT array_agg(e.card_name ORDER BY e.line_number) FROM deck_entry e " +
                "WHERE e.deck_id = d.deck_id AND e.section = 'COMMANDER')"
    }

    private fun summaries(
        sql: String,
        userId: UUID,
    ): List<DeckSummary> =
        dataSource.connection.use { connection ->
            connection.prepareStatement(sql).use { statement ->
                statement.setObject(1, userId)
                statement.executeQuery().use { rows ->
                    buildList {
                        while (rows.next()) {
                            add(
                                DeckSummary(
                                    deckId = rows.getString(1),
                                    displayName = rows.getString(2),
                                    totalCards = rows.getInt(3),
                                    distinctCards = rows.getInt(4),
                                    importedAt = rows.getTimestamp(5).toInstant().toString(),
                                    ownerDisplayName = rows.getString(6),
                                    shareCount = rows.getInt(7),
                                    colors = rows.getString(8),
                                    icon = rows.getString(9),
                                    commanders = (rows.getArray(10)?.array as Array<*>?).orEmpty().map { "$it" },
                                ),
                            )
                        }
                    }
                }
            }
        }
}
