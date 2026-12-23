# 0184 — The same card leaves the stack, and abilities paid like spells

**Status:** **Approved by the owner 2026-12-11 (by prompt)**, Phase 12 Gate 7a, Standard 5 step 4
(`docs/standards/PHASE_12_APPROVED_STANDARDS.md` Standard 5 items 7 and 9; Decisions 46 E5 A and
47 E7 b in `docs/history/phases/phase-12/PHASE_12_DECISIONS.md`; Canvas 11 v2's E5 and E7 drawings).
**Built:** on branch `p12-leave` (from main 7ea8af93); not pushed, not released. *(2026-12-17, a documentation check: released in 1.97.0.)*
*(2026-12-21, a documentation check: spec 0254 item 6 (Decision 120, 1.114.0) finished "Later" below: an ability is paid on its own card at the stack's next spot also when the stack is not empty, "Still to pay" is gone, and a trigger's cost is paid the same way under its own card, so the pill this spec kept for triggers and answers is gone too (`.bf-stack-owe` with it). Spec 0256 removed the plaque this spec kept clear of.)*
**Follows:** spec 0174 (the casting card and the stack's five plain bugs), spec 0179 (one card, one
journey; no fades), spec 0181 (the readable stack and its plaque), spec 0074 (a countered spell's
beam and ash), spec 0062 (each mana ball flies to the symbol it paid).

**Since spec 0265 (Decision 133):** the "Ability" / "Trigger" words plate on the stack card, its leaving drawing and
the card being paid for is gone; the cards are clean and pointing at a stack card opens its popup.

## What the player sees (plain English)

- **A spell that resolves leaves as itself.** You cast Shock at Pat's Raging Goblin and it
  resolves: the Shock card on the stack lifts a little while its spark runs to the Goblin, then
  glides into your graveyard and lands there, solid all the way. Before, it faded to almost
  nothing on its way, so it looked as though it vanished.
- **A countered spell visibly goes to its owner's graveyard.** Pat counters your Raging Goblin:
  the beam strikes it, it turns to grey ash and glides into your graveyard, seen all the way in.
  Before, it faded out just before it reached the graveyard.
- **A permanent spell lands in its place.** A Raging Goblin that resolves goes from its stack card
  to its place on the table as one card, solid from the first moment. Before, it started faint at
  the stack and grew solid on the way.
- **The rest of the stack moves down after.** When the front card leaves, the cards behind it wait
  until it has lifted off, then move down into place, instead of sliding under it.
- **Abilities are paid like spells.** You click Bonesplitter's Equip {1} and your Goblin. While
  you pay, Bonesplitter's own card stands at the stack's next spot, a little smaller than a spell
  being cast (1.5 times the old small paying card), swaying with sparks. Its cost sits under it
  and lights up as each mana ball lands, like a spell's. When it is paid, that same card glides
  onto the stack, growing only a little. Before, a "Still to pay" pill stood alone there and the
  whole stack shrank while you paid.
- **The stack keeps its size while you pay for an ability.** It no longer steps back to the small
  size (spec 0179's one size, now for abilities too).
- **Triggers are unchanged.** A trigger that asks for mana (pay {1} or it is countered) keeps the
  plain "Still to pay" pill.

## Calls I made

- The resolving card lifts 6% of a card's height and grows 4% while its spark runs (the spark's
  own time, unchanged), holds that for the first third of its glide, and is back to its own size
  as it lands. It glides on today's timings (`fights.ts` untouched).
- The countered card keeps the grey ash's 0.75 opacity to the end (it was 0.75 fading to 0 over
  the last 15% of its glide). A spell that fizzles (spec 0079's smoke) and a copy that ends (its
  gold motes) keep their approved looks.
- The ability's card shows the face its stack card will have: the source's picture with "Ability"
  and its words, or the plain card face when no picture may be shown. There is no dark "Ability"
  card in between.
- 1.5 times is 2.25 table cards (the old paying card was 1.5; a spell being cast is the big card;
  the readable stack is 3), so landing on the readable stack is almost a pure move.
- The stack card rises from the paying card only if that card was drawn in the last 4 seconds (the
  board that puts it on the stack follows the last payment at once); a later ability of the same
  card rises from its source as before.
