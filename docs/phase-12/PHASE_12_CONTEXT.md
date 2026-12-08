# Phase 12 — context (read this first)

**Battlefield Standardization.** This is the current-state entry point. Conversation history is
not the source of truth; these files are. Read this file, then the ones it links, at the start of
every session, after any context loss, before asking the owner anything, and before changing code.

Last updated: 2026-12-08 (Gate 1 approved; Gate 2 inventory is next).

## The files

| File | What it is |
|---|---|
| `PHASE_12_MASTER_PROMPT.md` | The owner's master prompt, revision 4. **Controlling document** (Decision 9). Never edited. |
| `PHASE_12_DECISIONS.md` | Every owner decision, numbered, with the owner's words. Added to, never rewritten. |
| `PHASE_12_PLAN.md` | The plan and Gate 1 package (the "first response", master prompt section 13). |
| `PHASE_12_DISCOVERY.md` | Findings so far, numbered, with evidence. Discovery never closes. |
| `PHASE_12_APPROVED_STANDARDS.md` | Not created yet: nothing is approved as a standard before Gate 3. |
| `CANVAS_INDEX.md` | Every canvas: number, version, file, what it asks, decision. |
| `local/notes/phase-12/canvases/` | The canvases (HTML and pictures). On the owner's PC, not on GitHub (Decision 14). |
| `register/` | The register's summary counts and the rules-vs-Forge keyword comparison. The full card file (`population.jsonl`, about 9.5 MB) is rebuilt by the script into `local/notes/phase-12/register/`. |
| `scripts/phase12/` | The read-only scripts that make the register. |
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

- **Gate:** 1 approved 2026-12-08 (Decision 15). **Now: Gate 2, the inventory (read-only).**
- **Code state:** branch `p12` in `.worktrees/p12`, equal to main at 76621859 (1.91.1). No
  production change made. Next spec number: 0169.
- **Done so far (all read-only):**
  - Card population read from the pinned Forge source: 34,465 card files (35,454 faces) and 864
    token files. Register in `register/population.jsonl`, summary beside it.
  - Official rules downloaded (effective 2026-11-06) and its keyword list compared with Forge's.
  - Forge baseline: pinned commit 583714b8 (forge-2.0.16); `local/forge-2.0.16-src` is at that
    commit with a clean tree; one approved patch (0001, Leyline) lives in `forge_patches/`.
  - First look at the battlefield code: 195 files; layer numbers are set in about 90 separate
    places (Finding 1).
- **Order of work:** bugs first, then standard by standard, each released once approved (Decision 13).
- **Waiting on the owner:** nothing.
- **Next authorized action:** Gate 2 inventory (read-only): real
  screenshots of every battlefield component family, the behaviour groups for the card register,
  the message and window inventory, the Phase 11 baseline numbers.

## Coverage counts (refresh when the register is rebuilt)

| | Count |
|---|---|
| Card files / faces | 34,465 / 35,454 |
| Token files | 864 |
| Keyword lines seen on cards (distinct) | 255 |
| Effect kinds / trigger kinds / static kinds / replacement kinds | 194 / 186 / 82 / 34 |
| Accounted for (mapped to a behaviour group) | 0 — groups not built yet (Gate 2) |
| Checked by machine | 0 |
| Seen on screen | 0 |
| Unknown / unsupported | not yet measured |

Last completed partition: population extraction (all card and token files). Next: behaviour groups.

## Open conflicts and questions

2. Word pills: "every pill into the report window" (owner 2026-11-12) versus "least intrusive
   channel" (master prompt section 5). Needs real examples: Gate 5.
3. "No window for the caster" (owner 2026-11-15) and "act on the board" (Amendment 12): kept
   unless a standard says otherwise, then listed for the owner (Decision 7).
5. The Forge integrity check (`scripts/check-integrity.py`) cannot run from a fresh worktree
   (Finding 3). Needs a small fix or a Phase 12 baseline file: plain fix, canvas at Gate 2.
