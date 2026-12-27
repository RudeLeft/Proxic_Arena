# 0161 — Card pictures as WebP only, step 1

**Status:** **Approved by the owner 2026-12-07 (by prompt).** Step 1 of 2. *(Step 2 is spec 0165, approved
2026-12-07: see "Amended by spec 0165" below.)* Built 2026-12-07 on branch
`p0161-webp-only` (As built, at the end). Amends spec 0121 and spec 0147 (Amendments, below; their bodies
carry dated notes, PHASE-002) and extends spec 0052's weekly clean-up. *(2026-12-07, a documentation check: released in 1.89.0; tag v1.89.0, cb262acc.)*

**Owner decisions** (2026-12-07, by prompt):

1. **"Two steps."** Step 1 (this spec): the server holds only WebP card pictures, converts what arrives,
   and accepts WebP art crops; the deck rules still list PNG and JPEG. Step 2 (later, separate): the rules
   list WebP only (its trigger, below).
2. **"Keep 30 days."** The old files are not deleted when a picture is converted: they move to
   `art/retired/` and the weekly clean-up (spec 0052) deletes them 30 days later.
3. **"Everything needs to be webp format"** — approving the plan below, qualities included.
4. *(Coordinator, owner-approved, 2026-12-07:)* the Deck Builder (1.4.9) is being asked to send art crops
   as WebP, so Arena accepts `art_crops/*.webp` and says so in the rules (`format.pictures.cropFormats`).

## What the player sees

Nothing changes. Pat opens his Mono Red deck, made with Deck Builder 1.3 in October (PNG scans): the same
pictures, at the same addresses, in the deck page, on the table and in the close-up. Behind it, the server
that held a 1.7 MB PNG for his Hellspark Elemental now holds a WebP of it, and his browser, which already
kept the WebP copies, downloads nothing new.

## Why

Since spec 0121 every picture a player sees is a WebP, but the server still keeps every picture as it was
first sent: PNG scans from Deck Builders before 1.4.0 (about 1.1–1.8 MB each), 88% JPEGs from 1.4.0–1.4.7
(about 230 KB) and every art crop (Scryfall serves JPEG crops only; even 1.4.8 sends them as JPEG), WebP
only from 1.4.8 on. A PNG card picture kept three files (the PNG, a WebP-80 close-up and the table copy);
a JPEG one three as well. The owner wants one kind of picture on the server.

## Scope

In:

1. **A one-time job** (`deck/WebpOnly.kt`) converts every stored card picture so only WebP card pictures
   are left. It runs by itself after the update, with no owner action and no terminal: at server start, on a
   low-priority background thread (as spec 0121's pass), one picture at a time, the WebP tools below the
   games (`nice`). Per kind:

   | Stored | Becomes |
   | --- | --- |
   | PNG original | a WebP at quality **90** made from the PNG (Deck Builder 1.4.8's setting, spec 0147); it is the original **and** its own close-up; the WebP-80 close-up copy is retired |
   | JPEG card picture with a WebP-80 close-up | that close-up **becomes** the original: no new encode, no new loss |
   | JPEG card picture with `.nowebp` (its WebP came out no lighter) | a WebP at **90** made from the JPEG |
   | JPEG art crop | its WebP-80 copy if it has one, else a WebP at **80** made from it |
   | leftover `display/*.jpg` or `*.png`, `zoom/*.jpg` copies | the table's copy made again as WebP (from the original); the old ones retired |

   Each new original is written to `<sha>.webp.part`, read back by `dwebp` (its size must be the
   picture's), then renamed into place; only then do the old files move to `art/retired/<folder>/xx/`,
   dated that moment. The close-up mark (`zoom/<sha>.nowebp`) says the WebP original is its own close-up.
   `art_asset.byte_size` is updated to the WebP's size. **Resumable:** done means no PNG or JPEG
   original or copy is left; a start after a crash finds what is left (a WebP already in place beside
   its old file just has the old file retired) and a later start finds nothing.
2. **Its log and its line in Admin.** A log line at the start (how many, how many KB) and at the end
   (how many converted, failed, retired, KB before and after, ms and CPU per picture: this also gives
   spec 0121's owed "CPU per picture on Unraid"). Admin → Server and Checks gets a **Card pictures** row:
   "Converting card pictures to WebP: 340 of 1,200", then "All card pictures are WebP" (or what went
   wrong, in plain words).
3. **Retired files kept 30 days**, then deleted by the weekly clean-up (`PictureCleanup`, its `KEEP`);
   only `art/retired/` is swept that way, never a live file.
4. **Convert on arrival.** A PNG or JPEG card picture or art crop in a new upload is kept as a WebP made
   from it: PNG → WebP 90; JPEG card picture → WebP 90 from the JPEG (a new upload has no close-up yet to
   promote, so re-encoding at 90 from the JPEG is the best: as close to the JPEG as the WebP original the
   Deck Builder makes, decided here); art crop (JPEG or PNG) → WebP 80, as the job does with a crop that
   has no copy. Nobody is refused: if the WebP tools fail, the picture is kept as sent (logged) and the
   job converts it at the next start.
5. **WebP art crops.** `art_crops/<front face name> [SET].webp` is accepted
   (`PackageInspector.CROP_EXTENSIONS`) and kept as it came, and the deck rules say so in a new field,
   `format.pictures.cropFormats: ["jpeg", "webp"]`, beside `formats` (unchanged, so older Deck Builders
   are not affected). A Deck Builder finding no `cropFormats` sends JPEG crops; Deck Builder 1.4.9 sends
   WebP 80 crops when it lists `webp`.
6. **The duplicate check by hash.** A picture's address stays the SHA-256 of its bytes **as first sent**,
   though the file under it now holds other bytes (accepted; `DECK_PACKAGE_AND_ART.md` amended). So
   `ArtStore.store` finds an existing picture by that hash whatever kind it is kept as (it looked for
   `<sha>.<kind sent>` before), and `ArtStore.originalPath` prefers the WebP.

Out: report screenshots, avatars, mana symbols and deck icons are not card pictures and are left alone.
The deck rules' `formats` still lists `png`, `jpeg`, `webp` (step 2). Nothing a player sees changes: same
pictures, same addresses, and a request during the conversion never fails (the old file stays until the
new one is in place, and one second longer for a request that just found it).

## Step 2 (later, separate) — its trigger (PHASE-004)

The rules list WebP only (`formats: ["webp"]`, `cropFormats: ["webp"]`) and a PNG or JPEG in a package is
refused, with plain words. **Trigger:** a Deck Builder release that sends WebP art crops (1.4.9, being built
by the Deck Builder chat) is out, and the owner says every player has it. Recorded in ROADMAP as a "Later"
row.

## Rules and boundaries

- Spec 0121's rule "the original is kept as it came, never re-encoded or deleted" is amended (below): an
  original is now converted once, and its old file kept 30 days.
- The address does not change (spec 0052's one address per picture); `Cache-Control` stays `private,
  max-age=31536000, immutable`: same address, same picture, so a browser's kept copy stays valid.
- No database migration: `art_asset.byte_size` is updated in place.
- The WebP tools are libwebp's `cwebp` and `dwebp`, as spec 0121 and 0147 run them (a child process per
  picture, `nice`, a time limit); no new software (ENV-005).

## Acceptance tests

- **F-0161-A** (server, `WebpOnlyTest`, stand-in WebP tools): a store as 1.88 left it — a PNG with its
  WebP-80 copies, a JPEG with its WebP-80 copies, a JPEG with `.nowebp`, a 1.4.8 WebP, a JPEG art crop
  with a JPEG table copy, a WebP with leftover JPEG copies — after the job holds only WebP live files
  (and `.nowebp` marks); the old files are in `art/retired/`, byte for byte; the JPEG's original is its
  old close-up byte for byte; qualities 90, 90 and 80 (the crop); every picture serves a WebP table copy
  and its WebP original as close-up; each size reported; the 1.4.8 WebP untouched. Running it again does
  nothing; a run stopped mid-way (and a crash between placing a WebP and retiring the old file, with a
  stale `.part`) is finished by the next; during the job each picture answers from a WebP while its old
  file is still in place; with the tools missing it changes nothing and says so. The real `cwebp` and
  `dwebp` convert a PNG and a JPEG (CI; skipped here).
- **F-0161-A** (server, `WebpOnlyRoutesTest`, real PostgreSQL): the server's job reads the art crops from
  the database (crop at 80, card at 90) and writes each new size to `art_asset.byte_size`; every address
  of both pictures (`/api/pictures/{sha}`, the per-deck address, each with `?size=full`) then answers 200
  `image/webp` with the WebP's bytes.
- **F-0161-B** (`WebpOnlyTest`): a PNG card picture, a JPEG one and a JPEG art crop uploaded are kept as
  WebP only (90, 90, 80), addressed by the bytes as sent, the size kept the WebP's; a picture converted by
  the job is found by its old hash when sent again (no second encode, no PNG written beside it); with the
  tools missing a PNG is kept as sent and accepted.
- **F-0161-C** (`WebpOnlyTest`, `DeckRulesTest`): a package with `art_crops/<name>.webp` passes the
  structural check and the crop is kept as it came, with its 384-wide table copy; the rules carry
  `pictures.cropFormats: ["jpeg", "webp"]` and `formats` unchanged.
- **F-0161-D** (`PictureCleanupTest`): retired files more than 30 days retired are deleted, a younger one
  is kept until it is, and a live picture's files, however old, are not touched.
- **F-0161-E** (vitest, `admin0161.test.ts`, `admin0139.test.tsx`): the Card pictures row's words for each
  state, and the row on Server and Checks.
- Amended (they described the old behaviour): `WebpFromDeckBuilderTest` F-0147-C (a PNG is kept as a WebP,
  its own close-up), `WebpPicturesTest`'s real-tools test (the original at 90, the table copy at 80) and
  its F-0121-F WebP-crop refusal (removed; F-0161-C replaces it).

## Amendments to earlier specs (PHASE-002)

- **Spec 0121** (2026-11-27): "the original is kept as it came" and "every picture gets a WebP close-up
  copy" are amended 2026-12-07 by this spec: the original is a WebP (converted once, its old file kept 30
  days) and is its own close-up; the close-up copy (`zoom/<sha>.webp`) is no longer made.
- **Spec 0147** (2026-12-04): "converting stored JPEG originals" was left out there; this spec does it. An
  art crop is no longer "JPEG only": a WebP crop is accepted (`cropFormats`).
- **Spec 0052** (2026-11-01): the weekly clean-up also deletes `art/retired/` files 30 days after they were
  retired (decision 2 above); everything else it does is unchanged.

## Amended by spec 0165 (2026-12-07, owner, by prompt; PHASE-002)

Step 2 is `docs/features/0165-card-pictures-webp-only-step-2.md`. What it changes here:

- **Scope 1-2 (the one-time job and its Admin row)** are removed: the live server showed "All card pictures
  are WebP" on 2026-12-07, so their work is done. `WebpOnly.kt` and Admin's "Card pictures" row are gone.
  *(2026-12-21, a documentation check: so is spec 0121's pass the As built below says was kept,
  `ZoomCopy.fill` and `fillInBackground`; `Application.kt` `startCategoryFill` asks once for the WebP tools
  in their place.)*
- **Scope 3 (retired files kept 30 days)** stays until its 30 days are over (`PictureCleanup.deleteRetired`;
  ROADMAP's row says when it can go).
- **Scope 4 (convert on arrival)** is replaced: a PNG or a JPEG card picture or art crop refuses the whole
  deck with one sentence (`OLD_PICTURE_FORMAT`); `WebpOriginals.kt` is gone, and a WebP is kept as it came.
- **Scope 5 (WebP art crops)** stays; `cropFormats` is `["webp"]` now, and `formats` too.
- **Scope 6 (the address is the hash of the bytes as first sent)** stays for the pictures this job converted.
- F-0161-A (both tests) and F-0161-B are removed with their code; WebpOnlyTest now holds spec 0165's
  F-0165-A to C. F-0161-C, F-0161-D and F-0161-E's removal are covered there.

## As built (2026-12-07, branch p0161-webp-only)

Built on branch `p0161-webp-only` from `9433c527`. Labels as EVID-001: RUN = run here on this tree,
SOURCE = read in the code.

**Where** (SOURCE):

- `deck/WebpOnly.kt` (new): `WebpOnly` (the one-time job: `waiting`, `run`, `runInBackground`;
  `forServer` wires it to `deck_crop_art` for the crops and to `art_asset.byte_size`), `WebpOnlyProgress`
  (where it is, `shared` for the Admin page) and `CardPicturesView` (the Admin row's data).
- `deck/WebpOriginals.kt` (new): `keep` (a new picture's original on arrival), `write` (a WebP original
  through `<sha>.webp.part`, read back by the decoder, then renamed) and `placeChecked`.
- `deck/pictures/ArtStore.kt`: `store` finds an existing picture by `originalPath(sha)` whatever its kind and keeps
  a new one through `WebpOriginals.keep`; `originalPath` tries the WebP first; `toolsReady`, `retired`,
  `liveFolders` for the job.
- `deck/pictures/PictureCopies.kt`: `ownOriginal` (mark the WebP original as its own close-up, make its WebP table
  copy if missing, leave older copies for the job to retire). `oldCopiesOf` moved into `ZoomCopy` (detekt's
  function count).
- `deck/pictures/WebpEncoder.kt`: `WebpEncoder.encodeAt` (a quality), `CwebpEncoder.ORIGINAL_QUALITY` (90).
- `deck/pictures/PictureCleanup.kt`: `deleteRetired`, `PictureCleanupReport.retiredFiles`, in its log line.
- `deck/pack/PackageInspector.kt` `CROP_EXTENSIONS` takes `.webp`; `deck/pack/PackageLimits.kt` `CROP_FORMATS`;
  `deck/check/DeckRules.kt` `formatPart` puts `pictures.cropFormats`.
- `Application.kt` `startCategoryFill`: `WebpOnly.forServer(...).runInBackground { ZoomCopy.fill(...) }`
  (the job, then spec 0121's pass, on one `picture-webp-only` thread at `MIN_PRIORITY`).
  `ZoomCopy.fillInBackground` is no longer called (kept; spec 0121's text names it).
- `admin/AdminRooms.kt` `ServerStateView.pictures`, filled in `AdminWiring.kt`; `frontend/src/admin.ts`
  `picturesLine`, `AdminPage.tsx` `ServerPanel`'s "Card pictures" row.

**The deck rules' shape** (SOURCE, `DeckRules.formatPart`; RUN on stack D): `format.pictures` is
`{"formats": ["png", "jpeg", "webp"], "artCrops": true, "cropFormats": ["jpeg", "webp"], "printings": true}`.

**On stack D** (RUN, 2026-12-07; port 8083, the image built from this branch). Before the update, stack
D ran the previous build and held 243 pictures (200 PNG and 43 JPEG originals: the test decks' small
generated pictures, plus four decks sent for this check: the real Scryfall PNG scans of
`Basic_Mono_Red_65_Card_Deck` and `Basic_Mono_Green_60_Card_Deck` as sent, and the same 21 pictures as
Deck Builder 1.4.0-1.4.7 JPEGs with a JPEG art crop each). After the update the job logged:

```text
card pictures to WebP: 243 pictures to convert (45300 KB); one at a time, below the games
card pictures to WebP: 243 of 243 converted (200 new WebP, 43 close-ups kept as the original,
  0 copies only), 0 failed, 486 old files retired; 45300 KB -> 11883 KB; in 13031 ms: 53 ms a picture;
  CPU 2062 ms here + 8430 ms in the WebP tools: 43 ms a picture
```

- Live files after: `original/` 243 WebP (10.9 MB), `display/` 243 WebP (unchanged), `zoom/` 243
  `.nowebp` marks; `retired/` 200 PNG, 43 JPEG and 243 WebP-80 close-ups (45.8 MB, deleted by the weekly
  clean-up from 30 days on).
- The 22 real PNG scans: 28.3 MB as PNG, 5.2 MB as WebP 90. The 21 JPEG art crops: 2.3 MB, 1.4 MB as
  their WebP copies.
- Every picture, both sizes (486 requests, `/api/pictures/{sha}` and `?size=full`): 200 `image/webp`
  before and after; the table copies byte-for-byte the same size before and after (243 of 243). All 243
  `art_asset.byte_size` rows updated.
- Restarted: no second conversion (one "pictures to convert" line in the log); `GET /api/admin/server`
  says `"pictures":{"state":"DONE","done":0,"total":0}` ("All card pictures are WebP").
- What changes for a viewer (RUN, the same 22 PNG scans): the close-up served was the WebP-80 copy,
  3.3 MB for the 22; it is now the WebP-90 original, 5.2 MB (about 150 KB to 240 KB each) — the owner's
  plan (a PNG's WebP 90 is its own close-up). A browser that already kept the old close-up keeps it (same
  address, cached a year); a new viewer gets the WebP 90.
- Timing: on this PC (Docker Desktop, WSL2), most of the 243 are small generated test pictures, so the
  53 ms a picture is a floor; the owed Unraid figure comes from the live server's own end line after the
  update.

**Seen** (RUN): Admin → Server and Checks on stack D shows the row "Card pictures — All card pictures
are WebP — Done" between Rules engine and Board drawing. Hellspark Elemental's close-up served after the
job (a 300 KB WebP 90) beside the 1.76 MB PNG scan it was made from, side by side at 745x1040: the same
picture, no visible difference.

**Checks** (RUN, this tree): server ktlint and detekt clean; the full `:server:test` 1,136 tests, 0
failed, 69 skipped (Docker-less or tool-less skips as before, plus this spec's real-tools tests);
frontend `tsc --noEmit`, eslint, prettier, vitest 186 files / 2,421 tests; every `python3 -I scripts/check-*`
and `node ci/*` step of CI's checks job (check-questions-asked left out, as it needs a run's traces).
The real-tools tests (WebpOnlyTest's, WebpPicturesTest's and WebpFromDeckBuilderTest's) skip on this PC
(no `cwebp`/`dwebp`); they were run in a Linux container built from this branch's server stage with
Alpine's `libwebp-tools` 1.6.0: WebpOnlyTest 10/10, WebpPicturesTest 8/8, WebpFromDeckBuilderTest 7/7,
LightPicturesTest, ZoomCopyTest, ArtStoreTest, PackageInspectorTest and Words0114DeckTest all passed,
none skipped but the one needing the real export. `DeckBuilderApiTest`'s new WebP-crop test needs the
Forge worker, PostgreSQL and the tools together: it runs on CI only (skipped here).

**Bite tests** (TEST-004, RUN): each mutation below, one at a time, made the named test fail; restored,
all pass.

| Mutation | Caught by |
| --- | --- |
| no conversion on arrival (`WebpOriginals.keep`) | F-0161-B "stored as WebP only" |
| the duplicate check looks for `<sha>.<kind sent>` again | F-0161-B "found by its old hash" |
| old files not retired | F-0161-A "the job leaves only WebP" |
| sizes not reported | F-0161-A (both tests, the database one too) |
| art crops at 90 | F-0161-A (both tests) |
| a JPEG's close-up not promoted | F-0161-A "the job leaves only WebP" |
| old file retired before the new one is in place | F-0161-A "answers from a WebP at every step" |
| a crash's leftover (WebP beside its PNG) not seen | F-0161-A "a server stopped mid-way" |
| retired files never deleted | F-0161-D |
| WebP crops refused | F-0161-C |
| `cropFormats` not in the rules | DeckRulesTest |
| the Admin row not drawn | F-0161-E (`admin0139.test.tsx`) |

**Not verified here:** the job's timing on the owner's Unraid server (its end line after the update says
it); a real Deck Builder 1.4.9 sending WebP crops (that build is the Deck Builder chat's).
