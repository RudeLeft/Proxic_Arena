# 0177 — Phase 12 Standard 4, step 4: ordering, damage and private combat by clicking

**Status:** **Approved by the owner 2026-12-11 (by prompt)**, Phase 12 Gate 6, Canvas 10 v3/v4
(`local/notes/phase-12/canvases/canvas-10-clicks.html` and its v2-v4), Decisions 38, 39 and 42
(`docs/history/phases/phase-12/PHASE_12_DECISIONS.md`), built in steps by Decision 44. The approved standard is
`docs/standards/PHASE_12_APPROVED_STANDARDS.md` Standard 4. Where a Decision differs from the
proposal, the Decision wins.
**Built:** on branch `p12-clicks3` (from main 73217206); not pushed, not released. *(2026-12-17, a documentation check: released in 1.97.0.)*
**Follows:** spec 0176 (step 3), which left items 3, 5 and 6 of spec 0175's "Later steps" to this
spec; spec 0175 (the gold gem); spec 0107 and 0162 (trample's "Change split", whose damage window
this spec replaces).

## What the player sees (plain English)

- **Ordering by clicking pictures** (Decision 42). Ponder shows its three cards: click them in the
  order you want them; each gets the gold gem with its number (1 is the top card) and the window
  counts "2 of 3". The last card is clicked too: Done stays dark until every card has its number.
  Clicking a numbered card takes it back, with the ones numbered after it; Start over (or Esc)
  clears them all. Scry's and surveil's top row and Impulse's bottom use the same gems. Several
  triggers at once: they open numbered in a sensible order (Done is one click, as before); clicking
  a numbered one takes it and the ones after it back, Start over clears, and Done waits until every
  trigger is numbered.
- **Damage dealt by clicking** (Decision 38). Your Craw Wurm is blocked by two Grizzly Bears: a
  window at the Wurm says "Assign 6 damage — Choose a blocker to give it 1 damage. 6 left." Each
  click on a Bears puts an orange damage gem on it with its number (1, then 2); "4 left", and so
  on, until "All 6 assigned." Pointing at a gem shows a small − that takes one point back. Start
  over (or Esc) clears; Done (or Enter) lights only when everything is assigned. With trample the
  defending player's life can be clicked too, but only once every blocker has enough to be
  destroyed (the window says so if not). Arc Lightning: "Divide 3 damage"; click the creatures and
  life totals it targets, each at least 1. The game still checks the split; if it refuses, the
  same gems come back for the next try. The other player sees none of it until it is sent.
- **Attackers private until sent** (Decision 39). While you choose your attackers, your opponent
  sees "Choosing attackers" and the ring, never which creatures you have chosen, even after the
  game has been told about some of them: nothing is marked attacking on their table until you
  press Attack. Blockers the same way.
- **Two fixes from 0176.** The wrong-click note ("Hexproof: ...") never covers a gem or the card it
  is about: it sits above the card, or below, or beside it, whichever is clear. And once the count
  is reached the title says it is ready: Electrolyze at "2 of 2" reads "Two targets chosen", not
  "Choose a target", with Done lit.

## Not built (blocked; for the owner)

Cancel at the mode step and taking back a land tapped for mana stay as spec 0176 left them: the
coordinator is asking the owner.
*(2026-12-21, a documentation check: both were then built, Cancel at the mode step as spec 0180 and
taking back a land as spec 0183, and released with this spec in 1.97.0.)*

## Calls I made (Standard 4 is silent)

- The damage window starts empty ("6 left"), as Canvas 10 v4 Q4 and the owner's words ("you keep
  clicking targets until all damage is assigned"), not filled in the usual way as the old tray
  was. This changes spec 0107's F-0107-J ("opens filled in 2 / 4") and spec 0162's checks; they
  now deal by clicking (their tests are updated, their meaning kept).
- The damage gem is the gold gem's cut in Standard 2's damage orange (named colours `attack`,
  `orange33..orange79`); while damage is dealt every gem on the table is the damage gem (the gold
  ones belong to other questions and are never shown with it).
