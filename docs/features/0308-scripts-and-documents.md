# 0308 — The scripts, the GitHub checks and the documents

**Status:** Approved by the owner 2026-12-28, by prompt ("Approve the layout", Canvas 102; Decision 184). Phase 15, area 8. All five steps built, in
1.145.0 and 1.146.0 (the removals: Decision 185); closed with Phase 15, 2026-12-29.

**Rules:** Presentation only -- where scripts, checks and papers live; no Magic rule changes. The app, Forge's code, saved
data and the standards stay as they are.

## Steps

1. **Folders.** `scripts/` in `lab/`, `card-groups/`, `traces/`, `records/`, `engine/`, `upkeep/` and `decks/`; `ci/` in
   `tests/`, `look/`, `run/` and `speed/`; the guides in `docs/game/`, `docs/architecture/`, `docs/development/`,
   `docs/build-and-test/` and `docs/operations/`. `docs/register/` stays.
2. **What still applies.** Every old paper is read; each rule and each choice of the owner's that still applies goes into its
   guide, marked as the owner's.
3. **Comments.** Each says its reason itself instead of naming a paper. Test files named by a spec number get a name that
   says what they test. A migration that has run is never changed.
4. **Proof.** The whole of CI runs on a copy without the old papers.
5. **The owner decides.** The owner sees the full list of papers and leftovers. Only then are they removed, in one change that
   can be undone, with a Git tag kept.

## Checks

| ID | Check | Evidence |
|---|---|---|
| F-0308-A | Every check, scenario and deck runs as before: same lists, same order | the whole of CI |
| F-0308-B | No live file names a script, check or guide at an old path | `scripts/records/check-doc-refs.py`, a search |
| F-0308-C | Nothing depends on the old papers | the whole of CI without them |
