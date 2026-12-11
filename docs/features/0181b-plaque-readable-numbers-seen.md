# 0181b — the plaque at reading size, clear of every arrow; every stack number seen

**Status:** **Asked for by the owner's coordinator 2026-12-11** as the follow-up to spec 0181 (Phase 12
Gate 7a, Decision 47 E4 a, "a framed plaque"; Standard 5 items 5 and 6). It answers three things the
0181 build left open: the plaque's words were 11 px, the second item's number sat half behind its
caster's picture, and `match-stack-hand-off.spec.ts` was not rerun after its ring selector changed.
**Built:** on branch `p12-stackread2` (from main at 7211a386); not pushed, not released.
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
| F-0181b-C | Real-click game, both seats, two moments: the plaque at 16px; its frame within the kept-clear box; no arrow point inside it; every stack number's centre and corners its own | `e2e/match-stack-read.spec.ts` |

## As built

(Filled in as the build completes.)
