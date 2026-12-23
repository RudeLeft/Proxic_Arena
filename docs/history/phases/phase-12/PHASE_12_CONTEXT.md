# Phase 12 — context (read this first)

**Phase 12 is COMPLETE** (accepted by the owner 2026-12-22, Decision 129 Q1; 1.119.0). This file is
history from here on and is not the current state: read `PHASE_12_EXIT_GATE.md` beside it, then AGENTS
"Current work". The standards, registers and canvas index named below moved to live places (the exit
gate's table).

**Battlefield Standardization.** This is the current-state entry point. Conversation history is
not the source of truth; these files are. Read this file, then the ones it links, at the start of
every session, after any context loss, before asking the owner anything, and before changing code.

Last updated: 2026-12-22 (Decision 129 from Canvas 61, spec 0263; Decisions to 129; Canvases to 61). Earlier: 2026-12-22 (Decisions 126-128, Canvases 58-60; 1.118.0 = specs 0258-0261; spec 0262 from Decision 128; Decisions to 128; Canvases to 60). Earlier: 2026-12-21 (Decision 125 and specs 0258-0260 from Canvas 57; 1.117.0 = spec 0257; 1.116.0 = spec 0256; Decisions to 124; Canvases to 57). Earlier: 2026-12-20 (1.115.0 = spec 0255; 1.114.0 = spec 0254; 1.113.0 = spec 0253). Earlier: 2026-12-19 (1.112.0 = specs 0249-0252; 1.111.1 = spec 0248; 1.111.0 = specs 0236-0247; Gate 9 closed; Decisions to 118; Canvases to 49). Earlier: 2026-12-18 (1.110.0 = specs 0226, 0231-0235); 2026-12-18 (1.109.0 = specs 0184d, 0225, 0227-0230); 2026-12-17 (spec 0224, after the second analysis Decision 95 S8 asks for: 1.108.0 released 2026-12-17 (specs 0220-0224); Decisions 1-95 and Canvases 1-40 recorded; Gate 9's 389 groups all accounted for); 2026-12-12 (1.99.0 = specs 0189-0193, Decisions 57-65; Gate 9 in progress); 2026-12-10 (1.94.0 = spec 0171; Gate 5, Decisions 29-34; spec 0172 in 1.95.0).

## The files

| File | What it is |
|---|---|
| `PHASE_12_MASTER_PROMPT.md` | The owner's master prompt, revision 4. **Controlling document** (Decision 9). Never edited. |
| `PHASE_12_VISUAL_GUIDE.html` | The owner's visual guide from the same package (revision 4), which the master prompt links to; added beside it 2026-12-22 (owner, by prompt) so that link opens. Never edited. |
| `PHASE_12_DECISIONS.md` | Every owner decision, numbered, with the owner's words. Added to, never rewritten. |
| `PHASE_12_PLAN.md` | The plan and Gate 1 package (the "first response", master prompt section 13). |
| `PHASE_12_GATE_2.md` | The Gate 2 package: what the inventory found, the register, protections, on-screen results, the first bug batch, priorities. |
| `PHASE_12_DISCOVERY.md` | Findings so far, numbered, with evidence. Discovery never closes. |
| `inventory/` | Gate 2 inventories: windows and messages, layers and input, card and player state, card coverage, on-screen check, each a `.md` (plain English), most with a `.json` (machine; card coverage's data is in `register/`); `compliance-matrix.md` and `group-verification.md` are made from `register/*.json` by `scripts/phase12/matrix.py` and `evidence.py`. |
| `PHASE_12_APPROVED_STANDARDS.md` | Only approved standards, each with its decisions: Standards 1-7 (layers and input, look, words, clicks, casting and the stack, card information, pages), brought up to date through Decision 129 (the file's header says which decisions, when), and how they are checked. |
| `standards/` | Standard proposals per gate (`GATE_4_LAYERS_PROPOSAL.md` first). |
| `CANVAS_INDEX.md` | Every canvas: number, version, file, what it asks, decision. |
| `local/notes/phase-12/canvases/` | The canvases (HTML and pictures). On the owner's PC, not on GitHub (Decision 14). |
| `register/` | The register's summary counts and the rules-vs-Forge keyword comparison. The full card file (`population.jsonl`, about 9.5 MB) is rebuilt by the script into `local/notes/phase-12/register/`. |
| `scripts/phase12/` | The read-only scripts that make the register: `population.py` (reads the card files), `groups.py` (behaviour groups), `backlog.py` (status counts). Run order and arguments are in `inventory/card-coverage.md`. |
| `local/notes/phase-12/rules/` | Official Comprehensive Rules, effective 2026-11-06 (Decision 11). On the owner's PC. |
| `visuals/` | The master prompt's figures. Illustrative only, not designs. The interactive guide (`PHASE_12_VISUAL_GUIDE.html`) is beside the master prompt in `docs/phase-12/`. |

These records are in `docs/phase-12/`, on GitHub with the code (Decision 14). The top-level
`PHASE_12_BATTLEFIELD_STANDARDIZATION_LOCKED.md` says the phase is active and points here.

## Non-negotiable rules (short form; the master prompt is the authority)

- Battlefield only. One approved exception: Unfinity sticker decks, deck acceptance too (Decision 2).
- Discovery first. The prompt's figures and proposed solutions are ideas, not approved designs.
- Forge is read-only. A patch needs its own owner approval, goes in `forge_patches/`, well
  documented (Decision 6; AGENTS VEND-001..005).
- Official Magic rules are the standard for correctness. The screen never invents, skips or
  automates a choice.
- Every card, ability and mechanic accounted for; verify method = Decision 8 (three labels).
- Every change: a numbered canvas ("Canvas 14", "Canvas 14 v2"; Decision 1) and explicit owner
  approval before any production edit. Plain bugs: one fix shown, no invented options (Decision 4).
  Batches allowed when every change is listed (Decision 3).
- Keep what passes; list any earlier decision a standard would overturn (Decision 7).
- Phase 10 (nothing jumps) and Phase 11 (speed numbers) hold. UI-006/007 screens and browsers,
  UI-008 picture sizes.
- Jump checks targeted only; full run only when the owner asks (Decision 10).
- Owner questions: by prompt, plain English, canvas named beside each question (AGENTS ESC-001).
- No release without the owner's OK. No "Forge" in player text.

## Where things stand

- **Gate (2026-12-19): Gates 1-9 done (Gate 9, the evidence, closed by Decision 112 after 1.111.0); Gate 10 (the owner's
  play-through and acceptance) skipped for now, the owner's later phase covers it (Decision 96).** The unknown list is
  empty: its last 24 cards were worked through (`scripts/check-worked-cards.py`; 11 new groups, BG-390 to BG-400), and
  the game bugs they and the third deep dive found are fixed (Decision 103, specs 0236-0247).
  All 400 behaviour groups accounted for -- 385
  verified (machine PASS and seen on screen: 367 live, 18 replay; Decisions 66 and 67; the nine
  replay groups with a target or cost, and BG-125 and BG-177 with a clicked cost, reshot live by
  Decision 98 S3 A; BG-122, BG-175 and BG-176, which spec 0226's recipe-reading replay guard
  found, reshot live by spec 0226) and 15 with
  the owner's disposition (Decision 88's 14 groups Open Format can't reach, and BG-179, which waits
  for Commander); 0 open, 0 defects (BG-394, BG-395, BG-397 and BG-400 fixed by spec 0236, BG-398,
  Rainbow Dash's coolness, by spec 0242) (`inventory/group-verification.md`, generated by
  `scripts/phase12/evidence.py`). The Gate 2 findings closure (`register/FINDINGS_CLOSURE.md`) has
  0 open and none partly fixed (L-15's paddings by spec 0226). The second analysis Decision
  95 S8 asks for is in `local/notes/phase-12/second-analysis/REPORT.md` (on the owner's PC); spec
  0224 did its items that need no owner choice.
- **Gate history:** 2 approved 2026-12-09 (Decision 16). Gate 4 approved 2026-12-09 (Decisions 18-22, Standard 1). Gate 3 approved 2026-12-10 (Decisions 24-27, Standard 2). Gate 5 approved (Decisions 29-34, Standard 3). Gate 6 approved 2026-12-11 (Decision 44, Standard 4); Gate 7a approved (Decision 48, Standard 5); Gate 7 approved 2026-12-11 (Decisions 49-52, Standard 6). Gate 8 (build plan and specs) done by specs 0169-0193. Gate 9 (evidence) from 2026-12-12: Decisions 66-95, Canvases 22-40, specs 0194-0224.
- **Code state:** 1.119.0 released 2026-12-22 (specs 0262 and 0263: deep dive 6's buttons, icon scale, close-up and "This turn"; the wrap-up's catalog windows, rule markings and pages standard). 1.118.0 released 2026-12-22 (specs 0258-0261: Canvas 57's game screen, pages, tests and code; the stack strip gone; picture-only cards named; no screen-reader code). 1.117.0 released 2026-12-21 (spec 0257: no "+N more", what is folded away is named); 1.116.0 released 2026-12-21 (spec 0256: the battlefield check -- the Next label under the act button, Chat & Log, steady rows and piles, the faults found); 1.115.0 released 2026-12-20 (spec 0255: the act button standard, AGENTS UI-020); 1.114.0 released 2026-12-20 (spec 0254: the fire attack arrow, the owner's tap sign and act-button pictures, paying under the ability's card, a "This turn" button); 1.113.0 released 2026-12-20 (spec 0253, the owner's play-through fixes); 1.112.0 released 2026-12-19 (specs 0249-0252); 1.111.1 the same day (spec 0248); 1.111.0 the same day (specs 0236-0247). Phase 12 releases: 1.92.0 (0169), 1.93.0 (0170), 1.94.0 (0171), 1.95.0 (0172), 1.96.0 (0173), 1.97.0 (0174-0187), 1.98.0 (0188), 1.99.0 (0189-0193), 1.100.0 (0194, 0196, 0197), 1.101.0 (0195, 0198-0203), 1.102.0 (0204-0206), 1.103.0 (0207-0210b), 1.104.0 (0211, 0212), 1.105.0 (0213, 0214), 1.106.0 (0215-0217), 1.107.0 (0218, 0219), 1.108.0 (0220-0224), 1.109.0 (0184d, 0225, 0227-0230), 1.110.0 (0226, 0231-0235), 1.111.0 (0236-0247), 1.112.0 (0249-0252), 1.113.0 (0253), 1.114.0 (0254), 1.115.0 (0255), 1.116.0 (0256), 1.117.0 (0257), 1.118.0 (0258-0261). Forge pin forge-2.0.16 (583714b8) with patches 0001 and 0003 (spec 0217).
- **Next numbers:** spec 0264; Canvas 62; Decision 130 (2026-12-22: Canvas 61, wrapping up Phase 12, answered, Decision 129, spec 0263; Phase 12 closes after 1.119.0). (2026-12-22: Canvas 60, deep dive 6, answered, Decision 128, spec 0262). *(2026-12-21: Canvas 57 (deep dive 5) answered, Decision 125;
  specs 0258 (game screen), 0259 (pages and Lobby) and 0260 (tests, code, server). 2026-12-22: Canvas 58, Decision 126,
  spec 0261 (the stack card's line of words goes); Canvas 59, Decision 127 (a picture-only card names itself in a hover
  note, built in spec 0260 part 2c). All four built and on main, not yet released.)* *(2026-12-22: all four released in 1.118.0.)*
- **Done so far (all read-only):**
  - Card population read from the pinned Forge source: 34,465 card files (35,454 faces) and 864
    token files. The register (`population.jsonl`) is rebuilt into `local/notes/phase-12/register/`; its summary is `register/population-summary.json`.
  - Official rules downloaded (effective 2026-11-06) and its keyword list compared with Forge's.
  - Forge baseline: pinned commit 583714b8 (forge-2.0.16); `local/forge-2.0.16-src` is at that
    commit with a clean tree; approved patches in `forge_patches/`: 0001 (Leyline) and 0003 (combat
    tax refund, Decision 82, spec 0217).
  - First look at the battlefield code: 195 files; layer numbers are set in about 90 separate
    places (Finding 1).
  - 2026-12-09: four code inventories written (Finding 6: 66 findings, 11 high) and the card
    register's first real version built (Finding 7: 389 behaviour groups, 24 unknown, 93
    unsupported, 406 excluded).
- **Order of work:** bugs first, then standard by standard, each released once approved (Decision 13).
- **Waiting on the owner (2026-12-22):** nothing. The owner was told before 1.118.0 that Space Beleren's sectors are grouped
  but still asked one creature at a time (Decision 125 S4's fallback B; spec 0258's as-built note), and said to release.
  (Decision 98 S5 A's picture count was given: Decision 100.)
- **Best-effort browsers checked by hand (AGENTS UI-007): done 2026-12-17.** The owner checked
  Brave, Opera and Vivaldi on 1.107.0 and reported them good ("The browser check appears to be
  good"). The jump-check hand check moves to the owner's later phase, beside the play-through
  (Decision 97).
- **What remains of Phase 12:** nothing to build: 1.119.0 (specs 0262 and 0263, and the documentation passes since
  1.118.0, Decision 129 Q2) was released 2026-12-22, and Phase 12 is accepted and closes with it (Decision 129 Q1,
  replacing Decision 97's "stays open"); its papers moving to `docs/history/` is separate work. Gate 10 (the owner's play-through) and the hand jump check are the first items of the owner's later
  phase (Decisions 96 and 129). The third deep dive's remainder is paused
  (Decision 104). The small faults left over, none holding a gate, are
  fixed in spec 0248 (1.111.1).
- **Side gate 7a (Decisions 45-47): casting and the stack.** Answered on Canvas 11 and 11 v2; Gate 7a approved (Decision 48); Standard 5 built in specs 0174, 0179, 0181, 0181b, 0184. Gate 7 (card information): APPROVED 2026-12-11 (Standard 6, Decisions 49-52), built in specs 0178, 0182, 0185-0187. Later changes (Decisions 56-95) are written into `PHASE_12_APPROVED_STANDARDS.md`.
- **Real-screen check done** (Finding 8): 188 screenshots in `local/notes/phase-12/shots/`, results in `inventory/on-screen.md`.
- **Phase 11 baseline on this build:** taken 2026-12-09 into `local/notes/phase-12/baseline/1.91.1-stack-b/` (redraw-bench, redraw-game, repaint, busy-board; 3 runs each). Compare every Phase 12 build against it with `node ci/measure.mjs compare <after>/<measure> --against <that>/<measure>`. The last closure comparison is 1.102.0 against 1.92.0 (`local/notes/phase-12/gate-9/speed/closure/`); nothing measured since (second analysis, finding 1). *(2026-12-22, a documentation check: since measured: main
  (b8f99375) against 1.92.0 on 2026-12-17, `SPEED_main_vs_1.92.0.md` in the same folder (no budget fails; renders per board
  update +36..44%), and spec 0225's four fixes before and after, `SPEED_0225.md` (Decision 98 S1 A).)*
- **Next authorized action (2026-12-22):** documentation passes until one finds nothing (Decision 129 Q9); specs 0262 and
  0263 are built and released in 1.119.0 (Decision 129 Q2), and Phase 12's papers move to `docs/history/` (Decision 129 Q1).
  Gate 10 is in the owner's later phase.

## Coverage counts (refresh when the register is rebuilt)

| | Count |
|---|---|
| Card files / faces | 34,465 / 35,454 |
| Token files | 864 |
| Keyword lines seen on cards (distinct) | 255 |
| Effect kinds / trigger kinds / static kinds / replacement kinds | 195 / 141 / 97 / 38 |
| Behaviour groups | 400 |
| Accounted for (mapped to behaviour groups) | 34,011 cards (35,000 faces) + 864 tokens |
| Unknown | 0 (24 until 2026-12-18, worked through by hand) |
| Unsupported | 0 (the 93 sticker scripts until 2026-12-22: the 45 cards that use stickers play since spec 0218, 1.107.0, and are accounted; the 48 sheets are excluded) |
| Excluded (Forge variant cards Arena never offers as deck cards) | 454 (406 variant cards + 48 sticker sheets) |
| Behaviour groups checked by machine (PASS) | 385 of 400 |
| Behaviour groups seen on screen | 385 of 400 (367 live, 18 replay) |
| Behaviour groups verified / defect / owner-decided / open | 385 / 0 / 15 / 0 |
| Accounted cards verified (all their groups verified) | 34,003 of 34,011 |

As of 2026-12-22 (1.118.0): the register was first built 2026-12-09 and
rebuilt 2026-12-18 for the 24 cards and 2026-12-22 for spec 0218's stickers (the Forge pin is unchanged, so the population holds). The checked counts are Gate 9's, from `inventory/group-verification.md`
(`scripts/phase12/evidence.py`, from `register/group-evidence/`).

## Open conflicts and questions

2. Word pills vs least intrusive channel: SETTLED by Decision 30 (every report waits for CLOSE,
   in a column at the top left).
3. "No window for the caster" (owner 2026-11-15) and "act on the board" (Amendment 12): kept
   unless a standard says otherwise, then listed for the owner (Decision 7).
5. The Forge integrity check (`scripts/check-integrity.py`) cannot run from a fresh worktree
   (Finding 3). Needs a small fix or a Phase 12 baseline file: plain fix, canvas at Gate 2.
   *(2026-12-21, a documentation check: SETTLED: fixed as B7 of the first bug batch, spec 0169 (Canvas 3, Decision 17),
   released in 1.92.0.)*
6. The two 1.99.0 notes the 2026-12-12 version of this file waited on: SETTLED by Decision 66
   ("Leave it": the stack-pile pointer) and Decision 86 F-C (the report column kept).
