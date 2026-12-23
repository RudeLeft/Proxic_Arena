# 0201 — Pain's Reward's starting bid can't be passed

**Status:** **Approved by the owner 2026-12-14** (Phase 12 Decision 71, by prompt, Canvas 26
section A: "I'm fine with this release"; released together with specs 0199 and 0200). **Built (on
main), not released.** *(2026-12-17, a documentation check: released in 1.101.0.)*
**Follows:** Phase 12 Gate 9, batch 2's defect G9-B2-D03
(`local/notes/phase-12/gate-9/defects-batch2.md`), researched in
`local/notes/phase-12/gate-9/fix-research-rules.md` §3 (G9-B2-D03); the look is Canvas 26 section A
(`local/notes/phase-12/canvases/canvas-26-a.png`).

## Why

Pain's Reward: "Each player may bid life. You start the bidding with a bid of any number. In turn
order, each player may top the high bid. ..." The engine asks the caster's opening bid while the
spell **resolves** (`BidLifeEffect.resolve`, through `announceRequirements`) and puts the answer
straight into a whole number. The worker sent that question with a Pass, because the spell's
already-paid cost is not "mandatory" (`MatchController.announceRequirements`), and a Pass answers
"nothing" -- which the engine cannot turn into a number: a NullPointerException, and the game ended
with no winner. One click on "Pass" in any game with Pain's Reward. The window also called the bid
"Choose X" with the button "Cast Pain's Reward with X = 9", for a card that has no X and is already
cast.

A Pass is right while a spell is being **cast** (the engine takes the cast back); while it
resolves there is nothing to take back. The card says the caster starts the bidding, and 0 is a
bid, so the rules ask for a number: no Pass. Only the opening bid: topping the bid stays the
optional yes/no it is ("each player may top the high bid"). The engine's own screen asks the same
question as a cancellable number box, so it has the same crash; it is not copied.

## What the player sees

RudeLeft casts Pain's Reward. As it resolves, the number window beside the card reads **"Your
starting bid"**, under it the card's own words "Each player may bid life. You start the bidding
with a bid of any number.", the dial at **0**, the "None" chip, and one button, **"Bid 0 life"**.
There is no Pass and no Cancel, and Esc does nothing. RudeLeft clicks + three times: "Bid 3 life".
Pat is then asked "Top the bid? RudeLeft's bid is 3 life." with No and Yes, as before. Same dial,
same size and place (Canvas 26 A); only the words, the starting number and the missing Pass
change.

## Scope

