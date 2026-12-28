# Deck Depot

PHASE_04 §4.168. What a deck belongs to, who can see it, and what
happens when somebody shares one.

The exact authorization rules are `DECK_AUTHORIZATION.md`. When
something will not work, `docs/operations/troubleshooting/DECK_DEPOT.md`. The
package format itself is unchanged from Phase 2 —
`DECK_PACKAGE_FORMAT.md`.

---

## Ownership

Every deck has exactly one owner: the account that uploaded it.

```text
imported_deck.owner_user_id -> app_user.user_id   NOT NULL
```

- The owner is taken from the **session**, never from the request
  (§4.6, §4.52). A client that could name the owner could give a deck
  away, or take one. `import()` requires the owner as a parameter, so
  an ownerless import cannot be written by accident (§4.53).
- Ownership is **not transferable** in Phase 4 (§4.17). There is no
  "give deck away" and no admin override.
- `ON DELETE RESTRICT` on the user: §4.92 leaves user deletion
  unimplemented, and a future `DELETE` that quietly took somebody's
  decks with it would be a worse discovery than a foreign key
  complaining.

### ADMIN is not a master key

An administrator has no privileged access to another user's deck (§4.49,
§4.50) — not detail, artwork, shares, deletion or sharing. One exception
(spec 0279): an administrator a deck is shared with may save another
printing in it from the print window (`DeckReprint.kt`). Nothing else
consults the role, and a test tries each of those as an admin, because
"it does not do that" is only worth believing once somebody has tried.

Account administration lives in the Admin page (PHASE_07 §7.67) and in
`arena-admin`, behind host access; see `AUTHORIZATION.md`.

---

## Private by default

A deck is visible to its owner and to nobody else until the owner
shares it (§4.3).

`GET /api/decks` returns **two named lists**:

```json
{ "mine": [...], "sharedWithMe": [...] }
```

Two lists rather than one array with a flag, because §4.60 asks that
nobody assume they may manage a deck merely shared with them, and a
shape that cannot express "mixed" enforces that better than a field
the page has to remember to read.

There is no global listing (§4.62). The endpoint that used to return
every deck in the database now returns only what you may open — a
behaviour change to a live endpoint, not a new feature.

Since spec 0137 each deck in either list also carries `wins` and
`losses`: the asking player's own results with that deck, from the
games already saved (a concession counts as the game it was; a draw is
neither; another player's games with a deck shared with them are
theirs). They are worked out from the Hall's kept game list
(`hall/HallCache.kt`, `hall/DeckRecords.kt` `DeckRecords.of`, applied by
`deck/depot/DeckReading.kt` `withRecords`): no read of their own and no query
per deck. A deck never played, and every deck when the routes are
mounted without the Hall (tests), reads 0 and 0.

---

## Sharing

A share is a row, not a copy (§4.19):

```text
deck_share: share_id, deck_id, shared_with_user_id, created_by_user_id, created_at
            UNIQUE (deck_id, shared_with_user_id)
```

The deck, its entries and its artwork stay exactly where they were.
Sharing with three people duplicates nothing.

### What a recipient may and may not do

| | Owner | Shared | No access |
| --- | --- | --- | --- |
| see it in their library | yes | yes, under *Shared with Me* | no |
| open it, with artwork | yes | yes | no |
| use it in a match (§4.47) | yes | yes | no |
| Edit a Copy, Print Proxies | yes (Edit, not a copy) | yes | no |
| save another printing from the print window | yes | administrators only (spec 0279) | no |
| share, revoke, delete | yes | **no** (§4.23, §4.24, §4.80) | no |
| see who else holds it | yes | **no** (§4.99) | no |

The recipient's UI hides the controls it would be refused; the
server refuses them regardless. Hiding is the courtesy, the refusal
is the protection.

### The rules that bite

- **Not yourself** (§4.27) — `CANNOT_SHARE_WITH_OWNER`. The deck is
  already yours, and a self-share would make the access answer
  ambiguous.
- **Not a disabled account** (§4.28) — `SHARE_USER_DISABLED`. An
  existing share *survives* the account being disabled and works
  again if it is re-enabled: that is the account's state talking,
  not the share's.
