# 0174 — Phase 12 Standard 5, step 1: the casting card and the stack, five plain bugs

**Status:** **Approved by the owner 2026-12-11 (by prompt)**, Phase 12 Gate 7a, Canvas 11 and
Canvas 11 v2 section E0 (`local/notes/phase-12/canvases/`), Decisions 45-48
(`docs/history/phases/phase-12/PHASE_12_DECISIONS.md`): Decision 45 opened the side gate ("the stack focuses then
defocuses the card with a weird fade", "awkwardly snaps into the stack"), Decision 46 (E2 B, no
fades) and 47 (E1 A+, "the countdown starts when it lands") answered the canvas, and Decision 48
approved Standard 5 "built in steps (the plain bugs first, ...)". The approved standard is
`docs/standards/PHASE_12_APPROVED_STANDARDS.md` Standard 5, item 10 ("Plain bugs fixed regardless");
the research is `docs/history/phases/phase-12/standards/GATE_7A_CASTING_STACK_PROPOSAL.md` section E0 (with A2, A3
and C 7). Each bug has one fix (the proposal's Decision 4).
**Built:** on branch `p12-stack-bugs` (from main at 1.96.0); not pushed, not released. *(2026-12-17, a documentation check: released in 1.97.0.)*
**Follows:** specs 0068 (the big card by the stack; its see-through, narrowed here), 0091 and 0105
(the flight to the stack), 0110 (the casting card at the stack's next slot; its two open findings
closed here), 0044 (an optional cost floats its hand card as the casting card), 0173 (windows point
at their card), 0005 and 0035 (the response countdown).

## What the player sees (plain English)

1. **No blink when the card lands.** You pay for Shock; its big card glides onto the stack. Today
   the flying card fades to a third of its strength and then, for one to three frames, nothing at
   all is drawn before the stack card fades in. Now the flying card arrives at full strength and
   the Shock on the stack is already there, solid, the moment it lands.
2. **The countdown starts when the card lands.** Today the ring and "Resolves in 5" start while the
   card is still in the air, so when you first see the spell on the stack two of its five seconds
   are already gone. Now the ring appears, and the five seconds start, once the card has landed.
   The game itself still waits for an answer: Space and the act button answer at once, as before.
3. **Pat's card back no longer covers your Shock.** When you are not being asked anything your
   stack is drawn large, so you can read it. Pat answers with Counterspell; while Pat pays, Pat's
   card back waited where it would sit over a small stack, on top of your large Shock. Now it waits
   beside the stack you actually see, left of the Shock, never over it.
4. **A modal spell is the big card from its first question.** You click Abrade; it asks "Choose
   one". Today no big card shows: the window points at a raised copy of the hand card, and the big
   card appears only after you pick, somewhere else. Now Abrade becomes the big casting card at its
   waiting place as soon as it asks, the window points at it, the hand does not draw it twice, and
   the same card carries on through the target and the payment. If the spell before it still has its
  card in that place (Pat's Counterspell turning face up there after it resolved), Abrade's big card
  rises once that card has gone, about two seconds later, never under it. Pat's screen is unchanged: Pat
   sees nothing until the spell is cast.
5. **The big card fades only over cards you can choose.** The big card turns see-through when your
   pointer passes over a card it covers, so you can click that card. Today any card on the stack
   did it, even one you cannot choose. Now only a card you can choose does (a stack card does when
   Counterspell asks for its target).
   *(2026-12-21, a documentation check: spec 0179 (Decision 46 E2 B) then took the stack out of it:
   no stack card, choosable or not, fades the big card (`CastingCard.tsx` `NEVER_SEE_THROUGH`);
   choosable table cards still do.)*

## Technical plan

### 0.1 No blank frames at the hand-off (`CastingCard.tsx`, `GameScreen.tsx`, `Board.tsx`)

- The flight ends at full opacity: `FLIGHT_END_OPACITY` (1) in `CastingFlight`'s end keyframes,
  the straight flight and the second hop alike (was 0.35, or 1 only while landing: specs 0091
  and 0105). Standard 5 item 2 / E1 A: "glides at full strength".
- When the flight finishes, `landFlight` marks it `landed` first: `castOnItsWay` then no longer
  hides the stack card, so the stack card is drawn, solid, in the same render as the flight's last
  frame; the flight is removed only after a painted frame (`afterPaint`: two animation frames, or
  `AFTER_PAINT_CAP_MS` when frames are not painted).
- The stack slot that has just landed draws without an opacity transition (Board's `justLanded`:
  `transitionProperty: "transform"`), so it does not fade in from 0 under the flight.

### 0.2 The countdown from landing (`GameScreen.tsx`, `Board.tsx`)

- Board reports whether the stack's front card is still on its way (`onFrontArriving`, from
  `stackWaiting`). `GameScreen` splits `windowOpen` (a response window is open) from `counting`
  (open, nothing on its way: `hiddenStack` null and the front card not arriving). The 5 s and the
  auto-pass follow `counting`; the ring (`.bf-stack-clock`) is drawn only for a front card that is
  not waiting.
- Rules timing is unchanged: the pause on inspect and Space (resolve now) still follow
  `windowOpen`, and the game waits for the answer whatever the page shows (this supersedes the
  "from the question" start of specs 0005 and 0035, as the proposal's section on superseded
  rules says).

### 0.3 Their back placed for the stack the viewer sees (`stepAside.ts`, `effects.ts`, `GameScreen.tsx`, `Board.tsx`)

- `stackScaleSeen` (effects) is the one place that says the stack's drawn size: `STACK_SCALE`
  while asked or paying, `STACK_READ_SCALE` otherwise; Board and GameScreen both use it.
- `castingStackBox` takes the scale seen. At the readable size with cards on the stack it places
  the waiting card left of the front card and its badges, `BESIDE_GAP` apart, centred on it and
  kept in the play area; otherwise as before.
- `seenFor`: only the other player's card (and, for a spectator, either player's) follows the
  viewer's stack size; your own casting card is always placed for `STACK_SCALE` (your stack is
  small while you are asked or paying), so it never glides between your own questions. Board's
  `castCoverSeen` keeps its cover test on the same box.

