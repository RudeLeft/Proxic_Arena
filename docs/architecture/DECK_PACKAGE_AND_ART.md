# Deck package and card art

**Status:** Owner decision + measured findings, 2026-10-15
**Feeds:** Phase 2 (import), Phase 4 (depot), Phase 6 (match assets), Phase 7 (textures)

---

## 1. The decision

```text
[USER] 2026-10-15: "a zip file will be imported when a player logs in
       it will contain a deck txt and a folder with all of the card
       images. the zip comes from Proxic Deck Builder"
```

Card art is **player-supplied, via the deck package**. (Amended by
Decision 145: Arena may fetch pictures and card data from Scryfall, within
Scryfall's published rules, AGENTS CARD-002; Phase 13's Deck Builder page
does.)

**AMENDED (owner, Decision 137 Q4, Phase 13; spec 0270).** Arena's server
keeps its own copy of every printing's picture, fetched from Scryfall once
per printing by one background job that follows Scryfall's rules (AGENTS
CARD-002, CARD-003), and topped up when new cards arrive
(`server/.../cards/PictureCopy.kt`). A player's browser still loads
pictures only from Arena (`img-src 'self'`); nothing a game does waits on
Scryfall; a game uses the deck's own pictures, as before. Decks once sent
from the Windows app (retired 2026-12-26) keep working. Gate: `cards/PictureCopyTest`, `cards/PictureMakerTest`.

---

## 2. The package contract, read from the exporter

Not inferred — read from `Proxic_Deck_Builder/mtgdb/arena/export.py`
(the Windows Deck Builder, since retired, AGENTS ISO-002).

```text
<DeckName>.txt
real_cards/<Card Name> [SET].png
```

(As read then. Since spec 0165 the pictures are `.webp` and art crops
`art_crops/<Card Name> [SET].webp`: `DECK_PACKAGE_FORMAT.md` §2.)

```text
[SOURCE] REAL_ART_DIRECTORY = "real_cards"
[SOURCE] zipfile.ZipFile(..., compression=ZIP_DEFLATED)
[SOURCE] archive.writestr(f"{_safe_member(job.deck_name)}.txt", job.deck_text)
```

(As quoted when this was written. The Deck Builder's `write_package`
now sets compression per member -- the decklist deflated, pictures
stored -- and wraps each name in `_member(...)`; the members are the
same.)

Four behaviours Phase 2 must build around, all from the exporter
itself:

### 2.1 One image per DISTINCT NAME, not per copy

```text
[SOURCE] "Return one card per distinct name of the main deck...
          Arena's art index is keyed by card name, so a second
          printing of the same name could only overwrite the first.
          The deck's own first printing of a name wins."
```

A deck with 20 Mountains ships **one** Mountain image. This changes
the size arithmetic by a large factor (§3).

It also means **the package cannot express two printings of the same
card name**. If a player owns a foil Lightning Bolt and a regular one,
the package carries whichever the deck lists first. That is a real
limitation of the art pipeline, not of Forge, and it interacts with
§0A.9A's exact-printing work: Proxic can know the printing from the
decklist, but may not have distinct art for it. **Since spec 0053
(Arena 1.32.0) it can:** a package may also bring a picture of one
printing (`DECK_PACKAGE_FORMAT.md` §5.3).

**Spec 0024 (2026-10-27): any printing of a card Forge plays is
accepted.** When Forge knows the card but not the printing a line asks
for, import keeps the line's printing and picture on the entry
(`set_code`, `collector_number`, `art_sha256`) and records the printing
Forge will play (`resolved_set`, `resolved_number`,
`resolution_status = PRINTING_MISMATCH`). The room's check and the match
both send Forge's. The exception is a card whose printing changes what it
does (Forge's functional variants: Attractions, Everythingamajig, Garbage
Elemental, Sly Spy): that one must be a printing Forge has. The deck rules
say so (`printingMatters` on those cards).

### 2.2 Sideboard cards are excluded at source

```text
[SOURCE] "Arena has no sideboard, so a card held only there is not
          exported and gets no art."
```

*Superseded by spec 0215 (1.106.0):* Open Format now has an optional
sideboard of up to 15, kept only when a card uses it or a companion is in
it, and Deck Builder 1.5.0 sends it after `// Sideboard` with its pictures
(`DECK_PACKAGE_FORMAT.md` §3.2). Before 0215 the exporter left the
sideboard out and Arena read a `// Sideboard` line as a comment.

### 2.3 Filenames keep accents and spaces

```text
[SOURCE] _ILLEGAL_FILENAME_CHARACTERS = '<>:"/\\|?*'
         "Accents and spaces are deliberately NOT touched: Arena
          matches the name as printed, case-folded only, so stripping
          accents here would make Eowyn's art unfindable."
```

