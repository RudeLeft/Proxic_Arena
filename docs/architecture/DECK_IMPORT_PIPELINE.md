# Deck import pipeline

PHASE_02 §2.124. What happens between a player choosing a file and a
deck existing, and where each step's code lives.

The contract for the package itself is `DECK_PACKAGE_FORMAT.md`.

---

## Flow

```text
browser (Arena's own tests)
    │  POST /api/decks/import, session + CSRF
    ▼
upload ────────────────────────── DeckRoutes.handleImport
    │  one .zip, multipart; the owner is the session's account
    │  streamed to /data/temp/uploads/upload-<uuid>.zip
    │  route limit 150 MB; the GLOBAL body limit stays at 1 MB
    ▼
inspect ───────────────────────── PackageInspector
    │  central directory only; NOTHING is written yet
    │  first (spec 0165, OldPictures): a PNG or JPEG card picture or
    │  art crop, carried or named in pictures.json, refuses the whole
    │  deck in one sentence (OLD_PICTURE_FORMAT)
    │  type, size, entry count, paths, duplicates, ratio, shape
    ▼
checksum ──────────────────────── ArtStore.sha256Of
    │  SHA-256; a package this owner already imported stops here
    ▼
parse ─────────────────────────── DeckListParser
    │  the single root .txt, UTF-8, LF or CRLF
    ▼
legality, certain part ───────── OpenFormat.certainViolations
    │  what needs no Forge, BEFORE Forge: refusing is free,
    │  resolving costs ~3 s
    ▼
name ──────────────────────────── DeckNames.taken
    │  one of this owner's deck names already: DECK_NAME_TAKEN
    ▼
resolve ───────────────────────── CardResolver -> forge-worker
    │  one child JVM, whole deck in one request
    │  printing checked; another printing of a card is kept (spec 0024)
    ▼
legality, the rest ────────────── legalityByForge
    │  60-100 cards, max 4 copies, basics unlimited; Contraptions and
    │  Attractions (as Forge reads them) in their own decks, outside
    │  the 60-100: at least 15 / 10, one copy each (Phase 8 Amd 3)
    │  then CARDS_NOT_RESOLVED for any card Forge can't play
    ▼
artwork ───────────────────────── ArtStore.store
    │  one member at a time into staging, decoded, hashed
    │  stored content-addressed, as sent (a WebP); its table copy made
    │  pictures.json: each named picture must be in one of the
    │  owner's decks (PICTURE_NOT_HELD otherwise), spec 0022
    ▼
persist ───────────────────────── DeckImporter.persist
    │  ONE transaction: imported_deck, art_asset, deck_entry,
    │  deck_face_art (back faces), deck_token (token pictures),
    │  deck_crop_art (art crops, spec 0051)
    ▼
cleanup ───────────────────────── always, including on failure
    │  /data/temp/deck-imports/<id> removed
    ▼
201 Created
```

## The second way in: Put in Deck Depot (spec 0272)

Since Phase 13 a deck also reaches Deck Depot from the Deck Builder page (`WorkingDeckPut`), with
no package. Its list is the working deck's lines; its pictures come from the picture copy
(`card_picture`, fetched then for a printing not copied yet) or, for a deck that came from Deck
Depot, the pictures that deck already wears. The checks are the import's own, with the same player
words. First, a card still waiting for its picture is refused (`PICTURE_WAITING`); then
`OpenFormat.certainViolations`, `DeckNames.taken`, `CardResolver`, `SideboardUse`,
`legalityByForge`, `cardsRefused`; last, a printing with no picture is refused by name
(`PICTURE_MISSING`). It writes the same rows through `saveDeck` / `saveDeckLines` (`DeckRows.kt`)
in one transaction, or for an **Update** replaces the Depot deck's lines, back faces and crops in
place (same id; tokens kept, except one the player picked another picture for).

