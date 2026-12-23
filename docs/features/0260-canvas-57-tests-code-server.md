# 0260 — Canvas 57, tests, code and the server: real tests, one connection, no unused drawing engine, no screen-reader code nobody needs

**Status:** **Approved by the owner 2026-12-21 (Decision 125, by prompt on Canvas 57).** Built (branch p0260, p0260b, p0260c), released in 1.118.0 (2026-12-22).

The canvas: `local/notes/phase-12/canvases/canvas-57-deep-dive-5/` (sections 8, 10, 11 and 12; the owner's answers in
`ANSWERS.md`). The evidence is in `local/notes/phase-12/deep-dive-5/C-tests.md` (C-01 to C-41) and `D-code.md` (D1-D21),
each with the file, the test name and the mutation that proved it.

Built beside specs 0258 (game screen) and 0259 (pages and Lobby). **This spec owns** `frontend/e2e/**` helpers
(`match-helpers.ts`, `groups-driver.ts`, game-kit) and the existing tests the findings name (frontend, e2e, server,
worker), `.github/workflows/ci.yml` and `ci/` (`check-spoken.mjs`, `browser-shard.mjs`), the compose files and
`.env.example`, `frontend/package.json` and its lock, `boardCheck.ts`, `renderer.ts`, `pixi-unsafe-eval.d.ts`,
`AdminPage.tsx`, `protocol.ts`, `match.ts` `connectMatch`, `lobby.ts` `connectLobby`, `updateReload.ts`, and
`docs/operations/` and `BATTLEFIELD_RENDERING.md`. **Part 1** (items 1-3, 5-10) runs beside 0258 and 0259. **Part 2**
(item 4, and item 11 in files they own: GameScreen, Board, CardBadges, marks, RevealTray, QuestionWindows, closeUpLines,
`game.css`, DecksPage, `base.css`, `app.css`) starts once both are merged.

Every new gate checks what a player sees or what a player is sent; tight code, nothing beyond each item.

## Items

