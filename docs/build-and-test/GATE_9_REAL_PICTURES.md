# Gate 9 shots with real card pictures (local only)

The card groups' shots (`frontend/e2e/match-groups.spec.ts`), called Gate 9, play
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

The pictures are made the way Arena takes them: WebP, quality 90, full size (Arena makes its own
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

## Rules

- Packages with real pictures are Wizards artwork: they live under `local/`
  (git-ignored) and are never committed (AGENTS.md GIT-001), never written
  into `protocol/fixtures/` or `Test Deck/`.
- No CI deck uses `--pictures`: `node ci/tests/ci-decks.mjs --self-test` fails if a
  deck of `ci/tests/decks.json` does.
- `--pictures` must never change what the script builds without it: CI's decks
  depend on that, byte for byte.
