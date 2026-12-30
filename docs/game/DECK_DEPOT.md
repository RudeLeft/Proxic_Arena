# Deck Depot

What a deck belongs to, who can see it, how it changes, and what happens when somebody shares one.

The exact authorization rules are `docs/architecture/DECK_AUTHORIZATION.md`; the Deck Builder page is `DECK_BUILDER.md`; the
package format is `docs/architecture/DECK_PACKAGE_FORMAT.md`. When something will not work:
`docs/operations/troubleshooting/DECK_DEPOT.md`.

## Ownership

Every deck has exactly one owner: the account that put it there (`imported_deck.owner_user_id`, never null).

- The owner is taken from the **session**, never from the request. A client that could name the owner could give a deck away,
  or take one. `import()` requires the owner as a parameter, so an import with no owner can't be written by accident.
- Ownership is **not transferable**: no "give deck away" and no admin override.
- A user row that still owns decks can't be deleted (`ON DELETE RESTRICT`). There is no user deletion today; a future one must
  not quietly take somebody's decks with it.

### ADMIN is not a master key

An administrator has no privileged access to another user's deck: not detail, artwork, shares, deletion or sharing. One
exception: an administrator a deck is shared with may save another printing in it from the print window (`DeckReprint.kt`).
Nothing else consults the role, and a test tries each of those as an admin.

Account administration lives in the Admin page and in `arena-admin`, behind host access; see
`docs/architecture/AUTHORIZATION.md`.

## Private by default

A deck is visible to its owner and to nobody else until the owner shares it. There is no global listing. `GET /api/decks`
returns **two named lists**, so nobody assumes they may manage a deck merely shared with them:

```json
{ "mine": [...], "sharedWithMe": [...] }
```

Each deck in either list carries `wins` and `losses`: the asking player's own results with that deck. A concession counts as
the game it was; a draw is neither; another player's games with a deck shared with them are theirs. They are worked out from
the Hall's kept game list (`hall/HallCache.kt`, `DeckRecords.of` in `hall/DeckRecords.kt`, applied by `withRecords` in
`deck/depot/DeckReading.kt`): no read of their own and no query per deck. A deck never played reads 0 and 0, and so does every
deck when the routes are mounted without the Hall (tests).

A deck's **name and icon** may be shown to other players (the Hall of Champions names the deck a player plays most). Its
**cards** never are, except to whoever it is shared with (owner's choice).

## Sharing

A share is a row, not a copy:

```text
deck_share: share_id, deck_id, shared_with_user_id, created_by_user_id, created_at
            UNIQUE (deck_id, shared_with_user_id)
```

The deck, its entries and its artwork stay exactly where they were.

| | Owner | Shared | No access |
| --- | --- | --- | --- |
| see it in their library | yes | yes, under *Shared with Me* | no |
| open it, with artwork | yes | yes | no |
| use it in a match | yes | yes | no |
| Edit a Copy, Print Proxies | yes (Edit, not a copy) | yes | no |
| save another printing from the print window | yes | administrators only | no |
| rename it, change its icon | yes | **no** | no |
| share, revoke, delete | yes | **no** | no |
| see who else holds it | yes | **no** | no |

The recipient's page hides the controls it would be refused; the server refuses them regardless. A recipient's refusal is
`403`, a stranger's `404`. Hiding is the courtesy, the refusal is the protection.

### Sharing a deck

Open a deck you own and the Share panel appears: a **Share with a Player** list and, under **Shared with**, the current
recipients, each with a **Stop Sharing** button (`ShareLine.tsx`). A recipient opening the same deck sees no panel.

- **By id, from a list.** The deck's share list carries `candidates`: every other active account it is not yet shared with, as
  `userId` and `displayName` (display names are unique). The page sends `POST /api/decks/{deckId}/shares` `{"userId": …}`. An
  id that is no account is a `404` (the route's `SHARE_USER_NOT_FOUND`, which reaches the browser as `NOT_FOUND`, like every
  404). Neither the candidates nor the recipients carry an email or a username.
- **Not yourself:** `CANNOT_SHARE_WITH_OWNER`. The deck is already yours, and a self-share would make the access answer
  ambiguous.
- **Not a disabled account:** `SHARE_USER_DISABLED`. An existing share *survives* the account being disabled and works again if
  it is re-enabled.
- **Twice is fine:** idempotent. Only the request whose row went in is answered `201`; a repeat, or the loser of a race, gets
  `200` (`ON CONFLICT DO NOTHING`, then the row is read back; `DeckAuthorizationTest`).

### Revocation

```text
DELETE /api/decks/{deckId}/shares/{userId}
```

Immediate and server-side. It ends deck detail, the library listing and the deck's own artwork route
(`/api/decks/{deckId}/assets/{assetId}`) together; a test asserts all three, because stopping two of three would look like
success. Revoking a share that is not there is a success.

**What it cannot do:** erase what a browser already downloaded, nor a picture address already shown. The pages load pictures
from `/api/pictures/{sha}`, which any signed-in player may load, so an address already seen keeps working
(`DECK_AUTHORIZATION.md`). Artwork is served `Cache-Control: private`, so no shared cache keeps it, but the viewer's own
browser may hold its copy until that expires. Nothing prevents a screenshot.

### Deleting

Deleting a deck removes its entries and its shares, and leaves artwork that other decks still reference. Only the owner may.

## Where decks come from: the Deck Builder

Decks reach Deck Depot only from the Deck Builder page's **Put in Deck Depot** button (owner's choice). **Deck Depot holds only
playable decks:** a deck gets there only by passing the deck check. Working decks, finished or not, live in the Deck Builder
(saved automatically, changes tracked) and are never offered for a game, shared, or counted in the Hall.