- **Twice is fine** (§4.33) — idempotent, answered `200` rather than
  `201`. The insert uses `ON CONFLICT DO NOTHING` and reads the row
  back, so two requests racing end with one share (§4.104). Only the
  request whose row went in is answered `201`; the other gets `200`, as
  a repeat does (both could be answered `201` until 2026-11-04, owner;
  `DeckAuthorizationTest`).
- **A player picked from the list, by id** (spec 0154; by username until
  then, §4.29). The deck's share list carries `candidates`, every other
  active account it is not yet shared with, as `userId` and `displayName`
  (display names are unique since spec 0154); the page offers them by
  display name in a **Share with a Player** list and sends `POST
  /api/decks/{deckId}/shares` `{"userId": …}`. An id that is no account
  is a `404` (the route's `SHARE_USER_NOT_FOUND`, which reaches the
  browser as `NOT_FOUND`, like every 404). Neither the candidates nor the
  recipients carry an email or a username.

### Revocation

```text
DELETE /api/decks/{deckId}/shares/{userId}
```

Immediate and server-side (§4.35). It ends deck detail, the library
listing and the deck's own artwork route (`/api/decks/{deckId}/assets/{assetId}`)
together — a test asserts all three, because stopping two of three
would look like success. Since spec 0052 the pages load pictures from
`/api/pictures/{sha}`, which any signed-in player may load: an address
already seen keeps working after a revoke (`DECK_AUTHORIZATION.md`).

Idempotent: revoking a share that is not there is a success, since
the end state is the one asked for.

**What it cannot do** (§4.36): erase what a browser already
downloaded, nor a picture address they were already shown (above).
Artwork is served `Cache-Control: private`, so no shared cache keeps
it, but the viewer's own browser may hold its copy until that expires. Revocation governs the server, not pixels already
delivered — and nothing prevents a screenshot.

---

## Workflows

### Decks that change: the Deck Builder (spec 0272, R7)

**Since Phase 13** (owner, Decisions 137 and 140) decks reach Deck Depot from the Deck Builder page's
**Put in Deck Depot** button, and since spec 0291 only from there. **Deck Depot holds only playable
decks**: a deck gets there only by passing the deck check, as an import does. Working decks, finished or
not, live in the Deck Builder (saved automatically, changes tracked) and are never offered for a game,
shared, or counted in the Hall. Sending a changed deck either **updates** the Depot deck it came from
(it keeps its icon, shares and id, and takes the working deck's name if that was changed; its record
starts again at 0-0 after any card change, with a note first: owner, "it's not the same deck anymore")
or **adds it as a new deck**. Until it is sent, the Depot deck stays exactly as it was. A room that has
the deck picked takes the new list; a game already running keeps the list it started with (the frozen
match setup).

How (spec 0272, migration V054):

- `working_deck` / `working_deck_line` hold each player's working decks, with the Depot deck and
  its `version` each came from. `imported_deck.version` starts at 1 and goes up by one on an
  Update that changes any card (main deck or sideboard); a rename or icon change leaves it.
- `match_participant.deck_version` records the version each seat played; `DeckRecords` counts only
  games at the deck's current version, so an Update that changes cards reads 0-0 without editing
  the Hall's history.
- **Edit** (your own deck) opens its one working deck, made from its lines the first time;
  **Edit a Copy** (a deck shared with you) makes a working deck of your own, not linked for Update.
  Both are every player's since Gate A (Decision 158, spec 0282), like the page.
- Names stay unique per player across Deck Depot **and** working decks; a Depot deck and its own
  working deck share one, and renaming the Depot deck renames its working deck. A taken name is
  refused with the next free one offered ("Goblins 2").
- `working_deck.tab_position` (spec 0284, migration V056) is a deck's place among the page's open tabs, empty
  while it is put away. A tab's **Make a Copy** makes a working deck under the next free name, linked to nothing.
- A deck put in from the builder has no package checksum (`package_sha256` NULL, source
  "Deck Builder"): the once-per-package rule is the import's, and a builder deck is no package.

### Print Proxies (spec 0279, AGENTS CARD-004)

