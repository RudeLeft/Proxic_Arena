# 0219 — The Lab's test dice

**Status:** **Approved by the owner 2026-12-17 (by prompt, "Build test dice (Recommended)"; Phase 12
Decision 93).** **Built (on main), not released.** *(2026-12-17, a documentation check: released in 1.107.0.)*
**Follows:** the Gate 9 open-groups round (BG-205 and BG-291 were the last two open groups); spec
0098 (the test-deal switch); spec 0195 (the deal's battlefield); Phase 8 Amendment 3 (Contraption
and Attraction decks).

## Why

Two Gate 9 groups already play in real games but could not be checked: **BG-205** (Goblin
Slingshot: which Contraption Wrench-Rigger assembles is the shuffle's, one in fifteen in a legal
deck) and **BG-291** (Pick-a-Beeble: the prize is claimed only on lucky die rolls). The Lab could
deal hands and libraries but not the Contraption or Attraction deck, nor a die. The owner chose a
test-only way for the Lab to fix the dice and the random picks; games themselves do not change.

## What it does

A Lab scenario (or a browser test, through the test-deal route) may name, per seat, in its deal:

- `contraptions`: the top of that seat's Contraption deck, in order, after Forge shuffled it;
- `attractions`: the top of that seat's Attraction deck, the same way;
- `dice`: the game's next die results, in order, whoever rolls them (`"d6:6"`: a six-sided die
  showing 6); after the last one the dice are fair again.

Example: Pick-a-Beeble's recipe opens Pick-a-Beeble and Concession Stand with Step Right Up, and
fixes `["d6:6", "d6:6"]`: on the next turn the roll to visit shows 6 (every Attraction lights on
6) and Pick-a-Beeble's own visit roll shows 6, so it has six luck counters and the prize is claimed
on the first visit.

## How the dice are fixed (no Forge patch, VEND-001)

Forge draws every random number from `forge.util.MyRandom`. Its public `setRandom(Random)` ("used
for deterministic simulation"; Forge's own simulators use it) puts another source behind it. The
worker's `LabDice` is that source: every draw is fair (`SecureRandom`, Forge's own default) except
a die roll the deal fixed. A die roll is recognised by name on the call stack
(`RollDiceEffect.rollAction`, where Forge rolls each die as `nextInt(sides) + 1`), and the number
handed to Forge's counting `Random` is the one for which `nextInt(sides)` gives the planned face
(`LabDice.draw`, `java.util.Random`'s documented algorithm). Both are Forge internals (VEND-004,
recorded in `docs/architecture/PHASE_00_ACCEPTED_DECISIONS.md`): every fixed roll is checked
against Forge's own `GameEventRollDie` (`GameHost`'s `LabDiceCheck`), and a roll that is not the
planned one stops the game at Forge's next draw ("the Lab's dice: planned d6:6, Forge rolled ...").
A Forge update that changed either fails the Lab loudly instead of rolling something else.

