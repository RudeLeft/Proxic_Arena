# 0191 — The report window: wider, reading-size words, cards centred, no ×

**Status:** **Approved by the owner 2026-12-11 (by prompt, Canvas 19: "I agree with option B. Also
can we get rid of the X's")**, Phase 12 Decision 63. **Released in 1.99.0.**
**Follows:** spec 0172 (the report column, Decision 30), spec 0088 (reports gather and fold).
**Canvas:** Canvas 19, option B (`local/notes/phase-12/canvases/canvas-19-report-window.html`).

## What the player sees (plain English)

- **A wider report window.** The column of reports at the top left of the table is 440 px wide on
  a 1920 x 1080 screen (was 340), and grows or shrinks with the screen as before.
- **Easier words.** Every report sentence, in the open report and in the folded lines under it, is
  in the same 16 px reading text as the plaque under the stack and the other windows (it was 14 px
  bold in the card font). The small gold "WHO · CARD" line above each sentence is unchanged.
- **No small picture on a folded line.** The folded lines show the player's picture, WHO · CARD and
  the sentence; the little card picture at the right is gone.
- **Cards centred.** The cards in a report sit in the middle of the window; more than fit on a line
  wrap to the next, each line centred.
- **No ×.** No report has its own ×. CLOSE closes the column, as before (the owner: "the close
  button allows you to close these we dont need two ways"). CLOSE is a normal button, reached with
  Tab and pressed with Enter or Space. Esc did not close the column before and does not now.
- **Unchanged:** PEEK (and holding Space), the "N earlier · in the play log" link, folding, at most
  three reports, the timing, pointing at a picture to see it big, clicking a picture to find the
  card on the table, the replay medallion.

## Calls I made

- The column's cap of 40% of the play area stays: at 1920 x 1080 the play area is about 1638 px
  wide, so the cap is about 655 px and 440 fits with room to spare.
- A folded line still ends in "…" when its sentence is longer than one line: folding is what a
  folded line is (spec 0088). Click it to read it whole.
- With no ×, the page no longer keeps a list of reports closed one by one (`closedOne`); CLOSE
  closes every report in the column, as it always did.

## How it is built

- `frontend/src/battlefield/reports.ts`: `COLUMN_W` 440; `openReports(action, closedUpTo)` (the
  one-by-one closed set removed).
- `frontend/src/battlefield/RevealTray.tsx`: `CloseOne`, `onCloseOne` and the folded line's picture
  removed.
- `frontend/src/battlefield/GameScreen.tsx`: `closeOneReport` and its state removed.
- `frontend/src/battlefield/game.css`: `.gs-report-row-said` and `.gs-report-column .gs-reveal-said`
  in `--pa-text` at `--pa-size-base`, weight 400; `.gs-report-column .gs-reveal-cards` centred;
  `.gs-report-x`, `.gs-report-row-pic` and the room kept for the × removed.
- `frontend/src/battlefield/DevBenchPage.tsx`: `&reportCards=N` on the reports scene gives the
  newest report N cards, to look at and measure the wrapping (dev page only, not the timed scene).

## Checks

- `fixes0191.test.tsx` F-0191-A..D: 440 at 1920 x 1080 and scaling (2560 x 1440, 1920 x 947); no
  ×, one button per folded line, one CLOSE; no picture on a folded line; the two sentence rules in
  the text font at 16 px, not bold; the WHO · CARD line unchanged; the cards centred and wrapping.
  Mutation checks, each caught: 340 wide, a 20% cap, a × put back on a row, the row picture put
  back, the card font on the open sentence, 14 px bold on the folded line, the centring removed,
  the × room put back.
- `fixes0088.test.tsx` (the column's width; no report closes alone, CLOSE closes the column).
- `e2e/report-window.spec.ts` F-0191-E (/dev/bench, 1920 x 1080): 440 wide, no ×, no corner
  picture, 16 px Segoe UI at 400 and the 12 px display-font WHO line, no word cut off, the cards
  centred within 2 px with one card and with six (two lines).
- `e2e/match-reports-comfort.spec.ts` (a real game): the column 440 wide, right of the GAME CHAT
  tab, no ×, no corner picture; what it covers on the table logged.
- Shots in `local/notes/phase-12/shots/0191/`.

## As built / open

Recorded at Gate 9, 2026-12-12 (read from the code; no new game run).

*(2026-12-21, a documentation check: both points are settled. The tag no longer wraps (d14853a6, released in 1.100.0). The column over a choosable land is kept: Decision 63, and Decision 86 F-C ("It can stay the way it is"). Since then the GAME CHAT side tab has become the "Chat & Log" button beside List choices (spec 0256), and the plaque named above is gone (spec 0256).)*

- **The "→ battlefield" tag wraps under a report card (a plain bug, open).** Each card in a report
  is an 84 px column (`.gs-report-column .gs-reveal-card`, `game.css`), and its destination tag
  (`RevealTray.tsx` `destination`, `.gs-reveal-to`: `white-space: normal`, `max-width: 112px`) is
  held to that 84 px, so "→ battlefield" breaks onto two lines under the picture (and the longer
  "→ shuffled into library" onto more). The 112 px cap was written for the tag before the cards were
  84 px. One fix to show the owner (Decision 4), not yet built.
- **The column over a choosable land (open, for the owner).** The owner kept 440 px knowing it
  covers the left half of the other player's first land at 1920 x 1080 (Decision 63). What the code
  does when that land is a legal target or a choice:
  - Nothing moves the column aside. `GameScreen.tsx` draws the column whenever a report is open
    (`reveal && !catching && ...`), with no test of the question, and `RevealTray` places it at a
    fixed spot (`COLUMN_LEFT`, `COLUMN_TOP`, `COLUMN_W`). The pointing rule (UI-012,
    `pointing.ts`) places the pointing windows clear of choosable cards; the report column is not
    one of them.
  - The column takes the pointer on its whole box (`.gs-reveal`: `pointer-events: auto`, at
    `--layer-reports`, above the cards), so **the covered half of the land can't be clicked**; a
    click there lands on the report.
  - The land can still be chosen: by its uncovered right half (it glows gold there), after CLOSE
    (Tab and Enter work too), or while PEEK is held (the button, or holding Space when Space has nothing else to do,
    Standard 1 item 7: `.gs-win-peek` has `pointer-events: none`). Choices that also list the land in a window are unaffected.
  - No test or dev scene covers it: `fixes0191.test.tsx`, `e2e/report-window.spec.ts` (/dev/bench)
    and `e2e/match-reports-comfort.spec.ts` measure the column and log what it covers, but none has
    a choosable card under it.
  - Standard 1 item 6 says a required decision is never covered below the close-ups except by a
    game-state window. Whether a choosable card half under the report column counts as covered is
    the owner's call (keep, or have the column step aside or fade while a card under it can be
    chosen: a canvas first).