**Print Proxies**, on the Deck Builder's open deck and in a Depot deck's header, makes a US Letter
PDF of the deck at real card size, by the Windows Deck Builder's print rules (nine a page, the
0.04 in cutting gap, rounded hairline borders, pictures never stretched). Only for a signed-in
player, from their own working deck or Depot deck or one shared with them (every player since
Gate A, spec 0282). The server fetches each exact printing's Scryfall PNG through its own Scryfall
client and pace, caches it in `<data>/temp/print-png` (fetched again when older than Scryfall's
stamp), and writes the PDF with its own small writer (`deck/print/ProxyPdf.kt`, no library) into
`<data>/temp/print-pdf`; the daily clean-up removes both after a day (`UploadCleanup`). One job per
player; Cancel or closing the window removes its partial files. Routes: `POST /api/print/plan`,
`POST /api/print/jobs`, `GET` / `DELETE /api/print/jobs/{id}`, `GET /api/print/jobs/{id}/pdf`.

A printing with no picture is picked in the print window. From Deck Depot that pick changes the
Depot deck's printing in place (`POST /api/decks/{id}/printing`, the deck's owner, or an
administrator it is shared with): the cards are the same, so `version` stays and the record is
kept (Decision 155 narrows Decision 140 Q7); the working deck made from it follows.

- A deck holds one picked picture for each token name, so two different tokens with the same
  name wear the same picked picture in a game.
- The sheet holds every main-deck copy, then the sideboard, then one of each token and Role
  sheet the deck makes. More tokens only fill the empty places on the last page; they never add
  another. Tokens that look different print separately. Unticking a part leaves it out of the
  PDF, never out of the deck (owner's choice).

### Where decks come from

A gold **Build a New Deck** button, first in the library, makes a new
working deck and opens the Deck Builder page with it (spec 0291,
Decision 168); an empty library has the same button. If the server does
not answer it says "A new deck could not be started. Try again." Until
then (specs 0022-0145) decks were sent by the Windows Deck Builder from a
linked computer; those decks stay as they are.

The package route (`POST /api/decks/import`, session and CSRF, §4.51)
remains for Arena's own tests; no page uses it. The Phase 2 pipeline is
unchanged (§4.55), and a failed import creates no ownership and no rows
(§4.75, §2.18).

A deck's page shows the token pictures it brought in a **Tokens** band
under its cards, outside the card count. A deck now arrives without
the page opening it, so the icon its colours suggest shows until one
is chosen from **Change Icon** (spec 0012's "Choose an icon" after an
import went with the upload box). Choosing one is the owner's, later,
from **Change Icon**.

**The same package may be imported by different owners** (PHASE 4
AMENDMENT 4). Each account may import a given package once; a
re-import by the same owner is refused and names the existing deck,
because that deck is theirs to be told about. Storage cost of a
second owner's copy, measured: zero image bytes — artwork is
content-addressed.

- The Deck Depot never opens a deck by itself, because that would load all its card pictures
  before anyone asked. Cards show at Large until the player picks another size, which that
  computer remembers (owner's choice).

### Names, and renaming (PHASE_07 §7.65)

**A player's deck names are unique to that player** (owner decision
18). The comparison ignores capitals and surrounding spaces, so
"Burn" and " burn" are the same name; two players may each have a
"Burn". An upload whose name you already use is refused with `409
DECK_NAME_TAKEN`; another name is the optional multipart field `name`. Names you type are 1 to 80
characters on one line (`422 INVALID_DECK_NAME`).

```text
PATCH /api/decks/{deckId}    {"displayName": "New name"}
```

**Rename** is the owner's (owner decision 17): a recipient gets `403`,
a stranger `404`, a clash `409`. It is allowed while the deck is
selected in a room, because rooms, setups and matches all hold the
deck's id; the room is re-sent at the same revision so its members see
the new name without a Start game in flight being turned away.

Not a database constraint: duplicates imported before the rule are
left as they are, and a unique index cannot be built over them. The
check runs in the writing transaction under a per-owner advisory lock,
so two uploads racing for one name cannot both win.

### Deck icons (spec 0012)

```text
PUT /api/decks/{deckId}/icon    {"icon": "goblin"}    (or null)
```

Every deck shows one of the owner's 100 round icons
(`frontend/src/assets/deck-icons/`, named in `DeckIcons.NAMES`). The
library's entries carry `colors` (the deck's colour identity in WUBRG
order, as Forge reports each card at import; `""` colourless; `null`
until Forge has been asked, which the background fill does once for
older decks) and `icon` (the owner's choice, or `null`). With no
choice the page shows the suggestion from the colours
(`deckIcons.tsx`). Setting it is the owner's: a recipient gets `403`, a
stranger `404`, a name outside the set `422 INVALID_ICON`. "Change Icon" opens the picker. The icon
shows where the deck's name does (the list, the deck's header, your own
deck dropdown in a room). Since spec 0018 (owner H8, 2026-10-27) a
deck's **name and icon** may be shown to other players -- the Hall of
Champions names the deck a player plays most -- but its **cards** never
are, except to whoever it is shared with.

