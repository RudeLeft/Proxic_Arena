# 0204 — The extra-cost dial and the clash say what they are

**Status:** **Approved by the owner 2026-12-14** (Phase 12 Decision 73, bullets 2 and 3, by prompt,
Canvases 28 and 29, section A of each, v1: "Approve v1 A"; bullet 1 is spec 0203). **Built (on
main), not released.** *(2026-12-17, a documentation check: released in 1.102.0.)*
**Follows:** Phase 12 Gate 9, batch 2's defects G9-B2-D01 and G9-B2-D05
(`local/notes/phase-12/gate-9/defects-batch2.md`), researched in
`local/notes/phase-12/gate-9/fix-research-rules.md` §4 (G9-B2-D01) and §6 (G9-B2-D05); the look is
Canvas 28 A (`local/notes/phase-12/canvases/canvas-28-a.png`, with `canvas-28-x.png`: Fireball
unchanged) and Canvas 29 A (`canvas-29-a.png`). Builds on spec 0201's `counts` field.

## Why

**The extra-cost dial (G9-B2-D01).** Taste of Paradise: "As an additional cost to cast this spell,
you may pay {1}{G} any number of times." The engine asks how many times through the same question
as an X (`announceRequirements`, with its own name for the count, here `PseudoKicker`), and the
window said "Choose X" with "Cast Taste of Paradise with X = 9" -- for a card with no X, preset to
nine payments when six Forests pay for one. The count was not priced, so nothing was marked as more
than the mana there is, and the dial opened at the top.

**The clash (G9-B2-D05).** Lash Out clashes: both players reveal their top card, and each puts
theirs on the top or the bottom of their library. The engine asks that as `willPutCardOnTop`, which
the page drew as a scry: "Scry 1" with "Lash Out: only you can see these" -- untrue, as both cards
had just been revealed to both players.

## What the player sees

RudeLeft casts Taste of Paradise with six Forests. Beside the card, the number window reads
**"Pay the extra cost how many times?"**, under it the card's own words "As an additional cost to
cast this spell, you may pay {1}{G} any number of times.", the dial at **0**, and the buttons
**"Cast Taste of Paradise"** and **Pass**. He clicks + once: **"Pay it once"**; + again: **"Pay it
twice"** (then "Pay it three times" ...). The line under the dial says what that count costs, and a
count six Forests can't pay is marked as more than he can pay now, as the X dial already does. Pass
still backs out of the cast. Fireball keeps "Choose X" and "Cast Fireball with X = 3" (Canvas 28 X).

RudeLeft casts Lash Out at Pat's Grizzly Bears. The two revealed cards show in "Revealed by Lash
Out", and each player's tray reads **"Lash Out: both players saw these cards"** over **"Clash: top
or bottom?"**, with the game's own line "Put Swamp on the top or the bottom of your library?" and the
same two rows and Done. Pat sees the same with his own card.

## Scope

- **Worker** (`MatchController.announceRequirements`): an announce whose engine name is an extra
  cost paid any number of times (`isExtraCost`: `PseudoKicker`, `NumTimes`,
  `AdditionalCostPayTimes*`) is sent with `counts: "extra"`, the card's sentence about paying it
  "any number of times" / "up to N times" as `says`, option labels "None" / "Pay it once" / "Pay
  it twice" / "Pay it three times", the prompt "Pay the extra cost for Taste of Paradise how many
  times?", and each count priced: the cost paid once (`extraEach`: the card's RaiseCost ability
  counted by that name, else the ability's own mana marked "any number of times") that many times,
  on top of the spell's own mana (and the other colour already chosen, Primitive Justice), with
  the counts the mana that can be made doesn't cover marked unpayable. The Pass is unchanged
  (optional while casting). **Clash** (`willPutCardOnTop`, which the engine asks only from its
  clash): the question's layout carries `clash: true`; a scry of one card, which the worker asks
  through the same two rows (`topOrBottom`), does not.
- **Page**: `dialWords` for `counts: "extra"` -- the title, the card's line, "Cast <card>" at 0 (an
  ability's extra cost, an Adversary's trigger: "Don't pay"), "Pay it once/twice/three times"; the
  dial opens at 0. `RowsTray` for a clash -- "Clash: top or bottom?", "<card>: both players saw
  these cards", the game's own line; rows and Done unchanged. `match.ts` reads `arrange.clash`.
- Cards: Taste of Paradise (PseudoKicker), the seven `NumTimes` triggers (Bloodthirsty, Intrepid,
  Primal, Spectral and Tainted Adversary, Hawkeye, Tranquil Frillback), Primitive Justice (two
  counts, one per colour); every clash card (about 30).
- Out of scope: the other non-X announces -- the five Marches (`Exiled`), Explosive Singularity
  (`Tapped`), Goblin Polka Band (`TgtNum`) -- which count cards exiled, creatures tapped or targets,
  not an extra cost paid N times, and keep today's window; the resolve-time "choose a number"
  (`ChooseNumberEffect`).

## Rules and boundaries