- The paying card stays while the last mana ball lands (the same hold the pill had), then
  0.4 seconds more, so there is never a moment with neither card (the real game showed one such
  frame without it). A cancelled payment takes it away 0.4 seconds after the question.
- Once the stack card has taken over, the ability's cost pips stay at the card's foot (where the
  pill was), without the words "Still to pay", until the last ball has lit its pip. They are
  never under spec 0181's plaque, which sits just under the card. The paying card itself is
  drawn only while the stack is empty, so it never meets the plaque.
- The ability's card shows "Ability" and what the ability does on its plate; when the payment
  question does not say what it does, the plate shows the card's name.
- The paying card comes in with the stack's usual slide-in. It does not rise out of its source
  on the table.
- Only the empty-stack case draws the ability's own card. An ability activated while the stack
  already holds something (an instant-speed pump in response) keeps the pill under the front card,
  as today. See "Later".

## Tests

| Ref | What | Where |
|---|---|---|
| F-0184-A | Resolved: solid all the way (no 0.15 fade), lifted during the spark, lands on the graveyard; the rest of the stack waits for it | `frontend/src/battlefield/fixes0184.test.tsx` |
| F-0184-B | Countered: the ash card's last pose is still drawn | same |
| F-0184-C | A permanent spell: its table card glides from its stack spot at full opacity | same |
| F-0184-D | An ability's own card at 1.5 times with its pips, sway and sparks; held for its last ball; a trigger keeps the pill; the stack keeps its size (spec 0066's test updated) | same, `fixes0066.test.tsx` |
| F-0184-E | Paid: the stack card rises from the paying card, solid, at its place and size; a stale paying card is not used | same |
| F-0184-F | The real-click game: four journeys read frame by frame on both pages (a creature lands, a Shock resolves, a Goblin is countered, Equip is paid) | `frontend/e2e/match-stack-leave.spec.ts` |

The deck is `protocol/fixtures/stack-leave-deck` (CI builds the package).

## Later

