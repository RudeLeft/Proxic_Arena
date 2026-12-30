# Deck package format

A deck as one ZIP file: a decklist and its pictures. The retired Windows Deck Builder sent decks this way (AGENTS ISO-002). Arena's import still reads
it, and **only Arena's own tests send one now**. The Deck Builder page makes no package (`DECK_IMPORT_PIPELINE.md`, "Put in Deck Depot").

This describes what Arena accepts where the route is on (`DECK_IMPORT_ENABLED=true`, the test and local stacks only); elsewhere it answers
`503 IMPORT_DISABLED`. It is exercised by tests that import a real export (`Basic_Mono_Red_65_Card_Deck.zip`, 65 cards).

---

## 1. Archive

| | |
| --- | --- |
| Type | ZIP; DEFLATE or STORED (pictures are stored: they are already compressed) |
| Directory entries | not needed: paths are implied; one present is skipped |
| Encryption | none |
| Nested archives | none |
| Filename | whatever the user saved it as |

The archive filename is **not** meaningful. It is a label.

## 2. Structure

```text
<DeckName>.txt                            exactly one, at the root
real_cards/<front face name> [SET].webp   zero or more (cards and token cards)
art_crops/<front face name> [SET].webp    zero or more
pictures.json                             optional
```

**Every picture is a WebP** (owner's choice). Arena keeps each as it came; nothing is converted. Each picture may bring Scryfall's **art crop** under
`art_crops/`, named exactly as its picture is. The table's art window shows the crop; without one it zooms into the picture.

A package carrying a PNG or a JPEG card picture or art crop, or whose `pictures.json` names one, is refused **whole** before anything is unpacked, by the
names alone, with `OLD_PICTURE_FORMAT` and one sentence and no list of problems (`OldPictures.kt`):

> This deck's pictures are in an older format that Proxic Arena no longer takes. Update Proxic Deck Builder to 1.4.9 or later, then send the deck again.

Nothing else is permitted. A package containing any other member is rejected, including a nested archive, a stray `notes.txt`, or a file in a
subdirectory.

**The decklist is found by extension, not by name.** It is named from the deck and the archive from wherever the user saved it; the two match only by
coincidence.

Exactly one `.txt` must be present. Zero is `NO_DECK_LIST`; two or more is `MULTIPLE_DECK_LISTS`, because importing the wrong one silently would hand a
player a deck they did not build.

### 2.1 Pictures already sent

Arena keeps each picture it has been sent, by its SHA-256, for as long as a deck or the picture copy uses it (one neither has used for 30 days is deleted
by the weekly clean-up, `PictureCleanup`). A package may leave out a picture the player's own decks already hold, naming it in `pictures.json` instead:

```json
{"real_cards/Lightning Bolt [LEA].webp": "<sha-256 of the picture as first sent>"}
```

It may name art crops too. Each one must be a picture a deck **the sender owns** already uses; any other refuses the import (`PICTURE_NOT_HELD`). Never
"any deck on the server": a hash would then tell a player what somebody else's decks hold. A picture sent in the package wins over one named.

This keeps a big deck under Cloudflare's 100 MB upload cap and makes sending a deck again quick.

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
quantity := integer, 1 to 1000
name     := text, may contain " // " for a multi-face card
```

- The first comment carries the deck name. Everything from the last ` (` is a format label.
- **The format label is ignored.** The real export declares `(commander)` for a 65-card mono-red deck: it reflects a setting, not legality. Legality is
  Arena's own determination.
- The printing is optional.
- A line is at most 400 characters.

### 3.2 Sections

A `// Tokens` line starts the token section: every line after it is a **token card**, sent for its picture only. A `// Sideboard` line may come after the
deck and before `// Tokens` (each marker ends the other's section).

```text
// Ape Tribal (constructed)

4 Pongify [PLC:44]
56 Forest [M21:274]

// Tokens
1 Ape [TOTC:15]
```

**Sideboard.** Up to 15 cards, with their pictures, copies counted over deck and sideboard together. Arena keeps the sideboard only when a main-deck card
uses it (reaches outside the game or puts a card there) or a sideboard card is a companion. Otherwise the deck is kept without it and without its pictures
("Sideboard left out: nothing in this deck uses it.") (owner's choice).

**Token lines** are never resolved by Forge, never counted toward 60-100 and never in the copy limit. Their pictures are stored with the deck
(`deck_token`), and in a game a token wears the picture of the same name, from its controller's deck first, then the other player's
(`MATCH_ASSET_AUTHORIZATION.md`). The marker is checked before the deck-name comment, so a deck with no name line never takes "Tokens" as its name.

**Roles.** A Role is filed like any token, under the engine's name: `1 Wicked [TWOE:17]` and `real_cards/Wicked [TWOE].webp` (`token:wicked`). Scryfall
prints the Roles two to a sheet; the upside-down Role is sent as the sheet turned upright, with no crop.

## 4. Card identity

| Field | Meaning |
| --- | --- |
| name | the card, both faces for a transforming card |
| set | **Scryfall** set code |
| collector | collector number within that set |

### 4.1 Set codes differ between Scryfall and Forge

```text
Hellspark Elemental   the line says CON/65
                      Forge knows   CFX/65
```

Both are Conflux. Arena resolves this by asking Forge for the edition's own aliases (code, secondary code, alias and Scryfall code) and **does not** carry a
mapping table, which would rot with every new set.

### 4.2 A wrong printing is noticed, and kept

Forge's lookup does **not** return null for a bad set or collector number; it quietly returns another printing of the same name (`Lightning Bolt + ZZZ +
999` once gave `SLZ/63`). Which one can change with Forge's version.

For gameplay that substitution is harmless. For Proxic it is not: the printing is what the player chose and what their artwork is keyed to. Arena compares
what Forge returned against what was asked for and records a mismatch (`CardResolverTest`, "a wrong printing is caught, not silently substituted"). A
mismatch is accepted (owner's choice): the line keeps its printing and picture, and Forge plays the printing it has. Only a card whose printing changes
what it does (`printingMatters`) must be a printing Forge has.

### 4.3 Multi-face cards

The deck line carries **both** faces joined by ` // `. Forge does not know that combined string at all, only each face separately, so the **front face is
the identity**.

## 5. Artwork

```text
real_cards/<front face name> [<SET>].webp
```

- **One image per distinct card NAME**, not per printing and not per copy: 11 images for a 65-card deck, and one Mountain for twenty. The deck's own first
  printing of a name is the name's picture. A package may also bring a picture of one PRINTING (5.3).
- The set code appears in the filename without the collector number, so the deck line and the image name are not interchangeable.
- Illegal filename characters `<>:"/\|?*` are stripped. **Accents are preserved**, because matching is by name as printed, case-folded only.
- Observed size: 745x1040, about 180-250 KB as a WebP at quality 90.

### 5.0 Back faces and other faces

A card that turns over (a transforming card, a daybound/nightbound card, a modal double-faced card) also brings its back face, named exactly like any other
face:

```text
real_cards/<back face name> [<SET>].webp
e.g. real_cards/Storm-Charged Slasher [MID].webp
     real_cards/Insectile Aberration [ISD].webp
```

- Arena maps an image to a face **by that face's name**, case-folded, so a back-face image is used only while Forge shows that face (`deck_face_art`).
- A package without back faces is valid. A back face with no picture renders as a text frame, never with the front's picture.
- Split, adventure, aftermath, fuse and Room cards are one picture (both halves are on the front) and need nothing extra. A card half on the stack (Stomp,
  Ice, a prepared spell) wears the whole card's picture, and a flipped Kamigawa card wears its own card's picture turned upside down.

**Specialize faces.** A Specialize card (the 19 Alchemy Baldur's Gate cards, Skanos, Dragon Vassal among them) has five specialized faces, each its own
Scryfall card (HBG 18w, 18u, 18b, 18r, 18g for Skanos). They come the same way, one picture per face named as the engine names it:

```text
real_cards/Skanos, White Dragon Vassal [HBG].webp   (and Blue, Black, Red, Green)
```

No deck line names these faces, so the import keeps each as a face picture by its lowercase name, and a specialized card wears it (`MatchArt`: its printing is
filed under the front face's name and never matches a specialized face; then its name; then `face:<name>`). Without one the card shows the name tile, never
the front's picture (`MatchArtSpecializedTest`; `DeckImportTest`, "a Specialize card's faces are kept by their names").

**Meld results.** A melded permanent's picture goes the same way, with no deck line: `real_cards/Brisela, Voice of Nightmares [EMN].webp` (the set of the
printing sent).

### 5.1 Artwork is optional

A package with fewer images than cards is valid, and Arena shows a text frame for the rest.

### 5.2 Mapping a deck entry to its image

```text
deck line:  4 Reckless Stormseeker // Storm-Charged Slasher [MID:157]
image:      real_cards/Reckless Stormseeker [MID].webp
key:        front face name, lower-cased
```

### 5.3 A picture of one printing

```text
real_cards/<front face name> [<SET>-<COLLECTOR>].webp
art_crops/<front face name> [<SET>-<COLLECTOR>].webp
e.g. real_cards/Mountain [DD1-60].webp  for  6 Mountain [DD1:60]
```

- For a card the deck holds in more than one printing. The set code is everything before the first `-` (set codes never hold one), the collector number the
  rest.
- A deck line wears its own printing's picture (and crop) when the package brought one, else the name's (5.2).
- Arena asks Forge about each printing separately, so each line keeps the printing Forge plays for it (`resolved_set`, `resolved_number`), and a game shows
  each card's own picture.
- Back faces and tokens stay one picture per name.

## 6. Validation Arena applies

Structural, before anything is extracted (`PackageInspector`; the first failure is the answer):

| Check | Refusal |
| --- | --- |
| A readable file | `NOT_A_FILE` (a missing or empty upload is refused before this, by the route: `400 NO_FILE`) |
| ≤ 150 MB | `ARCHIVE_TOO_LARGE` |
| Really a ZIP | `NOT_A_ZIP` |
| No PNG or JPEG card picture or art crop, carried or named in `pictures.json` (by the names alone) | `OLD_PICTURE_FORMAT` |
| ≤ 600 entries | `TOO_MANY_ENTRIES` |
| Not empty | `EMPTY_ARCHIVE` |
| Each entry: no path escapes the staging directory | `UNSAFE_PATH` |
| Each entry: STORED or DEFLATE | `NOT_A_ZIP` (Java refuses it on opening; `UNSUPPORTED_COMPRESSION` is a guard behind that) |
| Each entry: ≤ 16 MB | `ENTRY_TOO_LARGE` |
| The whole package, expanded: ≤ 200 MB | `UNCOMPRESSED_TOO_LARGE` |
| No two entries have the same path, ignoring case | `DUPLICATE_PATH` |
| Only the permitted members: the decklist, `real_cards/` and `art_crops/` WebPs, `pictures.json` | `UNEXPECTED_ENTRY` |
| Expansion ratio ≤ 10 | `COMPRESSION_RATIO` |
| ≤ 500 images | `TOO_MANY_IMAGES` |
| Exactly one decklist | `NO_DECK_LIST`, `MULTIPLE_DECK_LISTS` |

The decklist itself may be at most 1 MB when it is read (`DECK_TEXT_TOO_LARGE`). The numbers and their reasons are `PackageLimits.kt`.

A legitimate package expands at a ratio of about 1.0, because pictures are already compressed. So a high ratio is direct evidence of a bomb rather than
something inferred from size.

Then content, in this order (`DeckImporter.runImport`):

| Check | Refusal |
| --- | --- |
| Package not already imported by this account | `DUPLICATE_PACKAGE` |
| Every line parses | `INVALID_DECK_LIST` |
| Open Format legality, the part that needs no Forge | `DECK_NOT_LEGAL` |
| The deck's name is not one this account already uses | `DECK_NAME_TAKEN` |
| Open Format legality, the rest (after Forge) | `DECK_NOT_LEGAL` |
| Every card resolves in Forge | `CARDS_NOT_RESOLVED` |
| Every image is a WebP by its first bytes (`NOT_A_PICTURE`: a PNG or JPEG renamed `.webp` too) and decodes (libwebp's `dwebp`), of a reasonable size | `INVALID_ARTWORK` |
| Every picture `pictures.json` names is in one of the sender's decks | `PICTURE_NOT_HELD` |

Open Format: 60-100 cards, at most 4 copies of any card, basic lands unlimited; an optional sideboard of up to 15, kept only when used. Contraptions and
Attractions, as Forge reads them, go to their own small decks outside the 60-100: at least 15 or 10, one copy of each. "Any number" cards (Relentless Rats and
similar) are **not** exempt (owner's choice). The full rules are `docs/game/OPEN_FORMAT.md`.

## 7. Failure behaviour

- **Nothing is silently corrected.** An over-limit deck is refused, never trimmed. A card Forge does not have refuses the whole import, never a substitution.
  (Another printing of a card Forge has is kept, 4.2.)
- **Problems are reported a stage at a time.** A structural problem is the first one found; a decklist line that does not parse stops at that line. Legality
  is checked in two passes, each reported on its own: first everything that needs no Forge (too few cards, too many copies), returned alone if anything is
  wrong; then, after resolution, the most cards allowed, the sideboard's rules, and the Contraption and Attraction side decks, which need Forge's reading of the cards. So a 101-card deck
  with five copies of one card is refused for the copies, and the size is said only once that is fixed. When Forge cannot answer, the second pass says
  nothing and the cards are reported as not checked. Every card Forge can't play is listed together, but a deck that is not legal is refused before its
  unresolved cards are listed.
- **An import is all or nothing.** A failure leaves no deck, no rows, and no staging directory.
- **An identical package is refused** when the same account imported it before, naming that deck (owner's choice). Identity is the SHA-256 of the package;
  another account may import the same file.
- A package carries no sticker sheets: the game gives them (`docs/game/OPEN_FORMAT.md`).

## 8. What Arena does not require

- a manifest
- a sideboard section
- art for every card

## 9. Changing this contract

No program sends this format now except Arena's tests. If it ever changes:

1. Update this document first.
2. Arena's parser follows the document.
3. Arena keeps accepting the previous shape until no package of it remains.

---

**Verified by:** `DeckListTest`, `PackageInspectorTest`, `CardResolverTest`, `DeckImportTest`, `DeckApiTest`, which read the real export's list, and the `decks.spec.ts`
browser tests, which send the real export when it is in `Test Deck/` and the CI deck otherwise.
