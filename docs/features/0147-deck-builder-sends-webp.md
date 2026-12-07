# 0147 — The Deck Builder sends WebP close-ups

**Status:** **Approved by the owner 2026-12-04** (by prompt: "Approve it"), with the close-up at **WebP 90** (option C, by prompt). Building. Written by the Deck Builder chat, which builds both halves (owner 2026-12-04: "This chat can build it but we need to make sure the documents and arena chat know what this chat is doing"). The Arena chat was told and confirmed the number and that none of these files are in flight for 0146 (2026-12-04). Nothing is built. *(2026-12-06, a documentation check: built 2026-12-04, As built at the end, c0568aa4; Arena's half released in 1.83.0, with Deck Builder 1.4.8; "Building" and "Nothing is built" were the approval's state.)*
**ROADMAP:** the row "Deck Builder sends WebP close-ups" (owner 2026-11-27, P11-E11 research; spec 0121 left it out on purpose).
**Canvas:** `local/canvases/webp-send-0147.html` (the same three card details made each way, side by side, with sizes and closeness to the scan).

## Why (researched)

Labels as EVID-001: RUN = measured here, SOURCE = read in the code at origin/main 620d74e9.

- **Today a close-up is squeezed twice** (SOURCE). The Deck Builder turns Scryfall's PNG scan into an 88% JPEG (`light_jpeg`, its `mtgdb/arena/pictures.py`, spec 0051) and sends that. Since spec 0121, Arena turns that JPEG into a WebP at quality 80 (`PictureCopies.make`) and serves the WebP as the close-up. Every squeeze loses detail, and the second one squeezes the first one's damage.
- **Squeezing once, from the scan, is better at the same size** (RUN, the owner's own cached Scryfall scans and the 11 real scans of `Basic_Mono_Red_65_Card_Deck`; Pillow 12.3's libwebp, method 4; closeness to the scan as PSNR, higher is closer):

  | Close-up | 40 cached scans | Mono Red deck (11) |
  |---|---|---|
  | **Today** (JPEG 88, then WebP 80 in Arena) | 137 KB, 31.9 dB | 142 KB, 30.6 dB |
  | **A** WebP 80 straight from the scan | 136 KB, 33.6 dB | 141 KB, 32.2 dB |
  | **B** WebP 85 straight from the scan | 167 KB, 34.4 dB | 175 KB, 32.9 dB |
  | **C** WebP 90 straight from the scan | 214 KB, 35.4 dB | 225 KB, 33.7 dB |
  | Lossless WebP | about 1,000 KB, exact | (not offered: a 100-card deck would not fit the upload) |

  What is uploaded today is the JPEG: 231 KB a card (cached scans). So **A** uploads about 40% less than today and shows a picture closer to the scan than players see now; **C** uploads about what today does and shows the closest picture.
- **The Deck Builder can make WebP already** (RUN): its Pillow has WebP (`features.check('webp')` true), about 0.1 s a card on the owner's PC.
- **Arena can read WebP already** (SOURCE): the runtime image carries `libwebp-tools` (`cwebp`, and `dwebp` to decode), since spec 0121.

## What the player sees

Pat sends a deck from the Deck Builder. Today each card picture goes up as a JPEG; with this it goes up as a WebP made straight from the scan, so the send is lighter (option A) or the same (option C). When Pat's opponent looks at Pat's Lightning Bolt up close, the picture is the one the Deck Builder made, not a squeeze of a squeeze, so small text and mana symbols are cleaner. The table's small picture and the art window look as they do today. A deck sent before this keeps its pictures until it is sent again.

## Scope

In, **Arena**:
1. `/api/deck-rules` lists `webp` in `format.pictures.formats` (`PackageLimits.PICTURE_FORMATS` becomes `png, jpeg, webp`). The rules' version changes with it, so a linked Deck Builder picks it up by itself.
2. `PackageInspector` accepts `real_cards/<Name> [SET].webp` and `[SET-NUM].webp` (cards, back faces, tokens, printings) alongside PNG and JPEG; `art_crops/` stays JPEG. A `.webp` that does not decode, or decodes to an unreasonable size, is refused with today's `INVALID_ARTWORK` words.
3. Decoding: Java's ImageIO cannot read WebP, so a WebP original is decoded by `dwebp` (already in the image) as a child process, the same way `cwebp` runs (`WebpEncoder.kt`): time limit, `nice`, a temporary file, nothing native in the server.
4. Copies: a **WebP original is its own close-up** (no second encode; `PictureCopies` marks the close-up `nowebp`, so `fileFor` serves the original) and gets the 384-px WebP table copy from the decoded pixels, as every picture does now. PNG and JPEG originals are unchanged.
5. Serving: `image/webp` for a WebP original (`pictureType` already knows it); the cache header and addresses are unchanged.
6. `pictures.json` (pictures Arena already holds) works for WebP as for the others: by SHA-256 of the file sent.

