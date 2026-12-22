# 0150 — Battlefield placement: creatures fill their rows, noncreatures in a corner by the lands, two sizes

**Status:** **Approved by the owner 2026-12-04 (by prompt)** after the pre-Phase 12 placement
initiative (owner brief "Pre-Phase 12 — Dynamic Battlefield Placement Analysis & Improvement"). The
brief, the code audit, the baseline, the prototypes and the report are kept in
`local/notes/pre-phase-12-placement/` (`BRIEF.md`, `audit-code.md`, `measure/`, `proto/RESULTS.md`,
`REPORT.md`). The canvas is `local/canvases/battlefield-placement.html`. The approved candidate is
the prototype `proto/layoutD.ts` configured with `rev: true` ("D+F, reversed order"). *(2026-12-22, a documentation check: released in 1.85.0.)*

**Owner decisions** (2026-12-04, by prompt):
1. **"D+F"**:
   - Creatures fill the front line before opening a second row (fill-first).
   - Noncreature permanents gather at the **right end of the land row**; any that don't fit go
     **right-aligned at the right end of the middle line**, sharing it with the creatures' second
     row with a gap, never centred under the creatures.
2. **"Tokens by the lands"**: inside that region, tokens (Food, Treasure, Clue…) and then other
   noncreature artifacts and enchantments reach the land row first. Planeswalkers and battles go
   nearest the creatures. Oldest first within a group.
3. **"Normal + Compact 75%"**: two battlefield card sizes per side, 100% and 75%, replacing
   100/90/80/75/70.
   - Go Compact when a Normal layout would show less than half a card.
   - Return to Normal only when Normal would show at least 60%.
4. **"Accept and build"**: the measured limits are accepted, with no new stacking, scrolling,
   hiding or aggregation:
   - full size holds up to about 74 cards on one side of a mixed board at 1920×1080 (75
     creature-heavy, 60 artifact-heavy, 67 planeswalker-heavy);
   - past that, today's intentional overlap (each card at least half visible), then Compact,
     then today's "overcrowded" state with every card still placed;
   - at 1920×1080 noncreatures can still sit within the creature row's width when space runs out.

## Scope (from the brief, binding)

Only where cards come to rest and the battlefield card size change. Nothing else changes:

- card looks;
- rules and game state;
- prompts and windows;
- how cards move there (Phase 10 glides replay layout's decisions as today);
- combat, targeting, tapping, attachments (still tabs on their host), counters and indicators;
- the lands' order and memory (spec 0093);
- app-wide scaling;
- Phase 11 efficiency (object reuse of spec 0096, per-side sizing).

`layout()` in `frontend/src/battlefield/layout.ts` stays the single owner of resting places.

## Rules

- **Classification**, from data the page already has (`kind` from the worker, the type line's main
  types, `token`, `enteredAt`):
  - creature (including artifact and enchantment creatures, animated lands, crewed Vehicles) →
    creatures;
  - land (including artifact lands) → lands;
  - otherwise → the noncreature region, ranked tokens, then other noncreatures, then
    planeswalkers and battles (the last nearest the creatures);
  - unknown or face-down follows the worker's kind;
  - a card whose type or controller changes is re-placed by the same rules on its next board;
  - no gameplay logic is duplicated.
- **Stickiness:** a noncreature stays on the line it is on while that line still works. Moving
  back to the land row needs a card's room to spare.
- **Land guards:** the region never makes lands close up further and never pushes lands onto
  another line.
- **With no noncreatures**, the board is identical to today's apart from fill-first creature rows
  and the two sizes.

## Acceptance

- The prototype's measured numbers (`proto/RESULTS.md` §10–12, DF-rev) are reproduced by the real
  `layout()` on the same 126 scenes. That includes:
  - the Treasure case (second creature row at 17 at 100%);
  - the everyday "under creatures" share at 1920×1080 and 3440×1440;
  - cards moved per event at or below the prototype's;
  - no size flip-flopping;
  - no cross-kind overlaps and nothing out of bounds.
- The existing layout tests pass, with the rules that pin the old middle line (F-0040-C/D,
  F-0059-B, contract §7b/§7.42) reworded with the owner's decision. About 12 new tests cover the
  region, order, fill-first, two sizes, hysteresis, stickiness and the land guards.
- `layout()` cost within ±10% of today on typical boards (Node median over 200 runs). The Phase 11
  redraw/repaint measures are compared same-session A/B and stay within noise.
- A real game on the test server (both players) at 1920×1080 and 3440×1440, with screenshots, with
  targeting, attacks, attachments and animations unaffected.

## Rollback

The change is in `layout.ts` and its tests (and two lines of `Board.tsx` that pass the stickiness
input). Reverting the commit restores today's placement.

## As built (2026-12-04)

**Code.** `frontend/src/battlefield/layout.ts`:
- `regionRank` (tokens 0, other noncreatures 1, planeswalkers and battles 2; a planeswalker token
  is a planeswalker) gives the fill order with arrival order.
- `planRegionSide` lays a side that has noncreatures: lands as `planSide` lays them with no
  noncreatures, then as many noncreatures as fit at the land row's right end, the rest
  right-aligned on the middle line (sharing the creatures' last row through `planShared` when the
  creatures need it), creature rows as few as show every creature whole.
- `fillFirst` fills creature rows one at a time (binary search per row; the even split `share`
  when filling would overlap). It is used for sides without noncreatures too (`planSide`).
- `sizeSide` tries `SIZE_STEPS` = `[1, 0.75]`; `SHOW_MIN` 0.5 and `GROW_SHOW` 0.6 as before.
- Spec 0059's sharing ladder (`SHARINGS`, `SHARE_SHOW`, `planSide`'s `sharing`) is removed: the
  noncreatures have no line of their own to give up any more.
