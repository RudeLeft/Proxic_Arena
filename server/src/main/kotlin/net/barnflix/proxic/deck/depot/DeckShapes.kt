package net.barnflix.proxic.deck.depot

import kotlinx.serialization.Serializable

// What Deck Depot's routes send and read: the library, one deck, sharing, and the answers to an import.

@Serializable
data class ImportAcceptedResponse(
    val deckId: String,
    val displayName: String,
    val status: String,
    val totalCards: Int,
    val distinctCards: Int,
    val artStored: Int,
    val entriesWithoutArt: Int,
    /** Spec 0022 -- the token cards that brought a picture. */
    val tokenPictures: Int = 0,
    /** Spec 0215 -- the cards the deck's sideboard holds (0: none, or left out). */
    val sideboardCards: Int = 0,
    /** Spec 0215 -- sentences for the sender beside "added": "Sideboard left out: nothing in this deck uses it." */
    val notes: List<String> = emptyList(),
)

@Serializable
data class ImportRejectedResponse(
    val errorCode: String,
    val detail: String,
    /** Every problem, so a player fixes them in one pass (§2.75). */
    val problems: List<String> = emptyList(),
    val requestId: String? = null,
)

@Serializable
data class DeckSummary(
    val deckId: String,
    val displayName: String,
    val totalCards: Int,
    val distinctCards: Int,
    val importedAt: String,
    // PHASE_04 §4.73, §4.98 — who owns it. Present on both lists so
    // a shared deck can say "shared by Alice" (§4.59) without a
    // second request, and so the client never has to infer it.
    val ownerDisplayName: String,
    /**
     * PHASE_07 §7.65 — "shared with 2", on YOUR decks only. Always 0
     * on a deck shared with you: who else holds it is the owner's
     * business (§4.99).
     */
    val shareCount: Int = 0,
    /** Spec 0012 — the deck's colours in WUBRG order; null until Forge has been asked. */
    val colors: String? = null,
    /** Spec 0012 — the owner's chosen icon; null shows the suggestion from [colors]. */
    val icon: String? = null,
    /**
     * Spec 0137 — the asking player's wins and losses with this deck, from the
     * games already saved (concessions count; a draw is neither). From the
     * Hall's kept games ([withRecords]), not a read of their own.
     */
    val wins: Int = 0,
    val losses: Int = 0,
)

@Serializable
data class ShareRecipientView(
    val userId: String,
    val displayName: String,
    val sharedAt: String,
    /** P11-E2 — see [ShareRecipient.avatar]. */
    val avatar: String? = null,
)

/** §4.99, §4.100 — the owner's view of who holds this deck. */
@Serializable
data class ShareListResponse(
    val shares: List<ShareRecipientView>,
    val shareCount: Int,
    /**
     * PHASE_07 Amendment 10 — the players the owner can still share
     * with, for the Share list. Owner only, like the rest of this.
     */
    val candidates: List<ShareCandidate> = emptyList(),
)

@Serializable
data class ShareRequest(
    /** Spec 0154 — the player picked from the list, by id (by username until then). */
    val userId: String = "",
)

/**
 * The Deck Depot library — PHASE_04 §4.58, §4.59, §4.61.
 *
 * Two named lists rather than one flat array with a flag: §4.60 asks
 * that the UI never let someone assume they may manage a deck that
 * is merely shared with them, and a shape that cannot express
 * "mixed" is a better guarantee of that than a field the page has to
 * remember to read.
 */
@Serializable
data class DeckLibrary(
    val mine: List<DeckSummary>,
    val sharedWithMe: List<DeckSummary>,
)

@Serializable
data class DeckEntryView(
    val lineNumber: Int,
    val quantity: Int,
    val cardName: String,
    val setCode: String? = null,
    val collectorNumber: String? = null,
    val resolutionStatus: String,
    /** An Arena asset URL, never a filesystem path (§2.57, §2.59). */
    val artUrl: String? = null,
    /**
     * PHASE_07 Amendment 10 — LAND, CREATURE or SPELL, from Forge.
     * Null for a deck imported before the column, until the fill.
     */
    val category: String? = null,
    /** Spec 0008 — the face it turns over to, when the deck has that face's picture. */
    val backFaceName: String? = null,
    val backArtUrl: String? = null,
    /** Spec 0215 -- a line of the deck's sideboard (Phase 12 Decision 90), not of the deck. */
    val sideboard: Boolean = false,
    /**
     * Spec 0233 -- the printed card's type line and rules text, as Forge
     * answered them at import: the words the Deck Depot shows in a card's
     * picture's place when the picture fails to load. Null when Forge has not
     * said (a deck still waiting for the fill) or the card has none.
     */
    val typeLine: String? = null,
    val rulesText: String? = null,
    /**
     * Spec 0259 item 9 -- the rules engine could not build this card at the
     * Lobby's last deck check (room/MatchPreflight.kt): Deck Depot marks it
     * "Not playable yet" in its name line and names it under the deck's name.
     */
    val notPlayable: Boolean = false,
)

/** Spec 0022 — a token card the deck brought for its picture. */
@Serializable
data class DeckTokenView(
    val quantity: Int,
    val name: String,
    val setCode: String? = null,
    val collectorNumber: String? = null,
    val artUrl: String? = null,
)

@Serializable
data class DeckDetail(
    val deckId: String,
    val displayName: String,
    val totalCards: Int,
    val distinctCards: Int,
    val importedAt: String,
    val entries: List<DeckEntryView>,
    val ownerDisplayName: String,
    /** OWNER or SHARED (§4.41). The server's answer, not a claim. */
    val access: String,
    /** Spec 0022 — the token pictures it brought, outside the card count. */
    val tokens: List<DeckTokenView> = emptyList(),
)
