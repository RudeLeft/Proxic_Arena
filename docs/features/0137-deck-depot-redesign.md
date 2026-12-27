# 0137 — The Deck Depot: one click opens a deck, Delete moves away, a deck header with its record

**Status:** **Approved by the owner 2026-12-03 (by prompt)**: canvas
`local/canvases/redesign-1203-3-depot.html`. Built on spec 0132's style, and bound by its
**Phase 11 limits** section. It includes review #11, picked 2026-12-03. *(2026-12-22, a documentation check: released in 1.81.0.)*

**Owner decisions** (2026-12-03, by prompt):

1. The brief, verbatim: "Generally i like the layout but it can be improved/look more organized or
   premium. lets make sure we are using the MTG font like all the other pages."
2. **"Deck record"** is kept (question F).
3. **"Yes, as shown"** for the layout.

## What the player sees

Pat clicks anywhere on "green-deck" in his library and its cards appear on the right. There are no
View and Delete buttons in the list. The open deck has a big header:

- a large icon;
- the name in the card-title font, its colours as mana symbols, "Mono-green · Open Format";
- Rename and Change icon, then **Delete deck** in red, set apart at the end;
- a stats bar: Cards 60 · Different 10 · a strip of Lands 24 / Creatures 24 / Spells 12 · Record 7–2;
- sharing on one line underneath.

## Scope

In:

1. **Title row**: "Deck Depot" and counts ("3 decks of yours · 1 shared with you").
2. **Library**:
   - titled groups, "My decks N" and "Shared with me N";
   - the whole row is the click target (a real button or link, so the keyboard works);
   - each row shows the icon, the name in the card-title font, the colour symbols and one line
     ("60 cards · shared with Ash", "from Ash · 60 cards");
   - the selected row has a gold edge;
   - a "Find a deck" box once there are more than 8 decks;
   - "Add a deck" becomes one line at the bottom ("New decks come from the Proxic Deck Builder…",
     with How). With no decks at all, the full explanation shows as the empty state, with
     **Link a computer**. *(2026-12-06, owner, by prompt, a maintenance fix: the explanation and
     How to upload decks (spec 0145) name the Deck Builder's button as it reads, **Proxic Arena
     Export**, not "Proxic Arena"; `DecksPage.tsx` `HowToUpload`, `WhereDecksComeFrom`.)*
3. **The open deck's header**:
   - Delete moves here, with today's confirmation;
   - the stats bar, the type strip from the sections already drawn, and the **record** (wins–losses
     with this deck, from the games already saved, concessions included as games);
   - sharing on one line.
4. **Cards**: section titles in the card-title font with counts, and copy counts on a gold-ringed coin.
5. Before any deck is clicked: "Pick a deck from your library" (canvas, lower left).

Out: nothing else changes in how decks arrive, are shared or are played.

## Phase 11 limits (from 0132), and what this spec adds

- **The Depot never opens a deck by itself**: card pictures load only after a click, as today.
- **The record comes with the deck list** (`/api/decks`), worked out on the server from the Hall's
  already-kept game list (`HallCache`). No new read, no query per deck. `/api/decks` grows by two
  numbers per deck.
- The colours are already in the deck list (`colors`, spec 0012). Mana symbols are the ones the
  board already uses, five small files, loaded only when a deck row with that colour is drawn.
  Their bytes are counted in the loading compare.
- Kept data (P11-E8): the library still draws at once on a revisit.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0137-A | A click (and Enter) anywhere on a row opens that deck. Arriving opens none, and no card picture is requested | browser and network log |
| F-0137-B | Delete is only in the open deck's header, apart from the other buttons, and still asks first | browser |
| F-0137-C | The record matches the games saved for that deck (server unit test). `/api/decks` is read once | unit and network log |
| F-0137-D | The empty library shows the full explanation and Link a computer | browser |
| F-0137-E | Loading compare against the baseline (Deck Depot cold and first-visit bytes) | `ci/measure.mjs compare` |
| F-0137-F | Screenshots beside canvas 3 | owner |

## Amendments

None.

## As built (2026-12-03, branch p0137)

Built on branch `p0137` from `6940d5aa` (0132-0136), rebased onto `a3121e5a`. "RUN" = run here on this
tree; "SOURCE" = read from the code; "INFERENCE" = not proven (EVID-001). Evidence pictures and numbers
are in the owner's git-ignored `local/notes/p0137/`.

