# 0191 — The report window: wider, reading-size words, cards centred, no ×

**Status:** **Approved by the owner 2026-12-11 (by prompt, Canvas 19: "I agree with option B. Also
can we get rid of the X's")**, Phase 12 Decision 63. **Built (on main), not released.**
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