- An ability paid while the stack is not empty: its own card beside the stack, like a spell cast
  in answer (spec 0179's answer case), instead of the pill under the front card.

## As built

- `frontend/src/battlefield/Board.tsx`:
  - the resolving ghost (`lift`, solid to its pile);
  - a permanent spell's glide starts solid;
  - the rest of the stack waits RESOLVE_MS (`transitionDelay`);
  - the paying slot draws `AbilityPaying` at ABILITY_PAY_SCALE;
  - `payRise` / `paidFrom` let the stack card rise from the paying card;
  - the held and lingering paying card;
  - quiet pips under the landed ability;
  - `stackScaleSeen` is no longer told about payments.
- `frontend/src/battlefield/graves.ts` (`counterPose`): no end fade.
- `frontend/src/battlefield/AbilityPaying.tsx`: the ability's own card.
- `frontend/src/battlefield/leaving.ts`: the constants, `liftFrames` and `payingAbility`.
- `frontend/src/battlefield/GameScreen.tsx`: passes the ability being paid for.
- `frontend/src/battlefield/CastingCard.tsx`: `Embers` exported.
- Unit tests: `fixes0184.test.tsx` (14 tests). Spec 0066's F-0066-E is updated for the one size.
  Every mutation of the new logic was caught, except one equivalent mutant: the "asked" flag
  passed to `payingAbility`, which Board's own `stackPayLive` check already covers.
- The real-click game ran on stack B twice, once without and once with the frame strip; both
  passed. Every journey on both pages had 0 frames missing, 0 frames with two of it, and a
  hand-over distance of 0 px:
  - **A creature lands:** stack card to table card, solid, about 30 frames moving.
  - **Resolved:** the Shock's stack card lifts and is solid all the way into the host's
    graveyard (about 1 px from its tile), about 37 frames moving.
  - **Countered:** the grey card is drawn at 0.75 to the end and reaches its owner's graveyard
    (about 1 px from the tile).
  - **The ability:** the paying card is drawn at scale 2.25 and hands over to its stack card
    13 px off, solid. The stack card then grows onto the stack over about 20 frames, with at
    most a 3 px step between frames.
- The largest step between frames is a fast glide, not a jump: about 57 px for the creature
  and up to 79 px for the countered card. The 79 px was across a 56 ms frame, about three
  dropped frames.
- After the rebase onto 0181 and 0182 the game ran once more on stack B and passed. In 118 frames
  the plaque and the ability's pips showed together, and they never overlapped.
- Frames and screenshots are kept in `local/notes/phase-12/shots/0184/` (git-ignored), with
  contact sheets `0184-strip-*.jpg`.

## 0184b: the "lands" journey failing (2026-12-11)

- **What failed.** From 0181c's runs on, "host: lands" failed on every run: the stack card was
  seen for about 3 frames and the table card started at its own place, about 670 px off.
  The same failure came with 0181c's change switched off, so it was not from 0181c.
- **The cause was the test, not the page.** A debug run logged the host's clicks. The bot's
  "not my move" branch looked for priority and found none. A moment later the Goblin reached
  the stack, and the branch's `passButton(page)` click took the first act button, which was by
  then "Resolve Pat's Raging Goblin". That passed while the guest's card was still flying in,
  before the journey's stack card had landed. The guard on the resolving pass
  (`.gs-cast` count) was never reached on that path.
- **The fix is in `frontend/e2e/match-stack-leave.spec.ts`:**
  - the "not my move" branch clicks only a question's `button.gs-pass`;
  - both resolving passes wait for `landedOnBoth()`: no casting card on either page, and every
    stack card drawn solid on both.
- **Product:** no change. The page offers Resolve while the card flies in, as it did when 0184
  passed.
- **Stack B:** three clean runs of `match-stack-leave.spec.ts`, the first with the frame strip.
  The lands journey went stack then table, with a hand-over of 0 px, landedFirst true, and
  about 30 frames moving. The strip is in `local/notes/phase-12/shots/0184b/strip/`
  (`goblin-host-2849` to `-3910`).

## 0184c: "host:counterspell: no jump between frames" on CI (2026-12-11)

- **What failed.** CI run 48866173828 (main 59cd919b) failed `match-stack-hand-off`'s spec
  0179 check on both tries. It measured 47.4 px, then 61.2 px, against a limit of 40 px
  between frames.
- **It was a fast glide read at CI's frame rate, not a snap.**
  - Earlier main runs measured the same journey at 23.8 to 24.0 px, with one run at 39.7 px.
    The same glide gave a different worst step, which is what dropped frames do.
  - Locally the Counterspell's glide is one smooth eased curve, about 368 px long. It peaks
    at about 1.45 px per ms, or 24-26 px in a 17 ms frame.
  - A 47-61 px step therefore needs a 32-42 ms frame. The check already allowed frames up to
    60 ms (STALL_MS). On CI the glide took 26 frames, against 34 locally, so its frames were
    longer.
  - CI frames were not downloaded. Lengthening frames locally with CPU throttling or a busy
    main thread did not change the frame times.
- **The check is now per frame time.** `journeyOf` in `frontend/e2e/match-stack-hand-off.spec.ts`
  counts a step as px per 60 Hz frame:
  - the formula is `px * 16.7 / max(frame ms, 16.7)`;
  - frame times come from requestAnimationFrame's own time (`ft`), not from when the tick
    ran;
  - the limit stays 40;
  - `jumpPx` and `jumpMs` are logged with it.
  - No other spec asserts this measure. `match-cast-step-aside` already scales its allowance
    by frame time, and `match-stack-leave` records jumps without asserting them.
- **A real snap still fails.** With the glide's easing mutated to `steps(3, jump-none)`, the
  card jumps 184 px in a 17 ms frame. The check read 177.5 and failed. With the mutation
  reverted, the spec ran three times clean on stack B.

## 0184 fix d: an ability's paid pips stood in a column over its words (2026-12-17)

**Built (on main), released in 1.109.0.**

- **What was wrong.** Found in the Gate 9 live reshoot (Decision 98 S3 A). Gemstone Array's
  charge ability, The Mind Stone's harness and Fleecemane Lion's monstrosity were each paid on
  an empty stack. Once the stack card had taken over, the payer's own screen showed the paid
  pips as a tall column of large pips, one under another, over the "Ability" words plate. The
  other player's screen was clean. Shots: `local/notes/phase-12/shots/gate-9-groups/live-reshoot-d98/`
  (`CNT-NAMED--stack--seat1.png`, `ST-ATTR-HARNESSED--stack--seat1.png`,
  `ST-MONSTROUS--stack--seat1.png`).
- **The cause.** There were two, both in `frontend/src/battlefield/battlefield.css`:
  - The landed card's quiet pips (`.bf-stack-owe.bf-owe-quiet`, drawn by Board's stack slot)
    kept the trigger pill's place: `bottom: 1.5%`, inside the card's foot, which is where the
    words plate is.
  - The pill is placed at `left: 50%`, so its width shrinks to fit inside half the card.
    `.bf-owe-pips` wraps, so the pips fell one per row. The paying card's pips
    (`.bf-pay-ability > .bf-stack-owe`) had the same squeeze: a column under the card. A
    real game measured 2 pips in 2 rows and 5 pips in 5 rows. Spec 0203's tax coins had met
    the same squeeze and were fixed with `width: max-content` (`.bf-owe-foot`). The foot itself
    was measured the same way for abilities and spells, and the casting layout does not set
    the direction.