- **Worker** (`MatchController.announceRequirements`): a life auction's opening bid
  (`isStartingBid`: the ability is the engine's BidLife effect, which asks it only as it resolves)
  is sent mandatory, with the prompt "Your starting bid for Pain's Reward.", option labels "Bid N
  life", the card's sentences about the bid as `says` (`bidSentence`), and `counts: "bid"` in the
  dial's layout. Nothing else changes: an X being cast keeps its Pass and its words.
- **Page**: the dial's words come from what the worker says is counted (`dialWords`, `counts`):
  "Your starting bid", the card's line, "Bid N life"; the dial opens at 0 and has no "Most you can
  pay". Real X spells keep "Choose X". The extra-cost question (Taste of Paradise, G9-B2-D01) is a
  separate canvas, not approved: untouched.
- Out of scope: the engine asking the caster whether to top their own bid first (its turn order,
  noted in the defect); the other resolve-time number questions (`ChooseNumberEffect`, which treats a
  pass as 0, so it cannot end a game).

## Rules and boundaries

- ARCH-002: no rules in Arena. Whether a question is the opening bid is the engine's own fact (the
  ability's effect type); the worker only stops offering an answer the engine cannot take.
- VEND-001: no engine patch.
- UI-011: "Choose"-free words here are the card's own ("bid"); no "Forge" in player text.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0201-A | The engine's own BidLife resolution: the opening bid is asked of the caster only, mandatory (a pass is refused, so it never reaches the engine as nothing), "Your starting bid for Pain's Reward.", 0 first, "Bid 3 life", `counts: "bid"`, the card's sentences; the other seat cannot answer it; both are then asked whether to top it (a yes/no) and decline; the caster loses 3 life and draws four; the resolution does not fail | `StartingBid0201Test.theStartingBidHasNoPassAndTheGameGoesOn`, `theBidSentenceIsTheCardsOwn` |
| F-0201-B | Narrow: Fireball's X while being cast still has its pass (it reaches the engine as nothing, unwinding the cast), "X = n" labels and no `counts` | `StartingBid0201Test.anXBeingCastKeepsItsPass` |
| F-0201-C | The real game screen: "Your starting bid", the card's line, the dial at 0, "Bid 0 life", no Pass or Cancel, Esc answers nothing; + three times, "Bid 3 life" sends `number:3` | `frontend/src/battlefield/bid0201screen.test.tsx`; `QuestionWindows.test.ts` ("spec 0201") |
| F-0201-D | A real X keeps "Choose X", "Cast Fireball with X = 3" and its Pass | `bid0201screen.test.tsx` |
| F-0201-E | In a real game (Lab): CH-BID answers the bid only when it is asked mandatory and counting "bid" (`steps_batch2.bid`), then both decline to top it | `scripts/check-groups-2.py`, CI's `groups-2` |
| F-0201-F | The same by real clicks on stack B: the window's words, no Pass, + once, "Bid 1 life"; shot from both seats | `frontend/e2e/match-groups.spec.ts` (batch 2, `PROXIC_GROUP_ONLY=CH-BID`, `groups-steps-2.ts` `bid`), shots below |

## Decisions for the owner

None open: Decision 71 (`docs/history/phases/phase-12/PHASE_12_DECISIONS.md`).

## As built (2026-12-14) -- what was built, not a change to the spec

- **Worker** (`forge-worker/.../game/MatchController.java`): `isStartingBid` (the ability's effect
  is the engine's BidLife), `bidSentence`, and in `announceRequirements` the bid is mandatory, its
  prompt "Your starting bid for Pain's Reward.", its labels "Bid N life", its `says` the card's
  sentences, its layout `counts: "bid"`. No engine patch (VEND-001). **How the engine's own screen
  asks it, and the later bids:** the engine's own human controller asks the opening bid as a
  cancellable number box too (`PlayerControllerHuman.announceRequirements`, `getInteger`), so its
  Cancel would crash the same way; it is not copied. Topping is `confirmBidAction` (a yes/no, No
  allowed) and then `chooseNumber` 1-9 (already mandatory): unchanged.
- **Page** (`frontend/src/match.ts` reads `counts`; `QuestionWindows.tsx` `dialWords`,
  `NumberWindow`): "Your starting bid", the card's line, "Bid N life", opening at 0, no "Most you can
  pay". `protocol/README.md` documents `counts`. **The card's line:** Canvas 26 drew a shortened
  sentence ("... The highest bidder loses that much life and draws four cards."); the window shows
  the card's own two sentences about the bid ("Each player may bid life. You start the bidding with
  a bid of any number."), as the canvas's "uses the card's own sentence" and UI-011 ask.
- **Worker suite:** 413 tests, 0 failures. **Bite (TEST-004):** with `mandatory` back to the cost's
  flag alone, `theStartingBidHasNoPassAndTheGameGoesOn` fails ("no Pass: the spell is resolving and
  the caster must open"); restored, all three pass. **Page bite:** with the bid branch of
  `dialWords` removed, both new tests fail (the window read "Choose X" / "Cast Pain's Reward with X
  = 9"); with the dial starting at the top again, the screen test fails ("expected '9' to be '0'").
  vitest 216 files, 2813 tests, all pass; before `match.ts` read `counts`, the screen test failed
  while the pure `dialWords` test passed (the field was dropped on arrival).
- **Lab** (`scripts/phase12/recipes/groups-2.json` CH-BID, `steps_batch2.bid`): the recipe waits
  for the bid (`asked`), shoots both seats, then answers 1 only when the question is mandatory and
  counts "bid". Against a worker built from main: WRONG, "NullPointerException: Cannot invoke
  java.lang.Integer.intValue() because the return value of ... announceRequirements ... is null --
  while resolving Pain's Reward". The defect's own repro (the bid step replaced by `{"answer":
  "none"}`): WRONG on main's worker, PASS on this one (the pass is refused and the harness answers).
  CH-BID with this worker: PASS three times; full `groups-2`: 59 of 59 recipes PASS (twice);
  `check-snapshot-first`, `-hidden-hands`, `-hidden-log`, `-kinds`, `-hidden-information`,
  `-hidden-mulligans` clean over its traces; `check-wording` 0 hits on CH-BID's trace. The witness
  (the confirmBidAction question) is unchanged.
- **Real clicks (stack B, 8081, image rebuilt from this branch; the server container's
  `/app/forge/forge-worker.jar` holds `isStartingBid` and "Your starting bid for ").**
  `match-groups.spec.ts`, batch 2, `PROXIC_GROUP_ONLY=CH-BID`, with the groups-2 picture deck:
  passed four times (one into the evidence folder, three into scratch). The browser `bid` step
  (`groups-steps-2.ts`) reads the title, the 0, "Bid 0 life" and that there is no Pass or Cancel,
  clicks + once by a real mouse click and checks "Bid 1 life" before clicking it. Shots in
  `local/notes/phase-12/shots/gate-9-groups/`: `CH-BID--question--seat1.png` (the window as Canvas
  26 A: "PAIN'S REWARD / Your starting bid", the card's line, 0, None, "BID 0 LIFE", no Pass and no
  act button), `CH-BID--bid--seat2.png` (Pat: "RudeLeft's move / Making a choice for their Pain's
  Reward"), `CH-BID--question--seat2.png` ("Top the bid? RudeLeft's bid is 1 life." No / Yes) and
  `CH-BID--after--seat1.png` (RudeLeft 19 life, library 78 -> 74, Pain's Reward in the graveyard,
  Pat 20, main 2).
- **The groups driver** (`frontend/e2e/groups-driver.ts`), found by looking at the first shots:
  while a custom step named a question by its kind (CH-BID's `asked` for Pat's "Top the bid?"), the
  driver's routine could answer that same question in the moment between the step looking and the
  window arriving -- by its gold button, Yes -- so Pat topped the bid (Pat 17 life, "Pat raised the
  bid to 3 life"). The routine now leaves alone, on that seat, the question the waiting step names
  (by kind, or for a yes/no without a kind, by the button the step names: the step's own test, so
  only the race changes). Rerun with it: batch 2 CH-OPT-REPLACE, CH-DICE, CH-UNLESS-PAY,
  CH-OPTIONAL, TR-COUNTERS (5 of 5) and batch 1 COST-LIFE, KW-WARD (`answer-kind`, 2 of 2) pass.
  Also new: the first run's "question" shot came while the mana was still being paid (the `pay`
  step pays one source); the `asked` step before it fixes the moment.
- **Checks:** `tsc -b`, `tsc -p tsconfig.e2e.json`, eslint and prettier (src, e2e),
  check-colours/-layers/-words, `check-doc-refs`, every python and node step of ci.yml's checks
  job, `check-groups`/`check-group-witness`/`pick-representatives`/`lab_groups` self-tests, and
  `evidence.py --check` (and `--check --shots`) pass. Evidence: batch-2 CH-BID verified, G9-B2-D03
  resolved (334 verified, 11 defects).

## Follow-ups

- **"RudeLeft may respond" while the spell resolves** (seen in Pat's shots, not this spec's
  change): the stack card's caption under Pain's Reward says the caster may respond while the
  spell is resolving and asking its questions. Trigger: the owner wants the caption to say "being
  resolved" during a resolution's questions. *(2026-12-21, a documentation check: settled by spec
  0202 in the same release, 1.101.0, whose plaque said "You are choosing" / "<name> is choosing";
  since spec 0256 (1.116.0) the plaque is gone and the act button says whose move it is.)*
- **The caster is asked to top their own bid first** (the engine's bidding order, noted in the
  defect): left as the engine has it. Trigger: the owner asks for the caster's own "Top the bid?" to
  be skipped.
- **The extra-cost dial words** (Taste of Paradise, G9-B2-D01) wait for their own canvas; `counts`
  is the field they will use. *(2026-12-21, a documentation check: done by spec 0204, released in
  1.102.0, with `counts: "extra"`.)*

## Amendments

None.
