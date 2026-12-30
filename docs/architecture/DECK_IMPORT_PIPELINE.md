# Deck import pipeline

How a deck comes to exist in Deck Depot, and where each step's code lives. There are two ways in:

- **Put in Deck Depot**, from the Deck Builder page: how every player's deck arrives.
- **A deck package**, `POST /api/decks/import`: no page uses it; Arena's own tests do. It is off, and answers `503 IMPORT_DISABLED`, unless `DECK_IMPORT_ENABLED=true`. The package itself is `DECK_PACKAGE_FORMAT.md`.

---

## Flow of a package

```text
a signed-in browser
    │  POST /api/decks/import, session + CSRF
    ▼
upload ────────────────────────── DeckUpload.handleImport
    │  one .zip, multipart; the owner is the session's account
    │  streamed to /data/temp/uploads/upload-<uuid>.zip
    │  route limit 150 MB; the GLOBAL body limit stays at 1 MB
    ▼
inspect ───────────────────────── PackageInspector
    │  central directory only; NOTHING is written yet
    │  first (OldPictures): a PNG or JPEG card picture or art crop,
    │  carried or named in pictures.json, refuses the whole deck in
    │  one sentence (OLD_PICTURE_FORMAT)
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
    │  printing checked; another printing of a card is kept
    ▼
sideboard ─────────────────────── SideboardUse
    │  one nothing in the deck can use is dropped, and the player told
    ▼
legality, the rest ────────────── legalityByForge
    │  60-100 cards, max 4 copies, basics unlimited; Contraptions and
    │  Attractions (as Forge reads them) in their own decks, outside
    │  the 60-100: at least 15 / 10, one copy each
    │  then CARDS_NOT_RESOLVED for any card Forge can't play
    ▼
artwork ───────────────────────── ArtStore.store
    │  one member at a time into staging, decoded, hashed
    │  stored content-addressed, as sent (a WebP); its table copy made
    │  pictures.json: each named picture must be in one of the
    │  owner's decks (PICTURE_NOT_HELD otherwise)
    ▼
persist ───────────────────────── DeckImporter.persist
    │  ONE transaction: imported_deck, art_asset, deck_entry,
    │  deck_face_art (back faces), deck_token (token pictures),
    │  deck_crop_art (art crops)
    ▼
cleanup ───────────────────────── always, including on failure
    │  /data/temp/deck-imports/<id> removed
    ▼
201 Created
```

## Put in Deck Depot

A deck reaches Deck Depot from the Deck Builder page (`WorkingDeckPut`) with no package. Its list is the working deck's lines. Its pictures come from the
picture copy (`card_picture`, fetched then for a printing not copied yet) or, for a deck that came from Deck Depot, the pictures that deck already wears.

The checks are the import's own, with the same player words, in this order:

