# Owner decisions (after Phase 12)

The owner's numbered decisions since Phase 12 closed on 2026-12-22. The numbers carry on from Phase 12's record:
Decisions 1-129 are in `docs/history/phases/phase-12/PHASE_12_DECISIONS.md` (frozen, never edited), and the code and
specs cite them as "Phase 12 Decision N" or "Decision N". Each new decision is added at the end, never rewritten:
its number and title, who decided, when and how (by prompt, in chat), the owner's own words, what it approves, and the
canvas it answered (`CANVAS_INDEX.md`, beside this file). A decision approves only what it says; building it still
needs an approved spec (AGENTS "Current work").

**Next free numbers:** Decision 131; Canvas 62 (`docs/decisions/CANVAS_INDEX.md`); spec 0264 (`ROADMAP.md`).

---

## Decision 130 — after the close: the rules list, the history index, and deep dive 7

**Owner, 2026-12-22, by prompt.**

- **The one rules list stays** ("Keep the one rules list"): every new spec still adds its line to
  `docs/register/RULES_FIDELITY.md`, and `scripts/check-rules-fidelity.py` keeps requiring it; AGENTS ARCH-007's
  "(after Phase 12: the spec's own 'Rules' line)" is replaced to match.
- **The history index lists Phase 12** ("Add Phase 12"): one line in `docs/history/README.md`, the only edit to
  history's index, as Phase 11's close made; no history paper is changed.
- **Deep dive 7 now** ("Deep dive 7 now"), before the add-on: a live check of what the six deep dives saw only in code
  and unit tests — choice lists, the stack, casting, attachments, the pile viewer and picture-only cards' names in a
  real game; window placement and the act button at sizes other than 1920 x 1080; deep dive 3's rarely seen windows
  live. Findings go on a canvas for the owner before anything is built.
