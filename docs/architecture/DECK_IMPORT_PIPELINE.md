# Deck import pipeline

PHASE_02 §2.124. What happens between a player choosing a file and a
deck existing, and where each step's code lives.

The contract for the package itself is `DECK_PACKAGE_FORMAT.md`.

---

## Flow

```text
Deck Builder (linked computer)        browser (Arena's own tests)
    │  POST /api/deck-builder/decks       │  POST /api/decks/import
    │  device token, spec 0022            │  session + CSRF
    ▼                                     ▼
DeckBuilderRoutes ──────────────── DeckRoutes.handleImport
    │  one .zip, multipart; the owner is the token's or the session's account
    │  streamed to /data/temp/uploads/upload-<uuid>.zip
    │  route limit 150 MB; the GLOBAL body limit stays at 1 MB
    ▼
inspect ───────────────────────── PackageInspector
    │  central directory only; NOTHING is written yet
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
    │  stored content-addressed; table and close-up copies made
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

## Steps

### Upload

`POST /api/deck-builder/decks` (a linked computer's device token,
spec 0022) or `POST /api/decks/import` (a signed-in browser), multipart,
one `.zip` and an optional typed `name`. Both run the same handler.
Since 1.11.0 the Deck Depot page has no upload box: players' decks come
from the Deck Builder, and the browser route is used by Arena's own
tests.

Both routes carry their **own** 150 MB limit. The global body limit
stays at 1 MB: raising it instead would let every endpoint accept a
deck-sized body.

The uploaded filename is a **label**, used for display. It is never
used as a path.

### Staging

```text
/data/temp/uploads/upload-<uuid>.zip   the upload
/data/temp/deck-imports/<uuid>/        extraction
```

Under `/data`, **never `/tmp`**. The production container runs with
a read-only root filesystem and `/tmp` on a tmpfs — extracting there
would consume RAM rather than disk, and a 150 MB package would be
150 MB of memory.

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

The server owns no card database and never will. Resolution is a
question asked of a worker process:

```text
server ──RESOLVE_CARDS──▶ forge-worker (child JVM)
       ◀──CARDS_RESOLVED─ one result per entry
```

One worker per request, whole deck at once: Forge costs ~2.8 s and
~611 MB to load, so a worker per card would be 40 GB for a 65-card
deck.

Outcomes: `RESOLVED`, `NOT_FOUND`, `PRINTING_MISMATCH`,
`UNAVAILABLE`, `USES_STICKERS` (below). `NOT_FOUND` refuses the import, naming
the card. `UNAVAILABLE` (the card checker could not be asked) refuses it
once, naming no card: "The cards could not be checked just now. Try
sending the deck again in a minute." (`CardResolution.NOT_CHECKED`,
`DeckImporter.cardsRefused`, spec 0114). `PRINTING_MISMATCH` is accepted since spec 0024 (owner
2026-10-27): the line keeps its printing and picture, and Forge plays
the printing it has (`resolved_set`, `resolved_number`) -- except for a
card whose printing changes what it does (`printingMatters`), which is
refused as before. A fifth, `USES_STICKERS` (spec 0129, owner
2026-11-29): Forge has the card, and it uses Unfinity's stickers, which
aren't playable yet; refused, naming the card ("Line 2, _____ Goblin uses
stickers, which aren't playable yet. Take it out to play this deck."),
and left out of the deck rules (`CardPool`).

### Picture validation

Magic bytes (PNG; JPEG since spec 0051; WebP since spec 0147, decoded
by libwebp's `dwebp`), then the size from the
header, then a real decode -- except a picture whose hash is already
stored with its copies, which is kept without decoding it again (its bytes were decoded
when first stored). The extension is never trusted — a picture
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
/data/art/original/<ab>/<sha256>.webp       the picture, a WebP: as sent when it came as
                                            one (Deck Builder 1.4.8, spec 0147), else
                                            made from the PNG or JPEG sent (spec 0161:
                                            90 for a card picture, 80 for an art crop);
                                            .png or .jpg before spec 0161, and only when
                                            the WebP tools fail since
/data/art/display/<ab>/<sha256>.webp        384 px wide (a narrower picture keeps its
                                            width), WebP 80 (spec 0121; .jpg before,
                                            .png before spec 0051)
/data/art/zoom/<ab>/<sha256>.nowebp         the mark that the original is its own
                                            close-up (spec 0147, 0161); a WebP 80
                                            close-up copy, <sha256>.webp, before 0161
/data/art/retired/<folder>/<ab>/<file>      spec 0161: old files the WebP job moved out
                                            of use, deleted by the weekly clean-up 30
                                            days after
```

