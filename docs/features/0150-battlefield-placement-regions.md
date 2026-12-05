# 0150 — Battlefield placement: creatures fill their rows, noncreatures in a corner by the lands, two sizes

**Status:** **Approved by the owner 2026-12-04 (by prompt)** after the pre-Phase 12 placement
initiative (owner brief "Pre-Phase 12 — Dynamic Battlefield Placement Analysis & Improvement"). The
brief, the code audit, the baseline, the prototypes and the report are kept in
`local/notes/pre-phase-12-placement/` (`BRIEF.md`, `audit-code.md`, `measure/`, `proto/RESULTS.md`,
`REPORT.md`). The canvas is `local/canvases/battlefield-placement.html`. The approved candidate is
the prototype `proto/layoutD.ts` configured with `rev: true` ("D+F, reversed order").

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

The change is in `layout.ts` and its tests. Reverting the commit restores today's placement.