Member names are UTF-8 with spaces and accents. Phase 2's ZIP handling
(§2.36 Unicode filenames) must preserve them, and the server must not
normalise them into something that no longer matches the decklist.

### 2.4 The export is written durably

Temp file plus `os.replace`, with `fsync`. A half-written archive is
never left where a complete one is expected. Proxic's import should be
equally atomic from the user's perspective, which Phase 2 §2.18
already requires.

**From spec 0022 (Arena 1.11.0) to spec 0291 (1.134.0)** no file was
written at all: the Windows Deck Builder built the package in memory and
a linked computer sent it straight to the Deck Depot. The package also carries token
cards' pictures (a `// Tokens` decklist section) and may name
pictures Arena already holds in `pictures.json` instead of sending
them; `DECK_PACKAGE_FORMAT.md` §2.1 and §3.2 are the contract.

---

## 3. Measured sizes

From the Mechanics Lab corpus, which is a real Deck Builder export:

```text
[BENCHMARK] 275 images, 289 MB total
            mean   1,078 KB
            median 1,081 KB
            max    1,928 KB
            dimensions 745 x 1040 (0.77 MP)
```

Per-deck, using §2.1's distinct-name rule:

```text
typical 60-65 card deck   ~15-25 distinct names   ~16-27 MB
worst case, all distinct  65 distinct names       ~68 MB
```

The worst case is reachable: Open Format permits a 65-card deck with
no repeats.

**Since 1.28.0 (spec 0051)** decks are 60-100 cards and the Deck Builder
sends light JPEGs and art crops, not PNGs. Measured: a 100-card deck of
all-distinct cards is a ~30 MB package (the same pictures as PNGs were
159 MB), under Cloudflare's 100 MB upload limit. The figures above are
the PNG-era measurement, kept as history.

**Since 1.83.0 (spec 0147)** a Deck Builder from 1.4.8 sends each card
picture as a WebP at quality 90, made straight from Scryfall's PNG scan,
when the rules list `webp` (`format.pictures.formats`); art crops stay
JPEG, and older Deck Builders still send JPEGs. Arena serves a WebP
original as its own close-up (`docs/architecture/DECK_PACKAGE_FORMAT.md`).

**Since spec 0161 (step 1, owner 2026-12-07)** Arena keeps WebP card
pictures only: a PNG or a JPEG that arrives is kept as a WebP made from
it (90 for a card picture, 80 for an art crop), art crops may arrive as
WebP (`format.pictures.cropFormats`), and a one-time background job
converted every picture stored before (its job, removed by spec 0165; the
old files kept 30 days in `art/retired/`). See
`docs/features/0161-card-pictures-webp-only-step-1.md`.

**Since spec 0165 (step 2, owner 2026-12-07)** Arena takes WebP pictures
and art crops only: the deck rules listed `webp` alone (until spec
0291) in `format.pictures.formats` and `cropFormats`, and a deck
carrying (or naming in `pictures.json`) a PNG or JPEG card picture or
art crop is refused whole, with one sentence asking for Deck Builder
1.4.9 or later (`OLD_PICTURE_FORMAT`, `deck/pack/OldPictures.kt`). Nothing
is converted any more: each WebP is kept as it came. See
`docs/features/0165-card-pictures-webp-only-step-2.md`.

---

## 4. The finding Phase 7 needs

```text
source image        745 x 1040  = 0.77 MP
battlefield display  97.5 x 136.5   (layout contract, at 1920x1080)

[BENCHMARK] 58x more pixels than are displayed
            15x more than needed even at 2x for high-DPI
```

Shipping these straight to the browser would mean a 65-card board
decoding ~50 MP of PNG to draw ~0.9 MP of card faces, plus the texture
memory to hold it. That is the single biggest avoidable cost in the
renderer.

**Recommendation: generate display-sized derivatives at import**, and
keep the original only for the inspect/zoom view (Phase 7 §7.30),
which is the one place full resolution is actually seen.

A reasonable derivative set, to be confirmed by measurement in Phase 7:

```text
board   ~200 x 280   (2x the 1920x1080 battlefield size)
hand    ~260 x 364
zoom    original
```

This is also what makes texture atlasing practical — 0.77 MP originals
do not atlas usefully.

*As built (noted 2026-12-07):* one table copy for board and hand, 384
wide or the picture's own width when narrower (`ArtStore`,
`PictureCopies`), WebP at quality 80 since spec 0121, and a close-up
copy at quality 80 rather than the original; a WebP picture from the
Deck Builder (spec 0147) is its own close-up. There are no textures to
atlas: the board is React DOM + SVG (`BATTLEFIELD_RENDERING.md`).
*(Amended 2026-12-07, spec 0161:)* every original is a WebP now (90 for
a card picture, 80 for an art crop) and is its own close-up; the
separate close-up copy is gone. *(Spec 0165:)* every original is the WebP
as sent; the close-up is always the original (`ArtStore.fileFor`), and
only the table copy is made (`PictureCopies`).

