# Deck authorization

The exact server-side rules for who may do what with a deck. It is the reference for the lobby and the match too: it names the function
that answers each question, and says what it does **not** decide. The feature around these rules is `docs/game/DECK_DEPOT.md`.

---

## One service, deliberately

```kotlin
DeckAuthorization(dataSource)                             // server/.../deck/DeckAccess.kt
    .accessFor(userId, deckId): DeckAccess                // OWNER | SHARED | NO_ACCESS
    .canUseDeck(connection, userId, deckId): Boolean      // on the caller's own transaction
    .mayViewAsset(userId, deckId, assetSha256): Boolean
```

Ownership comparisons are never scattered across routes: horizontal authorization fails at the one route that forgot, and that is never the
route anybody tests.

Every answer is computed from the database **on the asking**. Nothing is cached, and nothing is taken from the request: a share revoked a
second ago must not still be in force.

---

## The three states

```text
OWNER       imported_deck.owner_user_id = you
SHARED      a deck_share row names you
NO_ACCESS   neither — including "the deck does not exist"
```

One SQL statement decides it, so a deck that is somehow both owned and shared cannot produce two answers depending on which query ran first.
**Ownership wins**: a self-share should never exist, and if one ever did, it would not demote the owner.

A deck that does not exist and a deck you may not see are the **same answer**. The caller must not be able to tell them apart.

### What each state permits

| Capability | OWNER | SHARED | NO_ACCESS |
| --- | --- | --- | --- |
| `mayView()`: detail, entries, artwork | yes | yes | no |
| `mayUse()`: play it | yes | yes | no |
| `mayManage()`: share and revoke (`DeckSharing`); delete, the share list, rename and change its icon (`DeckRoutes.kt`, `DeckShareRoutes.kt`, `DeckRenameRoutes.kt`, `DeckIconRoutes.kt`) test for `OWNER` directly, with the same answer | yes | no | no |
| Edit a Copy, Print Proxies (the owner's button is Edit) | yes | yes | no |
| Save another printing from the print window | yes | administrators only | no |

Three states rather than a boolean, because "may view" and "may delete" have different answers for a recipient, and a boolean forces every
caller to re-derive the difference. That is how answers drift apart.

---

## Status codes, and why they differ

| Situation | Answer | Reason |
| --- | --- | --- |
| no session | `401` | signing in would help |
| deck you cannot see | `404` | do not confirm it exists |
| deck that does not exist | `404` | identical, deliberately |
| recipient tries to delete | `403` | they can see it, so `404` would be a lie they could disprove |
| recipient tries to share | `403` | as delete |
| recipient tries to rename it or change its icon | `403` | as delete |
| recipient, not an administrator, saves another printing | `409 NOT_DECK_OWNER` | the pick is used for that PDF only |
| recipient asks who else holds it | `403`, no names | who holds it is the owner's to know |
| asset not in that deck | `404` | as a deck you cannot see |

**404 bodies are uniform.** The application's error handler rewrites every 404 of a route into one shape (only a missing file under
`/assets/` keeps its own words), so a route's `DECK_NOT_FOUND` never reaches a client. Error codes cannot leak a difference that does not
exist.

---

## Artwork

The pages load every picture at its own address, `/api/pictures/{sha}`, for any signed-in player (owner's choice). After a share is revoked
the deck, its detail and its per-deck picture addresses stop, but a picture's own address, already shown, keeps loading: card pictures are
Scryfall's public card images, not deck data.

The per-deck address, `/api/decks/{deckId}/assets/{assetId}`, has two conditions, both required:

```text
1. accessFor(user, deck).mayView()
2. the asset is referenced by THAT deck: a deck_entry, a back face (deck_face_art), a token picture (deck_token)
   or an art crop (deck_crop_art)
```

The second is what the URL's shape only pretends to do. Without it, a valid asset id under a deck id that does not exist returns the whole
image.

Because art is content-addressed and shared between decks, "is this asset yours" is not a meaningful question: the id is a hash of image
bytes that many decks may use. The meaningful question is whether it belongs to a deck you may see.

Served with `Cache-Control: private, max-age=31536000, immutable` (owner's choice): shared caches, Cloudflare included, must not hold deck
artwork; the viewer's own browser may, because a content hash cannot change meaning.

---

## For the lobby and the match

`canUseDeck` is the answer the lobby and the match must ask for. A browser stating that it may use a deck is not an answer; it is a claim, and
claims are not read anywhere in this service.

Two things it deliberately does **not** decide:

- **Format legality.** A deck you may use can still be an illegal deck. Open Format validation (`OpenFormat.kt`) answers that.
- **Seat, priority or visibility within a match.** Those belong to the match, and hidden information is enforced where state is serialized,
  not by a deck-access check.

A match's own picture rule is separate on purpose: a match names only the pictures its snapshots showed that viewer (`MatchArt.mayFetch`),
and seeing an opponent's card grants nothing here. See `MATCH_ASSET_AUTHORIZATION.md`.

---

## What does not exist

- **No ownership transfer.**
- **No admin override**, proven by test. One exception: an administrator a deck is shared with may change a printing in it
  (`DeckReprint.kt`).
- **No public or anonymous sharing.** Every share names an account.
- **No re-sharing.** A recipient cannot pass a deck on.
- **No recipient self-removal** (owner's choice). It needs no schema change to add.
