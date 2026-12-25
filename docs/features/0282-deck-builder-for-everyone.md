# 0282 — The Deck Builder for every player (Gate A, Decision 158)

**Status:** Built, released in 1.126.0 (2026-12-25). Approved (Decision 158, 2026-12-25). Under the locked Phase 13 paper (Decision 143): Gate A, then
"the Deck Builder button is opened to every player" (Decision 140 Q1).

## What players see

- The **Deck Builder** button in the top bar for every signed-in player, not only administrators.
- The Deck Builder page itself, with everything built in steps 3-9: search, results, the deck column, deck stats,
  decklists in and out, Put in Deck Depot, Print proxies.
- On Deck Depot, **Edit**, **Edit a copy** and **Print proxies** for every player, on the decks they may see today.

Nothing else changes. Each player's working decks stay their own: another player's working deck, or a Depot deck not
shared with them, is still not found (AGENTS CARD-004 and the working-deck rules). Administrators keep exactly what
they have.

## Server

Every Deck Builder route that refuses a non-administrator ("until Gate A") takes any signed-in player instead:
`/api/cards/search*`, the card look-ups, `/api/working-decks*`, Put in Deck Depot, Edit / Edit a copy, and
`/api/print*`. Signed out is still refused. The comments and rule text that say "until Gate A" are brought up to date
(AGENTS CARD-004's gate line, `docs/architecture/DECK_DEPOT.md`).

## Checks

- `deck/WorkingDeckApiTest` and the card search and print tests: a signed-in player who is not an administrator now
  searches, saves, reads, puts in Deck Depot and prints their own deck; another player's working deck and an unshared
  Depot deck are still not found; signed out is refused.
- A browser test signed in as a player (not the admin): the Deck Builder button is in the top bar and opens the page;
  Deck Depot shows Edit and Print proxies on the player's own deck.
