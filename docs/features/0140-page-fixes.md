# 0140 — Page fixes after 1.81.0: titles stand alone, Open the Hall as a button, Deck Depot's picture and Deck Builder link, Account's avatar centred

**Status:** **Approved by the owner 2026-12-03 (by prompt)**: canvas
`local/canvases/fixes-1203.html` (before/after pictures from the real app). Follows specs 0132-0139
(released in 1.81.0) and is bound by spec 0132's **Phase 11 limits**.
Spec 0157 (approved 2026-12-06) renames the button **Open Hall of Champions**; the body below is
unchanged. *(2026-12-22, a documentation check: released in 1.82.0.)*

**Owner decisions** (2026-12-03), verbatim where quoted:

1. The brief: "I dont want explanation wording in the titles … We need to do the same correction to
   the other pages." Also: "the OPEN THE HALL should be a button"; the uploaded deck picture as the
   Deck Depot's default; "the avatar image in the accounts page is not centered"; the Deck Builder
   box "to the top of the deck list so people see it better. also add a link to the newest version
   of the deck builder"; "Remove the 'Its cards, colors and who it's shared with will show here.'
   wording".
2. **"Remove them too"**: counts written beside titles go as well. Counts stay only where they
   already appear: group labels (Online, Offline, My decks…), Admin's tiles and side list.
3. **"Under the podium"**: the Hall's season countdown moves to a line at the bottom of the
   standings panel.
4. **"Yes, build all seven"**.

## What the player sees

Pat opens the Lobby. It says "Lobby", then "Players", "Open rooms", "Games being played", "Around
the Arena" and "Chat", each title on its own with no grey line beside or under it. Around the Arena
has an **Open the Hall** button. In the Deck Depot, before he picks a deck, the middle of the page
shows the owner's deck picture over "Pick a deck from your library". At the top of his library a
box says "New decks come from the Proxic Deck Builder on a linked computer.", with **Get the newest
Deck Builder** and **How**. On Account, his portrait sits exactly inside its gold ring.

## Scope

In (canvas items 1-7):

1. **No explanation wording beside titles, on every page outside the game.** Every page sub-line
   (`.pa-page-sub`) and panel note (`.pa-panel-note`) is removed. This covers the Lobby, Hall,
   Deck Depot, Account, Admin (every section) and the `/status` page. Counts beside titles go too
   (decision 2). **Kept:**
   - the chat's unread count, which is a notice, not explanation;
   - the server health on the right of Admin's title row, which sits in the page actions, not a sub-line;
   - the Hall's "You #1 · 1,084 · two badges" on the right of its title row, also page actions;
   - counts in group labels, Admin's tiles and Admin's side list.

   Anything a removed line was the only place for (other than item 2) is listed in As built, with
   where it went or why it is safe to drop.
2. **Hall:** "Trophies are handed out in N days, then everyone starts again at 1000." becomes a
   centred line at the bottom of the standings panel, with the days in gold. It is a body line, not
   a title note.
3. **Open the Hall is a button** (`.pa-btn pa-btn-sm pa-btn-second`, a link styled as a button) in
   the Lobby's Around the Arena and Account's Your season. The arrow goes.
4. **Deck Depot's default picture:** before a deck is opened, the "Pick a deck" view shows the
   owner's picture, not the first deck's icon. The source is kept at
   `local/notes/fixes-1203/default-deck-original.webp` (1254 px, 453 KB). It ships as a WebP sized
   for its place (about 320 px for a 160 px display, about 30 KB), in `frontend/src/assets/`.
5. **No line under "Pick a deck from your library"**: "Its cards, colours and who it's shared
   with will show here." is removed. A failed open still says why.
6. **The Deck Builder box moves to the top of the library**, under the Library title, as a framed
   box. The sentence is on its own line, with two buttons under it:
   - **Get the newest Deck Builder**, opening
     `https://github.com/RudeLeft/Proxic_Deck_Builder/releases/latest` in a new tab
     (`rel="noopener noreferrer"`);
   - **How**, the existing explanation.

   The empty library keeps its full explanation and Link a computer, and gains the same download link.
