# 0210 — No numbered gem on a card tapped to pay mana

**Status:** **Approved by the owner 2026-12-15 (by prompt, "Fix it in 1.103.0").** **Built (on
main), not released.** *(2026-12-17, a documentation check: released in 1.103.0.)* *(2026-12-21, a
documentation check: the gold TAP sign this spec keeps on a paying card was replaced a release later
by the one grey tap mark on the card's top-left corner (spec 0211, Decision 85); the no-gem rule is
unchanged.)*
**Follows:** the owner's report that tapping several lands puts the numbered diamond on each
land's corner, analysed in `local/notes/phase-12/gate-9/diamond-analysis.md` (shots in
`local/notes/phase-12/shots/diamond/`); spec 0175 (the gold gem, Decision 36), spec 0183
(Decision 54: lands tapped for mana wear the TAP sign and no gold number), spec 0070 (the held
pay marks).

## Why

Spec 0183 made one call: a land tapped to pay mana wears its TAP sign and **no** numbered gold gem,
because a payment has no count. That held only while the "Pay the mana" question was on screen.
The moment a land was clicked, the server's receipt cleared the question, and the page's held pay
marks (kept 1.5 seconds so no sign flickers while the answer travels, spec 0070) were numbered as
chosen picks. So each land flashed a gem between clicks, and after the last land every land used
for the spell wore gems 1, 2, 3 for about a second and a half.

## What the player sees

RudeLeft casts Steelform Sliver ({2}{W}) and clicks three Plains. Each Plains tips over with its
TAP sign and lights a mana symbol, as before. **No Plains ever shows a numbered gold gem**: not
while the payment is asked, not between clicks, and not after the spell is paid. The same for a
mana rock (Sol Ring, a Treasure) or a mana creature (Llanowar Elves) tapped through the payment.

Nothing else changes: the TAP sign, the lean, the take-back by clicking a tapped land (spec 0183)
and the gems everywhere else (targets, cost picks, discards, attackers and blockers, ordering,
damage) are as before.

## Scope

In: every card picked through the mana payment question, on the payer's own screen, while asked,
while the answer travels, and during the 1.5-second hold after the payment ends.

Out (left exactly as they are, the owner has not decided them; Canvas 33 asks): Convoke, Improvise
and Waterbend, which tap creatures or artifacts through their own pick question and keep gems
1, 2, 3 and a Done. A cost that taps lands as a **cost** ("Tap two untapped lands you control") is
a cost pick with a count and keeps its gems. The other player's screen is unchanged (it is never
sent the picks).

## Rules and boundaries

- **Where the fact lives.** Each held pay mark carries whether it came from the mana payment
  (`PayMark.mana`, `payPicks.ts` `paysMana`), so the fact survives the question going away. The
  gems read the mark, never the question on screen.
- **Nothing guessed** (UI-001): "a mana payment" is the question the game asked
  (`applyManaToCost`), never the card's type or words.
- **Hidden information** (HID-001): nothing new travels; the page only draws less.
- No server, worker or Forge change. No new look, colour, layer or word.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0210-A | `payMarks` flags the mana payment's picks, and only that question's (Convoke and cost picks unflagged) | `frontend/src/battlefield/fixes0210.test.ts` |
| F-0210-B | The flag survives `withPick` (the card just clicked) and `withoutPick` | the same |
| F-0183-C2 | On the real game screen: the payment asked, a land clicked, the server's `DECISION_ACCEPTED` in: no land has `data-gem`, at once and 1000 ms later (TAP signs still held); a Convoke pick question still numbers its picks | `frontend/src/battlefield/fixes0183screen.test.tsx` |
| F-0210-C | In a real game by real clicks: no gem on the host's Mountains paying for Abrade, after every payment click and once it resolved | `frontend/e2e/match-mana-take-back.spec.ts` (spec 0183's game, TEST-012) |

## As built (2026-12-15) -- what was built, not a change to the spec

- **Frontend.** `payPicks.ts`: `PayMark.mana`, set by `payMarks` from `paysMana(decision)` and by
  `withPick`'s new `mana` argument. `GameScreen.tsx` `gems`: the pay picks whose mark is `mana`
  are left out; the old `payingMana` check (the question on screen) is gone.
- **Bite (TEST-004).** With the origin/main `GameScreen.tsx` and `payPicks.ts` put back,
  F-0183-C2 failed: "Expected [] / Received ["card:4", "card:5"]" -- the defect as reported.
  With only the `!mark.mana` filter removed, F-0183-C and F-0183-C2 both failed. Restored, all
  pass.
