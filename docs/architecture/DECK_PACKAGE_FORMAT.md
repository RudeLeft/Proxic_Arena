# Deck package format

**The interoperability contract between Proxic Deck Builder and
Proxic Arena.** PHASE_02 §2.11–§2.16.

```text
Proxic Deck Builder
        ↕
Proxic Arena
```

This describes **what actually works**, not what either program
intends. The original shape was observed from a real export
(`Basic_Mono_Red_65_Card_Deck.zip`, 65 cards, 12.4 MB) and is
exercised by a test that imports it; each later addition (specs 0022,
0051, 0053, 0147) is exercised by import tests of its own.

The two projects are separate (AGENTS ISO-002: Arena may read and use the
Deck Builder's files, never write into its folder). Neither may change
this package format to suit the other without this document changing first.

---

## 1. Archive

| | |
| --- | --- |
| Type | ZIP; DEFLATE or STORED (pictures are stored since spec 0051: they are already compressed) |
| Directory entries | not needed — paths are implied; one present is skipped |
| Encryption | none |
| Nested archives | none |
| Filename | whatever the user saved it as |

The archive filename is **not** meaningful. It is a label.

## 2. Structure

```text
<DeckName>.txt                            exactly one, at the root
real_cards/<front face name> [SET].webp   zero or more (cards and token cards)
art_crops/<front face name> [SET].webp    zero or more (spec 0051)
pictures.json                             optional (spec 0022)
```

Since spec 0165 (owner 2026-12-07) every picture is a **WebP**. A card
picture was a `.png` until spec 0051, then also a `.jpg`/`.jpeg`, then
(spec 0147) also a `.webp`; an art crop was a `.jpg`/`.jpeg`, then (spec
0161) also a `.webp`. A package with a PNG or JPEG card picture or art
crop, or whose `pictures.json` names one, is now refused whole (below).

**Spec 0051 (1.28.0).** A card picture may be a JPEG (the Deck Builder
sent the full-size 88% JPEG that Arena's close-up copy then was, about a
seventh of the PNG; it still sends that when the rules list no `webp`), and each picture may bring Scryfall's **art crop**
under `art_crops/`, named exactly as its picture is. The table's art
window shows the crop; without one it zooms into the picture as before.
`/api/deck-rules` says what Arena takes (`format.pictures`: formats
`png`, `jpeg`; `artCrops`), and a Deck Builder finding no such field
sends PNGs and no crops. `pictures.json` may name art crops too.

**Spec 0147.** A card picture may be a WebP: the Deck Builder's
close-up, made once from Scryfall's PNG scan at quality 90 (the deck
rules' `format.pictures.formats` lists `webp`). Arena keeps it as it
came and serves it as the close-up, never squeezed again; it makes only
the 384-wide table copy from it (read with libwebp's `dwebp`). An art
crop stays a JPEG: `art_crops/*.webp` is refused. *(Until spec 0161.
Since spec 0165 a WebP is the only kind.)*

**Spec 0161 (step 1, owner 2026-12-07).** Arena keeps only WebP card
pictures. A PNG or a JPEG still arrives and is never refused, but it is
kept as a WebP made from it at import: quality 90 for a card picture
(the Deck Builder's own WebP setting, spec 0147), 80 for an art crop
(which is only drawn at table size). *(Until spec 0165: a PNG or a JPEG is
now refused, see below.)* Its address is still the SHA-256
of the bytes as sent, so `pictures.json` and the Deck Builder's "which
do you have" question name it as before. An art crop may now be a WebP
too, `art_crops/<front face name> [SET].webp`, kept as it came. The
rules say so in their own field, beside `formats`, which is unchanged so
older Deck Builders are not affected:

```text
format.pictures.formats      ["png", "jpeg", "webp"]   (card pictures; unchanged)
format.pictures.cropFormats  ["jpeg", "webp"]          (art crops; spec 0161)
```

(Both `["webp"]` since spec 0165, below.)

A Deck Builder that finds no `cropFormats` sends JPEG crops (Deck
Builder 1.4.9 sends WebP 80 crops when the list has `webp`).

**Spec 0165 (step 2, owner 2026-12-07).** WebP only. The rules list it
alone, in both fields; both fields stay, because a Deck Builder that
finds either missing falls back to PNG (`formats`) or JPEG
(`cropFormats`):

```text
format.pictures   {"formats": ["webp"], "artCrops": true,
                   "cropFormats": ["webp"], "printings": true}
```

A package carrying a PNG or a JPEG card picture or art crop (Deck
Builders before 1.4.8 send PNG or JPEG pictures; 1.4.8 sends WebP
pictures with JPEG art crops), or whose `pictures.json` names one, is
refused **whole** before anything is unpacked, by the names alone, with
`OLD_PICTURE_FORMAT` and one sentence and no list of problems:

> This deck's pictures are in an older format that Proxic Arena no longer
> takes. Update Proxic Deck Builder to 1.4.9 or later, then send the deck
> again.

The Deck Builder shows it in the red box at the top of its Proxic Arena
Export window. Arena keeps each WebP as it came; nothing is converted.
Pictures sent as PNG or JPEG before are WebP on the server since spec
0161's one-time job, under the same address (the SHA-256 of the bytes
first sent), so `pictures.json` and "which do you have" still find them.

Nothing else is permitted. A package containing any other member is
rejected, including a nested archive, a stray `notes.txt`, or a file
in a subdirectory.

**The decklist is found by extension, not by name.** Deck Builder
names it from the DECK and the archive from wherever the user saved
it; the two match only by coincidence.

Exactly one `.txt` must be present. Zero is `NO_DECK_LIST`; two or
more is `MULTIPLE_DECK_LISTS`, because importing the wrong one
silently would hand a player a deck they did not build.

### 2.1 Pictures already sent (spec 0022, 1.11.0)

Arena keeps each picture it has been sent, by its SHA-256, for as long
as a deck uses it (a picture no deck has used for 30 days is deleted by
the weekly clean-up, `PictureCleanup`, spec 0052). Before
packing, a linked Deck Builder asks which of its pictures the
player's own decks already hold (`POST /api/deck-builder/pictures/known`)
and leaves those out, naming each in `pictures.json` instead:

```json
{"real_cards/Lightning Bolt [LEA].webp": "<sha-256 of the picture as first sent>"}
```

(Since spec 0165 the names are WebP names: a PNG or JPEG name refuses the
deck with `OLD_PICTURE_FORMAT`.)

Each one must be a picture a deck **the sender owns** already uses;
any other refuses the import (`PICTURE_NOT_HELD`), and the Deck
Builder sends it in full. Never "any deck on the server": a hash
would then tell a player what somebody else's decks hold. A picture
sent in the package wins over one named. This keeps a big deck under
Cloudflare's 100 MB upload cap and makes sending a deck again quick.

## 3. Deck text

| | |
| --- | --- |
| Encoding | UTF-8, **no BOM** |
| Line endings | LF (CRLF is tolerated on import) |
| Trailing newline | present |

```text
// Basic_Mono_Red_65_Card_Deck (commander)
<blank line>
4 Fiery Temper [INR:154]
25 Mountain [FRA:287]
4 Reckless Stormseeker // Storm-Charged Slasher [MID:157]
```

### 3.1 Grammar

```text
line     := comment | blank | entry
comment  := "//" text
entry    := quantity SP name [ SP "[" set [ ":" collector ] "]" ]
quantity := integer, 1 to 1000 (corrected 2026-11-18)
name     := text, may contain " // " for a multi-face card
```

- The first comment carries the deck name. Everything from the last
  ` (` is a format label.
- **The format label is ignored.** The real export declares
  `(commander)` for a 65-card mono-red deck: it reflects a Deck
  Builder setting, not legality. Legality is Arena's own
  determination.
- The printing is optional; Deck Builder omits it when a card has no
  set code.

### 3.2 Sections

Since spec 0022 (1.11.0) a `// Tokens` line starts the token section:
every line after it is a **token card**, sent for its picture only.
Since spec 0215 (1.106.0, Phase 12 Decision 90) a `// Sideboard` line may
come after the deck and before `// Tokens` (each marker ends the other's
section): up to 15 sideboard cards, with their pictures, copies counted
over deck and sideboard together. Arena keeps the sideboard only when a
main-deck card uses it (reaches outside the game or puts a card there) or
a sideboard card is a companion; otherwise the deck is kept without it and
without its pictures ("Sideboard left out: nothing in this deck uses it.").
Deck Builder 1.5.0 sends a sideboard only in those cases:

```text
// Ape Tribal (constructed)

4 Pongify [PLC:44]
56 Forest [M21:274]

// Tokens
1 Ape [TOTC:15]
```

**Roles (Phase 12 Decision 100, Deck Builder 1.5.1).** When a card in the
deck makes a Role, the Deck Builder adds a Tokens line per Role under the
engine's name, with that Role's picture: `1 Wicked [TWOE:17]` and
`real_cards/Wicked [TWOE].webp`. Scryfall prints the Roles two to a sheet;
the upside-down Role is sent as the sheet turned upright, with no crop.
A Role is filed like any token (`token:wicked`). Proven in a game on stack
E, 2026-12-17: Charming Scoundrel's Wicked Role wears its picture.

Token lines are never resolved by Forge, never counted toward 60-100
and never in the copy limit. Their pictures are stored with the deck
(`deck_token`), and in a game a token wears the picture of the same
name, from its controller's deck first, then the other player's
(`MATCH_ASSET_AUTHORIZATION.md`). The marker is checked before the
deck-name comment, so a deck with no name line never takes "Tokens"
as its name.

## 4. Card identity

| Field | Meaning |
| --- | --- |
| name | the card, both faces for a transforming card |
| set | **Scryfall** set code |
| collector | collector number within that set |

### 4.1 Set codes differ between the two programs

Deck Builder writes Scryfall codes; Forge uses its own.

```text
Hellspark Elemental   package says CON/65
                      Forge knows   CFX/65
```

Both are Conflux. Arena resolves this by asking Forge for the
edition's own aliases — code, secondary code, alias and Scryfall
code — and **does not** carry a mapping table, which would rot with
every new set.

### 4.2 A wrong printing is reported (and, since spec 0024, kept)

Forge's lookup does **not** return null for a bad set or collector
number; it quietly returns another printing of the same name:

```text
Forest + KTK + 261          ->  TRK/325
Lightning Bolt + ZZZ + 999  ->  SLZ/63
```

(Observed on forge-2.0.15. Forge's pick can change with its version: at
forge-2.0.16 the Forest comes back MDD, `CardResolverTest` "a wrong
printing is caught, not silently substituted"; noted 2026-12-07.)

For gameplay that substitution is harmless. For Proxic it is not:
the printing is what the player chose and what their artwork is
keyed to. Arena compares what Forge returned against what was asked
for and records a mismatch. Since spec 0024 (owner 2026-10-27) a
mismatch is accepted: the line keeps its printing and picture, and
Forge plays the printing it has. Only a card whose printing changes
what it does (`printingMatters`) must be a printing Forge has.

### 4.3 Multi-face cards

The deck line carries **both** faces joined by ` // `. Forge does
not know that combined string at all — it knows each face
separately — so the **front face is the identity**.

## 5. Artwork

```text
real_cards/<front face name> [<SET>].webp
```

(`.png` in the packages this section was written from; a WebP only since
spec 0165, §2.)

- **One image per distinct card NAME**, not per printing and not per
  copy. 11 images for a 65-card deck. Since spec 0053 a package may
  also bring a picture of one PRINTING (§5.3).
- **Front faces only** in packages exported before 2026-10-20. Since
  then a transforming card's back face comes too (§5.0).
- The set code appears in the filename without the collector number,
  so the deck line and the image name are not interchangeable.
- Illegal filename characters `<>:"/\|?*` are stripped. **Accents
  are preserved**, because matching is by name as printed,
  case-folded only.
- Observed sizes: 745×1040, 370 KB–1.77 MB as PNG; about 180–250 KB as
  the Deck Builder's WebP at quality 90 (the two real exports re-made so,
  2026-12-07).

### 5.0 Back faces (added 2026-10-20, owner decision — Phase 7 §7.59)

Deck Builder **also** exports the back face of a card that turns
over (a transforming card, a daybound/nightbound card, a modal
double-faced card), named exactly like any other face:

```text
real_cards/<back face name> [<SET>].webp
e.g. real_cards/Storm-Charged Slasher [MID].webp
     real_cards/Insectile Aberration [ISD].webp
```

- Same member shape as a front image, so packages stay structurally
  valid (§6's `UNEXPECTED_ENTRY` is unaffected) and older packages
  without back faces stay valid.
- Arena maps an image to a face **by that face's name**, case-folded,
  so a back-face image is used only while Forge shows that face.
- Split, adventure, aftermath, fuse and Room cards are one picture
  (both halves are on the front) and need nothing extra.
- Until a package carries it, a back face renders as a text frame,
  never with the front's picture.

Implemented by the owner in Proxic Deck Builder; Arena imports it
(`deck_face_art`, `V015`) and shows it while that face is up.

**Specialize faces (spec 0207, Phase 12 Decision 75).** A Specialize
card (the 19 Alchemy Baldur's Gate cards, Skanos, Dragon Vassal among
them) has five specialized faces, each its own Scryfall card (HBG 18w,
18u, 18b, 18r, 18g for Skanos). The Deck Builder sends them the same way,
one picture per face named as the engine names it:

```text
real_cards/Skanos, White Dragon Vassal [HBG].webp   (and Blue, Black, Red, Green)
```

Arena needs nothing new: no deck line names these faces, so the import
keeps each as a face picture by its lowercase name, and a specialized
card wears it (`MatchArt`: its printing is filed under the front face's
name and never matches a specialized face; then its name; then
`face:<name>`). A deck sent before the Deck Builder sends them shows the
name tile, never the front's picture. Proof:
`MatchArtSpecialized0207Test`, `DeckImportTest` ("a Specialize card's
faces are kept by their names").

**Meld results (Phase 12 Decision 100, Deck Builder 1.5.1).** A melded
permanent's picture goes the same way, with no deck line:
`real_cards/Brisela, Voice of Nightmares [EMN].webp` (the set of the
printing sent). The import files it as a face picture by its lowercase
name, and the melded permanent wears it (`MatchArt`: its name, then
`face:<name>`). Proven in a game on stack E, 2026-12-17: Gisela and Bruna
melded into Brisela, which wore her picture on both seats.

**Card halves and flipped cards (spec 0230).** Nothing extra is sent: a
card half on the stack (Stomp, Ice, a prepared spell) wears the whole
card's picture, and a flipped Kamigawa card wears its own card's picture
turned upside down.

### 5.1 Artwork is optional

A card whose art could not be fetched is **omitted, and the export
still succeeds** — Deck Builder says so in its own source. A package
with fewer images than cards is valid, and Arena renders a fallback.

### 5.2 Mapping a deck entry to its image

```text
deck line:  4 Reckless Stormseeker // Storm-Charged Slasher [MID:157]
image:      real_cards/Reckless Stormseeker [MID].webp
key:        front face name, lower-cased
```

### 5.3 A picture of one printing (spec 0053, Arena 1.32.0)

```text
real_cards/<front face name> [<SET>-<COLLECTOR>].webp
art_crops/<front face name> [<SET>-<COLLECTOR>].webp
e.g. real_cards/Mountain [DD1-60].webp  for  6 Mountain [DD1:60]
```

- For a card the deck holds in more than one printing. The set code is
  everything before the first `-` (set codes never hold one), the
  collector number the rest.
- A deck line wears its own printing's picture (and crop) when the
  package brought one, else the name's (§5.2). Deck Builder sends the
  deck's first printing of a name as the name's picture and each other
  printing this way, only to an Arena whose deck rules say
  `format.pictures.printings: true`.
- Arena also asks Forge about each printing separately, so each line
  keeps the printing Forge plays for it (`resolved_set`,
  `resolved_number`), and a game shows each card's own picture.
- Back faces and tokens stay one picture per name.

## 6. Validation Arena applies

Structural, in order, before anything is extracted
(`PackageInspector`; the first failure is the answer):

| Check | Refusal |
| --- | --- |
| A readable file | `NOT_A_FILE` (a missing or empty upload is refused before this, by the route: `400 NO_FILE`) |
| ≤ 150 MB | `ARCHIVE_TOO_LARGE` |
| Really a ZIP | `NOT_A_ZIP` |
| No PNG or JPEG card picture or art crop, carried or named in `pictures.json` (spec 0165; first, by the names alone) | `OLD_PICTURE_FORMAT` |
| ≤ 600 entries (300 before spec 0051) | `TOO_MANY_ENTRIES` |
| Not empty | `EMPTY_ARCHIVE` |
| Each entry: no path escapes the staging directory | `UNSAFE_PATH` |
| Each entry: STORED or DEFLATE | `UNSUPPORTED_COMPRESSION` |
| Each entry: not over the per-entry size limit | `ENTRY_TOO_LARGE` |
| The whole package, expanded, not over its limit | `UNCOMPRESSED_TOO_LARGE` |
| No two entries have the same path, ignoring case | `DUPLICATE_PATH` |
| Only the permitted members: the decklist, `real_cards/` and `art_crops/` WebPs (spec 0165; PNG and JPEG before), `pictures.json` | `UNEXPECTED_ENTRY` |
| Expansion ratio ≤ 10 | `COMPRESSION_RATIO` |
| ≤ 500 images | `TOO_MANY_IMAGES` |
| Exactly one decklist | `NO_DECK_LIST`, `MULTIPLE_DECK_LISTS` |

The decklist itself has a size limit when it is read
(`DECK_TEXT_TOO_LARGE`).

A legitimate package expands at a ratio of **1.0001** — PNGs are
already compressed — so a high ratio is direct evidence of a bomb
rather than something inferred from size.

Then content, in this order (`DeckImporter.runImport`):

| Check | Refusal |
| --- | --- |
| Package not already imported by this account (per owner since `V005`) | `DUPLICATE_PACKAGE` |
| Every line parses | `INVALID_DECK_LIST` |
| Open Format legality, the part that needs no Forge | `DECK_NOT_LEGAL` |
| The deck's name is not one this account already uses | `DECK_NAME_TAKEN` |
| Open Format legality, the rest (after Forge) | `DECK_NOT_LEGAL` |
| Every card resolves in Forge | `CARDS_NOT_RESOLVED` |
| Every image is a WebP by its first bytes (`NOT_A_PICTURE`: a PNG or JPEG renamed `.webp` too) and decodes (libwebp's `dwebp`), of a reasonable size | `INVALID_ARTWORK` |
| Every picture `pictures.json` names is in one of the sender's decks | `PICTURE_NOT_HELD` |

(Corrected 2026-11-18: the duplicate check runs first, straight after
the structural checks, and the name check was missing.)

Open Format: **60–100 cards (60–65 before spec 0051), at most 4 copies of any card, basic
lands unlimited; an optional sideboard of up to 15, kept only when used (spec 0215).** Contraptions and Attractions, as Forge
reads them, go to their own small decks outside the 60–100: at least 15
or 10, one copy of each (Phase 8 Amendment 3, `OPEN_FORMAT.md`). "Any number" cards — Relentless
Rats and similar — are **not** exempt (owner decision 2026-10-15).

## 7. Failure behaviour

- **Nothing is silently corrected.** An over-limit deck is refused,
  never trimmed. A card Forge does not have refuses the whole import,
  never a substitution. (Another printing of a card Forge has is kept,
  §4.2.) A card that uses Unfinity's stickers was refused from spec 0129
  until spec 0218 (Decision 92) made it playable; a package carries no
  sticker sheets (the game gives them, `OPEN_FORMAT.md` §4.2b).
- **Problems are reported a stage at a time.** A structural problem
  is the first one found; a decklist line that does not parse stops at
  that line. Legality is checked in two passes, each reported on its
  own: first everything that needs no Forge (too few cards, too many
  copies), returned alone if anything is wrong; then, after resolution,
  the deck size and the Contraption/Attraction side decks, which need
  Forge's reading of the cards (`DeckImporter`). A 101-card deck with
  five copies of one card is refused for the copies, and the size is
  said only once that is fixed. When Forge cannot answer, the second
  pass says nothing and the cards are reported as not checked. Every
  card Forge can't play is listed together -- but a deck that is not
  legal is refused before its unresolved cards are listed.
- **An import is all or nothing.** A failure leaves no deck, no
  rows, and no staging directory.
- **An identical package is refused** when the same account imported
  it before, naming that deck. Identity is the SHA-256 of the package;
  another account may import the same file (PHASE 4 AMENDMENT 4).

## 8. What Arena does not require

- a manifest
- a sideboard section (optional since spec 0215)
- art for every card
- Deck Builder to know anything about Arena's storage

## 9. Changing this contract

Deck Builder is a separate project and Arena cannot change it
(§2.7). If a future export needs a different shape:

1. Update this document first, from a real export.
2. Arena's parser follows the document.
3. Arena keeps accepting the previous shape until no package of it
   remains.

If inspection ever shows the package lacks information Arena needs,
§2.7 requires stopping and asking the owner rather than inferring.

---

**Verified by:** `DeckListTest`, `PackageInspectorTest`,
`CardResolverTest`, `DeckImportTest`, `DeckApiTest` and the
`decks.spec.ts` browser tests, each of which imports the real
export.