### Cards that can't be played yet (spec 0259 item 9)

Each entry of `GET /api/decks/{deckId}` carries `notPlayable` (`false`
unless marked). The Lobby's deck check (`MatchPreflight`) writes it each
time the engine answers for the deck: the cards it can't build are marked,
every other card cleared (`deck_entry.not_playable`, V051). A deck never
checked since its import shows no marks (the import refuses cards the
engine doesn't know already). The check's red card in the Lobby names no
card (`NOT_PLAYABLE_YET`, `LOBBY_PROTOCOL.md`) and its Open Deck Depot
button opens `/decks?deck=<deckId>`; there each marked card's picture is
greyed a little and its name line ends in red "Not playable yet" (Small,
Medium and Large; spec 0265, Decision 132 Q3 A: no words over the picture,
was a red NOT PLAYABLE YET tag on it), and under the deck's
name one red line names every such card ("Can't be played yet: Oracle of
the Alpha and Faceless Agent", never "and N more"). Such a deck is still
refused at the table (owner decision D2).

- The words kept with a deck's card are for its front face only. A two-faced card turned over
  whose back picture fails shows the back face's name and no words.

### Share, revoke, delete

Open a deck you own and the Share panel appears: a **Share with a
Player** list (every other active account not yet shared with) and,
under **Shared with**, the current recipients, each with a **Stop
Sharing** button (`ShareLine.tsx`). A
recipient opening the same deck sees no panel.

Deleting a deck removes its entries and its shares (§4.78, §4.91),
and leaves artwork that other decks still reference (§2.135). Only
the owner may delete; a recipient is refused with `403` and a
stranger with `404`.

---

## Legacy Phase 2 decks

Two decks existed before ownership did — one on the development
stack, one on the production host, both imported by the owner.

`V004` assigns them **explicitly, by username**, under owner decision
D1 (2026-10-16). §4.14 forbids assigning decks to "the first admin"
or "the first user"; naming the account the owner identified is a
different thing. Where that account does not exist, the migration
raises with what is wrong and what to do rather than failing through
a constraint.

Nothing was deleted, and nothing was guessed.

---

## Storage

Ownership and sharing are **database** concepts. No file moved, and
none will (PHASE 4 AMENDMENT 1).

```text
/data/art/original/<aa>/<sha256>.webp       the picture, a WebP as sent (spec 0165; before:
                                            .png, .jpg since spec 0051, .webp since 0147,
                                            all made WebP by spec 0161's job); the close-up
/data/art/display/<aa>/<sha256>.webp        the table's copy, WebP 80 (spec 0121; a .jpg
                                            before, a .png before spec 0051)
/data/art/display/<aa>/<sha256>.nowebp      the copy was no lighter than the original:
                                            the original is served
/data/art/zoom/<aa>/<sha256>.nowebp         left by specs 0147 and 0161; not made or read
                                            since spec 0165 (the close-up copies, .webp
                                            and .jpg, are gone)
```

Every original is its own close-up, never squeezed again; only the table
copy is made from it (`PictureCopies`; spec 0147 for the Deck Builder's
WebP, every picture since spec 0165).

Pictures that neither a deck nor the picture copy (`card_picture`, spec
0270) holds are removed by a weekly sweep once unused for 30 days
(`PictureCleanup`, spec 0052).

The asset id **is** the SHA-256 of the image, so one file is shared
by every deck that uses that printing, whoever owns them. This is
also why §4.68's artwork check is "is this asset part of a deck you
may see" rather than "is this asset yours" — the question of whose
an image is has no meaning in a content-addressed store.

Roughly 1.1 MB per distinct printing as a PNG (measured over the 275-card corpus), a fraction of that as the WebP
Arena keeps (the Windows Deck Builder sent a JPEG from spec 0051, only WebP since spec 0165), counted once no matter
how many decks or owners reference it.
