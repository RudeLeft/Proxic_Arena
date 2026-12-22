# 0259 — Canvas 57, the pages and the Lobby: the keyboard, the game's look rules, rare page states, and the deck check marked in Deck Depot

**Status:** **Approved by the owner 2026-12-21 (Decision 125, by prompt on Canvas 57).** Built (branch p0259), released in 1.118.0 (2026-12-22).

The drawings are the target: `local/notes/phase-12/canvases/canvas-57-deep-dive-5/` (`index.html` sections 2, 9, 12 and
17; `item-22.html`; the owner's answers in `ANSWERS.md`, which win wherever they differ from the drawing). The evidence is
in `local/notes/phase-12/deep-dive-5/B-browsers/B-browsers.md` (D1-D5, C2, C3, N2, N3, N5) and `D-code.md` (D4, D20).

Built beside specs 0258 (game screen) and 0260 (tests, code, server). **This spec owns** `frontend/src/shell/**`
(`Shell.tsx`, `base.css`, `app.css`, `PageNotices.tsx`, `LobbyConnection.tsx`), `LobbyPage.tsx`, `DecksPage.tsx`,
`decks.ts`, `WatchPage.tsx`, `AccountPage.tsx`, `AccountEmail.tsx`, the Hall page, `LoginPage.tsx`, `notices.ts`,
`report.css` and `styles.css` (item 2), in `lobby.ts` only `watchRoomAnswer` (spec 0260 owns `connectLobby`), and on the
server `room/MatchPreflight.kt`, `room/RoomRoutes.kt` and the deck routes Deck Depot reads; with
`docs/architecture/LOBBY_PROTOCOL.md`, `DECK_DEPOT.md` and the wording table row W2-107. It does not edit `AdminPage.tsx`
(spec 0260) or existing tests spec 0260 rewrites. Spec 0260's screen-reader sweep and colour-table tidy in these files come
after this spec is merged.

Every gate is a test of what a player sees, never a hidden word or attribute (TEST-014), and fails on 1.117.0's code
(TEST-004). Tight code: only what an item says.

## Items

1. **Badges: one Tab stop** (S2 A). *Today:* 25 Tab presses through the Account badges, 45 on the Hall. *After:* one stop
   on the wall (white ring, the first badge's note); ← → move badge to badge, each showing its note; the next Tab goes on.
   *Gate:* Account with 25 badges: from the badges one Tab reaches the Email box; → shows the second badge's note.
2. **The pages take the game's look rules** (S9 A). *Today:* page corners 3, 5, 6, 10 and the pages' own colour list, only
   counted (`ci/page-looks.json`). *After:* the game's corner sizes (field 3→4, 6→8, sign-in card 5→8, panel 10→12) and
   colour names; the page sheets move from "counted" to "gated" in `ci/check-look-tokens.mjs` and `check-colours.mjs`, one
   page at a time. Nothing else looks different. *Gate:* the two checks over the page sheets with no counted values left;
   each page's screenshot at 1920 x 1080 compared with 1.117.0's by eye, corners only.
3. **During a game, Tab skips the hidden header** (12.15). *Today:* 8 stops under the board, Sign Out among them
   (`Shell.tsx`). *After:* the header can't be reached while the game screen covers it. *Gate:* a real game: Tab through
   every stop; focus never lands on a header link.
4. **The header's focus ring; the logo never a stop** (12.16, owner's version). *Today:* a thin browser ring (blue in
   Firefox) on header tabs and the logo. *After:* the header tabs get the white focus ring the buttons have; the Proxic
   logo is never a Tab stop and still opens the Lobby on a click. *Gate:* Chrome and Firefox: Tab from the page's start
   reaches LOBBY first, its ring white; a click on the logo opens the Lobby.
5. **Signed out elsewhere, Deck Depot says so** (12.17, with spec 0260's item 12.29 Deck Depot check). *Today:* "That deck
   could not be opened…", because `decks.ts` `getDeck` and `listShares` skip the signed-out check. *After:* both go through
   it; the page says you were signed out and offers Sign In, which comes back to Deck Depot. *Gate:* open Deck Depot, end
   the session, click a deck: the signed-out words and Sign In; signing in lands on Deck Depot.
6. **A bad watch link** (12.18). *Today:* `/watch/nope` spins "Finding the game…" for ever (`watchRoomAnswer` treats 400
   as "keep looking"). *After:* "That game wasn't found" with Back to Lobby. *Gate:* open `/watch/nope`: those words within
   a few seconds; the button opens the Lobby.
7. **A room name never wraps** (12.19, owner's version). *Today:* the 40-character limit lets "In WWW…" run out of the
   Players box. *After:* the limit is the number of characters that fit one line in the Players box with the widest
   letters, measured at 1920 x 1080 in Chrome, Edge and Firefox; the field (`LobbyPage.tsx` `maxLength`), the server
   (`INVALID_ROOM_NAME`) and `LOBBY_PROTOCOL.md` say the new number (was PHASE_07 Amendment 9's 40). *Gate:* a room named
   with the limit in W's: one line in every Players row, inside the box, in the three browsers; one more letter is refused.
8. **Account says "Loading…"** (12.21). *Today:* "you@example.com" in the Email box and empty Season boxes while loading.
   *After:* "Loading…" until the details arrive. *Gate:* hold the server's answer: "Loading…" shows, the sample address
   does not.
9. **The deck check, marked in Deck Depot** (12.22 and S17 A, A).
   *Today:* the Lobby's red card says "These cards are not supported yet: A, B, C and four more." (W2-107,
   `MatchPreflight.kt` `notSupported`). *After:* the red card "Your deck needs attention" says "Some cards in this deck
   can't be played yet. They're marked in Deck Depot." with an OPEN DECK DEPOT button that opens Deck Depot on that deck;
   it names no cards. Deck Depot puts a red "NOT PLAYABLE YET" tag on each such card's picture (Small, Medium and Large)
   and, under the deck's name, a red line naming every one: "Can't be played yet: Oracle of the Alpha and Faceless Agent"
   (never "and N more"). The marks come from the same check the Lobby runs (the cards the engine can't build), sent with
   the deck; owner decision D2 still holds (such a deck is refused at the table). *Gate:* a deck with two cards the engine
   doesn't know: the Lobby's red card shows the sentence and the button; the button opens that deck; both cards wear the
   tag and the line names both; a playable deck has neither.
10. **"turn" and its number never part** (B-N2). *Today:* Chrome at 150% shows "on turn / 41". *After:* a no-break space.
    *Gate:* at 1280 x 720 at 1.5 in Chrome, the latest-games line holding "turn 41" is one line.
11. **The "could not be reached" notice clears on reconnect** (B-N3). *Today:* it stays until closed. *After:* it goes
    when the connection is back. *Gate:* cut the connection, click, restore: the notice is gone once "Reconnecting" ends.

**Not built:** the canvas's "Card 1 of 7" and "Your life, 20" (Decision 125: no screen-reader work).

## Proof

Each gate above in a browser test (Chrome; items 4 and 7 also Firefox and Edge) or a vitest render of the real page; item
9's server half in `MatchPreflightTest` with the real worker. Each page looked at by eye at 1920 x 1080 and at 150%
(TEST-011).

## AGENTS rules and documents to change, in the same change as the code

- **UI-010 and UI-015:** their gates cover the page sheets (item 2), no longer "counted in `ci/page-looks.json`, only
  shrinking", page by page as each moves.
- **UI-009:** its page-sheet sentence ("older values counted in `ci/page-looks.json`") follows item 2.
- **W2-107** (`docs/features/wording/0114-wording-table.md`, spec 0114): the new red-card sentence, marked Decision 125.
- `LOBBY_PROTOCOL.md`: the room-name limit (item 7) and the deck check's card list (item 9); `DECK_DEPOT.md`: the marks.
- **UI-006:** unchanged (item 7 is measured at 1920 x 1080, the narrowest supported screen).

## As built (2026-12-21) -- what was built, not a change to the spec

Branch `p0259`. Browser tests `frontend/e2e/pages-0259.spec.ts` (items 1, 5, 6, 9, 10, 11),
`pages-0259-browsers.spec.ts` (items 4 and 7) and `match-header-0259.spec.ts` (item 3); vitest
`frontend/src/pages0259.test.tsx` (items 6, 8, 9, 10, 11); `MatchPreflightTest` "0259 cards that can't be played yet are
marked, not named" (real worker) and `LobbyDirectoryTest` (item 7). Each failed with its fix taken back out (TEST-004).

1. `hallChips.tsx` `BadgeChips`: a roving Tab stop (the first badge; ← → move and show each note), on Account and the Hall.
   From the badges one Tab reaches the next control, the Sounds switch under the wall; the Email box is the stop after it
   (the gate's "Email box" is one stop further than written: Account's left column comes first).
2. Corners only: every corner radius in the page sheets (`shell/*.css`, `report.css`, `styles.css`) is a named
   `var(--radius-…)` (3→4, 5 and 6→8, 9→8, 10→12, the zoomed picture's 14→12, pill shapes→`--radius-999`) and gated by
   `ci/check-look-tokens.mjs` (`pageCornerFaults`, self-tested); `ci/page-looks.json` lost its five radius counts. **Not
   built:** the page sheets' colours and spacing moving from counted to gated -- naming them needs new entries in
   `battlefield/colours.ts` and `battlefield/look-tokens.css`, which spec 0258 owns; UI-009 and UI-010 are unchanged, UI-015
   says the corners. *(2026-12-22, a documentation check: done since, after 0258 merged, in commit fb42b046 (called
   "spec 0260 item 3" there; the checks' comments and AGENTS were corrected on 2026-12-22): the page sheets' colours and spacing are gated, not counted; UI-009, UI-010
   and UI-015 say so.)*
3. `Shell.tsx`: the header is `inert` on a game route.
4. `Shell.tsx`: the logo has `tabIndex={-1}` (still a link to the Lobby); `base.css` gives `.pa-tab:focus-visible` the
   buttons' white ring.
5. `decks.ts` `getDeck` and `listShares` go through `heard()`; `RequireAuth` keeps the page a signed-out player was on in
   the history entry (never the address) and Sign In returns there, otherwise the Lobby as before.
6. `watchRoomAnswer` answers a 400 as `notFound`; `WatchPage` shows "That game wasn't found" and Back to Lobby.
7. Measured with W at 1920 x 1080 in Chrome, Edge and Firefox (Windows, Segoe UI): **17** in all three, set by the
   narrowest row (a room member's row as a third player sees it, with its button; 22 in a member's own row). The field,
   `RoomNames.MAX_LENGTH` and `LOBBY_PROTOCOL.md` say 17; open rooms keep their names. The browser test holds one line only
   where Segoe UI is the face (CI's Linux face is wider) and the refusal of 18 everywhere.
8. "Loading…" in the Email box's placeholder and the "Your place" tile until each answer lands.
9. `MatchPreflight` answers `NOT_PLAYABLE_YET` with "Some cards in this deck can't be played yet. They're marked in Deck
   Depot." and writes `deck_entry.not_playable` (V051) for every line of the deck on each answered check;
   `GET /api/decks/{id}` entries carry `notPlayable`. The red card's OPEN DECK DEPOT opens `/decks?deck=<id>` (the
   player's own seat's `selectedDeckId`); Deck Depot shows the red line under the deck's name and the NOT PLAYABLE YET tag
   on each picture at every size. `FORGE_RESOLUTION_ERROR` now means only "could not be checked right now".
10. `lobbyView.ts`: "on turn\u00a0N".
11. `PageNotices.tsx`: the NETWORK notice goes when the connection is back after Reconnecting.

Existing tests changed for the new behaviour: `account0138`, `hall0141`, `hall0149`, `lobby0133` (vitest);
`lobby.spec.ts` (the 17 limit; two room names shortened to fit it) and `picture-words.spec.ts` (a room name shortened).
Screenshots: `local/notes/phase-12/shots-0259/`.