- The − shows when the gem is pointed at, over the gem's own face (its number), so it never
  covers the card's or the life's number; a click there takes one point back, and a click on the
  card gives one more. (First tried at the bottom right: on stack B it sat over the life number,
  and at the top left it went under the player panel's edge.)
- Trample: Done stays dark while the player has points and a blocker has less than lethal, with
  the reason in the window. Divided damage: Done dark until each target has 1. Deathtouch and
  the rest are the game's to check (it asks again, the gems kept by what is being dealt).
- Words: "Choose a blocker or the player to give it 1 damage." (the word list's "Choose", not the
  canvas's "Click"), "N left.", "All N assigned.", "Divide 3 damage" (no longer "Split 3 damage").
- Triggers at once keep spec 0043's suggested order, numbered, so Done stays one click there; the
  canvas's "Done only when all are numbered" holds because they all are.
- Private combat: the worker hides, from the other seat and from watchers, the attackers (or
  blockers) the declaring seat has told the game about while it is still declaring; its own seat
  sees them. The waiting line and ring are spec 0173's, unchanged. A declaration sent and refused
  by the game (a lone blocker on a menace attacker, spec 0125) was sent: that board shows the
  refused block to everyone, as spec 0125's refusal needs.
- The wrong-click note tries above, below, right, left (inside the table), then above every gem in
  its column.

## How it is built

- **Worker** (`forge-worker/.../game/`): `PrivateCombat.hide` strips the attacking / blocking
  flags and the combat entries of the cards being declared from a snapshot; `GameHost` keeps the
  declaring seat (`declaring` / `declared`) and calls it for every other seat and the public view;
  `CombatChoices.declareAttackers` / `declareBlockers` set and clear it around the question loop.
- **Page** (`frontend/src/`):
  - `battlefield/dealing.ts` (new): the question as clicks to deal, `dealClick`, `dealTakeBack`,
    `dealWhy`, `dealReady`, `dealSteps` (the old trays' answers, `cardPlans` `damageSteps` /
    `divideSteps`), the words. `DealWindow.tsx` (new): the window at the attacker or spell.
  - `PickGem.tsx`: `GemTone` and the orange cut with its −. `GameScreen.tsx`: the points state,
    a table click deals, the − (a capture click), the life totals' gems, `TableContexts`, the
    note's placement (`WrongNote`, `choosing.ts` `notePlace`). `CardTrays.tsx`: the order tray's
    gems, count and Start over, no last card auto-numbered; the damage and divide trays removed.
    `TriggerWindows.tsx`: the triggers' gems, count, take-back. `QuestionWindows.tsx`
    `targetsTitle`: "Two targets chosen". `game.css`: the damage gem and the tile gem size.

## Checks

- **F-0177-A** (ordering): gems in click order, "2 of 3", no auto-numbered last card, take-back
  with the ones after, Start over; triggers likewise. `clicks0177.test.tsx`; real page
  `e2e/match-clicks-0177.spec.ts`; `match-card-trays.spec.ts`, `match-surveil.spec.ts`.
- **F-0177-B** (damage): starts with all left, a click per point, none past the total, the −,
  trample's lethal rule, each divided target at least 1, the same answers as the trays.
  `clicks0177.test.tsx`, `fixes0107screen.test.tsx` (F-0107-J), `wording0113a.test.tsx`; real
  page `match-clicks-0177.spec.ts`; real games `match-damage-tray`, `match-trample`,
  `match-trample-walkers`, `match-numbers`, `match-spell-choices`.
- **F-0177-C** (private combat): `PrivateCombatTest`; Mechanics Lab `check-take-backs.py`
  `attack-one` and `block-one` read both seats' boards while the choice is made and after it is
  sent; a real game `e2e/match-private-attack.spec.ts` (the guest's socket receives boards while
  the host chooses, none shows the attack; after Attack, it does).
- **F-0177-D** (the note): `clicks0177.test.tsx` `notePlace`; real page
  `match-clicks-0177.spec.ts` (the note's box crosses no gem and not its card).
- **F-0177-E** (the title at the count): `QuestionWindows.test.ts`; real page.
- **Mutation check**: listed in the build report.
- Pictures: `local/notes/phase-12/shots/0177/`.
