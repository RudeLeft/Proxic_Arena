# 0263 — Wrapping up Phase 12: four catalog windows, honest rule markings, a pages standard

**Status:** **Approved by the owner 2026-12-22 (Decision 129, by prompt on Canvas 61).** Building, after spec 0262.

The drawing: `local/notes/phase-12/canvases/canvas-61-wrap-up/` (index.html, ANSWERS.md).

## What a player sees change

Nothing. Every item is in the catalog, the rule book or the standards.

## Items

1. **Four windows join the component catalog** (Q6 A). `DealWindow`, `SectorWindow`, `SprocketWindow` and
   `DungeonWindow` get catalog entries like every other game window; the exemption list in
   `catalog/catalogWindows.test.ts` is removed, so a window with no entry fails with no exception. The catalog's own
   e2e (every family drawn, none failing) covers them.
2. **Seven rules marked _REVIEW._** (Q3 A). EVID-005, ARCH-001, UI-003, TEST-003, TEST-005, TEST-007 and TEST-012 in
   `AGENTS.md` change from _AUTO._ to _REVIEW._; their text is otherwise unchanged.
3. **Standard 7 — Pages** (Q4 A) in `docs/phase-12/PHASE_12_APPROVED_STANDARDS.md`: only page decisions already made,
   each citing its decision or spec (badges one Tab stop; the page corners; the "Not playable yet" mark; lists that name
   everything, as the Lobby's "See all 11"). Nothing new is decided there.
4. **The compliance list counts its own families** (owner, 2026-12-22, in chat: "yes add the count fix to 0263"). `scripts/phase12/matrix.py` works out each family's "N of N" line from its rows instead of copying a hand-typed note from `register/compliance-matrix.json`, so a family total can no longer go stale (documentation pass 50 found six that summed to 227 of 238). `matrix.py --check` and its self-test cover it, failing first on a wrong hand count.
5. **Unchanged by choice:** the avatar buttons stay without a note (Q5 B); sticker sheets stay "not deck cards" (Q7 A).

## Checks

The catalog test with the exemption list gone, failing first on a window left out; the catalog e2e in Chrome;
`check-doc-refs`, the AGENTS rule checks, and the standards' references.