The random picks need no randomness at all: `LabDealer` reorders the Contraption and Attraction
decks (Forge's `PlayerZone.setCards`) right after `Player.initVariantsZones` shuffled them, as it
already orders the library (`LabDeal.onTop`).

## Why it can never reach a real game

The same two locks as the rest of the Lab's deal (spec 0098), plus one:

1. The worker reads these fields only inside a seat's `labDeal`, which it accepts only when started
   with `--lab-deal` (refused otherwise: `LAB_DEAL_REFUSED`, no game). The server adds that flag
   only with `PROXIC_TEST_DEALS=true`, which only `docker-compose.local.yml` and
   `docker-compose.ci.yml` set; `scripts/check-test-switch.py` fails CI if a production compose file
   or the Dockerfile names it at all.
2. The server builds START_GAME field by field; `labDeal` comes only from its own test-deal store
   (the route is not mounted with the switch off).
3. **New gate:** `scripts/check-test-switch.py` also holds the worker's source: Forge's
   `MyRandom.setRandom` is called only in `LabDice.java`; `LabDice.install` only in
   `GameHost.java`, once, with the dice the seats' deals name, inside `if (!labDice.isEmpty())`.
   Its `--self-test` (in CI's checks) plants six faults (a second caller, an install outside
   GameHost, an install without a deal, dice from elsewhere, a second install, the class renamed)
   and each is caught. A game whose deal names no die never installs anything: its dice are Forge's.

## Scope

In: the worker (`LabDice`, `LabDeal`'s three fields, `GameHost`), the server's test-deal route
(the same fields passed through, with limits: 15 Contraptions, 10 Attractions, 20 dice), the e2e
helpers (`queueDeal`, `groups-driver.ts` `dealOf`), the Lab's group recipes (`lab_groups.py`,
`recipe.schema.json`) and the two recipes. Out: any change to a real game; a die the board does not
show (the roll to visit Attractions has no card, so W-17's `rolls` do not carry it: an existing gap,
unchanged here).

## Rules (ARCH-007)

CR 706.1 and 706.2 (rolling a die; its natural result), 701.52 and 701.52a (roll to visit your
Attractions), 702.159a and 702.159b (visit; claim the prize), 701.51 (open an Attraction). Test
tooling only: what the game does with a roll is unchanged; the dice decide only which result the
Lab sees (RULES_FIDELITY row 0219).

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0219-A | Forge's real roll (`RollDiceEffect.rollDiceForPlayer`, through MyRandom's counting Random) shows the planned dice in order (d6, d6, d20, d8); shuffles, coins and picks take none; fair after the last | `LabDiceTest` |
| F-0219-B | Every face of every die d2-d100 (powers of two too) comes out of Forge's counting Random as planned | `LabDiceTest` |
| F-0219-C | A roll that is not the planned one: the check names both, and Forge's next draw throws | `LabDiceTest` |
| F-0219-D | The fields are a deal (refused without `--lab-deal`), counted against the deck; a die no die shows is refused; the named cards go on top in order | `LabDealTest` |
| F-0219-E | The server passes the fields to the worker only when named, within their limits; a bad die is a 400 | `TestDealsTest` |
| F-0219-F | Only LabDice sets MyRandom; only GameHost installs it, from a deal's dice | `check-test-switch.py` and its `--self-test` (CI's checks) |
| F-0219-G | BG-205: Wrench-Rigger assembles the dealt Goblin Slingshot from a legal 15-Contraption deck, cranked, its trigger on the stack and resolved | Lab `groups-2` TR-UNSET |
| F-0219-H | BG-291: Step Right Up opens the dealt Pick-a-Beeble; with the fixed 6s the prize is claimed on the first visit (Pick-a-Beeble leaves the battlefield by turn 3) and the boards' rolls are the deal's | Lab `groups-5` MECH:ClaimThePrize |
| F-0219-I | Real clicks on stack D (`match-groups.spec.ts`, deck `groups-5d`, the deal through the test-deal route): BG-205's dealt Goblin Slingshot assembled, cranked, its trigger on the stack and resolved; BG-291's Pick-a-Beeble and Concession Stand opened, both visited on the fixed 6 (the page asks which visit resolves first), the prize claimed by turn 4 (Pick-a-Beeble gone, three Treasures) | `local/notes/phase-12/shots/gate-9-groups/p0219/TR-UNSET--*`, `MECH_ClaimThePrize--*` |

Bite checks (TEST-004), 2026-12-17: `LabDice` never serving a die, or not recognising
`rollAction`, fails F-0219-A and F-0219-C. The two recipes played with the deal's random fields
left out of what the worker is sent (it deals and rolls as Forge does; a scratch runner over
`lab_groups.play`, three games each, twice: once with the main checkout's older resource tree, once
with forge-2.0.16's): TR-UNSET INCONCLUSIVE five times of six (another Contraption assembled; the
Slingshot's trigger never comes) and PASS once (the shuffle put Goblin Slingshot on top: the
one-in-fifteen chance the deal removes); MECH:ClaimThePrize WRONG six times of six (no prize by turn
3; the boards' rolls not the deal's). With the deal: both PASS in every game (TR-UNSET six of six,
MECH:ClaimThePrize nine of nine across the step list's two versions). `check-test-switch.py
--self-test`: six planted faults caught. `lab_groups.py --self-test`: a die no die shows, dice out of
order and a die that rolled otherwise are caught.

## As built (2026-12-17) -- what was built, not a change to the spec

- **Worker.** `LabDice` (new), `LabDeal` (`contraptions`, `attractions`, `dice`, `onTop`),
  `GameHost` (the dice installed from the seats' deals, `LabDiceCheck`, `LabDealer.onTop`).
- **Server.** `TestDeals.kt` (`SeatDeal`, `TestDealSeat`, `testDealProblem`'s limits and `isDie`),
  `WorkerFrames.kt` (the fields only when named).
- **Lab and browser tools.** `scripts/lab_groups.py` (`RANDOM`, `die`, `rolled`,
  `dice_problems`), `scripts/phase12/recipes/recipe.schema.json`, the recipes TR-UNSET (groups-2)
  and MECH:ClaimThePrize (groups-5), both now bringing `groups-5d` in the browser;
  `frontend/e2e/match-helpers.ts` (`SeatDeal`, `queueDeal`), `frontend/e2e/groups-driver.ts`
  (`SeatRecipe`, `dealOf`).
- **Gate.** `scripts/check-test-switch.py` (`dice_problems`, `--self-test`, in CI's checks).
- **Gate 9.** BG-205 and BG-291 verified (Lab PASS and live shots), BG-183 verified (Decision 93:
  dash and blitz fixed by spec 0205; re-run 2026-12-17: groups-4 ST-LEAVES-EOT and
  `check-fixes-0205.py` dash, blitz PASS); `evidence.py`'s proposed partial-backlog list is empty.