### What changed, by scope item

| Item | Where |
|---|---|
| 1 Title row | `DecksPage.tsx` `DecksPage`: `.pa-page-head` with "Deck Depot" (`.pa-page-title`, now visible) and `depotCounts` ("Three decks of yours · one shared with you", number words per PLAYER_WORDS; "No decks yet"). *(2026-12-06, a documentation check: the count line and `depotCounts` were removed by spec 0140, 7dd6d673.)* |
| 2 Library | One panel ("Library", `.pa-panel-head`/`.pa-panel-title`, note "four decks"). `DeckGroup`: `.pa-group` headings **My decks N** / **Shared with me N** (the count `aria-hidden`, so the headings' names stay "My decks" / "Shared with me"). The whole row is one `<button>` (`.pa-deck-row`, named "Open <deck>", `aria-pressed` on the open one), so Tab and Enter or Space work: the icon (52 px), the name in the card-title face (`.pa-name`), one line ("60 cards · shared with one player", "from Ash · 60 cards"), the colors as the board's own mana symbol files (`battlefield/manaPictures.ts` `symbolUrl`, drawn only for the colors a drawn row has), and a "›". The open row: the gold edge (`.pa-deck-row-open`). "Find a deck" (`FIND_FROM` = 8: shown from nine decks) narrows both groups by name. "Add a deck" is `AddLine`: one line with **How**, which opens the explanation and **Link a computer**. No decks at all: `EmptyLibrary` in the right-hand column, the whole explanation and **Link a computer** (main button, to /account). *(2026-12-06, a documentation check: since spec 0140, 7dd6d673, the "four decks" note is gone and `AddLine` is a framed box first in the Library with **Get the newest Deck Builder** (`GetDeckBuilder`) and **How**.)* *(2026-12-06, a documentation check: since spec 0145, f903484f, `rowLine` gives "60 cards" for your own deck and "60 cards · shared by Ash" for one shared with you, and **How** is **How to upload decks** (`HowToUpload`); the group headings are "My Decks" / "Shared with Me" since spec 0151, 5fa363e6.)* |
| 3 The open deck's header | `OpenDeck`: icon 120 px with the gold ring (box-shadow, no filter), "Your deck · sent Dec 3" / "From Ash · sent …", the name (card-title, 32 px), the color symbols and "Mono-green · Open Format" (`colorWords`: "Mono-green", "White and red", "Three colors", "Colorless"), then **Rename**, **Change icon** and, 26 px apart, **Delete deck** (`.pa-btn-danger`), owner only. Delete asks first, as before ("Delete X? This can't be undone, and everyone it is shared with loses it.", Delete / Keep, `role="alert"`), now in the header; a failed delete says so there. `DeckStats`: Cards, Different, the Lands / Creatures / Spells strip from the sections drawn (`shownBands`), and **Record** (wins and losses from `/api/decks`; the line between is drawn in CSS, so no dash is written, PLAYER_WORDS; read aloud "Seven wins, two losses"). `ShareLine`: "Shared with", the chips, and the share list with **Share** on one line; a deck lent to you has none and no longer asks for its share list. *(2026-12-06, a documentation check: the label above the name is "Sent Dec 3" since spec 0140, 7dd6d673.)* *(2026-12-06, a documentation check: the words "Mono-green · Open Format" were removed by spec 0145, f903484f: the header shows only `ColorPips`, and `colorWords` is the symbols' screen-reader label.)* |
| 4 Cards | `CardsPanel`: a panel head ("Cards", "grouped by type", the size switch in the family's look); sections creatures, spells, lands (canvas 3), then "Not sorted yet", each a card-title heading with its count (`.pa-band-title`); the copy count on a 30 px gold-ringed coin over the picture's corner (`.pa-card-qty`, a sibling of the picture so it is not clipped, `pointer-events: none`). The close-up steps in the order shown. *(2026-12-06, a documentation check: the "grouped by type" note was removed by spec 0140, 7dd6d673.)* |
| 5 Before a click | `PickADeck`: "Pick a deck from your library" with the first deck's icon at half opacity (a file the library already drew, so no new request); a deck that could not be opened says so there. *(2026-12-06, a documentation check: since spec 0140, 7dd6d673, it draws `assets/deck-default.webp` at 160 px instead of the first deck's icon.)* |

**Server (the record).** `hall/DeckRecords.kt` `DeckRecords.of(games, userId)`: one pass over the Hall's
kept games (`HallCache.hall().games`, already read for the Hall and the lobby's standings), counting the
asking player's wins and losses per deck id (`HallDeck.key`); a concession counts as the game it was, a
draw is neither, another player's games with a deck shared with them are theirs. `deck/depot/DeckRoutes.kt`
`withRecords` puts them on each `DeckSummary` (`wins`, `losses`, 0 by default) in `GET /api/decks`;
`deckRoutes(hall = lobby.hall)` in `Application.kt`. No new read, no query per deck; an empty library
does not touch the games. `docs/architecture/DECK_DEPOT.md` says so.

Also: the loading measure's Depot check (`tools/measure/loading.spec.ts`, `READY.decks`) accepts the
count in the "My decks" heading; every e2e that clicked View or Delete now clicks the row or Delete deck
(`decks`, `sharing`, `kept-data` ("Library"), `match-helpers` `sharedDeck`, `match`, `match-setup`,
`match-loyalty`, `match-webp-pictures`); `oneStyle0132.test.ts` names `pa-deck-row` as a whole-row
opener; `wording0114pages.test.tsx` reads "Different" (the canvas's label) for "Different cards".

**Departures from canvas 3.**
- The page sub-line is the counts only; the canvas's "· decks arrive from the Proxic Deck Builder" is
  left out, because the add line says it (and a page saying it twice made the "Proxic Deck Builder"
  text checks ambiguous).
- Counts are in words ("four decks", "Three decks of yours"), PLAYER_WORDS; the canvas has digits.
- A share chip keeps its "Stop sharing" button (spec 0114's wording test), not the canvas's "✕".
- Sizes on the spec 0017 scale: the deck's name 32 px (canvas 40), the stats 32 px (canvas 28), section
  titles 18 px (canvas 19), the empty state's arrow 32 px (canvas 44).
- Group labels are Barlow **700**, not the shared `.pa-group`'s 600: at 600 the first measure showed the
  Depot fetching a second Barlow file cold (+22.4 KB), the same finding as spec 0132's buttons.
- A long deck name wraps onto a second line instead of being cut ("menace-prevention-deck"); the one
  line wraps too where five symbols leave it no room (Segoe UI is missing on CI's Linux, so text in a
  fixed box must wrap).
- The library column stays about 420 px wide at 2560 × 1440 too, as the canvas draws it at 1920.

### Acceptance tests (RUN, this tree, stack B)

- **F-0137-A**: `depot0137.test.tsx`: arriving makes exactly one read (`GET /api/decks`), no deck read,
  no picture under `/api/`, "Pick a deck from your library"; a click on the row's name opens the deck,
  the row is a `<button type="button">`, `aria-pressed` and the gold edge. Browser (Edge, stack B,
  `facts-*.json`): on arrival the page asked only `/api/auth/me` and `/api/decks` (1 list read, 0 deck
  reads, 0 card pictures, both sizes); Tab to the row and **Enter** opened it (`aria-pressed` "true").
- **F-0137-B**: unit: Delete is in no library row; the header's buttons are, in order, Rename, Change
  icon, Delete deck (danger, `.pa-deck-delete` 26 px apart); it asks first, Keep sends no DELETE, Delete
  does and the page returns to "Pick a deck"; a lent deck offers none. Browser: `04-delete-confirm-*.png`;
  `decks.spec.ts` "one name per player… delete asks first" and "a failed delete says so".
- **F-0137-C**: `DeckRecordsTest` (server): Pat's green deck 3-2 over eight games (two concessions
  counted, a draw left out, Ash's game with the shared deck not Pat's), RudeLeft's 3-4; the list carries
  them, 0-0 for a deck never played; the kept games loaded **once** over seven deck-list reads, again
  after an invalidation; no Hall or an empty library leaves the list alone and loads nothing. Browser,
  real saved games on stack B: RudeLeft ci-deck 0-3 (three concessions), maniac-deck 1-0,
  menace-prevention-deck 1-0; Pat's view of the same decks shared with him 3-0, 0-1, 0-1, exactly what the
  `match` rows in the database say; `05-open-shared-deck-record-*.png` ("Three wins, no losses"),
  `06-rudeleft-own-and-shared-*.png` (1-0). `/api/decks` read once on arrival (above).
- **F-0137-D**: unit and browser: `07-empty-library-*.png` (an account with no decks: "Your library is
  empty", the explanation, **Link a computer** to /account; "No decks yet"); `decks.spec.ts` "decks come
  from the Deck Builder…" clicks it through to the Account page.
- **F-0137-E**: see "Loading" below.
- **F-0137-F**: `local/notes/p0137/*-1920x1080.png` and `*-2560x1440.png`, beside canvas 3 (owner).
- **Bites (TEST-004), RUN**: concessions left out of the record → 2 of 3 server tests fail; the page
  opening the first deck by itself → F-0137-A fails; Delete deck not set apart → F-0137-B fails; the
  record not read from the list, and the empty library showing "Pick a deck" → 2 tests fail.
- Kept data (P11-E8): a revisit drew the library in 8-17 ms with no wait (`revisitDrawMs`);
  `kept-data.spec.ts` passes.

### Loading (F-0137-E; `ci/measure.mjs loading`, 3 runs, Chromium, local and slow 4G, stack B, compared with 0136's run, `local/notes/p0137/loading-run/summary.md`)

- **Deck Depot usable inside ±10% everywhere**: local cold 375 ms (0136: 380), reload 339 (339), in-app
  first 52 (57), in-app again 52 (53); slow 4G cold 2,291 (2,282), reload 698 (704), in-app first 55 (50,
  +10%: one frame of the measure's step), in-app again 46 (44). All steady.
- **Bytes, Deck Depot cold** (local): 330.8 KB against 266.0, +64.8 KB and +7 requests: the card-title
  font, now on the Depot for its title (about 35.7 KB, allowed by 0132), the five mana symbols the
  measure player's three decks draw (`imageKb` 94.9 against 69.9, +25 KB, five requests), script
  +3.3 KB (`jsKb` 151.9 against 148.6; the symbol table, `manaPictures.ts`, now a shared chunk: 15 chunks
  against 14) and CSS +0.7 KB. In-app first: +25.3 KB, the same five symbols. `apiCalls` unchanged (2 cold,
  1 in-app: `/api/decks` read once; no deck and no card picture before a click).
- A first measure with the shared `.pa-group` weight (600) showed one more file, Barlow 600 (+22.4 KB
  cold); the group labels moved to 700 and the second measure has it gone.
- Other pages: no byte changes beyond the shared CSS (+0.7 KB). Usable times outside ±10% were all on
  pages this spec does not touch and all tens of milliseconds (Admin tab clicks 12-30 ms, in-app
  revisits 42-62 ms), both faster and slower, or faster (Hall cold 401 against 461); recorded, not
  explained.
- **WebKit** (one run, local link, `local/notes/p0137/loading-webkit/`; no earlier WebKit run in the
  notes to compare with): Deck Depot cold usable 518 ms, 31 requests, 329.6 KB, 2 API calls; reload 560;
  in-app first 210 (8 requests, the five symbols); in-app again 159. Lobby cold 618, Hall cold 547 in the
  same run. No filter or backdrop-filter is used anywhere in the Depot (SOURCE).

### Browser specs (stack B, Edge, no retries)

`decks`, `sharing`, `kept-data`, `lobby`, `auth`, `notices`, `foundation`, `device-link`, `match-setup`,
`match-webp-pictures`, `match-loyalty`, `match` (a real two-player game started from decks opened and
shared through the row click), `match-sticker-deck`, `match-wording-pages`: **67 passed, 2 failed, 5
skipped** (their own conditions). The two: `decks.spec.ts` "a real package imports…" still expected
Lands first (fixed: creatures first, lands last; then `decks` and `auth` 28 of 28 passed), and
`auth.spec.ts` P11-E5 "a session that ended elsewhere…" (the early `/api/decks` without a session had no
answer within 15 s; then 7 of 7 passed; recorded in ROADMAP's flake list, not investigated).

### Gates

The full local gate set (worker both orders, server ktlint/detekt/tests, npm ci, tsc, eslint, prettier,
vitest, vite build, doc refs, check-deltas, as-sent-traces, test-switch) after the rebase onto
`a3121e5a`: 0 FAIL on the final tree (a first pass failed only doc refs, on the flake row's line number,
which now names its commit). `check-wording.py --source`: 0 hits.

### Not done, or open

- The record counts only the asking player's own games with a deck (the canvas's "in your games"); the
  owner may want a shared deck's games by anyone counted for its owner instead.
- Firefox not measured; WebKit once, with nothing earlier to compare.
- The auth flake above.
