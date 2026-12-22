# 0262 — Deep dive 6: buttons, icon sizes, the close-up, "This turn", and the tidy-up

**Status:** **Approved by the owner 2026-12-22 (Decision 128, by prompt on Canvas 60).** Building.

The drawing is the target: `local/notes/phase-12/canvases/canvas-60-tidy-up-6/` (index.html, ANSWERS.md). The
findings, with file and line, proof and smallest fix: `local/notes/phase-12/deep-dive-6/` (A-keyboard-and-tests.md,
B-standards.md, C-code.md, D-live.md). Item numbers below name those findings.

## What a player sees change

1. **Six buttons join the button set** (S1 A; B-02). Filter chips (`.gs-win-chip-btn`, cards and dice): "on" is the
   pile tabs' soft tint (`.gs-ztray-tab-on`), never solid gold. The gear (`.gs-icon-button`), the dial's − and +
   (`.gs-dial-step`) and the chat's head buttons (`.gs-cw-ib`): the outlined second-button look, round ones stay round.
   "Jump to latest" (`.gs-log-jump`): a small outlined button. `.gs-opening-button` onto `gs-win-btn-main`.
2. **One small-icon scale** (S2 A; B-12): icons outside UI-008 at 16, 20, 24, 28 or 40 px, each to the nearest step; a
   check (in the spirit of `avatarSizes.test.ts`) fails on any other. UI-008's gate finds faces by what draws them
   (`<Avatar>`, `<DeckIcon>`), not by class name.
3. **The close-up without a picture** (S3 A; D-04): the card's name and type on the block, only when the picture fails.
4. **"This turn" from turn 1** (S4 A; D-04): not shown while opening hands are chosen; it appears in its place.

S5 (A): mana-only choices stay as they are.

## What changes nothing a player sees (S6 A)

5. **Keyboard:** A-01 (Tab reaches attachment tabs and "Change split"), A-02 and A-03 (a picture-only card's note
   shows on Tab focus; no note that can never show), C-01 (Tab state from `keys.ts` `useFocusBy`).
6. **Notes UI-017 requires:** A-04 / B-01 ("Close" on the four × buttons), D-01 (the in-game report button's note, its
   check-notes allowance dropped), A-10 / B-03 (page titles on the close-up arrows and close, the phone menu, the
   Library fold).
7. **Tests:** A-07 (tests read the shown note window, not the attribute), A-06 / A-09 (arrow keys in Chat & Log and
   the pile tabs; the Tab order, in vitest), A-05 (check-notes: a picture component is not words; a spread is a note
   only when it is one), A-08 if still owed, A-12 (remnants).
8. **Code:** C-03 (Board.tsx `useMemo` dependencies; CI lint fails on warnings), C-02 / C-04 / B-04 / B-05 / B-06
   (unused colour names removed, near twins within CIE76 3 merged, the pages' gold on `mainTop`/`mainBottom`/
   `mainEdge`, one shared reader of the colour list and its CSS names, page `.tsx` checked for raw hex), C-05 onward
   (dead rules, duplicate helpers, the repeated stack-card test), C-09 (the mana helper throws on an unknown picture),
   B-07 (counts in English), B-09 (Admin's game length), B-10.
9. **Documents:** B-11, PHASE_12_APPROVED_STANDARDS brought up to date (Decisions 125-128).

The long stack keeps "8 more" (Canvas 56).

## Proof

Each item with a test that fails before it (TEST-004), on what a player sees. Before and after screenshots at
1920x1080 of the six buttons, an icon row, the close-up without a picture and a plate during opening hands.