**The deck column's check (spec 0275, Decision 151).** Since spec 0275 the stop list comes from
`WorkingDeckCheck` (`deck/builder/WorkingDeckCheck.kt`): the engine's deck rules (`DeckPool`, read
from `DeckRules`) for each card's section and whether its printing matters, then
`OpenFormat.validate` and the import's own words (`CardResolution.wordsFor`, `SideboardUse`). The
page asks it at once as the deck changes (`POST /api/working-decks/check`, any signed-in player
since spec 0282): the reasons (each stops the deck or only warns, with the lines it is
about and, for a deck size missed, that size as `limit`, spec 0298), each line's card (`CheckCards`:
cost, group, picture), "Sideboard left out", and what the deck brings.
Put in Deck Depot runs the same `stops` first, so its refusal has the page's words; it falls back
to `certainViolations` only when the rules document is not there, and still asks the engine
(`legalityByForge`) when the stops pass. More than one copy of a legendary permanent only warns.
**Brought with the deck** (`BroughtCards.kt`, ported from the Windows app's `arena_tokens.py` and
`arena_check.py`): from the card list's related parts, the tokens and Role sheets the deck's cards
make (sent as token cards, Role sheets with their second face turned, `TurnedPicture`), meld
results and Specialize faces (filed as pictures by their own name, `deck_face_art`); never counted,
never a reason to refuse. An Update keeps the deck's own token cards, adds brought ones it lacks,
and replaces one the player picked another picture for (spec 0294).

## Steps

### Upload

`POST /api/decks/import` (a signed-in browser), multipart, one `.zip` and
an optional typed `name`. No page uses it: players' decks come from the
Deck Builder page (`WorkingDeckPut`), and this route is used by Arena's
own tests. The Windows Deck Builder's own send went with spec 0291.

The route carries its **own** 150 MB limit. The global body limit
stays at 1 MB: raising it instead would let every endpoint accept a
deck-sized body.

The uploaded filename is a **label**, used for display. It is never
used as a path.

- Ktor caps one multipart part at 50 MiB unless told otherwise, and a deck package may be 150
  MB. The route therefore passes its own body limit as `formFieldLimit`; without it, a package
  over 50 MiB fails.

### Staging

```text
/data/temp/uploads/upload-<uuid>.zip   the upload
/data/temp/deck-imports/<uuid>/        extraction
```

Under `/data`, **never `/tmp`**. The production container runs with
a read-only root filesystem and `/tmp` on a tmpfs — extracting there
would consume RAM rather than disk, and a 150 MB package would be
150 MB of memory.

Each send deletes its own when it ends. What a killed server leaves is
cleared by a daily check (`UploadCleanup.kt`, spec 0246; the first run 7
minutes after every start): anything in these two folders, and any
half-written `<hash>….part` picture under `art/original`, `art/display`
and `art/zoom`, that nothing has written to for 24 hours. A send in
progress is always younger than that.

### Archive validation

Everything is decided from the archive's central directory, before
any member is written. A check performed *during* extraction has
already let the bytes through. The sizes the directory declares are
the uploader's word, though, so each member is also read at most one
byte past its limit when it is taken out (`DeckImporter.runImport`'s
decklist read, `copyAtMost` for pictures): one that inflates past its
claim is refused (`DECK_TEXT_TOO_LARGE`, `IMAGE_TOO_LARGE`) rather than
filling the disk.

Rejections are listed in `DECK_PACKAGE_FORMAT.md` §6.

### TXT parsing

The single root `.txt`. The header's format label is parsed and
discarded; legality is Arena's own determination.

### Forge resolution

**Whether a card is playable, and what it does, is never answered from
the server's own data.** Since Phase 13 (owner, Decision 137; spec 0268)
the server keeps a copy of Scryfall's card list for searching and building
decks (AGENTS CARD-001). That copy names cards, printings and pictures; it
is never asked whether a card is playable, which printing the engine
accepts, or what a card does. Resolution is still a question asked of a
worker process:

```text
server ──RESOLVE_CARDS──▶ forge-worker (child JVM)
       ◀──CARDS_RESOLVED─ one result per entry
```

One worker per request, whole deck at once: Forge costs ~2.8 s and
~611 MB to load, so a worker per card would be 40 GB for a 65-card
deck.