**The old project's precedent applies directly:** card faces were
rebuilt through Pillow on every redraw, costing 82 ms per frame and
capping the client at 12 fps, until cached. The cost was found by
profiling, and the first guess about the cause was wrong. Measure
before and after.

---

## 5. Storage and de-duplication

At 5 players with a few decks each, naive per-deck storage is tens of
gigabytes of mostly identical files — every Lightning Bolt in every
deck stored again.

```text
Recommendation: store art once, keyed by content hash, and have decks
reference it. The package's own key, "<Card Name> [SET]", is a
reasonable natural key but is not collision-proof across printings
(§2.1), so hash the bytes.
```

*Amended 2026-12-07 (spec 0161, owner, by prompt):* a picture's address
is the hash of its bytes **as first sent**. Since spec 0161 a PNG or a
JPEG is kept as a WebP made from it, and the one-time job converted the
pictures stored before, so the file under `<sha>` no longer hashes to
`<sha>`; that is accepted. Nothing re-hashes a stored file, and a picture
sent again is found by that hash whatever kind it is kept as
(`ArtStore.store`, `ArtStore.originalPath`). *(Spec 0165: only WebP is
sent now, so a picture first sent as WebP does hash to its address; the
ones spec 0161 converted keep theirs.)*

This matters more than it looks: the Mechanics Lab corpus alone is
289 MB, and it is one deck.

De-duplication must not weaken Phase 6 §6.122's match-scoped
authorization. Shared storage is an implementation detail; **access is
still per match and per viewer**, and a player must not be able to
enumerate art they have no right to see. (As built, spec 0052: one
address, `/api/pictures/{sha}`, for any signed-in player; a hidden
card's address is never sent. Since spec 0270 any printing's picture can
also be loaded by its printing id, which says nothing about a game.)

---

## The card list and the picture copy

- The card list lives in two slots: a new list is loaded into the spare one and readers switch
  only when it is whole. A file with fewer than 100,000 printings is refused. If the supertypes
  cannot be read from the Comprehensive Rules, the last list's are kept and the Admin page says
  so.
- The gap between two downloads of the card file is 23 hours, not 24, so the 04:00 check can
  download every day. A download that breaks off counts, so it is not tried again until that gap
  is over. (owner's choice)
- `server/src/main/resources/cards/scryfall-known.json` is the one list of Scryfall's words,
  read by the server and by the weekly check (`scripts/upkeep/scryfall-weekly.py`). The check
  keeps one GitHub issue; adding the new words to that file closes it on the next run.
- The picture copy's Stop is kept in the database, so it lasts through a restart until Resume.
  Below its free-space floor the copy stops itself and also waits for Resume. A printing that
  fails is tried again an hour later; ten failures in a row pause the run for ten minutes.
  (owner's choice)
- A picture somebody opens before the copy has reached it is fetched and kept at once, also
  while the copy is stopped. A printing whose picture Scryfall marks "missing" or "placeholder"
  counts as having none. (owner's choice)

## 6. Open questions

*All four are answered now:* (1) yes, `4 Lightning Bolt [SET:NUM]` with
the deck name as the first `//` comment (`DECK_PACKAGE_FORMAT.md` §3);
(2) the card shows a text frame (§5.1 there); (3) yes, back faces since
2026-10-20 (§5.0 there); (4) a re-sent deck is a new deck, refused as a
duplicate if byte-for-byte the same package from the same owner, and
refused `DECK_NAME_TAKEN` under a name that owner already uses
(`docs/game/DECK_DEPOT.md`).

1. **Is the deck `.txt` inside the ZIP the same format the old bridge
   parsed** (`4 Lightning Bolt [SET:NUM]`)? Phase 2 must read the
   actual export rather than assume; `PHASE_02` §2.41 already says so.
2. **What happens when a card has no image in the package?** The
   exporter only ships main-deck art, and the old client fell back to
   generated art. Open Format allows any card, so a missing image must
   degrade visibly rather than break the board.
3. **Double-faced cards** — one member per distinct *name*, but a DFC
   has two faces. Does the export ship both? Not yet checked; it
   affects Phase 7 §7.19.
4. **Re-import of an updated deck** — does it replace art, add to it,
   or create a new deck? Phase 4 ownership rules interact here.

---

## 7. Current deployment

```text
[USER] 2026-10-15: "The unraid deployment can keep running. We are
       going to replace it."
```

*As of 2026-11-04:* the new stack is the live one on Unraid
(`docs/operations/UNRAID_INSTALL.md`); the old project is a read-only
reference (AGENTS ISO-001). *(2026-12-22, a documentation check: the owner
deleted the old project on 2026-12-02 and ISO-001 is retired; its lessons
are in `docs/history/`.)* No migration path between the two was
built — the new build is a replacement, not an upgrade.
