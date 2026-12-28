# 0165 — Card pictures as WebP only, step 2

**Status:** **Approved by the owner 2026-12-07 (by prompt).** Step 2 of 2 (step 1 was spec 0161). Built
2026-12-07 on branch `p0165-webp-step2` (As built, at the end). Amends specs 0161, 0147, 0121 and 0051 *(2026-12-07, a documentation check: released in 1.90.0; tag v1.90.0, 231d8033.)*
(Amendments, below; their bodies carry dated notes, PHASE-002).

**Owner decisions** (2026-12-07, by prompt):

1. **"Message A".** A deck with any PNG or JPEG card picture or art crop is refused **whole**, with exactly
   one sentence and no list of pictures: "This deck's pictures are in an older format that Proxic Arena no
   longer takes. Update Proxic Deck Builder to 1.4.9 or later, then send the deck again."
2. **"Refuse, same message"** for Deck Builder 1.4.8's decks: WebP card pictures with JPEG art crops.
3. **Remove the one-time conversion job** (spec 0161's `WebpOnly`, with spec 0121's copy pass), its Admin
   row, and every PNG/JPEG card-picture path no longer needed. The live server already shows "All card
   pictures are WebP" (owner confirmed 2026-12-07). Keep the weekly clean-up of `art/retired/` until its 30
   days are over.
4. Report screenshots, avatars, mana symbols, the email logo and deck icons are not card pictures:
   untouched.
5. A server without `dwebp` can no longer read any picture: say so clearly on the server and in
   `docs/operations/troubleshooting/DECK_IMPORT.md`.

Step 2's trigger (spec 0161, PHASE-004: Deck Builder 1.4.9, which sends WebP art crops, is out) is met;
the owner approved this spec on it.

## What the player sees

Pat updated to Deck Builder 1.4.9: he sends his Mono Red deck and nothing is different. Sam still has
Deck Builder 1.4.8: he sends his Elves deck, and the red box at the top of the Proxic Arena Export window
says "This deck's pictures are in an older format that Proxic Arena no longer takes. Update Proxic Deck
Builder to 1.4.9 or later, then send the deck again." He updates, sends it again, and it arrives. Every
deck already on the server keeps its pictures.

## Scope

In:

1. **The deck rules** (`/api/deck-rules`, `format.pictures`) list WebP only. Both fields stay, because the
   Deck Builder treats a missing `formats` as PNG and a missing `cropFormats` as JPEG (its
   `arena_support.py`):

   ```json
   "pictures": {"formats": ["webp"], "artCrops": true, "cropFormats": ["webp"], "printings": true}
   ```

   (was `"formats": ["png", "jpeg", "webp"]`, `"cropFormats": ["jpeg", "webp"]`). The rules' version (the
   ETag) changes with it, so every Deck Builder fetches the new rules.
2. **The refusal** (`deck/pack/OldPictures.kt`, code `OLD_PICTURE_FORMAT`): a `real_cards/` or `art_crops/`
   member ending `.png`, `.jpg` or `.jpeg` (any case), or such a name in `pictures.json` (spec 0022's
   "pictures already sent", as Deck Builder 1.4.8 names its held JPEG crops). Read off the names alone,
   first, before any other package check and before anything is unpacked, so an old Deck Builder's player
   always gets this sentence (never "a file Arena doesn't expect"). The import answers 422 with the
   sentence as `detail` and an empty `problems` list, which the Deck Builder shows in its red box.
3. **The backstop:** `ArtStore.store` reads the first bytes; anything not `RIFF....WEBP` (a PNG or JPEG
   renamed `.webp` included) is `NOT_A_PICTURE`, now worded "The picture for Lightning Bolt is not a
   WebP file." (was "... is not a PNG, JPEG or WebP file."; spec 0113's plain words).