7. **Account's avatar is centred:** the picture fills its ring's inside (`.pa-account-face` has a
   3 px border inside a 120 px box, and the picture was drawn at 120 px).

Out: anything else on these pages.

## Phase 11 limits (from 0132), and what this spec adds

- **One new file:** the deck picture (about 30 KB). It is requested only by the Deck Depot's
  "Pick a deck" view, never on arrival elsewhere, and stops being shown once a deck is clicked.
  Not preloaded. It is measured in the loading compare.
- **No new read, timer or font.** Every page's usable time stays within ±10% of 1.81.0's
  (`local/notes/page-review-2026-12/final-run`).
- No CSS `filter` on repeated elements, and numbers in fixed-width spots in Barlow 700
  (lessons from 0134/0135).

## Rules and boundaries

- UI-004: no dead ends. The download link opens a new tab; the page stays.
- The external link goes to the project's own public GitHub releases page and nothing else.
- No "Forge" in player text.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0140-A | No page outside the game draws a `.pa-page-sub` or a `.pa-panel-note` other than the chat's unread count (unit over every page, plus a browser check on each page) | unit, browser |
| F-0140-B | The Hall shows the trophy countdown under the podium | unit, screenshot |
| F-0140-C | Open the Hall is a link with the button classes on Lobby and Account, and still goes to /hall | unit, browser |
| F-0140-D | The Deck Depot's "Pick a deck" view shows the default picture, and no deck's icon, before a click; the lead line is gone | unit, screenshot |
| F-0140-E | The Deck Builder box is first in the library, with the download link (target _blank, noopener) and How | unit, browser |
| F-0140-F | The Account picture's box equals its ring's inside box (measured in the browser) | browser |
| F-0140-G | Loading compare against 1.81.0; the picture is requested only on the Deck Depot | `ci/measure.mjs compare` |
| F-0140-H | Screenshots of every page beside the canvas's "after" pictures | owner |

## Amendments

None.

## As built (2026-12-03, branch p0140)

Built on branch `p0140` from `e356abb9` (1.81.0 plus this spec). "RUN" = run here on this tree; "SOURCE" =
read from the code; "INFERENCE" = not proven (EVID-001). Evidence pictures and numbers are in the owner's
git-ignored `local/notes/p0140/`.

### What changed, by scope item

