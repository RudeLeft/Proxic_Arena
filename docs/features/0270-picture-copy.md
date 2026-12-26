# 0270 — The picture copy (Phase 13, P13-02)

**Status:** **Built and released in 1.123.0**, under the locked Phase 13 paper (owner, 2026-12-23, "lock it. and start building", Decision
143) and **Decision 147** (the owner's picks on Canvas 75). This spec is the paper's Step 2
(`PHASE_13_DECK_BUILDER_LOCKED.md`, "Step 2 — The picture mirror and its first fill") made concrete, with Decision
147's changes to it. The Admin look follows Canvas 73 (Decision 144 q3 A: a bar and the numbers with Stop / Resume, the
50 GB floor notice, the done notice; q4 B: the red dot) and Canvas 75 q4 A (three extra lines, spelled out).

*(2026-12-26, a documentation check: the panel's words were changed by spec 0281, 1.125.2.)*

What Decision 147 changes from the paper: the pictures **keep Scryfall's see-through corners** (no fill colour), and
every frame that holds a card picture on a page rounds to the card's own curve (q1 E); WebP 90 / 80 stays (q2 A); a
printing not copied yet shows an empty card frame with a small spinning ring until its picture arrives (q3 B); the
Admin picture part shows all three extra lines, in full words (q4 A). Decision 145 lets Arena talk to Scryfall (its
rules still apply); the unit tests use a stand-in picture server and fixed files so they repeat.

## What the owner sees

**Admin, Cards and Pictures** gains a second panel, **Card pictures**, under the card list (Canvas 73 q3 A). Its state
word, a Stop or Resume button, one big line, a bar, a quieter line, and three extra lines. Every line on one line at
1920 x 1080:

- First fill running (Stop): "61,204 of 118,305 printings · 18.2 GB used · 231 GB free · about 2 h left", a gold bar,
  "Games get the processor first. Stops by itself below 50 GB free."
- Stopped by you (Resume in gold): the same numbers with a grey bar, "You stopped it at 2:05 PM. Resume carries on with
  the next printing. A card someone opens meanwhile is still copied on the spot."
- Stopped on the disk floor (Resume in gold): a red notice, "Stopped by itself at 2:00 AM: only 49.6 GB free on the
  server's data disk (it stops below 50 GB). Free some space, then press Resume.", and "93,870 of 118,305 printings ·
  28.1 GB used". A red dot on the Admin menu word (administrators only, never in a game) and on the section's name;
  pointing at it says "Card pictures stopped: the disk is nearly full (49.6 GB free). Open Admin to see and resume."
- Top-up running (Stop): "Copying 212 of 415 after the Dec 21 card list update · 35.4 GB used · 196 GB free".
- Complete: "All 118,305 printings · 35.4 GB used · 196 GB free", a green bar.
- The extra lines (Decision 147 q4 A): "Copied after the Dec 21 card list update: 412 new printings, 3 pictures
  Scryfall replaced" (once a top-up has run after the first fill), "Copied today because someone opened a card before
  it was copied: 6", "Printings Scryfall has no picture for: 162 (all Art Series cards)".

**Deck Depot** (Decision 147 q1 E): the card tiles, the token tiles and the close-up round to the card's own curve,
`border-radius: 4.3% / 3.1%`, so the edge, the pointed-at edge, the keyboard outline and the shadow hug the card. The
game's cards keep their own rounding. A deck line with no picture of its own whose printing the card list knows shows
the copy's picture; one not copied yet shows an empty card frame with a small spinning ring until it arrives (q3 B).

**A game example.** The day 1.123.0 is installed, the server starts copying: for each printing it fetches Scryfall's
PNG and art crop from `cards.scryfall.io`, makes the 745-pixel close-up at WebP 90 with its see-through corners, the
384-pixel table picture at WebP 80, and the art crop at WebP 80, keeps them, and deletes the downloads. Pat opens
Admin at noon: "61,204 of 118,305 printings · about 2 h left". At 2 AM the disk falls under 50 GB free; the copy stops
and Pat sees the red dot in the Lobby. He frees space and presses Resume; it carries on with the next printing. On
Tuesday at 4 AM a new card list arrives with 412 new printings and 3 pictures Scryfall improved: the top-up copies those
415 and the Admin page says so.

## Scope

In:

1. **Three pictures per face** (`cards/PictureMaker.kt`, CARD-003). From Scryfall's PNG: the close-up as it is (745
   wide) at WebP 90, the table picture 384 wide at WebP 80, both keeping the PNG's see-through corners; from Scryfall's
   art crop (a JPEG): the art crop at WebP 80. Made by libwebp's `cwebp` (already in the image, ENV-005), one child
   process per picture at the lowest priority (`nice -n 19`) with a time limit, reading the PNG and JPEG itself, so no
   picture is decoded in the server's own process. Resizing and WebP only: nothing cropped, stretched, blurred,
   sharpened or recoloured. A two-faced printing whose faces have their own pictures gets three per face.