In, **Deck Builder** (its own project, rules ARN-017 amended):
7. When the linked Arena's rules list `webp`, each card picture (front, back face, token, other printing) goes as a WebP at the owner's chosen quality, made straight from the PNG scan with the see-through corners filled in the card's border colour, as `light_jpeg` does; made once into the image cache and remade only when the scan is newer. Otherwise JPEG as today (`jpeg`), or PNG (rules that say nothing).
8. Art crops stay Scryfall's JPEG as sent today (Scryfall offers no other; converting would be a second squeeze).
9. Printing (proxy sheets) keeps using the PNG scans.
10. Release notes in plain words; a Deck Builder release after Arena's.

Out:
- Re-sending decks already in the Deck Depot. They keep their pictures; a deck sent again gets the new ones.
- Converting stored JPEG originals to WebP (they are already served as WebP copies since spec 0121).
- Art crops as WebP, AVIF, lossless.

## Rules and boundaries

- **Order of release:** Arena first (it must accept WebP before anything sends it); the Deck Builder second, and it sends WebP only to an Arena whose rules say so. An older Deck Builder, or one linked to an older Arena, sends what it sends today.
- **Hidden information:** unchanged; no new address or field. WebP files from the Deck Builder carry no metadata (Pillow writes none unless asked).
- **Rollback:** an Arena build before 0147 has no decoder for a WebP original; it would serve the original file itself as the close-up and the table picture (heavier, still drawn by every supported browser). Nothing is lost.
- **Limits:** a WebP is lighter than today's JPEG at A and about the same at C, so the 150 MB upload limit and 500-picture limit are unaffected.
- **Shared checkout:** built in `Proxic_Arena/.worktrees/p0147`; the Arena chat is messaged before anything is pushed to main (it pushes one change at a time and watches CI). Since 0146, Unraid gets releases only, so this reaches the owner only through a release.

## Acceptance tests

| ID | Test | Evidence it needs |
|---|---|---|
| F-0147-A | `/api/deck-rules` lists `png, jpeg, webp`; its version changed | `DeckRulesTest` |
| F-0147-B | A package with WebP card pictures (front, back face, token, `[SET-NUM]` printing) imports; a broken `.webp` is refused with today's `INVALID_ARTWORK` words; `art_crops/*.webp` is still refused as an unexpected entry | `PackageInspectorTest`, `DeckImportTest`, real `dwebp` in CI, a stand-in elsewhere |
| F-0147-C | A WebP original: served byte-for-byte as the close-up (`image/webp`), never re-encoded; its table copy is a 384-px WebP; PNG and JPEG originals unchanged | `WebpPicturesTest`, `WebpRoutesTest` |
| F-0147-D | `pictures.json` naming an already-held WebP works; the one-time pass and the clean-up treat WebP originals like the rest | server tests |
| F-0147-E | Deck Builder: with `webp` in the rules every card picture in the package is a WebP at the chosen quality, corners filled, made from the PNG; with `jpeg` only, today's JPEG; with nothing, PNG; crops stay JPEG | `tests/test_arena_export.py` |
| F-0147-F | The real Deck Builder window sends the owner's Goblins deck to the local Arena: the Deck Depot's close-ups are the Deck Builder's own WebP bytes; the table pictures draw | real-window drive, screenshots |
| F-0147-G | A real-click game on the local stack with that deck: hand, board and a close-up look right in Chromium (Edge) and WebKit | e2e, screenshots (TEST-011) |
| F-0147-H | Sizes before and after for the two real decks and the 275-card Lab set: upload bytes and close-up bytes | measurement, in the As built |

## Decisions for the owner

Both taken 2026-12-04, by prompt: **C** (WebP 90) and "Approve it".

1. **The close-up's quality** (canvas, every strip): **A** WebP 80 (same size as players get today, closer to the scan, lightest upload), **B** WebP 85, or **C** WebP 90 (closest to the scan, upload about today's).
2. **Approve the spec** (both halves, Arena first).

## Amendments

