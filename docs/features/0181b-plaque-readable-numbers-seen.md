# 0181b — the plaque at reading size, clear of every arrow; every stack number seen

**Status:** **Asked for by the owner's coordinator 2026-12-11** as the follow-up to spec 0181 (Phase 12
Gate 7a, Decision 47 E4 a, "a framed plaque"; Standard 5 items 5 and 6). It answers what the
0181 build left open: the plaque's words were 11 px, the second item's number sat half hidden, and
`match-stack-hand-off.spec.ts` was not rerun after its ring selector changed. Added the same day
(from spec 0184's frames): the plaque said "Pat may respond" while the act button said "One
moment / Resolving. Nobody can respond.", and the resting ring ran over the stack card's corner.
**Built:** on branch `p12-stackread2` (from main at 7211a386); not pushed, not released. *(2026-12-17, a documentation check: released in 1.97.0.)*
*(2026-12-21, a documentation check: spec 0190 removed the arrows from stack cards and the corners drawn round an aimed-at stack card, and spec 0256 removed the plaque itself (the Next label under the act button took its place; `PLAQUE_FONT`, `PLAQUE_H`, `stackPlaqueBox` and `stackCaptionBottom` are gone). The "Open" point at the end went with the thread itself: spec 0189 (Decision 61) removed the dotted thread from a stack card to its source. This spec stands as the record of 1.97.0.)*
**Follows:** spec 0181 (the plaque, the readable pile), 0066 (arrows round the stack and its
caption), 0088 (the sight corners on a target), 0168 (the caster's picture), 0173 (windows keep
clear of the stack and its caption).

## What the player sees (plain English)

- The plaque under the stack is in the same size as the game's other reading text (16 px on a
  1080-high screen), not the small 11 px it had. Example: "Next: Pat's Counterspell," then, on the
  line below, "at your Shock", then "Your turn to respond · 4".
- No arrow runs under any part of the plaque. An arrow from the stack to your own life total, when
  the plaque reaches lower than the top of your life circle, now goes up over the stack and comes
  down onto the circle from above, beside the stack.
- Every stack number (1, 2, 3 ...) is fully seen. Before, when the top spell aimed at another spell
  on the stack (a Counterspell at a Shock), the gold or magenta corners round the aimed-at spell
  were drawn over that spell's number, half hiding it. That was so since spec 0088 (2026-11-14),
  before 0181.
- While the top of the stack waits a moment before it resolves (nobody can answer it), the plaque's
  last line says what the button says, "Resolving. Nobody can respond.", never "Pat may respond".
- That moment's ring sits inside the stack card's bottom-right corner, not over its edge.

## Technical plan

- `effects.ts`: `PLAQUE_FONT` (16, the type scale's `--pa-size-base`), `PLAQUE_H` (three lines of
  1.25, 1.15 em of padding, 2 + 2 px of edge) and `stackPlaqueBox(front, g)`, the one box Board
  draws the plaque in and the arrows (`stackCaptionBottom`) and windows (`pointing.ts`
  `stackKeep`) keep clear of. The plaque stays 2.6 cards wide: a wider plaque sent a tall window
  beside a card under the stack to the far spot (`pointing.test.ts`, F-0173-A), so "at ..." takes
  its own line instead (`Board.tsx` `NextParts`, `.bf-stack-at`); the words are unchanged.