2. **Kept in Arena's picture store** (`ArtStore`, content-addressed, spec 0052's `/api/pictures/<sha>` address): the
   close-up as an original, the table picture as its table copy, the art crop as an original of its own; one
   `art_asset` row each and one `card_picture` row per printing face (`V053__picture_copy.sql`). The PNG and JPEG are
   deleted as soon as the pictures are made; only the downloads in flight are on disk (`<data>/temp/picture-copy/`).
3. **The fill and the top-ups** (`cards/PictureCopy.kt`): one background job copies every printing of the live card
   list that has a picture and has none in the copy, or whose Scryfall picture address (with its date) has changed. The
   first run copies everything (the first fill); after it, each run copies what a new card list brought (a top-up: new
   printings, and pictures Scryfall replaced). It runs when the server starts, after each new card list, and on
   Resume. Eight printings are fetched at once and two converted at once (measured on this PC, As built). A printing
   that fails is skipped for the run and tried again an hour later; ten failures in a row pause the run for ten minutes.
4. **Scryfall's rules** (CARD-002): the `User-Agent` and `Accept` headers on every request; a `429` stops every request
   to Scryfall for at least 30 seconds (the shared gate of spec 0268); only `https` addresses (or the test stand-in's).
5. **Stop and Resume** (`POST /api/admin/pictures/stop`, `/resume`), kept in the database, so a stopped copy stays
   stopped across a restart; Resume carries on with the next printing (done printings are never fetched again).
6. **The 50 GB floor**: before each printing, free space on the data disk under 50 GB stops the job, records when and
   how much was free, and shows the notice and the red dot. Resume starts it again (and it stops again if still under).
7. **Copied on first look**: `GET /api/card-pictures/{printingId}` (any signed-in player): a copied printing answers
   with a redirect to its picture's own address; one not copied yet is fetched there and then, made, kept, and answered
   the same way (Decision 140 Q4); a printing Scryfall has no picture for answers 404 "No picture". `?size=full` and
   `?size=crop` pick the close-up and the art crop. Two looks at once fetch it once. Works whenever the copy is on,
   stopped or not.
8. **"No picture"** (Decision 141): a printing whose Scryfall picture is missing or "missing"/"placeholder" is never
   fetched; it counts in the no-picture line. When Scryfall gives it a picture, the next run copies it.
9. **Deck Depot takes pictures from the copy**: a deck line with no picture of its own whose printing (set and number)
   the card list knows wears the copy's picture (its table picture and close-up), or the first-look address with the
   spinner while it is not copied yet. A deck that brings its own pictures keeps them (decks from the Windows app,
   until it retires); the server's way of handing a printing's copied picture (`PictureCopy.look`) is what P13-03's
   "Put in Deck Depot" will use.
10. **The weekly clean-up never deletes a copy picture** (`PictureCleanup`): a picture the copy holds counts as used,
    like a deck's. A picture Scryfall replaced leaves the copy and, once no deck uses it, goes after the usual 30 days.
11. **The card's curve** (Decision 147 q1 E): one value, `--pa-card-curve: 4.3% / 3.1%`, on Deck Depot's card and token
    tiles and the close-up (edge, pointed-at edge, keyboard outline and shadow follow it). The Deck Builder's tiles and
    picked ring will use the same value (P13-05). The game is unchanged. Pictures made by the old fill keep working.
12. **The Admin API** (administrators only): `GET /api/admin/pictures?since=<the viewer's midnight>` with the state,
    the counts, disk used and free, the time left, the last top-up, the first-look count since `since`, the no-picture
    count, and the last problem; Stop and Resume. 409 with plain words when the copy is off.
13. **The Admin look** (`PicturesPanel` in `AdminCards.tsx`, `pictureCopy.ts`): the panel above, read every 30
    seconds (every 5 while it runs or is about to); the red dot shared with the card list's (`Shell.tsx`, `AdminPage.tsx`). Every line `white-space: nowrap`
    and measured in a real browser at 1920 x 1080.
14. **The switch** (`PROXIC_PICTURE_COPY`): on in production (`docker-compose.yml`), off by default in the Kotlin tests,
    CI and the local stacks unless the shell turns it on. `PROXIC_PICTURE_FLOOR_GB` (50) lets a local stack try the
    floor.

Held (PHASE-004):

- **The measurements on the Unraid box** (time per printing, disk after 1,000 printings, game speed during the fill).
  Measured on this PC instead (As built); the box's own come with the release that turns it on there. *Trigger:* that
  release.
- **Picture coverage in the weekly check** (held by spec 0268). *Trigger:* the Deck Builder page's mana symbols.

Out: the one-time rebuild of every Depot deck (P13-02a); the Deck Builder page and its tiles (P13-05); print sheets
(P13-09); re-making the table copies of pictures decks brought (their corners are already filled by the Windows app,
so inside a card-shaped frame they look the same).

## Rules and boundaries

- **CARD-003** (paper R4) is added to AGENTS with its gate: `cards/PictureMakerTest` (the size, the corners kept, the
  pixels against the Windows app's on the same PNGs) and `cards/PictureCopyTest`.
- **R2**: `docs/architecture/DECK_PACKAGE_AND_ART.md` §1 gains the paper's amended paragraph (the server's own copy of
  every printing's picture, one background job under CARD-002, topped up; the browser still loads pictures only from
  Arena; nothing a game does waits on Scryfall).
- **CARD-001/002**: the copy reads the card list for addresses only; nothing in a game reads it.
- **ARCH-007**: a "presentation only" row in `docs/register/RULES_FIDELITY.md`.
- **ENV-005**: no new library; `cwebp` and `dwebp` are already in the image and the software index.
- No engine name in admin or player words; no "+N more"; no screen-reader code.

## Checks

| ID | Check | Evidence |
|---|---|---|
| F-0270-A | A printing is fetched once, never twice; the PNG and the crop are gone after; three pictures per face kept, each with its `art_asset` row | Postgres + stand-in, `PictureCopyTest` |
| F-0270-B | A `429` pauses every request 30 s; a failed printing is skipped and tried again; ten in a row pause the run | `PictureCopyTest` |
| F-0270-C | Stop holds after the printing in hand and survives a restart; Resume carries on at the next printing | `PictureCopyTest` |
| F-0270-D | Free space under the floor stops the job, records it, and the view says so (the red dot's state) | `PictureCopyTest` |
| F-0270-E | A changed picture address fetches again ("replaced"); new printings after a new list are a top-up with its counts and list date | `PictureCopyTest` |
| F-0270-F | A "missing" or "placeholder" picture is never fetched and counts as no picture; when it becomes real, the next run copies it | `PictureCopyTest` |
| F-0270-G | First look: a printing not copied is fetched at once and not again (two at once fetch once); a copied one redirects; no picture is 404; a player may ask, signed out may not | `PictureCopyTest`, `AdminPicturesApiTest` |
| F-0270-H | The close-up is 745 wide with the PNG's see-through corners, the table picture 384 wide with them too, the crop the crop's size; inside the card, each matches the Windows app's from the same PNG (drawn test cards standing for two-faced, split, borderless, token, white-bordered: GIT-001 keeps card artwork out of git) | real `cwebp`, `PictureMakerTest` |
| F-0270-I | The weekly clean-up keeps every copy picture; a replaced one, unused, goes after 30 days | `PictureCleanupTest` |
| F-0270-J | `GET /api/admin/pictures`, Stop, Resume: an administrator gets the state; off says so; a player 403, signed out 401 | `AdminPicturesApiTest`, `AdminApiTest` (every admin route) |
| F-0270-K | Deck Depot: a line with no picture of its own wears the copy's (sha when copied, first-look address when not) | `CopyPicturesTest` |
| F-0270-L | The panel's words in each state (running, stopped, floor, top-up, complete, the three extra lines, singular and plural) and the dot's words | vitest, `pictureCopy0270.test.ts` |
| F-0270-M | At 1920 x 1080 every line of the Card pictures panel is on one line and inside its panel, in each state; the floor puts the red dot on the Admin menu word | browser, `e2e/admin-cards.spec.ts` |
| F-0270-N | Deck Depot's tiles and close-up round to the card's curve (computed style), and a copy picture not yet arrived shows the empty frame with the ring | vitest `pictureCurve0270.test.tsx`; browser, stack D (As built) |
| F-0270-O | On stack D with data: the migration, a fill of a stand-in set with Stop/Resume and the floor, a top-up, a first look with the spinner, the Admin lines and the rounded tiles by eye, and the decks, admin and real-click game browser tests | stack D (As built) |

## As built

Built 2026-12-23 on branch `p0270`; released in 1.123.0.

**Measured on this PC** (i5-13600KF, 20 threads; stack D's Alpine image, libwebp 1.6.0, `nice -n 19`):

- **Conversion.** Three pictures per face (close-up 90, table 80, crop 80) from 31 real Scryfall faces: 163 ms a face one
  at a time, 2.5 s for all 31 two at a time (12.3 faces a second), 1.3 s four at a time. On the Windows app's 21 PNGs,
  close-up and table only: 134 ms a printing.
- **Downloads** from `cards.scryfall.io` (a PNG and its art crop a printing; 30 real printings in all, Arena's headers,
  every answer 200): 2.5 printings a second one at a time, 7.7 four at a time, 12.7 eight at a time (19 MB/s).
- **Chosen:** eight downloads at once and two conversions at once: the two match (about 12 printings a second) and two
  conversions leave the rest of the processor to games.
- **Sizes** a face: close-up 244 KB, table picture 39 KB, art crop 68 KB, about 351 KB. So the whole copy is about
  **41 to 42 GB** for 118,305 printings, more than the canvas's 35 GB (the art crops are bigger than it assumed); with
  the 50 GB floor, the data disk wants about 95 GB free before the first fill.
- **Expected first fill:** about **2.7 hours** at this PC's pace. On the Unraid box it is not measured (held, above):
  the conversions scale with its processor (a box half this PC's speed: about 5 hours), the downloads with its line.

**On stack D** (the real card list, 118,467 printings; the pictures from a stand-in on the host serving the Windows app's
PNGs and real art crops, `PROXIC_TEST_SCRYFALL_URL`; the live list switched to a 326-printing copy of the real one whose
picture addresses point at it, then switched back):

- The migration applied on the existing data in 0.23 s (schema 052 to 053).
- First fill of 280 printings (6 Art Series printings with no picture): Stop pressed at 49 done held after the
  printings in hand (68), across a rebuild and restart, with nothing fetched; Resume carried on; no printing was
  fetched twice (204 PNG requests for 204 printings in that stretch). Two printings failed when the stand-in refused
  connections; the panel said so with the hour of the retry, and the next start copied them.
- Copied on first look: a deck sent with no pictures (`proof-deck`): its uncopied printings showed the empty frame with
  the ring (stand-in slowed to 2.5 s), then their pictures; recorded as five copied on first look.
- The floor (simulated with `PROXIC_PICTURE_FLOOR_GB=2000` on a disk with 943 GB free): stopped by itself, the red
  notice, the red dot on Admin in the Lobby and on Cards and Pictures. Found there and fixed (fail-first in
  `PictureCopyTest`): a new card list was recorded as "Nothing new to copy" when the floor stopped the copy before it
  had looked.
- Top-ups: a new list date with 40 new printings and 3 changed picture addresses: "Copied after the Dec 23 card list
  update: 40 new printings, 3 pictures Scryfall replaced"; a second with 30 changed: "Copying 8 of 30 after the Dec 24
  card list update" while it ran. Found there and fixed: the running top-up named no list (the view now carries the
  running copy's list date).
- Afterwards: the stand-in pictures, their `art_asset` rows and files, the proof deck and slot 2 removed, the live list
  and its date restored, the copy's state cleared, and stack D restarted with the picture copy off.

Screenshots (1920 x 1080, looked at) in `local/notes/p0270-shots/`. From stack D: `stack-4-two-failed`,
`stack-4-complete`, `stack-5-floor-stopped`, `stack-5-floor-dot-menu`, `stack-6-top-up-running` (before the list-date
fix), `stack-7-complete-after-top-up`, `stack-8-second-top-up-running`, `stack-9-complete-after-second-top-up`,
`stack-look-1-ring`, `stack-look-1-ring-zoom`, `stack-look-2-arrived`, `tile-1-normal`, `tile-2-pointed-at`,
`tile-3-keyboard-outline` (each with `-whole`), `tiles-large`, `closeup`, `closeup-corner`, `corners-zoomed-x4` (the
edge, pointed-at edge, keyboard outline and close-up corners, four times over; the computed radius read `4.3% / 3.1%`
on both). From `admin-cards.spec.ts` with `PROXIC_E2E_SHOTS`: `pictures-first-fill`, `pictures-stopped`,
`pictures-disk-floor`, `pictures-top-up`, `pictures-complete`, `pictures-failures`, and the card list's `cards-*` and
`menu-dot`. Every Admin line was measured on one line in each state.

**PictureMakerTest's pictures** are drawn test cards (GIT-001 keeps card artwork out of git); the same test passed
once by hand on five real Scryfall pictures (Delver of Secrets, Fire // Ice, a borderless Lightning Bolt, a Goblin
token, a white-bordered Lightning Bolt), with Windows' own `cwebp` 1.6.0, which reads PNG.

**Not drawn:** the picked ring: Deck Depot has none; the Deck Builder's tiles (P13-05) take the same `--pa-card-curve`.
**Artist line (CARD-003 _REVIEW._):** the close-up and the table picture are the whole card, resized only; the art crop
is served (`?size=crop`) but shown nowhere yet; the Deck Builder page (P13-05) shows it only beside the whole card.
Checked by eye on the screenshots above.
