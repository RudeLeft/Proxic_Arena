# Phase 13 Exit Gate

**Status: PASSED (accepted by the owner 2026-12-26): Phase 13 is COMPLETE.** The owner, in chat, after being asked for
the print check, Admin's Cards and Pictures page and acceptance: "everything checks out close phase 13" (Decision 174).
Line 8 missed two targets and is accepted as it is. The owner gave no figures for lines 2 and 3, so none are recorded.
This document is history from here on.

Phase 13 (`PHASE_13_DECK_BUILDER_LOCKED.md`, locked 2026-12-23, Decision 143): the Windows Deck Builder rebuilt as
Arena's own Deck Builder page. Its work shipped in 1.123.0 to 1.138.0, specs 0268 to 0298 (`ROADMAP.md` has each one;
0269, 0271, 0276 and 0280 are the test work's).

## The gate, line by line

| # | Line | Result | Evidence |
|---|---|---|---|
| 1 | Every step built and released | **Holds** | Steps 0 to 16: `PHASE_13_PLAN.md`, the ROADMAP rows, each spec's As built or Status line. None dropped |
| 2 | Card data | **Holds, on the owner's look** | A broken, cut-off or short file leaves the old list in place: `CardListUpdateTest` (spec 0268, F-0268-D). The live check ran on 2026-12-25 once 1.125.1 could read Scryfall's changed answer. Admin's page looked at by the owner, 2026-12-26: "everything checks out". They did not say whether a newer list had arrived by itself |
| 3 | The mirror | **Holds, on the owner's look** | The owner, 2026-12-25: "All 119,587 card images copied". The owner looked at Admin's page, 2026-12-26: "everything checks out". Not recorded: the space it takes (41 to 42 GB expected, spec 0270), and a new set's cards arriving by themselves. A printing with no picture is refused, in a deck and on a print sheet: `deck-builder-0272.spec.ts` check 6, `deck-builder-0279.spec.ts`, `WorkingDecksTest` |
| 3a | The rebuild | **Holds** | Spec 0289 (1.133.0): the report before the run, record, shares and room picks kept. The owner, 2026-12-26: "i upgraded all of the deck pictures"; the backup was deleted at the owner's word (Decision 170, spec 0293) |
| 4 | Search | **Holds** | 258 searches give the Windows app's answers on every CI run (`frontend/src/search/windows.test.ts`); the same 258 over all 118,467 printings too (`NOTHING_MISSING.md`). Measured in spec 0273: slowest pick 26 ms in Chrome and Edge, 46 ms in Firefox; the card file 6.0 MB then, 6.6 MB measured 2026-12-26; memory 42 MB in Chrome and Edge. **Firefox does not let its memory be read** |
| 5 | Saving | **Holds** | `deck-builder-0272.spec.ts`: autosave, the network cut and back, Update with its note and 0-0, Add As a New Deck, by real clicks. The page's last change is sent as the tab closes (`pagehide`) |
| 6 | Proxies | **Holds** | One printed sheet at 100%, held against a real card: the owner, 2026-12-26, "everything checks out" |
| 7 | Gate A, open to every player, each extra seen by the owner | **Holds** | Decision 158, spec 0282 (1.126.0). The extras: comparing (Decision 160), deck tabs (161), card size (162), List columns (163), formats (164), each picked by the owner on its canvas and released on the owner's word |
| 8 | Loading | **Accepted by the owner** | Two targets missed; the owner accepted the times as they are, 2026-12-26, by prompt ("Accept it"). Below |
| 9 | Nothing missing | **Holds** | `NOTHING_MISSING.md`, signed 2026-12-26 (Decision 171): 366 rules, 25 differences, each settled |
| 10 | Retired | **Holds** | Specs 0291 and 0295: the link removed, ISO-002 retired, the papers say decks are made on the Deck Builder page |
| 11 | CI green on main for the closing release, no re-runs | **Holds** | 1.138.0 (d963e552): run 52055527854, then main's run 52058299281, each green on its first try. Two earlier builds of 1.138.0 failed (52046540215, 52051069360); each was corrected, not run again |
| 12 | The owner accepts | **Holds** | 2026-12-26, in chat: "everything checks out close phase 13" (Decision 174) |

## Line 8, plainly

- **The Deck Builder misses Phase 11's targets.** On slow 4G its first visit takes about 37 seconds (target 2), because the
  whole card list, 6.6 MB, comes down once so that every count is instant after it. A return visit takes 1.0 second
  (target 0.9). On a fast line the first visit is about 1.2 seconds. The page says how much has arrived.
- **The other menu pages and sign-in against 1.119.0**, the release that closed Phase 12, slow 4G, first visit: the Lobby, Hall, Deck Depot,
  Account and Admin are faster (0.1 to 1.1 seconds). **Sign-in is 0.1 second slower**: it now loads Inter (Decision 165).
  Spec 0296 Amendment 1 is part of this.
  The game and watch pages were not compared.

## Where things went

- This paper, `PHASE_13_DECK_BUILDER_LOCKED.md`, the plan, the answered questions and the signed `NOTHING_MISSING.md` are
  in `docs/history/phases/phase-13/`. Papers and specs that name `docs/phase-13/` or the top-level paper mean this folder.
- The page's specs stay in `docs/features/`, the owner's decisions in `docs/decisions/DECISIONS.md`.
- Next: Phase 15 (the full audit), then Phase 14 (sound effects) (Decision 174).