A gold **Build a New Deck** button, first in the library and in an empty one, makes a new working deck and opens the Deck
Builder page with it. If the server does not answer it says "A new deck could not be started. Try again."

Putting a changed deck in either:

- **updates** the Depot deck it came from. It keeps its icon, shares and id, and takes the working deck's name if that was
  changed. Its record starts again at 0-0 after any card change, with a note first (owner: "it's not the same deck anymore");
- or **adds it as a new deck**.

Until then the Depot deck stays exactly as it was. A room that has the deck picked takes the new list; a game already running
keeps the list it started with (the frozen match setup).

How it works:

- `working_deck` / `working_deck_line` hold each player's working decks, with the Depot deck and its `version` each came from.
  `imported_deck.version` starts at 1 and goes up by one on an update that changes any card (main deck or sideboard); a rename
  or icon change leaves it.
- `match_participant.deck_version` records the version each seat played. `DeckRecords` counts only games at the deck's current
  version, so an update that changes cards reads 0-0 without editing the Hall's history.
- **Edit** (your own deck) opens its one working deck, made from its lines the first time. **Edit a Copy** (a deck shared with
  you) makes a working deck of your own, not linked for an update.
- `working_deck.tab_position` is a deck's place among the page's open tabs, empty while it is put away. A tab's **Make a Copy**
  makes a working deck under the next free name, linked to nothing.
- A deck from the builder has no package checksum (`package_sha256` NULL, source "Deck Builder"): the once-per-package rule is
  the import's.

**The package route** (`POST /api/decks/import`, session and CSRF) remains for Arena's own tests; no page uses it, and it is off
unless `DECK_IMPORT_ENABLED=true`. A failed
import creates no ownership and no rows. Each account may import a given package once: a re-import by the same owner is refused
and names the existing deck, while another owner may import the same package, which adds no image bytes. Decks the retired
Windows Deck Builder sent stay as they are.

## The library page

- The Deck Depot never opens a deck by itself, because that would load all its card pictures before anyone asked. Cards show at
  Large until the player picks another size, which that computer remembers (owner's choice).
- A deck's page shows the token pictures it brought in a **Tokens** band under its cards, outside the card count.
- The words kept with a deck's card are for its front face only. A two-faced card turned over whose back picture fails shows the
  back face's name and no words.

### Names, and renaming

**A player's deck names are unique to that player,** across Deck Depot **and** working decks (owner's choice). The comparison
ignores capitals and surrounding spaces, so "Burn" and " burn" are the same name; two players may each have a "Burn". A Depot
deck and its own working deck share one name, and renaming the Depot deck renames its working deck. In the Deck Builder a taken
name is refused with the next free one offered ("Goblins 2"). An import whose name is taken is refused with `409
DECK_NAME_TAKEN`; another name is the optional multipart field `name`. Names you type are 1 to 80 characters on one line (`422
INVALID_DECK_NAME`).

```text
PATCH /api/decks/{deckId}    {"displayName": "New name"}
```

**Rename** is the owner's (owner's choice); a clash is `409`. It is allowed while the deck is selected in a room, because
rooms, setups and matches all hold the deck's id; the room is re-sent at the same revision so its members see the new name
without a Start game in flight being turned away.

