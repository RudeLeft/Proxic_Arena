# CLAUDE.md

Read `AGENTS.md` first, every session, before inspecting, planning,
editing, testing, building or playing this project. It is the operating
contract — project locations, work discipline, evidence rules, Forge
boundaries, hidden-information rules, protocol invariants and verification
philosophy — and it maps the rest of the documents.

**Work is one feature at a time**: only on a feature spec the owner has
approved (`docs/features/`, listed in `ROADMAP.md`), or under a locked
phase. **No phase is active**: Phase 15 (the full audit) was accepted by the
owner on 2026-12-29 (Decision 190), version 1.154.1. Phase 14 (sound
effects) starts when the owner says so, after Commander has begun. Phases 0 to 13 and 15 are
finished. See AGENTS.md "Current work". Who applies each Magic rule, and
the proof, is `docs/game/RULES_COVERAGE.md`.
Before calling any change finished, read down "Before a change is
finished" in `docs/development/CODE_MAP.md` (AGENTS PHASE-005).
Read `docs/architecture/PHASE_00_ACCEPTED_DECISIONS.md` before any
production code — it carries the architectural facts Phase 0A
established.

**One play mode only: Open Format** — 60-100 card deck, max 4
copies of a specific card, an optional sideboard of up to 15 (kept only
when a card uses it), unrestricted card pool, 2 players.

**Commander for 2 players is being built** (owner, 2026-12-30, Decision
193) on `docs/features/0310-commander-two-players.md`; no player is offered
it until it is released. Two-Headed Giant is **not built and not offered**.
AGENTS.md FMT-005 draws the
line: a seat model that can hold four is in scope; a game that seats
four is not. See `docs/game/OPEN_FORMAT.md`, FMT-001 and
FMT-005.

This session is scoped to `Proxic_Arena` (this folder) only.

- The previous implementation, `Proxic_Arena_OLD`, was deleted by the
  owner on 2026-12-02 (AGENTS.md ISO-001, retired).
- The Windows Deck Builder was retired by the owner on 2026-12-26 (AGENTS.md
  ISO-002, retired): decks are made on Arena's own Deck Builder page. Its code
  is kept in `RudeLeft/Retired-Proxic-Deck-Builder` on GitHub, which is the
  owner's: never write into it or delete it.