Outcomes: `RESOLVED`, `NOT_FOUND`, `PRINTING_MISMATCH`,
`UNAVAILABLE`. `NOT_FOUND` refuses the import, naming
the card. `UNAVAILABLE` (the card checker could not be asked) refuses it
once, naming no card: "The cards could not be checked just now. Try
sending the deck again in a minute." (`CardResolution.NOT_CHECKED`,
`DeckImporter.cardsRefused`, spec 0114). `PRINTING_MISMATCH` is accepted since spec 0024 (owner
2026-10-27): the line keeps its printing and picture, and Forge plays
the printing it has (`resolved_set`, `resolved_number`) -- except for a
card whose printing changes what it does (`printingMatters`), which is
refused as before. (A fifth, `USES_STICKERS`, refused a card that uses
Unfinity's stickers from spec 0129, owner 2026-11-29, until spec 0218,
Decision 92, built the sticker windows and removed it: such a card now
resolves like any other, and the game gives its deck sticker sheets,
`docs/game/OPEN_FORMAT.md` §4.2b.)

**The Deck Builder's card search (spec 0273).** The card list is searched in
the player's browser, not on the server. Once per card list update (and per
deck rules version) the server makes one compact search file
(`cards/SearchFile.kt`, `cards/CardSearch.kt`; about 6 MB gzipped for the
whole list): `GET /api/cards/search` names it, `GET /api/cards/search/{id}`
serves it once gzipped with a year-long immutable cache, and an old id answers
404. Its "Arena can play" mark per card is read from the engine's deck rules
(`DeckRules`, the same source Deck Depot's checks use), never
from the card list. The browser builds the Windows Deck Builder's bitset
index from it in a Web Worker (`frontend/src/search/worker.ts`,
`engine.ts`, `client.ts`). Exact look-ups stay on the server, from the
same card list (`cards/CardLookupRoutes.kt`): `POST /api/cards/lines` (a pasted
list's lines) and, since spec 0274, `GET /api/cards/printings?name=` (the
printings window's list: every printing of one exact name, newest first,
with its set name, artist, whether it has a picture, and the formats the
card can be played in, spec 0292; `&tokens=true` asks for the token of
that name, spec 0294). `GET /api/cards/search` also says the file's
unpacked size (`unpacked`), so the page can say how much has arrived. All
of `/api/cards` is for any signed-in player (spec 0282).

**The Deck Builder page (spec 0274, Decision 150).** `/deck-builder`
(`frontend/src/builder/DeckBuilderPage.tsx`), reached from the header's "Deck Builder" button, shown to every
signed-in player since Gate A (`shell/Shell.tsx`, spec 0282). Open decks are tabs above the columns
(`BuilderTabs.tsx`, spec 0284). Three columns: the filters (`BuilderFilters.tsx`, spec 0273's criteria
and live counts), the results (`BuilderResults.tsx`: Pictures and List, drawing only what is on screen
and asking the worker for 60 rows at a time), and the deck (`BuilderDeck.tsx`, spec 0272's working
decks; since spec 0275 the deck column of `BuilderDeckLines.tsx`: a top that stays, Deck Depot's groups
scrolling under it, folded bars for the sideboard, side decks and "Brought with the Deck"). A card's
printings window is `BuilderPrintings.tsx`; a quick add takes the printing on show, or the default when
that one has no picture (`printingPick.ts` `printingToAdd`, spec 0292; the default is `defaultPrinting`
there, the newest English paper printing with a picture). The page's code and the card file load only on this page. Since
spec 0277 (Decision 153) a Deck Stats button in the results header opens the deck stats window
(`BuilderStats.tsx`): the numbers are the Windows app's `analysis.py`, ported to `deckStats.ts`, worked
out in the browser over the open deck's main deck (the deck column's lines in its own order) with each
card's type line, mana cost, mana value, color identity and mana made read from the card file by the
search worker (`facts`); no server call. The sample hand shows the deck's picked printings.