### 0.4 A modal spell is the casting card from its mode question (`GameScreen.tsx`, `pointing.ts`, `Board.tsx`)

- Page only: the worker already names the hand card in `about.card` for a spell's mode question
  (spec 0173, `GameHost.offerSubject`, `about.kind` "spell"). No worker or protocol change.
- `announcedFromHand`: for a `chooseModeForAbility` question about a spell, from your own hand,
  with nothing being cast yet, that hand card is the casting card (after `optionalFromHand`, before
  `freeCasting`). It is kept through a cleared question while the board is the same one, so the
  big card does not drop out between the mode and the cast. It waits (`announcedClear`) while the
  spell before it is still on screen at that place: lingering there (`lastCasting`) or flying or
  turning face up (`flight`, until it has landed).
- `castFromHand`: the hand card being shown as the casting card. Board draws its hand slot hidden
  (`landing`), and that card neither rises nor gets a reading card when pointed at (the pointer is
  still there after the click); `subjectOf` and `handSubjectId` treat it as the casting card, so the window points
  at the big card and the hand is not raised. This also applies to an optional cost's float (spec
  0044), whose hand card was drawn twice in the same way.

### 0.5 Only choosable cards fade the big card (`CastingCard.tsx`)

- `CHOOSABLE` is `[data-choosable="true"]` alone (spec 0110 had widened it to every stack card).
  Decision 46 (E2 B) later removes the hover fade over the stack altogether; until that step, the
  narrow rule holds.

## Scope

