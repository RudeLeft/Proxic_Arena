# 0162 — Trample over planeswalkers: "Change split" also when unblocked, and the planeswalker in the split

**Status:** Approved by the owner 2026-12-07 (by prompt: "Add the choice"). Not part of a phase.
**Built:** 2026-12-07, on branch `p0162-trample-pw` (from main 9433c527); not pushed, not released. *(2026-12-07, a documentation check: released in 1.89.0; tag v1.89.0, cb262acc.)*
**Follows:** spec 0107 (trample: the split is made for you, with "Change split"; an owner-approved exception to "you always choose"). Same button, same window, same words; nothing new on the page.

## The rule

Comprehensive Rules effective 2026-11-06
(`https://media.wizards.com/2026/downloads/MagicCompRules%2020261106.txt`), UPSTREAM-DOC:

- **702.19b** (trample): lethal damage to every blocker first; once all are
  assigned lethal, the excess as the controller chooses among the blockers
  and the player, planeswalker or battle attacked.
- **702.19c** (trample over planeswalkers), in part: "If that creature is
  attacking a planeswalker, after lethal damage is assigned to all blocking
  creatures and damage at least equal to the loyalty of the planeswalker the
  creature is attacking is assigned to that planeswalker, further excess
  damage may be assigned as the attacking creature's controller chooses among
  those blocking creatures, that planeswalker, and that planeswalker's
  controller." It goes on: damage from other creatures assigned in the same
  step counts toward the loyalty (see As built, decision 1).
- **702.19d**: blocked, but no blocker left at damage: all of it to the
  player and/or planeswalker. **702.19e**: a trampler over planeswalkers whose
  planeswalker left combat may assign its damage to the defending player.
  **702.19f**: without trample over planeswalkers, a creature attacking a
  planeswalker deals no combat damage to the defending player.
- Thrasta, Tempest's Roar's official rulings (2021-06-18) include the
  unblocked case: the excess past the planeswalker's loyalty may go to its
  controller.

## Why (researched)

SOURCE (Forge 2.0.16 and this repository at 9433c527) unless marked RUN:

- **Forge** (`Combat.assignAttackersDamage`): an attacker with the
  `Trample:Planeswalker` keyword attacking a planeswalker (not a battle) has
  that planeswalker added LAST to the list of "blockers" it splits among (the
  only one when unblocked), and the defender becomes the planeswalker's
  controller; then the attacking player's controller is asked
  `assignCombatDamage(attacker, list, …, defender = the player)`. Forge's own
  screen asks for this whenever the attacker has the keyword and attacks a
  planeswalker (`PlayerControllerHuman.assignCombatDamage`).
- **Arena before this spec** (`CombatChoices`): the split was made for the
  player whenever trample could carry over (spec 0107), and "Change split"
  was offered only for a BLOCKED trampler (`trampleSplits` required
  `combat.isBlocked`). So an unblocked Thrasta attacking a planeswalker always
  gave the planeswalker exactly its loyalty and the rest to the player, with
  no way to choose otherwise (RUN: Lab `walker-usual` and `walker-all` on the
  old worker: no stop, seat 2 lost 4). Blocked, the "Change split" window held
  the blockers only; at damage Forge's list was the blocker and the
  planeswalker, so the plan never fit (`DamagePlans.Plan.fits`, size) and the
  player was asked again, point by point (RUN: `walker-blocked` on the old
  worker: the window held the Giant alone, and the damage questions came
  again at damage).
- **Not changed by this spec** (RUN, `walker-no-over`, before and after): a
  creature without trample over planeswalkers that attacks a planeswalker
  deals nothing to the player (Forge; CR 702.19f).

## Decision (owner, 2026-12-07, by prompt): "Add the choice"

When a creature with trample over planeswalkers attacks a planeswalker, its
controller gets the same "Change split" as for a blocked trampler — also when
it is unblocked — so they can put more on the planeswalker: any split where
the planeswalker gets at least its loyalty (or all the damage, if that is
less) before any goes to the player, and every blocker its lethal before
either. The usual split (lethal to each blocker, the planeswalker its
loyalty, the rest to the player) stays the automatic default exactly as 0107
made it. And the blocked case's plan includes the planeswalker, so the player
is asked once.

## What the player sees

Bob attacks Alice's Liliana of the Veil (3 loyalty) with Thrasta, Tempest's
Roar (7/7).