**Decklists in and out (spec 0278, Decision 154).** A list comes in through
**From a List**, in the + menu of the deck tabs and in the deck column when no
deck is open (`BuilderFromList.tsx`): pasted or typed into its box, or a .txt
file uploaded or dropped on the box (decoded in the browser as the Windows
app's `read_deck_text` does: a byte-order mark says UTF-8 or UTF-16, else
UTF-8, else Windows-1252; `decklists.ts listFileText`). The one reader is the
server's `POST /api/cards/lines` (`cards/PastedLists.kt read`, ported from the
Windows app's `deck_from_text`): every line style it reads, the exact printing,
else that set's, else the whole line as a name. It answers each line by its
place in the list (the window marks it in the box), the name, and the format in
brackets after it (spec 0292), from a `// Name (format)` first line, every line
that names no card, every section it skips (Maybeboard, Considering, Tokens,
Stickers, About) with its line count, and, for a printing with no picture, the
one it is swapped for (that set's with a picture, else the newest English paper
one; Decision 141 Q3). Attractions and Contraptions headings are read into the
deck (each card's type puts it in its side deck); a bare line that reads as a
heading ("Creatures (24)", "Lands:") is not a card. Make the Deck always makes
a new working deck. **Download** on the open deck's Saved line is a menu of two
files made in the browser (spec 0287): Every Card's Details (.JSON,
`deckToJson`) and Plain List (.TXT, `deckToText`): a `// Name (format)` line
(no brackets when the deck has no format, spec 0292), `Deck`, each line as `4
Goblin Guide (ZEN) 126`, then `Sideboard`, `Attractions` and `Contraptions`
when the deck has them; read back, it gives the same deck.

- The server keeps the engine's card pool on disk by Forge commit and `POOL_REVISION`. Raise
  `POOL_REVISION` whenever the worker's card pool answer changes shape or meaning without a new
  Forge; otherwise the old pool is used for ever.

### Picture validation