The rule is not a database constraint: duplicates older than the rule are left as they are, and a unique index can't be built
over them. The check runs in the writing transaction under a per-owner advisory lock, so two writes racing for one name can't
both win.

### Deck icons

```text
PUT /api/decks/{deckId}/icon    {"icon": "goblin"}    (or null)
```

Every deck shows one of the owner's 100 round icons (`frontend/src/assets/deck-icons/`, named in `DeckIcons.NAMES`). The
library's entries carry `icon` (the owner's choice, or `null`) and `colors` (the deck's colour identity in WUBRG order, as Forge
reports each card at import; `""` colourless; `null` until Forge has been asked, which the background fill does once). With no
choice the page shows the icon its colours suggest (`deckIcons.tsx`). **Change Icon** opens the picker. A name outside the set is
`422 INVALID_ICON`. The icon shows where the deck's name does: the list, the deck's header, your own deck dropdown in a room.

### Cards that can't be played yet

Each entry of `GET /api/decks/{deckId}` carries `notPlayable` (`false` unless marked, `deck_entry.not_playable`). The Lobby's
deck check (`MatchPreflight`) writes it each time the engine answers for the deck: the cards it can't build are marked, every
other card cleared. A deck never checked since it came shows no marks; the engine already refuses cards it doesn't know before a
deck gets in.

The check's red card in the Lobby names no card (`NOT_PLAYABLE_YET`, `docs/architecture/LOBBY_PROTOCOL.md`), and its Open in
Deck Depot button opens `/decks?deck=<deckId>`. There each marked card's picture is greyed a little and its name line ends in red "Not
playable yet" (Small, Medium and Large; no words over the picture). Under the deck's name one red line names every such card:
"Can't be played yet: Oracle of the Alpha and Faceless Agent", never "and N more". Such a deck is refused at the table (owner's
choice).

## Print Proxies

**Print Proxies** (AGENTS CARD-004), on the Deck Builder's open deck and in a Depot deck's header, makes a US Letter PDF of the
deck at real card size: nine a page, a 0.04 in cutting gap, rounded hairline borders, pictures never stretched. It is only for a
signed-in player, from their own working deck or Depot deck or one shared with them.

- The server fetches each exact printing's Scryfall PNG through its own Scryfall client and pace, caches it in
  `<data>/temp/print-png` (fetched again when older than Scryfall's stamp), and writes the PDF with its own small writer
  (`deck/print/ProxyPdf.kt`, no library) into `<data>/temp/print-pdf`. The daily clean-up removes both after a day
  (`UploadCleanup`).
- One job per player; Cancel or closing the window removes its partial files.
- Routes: `POST /api/print/plan`, `POST /api/print/jobs`, `GET` / `DELETE /api/print/jobs/{id}`, `GET
  /api/print/jobs/{id}/pdf`.
- A printing with no picture is picked in the print window. From Deck Depot that pick changes the Depot deck's printing in place
  (`POST /api/decks/{deckId}/printing`, the deck's owner, or an administrator it is shared with). The cards are the same, so
  `version` stays and the record is kept; the working deck made from it follows.
- A deck holds one picked picture for each token name, so two different tokens with the same name wear the same picked picture in
  a game.
- The sheet holds every main-deck copy, then the sideboard, then one of each token and Role sheet the deck makes. More tokens only
  fill the empty places on the last page; they never add another. Tokens that look different print separately. Unticking a part
  leaves it out of the PDF, never out of the deck (owner's choice).

## Storage

Ownership and sharing are **database** concepts; no file belongs to a player.

```text
/data/art/original/<aa>/<sha256>.webp       the picture, a WebP, as sent or as the picture copy made it; also the close-up
/data/art/display/<aa>/<sha256>.webp        the table's copy, WebP 80
/data/art/display/<aa>/<sha256>.nowebp      the copy was no lighter than the original: the original is served
```

Every original is its own close-up, never squeezed again; only the table copy is made from it (`PictureCopies`; the
picture copy makes both from Scryfall's PNG). An old
`/data/art/zoom/` folder is not made or read; only the clean-ups still look in it.

Pictures that neither a deck nor the picture copy (`card_picture`) holds are removed by a weekly sweep once unused for 30 days
(`PictureCleanup`).

The asset id **is** the SHA-256 of the image, so one file is shared by every deck that uses that printing, whoever owns them, and
is counted once. This is why the artwork check is "is this asset part of a deck you may see" rather than "is this asset yours".