- Stickiness has its own input, `LayoutInput.previousOverflow` (from `Layout.overflow`: the ids on a
  middle line). `previousLayout` still changes no number (spec 0096). `Board.tsx` passes it from a
  ref beside `landRows`, in the same `useMemo`, so it adds no render. The rule: when a noncreature
  that stood on a middle line would move back to the land row, it does so only while one more
  untapped card would also fit there; otherwise the land row takes one fewer. Laying out again from
  its own output changes nothing (a fixed point, so StrictMode's double call is harmless).

**Two deliberate differences from the prototype** (`proto/layoutD.ts`, `rev: true`):
1. **Land guards are exact.** The prototype compared only the land row's least showing and least
   fit, so a land could still move or change line when it was not the tightest one. On the 126
   sanity scenes it moved 228 lands and put 23 on another line. The built guard requires every land
   to be on the same line at the same place as with no noncreatures (spec rule "Land guards").
   With the prototype's guard swapped in, the real code reproduces the prototype exactly
   (126/126 cold scenes identical; every deviation below comes from this).
2. **Stickiness on the cut-off** (the spec's rule, which the prototype did not build: its
   stickiness was in an unreachable fallback) and **fill-first with no noncreatures** (the spec's
   "identical apart from fill-first"; the prototype used the even split there). Boards with no
   noncreatures: 738 checked, 604 identical to the prototype, 134 differ in creature rows only;
   lands and sizes identical.

**Reproduction** (`RUN`, 2026-12-04, the prototype's harness in
`local/notes/pre-phase-12-placement/proto/` with a `new` variant importing this worktree's
`layout.ts`, outputs in `proto/out/p0150/`; synthetic boards, not player behaviour).

| measure | today (base) | prototype DF-rev | built |
|---|---|---|---|
| Treasure case, 2nd creature row (1920x1080 / 3440x1440) | 41 @75% / 58 @75% | 17 @100% / 24 @100% | 17 @100% / 24 @100% |
| capacity 1920x1080, 1st non-land overlap / 1st Compact / overcrowded: creature | 22 / 42 / 180 | 43 / 75 / 200 | 43 / 75 / 200 |
| same: mixed | 41 / 80 / - | 54 / 74 / 153 | 54 / 74 / 149 |
| same: artifact | 24 / 46 / 197 | 38 / 60 / 131 | 38 / 60 / 131 |
| same: planeswalker | 42 / 82 / - | 42 / 67 / 133 | 42 / 59 / 123 |
| same: land | 139 / 71 / 173 | 59 / 98 / - | 59 / 98 / - |
| same: token | 89 / - / - | 124 / 179 / - | 124 / 179 / - |
| capacity 3440x1440: creature / mixed / artifact / planeswalker (1st Compact) | 60 / 112 / 65 / 115 | 113 / 107 / 84 / 96 | 112 / 107 / 84 / 85 |
| on land row / under creatures, n = 20-40, 1920x1080: mixed | 0 / 100% | 45 / 45% | 43 / 47% |
| same: planeswalker / artifact / token / land | 0/58, 0/36, 0/98, 45/48% | 26/38, 48/20, 100/0, 50/0% | 23/39, 48/20, 100/0, 0/0% |
| same, 3440x1440: mixed / planeswalker / artifact | 0/100, 0/58, 0/27% | 98/0, 74/2, 62/9% | 96/0, 70/4, 62/9% |
| cards moved per event (24 sets x 50 seqs x 40 events) | 7.66 | 5.49 | **5.34** |
| px moved per event | 437 | 570 | 515 |
| events moving a noncreature to another line | 1.20% | 4.68% | **2.60%** |
| creature row-to-row changes per event | 0.007 | 0.031 | 0.030 |
| states with overlapping noncreatures | 11.3% | 6.9% | 7.2% |
| size changes per 40 events (mean of 24 sets) | 0.125 | 0 | 0.001 (one Normal to Compact step in 50 planeswalker-40 sequences; no flip back) |
| combat, 3 attackers: noncreatures changing line (mixed/pw/artifact/token, 12-30) | up to 21 | 0 | 0 |
| cross-kind overlaps / out of bounds (one side n = 1-200 on 4 screens x 6 boards, plus 120 two-sided) | 0 / 0 | 0 / 0 | 0 / 0 |
| `layout()` both sides, warm, median / p95 ms: mixed 10 / 50 | 0.044/0.10, 0.164/0.23 | 0.073/0.12, 0.325/0.49 | 0.065/0.11, 0.250/0.40 |
| same: mixed 100 / 200 | 1.39/1.67, 3.48/3.89 | 0.97/1.19, 2.64/3.03 | 0.61/0.79, 1.62/1.93 |
| same: creature 10 / 50 / 100 / 200 | 0.039, 0.174, 0.439, 1.91 | 0.053, 0.272, 0.934, 1.50 | 0.048, 0.226, 0.742, 1.27 |
| same: land 200 (worst) | 5.88/6.34 | 4.96/5.39 | 2.52/2.83 |

- The land-row shares are lower and Compact comes earlier on planeswalker-heavy boards (59 vs 67
  at 1080, 85 vs 96 at 3440) because of the exact land guard (difference 1). On land-heavy boards
  the land row runs right past the spot (spec 0093 Amendment 1), so the noncreatures stand on the
  free middle line's right end instead: still not under the creatures.
- Stickiness halves the events that move a noncreature to another line (2.60% vs 4.68%).
- **Cost: not within the spec's ±10% on small boards.** At 10 and 50 per side `layout()` costs
  +0.01 to +0.09 ms more than today (+25% to +55%); at 100-200 per side it is cheaper than today
  except creature 100 (+0.3 ms) and artifact 100-200 (+0.1-0.2 ms). The extra is the lands-alone
  plan and the region check that the design needs; the prototype cost more. Node 24, one PC, medians
  of 200 runs; base moves 10-20% between runs.
- The DOM matches `layout()` in all 14 renders (7 scenes x 2 screens, max centre deviation 0.34 px).
  Screenshots: `local/notes/p0150/{1920x1080,3440x1440}-*-p0150.png`.

**Tests.** `layout.test.ts`: 152 pass. 13 new in "placement regions (spec 0150)" (rank, Treasure
case, order, overflow right-aligned shared and alone, fill-first, two sizes, hysteresis,
stickiness, land guards over 100+ sides, no-noncreature boards against pre-0150 numbers, opponent
side, combat, type and controller change). Reworded to the owner's decision: F-0040-C (overlap and
steps), F-0040-D (grow back from 75%), F-0040-A (line order), F-0059-B (two tests), F-0059-C,
spec 0093 Amendment 1 capacity (two tests), and the 1px-resize continuity test (exempts a land
line's left/right re-split, which today's code also does on lands alone, and the overflow when the
creatures change rows). `fixes0091.test.tsx`: the dozen bystander artifacts are tokens, so the
Treasures are still the cards under the casting card. Bite checks (`RUN`): no stickiness, the
prototype's land guard, reversed rank, tokens not first, no fill-first (either planner), five
sizes, no hysteresis, centred overflow, overflow not right-aligned, no land-row region -- each
fails at least one of the new tests.

