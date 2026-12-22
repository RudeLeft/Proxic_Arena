# 0238 — Game screen defects found at Gate 9

**Status:** **Approved by the owner 2026-12-18 (in chat; Phase 12 Decision 103, "Fix all of the
issue found for gate 9 provide a canvas if needed").** **Built (on main), released in 1.111.0.**
**Follows:** the third deep dive's game part (`local/notes/phase-12/deep-dive-3/B-game.md` findings
2, 3, 5, 6, 7, 11, 12 and 14, and `G-game-code.md` G23, on the owner's PC); spec 0170 (one key, one
owner), 0216 (no stack card fades), 0222 (Tab stays in the window), 0231 (one window shell), 0235
(one look list). Findings 1, 4, 8 and 9 change a look and wait for Canvas 44.

## What the player sees

- **Reduced motion on:** nothing on the game screen moves. What glided, turned, grew, shook or
  looped is at its end at once; what is held for reading (a revealed card, a countdown) is held as
  long as before.
- **Reduced motion off:** nothing differs, pixel for pixel (As built).
- **Keyboard:** opening a window puts the keyboard in it; closing it gives the keyboard back to
  the card or button that had it. Typing in the chat or a search field is never interrupted.
  Escape, Enter and Space do what they did.
- **Screen readers:** a pause is said once, not again every second; the "Catching up" button is a
  button.
- **Words:** while the other player chooses to play or draw first, the button reads "Making a
  choice", not "Choosing their opening hand". A die reads "an 8-sided die" (also 11 and 18).

## What changed behind the scenes

### 1. Reduced motion (finding 2, 14, G23)

One helper, `frontend/src/battlefield/reducedMotion.ts`; the copies in ten files are gone. Guards or
`@media (prefers-reduced-motion: reduce)` rules added for: Switch sides, the stack's slide, the
companion's glow, the paused button's and card's shake, the life and attack seals, the report's
number, the pile viewer's card, the menu switch, the catch-up bar, the Curse tab's glow, the paid
mana pip and the wrong-click note. Found beyond the list and fixed: your own casting card's rise, its
journey to the stack, and the spell gone before it was shown.

### 2. The keyboard (finding 5)

`useHoldsFocus` (`focusHold.ts`), which `WindowShell` already calls, now focuses the **window
itself**, not its first button: a focused button would keep its own Enter and Space, which belong to
the gold button and Peek (`keys.ts`). It leaves someone typing, or in the chat, alone. On closing it
gives the keyboard back to what had it, through a chain of windows if need be; a window closed by a
click in it leaves the keyboard on nothing, as before, so Space can't press an old button. The window
draws no focus ring; the first Tab shows it on a button.

### 3. The waiting words (finding 7)

The server says "Making a choice" for `chooseStartingPlayer` (`AskingWords.kt`), an approved
sentence; `stops.ts` says "Choosing their opening hand" only when the server names nothing else. The
word list has nothing more exact ("Choosing who goes first" would be a new sentence, for the owner).
*(2026-12-21, a documentation check: the owner chose "Choosing who goes first" (Decision 107 S10);
spec 0245 put it in `AskingWords.kt`.)*

### 4. The checks (findings 3, 11, 12)

| Check | Now also reads |
|---|---|
| `check-motion` (new, UI-018) | every moving rule in the battlefield's sheets and every `.animate()` in its code |
| `check-stack-fades` | a dim by its name, in %, in `calc()`, as `filter: opacity()`, in a style or any `.animate()` |
| `check-layers` | a layer chosen, kept in a constant, set by `setProperty`, or on the next line |
| `check-colours` | `oklch()`, `hwb()`, `lab()`, `lch()`, `color()`; every shared piece |
| `check-look-tokens` | an opacity in % |
| `check-notes` | `createElement`, a props object kept in a name, sub-folders, a button that says nothing |
| `check-words` | every shared piece: the chat, the Belt mark, the report window, the dates |
| `check-windows` | a role kept in a constant or chosen, `<dialog>`, a window built by hand, shared pieces |
| `check-sigils` | a gold under another name, a sigil shrunk by `scale`, a state word in any letters, rules text in any file |

`ci/game-scope.mjs` works out the shared pieces (the `.tsx` outside `battlefield/` that its code
imports) and the page sheets' rules for them. The values those rules already wrote by hand (2
layers, 33 colours, 67 looks) are counted in `ci/page-looks.json`: a new one fails, and the counts
only shrink. The eight older checks read the code through TypeScript now, so CI runs them after
`npm ci`.

