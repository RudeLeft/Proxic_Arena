# 0210 — No numbered gem on a card tapped to pay mana

**Status:** **Approved by the owner 2026-12-15 (by prompt, "Fix it in 1.103.0").** **Built (on
main), not released.**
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