**Not verified here:** a real game on the test server (both players, 1920x1080 and 3440x1440;
targeting, attacks, attachments, animations), and the Phase 11 redraw/repaint A/B -- both need the
local stack. The prototype's claim that the existing tests passed against it was not true: its
vitest redirect never applied (a missing file passed too).

**Owner decisions after the build (2026-12-04, by prompt):**
- **Speed: "Accept".** On small boards `layout()` costs +0.01 to +0.09 ms (+25–55%, against the ±10% acceptance line). That is under 1% of a 16 ms frame, and boards of 100–200 cards per side are up to twice as fast. The Phase 11 A/B in a real game still stands.
- **Planeswalker-heavy boards: "Accept".** The exact land guard (lands never move or bunch up for noncreatures) makes a planeswalker-heavy side go Compact at 59 cards instead of the prototype's 67 at 1920×1080, and at 85 instead of 96 at 3440×1440. Today the figures are 82 and 115. The owner kept the strict land rule.

**Verified on the test server (2026-12-04, stack B, before = 1.84.0's board, after = this build):**
- Phase 11 A/B, 3 runs a side (`ci/measure.mjs` redraw bench and game, repaint, busy board):
  page script per update lower in every replayed-table and real-game moment (4x, 100 permanents,
  tap one land: 31.0 to 20.9 ms); repaint unchanged; the busy board unchanged. The real game's
  wire numbers follow game length (the bot games ran longer); no full-board request (resync) in
  any run.
- The real-game battlefield specs (attachments, big combat, board motion, last jumps) and the
  battlefield sweep pass. The sweep found two things the build had missed:
  - its land-spot check still held the superseded spec 0093 item 3 (lands left of the spot on a
    shared line); it now holds the new rule (left of it or wholly right of it, shared or not);
  - on a 200-permanent board, a squeezed creature row put the next card over a holder's tabs
    (spec 0085 4 A). That was true of any squeezed row since Phase 10 A-17 (the squeeze took the
    tab room too), and 0150's rows made the sweep reach it. Fixed in `planLine`: the step after
    a card with tabs keeps the card and its tabs whole and the other steps squeeze further
    (layout contract §3 step 3); a `layout.test.ts` test fails without it.

**Note 2026-12-07 (spec 0163, owner by prompt, option B "Nothing moves"):** the one case where
lands still moved -- a side in combat at Normal, its lands on two lines, every creature on the
front line, so no middle line -- no longer squeezes the noncreatures into the land row. They keep
the right end of the front line, where they stood on the creatures' line before combat; the side
stays Normal and no land moves before, during or after the combat
(`docs/features/0163-lands-never-move-in-combat.md`; `layout.ts` `planRegionSide`).

**Note 2026-12-07 (spec 0164, owner by prompt, "B for both sides"):** a side in combat at Normal whose
lands take two lines and some of whose creatures stay home no longer drops its lands to one line for
a stay-home creature line. The lands keep the lines they have out of combat; the creatures that stay
home stand at the front line's right end, `SHARE_GAP` left of its noncreatures
(`docs/features/0164-stay-home-creatures-step-aside.md`; `layout.ts` `planSide`, `planRegionSide`).

**Note 2026-12-21 (spec 0256, Decision 123):** the noncreatures' room beside the lands no longer depends
on which lands are tapped: it is measured with a room for the tapped lands kept from the start, so
artifacts and enchantments stay put while a turn lasts (layout contract §7g).
