# Match asset authorization

Which card picture a player may see during a match, and how it is served. The code is `match/board/MatchArt.kt`,
`match/launch/MatchPictureRoute.kt` and `deck/pictures/PictureRoutes.kt`.

---

## The rule

**A snapshot names a picture only for a card this viewer may identify.** So it never says which picture a hidden card has. That is what
keeps a hidden card hidden.

The picture itself is not a secret (owner's choice): card pictures are Scryfall's public card images.

- The pages fetch every picture at its one address, `GET /api/pictures/{sha}` (`?size=full` for the close-up). Any signed-in player may
  load it, and an address once known keeps working beyond the match.
- Any printing's picture can be loaded by its printing id, `/api/card-pictures/{printingId}`, which says nothing about a game.
- An older match route with its own per-viewer check still answers (below).

## The chain

```text
Forge object → visible identity → stored picture → reference in the viewer's snapshot
             → viewer authorization → retrieval
```

### Forge object → visible identity

Decided by Forge and the worker (`docs/game/MATCH_STATE_VISIBILITY.md`). A card a viewer may not identify arrives with `known: false` and
the name "Face-down", never its own, so there is nothing to look up. Nothing in this chain re-decides visibility.

### Visible identity → stored picture

At launch the server loads each seat's deck art (every image is stored by content hash).

- A card's picture comes from the deck of the seat that **owns** it, not the one controlling it: a creature taken with Control Magic wears
  its owner's picture.
- A copy looks like what it copied: a Clone of Bob's Serra Angel, or Alice's Fork of Bob's Bolt on the stack, wears the picture from the
  copied card's owner's deck (`artOwner` in the snapshot, sent only when that is not the copy's own owner).

Pictures are keyed two ways:

1. **by printing**: `printing:SET/NUMBER|name`, the exact printing Forge built the card from (`card.printing`);
2. **by name**, as a fallback.

The snapshot's printing is tried first, then the name. A printing match is used **only for the card's front face** (below). A spell on the
stack (and a copy on its way there) is looked up by name only, never by printing (`MatchArt.stackArt`).

### Reference in the snapshot

The server adds to a card in a viewer's snapshot, when that card is `known` and the picture exists:

- `art: <sha256>`, its picture;
- `crop: <sha256>`, when the deck brought that card's art crop;
- `backArt: <sha256>`, a two-faced card's other face.

For the match route, **sending it is the grant**: each viewer's set of fetchable pictures is built from exactly the references its own
snapshots carried (`MatchArt.shown[seat]`).

### The match route

```text
GET /api/matches/{matchId}/assets/{assetId}    (assetId: the sha256)
```

It is kept for a page opened before the pages moved to `/api/pictures/{sha}`. Served only if **all** hold:

- the asset id is 64 hex characters (anything else is 400, so no path traversal is possible);
- the match is **live** in this server (`LAUNCHING` or `RUNNING`);
- the caller is a participant of it, or a spectator (as the public seat);
- that seat's snapshots have referenced this asset.

Otherwise **404**, the same answer as an asset that does not exist, so a refusal never confirms what is in an opponent's deck. (The global
handler rewrites every 404 to `NOT_FOUND` "That page doesn't exist.")

Access through this route ends with the match: the authorization lives with the live match in memory and goes when it stops. After the end
even its own players get 404 there.

## Hidden and face-down cards

A hidden card (another player's hand, a library) is never in the snapshot, so it has no reference. A face-down permanent is sent to its
opponent as "Face-down" with no `art`: the opponent cannot ask for the front of a face-down card because they were never told which card
it is. Its controller, who may identify it, gets the real picture.

## Multi-face cards

The picture follows the face **shown**:

- a card on its front face (Delver of Secrets; a split, adventure, aftermath or Room card, stored as "A // B" and named "A" by Forge) gets
  its picture;
- a transformed card (Insectile Aberration; a daybound card at night showing its back face) gets its back face's own picture when the deck
  brought one (`deck_face_art`, looked up by that face's name), else Arena's own copy of that face, and otherwise **no `art`**. Showing the
  front's picture for the back face would be wrong.

## Cards in no deck

A card the game made (Tome of Gadwick's Brainstorm), and a card whose deck brought no picture of it, wears Arena's own copy of that card's
picture (owner's choice), found by the name the viewer already sees (`cards/NamedPicture.kt`, `match/board/MatchArt.kt`). A card shown as
"Face-down" has no name to look up, so it stays without. A game looks each name up once. When the card list can't be read, the card is drawn
without a picture and the game asks again a minute later: a game never waits on it or fails with it.

A window that names cards (a short list, the naming list, what a card was told to name) loads `/api/card-pictures/named?name=...`: any
signed-in player, any card's public picture, so asking says nothing about a game.

## Tokens

A deck may bring token pictures (its decklist's `// Tokens` section, stored in `deck_token`). A token gets the `art` of a token picture
with its name, or its name without " Token" ("Ape Token" matches "Ape"), from its controller's deck first, then the other player's. Only a
token picture is used, never a card's or a face's of that name.

The exceptions: a token that is a **copy** of a card (Cackling Counterpart's Serra Angel) wears that card's picture first, and a prepared
spell's token copy wears its creature's; each falls back to a token picture of its name.

When no deck brought one, a token wears Arena's own copy of that token's picture (owner's choice): of the tokens with its name, the one with
its color, then its size (`match/board/CommonPictures.kt`). So do the things that are not cards of anyone's deck: The Monarch, The Initiative
and the dungeons, on the stack and in the play log. That list is read once, as the match starts.

A token or a marker is on the table for everyone, so its picture reveals nothing hidden, and sending it is the grant as for any other. Where
Arena has no picture either there is no `art`, and the board shows its name.

## Cache and access

`Cache-Control: private, max-age=31536000, immutable` on both the match route and `/api/pictures/{sha}`; both answer through
`respondPicture` in `deck/pictures/PictureRoutes.kt`, always as WebP. `private`, because Cloudflare sits in front of the server and must
keep nothing: a shared cache could serve one viewer's authorised image to somebody never shown it. A browser may keep its own copy: an id
is a content hash, so those bytes cannot come to mean something else.

## Relationship to Deck Depot permissions

Separate on purpose. Seeing an opponent's card during a match grants **no** access to their deck: the Deck Depot's per-deck image route
still requires owning or being shared the deck, and the match names only the pictures of cards it has shown you. Being shown four cards
tells you four cards, not the deck.