1. a card still waiting for its picture is refused (`PICTURE_WAITING`);
2. `OpenFormat.certainViolations`, `DeckNames.taken`, `CardResolver`, `SideboardUse`, `legalityByForge`, `cardsRefused`;
3. a printing with no picture is refused by name (`PICTURE_MISSING`);
4. a new deck is refused when the player already has 500 in Deck Depot (`DECK_DEPOT_FULL`; this check is not the import's).

It writes the same rows through `saveDeck` / `saveDeckLines` (`DeckRows.kt`) in one transaction. An **Update** replaces the Depot deck's lines, back faces and
crops in place (same id).

**The deck column's check** (`deck/builder/WorkingDeckCheck.kt`). The stop list comes from the engine's deck rules (`DeckPool`, read from `DeckRules`) for each
card's section and whether its printing matters, then `OpenFormat.validate` and the import's own words (`CardResolution.wordsFor`, `SideboardUse`). The page asks
it at once as the deck changes (`POST /api/working-decks/check`, any signed-in player). It answers:

- the reasons: each stops the deck or only warns, with the lines it is about and, for a deck size missed, that size as `limit`;
- each line's card (`CheckCards`: cost, group, picture);
- "Sideboard left out", and what the deck brings.

Put in Deck Depot runs the same `stops` first, so its refusal has the page's words. It falls back to `certainViolations` only when the rules document is not
there, and still asks the engine (`legalityByForge`) when the stops pass. More than one copy of a legendary permanent only warns.

**Brought with the deck** (`BroughtCards.kt`). From the card list's related parts:

- the tokens and Role sheets the deck's cards make, as token cards (Role sheets with their second face turned, `TurnedPicture`);
- meld results and Specialize faces, filed as pictures by their own name (`deck_face_art`).

They are never counted, and never a reason to refuse. An Update keeps the deck's own token cards, adds brought ones it lacks, and replaces one the player picked
another picture for.

## Steps

### Upload

`POST /api/decks/import` (a signed-in browser), multipart, one `.zip` and an optional typed `name`.

The route carries its **own** 150 MB limit. The global body limit stays at 1 MB: raising it instead would let every endpoint accept a deck-sized body.

The uploaded filename is a **label**, used for display. It is never used as a path.

- Ktor caps one multipart part at 50 MiB unless told otherwise, and a deck package may be 150 MB. The route therefore passes its own body limit as
  `formFieldLimit`; without it, a package over 50 MiB fails.

### Staging

```text
/data/temp/uploads/upload-<uuid>.zip   the upload
/data/temp/deck-imports/<uuid>/        extraction
```

Under `/data`, **never `/tmp`**. The production container runs with a read-only root filesystem and `/tmp` on a tmpfs: extracting there would consume RAM rather
than disk, and a 150 MB package would be 150 MB of memory.

Each send deletes its own when it ends. What a killed server leaves is cleared by a daily check (`UploadCleanup.kt`; the first run 7 minutes after every start):
anything in these two folders, and any half-written `.part` picture under `art/original`, `art/display` and `art/zoom`, that nothing has written to for 24 hours.
A send in progress is always younger than that.

### Archive validation

Everything is decided from the archive's central directory, before any member is written. A check performed *during* extraction has already let the bytes
through. The sizes the directory declares are the uploader's word, though, so each member is also read at most one byte past its limit when it is taken out
(`DeckImporter.runImport`'s decklist read, `copyAtMost` for pictures): one that inflates past its limit is refused (`DECK_TEXT_TOO_LARGE`, `IMAGE_TOO_LARGE`)
rather than filling the disk.

Rejections are listed in `DECK_PACKAGE_FORMAT.md` section 6.

### TXT parsing

The single root `.txt`. The header's format label is parsed and discarded; legality is Arena's own determination.

### Forge resolution

**Whether a card is playable, and what it does, is never answered from the server's own data.** The server keeps a copy of Scryfall's card list for searching and
building decks (AGENTS CARD-001). That copy names cards, printings and pictures; it is never asked whether a card is playable, which printing the engine accepts, or
what a card does. Resolution is a question asked of a worker process:

```text
server ──RESOLVE_CARDS──▶ forge-worker (child JVM)
       ◀──CARDS_RESOLVED─ one result per entry
```

One worker per request, whole deck at once: Forge costs about 2.8 s and 611 MB to load, so a worker per card would be 40 GB for a 65-card deck.

| Outcome | What happens |
| --- | --- |
| `RESOLVED` | the card is taken |
| `NOT_FOUND` | refuses the import, naming the card |
| `UNAVAILABLE` | the card checker could not be asked: refuses it once, naming no card: "The cards could not be checked just now. Try sending the deck again in a minute." (`CardResolution.NOT_CHECKED`, `DeckImporter.cardsRefused`) |
| `PRINTING_MISMATCH` | accepted (owner's choice): the line keeps its printing and picture, and Forge plays the printing it has (`resolved_set`, `resolved_number`). Except for a card whose printing changes what it does (`printingMatters`), which is refused |

- The server keeps the engine's card pool on disk by Forge commit and `POOL_REVISION`. Raise `POOL_REVISION` whenever the worker's card pool answer changes shape or
  meaning without a new Forge; otherwise the old pool is used for ever.

### Picture validation

Magic bytes (`RIFF....WEBP`), then the size from the header, then a real decode by libwebp's `dwebp`. A picture whose hash is already stored with its copy is kept
without decoding it again: its bytes were decoded when first stored. A PNG or a JPEG renamed `.webp` is refused by its first bytes, `NOT_A_PICTURE` ("The picture for
Lightning Bolt is not a WebP file."). The extension is never trusted: a picture that is really a payload must not reach disk under a name the browser might serve.

**A server without `dwebp` can read no picture** (every one is "could not be opened"). The start logs an error saying so (`DwebpDecoder`), and
`docs/operations/troubleshooting/DECK_IMPORT.md` says what to do.

### Internal manifest

The database rows **are** the manifest: `imported_deck` carries the schema version, and `deck_entry` carries each line with what Forge said about it. A separate JSON
file would be a second source of truth that can disagree.

### Database persistence

One transaction. Either the whole deck exists or none of it does.

```text
imported_deck   one row, (owner_user_id, package_sha256) UNIQUE
art_asset       one row per distinct image, shared across decks
deck_entry      one row per decklist line
deck_face_art   a back face's own picture
deck_token      a token's picture
deck_crop_art   a card's art crop
```

### Stored pictures

Art is **content-addressed**, so there is no promotion step:

```text
/data/art/original/<ab>/<sha256>.webp       the picture, as sent or as the picture copy made it; also the close-up
/data/art/display/<ab>/<sha256>.webp        the table copy: 384 px wide (a narrower picture keeps
                                            its width), WebP at quality 80; <sha256>.nowebp
                                            when the copy was no lighter
/data/art/zoom/, /data/art/retired/         old files only: nothing makes or serves them. zoom goes
                                            with its picture; retired empties after 30 days
```

The address is the hash of the bytes **as first sent**: a picture that was once a PNG or JPEG keeps it, though its file now holds other bytes
(`DECK_PACKAGE_AND_ART.md`).

Writing is idempotent (the same bytes land in the same place), so a failed import can leave art behind harmlessly. The two-character fan-out keeps any one directory
small.

A table copy that is not smaller than its original is deleted, and the original is served instead. The copy is made by libwebp's `cwebp`; if it fails or is missing, the
import still succeeds, the original is served at the table too, and it is logged.

- The picture encoder runs as its own process, at low priority and with a time limit, and never as a library inside the server: a crash or hang in it then cannot take live
  games down, and its security fixes arrive with the image.
- Storing a picture that is already there renews its file's time. The weekly clean-up reads that time, so a picture in a deck being sent is never deleted from under it;
  keep this whenever the storing code changes.

**The weekly clean-up** (`PictureCleanup`) deletes pictures that neither a deck nor the picture copy has held for 30 days, never one a running game may show.

### Cleanup of staging

Staging is removed after success, failure, exception and abandonment alike. A staging directory that survives a crash is a disk leak nobody watches.

### Serving artwork

```text
GET /api/pictures/{sha}                     what the pages use
GET /api/decks/{deckId}/assets/{assetId}    per deck; still answers
```

The id **is** the content hash. Its shape is validated (64 hex characters), so traversal is impossible whatever is sent, rather than resolving a path and checking where
it landed.

The table copy is served when it exists, the original otherwise; with `?size=full`, the original (`ArtStore.fileFor`). The type is always `image/webp`. Content-addressed
bytes cannot change for an id, so responses are cacheable for a year.

`/api/pictures/{sha}` is for any signed-in player, and so is any printing's picture by its printing id (`GET /api/card-pictures/{printingId}`). What keeps a hidden card
hidden is that its address is never sent to a player who may not see it (`MATCH_ASSET_AUTHORIZATION.md`).

### Persistent storage on Unraid

```text
container                 host
/data            ──▶      /mnt/user/appdata/proxic_arena/v2/data
/var/lib/postgresql ──▶   /mnt/user/appdata/proxic_arena/v2/postgres
                          (the database itself in its 18/docker folder)
```

That is `docker-compose.unraid.yml`. A server installed from `install/compose-unraid.yaml` has the same two folders without `v2/`.

Bind mounts under `appdata`, where Unraid's backup routines look. They survive `docker compose down`, container recreation and a host reboot. An older PostgreSQL 16 folder
needs `docs/operations/POSTGRES_18_UPGRADE.md`.

---

## The Deck Builder page

How it looks and behaves is `docs/game/DECK_BUILDER.md`. This is where its data comes from.

**The card search runs in the player's browser**, not on the server.

- Once per card list update (and per deck rules version) the server makes one compact search file (`cards/SearchFile.kt`, `cards/CardSearch.kt`; about 6 MB gzipped for the
  whole list). `GET /api/cards/search` names it and says its unpacked size (`unpacked`), so the page can say how much has arrived. `GET /api/cards/search/{id}` serves it
  once gzipped with a year-long immutable cache; an old id answers 404.
- Its "Arena can play" mark per card is read from the engine's deck rules (`DeckRules`, the same source Deck Depot's checks use), never from the card list.
- The browser builds a bitset index from it in a Web Worker (`frontend/src/search/worker.ts`, `engine.ts`, `client.ts`).

**Exact look-ups stay on the server**, from the same card list (`cards/CardLookupRoutes.kt`):

- `POST /api/cards/lines`: a pasted list's lines;
- `GET /api/cards/printings?name=`: every printing of one exact name, newest first, with its set name, artist, whether it has a picture, and the formats the card can be
  played in; `&tokens=true` asks for the token of that name.

All of `/api/cards` is for any signed-in player.

**The page** is `/deck-builder` (`frontend/src/builder/DeckBuilderPage.tsx`), reached from the header's "Deck Builder" button, shown to every signed-in player. Its code and the
card file load only there. Open decks are tabs above three columns (`BuilderTabs.tsx`):

| Column | Files |
| --- | --- |
| the filters, with live counts | `BuilderFilters.tsx` |
| the results: Pictures and List, drawing only what is on screen and asking the worker for 60 rows at a time | `BuilderResults.tsx` |
| the deck: a top that stays, Deck Depot's groups scrolling under it, folded bars for the sideboard, side decks and "Brought with the Deck" | `BuilderDeck.tsx`, `BuilderDeckLines.tsx` |

- **Printings** (`BuilderPrintings.tsx`). A quick add takes the printing on show, or the default when that one has no picture (`printingToAdd` in `printingPick.ts`). The
  default (`defaultPrinting` there) is the newest English paper printing with a picture.
- **Deck Stats** (`BuilderStats.tsx`), a button in the results header. The numbers are worked out in the browser (`deckStats.ts`) over the open deck's main deck, in the deck
  column's own order, with each card's type line, mana cost, mana value, color identity and mana made read from the card file by the search worker (`facts`); no server call. The
  sample hand shows the deck's picked printings.

**A list comes in** through **From a List** (`BuilderFromList.tsx`), in the + menu of the deck tabs and in the deck column when no deck is open: pasted or typed into its box, or a
.txt file uploaded or dropped on the box.

- A file is decoded in the browser (`listFileText` in `decklists.ts`): a byte-order mark says UTF-8 or UTF-16, else UTF-8, else Windows-1252.
- The one reader of lists is the server's `POST /api/cards/lines` (`cards/PastedLists.kt`). It takes the exact printing, else that set's, else the whole line as a name. It
  answers each line by its place in the list (the window marks it in the box); the name, and the format in brackets after it, from a `// Name (format)` first line; every line that
  names no card; every section it skips (Maybeboard, Considering, Tokens, Stickers, About) with its line count; and, for a printing with no picture, the one it is swapped for (that
  set's with a picture, else the newest English paper one) (owner's choice).
- Attractions and Contraptions headings are read into the deck (each card's type puts it in its side deck). A bare line that reads as a heading ("Creatures (24)", "Lands:") is not a
  card.
- Make the Deck always makes a new working deck.

**A deck goes out** through **Download** on the open deck's Saved line, a menu of two files made in the browser: Every Card's Details (.JSON, `deckToJson`) and Plain List (.TXT,
`deckToText`). The plain list is a `// Name (format)` line (no brackets when the deck has no format), `Deck`, each line as `4 Goblin Guide (ZEN) 126`, then `Sideboard`, `Attractions`
and `Contraptions` when the deck has them. Read back, it gives the same deck.

## Where things live

| | |
| --- | --- |
| `DeckRoutes.kt`, `DeckUpload.kt` | HTTP surface (the Deck Depot page); taking in the sent file |
| `WorkingDeckPut.kt`, `WorkingDeckCheck.kt`, `BroughtCards.kt` | Put in Deck Depot, the deck column's check, what a deck brings |
| `PackageInspector.kt` | archive safety |
| `OldPictures.kt` | a deck with PNG or JPEG pictures, refused whole |
| `PackageLimits.kt` | the numbers, with their reasons |
| `DeckList.kt` | decklist grammar |
| `OpenFormat.kt` | legality |
| `CardResolver.kt`, `CheckerProcess.kt` | the worker conversation |
| `ArtStore.kt`, `PictureCopies.kt` | validation, hashing, the table copy |
| `DeckImporter.kt` | the pipeline itself; its pictures are in `PackageArtwork.kt`, its refusals in `DeckRefusals.kt` |
| `server/src/main/resources/db/migration` | the tables: V002 first; later files add to them (search the folder for `imported_deck`, `deck_entry` and `working_deck`) |
| `forge-worker/.../ForgeRuntime.java` | Forge, inside the worker |