1. **Admin's "Board drawing" check goes, and PixiJS with it** (S8 A, "make sure the code is cleaned up"). *Today:* Admin →
   Server and Checks has a "Board drawing" row whose Run check mounts a PixiJS canvas the board stopped using in October;
   `pixi.js` ships for it (D17). *After:* the row, `boardCheck.ts`, `renderer.ts` and its test, `pixi-unsafe-eval.d.ts`,
   the `pixi.js` dependency and anything only they used (a CSP allowance, the Admin row's style) are gone;
   `SOFTWARE_INDEX.md`, `UNRAID_INSTALL.md` and `BATTLEFIELD_RENDERING.md` ("PixiJS stays installed") say so; the
   contingency plan stays written, to be reinstalled if ever needed. *Gate:* Admin → Server and Checks shows no Board
   drawing row; `npm ls pixi.js` finds nothing; no source file names pixi; the game build is smaller.
2. **CI needs 20 machines** (S10 A). *Today:* the wave after the build needs 21 (server 2, Lab 4, other engines 2, browser
   13); one always waits. *After:* the two shortest jobs of that wave, by the last runs' times, share one machine. Nothing
   dropped. *Gate:* `ci.yml` starts 20 jobs in that wave, every step of both joined jobs still runs (`ci/preflight.mjs
   --self-test`), and the wave's comment in `ci.yml` says 20.
3. **Game records' days pass through** (S11 A). *Today:* `PROXIC_MATCH_RECORD_DAYS` is read by the server
   (`ServerConfig.kt`) but no compose file passes it, so it is always 30. *After:* passed like the idle-room times,
   default 30; `.env.example` and `UNRAID_INSTALL.md` say it works. *Gate:* the server started from the compose file with
   60 set: Admin shows "Game records kept 60 days"; unset, 30.
4. **No screen-reader code nobody needs** (12.20, owner's version; part 2). *Today:* screen-reader-only words, marks and
   hidden text (`aria-*`, `role`, visually hidden text) are spread over the game and the pages; Decision 109 counted 483
   used by nobody. *After:* all removed (owner, 2026-12-21, by prompt: "If we remove all of them wouldnt it make tests
   better at finding issues?" -- yes: a test that finds a button by a hidden name passes even when its picture is gone).
   Tests that found a control by a hidden name find it by what a player sees instead: its words, its picture, or its
   hover note. Kept only where game code itself reads the attribute to work (say which, in the As-built note).
   Nothing on the screen changes. *Gate:* `ci/check-spoken.mjs`'s limit lowered to the new count; the whole vitest and
   browser suites pass (nothing still needed was taken).
   *Follow-up (Decision 127, Canvas 59, owner 2026-12-22, A):* a card drawn only as a picture (choice list, a whole
   stack card, the casting card, opening-hand cards, the pile viewer) carries the standard hover note with its name;
   tests find it by that note, never by card numbers.
5. **Real hidden-card tests** (12.23). *Today:* the game was broken on purpose (the other player's hand sent to every
   viewer, `ViewerSnapshot.java`; opponents' draws named in the log, `PlayLog.cardFor`; a seat's board, hand included, sent
   to watchers, `MatchHub.deliver`) and every test passed (C-01, C-02, C-03; also C-04 and C-19). *After:* a test for each
   on a real game: Bob's snapshot carries none of Alice's hand; Alice's and the public log lines carry no name or id of
   Bob's draw; a spectator receives nothing of a seat's hand; a room is spectatable only once its game runs; the browser
   checks read the whole visible page. *Gate:* each new test fails with its mutation put back (TEST-004), both seats
   (HID-003).
6. **Always-pass tests rewritten or deleted** (12.24). *Today:* tests check classes or words the game never draws, inputs
   that make the claim true, or the source text (C-05 to C-14, C-20 to C-29, C-33, C-35 to C-37). *After:* each checks
   what is on screen, or is deleted where nothing real is left; names say what they check. *Gate:* for each rewritten
   test, the finding's mutation makes it fail.
7. **No clock, no 5-minute wait** (12.25). *Today:* stopwatch windows (`DecisionGateHoldTest`, `LostWorkerFrames0236Test`)
   and steps that return false and wait out the 300 s deadline (`groups-driver.ts` `playLive`, game-kit `stepOf`,
   `match-battlefield-steady`) (C-17, C-18, C-31, C-32, C-38). *After:* a fake clock or an awaited event; a failing step
   ends the game at once with its reason. *Gate:* a planted miss in each fails in seconds, naming the reason.
8. **`boardCards` counts the battlefield only** (12.26). *Today:* `match-helpers.ts` `boardCards` keeps the opponent's
   hand (C-15, C-16). *After:* any hand left out, as `tableCards` does. *Gate:* on a real board, "opponent" returns no hand
   card; `match-card-name`'s Mountain pick reads the battlefield.
9. **A page notices a newer server** (12.27). *Today:* the game and Lobby connections never read `protocolVersion`;
   `protocol.ts` `parseEnvelope` runs only in tests (D1). *After:* both connections check it; on a mismatch the page shows
   the update notice players already see, asking for a reload. *Gate:* a browser test sends a frame with the next version:
   the update notice shows and nothing in the frame is acted on.
10. **One Lobby connection** (12.28). *Today:* `connectLobby` lacks the game's guards: coming Back can open a second hidden
    connection (D2). *After:* the three guards `connectMatch` has (clear the waiting retry on Back; an old socket's drop and
    messages are ignored). *Gate:* leave the Lobby while a retry waits and come Back: the server sees one Lobby connection.
11. **Leftovers tidied** (12.29). Unused looks (D16: `.gs-leaving`, `.gs-win-tile-num`, `.pa-title`, `.pa-page-sub`,
    `.pa-offline-toggle`), functions only tests call (D15: the dead features with their tests; true test hooks marked),
    `COMBAT_KINDS` (D7), the one export nobody uses (D18 `REPORT_HAND_GAP`), the colour table written five times made one
    (D8), stray timers (D6). Deck Depot's signed-out check is spec 0259 item 5. Nothing a player sees changes. *Gate:*
    `tsc`, eslint and the suites pass; a grep finds each removed name nowhere.

**Not in this spec** (deep dive 5, not on the canvas): D3, D5, D9-D14, D19-D21 and the C-34 attribute reads, which stay
for Phase 14's code review (Phase 15 since Decision 136).

## AGENTS rules and documents to change, in the same change as the code

- **TEST-014:** "Add no new screen reader words…" becomes "Add no screen reader words, marks or announcements, and remove
  all that exist (Decision 125); tests find controls by what a player sees.
- **UI-017:** "The control keeps its `aria-label`" is removed; the hover note is what names a picture-only control (item 4).
- **UI-016:** its gate's mention of a hand-written `role` stays as is unless item 4 removes the shell's own.
- `BATTLEFIELD_RENDERING.md` and the AGENTS document map's line for it: PixiJS a written contingency, no longer installed.
- `SOFTWARE_INDEX.md` (ENV-005): the PixiJS row goes; `check-software-index.py` passes.

## As-built note (part 1, branch p0260)

Part 1 is every item but item 4 (screen reader code) and the part of item 11 in files specs 0258 and 0259 are changing;
those are part 2, after 0258 and 0259 merge.

1. **PixiJS removed.** `boardCheck.ts`, `renderer.ts` (and its test), `pixi-unsafe-eval.d.ts`, Admin's Board drawing row,
   the `pixi.js` dependency and the 11 packages only it brought (package-lock), the CSP's `worker-src 'self' blob:`
   (`img-src blob:` stays: `/dev/bench` makes its pictures with `URL.createObjectURL`), the touch map's entries, the
   software index row; README, UNRAID_INSTALL, `BATTLEFIELD_RENDERING.md` §1 and §8 and the AGENTS map line say it is a
   written contingency, not installed. The built page: 6,864,887 to 6,310,198 bytes, 393 to 374 files. Admin's two
   now-unused looks (`.pa-admin-check-note`, `.pa-admin-board-host`, app.css) are part 2.
2. **CI wave 21 to 20.** By 12 green runs' times, the two shortest jobs of the wave were Browser tests (other 2/2, 507 s
   on average) and Server tests (2/2, 600 s). They share one machine: "Browser tests (other 2/2) and server tests
   (2/2)" runs the browser half, then server parts 2 and 3 with their skip check. Server tests (1/2) keeps part 1.
   `ci/preflight.mjs --self-test` counts the wave (20) and that each server part runs once, with its skip check.
3. **Game records' days** reach the server through `docker-compose.yml` (`PROXIC_MATCH_RECORD_DAYS`, default 30) and
   `.env.example`; Admin shows the days set.
5. **Hidden-card tests**, each failing with its leak put back: `HiddenCards0260Test` (worker, both seats: no other hand in
   a board; a draw named to the drawer only, in the log each seat and the spectators are sent); `BoardDeltaTest` (a seat's
   board never reaches a spectator); `SpectatingTest` (watchable only once the game runs past the opening hands with its
   worker alive; `spectatableRoom`'s rule is now `spectatable(games, roomId, alive)`). Browser checks: `seenText`
   (match-helpers) reads every visible word on a page; match-face-down and game-choices S9 read the whole page but the
   player's own cards (the deck is shared); match-watching checks the spectator's hands are the card back's picture with
   no words; match-private-attack checks the guest's Elves does not step forward until the attack is sent. The image build
   runs the worker tests, so a leak in `ViewerSnapshot` stops the image being built at all.
6. **Always-pass tests.** C-05 to C-12, C-20 to C-29, C-33, C-35 to C-37 rewritten or deleted (commit "item 6"). Deleted
   source-text tests whose claim another check measures: `repaintLayers.test.ts` (`tools/measure/repaint.spec.ts`),
   fixes0216 F2 (`ci/check-stack-fades.mjs`), hall0149's app.css block (`e2e/lobby.spec.ts`, spec 0149). Not measured
   anywhere: the target pointer's look (fixes0190 F-0190-E) and the game screen's scale on large screens (fixes0212).
   C-13: the take-back reads the Bears' place on the guest's screen. C-14: the hand is sampled until "Playing for".
7. **No clock.** `DecisionGate` reads its wait's time from a clock it is given (the machine's by default); its tests give
   their own. `LostWorkerFrames0236Test` awaits the last readable frame's event. A groups step may return why it failed and
   the game ends at once with it (`groups-driver.ts`); `stepOf` gives up in a second; match-battlefield-steady fails with
   its reason when Change split, the Goblin's ring or the countdown ring is missing.
   C-38: the three whole-catalog renders, layers' check-layers run and pauseScreen F-0120-H get a 30 s bound (each took
   over the 5 s default while both vitest halves ran), routes'
   15 s wait sits in a 20 s test, and early's 50 ms sleep is one tick.
8. **`boardCards`** leaves out either seat's hand; the card-name Mountain is a battlefield card.
9. **A newer server.** `protocol.ts` `otherProtocol` (the envelope parser only tests used is gone): the game and Lobby
   connections act on no frame of another protocol version, and the page shows its "Proxic Arena has been updated" notice
   with Reload (`updateReload.ts` `serverIsNewer`; `shell/PageNotices.tsx`, in a game too, since it cannot go on).
10. **One Lobby connection.** `connectLobby` has `connectMatch`'s guards: Back clears a waiting retry and opens nothing
    while a socket is opening or open; an older socket's close and messages are ignored.
11. **Leftovers (part 1).** Only what sat in part 1's files: the envelope parser and the drawing engine. Everything else
    of D6, D7, D8, D15, D16 and D18 is part 2.

## As-built note (part 2, branch p0260b)

4. **No screen reader code at all.** Every `aria-*` and every `role` in `frontend/src` (tests aside) is gone, and so is
   every visually hidden text: `.pa-visually-hidden` (its rule in app.css and all its elements: input labels, "Checking
   your session…", the room's seat count, the game's status line, the hidden question headings, the result sentence
   `#gs-over-text`, the dice, ability, stack and "only you were told" words, "X is playing this turn"), `.gs-win-option-card`
   (the card name hidden in a choice), ManaText's hidden mana letters and the `YourMoveSaid` element. Every descriptive
   `alt` is `alt=""` (an empty alt still keeps the browser's broken-picture box away). Code that only made those words
   went with them: `manaWords`, `manaTextWords`, `pipWords`, `payWords`, `fanWords`, `formWords`, `moveWords`, `winsTo`,
   `colorWords`, `resolveWords`' `aria`, the table card's `label`, the `label`/`alert`/`labelledBy`/`describedBy`/`modal`
   props of the window shell, Bubble and Tray, and the `label`/`alt`/`says`/`inputLabel`/`id` props that fed a name;
   `useId`s and `id`s that only served `aria-labelledby` (ids a test or a `<label htmlFor>` reads are kept).
   **Kept attributes: none.** What game code read is now a class or a data attribute: the pressed/selected/open looks
   (`ct-on`, `gs-cw-tab-on`, `gs-log-filter-on`, `gs-icon-button-on`, `gs-win-tile-pressed`, `gs-win-chip-on`,
   `pa-icon-choice-on`, `pa-zoom-turn-on`, `pa-chat-tool-on`, `pa-admin-tab-on`, `pa-choice-on`); the focus ring's and
   RevealTray's "inside a window" (`data-window`, written by the window shell, the report window and the emoji panel);
   arrow keys (`arrowKeys.ts` moves between the box's enabled buttons); the report log's name for a click (its words,
   then its hover note, then its title). Two picture-only buttons that had only an `aria-label` now have a hover note
   like their neighbours: the countdown's pause circle ("Pause") and the chat's emoji button ("Emoji").
   *Gate:* `ci/check-spoken.mjs` is a zero check (any piece fails; self-tested, and a planted `aria-label` fails it);
   `check-notes` no longer counts an `aria-label` as naming a button; `check-windows`' ALLOW list is empty.
   Screenshots at 1920x1080 before and after (`local/notes/phase-12/shots-0260/part2-*`): sign-in and both boards
   identical; Lobby, Account, Hall, Deck Depot, Admin differ only by relative times and live numbers (and a 1-level colour
   rounding from item 3); the catalog by 1 px text offsets and by item 3's longer colour list.
11. **Leftovers (part 2):** dead looks (`.gs-leaving`, `.gs-win-tile-num`, `.pa-title`, `.pa-page-sub`,
    `.pa-offline-toggle`, `.pa-admin-check-note`, `.pa-admin-board-host`, `--lh-28px`), D7 `DECLARE_KINDS`, D18, D8 one
    colour table in `words.ts`, D6 timers stopped on unmount (OpeningGhost, breathMotion `stopBobTimers`, Account's
    sign-out), D15 dead features deleted (`usualSplit`, `usualDivide`, `useShownLife`, `isCoinCall`, `withSymbols`,
    `printedPt`).

## As-built note (part 2c, branch p0260c)

4. **Follow-up, Decision 127: a picture-only card names itself in a hover note.** The standard note (`noteAttrs`, UI-017)
   with the card's name, shown only while pointed at, on: a choice list's card (`BigCard` in the window family, so also
   a target's tile, a "looking at" tile and the crank tile), a whole card on the stack, an opening-hand card drawn as its
   picture, the pile viewer's cards (not a face-down one you may not see), and a stack card while you pay for its ability.
   No note where the name is already written beside the picture (`BigCard named`: the card trays, the pile tiles, the
   earlier-row and picked tiles, the reveal and trigger windows), nor where the card already has its own note.
   **Not done: the card being cast.** It is see-through to the pointer by design (spec 0068: what is under it can be
   clicked), so a note there could never show; settled in Decision 127's "As built". Tests that need its name use the
   card the player chose to cast; under Mindslaver they read the gold chain on the controlled player's plate (spec
   0102). *Proof:* `fixes0260notes.test.tsx` (F-0260-N), on the real game screen: pointing at each of
   those cards shows its name, and a trigger tile with its name written beside it gets no note; 4 of its 5 cases fail
   with the change taken out.
   The game tests read these notes as a player reads the picture: `wordsOf` puts a card's note name before a choice's
   words, `cardNameOf` reads it, and `stackCard` finds a stack card by its name bar or its note. Built pictures are named
   by their hash only, so `wordsOf` now tells a mana symbol by its picture's bytes against `src/assets/mana`.
   The Admin Manage menu's buttons wear their own class (`pa-admin-menu-item`), so `oneStyle0132.test.ts` no longer
   excuses a button without one.
3. **(page colours, follow-up) The colour list is a style sheet.** Measured on the built page (stack B, Chrome 1920x1080):
   with the page's script held back, the first paint was the browser's dark grey (`--pa-bg` and every `--c-*` empty,
   body background transparent), because the colours were written by script at start-up. Now `colours.css` holds every
   `--c-*` and `--c-*-rgb`, written from colours.ts by `node ci/check-colours.mjs --write-css` and read by `styles.css`
   (`ensureColourStyles` and the script-written block are gone). Measured again: with the script held back the body is
   `rgb(13, 16, 20)` and `--pa-bg` is `#0a0d11` before any script runs, the same as after. *Gate:* check-colours fails a
   stale or missing `colours.css` (self-tested).


*(2026-12-22, a documentation check: "item 3" in parts 2 and 2c above ("a 1-level colour rounding from item 3", "item
3's longer colour list", "(page colours, follow-up)") and in commit fb42b046 (branch p0260b) is the page sheets' colours
and spacing -- spec 0259 item 2's leftover, built in this spec's part 2 once spec 0258 had merged -- not this spec's item
3, the game records' days. Commit fb42b046: 385 page colours named from colours.ts (187 new palette names at their exact
values), 869 px spacings named `var(--space-N)` (`pageSpacingFaults`), `ci/page-looks.json` no longer counting colours or
spacing; every declaration resolved to the same value before and after. The checks' comments (`check-colours.mjs`,
`check-look-tokens.mjs`) and AGENTS UI-009, UI-010 and UI-015, which said "spec 0260 (Decision 125) item 3", now say
spec 0260 part 2, spec 0259 item 2's leftover.)*
