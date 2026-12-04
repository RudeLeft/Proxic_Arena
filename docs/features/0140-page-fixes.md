# 0140 — Page fixes after 1.81.0: titles stand alone, Open the Hall as a button, Deck Depot's picture and Deck Builder link, Account's avatar centred

**Status:** **Approved by the owner 2026-12-03 (by prompt)**: canvas
`local/canvases/fixes-1203.html` (before/after pictures from the real app). Follows specs 0132-0139
(released in 1.81.0) and is bound by spec 0132's **Phase 11 limits**.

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
