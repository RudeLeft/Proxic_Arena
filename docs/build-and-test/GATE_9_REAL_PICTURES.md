# Gate 9 shots with real card pictures (local only)

The Gate 9 group shots (`frontend/e2e/match-groups.spec.ts`, Phase 12) play
with decks built by `scripts/decks/make-ci-deck.mjs`, which draws every card as a
solid colour block. That is right for CI, which has no card artwork, but the
owner cannot tell one block from another in a screenshot. This option puts
the real pictures in, for local shots only.

## Build a batch's deck with real pictures

From the main checkout:

```text
node scripts/decks/make-ci-deck.mjs --pictures "Test Deck/Testing Deck/real_cards" local/group-decks/groups-3-pictures.zip protocol/fixtures/groups-3
```

Change the `3` (both places) for another batch. Each card whose name has a
picture in the folder (`Opt [J25].png`: the name before ` [SET]`; a two-faced
card by its front face) gets that picture; every other card keeps its colour
block. The script prints how many names it found.

The pictures are made the way the retired Windows Deck Builder sent them
(Arena specs 0147 and 0165): WebP, quality 90, full size (Arena makes its own
table copy), see-through corners filled with the card's border colour. Pillow
does the encoding, so `python` with Pillow must be on the PATH
(`PROXIC_PYTHON` names another).

## Play the batch with it

Add `PROXIC_GROUP_DECKS=<main checkout>/local/group-decks` to the usual
`match-groups.spec.ts` command. The spec then takes `groups-N-pictures.zip`
from that folder instead of `Test Deck/groups-N-deck.zip`. The name differs on
purpose: the deck is named after its package file, and the spec reuses a deck
the host already holds by that name, so a stack that played the batch with
colour blocks would otherwise keep them. Without the variable nothing changes.

Seen working 2026-12-13: batch 3's EF-SCRY on stack B showed Opt's real art
on the stack and the real Island in the scry window and on the battlefield
(`local/notes/phase-12/shots/gate-9-groups/pictures-check/`).

## Rules

- Packages with real pictures are Wizards artwork: they live under `local/`
  (git-ignored) and are never committed (AGENTS.md GIT-001), never written
  into `protocol/fixtures/` or `Test Deck/`.
- No CI deck uses `--pictures`: `node ci/tests/ci-decks.mjs --self-test` fails if a
  deck of `ci/tests/decks.json` does.
- Without `--pictures` the script builds exactly what it built before: all
  of CI's decks (then listed in `ci.yml`, now in `ci/tests/decks.json`) were built with the old and new script and compared
  byte for byte when the option was added.
