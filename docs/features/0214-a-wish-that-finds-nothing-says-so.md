# 0214 — A wish that finds nothing says so

**Status:** **Approved by the owner 2026-12-16 (by prompt, Canvas 36 Q2 "Sideboard later + report
now"; Phase 12 Decision 88).** **Built (on main), not released.** *(2026-12-17, a documentation check: released in 1.105.0.)*
*(2026-12-21, a documentation check: a release later spec 0215 (Decision 90, 1.106.0) gave decks an
optional sideboard. This spec's sentence still fires for a deck with none; a wish whose sideboard
holds nothing it may take says "... found nothing: your sideboard has no card it can take.", and the
companion note goes only to a deck with no sideboard (`ActionReports` `foundNothingWords`,
`tellCompanions`).)*
**Follows:** the Gate 9 open-groups round (`local/notes/phase-12/gate-9/open-groups-round.md`,
Canvas 36 in `local/notes/phase-12/canvases/canvas-36-open-groups/`); spec 0124 (the ante report,
the game's own report to a deck's owner); spec 0208 (a report to one player alone about their own
card); Decision 59 ("say why").

## Why

An Open Format deck has no sideboard (AGENTS FMT-002). About 62 cards reach "outside the game"
for a card (Burning Wish, Cunning Wish, Research, Mountain Mover, Wizened Arbiter) and 10 are
companions (Lurrus of the Dream-Den), which start outside the game. Today such a card resolves,
finds nothing and goes to its graveyard or exile with nothing on the screen saying why, and a
companion in the deck is silently an ordinary card. The owner chose to keep the cards playable,
say why when they find nothing, and put an optional sideboard on the ROADMAP for after Phase 12.

## What the player sees

RudeLeft casts Burning Wish. It resolves; nothing comes to the hand, and RudeLeft's report window
opens: **"YOU · BURNING WISH / Burning Wish found nothing: this deck has no sideboard."** with
Burning Wish's picture. Burning Wish goes to exile as the card says. Pat is told nothing (it is
RudeLeft's own card, and nothing happened that Pat could see beyond the spell). The game goes on.

The same for Research ("Research found nothing: ..."), Mountain Mover's enters and attack trigger
("Mountain Mover found nothing: ...") and Wizened Arbiter's enters trigger ("Wizened Arbiter found
nothing: ..."; nothing is exchanged with the hand).

A deck holding a companion: once the opening hands are kept, its owner alone reads **"Lurrus of
the Dream-Den can't be your companion: this deck has no sideboard."** with its picture (by its
printing, as the ante report is). It plays as the card it is.

## Scope