- `battlefield.css`: `.bf-stack-caption` sets `font-size: var(--pa-size-base)` (no inline size);
  `.bf-stack-tag` (the number and caster's picture) is `z-index: var(--inside-high)`, over
  `.bf-sight` (`--inside-low`) in the same slot.
- The move line's fact (`GameScreen` `restingNow`): the top of the stack has the worker's `rest`
  (spec 0105, nobody asked about it) and its card has landed. The act button's "Resolving. Nobody
  can respond." (`stops.ts` `waitingLine`, `resting`) and the plaque (`StackMove.resting`,
  `stackRead.ts` `moveSaid`) both read it. At that moment the board's `prioritySeat` still names a
  player (Forge's priority holder), which is what "Pat may respond" came from.
- The resting ring (`Board.tsx` `REST_RING_X`/`REST_RING_Y`): centre 40 canvas px in from the right
  and the bottom (was 36 and 29), so the ring and its dark edge (3 px on the card, scaled with it)
  stay inside the card's rounded corner.
- Arrow routes (`effects.ts`): `Clear.right` (the stack's right edge) -- past it is not behind the
  stack or under its plaque; `studRound` gains `overAndDown` for a circle below the stack with no
  room under the plaque.

## Decisions this overturns

- **Spec 0181's two-line plaque** ("Next: Pat's Counterspell, at your Shock" on one line): the "at
  ..." part now has its own line, so the plaque is up to three lines. The words are those Decision 47
  approved.
- **Spec 0181 As built's "plaque text size stays the caption's" and its ~7 px not kept clear:** both
  gone.

## Acceptance tests

| ID | What | Where |
|---|---|---|
| F-0181b-A | The plaque at `--pa-size-base` (16 px), its frame `PLAQUE_H` high from the CSS's own numbers; drawn in `stackPlaqueBox`, no inline size; "at ..." on its own line, the words the same | `fixes0181b.test.tsx` |
| F-0181b-B | The number tag over a targeted stack card's sight corners | `fixes0181b.test.tsx` |
| F-0066-B (changed) | Arrows at a life circle and at permanents never under any of the plaque's frame (its whole box now) | `effects.test.ts` |
| F-0173-A (kept) | Windows beside a card under the stack still beside it | `pointing.test.ts` |
| F-0181b-D | Resting: the move line is the button's words whoever has priority, no white ring; on the game screen (the board's priority seat the other player's), the plaque and the act line say the same | `fixes0181b.test.tsx`, `fixes0105screen.test.tsx` |
| F-0181b-E | The resting ring and its dark edge inside the card's rounded corner | `fixes0181b.test.tsx` |
| F-0181b-F | Real-click game, every painted frame of the ability: never "... may respond" on the plaque while the act line says nobody can; the resting ring inside its stack card | `e2e/match-stack-leave.spec.ts` |
| F-0181b-C | Real-click game, both seats, two moments: the plaque at 16px; its frame within the kept-clear box; no arrow point inside it; every stack number's centre and corners its own | `e2e/match-stack-read.spec.ts` |

## As built

Built on `p12-stackread2` (2026-12-11), rebased on main `fbd38f05` (0184 and 0187 in).

- **Unit tests:** `fixes0181b.test.tsx`, 6 tests (F-0181b-A, B, D, E); `fixes0105screen.test.tsx`
  gains the plaque checks (F-0181b-D); `effects.test.ts` F-0066-B now keeps arrows out of the
  plaque's whole box. Full frontend suite: 2718 of 2719 passed. The one failure was the pause
  screen's timing test, which passes when run alone (machine load).
- **The ci.yml checks:** every python and node check (27 lines), eslint, prettier, both typechecks,
  and gradle ktlint and detekt all pass.
- **Mutations, 11 of 11 caught:**
  1. the number tag under the corners;
  2. the plaque text small again;
  3. the plaque height for two lines;
  4. no over-and-down route;
  5. past the stack counted as behind it;
  6. "at" not on its own line;
  7. arrows keeping clear of only part of the plaque;
  8. the plaque not told it rests;
  9. the resting words not first;
  10. the ring at the canvas's 29 px;
  11. the white ring while resting.
- **Tried and dropped:**
  - A wider plaque (one line, 26 em), and any width over about 17 em: it sent tall windows beside
    a card under the stack to the far spot (F-0173-A).
  - A route under the plaque for the "known limit" case: the existing routes clear it once "past
    the stack's right edge" is no longer counted as behind the stack.
- **Real game, stack B built from `p12-stackread2`:**
  - `match-stack-read.spec.ts` passed 3 runs in a row. The first run failed on the new
    hidden-number probe itself: the number takes no clicks, so `elementFromPoint` never found it.
    The probe now makes the number and the corners' strokes hit-testable for the look. It also
    proves itself: with the fix taken away, it finds number 2 hidden on both pages in every run.
  - `match-stack-hand-off.spec.ts` passed once (its ring selector changed in 0181).
  - `match-stack-leave.spec.ts` (0184) passed once: in 337 resting frames on both pages the plaque
    never disagreed with the act line, and the ring stayed inside its card. In the strip, the
    ring's box ends 13 px in from the card's right and bottom edges.
- **Shots** (`local/notes/phase-12/shots/0181b/`, looked at):
  - `0181-pile-*.png`: the four-item pile from both seats. The plaque reads at 16 px on three
    lines ("Next: your Counterspell," / "at RudeLeft's Counterspell" / "Your turn to respond ·
    4"). Number 2 is fully seen in front of the gold sight corners. No arrow crosses the plaque.
  - `strip/ability-host-1249.jpg`: the Equip ability resting. The plaque's last line reads
    "Resolving. Nobody can respond.", the same as the button. The ring sits inside the card's
    corner.
- **Open (not fixed here):** the faint dotted thread from an ability's source permanent to its
  stack card (spec 0028/0066, `add("source", ...)`) is not routed round the plaque. In the strip,
  the Bonesplitter's thread crosses the plaque's words. It is a thread, not an aiming arrow, and
  needs its own route round the stack's foot.