- **Real clicks (stack C, 8082, rebuilt from this branch).**
  - The analysis's probe (kept in the scratchpad, not committed), casting deck: the host cast
    Steelform Sliver ({2}{W}) by really clicking three Plains, then tapped two Plains freely. A
    page recorder watching for any gem saw **none**; the gem count was 0 in all 16 shots. Shots
    read, in `local/notes/phase-12/shots/0210/`: `pay-3-a-at-once.png` (two Plains with TAP
    signs, the third just clicked, no gem), `pay-3-b-120ms.png` ("Resolving... Steelform Sliver",
    three Plains with TAP signs and gold edges, no gem: the moment the analysis shot gems 3, 2, 1)
    and `pay-3-c-520ms.png` (the Plains tapped in their pile, no gem). `gems-log.json` holds the
    counts.
  - `match-mana-take-back.spec.ts` passed with its new gem count (`"gems":0`). Its gem check was
    not run against the old code live; the bite is F-0183-C2's.

## 0210b -- Convoke, Improvise and Waterbend (Phase 12 Decision 84)

**Approved by the owner 2026-12-15 (by prompt, Canvas 33 option B: "tap sign, no number").**
**Built (on main), not released.** In 1.103.0 with 0210. *(2026-12-17, a documentation check: released in 1.103.0.)*

### What the player sees

RudeLeft casts Venerated Loxodon ({4}{W}, Convoke) and clicks two Grizzly Bears to help pay. Each
Bear leans with its TAP sign, exactly as a land paying mana: **no numbered gold gem**, not while
asked, not while the answer travels, not in the 1.5-second hold. The cost still owed shows the
progress, and "Done with ..." stays to stop tapping. The same for an artifact tapped for Improvise
and anything tapped for Waterbend.

The numbered gem stays wherever order or count matters: targets; sacrifice, discard and "tap an
untapped creature you control" cost picks (Springleaf Drum: `CostTapType`, a counted pick);
attackers and blockers being chosen; ordering; damage. This replaces the "Out" paragraph's
Convoke, Improvise and Waterbend sentence above.

### How the page tells

The worker asks Convoke, Improvise and Waterbend through one question kind,
`chooseCardsForConvokeOrImprovise` (`MatchController.chooseCardsForConvokeOrImprovise`, the
keyword chosen from Forge's own `artifacts` / `creatures` flags), and asks nothing else with it.
`payPicks.ts` `paysMana` now answers yes for that kind as well as `applyManaToCost`, so each mark
carries `mana` as 0210 built; `GameScreen.tsx` `gems` already leaves such marks out. No worker,
server or protocol change: the question kind is already sent (UI-001: the question the game
asked, never the card's type or words).

### Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0210-A (changed) | `paysMana` and `payMarks` flag `chooseCardsForConvokeOrImprovise`; `CostSacrifice`, `CostDiscard` and `CostTapType` stay unflagged | `frontend/src/battlefield/fixes0210.test.ts` |
| F-0210b-A | On the real game screen: a Convoke question with one Bear tapped: TAP sign, no `data-gem`, "Done with one card" there; a second Bear clicked and the server's `DECISION_ACCEPTED` in: both TAP signs held, no `data-gem` at once and 1000 ms later; a `CostSacrifice` pick still shows gem 1. Replaces F-0183-C2's "Convoke still numbers its picks" | `frontend/src/battlefield/fixes0183screen.test.tsx` |

### As built (2026-12-15) -- what was built, not a change to the spec

- **Frontend.** `payPicks.ts` `paysMana` only (and its comments); the tests above.
- **Bite (TEST-004).** With origin/main's `payPicks.ts` put back, three tests failed: F-0210-A's
  Convoke case and both F-0210b-A screen checks ("while asked" and "the receipt in"); the
  sacrifice check passed, as it should. Restored, all pass.
- **Real clicks (stack E, 8084, rebuilt from this branch).** A scratch probe (kept in the
  scratchpad, not committed; Canvas 33's deck `local/group-decks/p0210/convoke2-pictures.zip`):
  the host cast Venerated Loxodon by really clicking Benalish Hero and Thraben Inspector for
  Convoke, then "Done with two cards", then three Plains. A page recorder watching every
  `data-gem` for the whole game saw **none**; the gem count was 0 after each Convoke click (at
  once, 120 ms, 720 ms), after Done and after each Plains. Shots read, in
  `local/notes/phase-12/shots/0210b/`: `convoke-2-b-120ms.png` (both creatures picked with their
  TAP signs, no number, "DONE WITH TWO CARDS"), `convoke-after-done-120ms.png` ("Pay the mana",
  both creatures tapped, no number) and `after-resolved.png` (the Loxodon in play, each convoked
  creature +1/+1, no gem).
