# 0195 — The test-only battlefield deal

**Status:** Approved by the owner 2026-12-13 (by prompt, "Yes, test-only"), Phase 12 Decision 67.
**Built (on main), not released.** Test-only: nothing a player sees or does changes, so no canvas. *(2026-12-17, a documentation check: released in 1.101.0.)*
**Follows:** spec 0098 (exact test games: the Lab's deal and the server's test switch), Phase 12
Decision 66 (Gate 9 checks all 389 behaviour groups). Plan:
`local/notes/phase-12/gate-9/GROUP_VERIFICATION_PLAN.md`, Batch 0.

## Why

Gate 9 checks every behaviour group by machine and on screen (Decisions 8 and 66). Many groups
need a board that already holds something: the creature an Aura goes on, the permanent a "destroy
target artifact" spell aims at, a counter-carrying card. Spec 0098's deal sets only the opening
hand and the draws, so a check had to play those permanents out first, which costs turns, mana and
a shuffle-dependent game. The owner chose (Decision 67) to let test games start with chosen cards
already on the battlefield, behind the same switch as today's test deals, with no change to
Forge's own files.

## What it does (plain English)

A test game may name, for each player, cards that are on the battlefield before turn 1. They come
out of that player's own deck, untapped, able to attack and tap on turn 1, and nothing triggers
when they arrive (they were "always there"). Real games cannot use it.

## Built

1. **The worker** (`forge-worker/.../game/LabDeal.java`, `GameHost.LabDealer`). `labDeal` gains
   `battlefield: [names]`. When Forge fires `GameEventGameStarted` (after its shuffle, before the
   opening hands), the named cards are taken out of the library (`LabDeal.takeBattlefield`), the
   rest of the deal is arranged as before, and the cards are put onto the battlefield by
   `GameHost.LabDealer.putOntoBattlefield`: Forge's public `GameAction.moveTo` with
   `TriggerHandler.setSuppressAllTriggers` on (what Forge's own puzzle mode,
   `forge.game.GameState.applyToGame`, does), then `setTapped(false)` and `setSickness(false)`.
   Forge applies static abilities at the state check `GameAction.startGame` runs before turn 1.
   The deck must hold the named cards, counted with `hand` and `top` (`LabDeal.problem`).
   No Forge source or patch is touched (VEND-001).
2. **The locks, unchanged.** The worker accepts any `labDeal` only when started with
   `--lab-deal` (WorkerMain's `LAB_DEAL_REFUSED`); the server passes that flag and mounts
   `POST /api/matches/test-deal` only with `PROXIC_TEST_DEALS=true` (spec 0098), which only the
   local and CI compose files set (`scripts/check-test-switch.py`).
3. **The server** (`server/.../match/launch/TestDeals.kt`): `SeatDeal` and `TestDealSeat` carry
   `battlefield`, at most 40 names, none blank; `WorkerFrames.startGameFrame` sends it in
   `labDeal` only when named.
4. **The browser tests** (`frontend/e2e/match-helpers.ts`): `SeatDeal.battlefield`, sent by
   `queueDeal`, so `startAMatch(..., { deal: { host: { battlefield: [...] } } })` works.
5. **The Lab** (`scripts/lab.py`): `Game(..., deal={1: {"battlefield": [...]}})` passes it through.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0195-A | A dealt battlefield is on both seats' first boards, on its owner's side, untapped; the dealt creature may attack on turn 1 | `scripts/check-battlefield-deal.py` (in CI's Lab list), game 1 |
| F-0195-B | Without `--lab-deal` the worker refuses a battlefield-only deal (`LAB_DEAL_REFUSED`), no game | `check-battlefield-deal.py` game 2; `LabDealTest.aBattlefieldOnlyDealIsStillADeal` |
| F-0195-C | With the switch off the route is a 404 for a battlefield deal too | `MatchRoutesTest` "a test deal is refused with the switch off" |
| F-0195-D | The server's frame carries `battlefield` only when named, within its limits | `TestDealsTest` "a dealt battlefield reaches the worker's labDeal, within its limits" |
| F-0195-E | The battlefield cards leave the library; the hand is dealt from what is left; counts checked | `LabDealTest.theBattlefieldCardsLeaveTheLibrary` |

### As built (2026-12-13)

- **Bite tests.** The Lab check against the worker jar from before this change (it ignores the
  field): WRONG, "seat 1's first battlefield is [('Island', 1)]" and no turn-1 attack. The
  server's frame without `battlefield`: `TestDealsTest` fails.
- **Deviation.** A card with an "as this enters, choose" replacement (a chosen colour or type) may
  ask its question during the deal, before the mulligans. Checks of those groups cast the card
  instead of dealing it onto the battlefield.
- **Hidden information.** Unchanged: what is on a battlefield is public, and the rest of the deal
  is spec 0098's.

## Amendments

None.