In: the five fixes above, their unit tests, one real-click game. Out: everything else in Standard 5
(the glide, the readable cascade, the plaque, leaving the stack, the other player's cast, abilities);
those are the later steps of Decision 48.

## Rules and boundaries

- No worker, protocol, server or Forge change (PROTO-001/002 untouched). No hidden information:
  `announcedFromHand` reads only your own hand and is off for a spectator; the other player still
  sees nothing during your mode question (HID rules).
- Standards 1-4 still bind: layers by name (UI-009), colours by name (UI-010), words (UI-011),
  windows point at their card (UI-012).
- No timing constant is new except `AFTER_PAINT_CAP_MS` (classified "limit" in `motion.test.ts`).
  `StackRests.ARRIVE_SPELL_MS` and spec 0105's arrival sum are unchanged.

## Acceptance tests

| ID | What | Where |
|----|------|-------|
| F-0174-A | 0.1: on landing the stack card shows at once (not opacity 0, no opacity transition) while the flight is still there; the flight is gone a frame later; `castOnItsWay` does not hide a landed flight's card | `fixes0174screen.test.tsx` |
| F-0174-B | 0.2: no ring and no "Resolves in" while the card flies, and no auto-pass after 4 s of flight; from landing a ring with "Resolves in 5", and the pass only after the whole 5 s | `fixes0174screen.test.tsx` |
| F-0174-C | 0.3: `castingStackBox` at the readable size never overlaps the front card or its badges (1-5 items); `seenFor`; on Bob's screen Alice's Counterspell back waits beside his readable Lightning Bolt | `fixes0174screen.test.tsx` |
| F-0174-D | 0.4: Abrade's mode question shows the big card at its stack place, the hand slot hidden, the window beside the big card; the cleared question keeps it; the cast keeps the same element (no new rise); `announcedFromHand` | `fixes0174screen.test.tsx` |
| F-0174-E | 0.5: `CHOOSABLE` reads `data-choosable` alone; a non-choosable stack card does not fade the card, a choosable one does | `fixes0174screen.test.tsx`, `fixes0110screen.test.tsx` F-0110-C |
| F-0174-F | Real-click game (TEST-012) on both seats: every painted frame of the Shock's hand-off, the ring from landing for 5 s, the guest's back beside the host's readable Shock, Abrade's big card at its mode question | `e2e/match-stack-hand-off.spec.ts`, deck `protocol/fixtures/stack-hand-off-deck` |

## As built

Built 2026-12-11 on `p12-stack-bugs` (from main at 1.96.0). Page only: no worker, server or
protocol change.

- **Decisions this overturns** (each named in the plan above):
  - spec 0173's "the hand card a mode question is about rises" for a spell's mode question: the big
    casting card shows instead (`liftHand` stays for every other hand-card question);
  - spec 0110's widening of `CHOOSABLE` to every stack card (back to `data-choosable`, as 0068 had);
  - specs 0091 and 0105's flight fading to 0.35 at its end (now full strength, Standard 5 item 2).
    `fixes0091.test.tsx`, `fixes0105screen.test.tsx` and `fixes0110screen.test.tsx` F-0110-C were
    changed to say so;
  - specs 0005 and 0035's countdown "from the question": from landing (the game still waits).
- **Unit tests:** `fixes0174screen.test.tsx`, 10 tests, F-0174-A..E. The whole frontend suite passes
  (191 files, 2533 tests), with typecheck, eslint and prettier.
- **Mutations** (each fix undone on its own; the named tests fail every time):
  1. `castOnItsWay` hides a landed flight's card again -- F-0174-A, both tests.
  2. Board's landed slot keeps its opacity transition -- F-0174-A.
  3. `counting` back to "a window is open" -- F-0174-B.
  4. `seenFor` always `STACK_SCALE` -- F-0174-C, two tests.
  5. `announced` left out of the casting card -- F-0174-D.
  6. `CHOOSABLE` matching every stack card again -- F-0174-E and F-0110-C.
  7. the shown hand card keeps its reading card -- F-0174-D.
  8. the shown hand card rises when pointed at -- F-0174-D.
  9. the announced card not waiting for the spell before it (`announcedClear` left out) -- F-0174-D,
     "it waits while the spell before it still turns over at the same place".
- **Real-click game F-0174-F (TEST-012; RUN on local stack B, 1920x1080):**
  `e2e/match-stack-hand-off.spec.ts` with the deck `protocol/fixtures/stack-hand-off-deck` (built in
  CI). The same spec was run first against stack B as it stood (main, before this work), where it
  failed on every point, then against stack B rebuilt from this branch:

  | What | Before (main) | After |
  |------|---------------|-------|
  | Frames with no flight and no stack card, after the Shock's flight | host 2, guest 1 | 0 and 0 |
  | Weakest stack card in the 600 ms after the flight | 0 (fading in) | 1 (solid) |
  | Host's ring first shown | 0.34 s, 2.0 s before the card landed (2.37 s) | 2.59 s, after it landed (2.40 s) |
  | Ring shown for | 5.0 s, most of it while flying | 5.0 s, all after landing |
  | Guest's Counterspell back on the host's readable Shock | x 1386-1630 over the Shock (1338-1630) | x 996-1239, beside it, 0 overlap |
  | Abrade's mode question | no big card; the hand card raised | "Being cast: Abrade" at the stack spot (x 1386, y 369), the hand's Abrade not drawn, no reading card |

  While building the check, the first after run showed a second big Abrade: the reading card of
  the hand card under the pointer. The `castFromHand` guard in Board fixed it, and the spec checks
  for it.

  **The "magenta Abrade" (coordinator's review).** In the after shot the big Abrade card looked
  magenta, the colour of Counterspell's test picture. It was not a placeholder colour: Abrade's
  card had its own picture, and Pat's Counterspell was drawn over it. A timeline of the host's
  page showed why: Pat's card back stayed at the stack spot until the Abrade question came; the
  announced Abrade then replaced it as the casting card, so the resolved Counterspell's reveal
  flight began at that moment, turning face up at the same spot over Abrade's new big card for
  about two seconds. Fixed with `announcedClear` (above): Abrade's card now rises when the
  Counterspell's card has gone (timeline: Counterspell from 13.20 s to 15.12 s, Abrade from 15.10 s;
  nothing over it). The spec checks that no other card is at its place and that the big card
  shows Abrade's own picture.

  **The unexplained failure.** One run in five failed, with no cause recorded. Five more runs
  found it again: run 12 of 2026-12-11 stalled at turn 84. The game record
  (`/data/match-records/<match>.jsonl.gz`) showed the guest's move with Shock on the stack answered
  with a pass 46 ms after it was asked, with Counterspell still in hand. That was not the page: no
  countdown runs on the other player's spell. It was the test's own catch-all. The guest's move
  arrived between the test's look at the act button and its next look, and the "not my move:
  press pass" branch pressed it. The Shock resolved and the Goblin died; the test then counted the
  two graveyards as "countered" and played on to turn 84. Fixed in the test: while the Shock waits
  for its answer, only the planned clicks are made, and a Shock that resolves first fails at once
  with that sentence.

  **Runs on stack B, 2026-12-11.** Before these fixes, the committed build passed 5 of 5, but the
  overlap was there in every run (it was not checked then). With the fixes, the last 5 runs in a row
  (runs 21-25) all passed: Abrade's big card had its own picture, no other card was at its place,
  and the Shock waited for its Counterspell every time. Runs in between failed only on test-side
  problems, which are fixed above: a cast poll too short for the two-second wait, a picture check
  that read a mana symbol, and (in one run) the stray pass.

- **Evidence:** `local/notes/phase-12/shots/0174/before/` and `after/` (git-ignored), from both
  seats: `0174-2-their-back-beside-*` (0.3), `0174-3-counterspell-aims-*` (0.5's context, the Shock
  choosable), `0174-4-abrade-mode-*` (0.4; the guest's view unchanged, nothing shown),
  `0174-5-abrade-resolved-host` (after only).
- **Seen, not in this step:** on the guest's own screen, its Counterspell's big card still waits
  over the small stack while it chooses and pays (`0174-2-their-back-beside-guest`). That is
  Decision 47's answer case (E1 A+: "the big card floats beside the stack, never over it"), a later
  step. Abrade's only legal mode is in "List choices": the window shows no row for it. That is
  today's behaviour for a mode question with one legal choice, and this step does not change it.