In: every card whose effect offers a choice from outside the game (Forge's `Sideboard` zone) and
finds the offer empty because the deck has no sideboard; the companion check at the start of a
game. Out: a sideboard itself (ROADMAP, after Phase 12); ante (spec 0124 already reports it);
Learn (it falls back to the hand, Forge's `Player#learnLesson`: a choice is still offered, so
nothing is missing); the other player's view (told nothing).

## Rules and boundaries

- **No engine change, no rules change.** The worker answers the engine's empty offer exactly as
  before (nothing chosen); it only also tells the player. `MatchController`
  `foundNothingOutside`, called from `chooseSingleCardForZoneChange` (Burning Wish, Cunning Wish,
  Mountain Mover), `chooseCardsForZoneChange` (Research) and `chooseCardsForEffect` (Wizened
  Arbiter's `ChoiceZone$ Sideboard`, read by `choiceZones`): when the offer is empty, the zones
  asked include `Sideboard`, and this player's sideboard is empty. A sideboard search that offers
  cards, a library search that finds nothing (it has its own SEARCH report) and a deck that has a
  sideboard (a subgame's) are not told this.
- **The report** is the standard report window, to the card's own player alone (ReportBook's
  `onlyFor`, as spec 0208's take-back), never to the other player: `ActionReports` kind
  `FOUND_NOTHING`, `foundNothing`, words `foundNothingWords` (Decision 88's sentence);
  `GameHost.foundNothing` keeps the last one for tests. "No window for the caster" (2026-11-15)
  is about windows explaining the other player's effects; this one is about the player's own card,
  as the ante report is.
- **The companion check** (`ActionReports` kind `NO_COMPANION`, `tellCompanions`,
  `noCompanionWords`): made once a game, at its first turn (`releaseAnte`), for each player with no
  sideboard whose own cards hold one with the companion keyword; one picture of each name, by its
  printing, under the report's own ids (never the card's game id: it is in a library or hand), and
  no "out of the game" arrow (it stays in the deck). The engine looks for companions in the
  sideboard alone (`Match#prepareAllZones`, `Player#assignCompanion`), so it offers none.
- Player words: no "Forge" (UI-011); the card's own name; checked by `check-words.mjs`,
  `check-wording.py` and the unit test.
- Hidden information: the companion is named to its owner only (HID-001); the wish report names
  the player's own card, which was public on the stack.

## Rules (ARCH-007)

CR 400.11 and 400.11a (outside the game; the sideboard is outside the game), 100.4 (sideboards),
702.139a and 103.2b (a companion is revealed from outside the game before the game begins). The
game does what the rules say with no cards outside the game: the search finds nothing and the
spell still resolves (its exile happens). Presentation only on the engine's behaviour; no
discrepancy found (RULES_FIDELITY row 0214).

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0214-A | Burning Wish's empty offer from the sideboard: nothing chosen (as before), Alice told "Burning Wish found nothing: this deck has no sideboard.", no failure, nothing asked, no "Forge" | `FoundNothing0214Test` |
| F-0214-B | Research's "up to four" (the several-cards offer, the card as cast: Research) and Mountain Mover's trigger say so too | the same |
| F-0214-C | Wizened Arbiter's choice from `ChoiceZone$ Sideboard` says so | the same |
| F-0214-D | A library search that finds nothing, and a deck with a sideboard, are not told this | the same |
| F-0214-E | The report is Alice's alone, with the card's picture and source | the same |
| F-0214-F | A companion in a deck with no sideboard: told once a game, at the first turn, to its owner alone, one picture per name under the report's ids, no "out of the game" | the same |
| F-0214-G | In a real Lab game: Burning Wish resolves, seat 1's report says it with the card, seat 2 never told, the game goes on to the next turn; Lurrus in seat 1's deck told once to seat 1 alone | Lab `check-found-nothing.py` (`found-nothing` in CI's Lab list) |
| F-0214-H | The four groups' recipes (ZM:Sideboard>Hand, >Library, >Exile, ZM:Hand>Sideboard): the FOUND_NOTHING report from the card, seat 2 never shown its cards | Lab `groups-5` (`check-group-witness.py` reads "found nothing: this deck has no sideboard" as FOUND_NOTHING) |
| F-0214-I | By real clicks on stack B (match-groups.spec.ts, deck `groups-5c`): each of the four cards cast or entering, seat 1's report window with the card, seat 2 with none | `local/notes/phase-12/shots/gate-9-groups/ZM_Sideboard_*`, `ZM_Hand_Sideboard--*` |

Bite checks (TEST-004), 2026-12-16, worker unit tests: the hook removed (F-0214-A, B, C fail); the
"this player's sideboard is empty" condition removed (F-0214-D fails); the companion check not
called (F-0214-F fails); the companion card's "out of the game" kept (F-0214-F fails); the report
made for every reader instead of Alice alone (F-0214-E fails: personal reports reach no one through
`tells`). The Lab checks' own planted traces: `check-found-nothing.py --self-test` (11 cases).

## As built (2026-12-16) -- what was built, not a change to the spec

- **Worker.** `MatchController` (`foundNothingOutside`, `choiceZones`), `ActionReports`
  (`FOUND_NOTHING`, `NO_COMPANION`, `foundNothing`, `tellCompanions`, `foundNothingWords`,
  `noCompanionWords`), `GameHost` (`foundNothing`, `lastFoundNothing`).
- **Tests and tools.** `FoundNothing0214Test`; `scripts/check-found-nothing.py` (Lab, with
  `ci/lab-durations.json`'s entry); `check-group-witness.py` `REPORT_VERBS` (FOUND_NOTHING,
  NO_COMPANION); four recipes in `scripts/phase12/recipes/groups-5.json` and their deck
  `protocol/fixtures/groups-5c` (CI builds `Test Deck/groups-5c-deck.zip`).
- **No page change.** The report window draws the new kinds as it draws every report.
