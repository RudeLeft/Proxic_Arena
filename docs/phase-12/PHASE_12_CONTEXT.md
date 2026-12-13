# Phase 12 — context (read this first)

**Battlefield Standardization.** This is the current-state entry point. Conversation history is
not the source of truth; these files are. Read this file, then the ones it links, at the start of
every session, after any context loss, before asking the owner anything, and before changing code.

Last updated: 2026-12-12 (1.99.0 released 2026-12-12 = specs 0189-0193, Decisions 57-65; Gates 1-8 done; Gate 9 (evidence) in progress). Earlier: 2026-12-10 (1.94.0 = spec 0171; Gate 5, Decisions 29-34; spec 0172 in 1.95.0).

## The files

| File | What it is |
|---|---|
| `PHASE_12_MASTER_PROMPT.md` | The owner's master prompt, revision 4. **Controlling document** (Decision 9). Never edited. |
| `PHASE_12_DECISIONS.md` | Every owner decision, numbered, with the owner's words. Added to, never rewritten. |
| `PHASE_12_PLAN.md` | The plan and Gate 1 package (the "first response", master prompt section 13). |
| `PHASE_12_GATE_2.md` | The Gate 2 package: what the inventory found, the register, protections, on-screen results, the first bug batch, priorities. |
| `PHASE_12_DISCOVERY.md` | Findings so far, numbered, with evidence. Discovery never closes. |
| `inventory/` | Gate 2 inventories: windows and messages, layers and input, card and player state, card coverage, on-screen check. Each has a `.md` (plain English) and a `.json` (machine). |
| `PHASE_12_APPROVED_STANDARDS.md` | Only approved standards, each with its decisions: Standards 1-6 (layers and input, look, words, clicks, casting and the stack, card information), brought up to date with Decisions 56-65. |
| `standards/` | Standard proposals per gate (`GATE_4_LAYERS_PROPOSAL.md` first). |
| `CANVAS_INDEX.md` | Every canvas: number, version, file, what it asks, decision. |
| `local/notes/phase-12/canvases/` | The canvases (HTML and pictures). On the owner's PC, not on GitHub (Decision 14). |
| `register/` | The register's summary counts and the rules-vs-Forge keyword comparison. The full card file (`population.jsonl`, about 9.5 MB) is rebuilt by the script into `local/notes/phase-12/register/`. |
| `scripts/phase12/` | The read-only scripts that make the register: `population.py` (reads the card files), `groups.py` (behaviour groups), `backlog.py` (status counts). Run order and arguments are in `inventory/card-coverage.md`. |
| `local/notes/phase-12/rules/` | Official Comprehensive Rules, effective 2026-11-06 (Decision 11). On the owner's PC. |
| `visuals/` | The master prompt's figures. Illustrative only, not designs. The interactive guide (`PHASE_12_VISUAL_GUIDE.html`) is in `local/notes/phase-12/`. |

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

- **Gate (2026-12-12): Gates 1-8 done; Gate 9 (evidence) in progress; Gate 10 (the owner's
  play-through and acceptance) after it.** Gate 6 approved 2026-12-11 (Decision 44, Standard 4);
  Gate 7a approved (Decision 48, Standard 5); Gate 7 approved 2026-12-11 (Decisions 49-52,
  Standard 6); Gate 8 (build plan and specs) done by specs 0169-0193, released in 1.92.0-1.99.0;
  the 1.97.0 release review and the owner's screenshot comments after it are Decisions 56-65
  (Canvases 14-21). The Gate 9 audit is in `local/notes/phase-12/gate-9/GATE_9_EVIDENCE_DRAFT.md`
  (on the owner's PC).
- **Gate history:** 2 approved 2026-12-09 (Decision 16). Gate 4 approved 2026-12-09 (Decisions 18-22, Standard 1). **Spec 0169 released in 1.92.0; spec 0170 (Standard 1) released in 1.93.0. Gate 3 approved 2026-12-10 (Decisions 24-27, Standard 2: the look). Spec 0171 (Standard 2) released in 1.94.0 (Decision 28 on Canvas 8 settled its paying-sign colours). Gate 5 (words) answered 2026-12-10 (Decisions 29-33, Standard 3); Gate 5 approved (Decision 34); spec 0172 (Standard 3) released in 1.95.0.**
- **Code state:** main at 1.99.0, released 2026-12-12 (specs 0189-0193; tag v1.99.0 at b71b76c0, 2026-12-11 22:32 Pacific, the CHANGELOG's date). 1.97.0 (specs
  0174-0187, Standards 4-6) and 1.98.0 (spec 0188) released 2026-12-11. Decisions 1-65 and
  Canvases 1-21 are recorded. Next spec number: 0194; next canvas: Canvas 22; next decision: 66.
- **Done so far (all read-only):**
  - Card population read from the pinned Forge source: 34,465 card files (35,454 faces) and 864
    token files. Register in `register/population.jsonl`, summary beside it.
  - Official rules downloaded (effective 2026-11-06) and its keyword list compared with Forge's.
  - Forge baseline: pinned commit 583714b8 (forge-2.0.16); `local/forge-2.0.16-src` is at that
    commit with a clean tree; one approved patch (0001, Leyline) lives in `forge_patches/`.
  - First look at the battlefield code: 195 files; layer numbers are set in about 90 separate
    places (Finding 1).
  - 2026-12-09: four code inventories written (Finding 6: 66 findings, 11 high) and the card
    register's first real version built (Finding 7: 389 behaviour groups, 24 unknown, 93
    unsupported, 406 excluded).