**Still not caught:** a colour name used for another meaning; a place, a shift, letter spacing or an
outline offset typed in px; a movement that ignores the table's pace.

## Rules and boundaries

- Presentation only. No question, answer, option or order reaches the engine differently, and with
  reduced motion nobody may answer sooner than before.
- Not touched: `.gs-popout` and `.gs-roll` (spec 0239), `triggers.ts` (spec 0236).

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0238-A | the casting card with motion on and off; a reveal held as long | `fixes0238.test.tsx`; `node ci/check-motion.mjs` |
| F-0238-B | on the developer board (three scenes, ten changes each) and the whole catalog, nothing moves with reduced motion; with it off they do | `frontend/e2e/reduced-motion.spec.ts` |
| F-0238-C | the keyboard in and back: one window, a chain, a close-up over a window, typing, the chat, a click | `fixes0238.test.tsx`; a real game |
| F-0238-D | the pause's clock is out of the live text | `fixes0238.test.tsx`; a real game |
| F-0238-E | the waiting words | `fixes0238.test.tsx`, `AskingWordsTest.kt`; a real game |
| F-0238-F | a die's article | `fixes0238.test.tsx` |
| Checks | each self-tested; the deep dive's planted faults run before and after | CI's checks job |

## As built (2026-12-18)

**Checks:** `tsc`, `eslint`, `prettier`, the full `vitest` (247 files, 3,150 tests), `AskingWordsTest`,
every `ci/check-*.mjs` with its self-test, `check-wording --source`, `check-doc-refs`,
`check-rules-fidelity`.

Proved on stack E and two local page servers, one of the tree before (9e7fb555), one of this one;
pictures and the game's script are in `local/notes/phase-12/shots/0238/` (the owner's PC).

- **Motion on, before and after:** the catalog (10 families) and the 23 `/dev/board` pages, at rest
  and paused at five moments: **198 of 198 pictures identical**; every element's computed styles and
  the 34 `.animate()` calls equal on every page but one. On that page (`script=combat&change=3`) the
  styles and two running animations differed at the moment read; loaded six more times on each side
  it settled at the same 14 animations every time, so it is put down to when it was read.
- **Reduced motion:** `e2e/reduced-motion.spec.ts` passes: the one thing that still runs is the
  button's countdown ring, a clock. The same pages with motion on do move.
- **A real game** (two players, two spectators; one player and one spectator with reduced motion):
  nothing moved on the reduced pages through 22 turns, Switch sides and the end (the plates' border
  colour changes, which is a light); the other player read "Pat's move / Making a choice"; the
  graveyard opened by Enter took the keyboard and Escape gave it back to the tile; a pause window
  opening mid-sentence left the typing whole ("good luck, have fun"); in 5 seconds the pause was said
  once. 0 resyncs, 0 mismatches.
- **After that game:** its pictures showed Switch sides still waiting 350 ms for a fade reduced
  motion doesn't draw. It now turns at once (`spectatorWords.test.tsx`, F-0238-A); this last change is
  proved by that test, not by a second game.
- **Planted faults:** of the deep dive's 51 plants the checks caught 10 before. With four more added
  (motion, and a dim in a style), 46 of 55 are caught now. Of the nine left, six are the gaps under
  "Still not caught", one is a movement that ignores reduced motion, planted for `check-look-tokens`
  and now `check-motion`'s to catch, and two are no fault (a piece no game file draws; a dim that
  `check-stack-fades` catches).

## For the owner

Found by the wider checks, left alone because the player would see a change: the report window's
curly apostrophes, its middle dot and "pick from this game" (`ReportDialog.tsx`), and the browser
tooltip on the pages' report coin.

*(2026-12-21, a documentation check: spec 0244 (Decision 109) took the report window's curly
apostrophes and "pick from this game" out of `ReportDialog.tsx`; Decision 111 gave its facts commas
for the middle dot; the pages' report coin keeps its browser tooltip, an allowed place in
`ci/check-notes.mjs`.)*

*(2026-12-22, a documentation check: the pause said to a screen reader went with every other screen-reader piece in spec 0260 item 4 (Decision 125, AGENTS TEST-014); nothing on the screen changed.)*