- **2026-12-04, found while building:** the deck rules were gzipped twice. `/api/deck-rules` sends its own
  gzip (spec 0021); Phase 11's server-wide compression (`de84da02`, P11-E4, 2026-11-22) gzipped it again,
  with two `Content-Encoding` headers. The Deck Builder unpacked once, could not read the result and quietly
  used its older saved copy, so since 1.76.0 it never saw a new rules document (Forge 2.0.16's cards, and
  this spec's `webp`). Fixed on both sides: Arena never compresses `/api/deck-rules` again
  (`HttpEfficiency.NEVER_COMPRESSED`), and the Deck Builder unpacks up to three layers of gzip, so it also
  reads Arena 1.76.0 to 1.82.1. Needed for 0147 to work at all; told to the owner.
- **2026-12-07, spec 0161** (owner, by prompt): what this spec left out, "converting stored JPEG originals",
  is done there, with every PNG too: the server keeps WebP card pictures only (a stored JPEG's WebP-80
  close-up became its original). An art crop is no longer JPEG only: `art_crops/*.webp` is accepted and the
  rules list `format.pictures.cropFormats: ["jpeg", "webp"]`, beside `formats`, which is unchanged. See
  `docs/features/0161-card-pictures-webp-only-step-1.md`.
- **2026-12-07, spec 0165** (owner, by prompt: "Refuse, same message"): WebP is the only kind now. The rules
  list `formats: ["webp"]` and `cropFormats: ["webp"]` (both fields kept), and a deck with any PNG or JPEG
  card picture or art crop is refused whole with one sentence asking for Deck Builder 1.4.9 or later -- this
  spec's Deck Builder (1.4.8), which sends JPEG art crops, included. F-0147-A's list is `["webp"]`;
  F-0147-C's PNG case and F-0147-D (the one-time pass) went with what they tested. See
  `docs/features/0165-card-pictures-webp-only-step-2.md`.

## As built (2026-12-04)

Built by the Deck Builder chat in `Proxic_Arena/.worktrees/p0147` (branch `p0147`) and the Deck Builder's
own checkout. Labels as EVID-001.

**Arena** (SOURCE): `PackageLimits.PICTURE_FORMATS` is `png, jpeg, webp`; `PackageInspector` takes
`real_cards/*.webp` (crops stay JPEG); `ArtStore` recognises a WebP by its `RIFF....WEBP` start, reads its
size from the header before decoding (`webpSize`), decodes it with the new `DwebpDecoder` (libwebp's `dwebp`
as a child process, like `CwebpEncoder`), and keeps it as it came; `PictureCopies` marks a WebP original's
close-up `nowebp`, so `fileFor` serves the original; the table copy is the usual 384-wide WebP. `ZoomCopy`'s
one-time pass reads WebP originals through the store. `HttpEfficiency` never compresses `/api/deck-rules`.

**Deck Builder** (SOURCE): `arena/pictures.py` `light_webp` (quality 90, method 4, corners filled, made once)
and `picture_preparer` (WebP, else the light JPEG, else the PNG, by the rules' formats); the export window
uses it; `arena/connection.py` reads up to three layers of gzip. ARN-017 amended.

**Tests** (RUN): Arena `WebpFromDeckBuilderTest` (new, F-0147-A..D; the real `cwebp`/`dwebp` case skips on
this PC and runs in CI), `WebpPicturesTest` F-0121-F now a WebP art crop refused, `DeckRulesTest`,
`DeviceLinkApiTest` (asked with gzip: one `Content-Encoding`, one unpacking gives the document),
`HttpEfficiencyTest`, the Words0114 wording; detekt and ktlint clean; `check-wording --source` 0 hits;
`check-doc-refs` OK. Deck Builder `test_arena_export` (WebP at 90, corners, made once, the choice by
formats, a package of WebP members) and `test_arena_connection` (a double-gzipped answer read); every
Deck Builder test passes. Deliberate breaks, each caught: a WebP original squeezed again; `.webp` refused;
the rules gzipped twice again; the Deck Builder choosing JPEG over WebP; one gzip layer only.

**Real run** (RUN, stack B on :8081, this branch, 2026-12-04):

- F-0147-F: the real Deck Builder window linked to stack B and sent the owner's Goblins deck: rules from
  Arena (`png, jpeg, webp`), 32 WebP pictures made (31 card pictures and the Goblin token), sent. On the
  server: 32 WebP originals, 32 `nowebp` close-up marks, 0 re-encoded close-ups, 32 table copies. A close-up
  answered `image/webp`, 306 KB, its SHA-256 equal to its address (the Deck Builder's own bytes); the table
  copy `image/webp`, 57 KB. Before the gzip fix the same run read the rules as `png, jpeg` and sent JPEGs.
- F-0147-G: `e2e/match-webp-pictures.spec.ts` with `PROXIC_WEBP_DECK` = Basic_Mono_Green_60_Card_Deck as the
  Deck Builder's own WebP package (no crops, as that spec expects of a real deck): passed in Edge, 25 s; every
  picture answer `image/webp` with the cache rule, every image drawn. Screenshots `local/notes/p0147/`
  (Deck Depot, opening hand), looked at.
- F-0147-H (RUN, the Mono Red and cached scans, see Why): about 225 KB a close-up at 90 against today's 142 KB
  served; upload about today's (231 KB a card as JPEG).

**Not run here:** Firefox (does not start on this PC, UI-007; CI's engines job runs the spec), the real
`cwebp`/`dwebp` unit test (CI). *(2026-12-06, a documentation check: WebKit, which F-0147-G names, was not run here either. CI's engines job runs `match-webp-pictures.spec.ts` in Firefox and WebKit with `protocol/fixtures/webp-deck`, which `scripts/make-ci-deck.mjs` builds with PNG pictures and JPEG crops, so CI draws Arena's own WebP copies, not a WebP original from the Deck Builder.)*