- ARCH-002 / UI-001: no rules in Arena. That a count is an extra cost is the engine's own name for
  it; its price is the engine's own cost text, shown as words (the engine prices and pays the real
  cost); that a top-or-bottom is a clash is which engine question asked it. The page infers
  nothing from the card.
- VEND-001: no engine patch.
- HID-005: the clash tray says what is true -- both top cards were revealed to both players by the
  engine (`ClashEffect`, `revealTo` all players) before either is asked. Nothing new is sent to
  the other seat.
- UI-011: "Choose"-free words here are the card's own ("pay"); "Don't pay" is a decline; no
  "Forge" in player text.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0204-A | Taste of Paradise being cast: `counts: "extra"`, the card's sentence, "None" / "Pay it once" / "Pay it twice" / "Pay it three times", the prompt, each count priced ({3}{G}, {4}{G}{G}, {5}{G}{G}{G}), six Forests' mana marking 2 unpayable and 1 payable; the answer reaches the engine as the number; the Pass still reaches it as nothing (the cast unwound) | `ExtraCost0204Test.tasteOfParadiseSaysItCountsTheExtraCost`, `theExtraCostKeepsItsPass` |
| F-0204-B | An Adversary's trigger: the whole cost is the extra ({0}, {2}{W}{W}), its sentence; Primitive Justice's second colour adds the first one's chosen count ({3}{R}{R}{G}) | `ExtraCost0204Test.otherExtraCostsArePricedFromTheEngine` |
| F-0204-C | Narrow: a real X (Fireball) keeps "X = n", "Choose X for Fireball." and no `counts`; Exiled / TgtNum are not extra costs | `ExtraCost0204Test.aRealXIsNotAnExtraCost` |
| F-0204-D | The engine's own top-or-bottom is marked `clash` with the game's line; a scry of one card is not | `ExtraCost0204Test.aClashIsMarkedAndAScryOfOneIsNot` |
| F-0204-E | The real game screen: "Pay the extra cost how many times?", the card's line, the dial at 0, "Cast Taste of Paradise", Pass; + : "Pay it once", "Pay it twice", "Pay it three times"; the count sent; an ability's 0 is "Don't pay" | `frontend/src/battlefield/extra0204screen.test.tsx`; `QuestionWindows.test.ts` ("spec 0204") |
| F-0204-F | A real X keeps "Choose X", "Cast Fireball with X = 3" and its Pass | `extra0204screen.test.tsx` |
| F-0204-G | The clash tray: "Clash: top or bottom?", "Lash Out: both players saw these cards", the game's own line, never "Scry" or "only you can see"; Done sends Bottom after the card is moved; a scry of one keeps "Scry 1" / "only you can see these" | `extra0204screen.test.tsx` |
| F-0204-H | In a real game (Lab): CH-ANNOUNCE answers the count only when it is asked counting "extra" with its Pass and labelled "Pay it once"; CH-CLASH answers each seat's clash only when it is marked one | `scripts/check-groups-2.py` (`steps_batch2.extra`, `clash`), CI's `groups-2` |
| F-0204-I | The same by real clicks on stack B, shots from both seats | `frontend/e2e/match-groups.spec.ts` (batch 2, `PROXIC_GROUP_ONLY=CH-ANNOUNCE,CH-CLASH`, `groups-steps-2.ts` `extra`, `clash`), shots below |

## Decisions for the owner

None open: Decision 73 (`docs/history/phases/phase-12/PHASE_12_DECISIONS.md`).

## As built (2026-12-14) -- what was built, not a change to the spec

- **Worker** (`forge-worker/.../game/MatchController.java`): `isExtraCost`, `extraLabel`,
  `extraEach`, `extraBase`, `raiseFor`, and the `extra` branch of `announceRequirements`;
  `willPutCardOnTop` now calls `topOrBottom(card, true)` and `arrangeForScry`'s one-card path
  `topOrBottom(card, false)`. No engine patch. **The engine's callers, read at the pin
  (forge-2.0.16):** `PlaySpellAbility.announceValuesLikeX` asks each `Announce$` name in turn (so
  Primitive Justice's R count is set on the ability before its G count is asked);
  `willPutCardOnTop` is called by `ClashEffect.clashMoveToTopOrBottom` alone, after
  `revealTo(toReveal, game.getPlayers())`.
- **Page**: `QuestionWindows.tsx` (`dialWords`, `NumberWindow` opening at 0 for "extra"),
  `CardTrays.tsx` (`RowsTray`), `match.ts` (`DecisionArrange.clash`, `NumberLayout.counts`
  documented); `protocol/README.md` documents `counts: "extra"` and `arrange.clash`.
- **Not on the canvas, built to match the dial**: the line under the dial ("Costs {3}{G}") and the
  "Most you can pay: 1" chip are the dial's own (as for X), now filled because the count is
  priced; at 1920x1080 the window puts Pass on the row under "Cast Taste of Paradise" (the canvas
  drew them side by side); an ability's extra cost (the Adversaries' triggers) reads "Don't pay" at
  0, never "Cast", as the canvas drew only a spell.