| Item | Where |
|---|---|
| 1 Titles stand alone | Every `.pa-page-sub` and `.pa-panel-note` gone from the page files (list below). Kept, as the spec says: the chat's unread count (`LobbyChat.tsx`, `.pa-panel-note pa-chat-unread`), Admin's health word and the Hall's "You #1 · …" (page actions), the counts in group labels, Admin's tiles and side list. `lobbyView.ts` `lobbyCounts` and `DecksPage.tsx` `depotCounts` had no other user and are removed (with `depotCounts`' own unit test, which tested only that helper). The `.pa-depot .pa-panel-note` and `.pa-status-page .pa-page-sub` rules went with them; the shared `.pa-page-sub` / `.pa-panel-note` rules in `base.css` stay (the game and the unread count use the note). |
| 2 Hall countdown | `HallPage.tsx` `Podium`: `<p class="pa-hp-left" data-testid="hall-countdown">` after the podium, inside the standings panel: "Trophies are handed out in **N days**, then everyone starts again at 1000." Centred, 14 px (`--pa-size-md`), muted; the days `<b>` in gold (`--pa-brass-hi`, 700, the strong style it had as the sub-line, in the reading face as on the canvas). Same `timeLeft` and the same `useMinute` clock as before: no new timer. |
| 3 Open the Hall | `LobbyPage.tsx` `AroundTheArena` and `AccountPage.tsx` `SeasonPanel`: `<Link class="pa-btn pa-btn-sm pa-btn-second" to="/hall">Open the Hall</Link>`, no arrow. |
| 4 Default deck picture | `frontend/src/assets/deck-default.webp` (320 × 320, quality 80, method 6, 34,122 bytes; made with PIL from the owner's 1254 px original, see below), imported by `DecksPage.tsx` so Vite fingerprints it. `PickADeck` draws it at 160 × 160 (`decoding="async"`, eager because it is the view's one picture and never off-screen); the first deck's icon is gone. It is only in that view: not preloaded, not drawn once a deck is open, nor on a failed open. |
| 5 No lead line | `PickADeck`: "Its cards, colors and who it's shared with will show here." is gone; a failed open still says "It may have been deleted, or the server did not answer…" (`role="alert"`). |
| 6 Deck Builder box | `DecksPage.tsx` `AddLine` is first in the Library panel, under its title row (before Find and the groups), a framed box (`.pa-depot-add`: 1 px `#4a3a22` border, 8 px corners): the gold "i", the sentence on its own line, then **Get the newest Deck Builder ↗** (`GetDeckBuilder`: `<a class="pa-btn pa-btn-sm pa-btn-second" href="https://github.com/RudeLeft/Proxic_Deck_Builder/releases/latest" target="_blank" rel="noopener noreferrer">`, the ↗ `aria-hidden`) and **How** (today's explanation, opening under the box). *(2026-12-06, a documentation check: since spec 0145, f903484f, the two buttons are numbered 1 and 2 one under the other, and How reads "How to upload decks", opening three numbered steps and Link a computer (`DecksPage.tsx` `AddLine`, `HowToUpload`).)* The empty library keeps its explanation and Link a computer and gains the same link. The Content-Security-Policy (`SecurityHeaders.kt`) has no navigation directive, so a plain link to another site is not affected (SOURCE). |
| 7 Account's face | `app.css` `.pa-account-face .pa-avatar` is 100 % of the ring's inside (the face is a 120 px border-box with a 3 px ring, so 114 px), not 120 px of its own. The same file at the same size is asked for (P11-E2 unchanged). |

### Every line removed (item 1), and where a fact went

| Page | Removed | Only place for a fact? |
|---|---|---|
| Lobby | "Five players online · two rooms open · one game being played" (title) | No: the Online group's count, the Open rooms and Games being played lists. |
| Lobby | "Nine in this Arena" (Players) | No: Online N + Offline N. |
| Lobby | "Ask for a seat, or open your own" / "Rooms other players have open" (Open rooms) | No fact. |
| Lobby | "No games" / "One game" (Games being played) | No: the list, or "Nobody is playing right now." |
| Lobby | "from the Hall of Champions" (Around the Arena) | No: Open the Hall says where it comes from. |
| Lobby | "everyone in the lobby" (Chat) | No fact. The unread count stays. |
| Hall | "Season 1 · December · trophies are handed out in N days, then everyone starts again at 1000" (title) | The countdown moved (item 2); the month is in "December standings". The current season's **number** is no longer shown (past seasons keep theirs in Past seasons): safe, the month names the season everywhere a player meets it. *(2026-12-06, a documentation check: since specs 0149 and 0151, 34cd6126 and 5fa363e6, the standings' title is "Season N Standings" (`HallPage.tsx` `Podium`), so the current season's number is shown again and the month is not in that title.)* |
| Hall | "trophies on Jan 1" (standings) | No: the countdown under the podium says when; each badge's hover still says "This season ends Jan 1". |
| Hall | "rating · five games to be ranked" (Leaderboard) | No: the Rating column, the "five games to be ranked" group label and How rating works. |
| Hall | "You have two of 31" (Badges) | No: "two badges" in the title row's You; the Mine and Still to earn filters list them. |
| Deck Depot | "No decks of yours · three shared with you" (title) | No: My decks N and Shared with me N. |
| Deck Depot | "three decks" (Library) | No: the two group counts. |
| Deck Depot | "grouped by type" (Cards) | No fact: the section headings show it. |
| Deck Depot | the open deck's "Your deck" / "From Ash" (the label above its name) | No: the library row says "from Ash · 60 cards", and only your own deck has Rename, Change icon and Delete. The date it was sent is the only place for that fact, so the label stays as "Sent Dec 3" (a departure from the canvas's list, which named the whole line; see below). |
| Account | "Signed in as Pat · Player" (title) | No: the Profile's name and its Player/Administrator tag. |
| Account | "how other players see you" (Profile) | No fact. |
| Account | "from the Hall of Champions" / "the Hall could not be read just now" (Your season) | The failure was the only place: it is now a body line under the tiles, "The Hall could not be read just now." (`role="status"`, only on a failed read). |
| Account | "for password resets" (Email) | No: the hint under the field says so. |
| Account | "none linked" / "two linked" (Deck Builder computers) | No: the list of computers itself (no list when none). |
| Admin | "Running the Arena" (title) | No fact. |
| Admin | "7 active · 5 disabled" (Accounts) | No: the Accounts tile and the "Disabled · N" group label. |
| Admin | "1 waiting · accepted invitations leave this list" (Invitations) | No: the side list's "1 invite waiting". |
| Admin | "Computers linked to the Deck Builder, for every player" / "Ash's computers" (Computers) | No: every row names its player; Show every player says the list is narrowed. |
| Admin | "0 in use" (Rooms) | No: the side list and the Rooms tile. |
| Admin | "48 games · 15 that never started hidden · records kept 90 days" (Games) | No: the side list's count, the "Hide games that never started" switch, and "Game records kept" in Server and checks. |
| Admin | "Every reset and purge is kept in the admin record. Accounts are never deleted here." (Belt and records) | No: the purge box's own line says accounts stay; the admin record is not shown on any page. |
| Admin | "Kept until you delete them" (Reports) | No fact a decision depends on. |
| Admin | "10 names · last 24 hours" (Sign-ins) | The count is in the side list. "Last 24 hours" was the only statement of the window; the empty list says "Nobody has tried to sign in today", which is the same window in words. |
| Admin | where the email settings come from ("Invitations are emailed with these settings." / "…the server's settings file. Saving here takes over from it." / "Not set up: …") (Email account) | Yes: it moved into the panel's body, as its first line (`.pa-admin-email-hint`, `data-testid="email-source"`). |
| /status | "Version 1.81.0 · protocol v… · build …" (title) | Yes: it moved to the page's foot (`data-testid="status-version"`), above the administrator-only engine line. |
| /status | "each one asked of the server or this browser" (Checks), "the renderer lifecycle check (BATTLEFIELD_RENDERING.md §1)" (Board drawing) | No fact a player or the owner needs. |

### Making the picture

Run once on the dev PC with the PIL already installed there (no new dependency):

```
python -I -c "from PIL import Image; im=Image.open('local/notes/fixes-1203/default-deck-original.webp').convert('RGBA'); im.resize((320,320), Image.LANCZOS).save('frontend/src/assets/deck-default.webp','WEBP',quality=80,method=6)"
```

**Replaced 2026-12-06 (owner's request in chat):** the owner's new 1254 px picture (a gilded medallion
with a deck on a red cloth and five coloured gems), kept as `local/notes/depot-pic/deck-default-original.webp`,
made with the same command (37,156 bytes). Same file name, size and place; nothing else changed.

### Acceptance tests

| ID | How | Result |
|---|---|---|
| F-0140-A | Unit: `pages0140.test.ts` reads every page file (src/ and src/shell/ `.tsx`, the game screen's `battlefield/` left out) and finds no `pa-page-sub` and no `pa-panel-note` but the chat's unread count. Browser: `e2e/pages0140.spec.ts` counts `.pa-page-sub` and `.pa-panel-note:not(.pa-chat-unread)` on the Lobby, Hall, Account, every Admin section (nine), /status and the Deck Depot (pick view and a deck open). | RUN: pass (unit; stack B, Edge) |
| F-0140-B | Unit: `hall0134.test.tsx` (the line's words, last in the standings panel after the podium, the days in `<b>`). Browser: `pages0140.spec.ts` (below the podium, inside the panel, centred). Screenshot `2-hall.png`. | RUN: pass |
| F-0140-C | Unit: `lobby0133.test.tsx`, `account0138.test.tsx` (class `pa-btn pa-btn-sm pa-btn-second`, text "Open the Hall", href /hall). Browser: `pages0140.spec.ts` clicks the Lobby's and lands on /hall; checks Account's. | RUN: pass |
| F-0140-D | Unit: `depot0137.test.tsx` (the picture at 160 × 160, `decoding="async"`, the view's only image, no lead line, no preload; a failed open says why without the picture). Browser: `pages0140.spec.ts` (drawn 160 × 160 from a 320 px file; its address asked for once, on /decks, and by none of the pages visited before; gone once a deck is open). Screenshots `3-depot-pick.png`, `3-depot-open.png`. | RUN: pass |
| F-0140-E | Unit: `depot0137.test.tsx` (the box right after the title row and before the groups; the link's href, `target="_blank"`, `rel="noopener noreferrer"`, classes; the sentence then the buttons; How opens the explanation; the empty library has the link). Browser: `pages0140.spec.ts`. Screenshots `3-depot-pick.png`, `3-depot-open-how.png`, `3-depot-empty.png`. | RUN: pass |
| F-0140-F | Browser: `pages0140.spec.ts` and the screenshot script measured the picture's box against the ring's inside box (the ring's box less its computed border): both 114 × 114 at the same place (Edge, 1920 × 1080; before, the picture was 120 × 120, 6 px low and right). Screenshot `4-account-face.png`. | RUN: pass |
| F-0140-G | `ci/measure.mjs loading` (3 runs, Chromium, local and slow 4G, stack B) compared against `page-review-2026-12/final-run`: every page's cold and reload "usable" is within ±4% of 1.81.0's, on both links; the picture (`na7VrgR3.webp`, 34,122 bytes) appears only in the Deck Depot rows. The ±10% band is crossed only by the in-app and Section-click rows, all under 60 ms (e.g. Admin Computers click 16 → 25 ms local, still under P11-E7's 50 ms), which move both ways run to run. The Depot's request and image counts fell (32 → 29, 125.4 → 117.6 KB) because the measuring account's library holds fewer decks than at the baseline (other e2e specs changed it), not because of this spec. | RUN |
| F-0140-H | Screenshots at 1920 × 1080 (Edge, stack B) in `local/notes/p0140/`: `1-lobby`, `2-hall`, `3-depot-pick`, `3-depot-open`, `3-depot-open-how`, `3-depot-empty`, `4-account`, `4-account-face`, `5-admin-accounts`, `5-admin-server`, `5-admin-games`, `5-admin-email`, `6-status`. Compared by eye with the canvas's "after" pictures: they match. | owner |

### Other tests changed

Tests that asserted removed wording now assert the new structure (none deleted): `lobby0133`, `wording0114pages`,
`hall0134`, `hall0135`, `depot0137`, `account0138`, `DeckBuilderLink`, `fetchOnce` and `knownAvatars` (these two
told the Hall's reads apart by the season number in the sub-line; they now use the month in the standings'
title *(2026-12-06, a documentation check: since spec 0149, 34cd6126, both tests use the season number in that title, "Season 1 Standings", in `fetchOnce.test.tsx` and `knownAvatars.test.tsx`.)*), and the e2e `lobby.spec.ts` (the Hall's season line and the badge count) and `foundation.spec.ts`
(/status's version line, now `data-testid="status-version"`). `depotCounts`' own unit test went with the helper.

E2E on stack B (Edge, 1920 × 1080), RUN: `pages0140`, `lobby`, `decks`, `sharing`, `kept-data`, `auth`, `account`,
`admin`, `belt-records`, `foundation`, `notices`, `device-link`, `match-record`, `match-wording-pages`,
`security-headers`: 89 tests, all pass (the two `match-wording-pages` tests that skip without their deck
packages were run after building them with `scripts/make-ci-deck.mjs`, as CI does).

### Departures from the canvas

- The open deck's label keeps the date: "Sent Dec 3" (was "Your deck · sent Dec 3" / "From Ash · sent …"). The
  canvas listed the "Yours"/"from Ash" words as removed; the date was in the same line and appears nowhere else.
- How is a plain button (`pa-btn pa-btn-sm`), as drawn on the canvas, next to the gold-outlined download link.
- Admin's Email account says where its settings come from in its body's first line (it was the panel's note,
  and the only place that says so); /status's version line is at the page's foot.