4. **Removed** (their work is done on every server since 1.89.0, or nothing can reach them now):
   - spec 0161's one-time job (`deck/WebpOnly.kt`: `WebpOnly`, `WebpOnlyProgress`, `CardPicturesView`) and
     its start in `Application.kt`; Admin → Server and Checks' "Card pictures" row (`ServerStateView.pictures`,
     `frontend/src/admin.ts` `picturesLine`, `AdminPage.tsx`);
   - spec 0161's conversion on arrival (`deck/WebpOriginals.kt`), so a WebP is kept as it came;
   - spec 0121's background pass (`ZoomCopy.fill`, `fillInBackground`) and spec 0015/0051's JPEG writer
     (`ZoomCopy.write`), with the JPEG copies made when the WebP encoder failed;
   - PNG/JPEG reading in `ArtStore` (the PNG and JPEG magic bytes, the IHDR and JPEG header readers,
     `ImageIO` decoding) and the PNG/JPEG serving fallbacks: `ArtStore.originalPath` is `<sha>.webp`,
     `fileFor` serves the WebP table copy or else the original, and the close-up is always the original;
     `PictureCopies` makes the table copy only (its JPEG/PNG table and close-up lookups are gone);
     `pictureType` (every picture answers `image/webp`); `WebpEncoder.encodeAt` and
     `CwebpEncoder.ORIGINAL_QUALITY`.
5. **Kept**, and why:
   - `PictureCleanup.deleteRetired` and the PNG/JPEG kinds and `art/zoom/` marks it deletes: the retired
     files of the live server's job are not 30 days old yet. ROADMAP's "Later" row says when they can go.
   - `DwebpDecoder` reads its temporary PNG back with `ImageIO`: Java cannot read WebP, and `dwebp`'s PNG
     output is how the pixels arrive.
   - The address of a picture spec 0161 converted (the hash of the bytes first sent).
   - `DeckImporter.PICTURE_EXTENSION` still strips `.png`/`.jpg` when naming: it names, it accepts nothing.
6. **A server without `dwebp`** reads no picture (each is "could not be opened"). At start the server asks
   once for `dwebp` and `cwebp` (`Application.kt`, a low-priority thread) and, if `dwebp` is missing, logs an
   error naming the fix; `DECK_IMPORT.md` has the entry.

Out: report screenshots, avatars, mana symbols, the email logo and deck icons (not card pictures). The
Mechanics Lab corpus (`Test Deck/Testing Deck/real_cards/`, read-only) stays PNG; the Lab hands its pictures
to games itself.

## Rules and boundaries

- No database migration; nothing re-hashes or moves a stored picture.
- A server updated straight from a release before 1.89.0 never ran spec 0161's job: its PNG and JPEG
  originals are no longer served (each card shows its missing-picture face) until its decks are sent again,
  or 1.89.x is run once first. Every server the owner runs has run it (the live one, and stacks B-D).
- No new software: `cwebp` and `dwebp` are the image's `libwebp-tools` as before (ENV-005; the index now says
  `dwebp` is required).

## Checks (acceptance tests)

- **F-0165-A** (`WebpOnlyTest`, `PackageInspector`): each of `real_cards/*.png`, `*.jpg`, `*.JPEG`,
  `art_crops/*.jpg`, `art_crops/*.png` beside a WebP picture refuses the package with `OLD_PICTURE_FORMAT`
  and exactly Message A; a file Arena does not expect listed first does not hide it; a `pictures.json`
  naming a `.jpg` crop is refused, one naming a `.webp` is not; a WebP-only package is taken; a PNG outside
  the picture folders is still `UNEXPECTED_ENTRY`.
- **F-0165-A end to end** (`DeckBuilderApiTest`, real PostgreSQL and Forge worker, CI): through the Deck
  Builder's own route, a PNG deck, a 1.4.8 deck (WebP pictures, a JPEG crop) and a `pictures.json`-only 1.4.8
  deck each answer 422 `{"errorCode":"OLD_PICTURE_FORMAT","detail":<Message A>,"problems":[]}`, and no
  deck or picture is kept. **In a browser** (`match-wording-pages.spec.ts`, TEST-012): a computer linked with
  real clicks on the Account page reads the deck rules (`format.pictures` exactly the shape above), sends
  `pages-old-pictures-deck.zip` (`make-ci-deck.mjs --old-pictures`) to `/api/deck-builder/decks` and reads
  the one sentence.
- **F-0165-B** (`WebpOnlyTest`): a PNG and a JPEG renamed `.webp` are `NOT_A_PICTURE`, "The picture for
  Lightning Bolt is not a WebP file.", and nothing is kept; `Words0114DeckTest`, `Words0114ImportTest`,
  `ArtStoreTest` and the e2e `W2-087` wording read the new words.
