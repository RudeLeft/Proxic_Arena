# Phase 12 Exit Gate

**Status: PASSED (accepted by the owner 2026-12-22) — Phase 12 is COMPLETE.** The owner decided on 2026-12-22, by
prompt, on Canvas 61 (Decision 129 Q1, option A): "Phase 12 is accepted and closed once 1.119.0 is released; its papers
move to `docs/history/`. Gate 10 (the play-through) and the hand jump check become the first items of the owner's
later phase. This replaces Decision 97's 'stays open'. The automatic jump tests keep running on every change."
**1.119.0 was released on 2026-12-22** (tag `v1.119.0` on fcef3ce6, CI run 51206915343 green), so the phase closed
that day. It is accepted with Gate 10 and the hand jump check **not done**, moved by the owner, not passed. This
document is history from here on.

Phase 12 (`PHASE_12_BATTLEFIELD_STANDARDIZATION_LOCKED.md`; controlling document `PHASE_12_MASTER_PROMPT.md`,
revision 4, approved 2026-12-08, Decision 9): Battlefield Standardization -- one standard for the game screen's
layers and input, look, words, clicks and choices, casting and the stack, and card information, with every card,
ability and mechanic accounted for; the pages got their own short section at the end (Decision 129 Q4). It ran
2026-12-08 to 2026-12-22. Its work shipped in 1.92.0 to 1.119.0.

```text
10 gates                      9 passed (1-9), 1 moved to the owner's next phase (10)
129 owner decisions           Decisions 1-129, every one by prompt or in chat, in PHASE_12_DECISIONS.md
61 canvases                   Canvases 1-61, each answered (docs/decisions/CANVAS_INDEX.md)
7 approved standards          Standards 1-7 (docs/standards/PHASE_12_APPROVED_STANDARDS.md)
feature specs 0169-0263       every one approved and built; released by 1.119.0
400 behaviour groups          385 checked by machine and seen on screen, 15 settled by the
                              owner (14 Open Format can't reach, BG-179 waits for Commander);
                              0 open, 0 defects (docs/register/group-verification.md)
94 Gate 2 findings            0 open (register/FINDINGS_CLOSURE.md, in this folder)
```

---

## Not done (plainly)

- **Gate 10, the owner's play-through and acceptance, was not done inside Phase 12.** The owner skipped it on
  2026-12-17 ("Gate 10 we will skip for now. I have a phase that deals with that.", Decision 96). The owner accepted
  the phase without it (Decision 129 Q1); it is the first item of the owner's next phase.
- **The jump check by hand** (the owner watching the battlefield for jumps) was moved to that same later phase on
  2026-12-17 (Decision 97) and stays there (Decision 129 Q1). The automatic jump tests keep running on every change
  (Decision 10). The way to run it without a visible window is a ROADMAP row, beside it.
- Both are in ROADMAP's phase table as "Next phase", not started.

## The gates

The gates as the master prompt lists them (`PHASE_12_PLAN.md` section 7), in the order Canvas 1 set (Decision 13).

| # | Gate | Result | Evidence |
|---|---|---|---|
| 1 | Scope, method, protections, baseline, conflicts, plan | **PASSED** 2026-12-08 | Decision 15; `PHASE_12_PLAN.md` |
| 2 | Inventory: real screenshots, the card register with behaviour groups, gaps and priorities | **PASSED** 2026-12-09 | Decision 16; `PHASE_12_GATE_2.md`, `inventory/` |
| 3 | Look (design system) | **PASSED** 2026-12-10 | Decisions 24-27, Standard 2; spec 0171 |
| 4 | Layers | **PASSED** 2026-12-09 | Decisions 18-22, Standard 1; spec 0170 |
| 5 | Communication and words | **PASSED** | Decisions 29-34, Standard 3; spec 0172 |
| 6 | Clicks and choices | **PASSED** 2026-12-11 | Decision 44, Standard 4; specs 0173, 0175-0177 |
| 7a | Casting and the stack | **PASSED** 2026-12-11 | Decision 48, Standard 5; specs 0174, 0179, 0181, 0184 |
| 7 | Card information: abilities, statuses, mark key, close-up | **PASSED** 2026-12-11 | Decisions 49-52, Standard 6; specs 0178, 0182, 0185-0187 |
| 8 | Build plan and specs | **PASSED** | Specs 0169-0193, each approved by the owner and built |
| 9 | Evidence: screenshots, tests, speed numbers, coverage counts | **PASSED**, closed 2026-12-19 | Decision 112 ("go ahead and close gate 9"); 400 behaviour groups, 385 verified and 15 owner-settled, none open (`scripts/phase12/evidence.py --check --shots`); what it found fixed in specs 0236-0247 (1.111.0) and 0248 (1.111.1) |
| 10 | The owner's play-through and acceptance | **NOT DONE: moved** to the owner's next phase | Decisions 96, 97, 129 Q1. The owner accepted the phase on 2026-12-22 without it |