Magic bytes (a WebP only since spec 0165: `RIFF....WEBP`; PNG, JPEG
since spec 0051 and WebP since spec 0147 before), then the size from the
header, then a real decode by libwebp's `dwebp` -- except a picture whose
hash is already stored with its copy, which is kept without decoding it
again (its bytes were decoded when first stored). A PNG or a JPEG renamed
`.webp` is refused by its first bytes, `NOT_A_PICTURE` ("The picture for
Lightning Bolt is not a WebP file."). **A server without `dwebp` can read
no picture** (every one is "could not be opened"); the start logs an
error saying so (`DwebpDecoder`), and
`docs/operations/troubleshooting/DECK_IMPORT.md` says what to do. The extension is never trusted — a picture
that is really a payload must not reach disk under a name the browser
might serve.

### Internal manifest

The database rows **are** the manifest: `imported_deck` carries the
schema version, and `deck_entry` carries each line with what Forge
said about it. A separate JSON file would be a second source of
truth that can disagree.

### Database persistence

One transaction. Either the whole deck exists or none of it does.

```text
imported_deck   one row, (owner_user_id, package_sha256) UNIQUE (V005)
art_asset       one row per distinct image, shared across decks
deck_entry      one row per decklist line
deck_face_art   a back face's own picture (V015)
deck_token      a token's picture (spec 0022)
deck_crop_art   a card's art crop (V033, spec 0051)
```

### File promotion

Art is **content-addressed**, so there is no promotion step:

```text
/data/art/original/<ab>/<sha256>.webp       the picture, a WebP, as sent (spec 0165);
                                            the close-up. Before: made from the PNG or
                                            JPEG sent (spec 0161), or .png / .jpg
/data/art/display/<ab>/<sha256>.webp        384 px wide (a narrower picture keeps its
                                            width), WebP 80 (spec 0121; .jpg before,
                                            .png before spec 0051); <sha256>.nowebp
                                            when the copy was no lighter
/data/art/zoom/<ab>/<sha256>.nowebp         left by specs 0147 and 0161 (the original is
                                            its own close-up); no longer made or read
                                            since spec 0165, deleted with the picture
/data/art/retired/<folder>/<ab>/<file>      spec 0161: old files the WebP job moved out
                                            of use, deleted by the weekly clean-up 30
                                            days after
```

The address is the hash of the bytes **as first sent** (spec 0161): a
picture spec 0161 converted keeps it, though its file holds other bytes.

Writing is idempotent — the same bytes land in the same place — so a
failed import can leave art behind harmlessly. The two-character
fan-out keeps any one directory small.

A derivative that is not smaller than its original is deleted; the
original is served instead. A WebP original (spec 0147; every original
since spec 0165) is its own close-up: no second squeeze, only the 384 px
table copy is made (decoded by libwebp's `dwebp`). Since spec 0121 the
copy is made by libwebp's `cwebp` (a child process per picture); if it
fails or is missing, the import still succeeds, the original is served
at the table too, and it is logged.

*History:* spec 0121's background pass made the WebP copies of pictures
stored before it, and spec 0161's one-time job (`WebpOnly`) converted
every PNG or JPEG original and copy to WebP, its old files moved to
`art/retired/` for 30 days, with Admin showing its progress; spec 0161
also kept a PNG or JPEG that arrived as a WebP made from it. Spec 0165
removed all three: their work was done on every server (the live one
showed "All card pictures are WebP", 2026-12-07), and a PNG or JPEG no
longer arrives. The weekly clean-up still empties `art/retired/`
(`PictureCleanup.deleteRetired`) until its 30 days are over.

- The picture encoder runs as its own process, at low priority and with a time limit, and never
  as a library inside the server: a crash or hang in it then cannot take live games down, and
  its security fixes arrive with the image.

### Cleanup

Staging is removed after success, failure, exception and abandonment
alike. A staging directory that survives a crash is a disk leak
nobody watches.

### Serving artwork

```text
GET /api/decks/{deckId}/assets/{assetId}
```

Since 1.30.0 (spec 0052) the pages load pictures from `GET
/api/pictures/{sha}` instead, and a weekly sweep (`PictureCleanup`)
deletes pictures that neither a deck nor the picture copy (spec 0270)
has held for 30 days, never one a running game may show (corrected
2026-11-18). The per-deck route still answers.

`assetId` **is** the content hash. Its shape is validated — 64 hex
characters — so traversal is impossible whatever is sent, rather
than resolving a path and checking where it landed.

The table copy is served when it exists, the original otherwise; with
`?size=full`, the original (`ArtStore.fileFor`; spec 0165: older JPEG or
PNG copies are never served, and the type is always `image/webp`). Content-addressed bytes cannot change for an id, so
responses are cacheable for a year.

De-duplication is **storage only**. Since spec 0052 the pages load a
picture from `/api/pictures/{sha}`, which any signed-in player may fetch
(`MATCH_ASSET_AUTHORIZATION.md`); what keeps a hidden card hidden is
that its address is never sent to a player who may not see it. Since
spec 0270 any signed-in player can load any printing's picture (`GET
/api/card-pictures/{printingId}`); that says nothing about a game,
because a hidden card's picture is never named to a player who may not
see it.

- Storing a picture that is already there renews its file's time. The weekly clean-up reads that
  time, so a picture in a deck being sent is never deleted from under it; keep this whenever the
  storing code changes.

### Unraid-backed persistent storage

```text
container                 host
/data            ──▶      /mnt/user/appdata/proxic_arena/v2/data
/var/lib/postgresql ──▶   /mnt/user/appdata/proxic_arena/v2/postgres
                          (the database itself in its 18/docker folder)
```

PostgreSQL 16 mounted `/var/lib/postgresql/data` instead; spec 0130
step 10 moved to 18 and its layout (`docs/operations/POSTGRES_18_UPGRADE.md`).

Bind mounts under `appdata`, where Unraid's backup routines look.
Verified to survive `docker compose down`, container recreation and
a host reboot.

## Sizes, measured

```text
package               12.4 MB, 12 entries, 11 images
images                745x1040, 370 KB - 1.77 MB
derivatives           384 px, 338-555 KB (PNG copies, before spec 0051's JPEG)
deck art on disk      12.1 MB original + 4.9 MB display (the same)
import time           ~4 s, dominated by Forge's first load
```

## Where things live

| | |
| --- | --- |
| `DeckRoutes.kt`, `DeckUpload.kt` | HTTP surface (the Deck Depot page); taking in the sent file |
| `PackageInspector.kt` | archive safety |
| `OldPictures.kt` | spec 0165: a deck with PNG or JPEG pictures, refused whole |
| `PackageLimits.kt` | the numbers, with their reasons |
| `DeckList.kt` | decklist grammar |
| `OpenFormat.kt` | legality |
| `CardResolver.kt`, `CheckerProcess.kt` | the worker conversation |
| `ArtStore.kt` | validation, hashing, derivatives |
| `DeckImporter.kt` | the pipeline itself; its pictures are in `PackageArtwork.kt`, its refusals in `DeckRefusals.kt` |
| `V002__deck_package_import.sql` | the first schema; then V004 and V005 (owner, shares, per-owner uniqueness), V015, V025, V033, V035 |
| `forge-worker/.../ForgeRuntime.java` | Forge, inside the worker |