The address is the hash of the bytes **as first sent** (spec 0161): a
converted picture keeps it, though its file now holds other bytes.

Writing is idempotent — the same bytes land in the same place — so a
failed import can leave art behind harmlessly. The two-character
fan-out keeps any one directory small.

A derivative that is not smaller than its original is deleted; the
original is served instead. A WebP original (spec 0147) is its own
close-up: no second squeeze, only the 384 px table copy is made (decoded
by libwebp's `dwebp`). Since spec 0121 the copies are made by libwebp's
`cwebp` (a child process per picture); if it fails or is missing, the
import still succeeds with spec 0051's JPEG copies, and it is logged.
Pictures stored before that get their WebP copies from one background
pass at server start (`ZoomCopy.fill`), which logs what it
did (`picture copies: WebP copies made for N of M pictures stored
earlier ...`) and, with the encoder missing, only says how many wait.

Since spec 0161 a PNG or a JPEG is kept as a WebP (`ArtStore.store`,
`keep`; written to `.part`, read back by `dwebp`, then renamed), and at
server start, before that pass and on the same low-priority thread, a
one-time job (`WebpOnly`, started by `Application.kt`'s
`startCategoryFill`) converts every PNG or JPEG original and copy stored
before: a PNG to a WebP at 90, a JPEG to its existing WebP-80 close-up
(or a WebP at 90, 80 for an art crop, when it has none), leftover JPEG or
PNG table copies made again as WebP. Each new file is in place before
the old one moves to `art/retired/`, so no address ever fails; each
picture's `art_asset.byte_size` is updated. It logs a start line and an
end line (`card pictures to WebP: N of M converted ... ms a picture`),
shows its progress in Admin → Server and Checks, and a later start finds
nothing to do. Without the WebP tools a PNG or a JPEG is kept as sent
(nobody's send is refused) and the job only says how many wait.

### Cleanup

Staging is removed after success, failure, exception and abandonment
alike. A staging directory that survives a crash is a disk leak
nobody watches.

### Serving artwork

```text
GET /api/decks/{deckId}/assets/{assetId}
```

Since 1.30.0 (spec 0052) the pages load pictures from
`GET /api/pictures/{sha}` instead, and a weekly sweep (`PictureCleanup`)
deletes pictures no deck has held for 30 days, never one a running game
may show (corrected 2026-11-18). The per-deck route still answers.

`assetId` **is** the content hash. Its shape is validated — 64 hex
characters — so traversal is impossible whatever is sent, rather
than resolving a path and checking where it landed.

The table copy is served when it exists (with `?size=full`, the
close-up copy; `ArtStore.fileFor`), the original otherwise. Content-addressed bytes cannot change for an id, so
responses are cacheable for a year.

De-duplication is **storage only**. Since spec 0052 the pages load a
picture from `/api/pictures/{sha}`, which any signed-in player may
fetch (`MATCH_ASSET_AUTHORIZATION.md`); what keeps a hidden card hidden
is that its address is never sent to a player who may not see it.
There is no listing, so nothing here lets a player enumerate art.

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
| `DeckRoutes.kt` | HTTP surface (the Deck Depot page) |
| `DeckBuilderRoutes.kt` | the linked computer's routes (spec 0022) |
| `PackageInspector.kt` | archive safety |
| `PackageLimits.kt` | the numbers, with their reasons |
| `DeckList.kt` | decklist grammar |
| `OpenFormat.kt` | legality |
| `CardResolver.kt` | the worker conversation |
| `ArtStore.kt` | validation, hashing, derivatives |
| `DeckImporter.kt` | the pipeline itself |
| `V002__deck_package_import.sql` | the first schema; then V004 and V005 (owner, shares, per-owner uniqueness), V015, V025, V033, V035 |
| `forge-worker/.../ForgeRuntime.java` | Forge, inside the worker |