After Gate 9 the owner kept asking for finishing work, each by its own canvas and decision: specs 0249-0263
(Canvases 46-61, Decisions 114-129), released in 1.112.0 to 1.119.0. Decision 129 (Canvas 61) wrapped the phase up:
seven AGENTS rules marked _REVIEW._ where no check holds them (Q3), Standard 7 for the pages (Q4), every game window in
the component catalog (Q6), and documentation passes until one finds nothing (Q9).

## Left open (in ROADMAP)

Nothing here is passed by the acceptance; each is listed in `ROADMAP.md`, where the owner picks from it:

- **"Left over from Phase 12"**: the small things Gates 4 to 7 left neither built nor dropped (Decision 113).
- **"Three notes from 1.99.0"**, recorded at Gate 9.
- **The Flakes table** (AGENTS TEST-013), for any row still Open.
- **"Next phase"**: Gate 10 and the hand jump check.

## Where the files went

Phase 12's papers were in `docs/phase-12/` and the marker page at the top level. Files that no check or rule reads
going forward moved here unchanged (only this phase's marker page and `PHASE_12_CONTEXT.md` got a status line at the
top; the master prompt and the visual guide moved byte for byte). Files a script, a CI check or an AGENTS rule still
reads or keeps up to date moved to live folders, because nothing in `docs/history/` is ever edited (PHASE-002). The
papers in this folder still name files by their old paths; this table says where each one is now.

| Was | Now | Why |
|---|---|---|
| `PHASE_12_BATTLEFIELD_STANDARDIZATION_LOCKED.md` (top level) | this folder | the phase marker; done |
| `docs/phase-12/PHASE_12_MASTER_PROMPT.md`, `PHASE_12_VISUAL_GUIDE.html` | this folder | locked; moved unchanged |
| `docs/phase-12/PHASE_12_PLAN.md`, `PHASE_12_DISCOVERY.md`, `PHASE_12_GATE_2.md`, `PHASE_12_CONTEXT.md` | this folder | the phase's narrative |
| `docs/phase-12/PHASE_12_DECISIONS.md` | this folder | Decisions 1-129, closed; **Decision 130 on is in `docs/decisions/DECISIONS.md`** |
| `docs/phase-12/standards/`, `docs/phase-12/visuals/` | this folder, same sub-folders | the gate proposals and the master prompt's figures (relative links unchanged) |
| `docs/phase-12/inventory/` (card-and-player-state, layers-and-input, look, on-screen, windows-and-messages, card-coverage) | this folder, `inventory/` | the Gate 2 and Gate 3 inventories, dated snapshots |
| `docs/phase-12/register/FINDINGS_CLOSURE.md`, `keywords-rules-vs-forge.json`, `population-summary.json` | this folder, `register/` | the Gate 2 closure, the Gate 1 keyword comparison and the Gate 2 population counts; nothing reads or rewrites them |
| `docs/phase-12/PHASE_12_APPROVED_STANDARDS.md` | `docs/standards/PHASE_12_APPROVED_STANDARDS.md` | binding; AGENTS rules cite its standards ("Phase 12 Standard N") |
| `docs/phase-12/CANVAS_INDEX.md` | `docs/decisions/CANVAS_INDEX.md` | canvas numbers carry on (next Canvas 62) |
| `docs/phase-12/register/RULES_FIDELITY.md`, `RULES_DISCREPANCIES.md`, `CR_RULE_NUMBERS.txt` | `docs/register/` | AGENTS ARCH-007; `scripts/check-rules-fidelity.py` in CI requires every new spec's row and reads the rules index |
| `docs/phase-12/register/behaviour-groups.json`, `coverage-summary.json`, `group-evidence/`, `group-verification.json` | `docs/register/` | the card register and its evidence; `scripts/phase12/evidence.py --check`, `check-groups.py`, `check-group-witness.py`, `pick-representatives.py` read them in CI |
| `docs/phase-12/register/compliance-matrix.json` | `docs/register/` | the catalog's matrix; `scripts/phase12/matrix.py --check` in CI |
| `docs/phase-12/inventory/compliance-matrix.md`, `group-verification.md` | `docs/register/` | generated from the JSON beside them by `matrix.py` and `evidence.py`, and checked by them |

Next numbers when the phase closed: **Decision 130** (`docs/decisions/DECISIONS.md`), **Canvas 62**
(`docs/decisions/CANVAS_INDEX.md`), **spec 0264** (`ROADMAP.md`).