- **F-0165-C** (`WebpOnlyTest`, `WebpPicturesTest`, `LightPicturesTest`, `ZoomCopyTest`, `WebpRoutesTest`): a
  WebP card picture or crop is kept byte for byte, is its own close-up, gets only its 384-wide table copy,
  and is found by its hash when sent again (nothing decoded or encoded again); a picture spec 0161 converted
  is served under the hash of the bytes first sent; with no table copy the original is served at the table;
  older JPEG and PNG copies left on disk are never served, and every address answers `image/webp`. The real
  `dwebp` reads the tests' hand-made WebP as its colour and the real `cwebp` writes the table copy at 80,
  method 4, no metadata (CI; a Linux container here, below).
- **DeckRulesTest:** `formats` and `cropFormats` are `["webp"]` and the four fields are all there.
- **admin0139.test.tsx:** no "Card pictures" row, even when a server still sends spec 0161's field.
- Removed with their code: `WebpOnlyRoutesTest`; F-0161-A and F-0161-B; F-0147-D; F-0121-C and the parts of
  F-0121-A/B about close-up copies and JPEG copies; `admin0161.test.ts`.

The test pictures: `server/src/test/.../deck/pictures/TestWebp.kt` writes a real lossless WebP (VP8L) of one colour by
hand (every prefix code a one-symbol "simple" code, so no bits a pixel), with `StandInWebpDecoder` for a PC
without `dwebp`; `scripts/make-ci-deck.mjs` writes the same kind in JS (two values a channel at most, so the
yellow-and-blue crop checker is one bit a channel) for every CI deck, replacing the PNG pictures and the
base64 JPEG crop.

## Amendments to earlier specs (PHASE-002)

- **Spec 0161** (2026-12-07): its scope 1-2 (the job, the Admin row) and 4 (convert on arrival) are removed;
  scope 3 (30 days in `art/retired/`) stays until its days are over; `cropFormats` is `["webp"]` and
  `formats` too. Noted in its body ("Amended by spec 0165").
- **Spec 0147** (2026-12-04): F-0147-A's list is `["webp"]`; its own Deck Builder (1.4.8) is refused, as it
  sends JPEG crops; F-0147-D (the one-time pass) is gone. Noted in its Amendments.
- **Spec 0121** (2026-11-27): the one-time pass, the JPEG copies when the encoder fails and the serving
  order through older copies are gone; the table copy at 80 stays. Noted in its Amendments.
- **Spec 0051** (2026-11-01): D2's JPEG card pictures and art crops are refused now; art crops themselves
  and 100-card decks stay. Noted in its Amendments.

## As built (2026-12-07, branch p0165-webp-step2) -- what was built, not a change to the spec

Built from `14ba8813` (1.89.1). Labels as EVID-001: RUN = run here on this tree, SOURCE = read in the code.

**Where** (SOURCE): `deck/pack/OldPictures.kt` (new: `refusal`, `named`, `CODE`, `WORDS`), called first by
`PackageInspector.inspect`; `PackageInspector.IMAGE_EXTENSIONS` and `CROP_EXTENSIONS` are `[".webp"]`;
`PackageLimits.PICTURE_FORMATS` and `CROP_FORMATS` `["webp"]`; `ArtStore.store` (WebP magic bytes,
`webpSize`, `decode` by `dwebp` only, `keep` as sent), `originalPath`, `displayPath`, `fileFor`;
`PictureCopies` (the table copy only); `ZoomCopy` (`writeWebp`, `opaque`); `PictureRoutes.respondPicture`
(always `image/webp`); `WebpEncoder.kt` (the `dwebp`-missing error); `Application.kt`
`startCategoryFill` (the tools asked at start). Deleted: `WebpOnly.kt`, `WebpOriginals.kt`,
`WebpOnlyRoutesTest.kt`, `admin0161.test.ts`.

