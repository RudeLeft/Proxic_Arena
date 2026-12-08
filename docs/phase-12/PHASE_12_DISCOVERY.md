# Phase 12 — discovery

Findings, numbered, never renumbered. Each has what was seen, the evidence, who it affects and its
status. Labels follow AGENTS EVID-001: RUN = I ran it here; SOURCE = I read it in the code;
THINK = my reading, not yet proven. Nothing here is approved for change.

## Finding 1 — Layer order is set in about 90 separate places

- **Seen (RUN, 2026-12-08, main 76621859):** the stylesheets under `frontend/src` set `z-index`
  with 38 different numbers (from -2 up to 100000; one with `!important`), and the screen code sets
  `zIndex` in 50 more places. There is no one list that says what sits above what.
- **Why it matters:** this is the likely cause of the owner's report that combat arrows are
  sometimes above a piece and sometimes below it (master prompt section 4). THINK until the arrow
  case itself is reproduced.
- **Affects:** every overlay on the game screen.
- **Status:** open. Belongs to Gate 4 (layers). No change proposed yet.

## Finding 2 — Granted abilities are already sent; the question is where they show

- **Seen (SOURCE):** `forge-worker/.../game/Marks.java` (spec 0085) already sends what a permanent
  has gained (keywords its face doesn't print), "can't be blocked", "lost all abilities", and held
  cards. Keywords are sent too.
- **Why it matters:** "a creature with haste must be recognizable as having haste" may need little
  or no new data, which protects Phase 11. What is missing is likely the on-card display and the
  choice of which abilities show up front (Decision 5). THINK until checked on screen.
- **Status:** open. Belongs to Gate 7 (inspection).

## Finding 3 — The Forge integrity check does not run from a fresh worktree

- **Seen (RUN):** `python -I scripts/check-integrity.py` in `.worktrees/p12` reports "WRONG" for
  the Forge HEAD and the Test Deck hashes, because a fresh worktree has no Forge checkout under
  `spikes/` and the test-deck files differ by line endings. The Forge tree itself is fine: checked
  directly, `local/forge-2.0.16-src` is at the pinned commit 583714b8 with no changes.
- **Why it matters:** master prompt 1A asks for the Forge baseline to be verified before every
  handover and release. The check must be runnable where the work happens.
- **Status:** open. A plain fix (Decision 4): canvas at Gate 2.

## Finding 4 — Nine rule-book keyword abilities have no same-named entry in Forge's keyword list

- **Seen (RUN):** the Comprehensive Rules (effective 2026-11-06) list 194 keyword abilities (rule
  702) and 71 keyword actions (rule 701). Forge's keyword list has 203 entries. Matching by name,
  nine rule-book abilities are not found: Boast, Cleave, Daybound and Nightbound, Exhaust,
  Forecast, Max Speed, Power-up, Solved, Visit.
- **What it means:** THINK: most are built another way in Forge (Daybound and Nightbound are two
  entries; Boast and Exhaust are ability flags), not missing. Each must be traced before it is
  called supported or unsupported.
- **Evidence:** `register/keywords-rules-vs-forge.json`.
- **Status:** open. Gate 2.

## Finding 5 — The population reader's known limits

- **Seen (RUN):** `scripts/phase12/population.py` reads every card and token file. Lines it does not
  classify are comments and deck-building notes (list in `register/population-summary.json`,
  `unparsedLineKeys`). Known weakness: some static-ability kinds inside named sub-abilities are
  counted under triggers (for example "Continuous", "CantBlockBy").
- **Status:** to fix before the behaviour groups are built (Gate 2). Tool only; no game code.

## Not yet looked at (so nobody assumes it was)

Windows and prompts inventory; wording inventory; arrows; the stack; play log; animations; zones;
the real-screen screenshots; Arena's own list of cards it accepts; Phase 11 baseline numbers;
Unfinity stickers; the backlog items in master prompt section 10.
