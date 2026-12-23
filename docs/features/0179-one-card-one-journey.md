# 0179 — Phase 12 Standard 5, step 2: one card, one journey; no fades; their back turns in place

**Status:** **Approved by the owner 2026-12-11 (by prompt)**, Phase 12 Gate 7a, Canvas 11 and
Canvas 11 v2 (`local/notes/phase-12/canvases/`), Decisions 45-48
(`docs/history/phases/phase-12/PHASE_12_DECISIONS.md`): Decision 46 (E2 B, "no fades"; E6 C, "their back turns in
place"), Decision 47 (E1 A+, "the glide with the answer case") and Decision 48 (Standard 5 approved,
"built in steps (the plain bugs first, then the glide and no fades, ...)"). The approved standard is
`docs/standards/PHASE_12_APPROVED_STANDARDS.md` Standard 5, items 2, 3, 4 and 8. The research is
`docs/history/phases/phase-12/standards/GATE_7A_CASTING_STACK_PROPOSAL.md` sections E1, E2 and E6.
**Built:** on branch `p12-glide` (from main at 8558dd7e); not pushed, not released. *(2026-12-17, a documentation check: released in 1.97.0.)*
**Follows:** spec 0174 (step 1, the five plain bugs: all kept), 0068 (the big card by the stack),
0091 and 0105 (the flight to the stack), 0110 (the casting card at the stack's next slot), 0044 (the
other player's card back and its turn), 0028 and 0100 (pointing at a stack strip), W-20 / 0066 item 5
(the stack while asked).

## What the player sees (plain English)

1. **One card, from your hand to the stack.** You cast Shock and pay. The big Shock card stops
   swaying, its sparks and cost fade, and the same card glides at full strength onto its place on
   the stack. Before, a second "flying" copy took its place for the trip and set off a moment later.
   Now nothing is swapped, dimmed or redrawn, and nothing is blank on the way. The countdown still
   starts once it has landed (spec 0174).
2. **Answering a spell, the card waits beside it.** Pat casts Shock at you, and you answer with
   Counterspell. Your big Counterspell waits beside Pat's Shock, at the same size Pat's Shock is
   drawn, and never covers the Shock or its caption. You aim at the Shock (it glows; the gold aim
   line runs to it), then pay. The same Counterspell card then glides onto the top of the stack.
3. **No fades over the stack, and one size.** Moving the pointer over the stack fades nothing and
   brings nothing to the front. Your big card no longer turns see-through over stack cards. The stack
   keeps its readable size while you are asked something, so Pat's Shock does not shrink as you aim
   at it. It steps back to the small size only when a card you can choose lies under the readable
   column, or while the "Still to pay" pill shows (that is left to the abilities step).
   *(2026-12-21, a documentation check: that pill is gone. Spec 0184 paid abilities on their own big
   card, and spec 0254 item 6 finished it for every ability and trigger.)*
4. **Pat's card turns over where it waits.** Pat answers your Shock with Counterspell. You see Pat's
   card back rise beside your Shock. Once it is cast, that same card turns face up where it waits,
   holds for a moment so you can read it, then glides onto the stack. Before, a separate card did the
   turn and the trip. While it is a back, the face is not on the page at all (spec 0044 kept).

## Technical plan

- **One element (`GameScreen.tsx`).** The casting card and its journey are drawn from one keyed list
  (`key = card id`). When the card stops casting, it stays as a `departing` entry (drawn exactly as
  it was, `going`) until the flight is set, then it gets `leave`. React keeps the same element the
  whole way. The old `CastingFlight` stays only for the cancelled or hidden cases (the back that never
  turns, a hidden flight).
- **The journey (`CastingCard.tsx`, `leave`).** On leaving, the sway is eased to straight over
  `CALM_MS` (200 ms, paced), the embers fade, the cost folds away. Then the card glides from where it
  stands to its stack spot over `FLY_MS` at opacity `FLIGHT_END_OPACITY` (1) with `MOVE_EASING`, the
  0091 landing arc kept, and a `SETTLE_MS` hop if the spot moved meanwhile. Your own card sets off at
  once: the 2026-11-01 `DECIDE_MS` wait before your own flight is gone. While held, the back state,
  the pips and the step-aside are frozen.
- **Their back turns in place (`leave.reveal`).** The back is wrapped in a `.gs-cast-turn` leaf. Only
  when the reveal starts are the face leaf (scaleX 0) and the flash drawn on the same element. The
  scaleX flip is followed by the `HOLD_MS` hold, and then the same glide.
- **Placed for the readable stack.** Every casting card is placed with
  `castingStackBox(..., CAST_PLACE)`, where `CAST_PLACE = STACK_READ_SCALE`. The answer case is
  therefore beside the readable stack, never over it. This replaces 0174's `seenFor`.
- **One size (`Board.tsx`, `stepAside.ts`).** `stackScaleSeen`'s first argument is now
  `chooseUnderStack(geometry, boxes, choosable, count)`: true only when a choosable card's box covers
  a readable column spot. Before, any question made the stack small.
- **No fades, no jumps.** `seeThroughOf` never fades the big card for a stack card
  (`NEVER_SEE_THROUGH = '[data-zone="stack"]'`). A pointed stack strip keeps its own level
  (`LEVEL.stackFront - i`). Its jump to `LEVEL.stackPointed` is gone.
- **Timings.** `ARRIVE_SPELL_MS` is unchanged. Your own spell is on the stack 150 ms sooner
  (`DECIDE_MS` dropped). The other player's path is unchanged (turn, hold, fly). The one new constant,
  `CALM_MS`, is classified in `motion.test.ts`. Page only: no worker, server or protocol change.

## Decisions this overturns

- **Spec 0110's waiting place over the stack and its settle:** the casting card waited at the small
  stack's next slot and settled there. It now waits beside the readable stack (Standard 5 item 3).
- **W-20 / spec 0066 item 5, "the stack shrinks while you are asked":** narrowed to "only when a
  choosable card lies under the readable column" (Standard 5 item 4, one size).
- **Spec 0068 item 2's see-through over the stack** (narrowed by 0174 to choosable cards): stack cards
  never fade the big card now. Choosable table cards still do.
- **Specs 0028 and 0100, the pointed stack strip coming to the front:** removed (nothing jumps).
- **The 2026-11-01 item 2 `DECIDE_MS` wait before your own card flies:** dropped for your own cards.
- **Spec 0044's separate reveal flight:** the turn now happens on the same element. Hidden
  information is unchanged.
- **Spec 0174's `seenFor`** (your own card placed at `STACK_SCALE`): replaced by `CAST_PLACE`.
- **Specs 0091 and 0105's separate flight card** for a seen cast: it is now the same card.
  `fixes0068`, `fixes0091`, `fixes0110screen` and `fixes0174screen` were changed to say so.

## Scope

In: Standard 5 items 2, 3, 4 and 8, for spells cast from the hand. Out (later steps of Decision 48):
the readable pile and its magenta edge (item 5), the plaque (6), leaving the stack (7), and abilities
and triggers (9). The "Still to pay" pill's step-back stays until step 9.

## Rules and boundaries

Hidden information (HID): the other player's face is not drawn until their spell is cast and
revealed. No "Forge" in player text. Transform and opacity only. Nothing jumps (Phase 10,
`motion.test.ts`). Gate 6's far spot beside the stack is a fallback only (see below).

## Acceptance tests

| ID | What | Where |
|----|------|-------|
| F-0179-A | Your cast: the same element from its place to the stack, never removed and redrawn; it calms over `CALM_MS`; the glide starts at once; every keyframe is at opacity 1; it ends on the readable 1-item slot; the stack slot is hidden in the air and solid at landing; one removal at the end | `fixes0179screen.test.tsx` |
| F-0179-B | The answer case: Alice's Counterspell waits at `castingStackBox(g, 1, READ)`, with no overlap with Bob's Shock or its badges; the stack stays readable while she is asked; the glide ends on the 2-item front slot | `fixes0179screen.test.tsx` |
| F-0179-C | One size, no fades: the stack stays readable during a target question; pointing at a lower strip keeps its level, with no see-through; `chooseUnderStack` | `fixes0179screen.test.tsx` |
| F-0179-D | Their back turns in place: the face is not in the page before the reveal (HID); the flip runs on the same element's leaves; no glide before turn plus hold; then a glide onto the front at opacity 1; one removal | `fixes0179screen.test.tsx` |
| F-0179-E | Real-click game (TEST-012) on both seats, every painted frame: for the Shock and the Counterspell on each seat, one element, no gap, no jump, no size jump, solid, travelling frame by frame, ending on its stack card; their card turning in place; no half-faded stack card; the answer case beside the Shock and its caption; the pointer over the stack changing nothing | `e2e/match-stack-hand-off.spec.ts` |

## As built

Built 2026-12-11 on `p12-glide` (from main at 8558dd7e). Page only.

- **Unit tests:** `fixes0179screen.test.tsx`, 5 tests (F-0179-A..D). The 0068, 0091, 0110 and 0174
  tests were changed for the overturned decisions above, and `motion.test.ts` classifies `CALM_MS`.
  The whole frontend suite passes (194 files, 2559 tests), with typecheck, eslint and prettier.
- **Mutations** (each change undone on its own; vitest over the 0179, 0174, 0110 and 0068 tests).
  All 10 were caught:
  1. the `departing` frame dropped (the element is redrawn at the hand-off): caught by F-0179-A, B
     and D;
  2. your card placed for the half-size stack again: caught by F-0179-B and D, F-0174-C and F-0110-C;
  3. any question shrinks the stack again: caught by F-0179-B and C;
  4. a pointed stack strip jumps to the front again: caught by F-0179-C;
  5. stack cards make the big card see-through again: caught by F-0179-C and F-0110-C;
  6. their face drawn while still a back (HID): caught by F-0179-D and two F-0174-C tests;
  7. your card waits before it sets off (`DECIDE_MS` back): caught by F-0179-A and B;
  8. the journey dims as it lands: caught by F-0179-A and D, and F-0174-A;
  9. the sway is not calmed: caught by F-0179-A;
  10. a choosable card under the column ignored: caught by F-0179-C (`chooseUnderStack`).
- **Real-click game F-0179-E (TEST-012; run on local stack B, 1920x1080, rebuilt from this branch):**
  passed 3 runs in a row (50.0 s, 57.8 s, 49.2 s), plus a fourth run with the frame strip. The
  measurements were the same in all three runs:

  | Journey (seat:card) | Elements | Gaps | Largest move between frames | Size change | Weakest | Travel frames | Ends off its stack card |
  |---|---|---|---|---|---|---|---|
  | host:Shock (own) | 1 | 0 | 1.7 px | 1.3% | 1 | 25 | 0.01 px |
  | guest:Shock (their back, turned) | 1 | 0 | 1.7 px | 1.3% | 1 | 25 | 0.01 px |
  | host:Counterspell (their back, turned) | 1 | 0 | 25.8 px | 1.3% | 1 | 33-34 | 0.01 px |
  | guest:Counterspell (own, answering) | 1 | 0 | 25.7 px | 1.3% | 1 | 33-34 | 0.01 px |

  The turn took about 29 frames on the other player's screen, with 0.0 px of movement while turning.
  No stack card was ever drawn half-faded. In the answer case, the guest's own card sat at x 996-1239
  and the host's Shock at x 1338-1630, so neither the card nor the caption was overlapped, at opacity 1.
  The real pointer over the card and over the stack left every opacity at 1, nothing see-through,
  and one level (4900).
- **Check-building findings:**
  - The first run counted the Counterspell journey as never ending. The e2e bot passed the moment the
    card was cast, before it had landed. The planned exchange now passes only once no casting card
    is on the screen. There is no catch-all pass.
  - Playwright's trace snapshots stalled both pages for about 0.7 s at once, so a whole glide was
    drawn in no frames. The spec now turns trace off (the game writes its own frame JSON), counts
    stalled frames apart, and requires more than 8 travelling frames per journey.
- **Frames:** `local/notes/phase-12/shots/0179/` (contact sheets `sheet-*.jpg`, chosen frames
  `shock-*` and `counterspell-*`, and per-frame JSON). The deck's cards draw as plain coloured
  pictures (green Shock, purple Counterspell) because the test pool has no art.

## Open notes

- Gate 6's far spot (spec 0173) may overlap a card waiting beside the stack. It is used only when
  there is no room beside the stack, and 0174 already placed their back there.
- The e2e level check has only one stack item when the pointer passes over the stack. The two-item
  case is proven by F-0179-C.
- The hold before their card glides is still a timer, as before (it is not hurried).
