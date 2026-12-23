# 0223 — The look tidied with nothing visible changing: one list of shadows, times and easing curves, each line icon written once

**Status:** **Approved by the owner 2026-12-17 (by prompt, Canvas 40 section 8, "B: tidy, nothing
visible"; Phase 12 Decision 95, S8 B).** **Built (on main), not released.** *(2026-12-18, a documentation check: released in 1.108.0.)*
**Follows:** the findings-closure re-check (`local/notes/phase-12/gate-9/findings-round-research.md`)
and Canvas 40 section 8 (`local/notes/phase-12/canvases/canvas-40-findings/c40-s8.png`); the Gate 2
look findings L-11, L-14, L-15 and L-16 (`docs/history/phases/phase-12/inventory/look.json`); Standard 2 (spec
0171: one colour list, `ci/check-colours.mjs`) and Standard 7 (`PHASE_12_APPROVED_STANDARDS.md`).

## Why

The look review counted near-duplicates Phase 12 never put to the owner (Canvas 40 section 8): the
battlefield's two style sheets wrote every shadow, time and easing curve by hand, rule by rule, so
the same glow was typed in several places and could drift apart, and a builder could not see which
values already existed. The owner chose **B**: tidy it for the builders with **nothing a player
sees changing** -- the three mana looks (printed symbols, flying balls, casting sparks) and the
painted zone tiles stay -- then a second analysis to make sure nothing was missed.

## What the player sees

Nothing. Every picture of `/dev/catalog` (all ten families, every entry) and of `/dev/board` (the
synthetic board, its changes, combat, Un-set zones, the ten named scenarios and the nine steps of
the combat script) is pixel-identical before and after, at rest and paused at two moments of every
running animation; every element's computed transition, animation, shadow and filter values are
the same (below).

## What changed behind the scenes

1. **One list** (`frontend/src/battlefield/look-tokens.css`, a `:root` block `@import`ed at the
   top of `battlefield.css` and `game.css`):
   - **Times** `--t-<ms>` (49): every time other than zero in the sheets, by its own number of
     milliseconds; `0.15s` and `150ms` are one name. A movement is still multiplied by the
     table's pace in its own rule (`calc(var(--t-260) * var(--pa-pace, 1))`), so spec 0106's
     pace and reduced motion work as before.
   - **Easing curves** `--ease-<name>` (15): every `cubic-bezier()` and `steps()`; the keywords
     (`ease`, `ease-out`, `linear` ...) are names already. `--ease-settle` is `motion.ts`'s
     `SETTLE_EASING`.
   - **Shadows** `--shadow-<rule>` (123 box shadows), `--text-shadow-<rule>` (9) and
     `--drop-<rule>` (23, for a filter list), each named after the first rule that used it; and
     spec 0171's `--gs-window-shadow`, moved here from `battlefield.css`.
2. **Merged:** a value written in several places is one name (no two names hold the same value).
   **Kept separate:** values that differ, however close (120, 140, 150 ms; a black drop at 65%,
   66.7% and 67%), stay separate names -- merging them would change a look or a motion, which
   needs a canvas (Canvas 40 option A, not chosen). They now sit side by side in one list, where
   a builder sees them.
3. **Not in the list:** a shadow that reads the element's own variables (the card's height
   `--card-h`, a pointer, merge or holder colour, a die's size: 33 values, 38 uses) stays in its
   rule -- a `:root` name is worked out at the root, where those variables do not exist, and
   would draw nothing.
4. **Icons:** the line icons drawn in several places are written once
   (`frontend/src/battlefield/iconPaths.ts`: the eye of Peek and the spectating chip, the poison
   drop of the poison badge and the fight's poison pill). The painted tiles, the mana pictures
   and the glyphs keep their looks (the owner: the painted tiles stay).
5. **The gate** (`ci/check-look-tokens.mjs`, CI's checks job, self-tested; AGENTS UI-015): a
   battlefield sheet that writes a shadow, a non-zero time or a curve itself fails, as does a name
   not in the list, two names with one value, a time not written `--t-<N>: <N>ms`, and a name no
   sheet uses. `ci/check-sigils.mjs` reads the sheets with the values put back
   (`withLookTokens`), so a gold glow behind a name on a sigil is still seen.
6. **Tests that read a sheet** read it through `frontend/src/battlefield/lookTokens.ts`
   `withLookTokens`, which puts each value back, so they still check the spec's numbers (260 ms,
   a 1.8 s breath, now written `1800ms`).

## Counts (before -> after)

Over `frontend/src/battlefield/battlefield.css` and `game.css` (comments, pictures and strings not
counted; `none` and the keywords not counted):

| | Before | After |
|---|---|---|
| Shadows (box, text, drop) | 188 values written in 231 places | 155 names used in 193 places, plus 33 card-size values in 38 places left in their rules |
| Times (not zero) | 49 values written in 150 places, two spellings | 49 names (`--t-*`) |
| Easing curves | 15 curves written in 27 places | 15 names (`--ease-*`) |
| Line icons drawn in several places | 2 paths written 6 times | 2 constants |

The Canvas 40 figures (82 shadows, 51 durations) counted single-line `box-shadow` values and
duration spellings; the counts here take every line of a value and count `0.15s` and `150ms` as
one.

## Rules and boundaries

- **Presentation only, and nothing drawn changes.** No choice, timing, cost, target, zone or
  hidden-information outcome; no server, worker or Forge change; no new colour (UI-010), layer
  (UI-009), word (UI-011) or motion (UI-013).
- **Phase 10 / Phase 11:** no duration or easing changes, so the "nothing jumps" pace table
  (`motion.test.ts` F-0106-A) and the stack rests are untouched; the sheets grow by one `:root`
  block.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0223-A | each sheet imports the list and every name it uses is in it; one value, one name; a time is its milliseconds; read with the values put back a sheet says what it said | `frontend/src/battlefield/fixes0223.test.ts` |
| F-0223-B | the eye and poison drop paths appear only in `iconPaths.ts`, used by exactly their four files | the same |
| Gate | `node ci/check-look-tokens.mjs --self-test` (19 planted faults) and over the repository; against the sheets as they were at 93699550 it reports 589 faults | CI's checks job |
| Round trip | the new sheets with every name replaced by its value equal the old sheets, normalised (whitespace, comments, `0.15s` = `150ms`) | `local/notes/phase-12/shots/0223/` (`roundtrip.txt`) |
| Pixels | `/dev/catalog?all=1` (10 families) and 23 `/dev/board` pages at 1920 x 1080: 99 pictures (at rest with animations finished, and every animation paused at 150 ms and 600 ms) identical before and after | the same (`diff.txt`) |
| Motion | every element's (and `::before` / `::after`'s) computed transition and animation property, duration, delay, timing function, iteration count, box shadow, text shadow and filter, and every running animation's duration, delay, easing, iterations and fill, equal before and after | the same |

## As built (2026-12-17)

- `look-tokens.css` (new), `battlefield.css` and `game.css` (every value replaced by its name, the
  `@import`, the window shadow's `:root` block moved), `lookTokens.ts` (new, for code that reads
  a sheet), `iconPaths.ts` (new) used by `GameScreen.tsx`, `GameWindow.tsx`, `Board.tsx` and
  `PoisonBadge.tsx`.
- `ci/check-look-tokens.mjs` (new) in `.github/workflows/ci.yml`'s checks job (and so in
  `ci/preflight.mjs`'s gate); `ci/check-sigils.mjs` reads sheets through it, with a self-test
  case that a gold shadow behind a name is caught.
- Tests reading sheet text through `withLookTokens`: `look.test.ts`, `fixes0090.test.tsx`,
  `fixes0092.test.tsx`, `fixes0095.test.tsx`, `fixes0100screen.test.tsx`,
  `fixes0106screen.test.tsx`, `fixes0189screen.test.tsx`, `fixes0216.test.tsx`; their numbers
  unchanged (two read `2800ms` / `1800ms` where the sheet said `2.8s` / `1.8s`).
- **Evidence method.** Stack D built from main (93699550), captured twice (the two runs identical:
  no noise in the pictures), rebuilt from this tree and captured again; a picture diff and a
  computed-style diff over all of it. The served sheet was checked to carry the names (171 uses on
  `/dev/board`, `--t-150` set on `:root`). The only computed differences in any run are three
  cards' `filter` brightness sampled mid-flight on combat-script step 5, which differ between the
  two "before" runs too; their animations' timings are equal.

## Not done

- **Paddings** (L-15's other half, 96 values) are not in this spec: the canvas and the decision
  named shadows and timings; left for the second analysis Decision 95 S8 asks for.
- **Close values are not merged** (the decision: nothing visible). Which of them should become one
  is a look question for a canvas.
- **Inline styles and Web Animations in code** (`Board.tsx` keyframe shadows, `copies.ts`,
  `alive.ts`, the TS motion constants) are computed per frame or per card and stay in code; the
  TS times were already one table (`motion.ts` `PACE`, `motion.test.ts`).
- `report.css` (the report dialog) and the pages outside the game are outside the battlefield's
  sheets and not in the list.

*(2026-12-21, a documentation check: three of these were taken up later. The paddings, with corner
radii, opacity, weights, line heights and border widths, were named by spec 0226; the looks written
in code by spec 0235 (`lookValues.ts`, the list's mirror in TypeScript); and since spec 0234 the
pages' `shell/base.css` imports the list for their buttons. `PoisonBadge.tsx` went with spec 0250's
plate: the poison drop of `iconPaths.ts` is now used by `plateMarks.tsx`.)*
