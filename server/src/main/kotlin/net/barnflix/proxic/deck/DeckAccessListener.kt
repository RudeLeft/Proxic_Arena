package net.barnflix.proxic.deck

import java.util.UUID

// Telling somebody that deck access changed
//
// Declared in `deck` and implemented in `room`, the same direction
// as RoomAnnouncer and Presence: the Deck Depot has no idea rooms
// exist, and it stays that way. What it knows is the two moments
// that matter — a deck is about to go, and a share just went — and
// it says so into an interface that does nothing by default.
//
// The rule behind both: a share revoked a second ago is already false.
// `canUseDeck` computes that on the asking, which covers every FUTURE
// question. It does not cover the player sitting in a lobby right now,
// already ready, with a deck they can no longer use. Somebody has to tell
// them, and this is how the Deck Depot does it without learning what a room
// is.

fun interface DeckAccessListener {
    /**
     * Something changed about who may use a deck.
     *
     * [deckId] is the deck. [beingDeleted] says whether the row is
     * about to disappear, which the implementation needs because
     * the two cases are handled at opposite moments: a deletion
     * must be reacted to BEFORE the row goes (afterwards the
     * selection has already been nulled by the foreign key, with
     * nobody told), and a revocation AFTER, because until it lands
     * `canUseDeck` still says yes.
     */
    suspend fun deckAccessChanged(
        deckId: UUID,
        beingDeleted: Boolean,
    )

    /**
     * The deck has a new name. Nobody's access
     * changed and no selection moves (everything holds the id); a
     * room showing the old name just needs to hear the new one.
     */
    suspend fun deckRenamed(deckId: UUID) = Unit

    /**
     * The deck's cards were changed in place. Nobody's access changed, but
     * a player who said they were ready said it of the deck as it was.
     */
    suspend fun deckChanged(deckId: UUID) = Unit

    /**
     * What the Hall shows of this deck changed: its icon, or it
     * is gone (its games keep its name). Called AFTER the write, so a read
     * that follows sees it.
     */
    suspend fun deckShown(deckId: UUID) = Unit

    companion object {
        /** For wiring with no lobby: tests, and the deck routes' default. */
        val NONE = DeckAccessListener { _, _ -> }
    }
}