- **Worker suite:** 423 tests, 0 failures. **Bite (TEST-004), six worker mutations, each caught by
  `ExtraCost0204Test`:** `counts: "extra"` not sent; the `clash` flag not sent; the clash asked as a
  scry; `isExtraCost` always false; `NumTimes` unpriced; the other colour's count not added.
  **Page bite, seven mutations, each caught by `extra0204screen.test.tsx` /
  `QuestionWindows.test.ts`:** the `dialWords` branch removed; the dial opening at the most payable
  again; numeric "Pay it 3 times"; the clash title, header and line each reverted; `match.ts`
  dropping `clash` on arrival. vitest 219 files, 2833 tests, all pass.
- **Lab** (`scripts/phase12/recipes/groups-2.json`, `steps_batch2.extra` / `clash`): CH-ANNOUNCE
  waits for the question (`asked`), shoots both seats, then `extra` n=1; CH-CLASH answers each
  seat's clash by `clash` (with an `asked` before seat 2's shot). Against a worker built with the
  `counts: "extra"` and `clash` lines removed: both INCONCLUSIVE ("reached step 4 of 9: extra",
  "reached step 6 of 11: clash"). With this worker: the two recipes PASS three times; full
  `groups-2` 59 of 59 PASS; `check-snapshot-first`, `-hidden-hands`, `-hidden-log`, `-kinds`,
  `-hidden-information`, `-hidden-mulligans`, `-hidden-tops` clean over their traces;
  `check-wording` 0 hits. The witnesses (announceRequirements, willPutCardOnTop) are unchanged.
- **Real clicks (stack B, 8081, image rebuilt from this branch, the server recreated and healthy;
  its `/app/forge/forge-worker.jar` holds `isExtraCost`, "Pay the extra cost for " and `clash`).**
  `match-groups.spec.ts`, batch 2, `PROXIC_GROUP_ONLY=CH-ANNOUNCE,CH-CLASH`, with the groups-2
  picture deck: passed twice (one into scratch with CH-UNLESS-PAY, one into the evidence folder).
  The browser `extra` step reads the title, the 0, "Cast Taste of Paradise" and the Pass, clicks +
  once by a real mouse click and checks "Pay it once" before clicking it; `clash` reads the title
  and header (and no "Scry" / "only you can see") and clicks Done. Shots in
  `local/notes/phase-12/shots/gate-9-groups/`:
  - `CH-ANNOUNCE--question--seat1.png`: the window as Canvas 28 A -- "TASTE OF PARADISE / Pay the
    extra cost how many times?", the card's line, 0, None and "Most you can pay: 1", "Costs
    {3}{G}", "CAST TASTE OF PARADISE" and Pass.
  - `CH-ANNOUNCE--question--seat2.png`: Pat sees the card being cast as a card back and "RudeLeft's
    move / Making a choice"; nothing of the count.
  - `CH-ANNOUNCE--cast--seat1.png`, `--after--seat1.png`: six Forests tapped, then RudeLeft at 26
    (+6: one extra payment).
  - `CH-CLASH--question--seat1.png` / `--seat2.png`: each tray "LASH OUT: BOTH PLAYERS SAW THESE
    CARDS / Clash: top or bottom?", "Put Swamp ..." / "Put Scrabbling Skullcrab on the top or the
    bottom of your library?", the card in the top row, Done; "Revealed by Lash Out" shows both
    cards; the plaque "You are choosing" on each.
  - `CH-CLASH--after--seat1.png`: both cards "-> top of library", Grizzly Bears died.
- **Decision 73's question about the plaque while paying an "unless" (looked at, not changed):**
  CH-UNLESS-PAY run on this stack (spec 0202 on main), shots kept in
  `local/notes/phase-12/shots/p0204-observe/`: while Pat pays for RudeLeft's Make Disappear, Pat's
  plaque under Make Disappear reads "You are choosing" and RudeLeft's "Pat is choosing". The earlier
  "RudeLeft may respond" was from before spec 0202.
- **Checks:** `tsc -b`, `tsc -p tsconfig.e2e.json`, eslint and prettier (src, e2e),
  check-colours/-layers/-words, `check-doc-refs`, every python and node step of ci.yml's checks
  job, the `check-groups` / `check-group-witness` / `lab_groups` / `pick-representatives`
  self-tests, `check-group-witness` over groups-2's traces (no batch-2 group lost its witness), and
  `evidence.py --check --shots` pass (batch 2: CH-ANNOUNCE and CH-CLASH verified, G9-B2-D01 and
  G9-B2-D05 resolved; 338 verified, 7 defects).

## Follow-ups

- **The other non-X counts** (the five Marches' "how many green cards to exile", Explosive
  Singularity's creatures to tap, Goblin Polka Band's targets) still read "Choose X". Trigger: the
  owner wants their words, on a canvas of their own; the engine's `AnnounceTitle` is already sent in
  the prompt.
- **Pass on its own row** under the dial's main button when the button's words are long. Trigger:
  the owner asks for the canvas's single row.

## Amendments

None.
