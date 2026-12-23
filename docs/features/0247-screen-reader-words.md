# 0247 — Screen reader words: tidy up once, add no more

**Status:** **Approved by the owner 2026-12-18 (by prompt; Phase 12 Decision 109).**
**Built, released in 1.111.0.**
**Follows:** the count in `local/notes/phase-12/screen-reader-analysis/`. It changes spec 0107's hidden
fight words and spec 0113's F-0113-D.

## Why

The game kept writing sentences only a screen reader reads. No player uses one, and tests passed by
reading those sentences instead of the screen. The owner: "I want real tests not ones that rely on
hidden words or sentence."

## What changes

Nothing on the screen.

1. **Four hidden sentences are gone**, with the code that wrote them: the fight words, each player's
   summary, the status summary and "this turn".
2. **51 of the 53 unused spoken words are gone.** The other two are used after all (below).
3. **Tests that read those words read the screen.**
4. **No new ones:** AGENTS TEST-014, and `ci/check-spoken.mjs` in CI.

## Kept, and why

- `#gs-over-text` (how the game ended): the count says unused, but browser tests and their
  helpers read it.
- The name of a card lying whole on the stack: the same, browser tests find it by that.
- A picture-only button's name: the report log writes it.
- Everything else the count lists (Decision 109). Phase 14 takes it out (Phase 15 since Decision 136).

## The check

`ci/check-spoken.mjs` counts every `aria-*` mark, `role`, picture description and visually hidden text in
`frontend/src`, tests aside. One more than its `LIMIT` fails; one fewer fails until `LIMIT` is lowered.
The name of a button with no words of its own is not counted, nor is an empty `alt=""`.

## Rules check

Presentation only: no question, answer, option or state of a game changes.

## Tests

| What | Where |
|---|---|
| The check counts each kind of piece, and lets a picture-only button's name through | `node ci/check-spoken.mjs --self-test` |
| A fight: who fights, where it meets and its numbers, with no words over the table | `fights.test.ts`, `Board.test.tsx`, `fixes0084.test.tsx`, `fixes0107screen.test.tsx`; `e2e/battlefield.spec.ts`, `e2e/match-small-fixes.spec.ts` |
| The plate: life, poison, pile counts, whose turn | `wording0113b.test.tsx`, `fixes0092.test.tsx`; `e2e/match.spec.ts`, `e2e/match-karn.spec.ts`, `e2e/match-alternate-win.spec.ts` |
| The status list, opened | `StatusTray.test.tsx`, `wording0113b.test.tsx`; `e2e/match-ring.spec.ts`, `e2e/match-state.spec.ts` |
| The screen before and after, the same table drawn by both builds | `local/notes/phase-12/shots/0247/` |

*(2026-12-21, a documentation check: `StatusTray.tsx` and `StatusTray.test.tsx` went with spec 0250's plate (commit
586312b0), which put every mark in a row on the plate; the status list is now the player's list, opened from a row or
"See all".)*

*(2026-12-22, a documentation check: spec 0260 item 4 (Decision 125) removed every screen-reader piece this spec kept,
the picture-only buttons' names included; `ci/check-spoken.mjs` is now a zero check (any piece fails), and a button or card
that is only a picture is named by its hover note (AGENTS UI-017, Decision 127).)*