**The local real exports** (git-ignored): `Test Deck/Basic_Mono_Red_65_Card_Deck.zip` and
`Basic_Mono_Green_60_Card_Deck.zip` re-made in this worktree's `Test Deck/` with WebP pictures, as Deck
Builder 1.4.9 makes them (the PNG made opaque with its border colour, WebP 90, method 4), by Pillow 12.3
already on this PC (no new software): the 21 pictures, 28.7 MB as PNG, are 5.1 MB as WebP. The main checkout's PNG copies were
not touched (ISO: this branch's tree only); the real-export tests need `dwebp`, so they skip on this PC.

**On stack C** (RUN, 2026-12-07; port 8082, the image built from this branch). Before the rebuild its live
picture files were all WebP (its 195 PNG and 1 JPEG were in `art/retired/`, from spec 0161's job); after
it, no job ran and no "picture decoder" line was logged (`dwebp` is in the image). Through the import route,
a 1.4.8-shaped package (WebP pictures, a JPEG crop) answered 422 `OLD_PICTURE_FORMAT` with Message A and
`"problems":[]`; a PNG renamed `.webp` answered `INVALID_ARTWORK`, "The picture for Lightning Bolt is not a
WebP file." Browser specs on stack C, all green: `decks.spec.ts`, `device-link.spec.ts`,
`match-wording-pages.spec.ts` (with the new spec 0165 test: deck rules `{"formats":["webp"],"artCrops":true,
"cropFormats":["webp"],"printings":true}`, then 422 with the sentence through `/api/deck-builder/decks`),
and two games importing CI decks, `match-webp-pictures.spec.ts` and `match-art-crop.spec.ts`. **Seen:** the
WebP game's art window shows the yellow-and-blue checker crop on the Elves and the Forests, the hand's
Forests the checker too, and the close-up the Elves' solid picture.

**Checks** (RUN, this tree): server ktlint and detekt clean; the full `:server:test` 1,127 tests, 1 failed
on the first run (`DeviceLinkApiTest` still expected `png, jpeg, webp`; fixed, re-run green), 70 skipped
(Docker-less, worker-less and tool-less skips; the real-export tests now also need `dwebp`); frontend
`npm ci`, `tsc --noEmit` (app and e2e), eslint, prettier, vitest 185 files / 2,425 tests; every
`python3 -I scripts/check-*`, `node ci/*` self-test and `browser-shard --check` step of CI's checks job
(check-questions-asked left out: it needs a run's traces); `node ci/ci-decks.mjs` built all 51 decks, and
every picture in them decodes (Pillow; libwebp 1.6.0's `dwebp` in the runtime image for a sample) but the
deliberate ones (the not-a-picture and the PNG package).

**In a Linux container** (RUN): this PC has no `cwebp`/`dwebp` (owner: no installs). The tests' compiled
classes and classpath ran in the stack's own runtime image (Alpine, Java 25, `libwebp-tools` 1.6.0; no
download), with a small JUnit launcher: `WebpOnlyTest`, `WebpPicturesTest`, `WebpFromDeckBuilderTest`,
`LightPicturesTest`, `ZoomCopyTest`, `ArtStoreTest`, `PackageInspectorTest` (the real export, as WebP),
`Words0114DeckTest`, `DeckRulesTest`: 70 passed, 0 failed, the three real-tool tests among them (the real
`dwebp` reads `TestWebp`'s file as its colour). `MechanicsLabArtTest` and `MechanicsLabCorpusTest`'s
offline tests passed there with the corpus mounted read-only (275 PNGs, each a card-sized picture, every
entry matched). Not run anywhere here: `DeckBuilderApiTest`, `DeckUploadOwnerTest`, `DeckImportTest`,
`DeckApiTest` and `Words0114ImportTest` (they need the Forge worker, PostgreSQL and `dwebp` together; CI
runs the first two, the others need the real export and are local-only).

**Bite tests** (TEST-004, RUN): each mutation, one at a time, made the named test fail; restored, all pass
(a do-nothing edit, the control, was not caught).

| Mutation | Caught by |
| --- | --- |
| `OldPictures.refusal` not called | WebpOnlyTest F-0165-A |
| `pictures.json` names not read | WebpOnlyTest F-0165-A |
| the WebP magic-bytes check removed | WebpOnlyTest F-0165-B |
| the sentence without "1.4.9 or later" | WebpOnlyTest F-0165-A |
| `PICTURE_FORMATS` back to png, jpeg, webp | DeckRulesTest |
| `CROP_FORMATS` back to jpeg, webp | DeckRulesTest |
| an older PNG table copy served again | WebpRoutesTest |
| the Admin row drawn for a server sending the field | admin0139.test.tsx |

**Not verified here:** a real Deck Builder 1.4.9 and 1.4.8 against this build (the Deck Builder's own red box
showing the sentence is the Deck Builder chat's; its code reads `detail` for 422, SOURCE); the CI-only tests
above (CI is the RUN for them); the main checkout's real exports are still PNG (the WebP ones are in this
worktree's git-ignored `Test Deck/`).
