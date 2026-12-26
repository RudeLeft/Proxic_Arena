# 0295 — The Windows Deck Builder is retired (Phase 13, Step 16)

**Status:** Built, released in 1.137.0 (2026-12-26). Approved (Decision 171, 2026-12-26), under the locked Phase 13 paper (Decision 143). Nothing a
player sees changes, so it has no release of its own.

## What it is

- The owner signed the "nothing missing" checklist (`docs/phase-13/NOTHING_MISSING.md`), which retires the app.
- Everything of it that players saw, and the server's routes for it, went in 1.134.0 (spec 0291).
- This spec retires AGENTS ISO-002 and says so in `CLAUDE.md`, `README.md` and the deck package papers.
  `scripts/check-integrity.py` no longer looks at the app's folder, so archiving it breaks nothing.

The owner archives the app's folder and repository. Arena never writes into them or deletes them.

## Checks

| Id | What | Where |
|---|---|---|
| F-0295-A | The integrity check passes without the app's folder | `scripts/check-integrity.py` |
| F-0295-B | The removed routes answer as any unknown one | `DecodedPathTest` (spec 0291) |
