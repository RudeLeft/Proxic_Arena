# 0235 — The looks written in the code on the look list

**Status:** **Approved by the owner 2026-12-17 (by prompt; Phase 12 Decision 99, "the code-written
looks moved onto the shared names (proved by recording every animation's keyframes and options
before and after)").** **Built (on main), released in 1.110.0.**
**Follows:** spec 0223 (the look list: shadows, times, easing curves; AGENTS UI-015) and spec 0226
(spacing, corner radii, opacity, weights, line heights, border widths); the second deep dive's
finding 9 (`local/notes/phase-12/deep-dive-2/REPORT.md`, on the owner's PC: "159 `.animate()`
calls and 15 easing curves written in code"); spec 0171 (one colour list, `colours.ts`); the
Phase 10 motion rules (nothing jumps; spec 0106's pace table).

## Why

Specs 0223 and 0226 put every shadow, time, curve, spacing and opacity of the battlefield's two
style sheets on one list, `frontend/src/battlefield/look-tokens.css`. The code kept its own: the
Web Animations the board runs from TypeScript (`el.animate(keyframes, options)`), the inline
styles and the motion tables in `motion.ts` and its neighbours typed their times
(`paced(450)`), curves (`"cubic-bezier(.45,0,.25,1)"`), glows (`` `0 0 0 2px ${COLOUR.gold}, 0
0 18px ...` ``), opacities and nudges by hand -- the same values the sheets name, written a
second way, and free to drift from them. Decision 99 moved them onto the shared names, with the
owner's condition: "proven unchanged by recordings".

## What the player sees

Nothing. Every picture of `/dev/catalog?all=1` and of the 23 `/dev/board` pages is identical
before and after, at rest and with every animation paused at 0, 75, 150, 300 and 600 ms; every
running animation's timing and keyframes, and every `Element.animate()` call the code makes while
the pages load, read back by the browser, are equal (below).

## What changed behind the scenes

### 1. One source: the list, and its TypeScript mirror written from it

`frontend/src/battlefield/lookValues.ts` is the list in TypeScript: `T` (times, ms), `EASE`
(curves), `SHADOW`, `TEXT_SHADOW`, `DROP` (shadows), `O` (opacity) and `SPACE` (px, for a
distance). It is **written by the gate from `look-tokens.css`** (`node ci/check-look-tokens.mjs
--write-mirror`, then prettier) and never edited by hand; the gate reads it back on every run and
fails when one entry differs, is missing or is extra. A shadow is written in the code's own
spelling: the list's `var(--c-gold)` is `${COLOUR.gold}` and `rgb(var(--c-gold-rgb) / 40%)` is
`${tint(COLOUR.gold, 0.4)}`, the exact strings the code handed the browser before. A name is
the list's name: `--t-450` is `T[450]`, `--ease-glide` is `EASE.glide`, `--shadow-zone-zone-playable`
is `SHADOW.zoneZonePlayable`, `--space-n2-5` is `SPACE["n2-5"]`.

Why a written mirror and not the CSS custom properties read at run time: a keyframe that said
`var(--shadow-badge)` would hand the browser a different string (the recording would differ), the
`:root` values are worked out where the code runs before the sheet arrives, and a mirror is typed
(`T[451]` does not compile).

The code reads the names:

- **Times:** each movement is `paced(T[450])` (the canvas's 450 ms, at the table's pace -- the
  sheets' `calc(var(--t-450) * var(--pa-pace, 1))`); each wait `T[650]`; times in options and
  offsets (`delay: half - T[60]`, `offset: T[200] / total`, `at(T[40])`).
- **Curves:** `EASE.spark` and the others in options and keyframes; `MOVE_EASING` is
  `EASE.glide`, `SETTLE_EASING` `EASE.settle`; code that samples a curve itself reads it through
  `curveOf(EASE.glide)` (`motion.ts`), and `curveOf("ease-out")` for the keyword.
- **Shadows:** `SHADOW.fanSwell`, `DROP.breath` ...; a shadow with a layer worked out at run time
  names its fixed layers (`` `0 0 0 ${ring}px ${colour}, ${SHADOW.badge}` ``).
- **Opacity:** `O[85]`. **Distances:** `` `translateX(${SPACE.n5}px)` ``.
- **Colours** were already one list (spec 0171: `COLOUR`, `tint()`, `ci/check-colours.mjs`,
  UI-010); nothing changed there.

### 2. The list grew by the code's values

Added to `look-tokens.css` (each named by its value or its first use, one value one name; none of
them read by a sheet, so nothing on a sheet changes): **34 times** (`--t-8` ... `--t-4000`, the
code's own moments: 933 ms, a 10 ms beat, 2050 ms ...), **9 curves** (`--ease-glide`, the move;
`--ease-decelerate`; `--ease-fight-reach`, `-hit`, `-lunge`; `--ease-rise`; `--ease-cast-back`;
`--ease-pull`; `--ease-step-aside`), **13 box shadows** and **8 drop shadows** (`--shadow-fan-swell`,
`--shadow-tile-pulse`, `--drop-life-hit`, `--drop-breath` ...) and **3 distances** (`--space-n40`,
`--space-n2-5`, `--space-n1`). Where a code value equalled a sheet's name it took that name
(`TILE_LIT` is `--shadow-zone-zone-playable`, the plate's winning glow `--shadow-seat-won`, the
curse tab's shadow `--shadow-curse-tab`, the poison and shield drops `--drop-poison-closed`,
`--drop-life-shield-2`).

### 3. Counts (the tree before -> after)

| Family | Written by hand before | After |
|---|---|---|
| Times (`paced(450)`, `duration: 1100`, `const ..._MS = 650`, a time typed into an option or offset) | 376 | 0 (named `T[...]`) |
| Easing curves (strings and `cubicBezier(<numbers>)`) | 51 | 0 (`EASE....`, `curveOf`) |
| Shadows and drop shadows (layers with a typed length) | 52 | 0 (`SHADOW....`, `DROP....`) |
| Opacity | 21 | 0 (`O[...]`) |
| Distances (`translate` px) | 9 | 0 (`SPACE...`) |
| **All** | **509** | **0** |

Counted by the gate over `frontend/src/battlefield/*.ts(x)` at fb88055d (`node
ci/check-look-tokens.mjs --dir <that tree>`).

### 4. Left as written, and why

| What | Where | Why |
|---|---|---|
| A limit or an estimate (25 constants: `FIGHTS_MAX_MS = 8000`, `REPLAY_MAX_MS`, `catchUp.ts`'s four estimates ...) | each line says `// not paced: a limit` / `an estimate` | No one sees it move: it caps a wait for the game or guesses how long a catch-up takes. Spec 0106's pace table lists them. |
| Values worked out at run time | `translate(${dx}px, ...)`, `opacity: 0.8 * Math.sin(...)`, `FAN_RISE_MS * 0.6`, a glow `${(14 * g).toFixed(1)}px` (`copies.ts`, `LibraryTop.tsx`, `DayMedallion.tsx`, `markMotion.ts`, `survive.ts`) | Card-proportional or per-frame; a share times a named time is not a new time. |
| A shadow layer whose colour or size is worked out at run time | a mana ball's glow (`manaBalls.tsx` `litShadow`), a flight's (`flights.tsx`), a counter's ring (`CardBadges.tsx`), a badge's grow (`playerMarks.tsx` `growFrames`), the size figure's flash (`SizeFigure.tsx`) | As UI-015's sheet exception: a list name can't hold another element's colour. Their fixed layers are named. |
| 0 and 1; zero-size shadows | `opacity: 0`, `duration: 1`, `0 0 0 0 ${tint(COLOUR.gold, 0)}`, `drop-shadow(0 0 0 transparent)` | A glow's "off" end, written to match its lit end so it interpolates. |
| Keywords | `"linear"`, `"ease-out"`, `"ease-in-out"`, `"none"`, `"transparent"` | Names already (as in the sheets). |
| A colour's alpha | `tint(COLOUR.gold, 0.4)` | Part of the colour, as a sheet writes `rgb(var(--c-gold-rgb) / 40%)`. |
| % and em, scale and degrees | `translateY(-${lift}%)`, `rise(130)` (%), `scale(1.25)`, `0.4em` | Proportions of the element, as spec 0226 left em and %. |
| Filter amounts | `brightness(1.3)`, `grayscale(0.7)` | Not a family of the list; the sheets write them too. |
| An SVG drawing's attributes | `Arrows.tsx` `dur="1.6s"`, `"2.2s"`, `"3.6s"`; `opacity=".45"`; the embers' stagger `${-i * 0.23}s` | Part of the picture, as spec 0226 left SVG presentation attributes. |
| Timers | `setTimeout(..., 1200)` (`Die3D.tsx`), `GameChat.tsx` 500 / 8000, `QuestionWindows.tsx` 200, `pause.tsx`'s 250 ms clock, `replay.tsx`'s 16 ms tick, `useSettled(..., 1500 / 400)`, `GameScreen.tsx` / `OpeningHand.tsx` margins | They decide when the game changes what it shows (a debounce, a clock, a safety margin), not how a look moves; changing them is a behaviour change, not a look. |
| The dev pages | `DevBoardPage.tsx`, `DevBenchPage.tsx`, `catalog/` | Not the game screen (as UI-009/010/015 already scope). |

### 5. The gate (AGENTS UI-015, amended)

`ci/check-look-tokens.mjs` gains a pass over the battlefield's `.ts` and `.tsx` (tests, the dev
pages, `lookValues.ts` and `lookTokens.ts` aside), on a small scanner that keeps strings and
template expressions apart from code. It fails:

- a number in `paced()`; a number for `duration`, `delay` or `endDelay`, or a time (10 or more,
  not after a `*` or `/`) typed into one or into an `offset`; a `..._MS` constant typed as a
  number whose line doesn't say it is a limit or an estimate;
- a time in a string (`"opacity 200ms"`, `` `spin 1.2s` ``), a curve in a string or a
  `cubicBezier(<numbers>)`;
- an opacity other than 0 or 1 (`opacity: 0.4`, `style.opacity = "0.4"`);
- a shadow, drop shadow or `translate()` whose layer types a px length (a layer that reads a value
  worked out at run time passes, as above);
- `lookValues.ts` differing from the list (an entry changed, missing or extra); a mirror name the
  list lacks (`T[451]`); and a list name neither a sheet nor the code reads.

`--write-mirror` writes the mirror; `--dir <folder>` runs over another tree (the bite check) and
prints the count by family. Colours stay with `ci/check-colours.mjs` (UI-010), which already fails
a colour typed in any battlefield code.

*(2026-12-21, a documentation check: spec 0238 widened this gate to an opacity written in % and to
the page sheets' rules for the shared pieces the game draws (their hand-written values counted in
`ci/page-looks.json`, which only shrinks); a movement that ignores reduced motion is
`ci/check-motion.mjs`'s, AGENTS UI-018.)*

## Rules and boundaries

- **Presentation only, and nothing drawn or timed changes.** Every value is the same number or the
  same curve under a name; no wait, limit or timing that decides when the game moves on changes.
  No server, worker or engine change; no new colour (UI-010), layer (UI-009), word (UI-011) or
  motion (UI-013).
- **Phase 10 / spec 0106:** the pace table holds (`motion.test.ts` F-0106-A reads `paced(T[450])`
  as the canvas's 450 and a wait `T[650]` as 650); nothing jumps that didn't.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0235-A | every mirrored name is in the list with the same value (shadows resolved through `COLOUR`), every list name is mirrored; the code's values are the strings it wrote before (`SHADOW.badge`, `MOVE_EASING` ...); `curveOf` equals the numbers it replaced; no battlefield code types a curve | `frontend/src/battlefield/lookValues.test.ts` |
| Pace table | F-0106-A reads the named times | `frontend/src/battlefield/motion.test.ts` |
| Gate | `node ci/check-look-tokens.mjs --self-test` (83 planted faults, was 49: 26 in code, 5 drifted mirrors, 3 names the list lacks) and over the repository; over the tree before (fb88055d) it reports 509 faults written in the code (time 376, easing 51, shadow 52, opacity 21, distance 9) | CI's checks job |
| Pixels and motion | see "As built" | `local/notes/phase-12/shots/0235/` |
| Real game | one real-click game on a stack built from this tree: a cast, a combat, a token, a move to the graveyard | `local/notes/phase-12/shots/0235/game/` |

## As built (2026-12-18)

Proved on stack B (`ci/local-stack.sh b`), built once from the tree before (fb88055d) and once from
this one; the tools and every file are in `local/notes/phase-12/shots/0235/` (the owner's PC).

- **Pictures:** `/dev/catalog?all=1` (10 families) and the 23 `/dev/board` pages (four layouts, the
  10 scenarios, the combat script's 9 changes), each at rest and with every running animation
  paused at 0, 75, 150, 300 and 600 ms: **198 of 198 pictures identical, pixel for pixel**. The tree
  before captured twice gave the same 198 (no noise to hide a change).
- **Styles:** every element's (and `::before`/`::after`'s) computed transitions, animations,
  shadows, filter, opacity, transform and spacing on all 24 pages: **0 differences**.
- **Animations in the browser:** the 213 running animations' timing and keyframes
  (`document.getAnimations()`) and the 22 `Element.animate()` calls the pages made: **0
  differences** as the browser reads them. As the code wrote them, 8 calls differ only in a curve's
  spelling (`cubic-bezier(.45,0,.25,1)` before, the list's `cubic-bezier(0.45, 0, 0.25, 1)` after);
  spelled the browser's way, 0.
- **Animations in the tests:** every `Element.animate()` call the battlefield's 160 test files make
  (1,222 calls from 99 tests in 42 files: the cast, the fight, the move, the stack, the graveyard,
  the badges), keyframes and options, recorded on both trees: **0 differences** as read; 43 calls
  differ only in a curve's spelling as written. (The recorder is a setup file beside the tests, not
  committed; with it, one test that counts the animate hook itself fails the same way on both trees.)
- **A real-click game** (`match-moments.spec.ts`, on the stack built from this tree): a spell cast
  (Curry Favor, then the Knight from exile), a Spirit token made and sacrificed, a Treasure made
  and spent, Lingering Souls into the graveyard and cast again from it, and a combat (the guest's
  Bears attack, the monarch passes); passed, 0 resyncs, 0 mismatches; the 22 stills looked at.
- **Checks:** `tsc` (both projects), `eslint`, `prettier --check`, the full `vitest` (246 files,
  3,136 tests), every `ci/check-*.mjs` with its self-test, `check-doc-refs`, `check-rules-fidelity`
  (a "Presentation only" row added), `check-wording --source`.

## Not done

- **Close values are not merged** (nothing visible): the code's 933 ms and the sheets' 950 ms stay
  two names, for a canvas if the owner wants fewer.
- **Timers** stay numbers (above); a later spec could name them if the owner wants them on the
  list too.
- **The pages' code** (outside `frontend/src/battlefield`) is outside the battlefield's list, as
  the pages' sheets are.