1. **Nobody blocks.** At declare blockers Bob's "Change split" stands under
   Thrasta (0107's button). He clicks "To damage": Liliana takes 3 and dies,
   Alice loses 4 — the usual split, as before this spec.
2. **Bob changes it.** He clicks "Change split": 0107's damage window opens
   with Liliana as a row ("needs 3") and Alice below it, filled in 3 and 4. He
   moves all 7 onto Liliana and presses Done, then "To damage": Liliana takes
   7, Alice loses nothing. Alice gets 0107's report window: "Bob put all seven
   on your Liliana of the Veil; none trampled over." (Q5c's kind, unchanged.)
3. **Alice blocks with a Hill Giant (3/3); Bob attacks Tibalt (2 loyalty).**
   "Change split" opens the window with the Giant ("needs 3"), Tibalt ("needs
   2") and Alice, filled in 3, 2 and 2. Whatever Bob answers there is used at
   damage; he is not asked again.

No new window, button or word: the window is 0107's `DamageTray`, which
already lists whatever the fight holds (spec 0113 wording, unchanged).

## Changes

Worker only (`CombatChoices`):

- `trampledWalker`: Forge's own test (the `Trample:Planeswalker` keyword, a
  planeswalker attacked, not a battle).
- `damageOrder`: the blockers, then that planeswalker — what Forge hands over
  at damage. `splitFight` (the button's fight and usual split) and
  `changeSplit` (the window and the kept plan) use it, with the planeswalker's
  controller as the player past it (`splitDefender`).
- `trampleSplits`: a trampler over planeswalkers attacking a planeswalker is
  offered "Change split" blocked or not — blocked, when its damage beats its
  blockers' total lethal; unblocked (or with no blocker left), when it beats
  the planeswalker's loyalty.
- `automatic` takes the planeswalker: the "one blocker, or damage past the
  blockers" test is the real blockers', so an unblocked one, or one blocker
  plus the planeswalker, is still made for the player.

Unchanged: `usualSplit`, `allLethal`, `lethal` (a planeswalker's lethal is its
loyalty, Forge's own reading), `DamagePlans`, the report, the page, the
protocol, the server.

## Checks

| ID | Check | Evidence |
|---|---|---|
| F-0162-A | Thrasta unblocked at Liliana (3): "Change split" offered at declare blockers (fight: 7, Liliana needing 3, usual 3 / 4); passed: no question, Liliana dies, the player loses 4 | Lab `check-trample-walkers.py walker-usual` |
| F-0162-B | The same, "Change split", all 7 on Liliana (the player offered only after 3): asked at declare blockers only; the player loses 0; only seat 2 told "none trampled over" | `walker-all` |
| F-0162-C | Thrasta blocked by a Hill Giant (3/3), at Tibalt (2): the window holds the Giant then Tibalt, usual 3 / 2 / 2; answered once at declare blockers, never at damage; both die, the player loses 2 | `walker-blocked` |
| F-0162-C2 | The same block at Chandra Nalaar (6): nothing can get past her; passed at the stop, the usual 3 to the Giant and 4 to Chandra is made with no question (the planeswalker is not a second blocker) | `walker-short` |
| F-0162-D | Pelakka Wurm (7/7, plain trample) unblocked at Liliana: no stop, no question, 7 to her, 0 to the player (702.19f) | `walker-no-over` |
| F-0162-E | Hidden information over the new traces | CI's Lab checks (`check-hidden-tops` "trample" rule among them) |

## Risks

- **Hidden information.** The new stop reads the public board only (the
  keyword, what is attacked, its loyalty, power); the plan stays in
  `DamagePlans` (0107, Risks 1); the report goes to the defender only.
- **A choice made for the player.** The same owner-approved exception as
  0107, extended to the planeswalker trampled over (RULES_COVERAGE).
- **One more stop.** The attacker's seat now stops at declare blockers for an
  unblocked trampler over planeswalkers attacking a planeswalker with more
  power than its loyalty. Rare (two cards in Forge: Thrasta, and the playtest
  card Kevin, Questing Dragon).

## Decisions for the owner

See "As built".

## As built (2026-12-07) -- what was built, not a change to the spec

Labels: SOURCE (read in the code), RUN (run here, this build), UPSTREAM-DOC.

### Worker

`CombatChoices` only, as "Changes" above: `trampledWalker`, `damageOrder`,
`splitDefender`, the planeswalker branch of `trampleSplits`, and
`automatic(attacker, blockers, damage, walker)`. No Forge change (VEND-001,
VEND-002): Forge already puts the planeswalker in the list and applies the
map it is given; Arena only offers the choice and keeps the plan.
`MatchController`, `PriorityStops`, `DamagePlans`, `ActionReports`, the
server, the protocol and the page are unchanged: the button, the window and
its words are 0107's, so no new word was needed (spec 0113 untouched).

Found on the way (RUN, the old worker, `walker-blocked` and `walker-short`):
the old "Change split" for a blocked Thrasta at a planeswalker showed a wrong
filled-in split -- the blockers only, "the rest to the player" (4 to the
player where the real usual split gave the player 2, or 0) -- and the
answer was thrown away at damage and asked again. Both gone.

### Lab (`scripts/check-trample-walkers.py`, new; in CI's Lab list)

Five games; Thrasta is cast for {G}{G} and one more after three Ornithopters
the same turn (Lab deal). RUN on the final worker, three runs of the whole
script: 5/5 OK each time (208 s, 195 s, 181 s).

| Scenario | Before (RUN, worker built from 9433c527) | After (RUN) |
|---|---|---|
| A `walker-usual`: unblocked at Liliana (3), passed | no stop; 3 to Liliana, 4 to the player (no choice offered) | stop with "Change split" (7; Liliana 3; usual 3 / 4); passed: no question, Liliana dies, the player loses 4 |
| B `walker-all`: unblocked, all 7 on Liliana | WRONG: no button; the player lost 4 | asked 7 points at declare blockers (the player offered only after 3), none at damage; the player loses 0; Alice's seat alone told "Alice put all seven on your Liliana of the Veil; none trampled over." |
| C `walker-blocked`: Hill Giant blocks, at Tibalt (2), split changed | WRONG: the window held the Giant alone ("usual" 3 / 4); asked again at damage | the window holds the Giant then Tibalt (usual 3 / 2 / 2), answered once at declare blockers; both die, the player loses 2 |
| C2 `walker-short`: the same block at Chandra Nalaar (6), passed | WRONG: the window held the Giant alone; asked point by point at damage (Giant and Chandra counted as two blockers) | no question; 3 to the Giant (dies), 4 to Chandra (lives), 0 to the player |
| D `walker-no-over`: Pelakka Wurm (plain trample) unblocked at Liliana | no stop; 7 to Liliana, 0 to the player | the same |

**Bites (TEST-004, RUN):** three worker mutations, each built and run: the
planeswalker left out of `automatic` (C2 fails: asked at damage); the
planeswalker left out of `damageOrder` (A and C fail: the window without
it); "Change split" for a blocked one only (A and B fail: no stop). All
caught.

**Spec 0107's scenarios (RUN, final worker):** `check-combat-choices.py`
trample-auto, trample-kept, trample-unblocked, trample-two-blockers,
trample-elf-dies, trample-elf-plan, trample-deathtouch, planeswalker and
double-block: all OK.

**Hidden information (RUN, over the new traces):** `check-snapshot-first`,
`check-hidden-hands`, `check-hidden-log`, `check-kinds`, `check-wording
--res`, `check-hidden-tops` (its 0107 "trample" rule fired: 6 "Change split"
questions and 17 kept-report sightings, no problem), `check-hidden-mulligans`,
`check-hidden-information`, and `check-deltas` (every board rebuilt equal;
the seven checks rerun over the rebuilt boards said the same): all OK, over
the five games of the final run 1. The
new stop reads the public board only.

**Worker gate (RUN):** `mvn -o -B package` (JDK 25.0.5.1, Forge 2.0.16
res): 332 tests, 0 failures.

**Ledger:** Thrasta is not in the read-only Mechanics Lab corpus, and the
ledger generator refused any card outside it; `mechanics-lab-ledger.py` now
reads an `outsideCorpus` list in `mechanics-lab-status.json` and writes it as
its own section ("Cards outside the corpus"), never mixed into the corpus
counts. `--check` passes.

### The real-click game (TEST-012) and a look by eye (TEST-011), 2026-12-07

`frontend/e2e/match-trample-walkers.spec.ts` on the new
`protocol/fixtures/trample-walkers-deck` (dealt, spec 0098), run on local
stack C (8082) built from this branch rebased on main 106fbf52: passed
(2.0 min each, three runs). The host really casts three Ornithopters and Thrasta, really
attacks Liliana (a click on Thrasta, then on Liliana). Combat 1: the guest
really blocks with Grizzly Bears; "Change split" stands under Thrasta on the
host's page only; its window holds Grizzly Bears "needs 2", Liliana of the
Veil "needs 3" and Pat "trample: the rest", filled in 2 / 3 / 2; Done, then
"To damage": asked once, Pat 20 to 18, the Bears and Liliana to the
graveyard. Combat 2, at the second Liliana, unblocked: "Change split" is
there (new); the window opens 3 / 4; the host really clicks − on Pat and +
on Liliana to 7 / 0, Done, "To damage": Pat stays 18 and Pat's page shows
"RudeLeft put all seven on your Liliana of the Veil; none trampled over."
with Thrasta and Liliana ("→ graveyard"). Screenshots, looked at, in the
owner's `local/notes/p0162/` (`p0162-blocked-stop.png`,
`p0162-blocked-window.png`, `p0162-blocked-host-after.png`,
`p0162-unblocked-stop.png`, `p0162-unblocked-window.png`,
`p0162-unblocked-window-changed.png`, `p0162-unblocked-guest-report.png`).
Seen: the "Change split" pill sits over the top of the Ornithopter card
below Thrasta (0107's placement, unchanged); the window's line still says
"each blocker" with Liliana as a row (decision 3).

### Not done here

- Kevin, Questing Dragon (trample over planeswalkers only; a playtest card)
  takes the same path in the worker (Forge's `TRAMPLE` keyword includes the
  planeswalker kind) -- SOURCE, not run.
- First strike or double strike with trample over planeswalkers: not run.
  (Forge adds the planeswalker to the stored blocker order at each damage
  step; its `CardCollection` holds a card once, so the second step should see
  the same list -- SOURCE, not run.)

### Decisions the owner did not cover (defaults built)

1. **Other attackers' damage on the same planeswalker** (CR 702.19c's last
   sentence). Example: Bob attacks Alice's Liliana (3) with Grizzly Bears and
   Thrasta. The rules let him put 1 from the Bears and 2 from Thrasta on
   Liliana and 5 from Thrasta on Alice. Arena (like Forge's own screen) asks
   Thrasta for Liliana's full 3 before Alice can get any, so the most Thrasta
   can put on Alice is 4, not 5. Built: Forge's reading (no rules of our own,
   ARCH-002); fixing it would mean counting the other attackers' damage in
   the window. Owner: keep, or ask for it.
2. **Alice's report when Bob puts everything on her planeswalker** (B): she
   gets 0107's "none trampled over" window, as for a blocker. Built: shown
   (it tells her why she lost no life). Owner: keep, or only for blockers.
3. **The window's line** still says "Already filled in: enough to destroy
   each blocker, the rest to the player (trample)." when the planeswalker is
   a row. Built: unchanged (no new words). Owner: fine, or add the
   planeswalker to that line.
   *(2026-12-07, owner by prompt, "Add the planeswalker": the line now reads
   "Already filled in: enough to destroy each blocker, then the
   planeswalker's loyalty, the rest to the player (trample). Use + and − to
   change it." when the planeswalker this attacker attacks is a row (read
   from the board's combat, not the card's type), and as before otherwise
   (code: frontend/src/battlefield/CardTrays.tsx, `DamageTray`; test:
   `wording0113a.test.tsx`, "W1-070 with trample over planeswalkers";
   `scripts/check-trample-walkers.py` checks the board's combat at the
   stop). Maintenance, recorded in ROADMAP.)*

## Amendments

**Amendment 1 (owner, by prompt, 2026-12-07: "Yes, use that").** After a real-page screenshot of the unblocked window, the owner asked why it spoke of blockers when none were there. When the planeswalker is the only row (nothing blocked), the window's line now reads "Already filled in: the planeswalker's loyalty, the rest to the player (trample). Use + and − to change it."; with a blocker it keeps "enough to destroy each blocker, then the planeswalker's loyalty, ...". `CardTrays.tsx` `DamageTray` (`walkerOnly`); `wording0113a.test.tsx` pins both (the unblocked case fails without the change).

*(2026-12-21, a documentation check: spec 0177 (Phase 12 Decision 38) replaced the damage window with damage dealt by clicking (`DealWindow.tsx`, `battlefield/dealing.ts`): it opens empty, not filled in with the usual split, and its line reads "Choose a blocker or <the planeswalker or player> to give it 1 damage. N left." (`dealLine`). `DamageTray`, `walkerOnly` and the "Already filled in" lines above are gone; the worker side here is unchanged.)*