- **The fix follows the spells' rule.** A spell's cost row sits under its casting card, side by
  side (`.gs-cast-cost`). An ability's pips now do the same, on the paying card and on the
  landed stack card alike:
  - under the card (`top: 103%`);
  - their own width (`width: max-content`);
  - wrapping only past the card's own width (`max-width: 100%`).
  
  This is where the paying card already held them, so the hand-over does not move them. "At the
  card's foot" in this spec now means just under it. Spec 0212 moved the plaque beside the
  stack's foot, so nothing else is drawn there. Nothing else changes:
  - the pips' size;
  - the lit colours and the balls;
  - how long the pips stay (until the last ball has lit its pip, then `PILL_HOLD_MS`);
  - the "Still to pay" pill of a trigger, of an ability paid in answer, and the one the other
    player sees.
  
  Loyalty abilities have no mana pips. Tap-and-mana abilities (The Mind Stone) and an ability
  from a card in hand (cycling) take the same quiet pips, so the same rule.
- **Tests.**
  - `frontend/src/battlefield/fixes0184.test.tsx`, "0184 fix d" (4 tests):
    - the landed pill is the slot's own child, never inside the card;
    - both rules are under the card and `max-content` up to the card's width;
    - a trigger's pill keeps its foot.
  - Bite: with the old style sheet, the two rule tests fail. The DOM test is a guard and passes
    either way.
  - `frontend/e2e/match-ability-pips.spec.ts` (new, TEST-012) plays three real games: Gemstone
    Array ({2}), Fleecemane Lion's monstrosity ({3}{G}{W}), and Serra Angel cast ({3}{W}{W}).
    - It uses the batch-4 recipes and deck (`groups-4-deck.zip`, which CI already builds) and
      `groups-driver.ts`.
    - A frame watcher on the payer's page reads every frame's pips against their card. It checks
      that the pips are never a column, never over the words, never inside the card and never
      wider than the card. The spell's row must stay one row.
  - Bite on stack D, against the old build:
    - The first run failed both ability games with "not a column" (2 pips in 2 rows, 5 pips in
      5 rows).
    - The spell game also failed that run. Its swaying card turned the row, so rows read from
      the drawn boxes looked like two. Rows are now read from the layout.
    - On the second run, with that measure, Fleecemane failed the same way and the spell passed.
      Gemstone's game stopped at a waiting step that has since been taken out: the shot now
      waits beside the game, not as a step.
    - With the fix, all three games passed.
- **Seen.** Shots of each moment are in `local/notes/phase-12/shots/0184d/` (git-ignored),
  `before/` and `after/`.
  - Gemstone Array after: both red-lit pips side by side under the card, and "RudeLeft puts a
    charge counter on Gemstone Array." is whole. The pill ends above the Gemstone Array table
    card.
  - Fleecemane Lion after: three pips over two, under the card, and "Monstrosity 1" is clear.
  - Serra Angel: one row of five pips under the casting card, the same before and after.
