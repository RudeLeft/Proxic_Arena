# 0262 — Deep dive 6: buttons, icon sizes, the close-up, "This turn", and the tidy-up

**Status:** **Approved by the owner 2026-12-22 (Decision 128, by prompt on Canvas 60).** Built, released in 1.119.0 (2026-12-22).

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

## As-built note (branch p0262)

- **S1, the six buttons:** all six are `WindowButton`s now. "On" is one soft tint, `gs-btn-on` (the pile tabs, the
  filter chips, the gear while its menu is open; was `.gs-ztray-tab-on`, `.gs-win-chip-on`, `.gs-icon-button-on`). The
  gear, the dial's − and +, the chat's five head buttons and "Jump to latest" use the outlined button, and the round ones
  stay round. The opening-hand buttons are `look="main"`/`"plain"` with no rules of their own, so an unavailable one
  takes the standard unavailable look (was 60% faded gold). F-0262-B.
- **S2, one small-icon scale:** each icon moved to the nearest of 16/20/24/28/40 px, ties going up (for example 17 → 16,
  18 → 20, 22 → 24, 27 and 29 → 28, 34 → 40). The plate's mark row went from 29 to 28 px. The act coin's picture stays at
  34 px: it is sized by its 46 px ring (Decision 122), not an icon. F-0262-I (CSS and code) fails any icon of 40 px or
  less that is off the scale; mana symbols are words and are left out. UI-008's test now also finds faces by what draws
  them (`<Avatar>`, `<DeckIcon>`).
- **S3, the close-up without a picture:** `SharpCard` reports a picture that does not load (`onFailed`), and then the
  close-up shows the card's name and type on the block (fixes0220). Seen live with every picture refused:
  "Forest / Basic Land - Forest" (`local/notes/phase-12/shots-0262/after-nopic/nopic-guest-closeup.png`). The hand's big
  preview already wrote the name and type when its picture failed. The deep dive's blank block was the test deck's own
  plain-colour picture, which loads and is shown as it is.
- **S4, "This turn":** hidden and unclickable while the turn number is 0, and it appears in its place from turn 1
  (fixes0103screen; seen live in `after/` and `after-nopic/`).
- **S5:** nothing built.
- **S6:**
  - Tab now reaches the attachment tabs and "Change split", which sit between their card and the next (`stopsOf`,
    F-0262-K).
  - Picture-only cards and tiles in windows carry their name note on the button, so Tab shows it too (`cardNote`). The
    ability being paid for has no note.
  - The four × buttons say "Close". The game's report coin uses the note.
  - Pages got their titles (the close-up arrows and close, the phone menu, the Library fold).
  - check-notes now treats picture components as no words, only counts a spread when it is a note, and scans page buttons.
    The Account page's avatar choices are allowed with no words, as the owner chose (Canvas 61 Q5 B).
  - Tests read the note that is shown (`noteOf`, `cardNameOf`).
  - New arrow-key tests (F-0262-A6).
  - The colour list: 48 unused names removed, 110 near twins merged (CIE76 under 3), the pages' gold on the main button's
    names, and one reader for every check.
  - Lint fails on any warning.
  - Counts are written in English (F-0262-C). Admin's game length uses the game's time words ("1 hour 5 min").
  - Dead code removed: `tileLabel`, four local-only exports, the SVGs' `focusable`, and eight copies of the "drawn whole"
    test (now `drawnWhole`). One `NETWORK_FAILURE`.
- **A-08:** no change needed. In Firefox (keep step, real mouse) the greyed-out hand card shows its name note ("Swamp",
  `shots-0262/a08-firefox-hover.png`).
- **B-11:** PHASE_12_APPROVED_STANDARDS.md is up to date for Decisions 125-128. The aria-label and Decision 127 lines were
  already right after the 2026-12-22 documentation check; the stack's "+N" sentence is replaced.
- **Not changed (owner's call):** the Deck Depot close-up keeps its own × drawing.
- **Tests run locally (lean testing brief, 2026-11-15):**
  - Every vitest file (2277 battlefield + 1156 others), tsc (app and e2e), and lint with no warnings.
  - Every `ci/check-*.mjs` with its self-test, and the ci.yml python checks.
  - In Chrome on stack B: the 64 e2e specs whose code, selectors or helpers 0262 touched, or that read hover notes
    (108 tests: 105 pass after the two fixes below, 2 skipped, and match-loyalty fails as before 0262).
  - A Firefox check of A-08, and the after-screenshots.
  - Two fixes from that run: lobby.spec's loss red follows the merged colour (`#e5594e` → `red56`), and `noteOf` waits up
    to 3 s for a control a closing panel still covers.
  - Admin spec in Edge: 13/13.
  - One known failure, not from 0262: match-loyalty ("the counter-type choice" never asked). It fails the same way
    twice on a stack built from 764b53d9 with that commit's helpers.
- **The full suite** (every browser, every machine) runs in GitHub's CI after the merge.