- **Order of work:** bugs first, then standard by standard, each released once approved (Decision 13).
- **Waiting on the owner (2026-12-12):** the Gate 9 package, once its evidence is gathered; and
  two notes from 1.99.0 recorded for the owner: the stack-pile pointer arrow over the strip text of
  the card behind (spec 0190 "As built / open", awaiting owner) and the report column covering a
  choosable land (spec 0191 "As built / open"). The "→ battlefield" tag wrap under a report card is
  a plain bug, recorded in spec 0191. (Was, 2026-12-11: nothing; Gate 6 approved, spec 0173
  released in 1.96.0.)
- **Side gate 7a (Decisions 45-47): casting and the stack.** Answered on Canvas 11 and 11 v2; Gate 7a approved (Decision 48); Standard 5 built in specs 0174, 0179, 0181, 0181b, 0184. Gate 7 (card information): APPROVED 2026-12-11 (Standard 6, Decisions 49-52), built in specs 0178, 0182, 0185-0187. Standards 4-6 released together in 1.97.0; their later changes (Decisions 56-65) in 1.98.0 and 1.99.0, written into `PHASE_12_APPROVED_STANDARDS.md`.
- **Raised by the owner 2026-12-09, for Gate 6 (clicks): "where question windows point".** The owner's
  case: equip Bonesplitter (turn 7) and the window points at the empty stack. Today a window about a
  card on the table sits beside it only if it clears the stack column, the cards the question needs
  clicked and the table edge (`anchorByCard`, spec 0057 item 6); otherwise it falls back to the stack's
  spot and points there even when the stack is empty. Cards at the front line's right end (spec
  0163/0164, e.g. equipment) never pass. **Scope (owner): every window that points, not this one**
  -- the question, choice, number, name, choose-one, dice, sector, sprocket, crank, dungeon, trigger
  confirm and copy-target windows, and the action pop-up -- for every place the card can be: hand,
  middle of the table, table edge, the right-end column, the stack, a card being cast, and a question
  about no card at all. The standard says what each points at, and what happens when there's no room.
  Canvas owed at Gate 6 with real-screen cases.
- **Real-screen check done** (Finding 8): 188 screenshots in `local/notes/phase-12/shots/`, results in `inventory/on-screen.md`.
- **Phase 11 baseline on this build:** taken 2026-12-09 into `local/notes/phase-12/baseline/1.91.1-stack-b/` (redraw-bench, redraw-game, repaint, busy-board; 3 runs each). Compare every Phase 12 build against it with `node ci/measure.mjs compare <after>/<measure> --against <that>/<measure>`.
- **Next authorized action (2026-12-12):** Gate 9, the evidence: the records brought up to date
  (this file, the standards file), the checks that had a gap (the hidden-information check's
  face-down states and keywords; a bite test for spec 0190's hidden-cast guard), then the speed
  comparison against the 1.91.1 baseline, the findings closure table and the register's first
  machine checks, then the Gate 9 package for the owner. Was (2026-12-09): finish Gate 2.

## Coverage counts (refresh when the register is rebuilt)

| | Count |
|---|---|
| Card files / faces | 34,465 / 35,454 |
| Token files | 864 |
| Keyword lines seen on cards (distinct) | 255 |
| Effect kinds / trigger kinds / static kinds / replacement kinds | 195 / 141 / 97 / 38 |
| Behaviour groups | 389 |
| Accounted for (mapped to behaviour groups) | 33,942 cards (34,931 faces) + 864 tokens |
| Unknown | 24 cards (named in `register/coverage-summary.json`) |
| Unsupported (stickers, in scope by Decision 2) | 93 |
| Excluded (Forge variant cards Arena never offers) | 406 |
| Checked by machine | 0 |
| Seen on screen | 0 |

Still true on 2026-12-12 (1.99.0): no Phase 12 spec has updated the register yet; the Forge pin is
unchanged, so the population still holds. Last completed partition: behaviour groups over the whole population (2026-12-09). Next: tie the
Mechanics Lab's scenarios to groups (first machine checks), then on-screen checks per group.

## Open conflicts and questions

2. Word pills vs least intrusive channel: SETTLED by Decision 30 (every report waits for CLOSE,
   in a column at the top left).
3. "No window for the caster" (owner 2026-11-15) and "act on the board" (Amendment 12): kept
   unless a standard says otherwise, then listed for the owner (Decision 7).
5. The Forge integrity check (`scripts/check-integrity.py`) cannot run from a fresh worktree
   (Finding 3). Needs a small fix or a Phase 12 baseline file: plain fix, canvas at Gate 2.
