# Gate 7a proposal: casting a card and the stack

*A dated proposal, kept as it was written. What the owner approved is `../PHASE_12_APPROVED_STANDARDS.md` Standard 5, with its Decisions. (2026-12-22, a documentation check.)*

**Side gate 7a (Decision 45).** Research only: no game code was changed. Phase 1 of the research was
code, documents and history, read at commit f6d1c573 (main plus the Phase 12 records, 1.95.0 code).
Phase 2, the film, was shot on 2026-12-10 on stack B (port 8081) running main at a1b288a2 (1.95.0
plus spec 0173), from both seats at once; section H4 lists what was filmed and where the frames are.
Every INFERENCE the film could settle is now a RUN with its frame files; the film corrected some of
them, and those corrections are marked **(corrected by the film)**.

Evidence labels follow AGENTS EVID-001: **SOURCE** (read in the code or a spec), **RUN** (seen on a
real screen: the g7a film in `local/notes/phase-12/shots/g7a/`, and the earlier Gate 6 and spec 0172
screenshots in `local/notes/phase-12/shots/`), **INFERENCE** (worked out from the code, not filmed),
**USER** (the owner's words). Film paths below are relative to `local/notes/phase-12/shots/g7a/`;
`log-host.jsonl` and `log-guest.jsonl` in each run folder are the per-frame logs (H2 layer 1).

**Caveat for the canvas:** stack B serves no card pictures, so every card in the film is a flat
colour block with its name bar. The motion, sizes, fades and order are real; the faces are not.

---

## Plain-English summary (for the owner)

**What you love stays.** The big card that rises out of your hand, floats and sways with sparks,
with its cost under it lighting up as each mana ball flies in, is kept in every direction below.

**Why it "snaps" into the stack after you pay.** Today the big card and the card on the stack are
two different pictures drawn by two different parts of the screen, and nothing joins them. When
the payment is done:

0. after your last click the big card sits still for about a second (it waits for its last mana
   ball), while the spell is already on the stack, invisible, underneath it;
1. the big card is then swapped for a plain copy of itself in the same frame, and the copy stops
   swaying and loses its sparks and its cost line all at once;
2. the copy waits still for about a fifth of a second, then slides into the stack in about two
   thirds of a second while it turns see-through (to about a third), and it gets about 20%
   *bigger* on the way, because the stack card it heads for is bigger than the "big" card;
3. the copy disappears, and for one to three frames **nothing at all is drawn there**; only then does
   the real stack card fade in from nothing, over a fifth of a second, and the caption and arrow
   pop on a frame later;
4. when other spells are already on the stack, the whole column grows from half size to readable
   size during the same moment; and the countdown ring on the new card has been running, unseen,
   all along: when you first see it, almost half of its 5 seconds are gone.

So the eye sees a card stop, dim, swell, vanish and come back. That is the snap. The film shows it
on every spell, from both seats.

**Why the stack "focuses then defocuses" with a fade.** Since November the big card waits *on top
of* the stack, so while you cast, the stack is hidden behind it. When your pointer passes over the
big card (for example on its way to the act button or to the stack), the screen thinks you are
pointing at the stack card underneath: the big card fades almost away (to 14%) so you can see the
stack, the stack card under the pointer jumps to the front and its targets lift, and when the
pointer moves on, it all fades back. That fade in and out is the "weird fade". It happens even
without moving the pointer: a new question (the payment after the target) arriving while the pointer
rests there starts the fade on its own. There is a second, related effect: the stack shrinks to
half size every time you are asked anything (a target, a payment, a yes or no) and grows back to
its readable size when you are not, so the stack zooms in and out during a single cast. The film
caught all of these (section H4, S5).

**Why it all feels disconnected.** The casting card, the flight and the stack card are three
separate drawings at three sizes (2.5, 1.5 and 3 times a table card), handed over with fades and
timers instead of one card that travels. Abilities and triggers (Bonesplitter's equip, Mogg
Fanatic, Boggart Shenanigans) never get a big card at all, and a modal spell like Abrade shows no
big card while you choose its mode. The other player sees a card back rise to the same place,
flip, wait and fly, which is again a separate drawing.

**Why a full stack is confusing.** Only the next spell to resolve is shown whole; every older one
is a strip. Only the arrows of one item are drawn at a time (the front one, or the one you point
at), so "Counterspell is aimed at Shock" is invisible unless you point at it. When you respond, the
big card covers the very spell you are responding to. The words under the stack say what resolves
next and how many there are, but not whose turn it is to respond or what each item does.

**What this proposal asks you to decide** (section E, each drawn on the canvas):

1. One card that travels from hand to stack with no snap (recommended: **A, one card, one
   journey**).
2. The fade over the stack: stop it (recommended: **B, the big card steps aside when a stack
   card must be chosen; no fades**).
3. The stack with many items (recommended: **A, today's cascade, kept, with each strip saying
   whose it is and what it aims at, and every item's arrow drawn faintly**).
4. A "what's happening" line (recommended: **A, the line under the stack says what resolves next,
   at what, and who may respond now**).
5. Resolving and leaving (recommended: **A, the same card leaves for where it goes, then the rest
   moves down**).
6. The other player's view of a cast (recommended: **C, the back rises, turns over in place and the
   same card settles into the stack**).

Five plain bugs (section E0) have one fix each (Decision 4).

---

## A. The life of a played card today

### A0. The pieces on the screen (SOURCE)

| Piece | What it is | Drawn by | Layer (Standard 1) |
|---|---|---|---|
| Hand | your cards along the bottom | `Board.tsx` (hand fan) | `LAYER.hand` |
| **Big casting card** | the card being cast, big, swaying, sparks, cost pips under it | `CastingCard.tsx` `CastingCard`, mounted by `GameScreen.tsx` | `LAYER.casting` (`.gs-cast`) |
| Mana balls | one ball per mana, from the land to its pip | `manaBalls.tsx` (`KeptManaBalls`, `assignBalls`) | `LAYER.marks` (`.gs-balls`) |
| Pay marks | ribbons on cards picked to pay (spec 0070) | `Board.tsx`, `PaySign.tsx` | on the card |
| Aim beam | the beam from the big card to the pointer while targeting | `AimPointer.tsx` | `LAYER.arrows` |
| **Flight** | a second drawing of the card, from the big card's place to the stack | `CastingCard.tsx` `CastingFlight` | `LAYER.casting` (`.gs-cast-leaving`) |
| **Stack card** | each stack entry, a card in the right-hand column | `Board.tsx` (the `bf-stack-slot` map), `effects.ts` `stackSpotBoxes` | `LAYER.stack` and `LEVEL.stack*` |
| Caption | "Next: …. Two on the stack." under the front stack card | `Board.tsx` `stackCaption`, `.bf-stack-caption` | `LEVEL.stackCaption` |
| Stack arrows | gold (yours) / magenta (theirs) beam from a stack card's stud to its target | `Arrows.tsx`, `effects.ts` `arc`, `beamToBanner` | `LAYER.arrows` |
| Response ring | the 5 s countdown round the front stack card after your own cast | `Board.tsx` `.bf-stack-clock`, `GameScreen.tsx` `RESPONSE_WINDOW_MS` | on the stack card |
| Rest ring | the coin ring while nobody can answer (spec 0105) | `Board.tsx` `restRing`, `.bf-stack-rest` | on the stack card |
| Focus | which stack entry's arrows and target corners show | `Board.tsx` `stackFocus`, `pointedOnStack`, `lifted` | n/a |
| See-through | the big card fading to 14% over something clickable | `CastingCard.tsx` `useSeeThrough`, `SEE_THROUGH`, `.gs-cast-see` | n/a |
| Reports | the report column, top left (spec 0172, Decision 30) | `ReportDialog.tsx`, `reports.ts` | `LAYER.reports` |

Sizes at 1920×1080 (RUN, measured in the film's per-frame logs, `run1/log-host.jsonl`): a table
card is 98 × 136 px; the big casting card is 244 × 341 at x 1386 (2.5 table cards); a stack card is
146 × 205 at x 1484 while you are asked anything (`STACK_SCALE`, 1.5) and 292 × 409 at x 1338
otherwise (`STACK_READ_SCALE`, 3). With one item the readable card's top is y 335 and the big card's
y 369; each item added moves both down about 41 px (the front card's top was y 335, 376, 417, 458,
499 for one to five items; `run2/log-host.jsonl`). **The readable stack card is bigger than the
"big" casting card.**

Timings below are as played: every movement is paced 1.25× (`motion.ts` `PACE`, `paced`); waits
are not (spec 0106).

### A1. A spell with a target: Shock, cast by you (SOURCE; RUN where marked, from the film)

Filmed as S1 (`run1/S1-shock*`, `sheets/S1-host-handoff.jpg`, `sheets/S1-guest-handoff.jpg`) and as
every other spell in both runs; the timings in the RUN marks are from the per-frame logs, measured
from the click on the last land.

| # | What you see | Component | What moves, and how | What triggers it |
|---|---|---|---|---|
| 1 | You click Shock in hand | hand | nothing yet; the click's box is kept (`castFrom`) | local click; the answer is sent |
| 2 | Shock rises out of the hand to the stack column, big | `CastingCard` | Web Animation from the hand card's box (translate + scale, opacity 0.6 → 1), `FLY_MS` 700 ms, `cubic-bezier(.2,.8,.2,1)`; then sways for ever (`gs-cast-sway`, 3.4 s, ±1.6°, 6 px up), 60 embers on a canvas | snapshot with `casting[0]` = Shock |
| 3 | "Choose any target" window left of it, pointing at the big card (spec 0173; RUN: window x 987-1367 beside the card at x 1386, `run1/S1-shock/target-host.png`); an aim beam follows the pointer | `TableQuestionWindow`, `AimPointer` | beam drawn outside React | decision (target), `context` "choose" |
| 3a | The stack (if anything is on it) shrinks to half size | stack | CSS transform transition, `--move-ms` 250 ms paced (312 ms), `SETTLE_EASING` | any non-priority question: `asking={question?.context === "choose"}` → `stackScale` |
| 4 | You click Pat | — | target corners on Pat | local click, answer |
| 5 | "Pay the mana" window; pips under the card | `CastingCard` pips | — | decision `applyManaToCost` |
| 6 | You click a Mountain: a ball flies to the pip, the pip pops | `manaBalls`, `CastingCard` | ball `BALL_MS` 775 ms arc; pip pop `POP_MS` 325 ms | snapshot `payments` |
| 6a | If the Mountain is under the big card, the big card steps aside and back | `CastingCard` `aside` (spec 0091) | `ASIDE_MS` 312 ms out, held, 250 ms wait, 312 ms back | `stepAside.ts` `asideOffset` |
| 7 | Paid. The big card stays until its last ball lands | `GameScreen.tsx` `lingering` | none. RUN: the stack slot for Shock exists from about 0.4 s after the click, at its final readable box and opacity 0, under the big card; the big card stays, swaying, until about 1.2-1.6 s after the click | snapshot: `casting` empty, Shock on the stack; `pending` balls |
| 8 | **The big card is replaced by a flight** | `CastingCard` unmounts; `CastingFlight` mounts | RUN **(corrected by the film)**: in the same painted frame, in every hand-off filmed (34 of 34, both seats, both runs). No blank frame here | `lastCasting` effect → `setFlight` |
| 9 | The flight holds still | `CastingFlight` | none for `DECIDE_MS` 150 ms (RUN: 200-230 ms between the swap and the first move); **no sway, no embers, no pips** (the flight draws only the face; RUN `sheets/S1-host-handoff.jpg`, frames 01430 → 01536) | `setTimeout` |
| 10 | It slides to the stack slot and dims | `CastingFlight` | two keyframes, translate + scale to the stack card's box, opacity 1 → **0.35**, `FLY_MS` 700 ms, `cubic-bezier(.5,0,.2,1)`; if the slot moved meanwhile, a second hop of `SETTLE_MS` 175 ms. RUN: 650-670 ms, from 244 × 341 to 292 × 409 (it grows 20%), ending at opacity 0.35; no second hop was seen in the film | timer |
| 10a | Meanwhile the stack grows back to readable size | stack | 312 ms transform transition; the content swaps at once from the small card face (`CardFace`) to the whole picture (`SharpCard`, `whole`). RUN: only when other items are already on the stack (they grow from 146 to 292 wide behind the big card, `sheets/S4-shock2-slow-host.jpg`); a spell cast onto an empty stack is at 3 from its first frame | you have priority again → `asking` false |
| 10b | Meanwhile the response countdown is running | act button, `.bf-stack-clock` | the ring is inside the stack slot, which is still opacity 0. RUN: the ring's animation starts with the slot, at opacity 0 | decision with `window` → `counting` |
| 11 | The flight vanishes; the stack card fades in | `Board` stack slot | flight removed (`onDone` → `setFlight(null)`); `hiddenStack` clears, the slot's `opacity: 0` goes, CSS transition 160 ms paced (200 ms) **from 0**. RUN **(corrected by the film)**: **this is where the blank is**: 1-3 frames at full speed (17-50 ms; 4 in the slowed runs) with the flight gone and the stack card still at opacity 0-0.07, in 34 of 34 hand-offs; then 0 → 1 in 200 ms | flight's `onfinish` |
| 12 | Caption appears; the beam draws in | caption, `Arrows` | caption: no transition (pops); beam: draws in about 300 ms after `LANDED_FADE_MS` (220 ms). RUN: caption, beam and rest ring appear together 15-35 ms after the card is solid, about 2.6 s (caster) and 3.3 s (other player) after the click | `stackWaiting` → `landed` |
| 13 | You pass (or the countdown passes for you); Pat passes, or nobody can answer and it rests | rest ring | rest ring drains `rest.ms` from when the card landed | worker `StackRests` (`REST_MS` 2500, `ARRIVE_SPELL_MS` 3400) |
| 14 | Shock glows, a spark flies to Pat, Pat's life drops | stack ghost (`.bf-ghost[data-ghost-of^="stack:"]`), `.bf-spark` | glow + spark `RESOLVE_MS` 475 ms | snapshot: Shock gone from the stack |
| 15 | Shock flies to your graveyard tile; the rest of the stack slides down | ghost, stack slots | Glide to the tile; slots' transform transition | same snapshot |

### A2. The other cases (differences from A1)

- **Creature spell (Hill Giant).** Steps 1-2 and 5-12 as Shock (no target step). On resolve the
  creature glides out of its stack card to its place in the creature line (spec 0105, `fromStack` in
  the movement code), which is one continuous move. The older path, where the flight lands straight
  on the battlefield (`CastingFlight` `landing`, owner 2026-11-01 item 2), is now rare because spec
  0105 makes every cast spell rest on the stack first (SOURCE). RUN (`run1/S2-creature-resolve-guest-1`,
  `sheets/S2-resolve-start.jpg`): the hand-off is identical to Shock's; on resolve the readable
  whole-picture stack card turns, in one frame, into a dimmed table-style face (name bar, "3/3
  Creature", the summoning-sick marks) at the stack spot, which then shrinks onto its place: one more
  face swap, at the other end of the journey.
- **Spell with X (Blaze).** The X number window points at the big card; once paid, a gold X
  medallion pops on the flight's corner and rides it to the stack card's corner (`gs-cast-xmed`,
  `XMedallion`, spec 0100 item 1). The medallion is the one piece that does travel across the
  hand-off, and it shows that a shared element is possible (SOURCE). RUN (`run1/S7-blaze/x-dial-host.png`):
  the X window (spec 0173) sits left of the big card while it is still rising; the payment for a
  large X is one land at a time (about 0.47 s each) and the pip row shows at most eight. The
  medallion's ride was not caught: the burst ended before the last land was paid.
- **Modal spell (Abrade).** Forge asks the mode **before** the card is cast, so `casting` is empty:
  no big card, Abrade still sits in your hand, and the "Choose one" window points at the empty stack
  slot (RUN: `shots/0172/abrade-mode.png`, Gate 6 section C). **Changed by spec 0173** (RUN
  `run1/S8-abrade/mode-host.png`): the window now sits mid-table and points at a large Abrade
  (about 255 × 355, x 690-945, y 610-965) standing just above the hand, where Abrade is raised; not
  at the empty slot. That large card is Abrade lifted from the hand (0173's `liftHand`), not the casting card (no sway, no
  pips, not at the waiting place beside the stack), so the player does see the card while choosing,
  but it then appears a second time, at another place, as the casting card. The big casting card appears only for the
  target question, rising from the hand then. The other player sees a back for Abrade (RUN
  `target-abrade-other-player.png`). Spec 0110 left this open ("modal spells show no big card during
  mode questions").
- **An ability from the battlefield (Bonesplitter's equip, Mogg Fanatic).** No big card at all.
  While you pay, a "Still to pay" pill stands where the stack's next card will go
  (`stackPay`, `OwePill`, `.bf-stack-paying`). Once paid, the ability's stack card rises out of its
  source (`RISE_MS` 650 ms, `riseOff`); Mogg Fanatic, already sacrificed, lifts off where it was
  (spec 0084, `leftFrom`). The equip window points at the empty stack slot (RUN
  `equip-bonesplitter.png`; spec 0173 fixes where it points, not that there is no card). RUN
  (`run1/S3-equip-handoff`, `sheets/S3-equip-host.jpg`, log `run1/log-host.jsonl`): while you pay,
  the "Still to pay" pill floats alone in the stack column and the pay window points at Bonesplitter
  on the table (0173). Once paid, the ability's card rises from Bonesplitter's place at **1.5** (146 ×
  205) with the pill still on it, its response ring already running from the first frame; it stays
  at 1.5 for about 1.1 s while "Still to pay" is held for its last ball (`stackPay`), shows for one
  frame a small dark "Ability" face, then grows to 3 with the whole picture and the words plate.
  Three looks in under two seconds. On the other seat the same rise comes from the top of the table.
- **A trigger (Boggart Shenanigans).** Its target is chosen before it is on the stack, so the
  window has no card to sit beside (spec 0173 points it at the source). Once it is on the stack it
  rises out of Boggart Shenanigans (`RISE_MS`); copies of one trigger are one card "×N" (spec 0043).
- **A land (Mountain).** No stack. The hand card glides to its land row (Phase 10 Glide,
  `MOVE_MS` 563 ms on an arc). This is the one "play a card" path that is already one element, one
  move.
- **A spell the other player casts (Counterspell, from your side).** A card back glides out of the
  middle of their hand to the same next-slot place (`theirs`, `glideFramesAs`, spec 0072, 563 ms).
  It sways there while they target and pay; their mana balls fly into the back. When they commit,
  the back is replaced by a flight that turns over (`FLIP_MS` 525 ms, with a flash), holds
  (`HOLD_MS` 650 ms), then slides and dims into the stack exactly as step 10 above (700 ms), and the
  stack card fades in. The board is held `THEIR_SPELL_HOLD_MS` (2125 ms) when you are not being
  asked anything (`GameScreen.tsx` `spotlight`, `held`). Your stack is at readable size all the while
  (you are not asked), but the back is placed for the half-size stack (`castingStackBox` always uses
  `STACK_SCALE`), so **the back covers the readable stack card it is answering** (spec 0110 noted it
  as an open finding). RUN (`sheets/S4-their-back-host.jpg`, `run2/S4-counterspell-rise`): Pat's back
  for Counterspell stands at x 1386-1630, y 451-792 over your readable Lightning Bolt at x 1338-1630,
  y 458-867, from the end of its rise until it turns over. Timings RUN (`sheets/S1-guest-handoff.jpg`):
  back still about 1.1-1.6 s after the caster's last click, turn-and-hold about 1.2 s, then the same
  0.65 s dimming slide and blank frames as the caster's; the waiting player's card lands about 0.65 s
  after the caster's. Their stack card has a red edge, the caster's a gold one.

### A3. The owner's three complaints, and their exact causes

**(a) "Once you pay for its mana cost it awkwardly snaps into the stack."** It is not one jump but a
chain of five small breaks, all at the hand-off between `CastingCard` and the stack (SOURCE unless
marked):

1. **Two elements, no shared one.** `CastingCard` is unmounted in the render where `casting`
   becomes empty (after its balls land); `CastingFlight` is created by `setFlight` inside a
   `useEffect`, which React runs after that render has been painted. A board that arrives from the
   socket is not a "discrete" update, so the frame in between can be painted with no big card and the
   stack card still hidden (`hiddenStack` covers the stack card, nothing covers the gap). One blank
   frame, about 16 ms, was the Phase 1 guess. RUN **(corrected by the film)**: the swap from big
   card to flight happened in the same frame in 34 of 34 hand-offs (`g7a-phases` over both runs'
   logs). The blank is real but sits at the other end: when the flight is removed at 0.35, the stack
   card is still at opacity 0 for 1-3 frames (item 4). The two elements are still the root cause.
   Before any of this, the big card sits still for 1.1-1.6 s after the last click, waiting for its
   last mana ball (`lingering`), while the spell is already on the stack, invisible, under it.
2. **The life goes out of it.** The flight draws only the face: the sway (up to 6 px and 1.6°) snaps
   to straight, the embers and the cost pips vanish, in the same frame. Then it waits still for
   `DECIDE_MS` (150 ms), a wait kept from 2026-11-01 for spells that resolve at once, which spec
   0105 has since made rare. RUN: 200-230 ms still (`sheets/S1-host-handoff.jpg`, frames 01430 and
   01536: sway, embers and pips gone between them).
3. **It grows and dims on the way.** The flight ends at the stack card's box: at priority the stack
   is readable (3 table cards), so the 2.5-card "big" card *grows* about 20% while fading to 35%. When
   a question is still open it shrinks to 1.5 instead. Either way the eye reads a different card.
   RUN: 244 × 341 → 292 × 409 in 650-670 ms, ending at opacity 0.35, in every spell filmed.
4. **Fade out, then fade in, not a cross-fade.** The stack card is `opacity: 0` until the flight is
   gone, then fades in from 0 over 200 ms. The flight's own comment says "it fades into the small card
   there", but the card there is not drawn while it does. So the brightness goes 100% → 35% → gone →
   0% → 100%. RUN: exactly that, with 1-3 empty frames between "gone" and "0%"
   (`run2/log-guest.jsonl` around the first Shock: flight at 0.35, then the slot at 0.07, 0.41,
   0.71, 0.87, 0.96, 1 over 200 ms).
5. **Everything else moves at the same moment.** The same board that ends the payment gives you
   priority back, so the whole stack column rescales from 1.5 to 3 (312 ms) and its content swaps
   from the small face to the whole picture in one frame; the caption pops in; the beam draws in.
   RUN **(corrected by the film)**: the rescale happens only when other items are already on the
   stack; then they grow from 146 to 292 wide and move up behind the flight
   (`sheets/S4-shock2-slow-host.jpg`, slowed 4×). Onto an empty stack the slot is at 3 from its
   first frame. The caption, beam and rest ring appear together 15-35 ms after the card is solid.
   From the last click to a readable, arrowed card: about 2.6-2.8 s for the caster, about 3.3 s
   for the other player.

**(b) "Sometimes the stack focuses then defocuses the card with a weird fade."** Two mechanisms,
both introduced when spec 0110 moved the big card on top of the stack column:

1. **See-through over the stack (the fade).** `useSeeThrough` fades the big card to 14%
   (`SEE_THROUGH`, 150 ms) whenever the pointer is inside it and on something in `CHOOSABLE`, which
   since spec 0110 includes **every** stack card (`[data-zone="stack"]`), choosable or not. The big
   card takes no pointer, so pointing at it is pointing at the stack card underneath. Moving the
   pointer from the table to the act button (in the rail, right of the stack) crosses the column:
   the big card fades out and back in. It is also re-checked on every new question (`asking`), so a
   payment question that arrives with the pointer resting on the card fades it with no movement.
2. **Focus jumps (the "focus").** The same pointing sets `pointedOnStack`: that stack card jumps to
   the front (`LEVEL.stackPointed`, no transition), its source and targets lift and glow gold
   (`lifted`, spec 0100 item 9), and the drawn arrows switch from the front card's to its own (only
   the focused entry's arrows are drawn: `stackFocus`, `shown`). Moving off undoes all three.
3. **The stack zooms between sizes.** Separately, `stackScale` is 1.5 whenever any non-priority
   question is open (a target, a payment, a yes/no, a scry) or a "Still to pay" pill shows, and 3
   otherwise. During one Shock the stack goes 3 → 1.5 (target) → 1.5 (pay) → 3 (priority), and a
   trigger's question during the opponent's turn shrinks it again. With the content swap in item (a)
   5, that reads as focus / defocus.

RUN, all three filmed (section H4, S5):

- Item 1 (`sheets/S5-fade-host.jpg`, `run2/S5-pointer-rest`, `run2/log-host.jsonl`): with Lightning
  Bolt being paid and the pointer resting over the stack under it, the big card went from 1 to 0.14
  in about 180 ms and stayed there while the pointer rested; moving off brought it back in about
  150 ms. When the payment question arrived with the pointer already resting there, the fade started
  with no movement. The straight path from a land to the act button that the film used passed
  below the stack cards and did not fade; the fade needs the pointer inside both the big card and a
  stack card.
- Item 2 (`run2/S5b-counter-hover`, `run2/log-guest.jsonl`): during Counterspell's target question,
  pointing at strip 2 raised it to the front at once (no transition), lifted its targets, and the
  drawn beams went from 8 to 11; passing over strips 3 and 4 made more instant jumps (beams up to
  14); moving off undid each in one frame.
- Item 3: the stack was 1.5 (146 × 205 at x 1484) for whoever was asked and 3 for the other, and
  went 3 → 1.5 → 3 within one cast (`run2/log-guest.jsonl`: with the host's first Shock on the
  stack, Pat's target question for Mogg Fanatic shrank it from 292 to 146 wide in about 300 ms).

The fade in item 1 is the likeliest "weird fade"; item 2 and the zoom add to it.

**(c) "The whole casting to stack flow feels disconnected."** Structural (SOURCE):

- **Two trees, two clocks.** The big card and its flight live in `GameScreen.tsx`'s overlay at
  `LAYER.casting`; the stack lives in `Board.tsx` at `LAYER.stack`. They co-ordinate through flags
  (`castOnItsWay`, `hiddenStack`, `quietStack`, `lingering`, `landingOnStack`) and timers
  (`DECIDE_MS`, `LANDED_FADE_MS`, `BALLS_LONGEST_MS`), not through a shared element.
- **Three looks.** The big card is the art with a glow in the spell's colour (`.gs-cast-picture`);
  the stack card is a gold- or red-edged card with a number badge and the caster's face; the small
  stack card is a different face again (`CardFace` with the "Spell" bar). None of the stack card's
  marks (number, caster, owner edge) appear on the big card, so nothing says "this is the same object".
  RUN: an ability changes look twice on its way (1.5 with the pill, a one-frame dark "Ability" face,
  then 3 with the whole picture; `sheets/S3-equip-host.jpg`), and a permanent spell changes once
  more as it resolves (readable picture → dimmed table face at the stack spot → its place;
  `sheets/S2-resolve-start.jpg`).
- **Three sizes and two positions.** 2.5 (casting), 1.5 (stack while asked), 3 (stack readable); the
  big card is centred on the half-size slot, the readable card sits elsewhere.
- **Not every play gets the big card.** Spells do; modal spells only after the mode; abilities and
  triggers never. A land plays as one clean move. So "playing a card" has four different looks.
- **The opponent's cast is a third drawing** (back, flip, flight), with its own timings.
- **While you respond, you cannot see what you respond to**: the big card covers the stack column
  and its caption. RUN (measured, `run2/log-guest.jsonl` and `run2/S5b-counter-hover`): while Pat
  chose Counterspell's target with four items on the stack, the half-size column (x 1484-1630,
  y 376-704) sat wholly inside the big card (x 1386-1630, y 451-792 and the column's upper strips
  above it); the readable card being answered is under it. Earlier RUN `counterspell.png` agrees.

---

## B. The stack with many items

### B1. How it is laid out (SOURCE: `effects.ts` `stackSpotBoxes`)

- One column at the right edge of the play area, between the turn track (top 10%) and the hand.
- **Order:** the snapshot's `stack`, top first, never reordered (spec 0028). The **front card is
  the next to resolve, drawn lowest and in front**; each older item sits higher and behind, showing
  `STACK_PEEK` (20% of a card) of itself, tightening to `STACK_PEEK_MIN` (12%, the name bar) when tall.
- **How many show** (INFERENCE, 1920×1080, room about 790 px): at readable size (408 px cards) up to
  about 8; at half size (204 px) up to about 24. Past that, the **oldest** are not drawn and the
  caption adds ", two not shown" (as built; spec 0028 approved name bars, the build drops them).
  RUN for up to five only (S10 reached five items, not ten; the overflow stays INFERENCE): five
  readable items fill x 1338-1630, y 212-908 (`run2/S4-stills/n05-host.png`); the column then covers
  the viewer's bottom-right permanent (Boggart Shenanigans in `n05-guest.png`), and its top strip
  and target corners overlap the top-right permanent row.
- **1 item:** one card, centred on the middle line. **2:** the front card plus an 82 px strip above
  (readable). **3-5:** strips of 82 px. **6-8:** strips shrink toward 49 px. **10+:** 8 drawn, the rest
  counted in words only.
- **Marks per card:** a gold edge (yours) or red edge (theirs) (`bf-stack-mine` / `bf-stack-theirs`);
  a number badge 1..N left of the card (1 = next, gold on the front); the caster's face (S 40);
  "×N" for grouped identical triggers (spec 0043) or a storm's copies (spec 0079); split second's
  stopwatch and ring; can't-be-countered seal; a copy mark; the chosen mode lines lit (spec 0100);
  a trigger or ability's words on a plate over its text box (only legible on the front card).
- **Triggers and abilities:** the source card's picture with the words plate; "Trigger" or
  "Ability" on the bar (`STACK_KIND`).
- **The caption** (`stackCaption`): "Next: your Shock" for one; "Next: Pat's trigger. Three on the
  stack, one not shown." for more (RUN: "Next: Pat's Counterspell. Five on the stack.", while the
  act button says "Resolve Pat's Counterspell at Shock": the caption never says what the item aims
  at). It counts only items that have landed (spec 0086 Amendment 3),
  sits under the front card on a dark backing, and is covered by windows placed left of the stack
  (RUN `window--10.png`: "…ur trigger. Two on the stack.").
- **Arrows:** only **one** entry's arrows are drawn: the pointed one, else the front one
  (`stackFocus` → `shown` → `studAt`). Every stack arrow leaves the gold stud on that card's left
  edge (spec 0066), yours gold, theirs magenta (Decision 25). An ability's source has a faint dotted
  thread. Target corners (`Sight`) are drawn only for the focused entry's targets (`targeted`).
  RUN (`run2/S4-stills/n05-host.png`): when the target is itself a stack item (Counterspell at
  Lightning Bolt), the corners frame that item's whole hidden card box, enclosing four strips, and
  the beam's end ring covers the front card's number badge.
- **Response ring** on the front card after your own cast (5 s); **rest ring** when nobody can
  answer (2.5 s, then 0.8 s for each later one in a run).

### B2. What is confusing, and why

1. **Only the front card is readable.** The older items are 20% strips: name and a sliver of art.
   A trigger's words are on its plate, which is behind the next card.
2. **One item's arrows at a time.** With Shock (yours) → Mogg Fanatic's ability (theirs, at your
   creature) → Boggart Shenanigans' trigger (theirs, at you), only the trigger's beam shows. What
   the Fanatic aims at, and that Shock aims at Pat, are hidden until you point at each strip
   (`stackFocus`). Pointing at a strip moves the arrows away from the front card, so you never see
   the whole picture at once.
3. **The caption names only the next item**, not what it does or aims at, and never says who may
   act now (that is on the act button in the rail, far from the stack).
4. **Newest at the bottom, oldest at the top**, while a new item arrives at the front-bottom and
   pushes the others up. It matches the rules (the front is the top of the stack) but reads upside
   down to anyone who thinks of a "pile" (THINK; the owner approved it in spec 0028 and W-20).
5. **Sizes change under you.** Readable for whoever is not asked, half size for whoever is: **the
   two players see different stacks at the same moment**, and each player's stack changes size with
   every question.
6. **Your response hides what you respond to** (A3 c, last point), and the other player's back
   hides it on their side too (A2).
7. **Hidden overflow.** Past about 8 readable items the oldest vanish with "two not shown" and no way
   to see them except shrinking (being asked something).
8. **The owner edge colour.** Theirs is a red edge (`--c-red-53b`), while Standard 2 says the other
   player's aim is magenta and crimson means "something you lose". The stack's red edge is not in
   Standard 2's table (THINK: a question for the canvas, not a bug).

### B3. Both players' views of the same moment (SOURCE; sizes RUN)

RUN for the sizes and timings (both seats' logs in `run1` and `run2`; `run2/S4-stack/*-host.png`
and `*-guest.png` are the same moments side by side): the asked player's stack is 146 × 205 at
x 1484, the waiting player's 292 × 409 at x 1338; the waiting player's card lands about 0.65 s after
the caster's.

| Moment | The caster (asked) | The other player (waiting) |
|---|---|---|
| Caster chooses a target | big face card at the next slot; stack at 1.5; aim beam | back at the same place; stack at **3** (not asked), partly under the back; "Choosing a target…" line (Decision 39, spec 0173) |
| Caster pays | pips light, balls fly to the pips | balls fly into the back; no pips |
| Paid | flight (A1 steps 8-11), stack → 3 | flip 525 ms, hold 650 ms, flight 700 ms; board held 2125 ms |
| Caster has priority (own cast) | 5 s countdown ring | nothing to do; no ring |
| Other player has priority | stack 3, no ring | stack 3; choosing a response shrinks it to 1.5 |
| Resolve | glow, spark, leave | the same, a few hundred ms later on a held board |

---

## C. Timing: snapshots, animations, reports, the countdown and the resolve

Order of events for your own Shock (SOURCE; RUN where marked, from the film's logs):

1. **Snapshot N** (casting starts) → `CastingCard` mounts; rise 700 ms.
2. **Snapshots N+1..** (target, pay) → questions; balls (775 ms each, 87 ms apart); pips.
3. **Snapshot M** (paid): the stack has Shock, `casting` is empty, a priority decision with a response
   `window` arrives **in the same message**. At once: `counting` starts the 5 s countdown
   (`RESPONSE_WINDOW_MS`, `setInterval`), the stack rescales to 3, the caption is withheld.
4. Balls still flying → `lingering` keeps the big card (cap 8 s).
5. Last ball lands → big card unmounts; the flight mounts (RUN: in the same frame, 34 of 34).
6. 150 ms still, 700 ms move, flight gone, 200 ms fade-in, 220 ms until "arrived", beam draws in.
   **From snapshot M to a readable, arrowed stack card: about 1.1-1.3 s after the last ball**, the
   Phase 1 estimate. RUN: about 1.1-1.2 s after the last ball, but the last ball lands 1.1-1.6 s
   after the last click, so from the click it is about 2.6-2.8 s for the caster and about 3.3 s for
   the other player; with 1-3 empty frames before the fade-in.
7. **Race 1: the countdown runs while the card is in the air.** The 5 s starts at step 3. The ring
   (`.bf-stack-clock`, keyed on `windowId`, CSS animation of 5 s) is drawn inside the stack slot,
   which is opacity 0 until step 6, so when the card appears its ring is already about a quarter
   gone, and the act button's "Resolves in 5" has counted down to 4 (Phase 1 estimate). RUN
   **(worse than estimated)**: when a spell's card first shows, its 5 s ring has already run
   2.2-2.3 s, almost half (run1: Bonesplitter, Abrade, Boggart Shenanigans, Raging Goblin, from
   `run1/log-host.jsonl` and `log-guest.jsonl`); for an ability, about 0.15 s. Nothing auto-passes
   early (the full 5 s is honoured), so this is a presentation fault, not a rules one. The **rest**
   ring does it right: `restRing` starts from when the card landed (`restLanded`).
8. **Race 2: the worker's arrival allowance.** `StackRests.ARRIVE_SPELL_MS` (3400 ms) is the
   worker's guess at the slowest seat's arrival: the caster's balls (775 ms) + flip + hold + flight +
   fade (about 2870 ms), with 530 ms spare (spec 0105 Amendment 2). **Any change to the flight, the
   flip, the hold or the fade must change this number and `fixes0105.test.ts`** (`SPELL_WAIT_MS` in
   `Board.tsx` is tied to it too). A redesign that shortens the opponent's journey gives the spare
   back; one that lengthens it shortens every rest ring.
9. **Race 3: the opponent's held board.** `held` keeps their cast on screen for 2125 ms unless a
   question for you arrives, in which case it is dropped at once (`askedNow`), and the flip and
   flight play on the question's board. Your response question can therefore appear while their card
   is still turning over (INFERENCE: not isolated by the film; the S4 responses came after the
   opponent's card had landed).
10. **Reports (spec 0172).** A report rides on the snapshot that caused it and opens in the top-left
    column straight away, while the stack card it describes may still be glowing or flying on the
    right (`openReports` has no wait for the stack's animations). For the other player, "Pat cast
    Shock" can be read before the card is seen on the stack (INFERENCE: the film's logs did not
    record the report column, so this is still unmeasured). Reports
    are at the other end of the table, so this is a reading-order issue, not an overlap.
11. **Double animations.** (i) `CastingCard`'s rise runs a Web Animation on opacity 0.6 → 1 while
    the CSS `gs-cast-in` keyframes run opacity 0 → 1 on the same element; the Web Animation wins while
    it runs, so this is harmless but dead weight. (ii) When a question arrives during the flight, the
    stack rescales while the flight is aimed at the old box; `CastingFlight` corrects with a
    second 175 ms hop at the end (`SETTLE_MS`), a visible two-step landing (Phase 1 inference). RUN:
    not seen in any filmed flight; every flight ended in one move on the slot's box. The older items
    growing behind the flight (A3 a 5) is the visible double motion instead.
12. **Hurry.** A click hurries running animations to 100 ms (`hurry`), but the flight's 150 ms
    `DECIDE_MS` and the reveal's 650 ms `HOLD_MS` are `setTimeout`s, which a click does not shorten.

No animation delays priority or the countdown (the worker and the countdown never wait for the
page), and the rests are held by the worker, not the page (ARCH-003). Every proposal below keeps
that.

---

## D. How card-game clients commonly do this (generic, described in words)

These are common patterns in digital card games, described generally; no game's look is copied.

1. **One object that travels.** The card you play is the same on-screen object from the hand to its
   preview pose to the stack to its destination. Size and position change by one continuous
   transform; the picture never swaps or fades on the way. Where two drawings must be used, the hand-off
   is hidden: the new one is placed exactly under the old one, at full strength, in the same frame.
2. **A clear "being cast" pose.** The card lifts and grows near where it will sit, with its cost
   and choices around it. Live effects (glow, particles) wind down over the last part of the move
   rather than switching off.
3. **The top of the stack dominant, the rest compact.** The next item is large and legible; older
   items are tabs or rows that still say whose they are, what they are and what they aim at. A count
   badge is always visible; nothing is silently hidden.
4. **Every pending target visible, the top one bright.** Lines from all stack items are drawn, the
   top item's emphasised, the rest faint, so the chain "this answers that" is visible at a glance.
5. **A resolve beat.** The resolving item is singled out (a lift, a pulse, a ring), its effect
   travels to its target, then the same card leaves for its zone, and only after it has left does the
   rest of the stack close up.
6. **A plain "what's happening" line.** One sentence near the stack: who did what, at what, and
   whose decision it is now ("Pat cast Shock at you. You may respond.").
7. **The opponent's play shown big, briefly.** Their card is shown face up at a readable size for a
   moment as it is played, then settles into the same stack the player watches, as one move.
8. **Stable layout.** The stack does not change size with each decision; if something under it must
   be clicked, the stack (or the card covering it) moves aside rather than shrinking or fading.

---

## E. Design directions for the owner

Each decision has options concrete enough to draw. Every option keeps the big card the mana pops
into and the floating while casting (Decision 45). Card examples use the Gate 6 test deck.

### E0. Plain bugs (Decision 4: one fix each, shown on the canvas as today / fix)

| # | Bug | Fix |
|---|---|---|
| 0.1 | Blank frames at the hand-off. RUN: not between the big card and its flight (same frame, 34 of 34) but between the flight's end and the stack card's fade-in: 1-3 empty frames in every hand-off (A3 a 1, a 4) | draw the stack card at full strength under the flight before the flight is removed (no fade-in from 0); also covered by E1 A |
| 0.2 | The response ring and "Resolves in" run while the card is still flying, unseen (C 7). RUN: 2.2-2.3 s of the 5 s gone when a spell's card first shows | start the countdown's visible ring, and the 5 s, when the stack card has landed (as `restRing` already does), never before the decision arrived |
| 0.3 | The other player's back covers the readable stack card it answers (A2; spec 0110 open finding; RUN `sheets/S4-their-back-host.jpg`) | place the waiting card for the stack size the viewer actually sees |
| 0.4 | A modal spell shows no big casting card while its mode is chosen (A2; spec 0110 open finding). Since 0173 the window points at a large raised hand view instead, so the card shows at two places in turn (RUN `run1/S8-abrade/mode-host.png`) | show the big casting card from the mode question on, at the waiting place; the window points at it (Decision 35) |
| 0.5 | The big card fades over stack cards that are not choosable (A3 b 1) | only choosable stack cards count (`data-choosable`), not every stack card; superseded by E2 if B is chosen |

0.2 and 0.4 need care: 0.2 must not shorten or lengthen the time the rules give (the countdown is a
page convenience; the game waits for the answer), and 0.4 depends on what the worker sends during a
mode question (`casting` is empty because Forge has not moved the card yet; the fix may need the
worker to name the card being announced, PROTO-002).

### E1. One continuous card from hand to stack

**Example: you cast Shock at Pat with an empty stack, then Pat responds with Counterspell.**

- **A · One card, one journey (recommended).** The big card is never replaced. When paid, its sway
  eases to straight and its embers die down over 250 ms while it starts moving; its cost pips fold
  into the card; it then glides (Phase 10 Glide easing, one transform) from its waiting place to its
  stack slot at full strength, and arrives exactly on the stack card's box, which is drawn at full
  strength in that frame under it; the moving card is removed the next frame. No dim, no fade-in, no
  wait. The stack card's marks (number, caster face, edge) fade in on the card after it lands. Built
  as a FLIP hand-off between the two existing components (the travelling element is today's
  `CastingFlight`, started from the big card's live transform, ending at opacity 1).
- **B · The big card is the stack card.** The front stack card is drawn at the casting size (2.5
  table cards) and the big card simply stops swaying where it is: it is already in its slot. Older
  items shrink behind it. No flight at all for your own spells. Needs E3 to use a "big front card"
  layout, and the waiting place to be exactly the front slot.
- **C · Cast inside the stack.** No separate casting card: the stack's own next card grows into the
  big swaying card while you cast (same element, `Board.tsx`), and shrinks back in place when paid.
  One component, one element, the most rework (the casting card's pips, embers, step aside,
  see-through and the opponent's back all move into the stack code).

Recommendation **A**: it removes every break in A3 (a) with the least change, keeps both components
and their tests, and works with any stack layout in E3. The ending size must equal the stack card's
size, so E3's sizes decide where the glide ends.

### E2. The fade and focus over the stack

**Example: Pat's Shock is on the stack; you cast Counterspell, then move the pointer to the act
button. Later you cast a second Shock while Mogg Fanatic's ability is on the stack, and click Pat.**

- **A · Keep the fade, calmer.** Fade only over stack cards you can choose now; wait 200 ms of the
  pointer resting before fading; fade over 250 ms; pointing through the big card does not change the
  stack's focus. The stack still shrinks to half size while you are asked anything.
- **B · No fades: the big card steps aside (recommended).** The big card never fades. When the
  question needs a stack card clicked (Counterspell's target, Spellskite's redirection), it glides
  left beside the stack column for that question (spec 0091's step-aside motion, 312 ms) and comes
  back after; otherwise it stays. Pointing through the big card does nothing to the stack. The stack
  keeps one size per layout (E3) instead of zooming with every question; it shrinks only when a card
  under the stack column itself must be chosen.
- **C · The stack moves, not the card.** While you cast, the whole stack column slides up and
  left of the big card (a short glide) so both are visible side by side; when paid, the big card
  joins at the front and the column returns. Nothing fades, nothing covers.

Recommendation **B**: it removes the fade and the zoom together and keeps the waiting place spec
0110 chose; C is clearer when responding but moves more on every cast.

### E3. The stack with many items

**Example: you cast Shock at Pat's Raging Goblin; Pat sacrifices Mogg Fanatic to hit your Hill
Giant; Pat's Boggart Shenanigans triggers at you; you Shock again at Pat: four items, both players.**

- **A · Today's cascade, made readable (recommended).** Keep the column, the order (next to
  resolve in front, lowest), the numbers and caster faces. Each strip gets a one-line label inside its
  name bar area: kind icon or "Trigger"/"Ability", and "→ Hill Giant" / "→ you" for what it aims at.
  **Every item's arrow is drawn**: the front item's bright, the rest thin and faint from their own
  strips (each strip gets its own stud; today only the focused one has one); pointing at a strip brightens its arrow and lifts its targets
  without moving the others. Past what fits, the oldest compress to name bars as spec 0028 approved
  (not hidden), with "+N" on the last. One size: readable whenever no stack card is in the way of a
  choice (E2 B).
- **B · Front card big, the rest a list.** The front item is a big card; every older item is a row
  under it (owner colour, name, kind, "→ target"), oldest last. Ten items fit without hiding anything;
  a row opens its card on pointing. Arrows: as A.
- **C · Response chain.** Items drawn as small cards in a vertical chain with a short link from each
  to the item it answers or aims at ("Counterspell ↓ Shock"); the next to resolve enlarged.
  Clearest for counter wars, but a new look and the most work.

Recommendation **A**: it keeps the stack the owner "mostly likes" and fixes the four complaints in
B2 that matter most (unreadable strips, hidden arrows, hidden overflow, size changes). A question
for the same canvas: keep the red edge for "theirs", or use magenta to match their aim (B2 item 8).

### E4. A "what's happening" line

**Example: Pat's Boggart Shenanigans trigger is next, aimed at you; you have priority.**

- **A · The caption says it all, in one or two lines under the stack (recommended).** "Next: Pat's
  Boggart Shenanigans trigger, 1 damage to you." then "Your move: respond or pass · 4" (the
  countdown when it runs) or "Pat may respond". The second line is the act button's state repeated at
  the stack, in Standard 3's words.
- **B · A short line at the top of the table** (notice layer), per event, fading after a few
  seconds: "Pat cast Shock at your Hill Giant." Kept separate from the stack; overlaps the report
  column's job (Decision 30).
- **C · Words on each stack card** (a tag under each strip: "1 damage → you"), and the caption
  unchanged.

Recommendation **A**: one place, next to what it describes, no new layer; the reports keep the
history (Decision 30) and this line keeps the present.

### E5. Resolving and leaving the stack

**Examples: Shock resolves at Pat (to the graveyard); Hill Giant resolves (to the battlefield);
Shock is countered by Counterspell (ash, spec 0074); Path to Exile's target is gone (fizzle, spec
0079).**

- **A · The same card leaves, then the rest closes up (recommended).** The front card lifts a little
  and glows (inside today's `RESOLVE_MS`, 475 ms), its spark travels; the card itself then glides to
  where it goes (graveyard tile, exile tile, its battlefield slot for a permanent, as `fromStack`
  already does); only after it has left does the rest of the stack slide down one place. Countered and
  fizzled looks stay as approved.
- **B · As today, plus a "Resolving" mark** on the front card during the glow, so a run of rests
  reads one at a time.
- **C · Quiet.** No glow; the card goes straight to its zone; for players who find the chain slow.

Recommendation **A**, within today's times so the worker's rests (`REST_MS`, `REST_NEXT_MS`) are
unchanged.

### E6. The other player's view of a cast

**Example: Pat casts Counterspell at your Shock.**

- **A · Today, fixed.** Back rises from Pat's hand, waits at the slot (placed for your stack size,
  bug 0.3), turns over when committed, holds, then glides (E1 A, no dim) into the stack. Decision 39's
  waiting line names the card ("Choosing a target for their Counterspell" once it is known).
- **B · Face up from the start.** Casting is public from its first step (CR 601.2a; the worker
  already sends the card's identity in `casting`). Pat's card rises face up and waits big; its
  targets appear only once sent (Decision 39). No flip, no hold: about 1.2 s quicker, so
  `ARRIVE_SPELL_MS` could come down. **Overturns spec 0044's back-while-paid** (owner 2026-10-31).
- **C · Back, then one journey (recommended).** As A, but the flip happens on the same element that
  then glides into the stack (no separate reveal flight), and the hold is shortened only if the owner
  wants it quicker.

Recommendation **C**: it keeps spec 0044 (the owner chose the back) and gives the waiting player
the same unbroken journey as the caster.

### E7. Abilities and triggers (asked, not recommended either way)

**Example: Bonesplitter's equip, Mogg Fanatic's sacrifice, Boggart Shenanigans' trigger.**

- **A · As today:** no big card; the window points at the source (spec 0173); the stack card rises
  from its source once paid or put on.
- **B · A small "being activated" card:** the ability's stack card appears at the next slot while
  its cost is paid (where the "Still to pay" pill stands today), so abilities and spells share one
  place and one journey.

---

## F. Constraints every option must meet

- **Phase 11 (speed).** Animate `transform` and `opacity` only; no new per-snapshot data unless
  measured; the hand-off adds no new React state per frame (the glide is a Web Animation, as today).
  Compare redraw-bench, redraw-game, repaint and busy-board against
  `local/notes/phase-12/baseline/1.91.1-stack-b/` (`node ci/measure.mjs compare`). The embers canvas
  (60 sparks, one `requestAnimationFrame` loop) already runs per cast; option C in E1 must not run it
  inside `Board.tsx`'s render.
- **Phase 10 (nothing jumps, P10-R1).** Every journey A-00 Glide (or a named exception), a click
  hurries everything to 100 ms (`hurry`), the `setTimeout` waits in the path (`DECIDE_MS`, `HOLD_MS`)
  should become hurryable or go. Reduced motion: no glide (`stillMotion`), as today. The stack must
  never flash (Phase 9 Amendment 13 item 2): nothing drawn at the slot while the card is in the air.
  The targeted jump check (Decision 10) for this gate: the Lab scenarios that cast a spell, respond,
  trigger, counter and resolve to each zone, from both seats.
- **Standard 1 (layers).** The travelling card stays at `LAYER.casting`, above the stack and arrows,
  under notices, prompts and windows; the stack stays `LAYER.stack` with `LEVEL.stack*` inside; a
  stack card under its own flight takes no clicks until it lands (item 6); no new layer without a
  spec (UI-009). Standards 2-4 apply to any new mark, word or click (gold = choosable, the gem, the
  word list).
- **Hidden information (HID-001..005).** A face-down spell (morph, disguise, manifest dread) stays
  "Face-down" for the other player on the big card, in the flight and on the stack (the worker's
  `describe` decides; the page never names it). Targets stay private until sent (Decision 39). The
  back's timing must not reveal more than the snapshot does (HID-005: a face-up card in a pile rises
  face up, a hand card as a back).
- **Rules timing.** No animation delays priority, the countdown's length, or an auto-pass; the page
  never resolves anything on its own clock (ARCH-003; the rests are the worker's). The countdown's
  visible start may wait for the card to land (bug 0.2) only if the 5 s is measured from then and the
  worker still waits for the answer.
- **The worker's arrival allowance.** `StackRests.ARRIVE_SPELL_MS` and `ARRIVE_ABILITY_MS`, with
  `fixes0105.test.ts` and `SPELL_WAIT_MS`, must be recalculated for any change to the journey's
  length (C 8).
- **Supported screens and browsers** (UI-006, UI-007): checked at 1920×1080 and 2560×1440 in
  Chromium, with the WebKit and Firefox smoke set in CI.

---

## G. Build split, size, and earlier decisions each option would overturn

### G1. Suggested build order (each its own spec and release, Decision 13)

| Spec | Contents | Size (THINK) | Files mainly touched |
|---|---|---|---|
| 1 | E0 plain bugs (0.1-0.5) | S-M | `GameScreen.tsx`, `CastingCard.tsx`, `Board.tsx`; 0.4 may touch the worker |
| 2 | E1 + E2 (+ E6 C): one journey, no fades | M | `CastingCard.tsx` (`CastingFlight`), `GameScreen.tsx` (flight, `castOnItsWay`), `Board.tsx` (`hiddenStack`, `stackScale`), `stepAside.ts`; `StackRests` numbers |
| 3 | E3 + E4: the stack's layout and line | M-L | `effects.ts` `stackSpotBoxes`, `stackCaption`, `Arrows.tsx`, `battlefield.css`, word list |
| 4 | E5 (+ E7 B if chosen) | S-M | `Board.tsx` leave code, `fights.ts` timings untouched |

E1 C or E3 C would each be L and would merge specs 2 and 3.

### G2. Earlier decisions and specs an option would overturn (Decision 7)

| Option | Overturns or amends | Keeps |
|---|---|---|
| E0.2 countdown from landing | spec 0005 / 0035 countdown start ("from the question") | the 5 s, the pause (Phase 9 Amendment 13 item 1), Space = resolve now |
| E0.5 / E2 A | spec 0110's widening of `CHOOSABLE` to every stack card; spec 0068 item 2 see-through (narrowed) | spec 0068's size, bob and tilt |
| E1 A | spec 0110 "fades to 0.35" settle and Phase 9 W-20's "flying to the stack in about a second"; the 2026-11-01 item 2 `DECIDE_MS` wait | spec 0110's waiting place; spec 0042 Embers; spec 0062 balls; spec 0091 step aside |
| E1 B | W-20's readable-size stack (front card becomes 2.5) and spec 0066 item 5 (half size while asking) | the cascade order |
| E1 C | spec 0042's separate casting card and 0110's settle; the most | the looks |
| E2 B | spec 0068 item 2 (see-through) for the stack; W-20 / spec 0066 item 5 (stack shrinks while asking) narrowed to "only when a card under it must be chosen" | spec 0091's step aside (reused) |
| E2 C | spec 0110 "the middle is never covered" holds, but the stack column's fixed place (spec 0028) moves during a cast | |
| E3 A | spec 0028 as built ("not shown") goes back to its approved name bars; spec 0100 item 9 / spec 0028 "one entry's arrows" becomes "all, front bright" | spec 0028 order, numbers, caster face; spec 0043 ×N; spec 0100 lift on pointing |
| E3 B | W-20 (older items as card strips) | the order and marks |
| E3 C | spec 0028 cascade and W-20 | the order |
| E4 A | spec 0124 row 22 / Amendment 13 item 12 "one line" (becomes two); 0113 W1-100 wording | Standard 3's words |
| E4 B | Decision 30 (reports column is the one place for what happened) in part | |
| E5 A | spec 0028 resolve order on screen (the rest moves down after, not with) | spec 0074 ash, 0079 fizzle and copies, 0101 crumble, 0105 rests |
| E6 B | spec 0044 (back while paid, flip when committed) and 0072's back rise | Decision 39 |
| E6 C | spec 0044's separate reveal flight (same look, one element) | spec 0044, 0072, 0081 |
| E7 B | spec 0062's "Still to pay" pill place for abilities | |

Standard 4's Decision 35 (windows point at the casting card, the stack card while resolving) holds
in every option: E1 B and C change where that card is, not the rule.

---

## H. Phase 2 filming plan (stack B, port 8081, when it is free)

Done 2026-12-10: H1-H3 are the plan as written; H4 is what was filmed.

### H1. Set-up

- **Stack B** on port 8081, as left by spec 0173's builder; check its build is 1.95.0 plus 0173 (the
  footer's version) and that `PROXIC_TEST_DEALS` is on (a `queueDeal` returns 204). No rebuild.
- **One temporary Playwright spec and config in the scratchpad** (`g7a-film.spec.ts`,
  `g7a.config.ts`, `baseURL` port 8081), importing `frontend/e2e/match-helpers.ts` and `helpers.ts`
  by path: `signIn`, `sharedDeck`, `startAMatch` (with `deal`), `queueDeal`, `realClick`,
  `answerCardTray`, `passButton`, `clickNow`. Deleted afterwards (as Gate 6 did). The shared test
  accounts (`match-accounts.json`): host RudeLeft, guest Pat. Nothing else running on those accounts.
- **Deck:** a scratch 60-card fixture folder built with `node scripts/make-ci-deck.mjs <folder>
  <zip>` into the scratchpad: Mountain, Island, Raging Goblin, Hill Giant, Shock, Blaze, Abrade,
  Counterspell, Bonesplitter, Mogg Fanatic, Boggart Shenanigans, plus one morph creature for the
  hidden-information check (as `protocol/fixtures/morph-deck`). Dealt hands per sequence through
  `startAMatch`'s `deal` / `queueDeal` (spec 0098).
- **1920×1080**, both pages side by side in one browser context each, real mouse moves
  (`pointAt`, `realClick`) so see-through and pointing fire as they do for a player.

### H2. Frame capture without ffmpeg (three layers, all on both pages)

1. **Per-frame log (the truth source).** Before each sequence, inject a `requestAnimationFrame`
   recorder (the pattern of `match-last-jumps.spec.ts` and `match-small-fixes.spec.ts`): every frame,
   `performance.now()`, and for `.gs-cast`, `.gs-cast-leaving`, every `[data-zone="stack"]` slot (by
   `data-object-id`), `.bf-stack-caption`, `.bf-stack-clock`: the bounding box, computed `opacity`,
   `transform`, `data-see-through`, `data-step-aside`, the caption's text, and the act button's
   words. Read back as JSON after each sequence. This settles A3 (a) 1 (a blank frame), the opacity
   dip, the size change, the second hop, and C 7 (the ring's state when the card appears).
2. **Slowed stills.** `page.context().newCDPSession(page)` → `Animation.enable`,
   `Animation.setPlaybackRate` 0.25 (as `match-trample.spec.ts` does), then
   `page.screenshot` in a loop every 50-100 ms of wall time through the hand-off (each still covers
   12-25 ms of game motion). Note: `setTimeout` waits (`DECIDE_MS`, `HOLD_MS`, the countdown) are not
   slowed, so slowed runs distort waits against motion; each sequence is also shot once at rate 1.
3. **Video, optional.** `recordVideo` (as `match-cast-at-stack.spec.ts` does with `PROXIC_CLIPS`),
   frames pulled in a local page: a `<video>` seeking in 1/30 s steps, each drawn to a `<canvas>` and
   saved with `toDataURL`. Only if layers 1-2 leave a question.

Output: `local/notes/phase-12/shots/g7a/<sequence>/<seat>-<ms>.png` plus `<sequence>-<seat>.json`,
and a contact sheet per sequence for the canvas.

### H3. Sequences (each from both seats at once)

| # | Sequence | Deal / steps | What it must show |
|---|---|---|---|
| S1 | **Shock from hand to resolution** | host: Mountains, Shock; guest: lands only. Host clicks Shock, Pat, a Mountain; both pass | the rise; the target and pay steps; the hand-off frames (blank frame? sway snap, 150 ms hold, grow + dim to 0.35, fade-in from 0); the stack rescale; the countdown's ring when the card appears; the rest ring; glow, spark, leave to the graveyard |
| S2 | **A creature spell** | host: Hill Giant | the same hand-off; on resolve the glide from the stack card to its line (`fromStack`) |
| S3 | **Bonesplitter equip** | host: Bonesplitter on the battlefield (cast first), Raging Goblin | no big card; the "Still to pay" pill at the slot; the rise from the source; where the window points (0173) |
| S4 | **Three or more items, both players** | host casts Shock at Pat's Raging Goblin; Pat sacrifices Mogg Fanatic at Hill Giant; Pat's Boggart Shenanigans triggers at the host; host responds with a second Shock at Pat; then Pat Counterspells it (guest has Islands) | the cascade at 3, 4 and 5 items; which arrows show; the caption; the two players' different sizes; the big card covering what it answers; the counter's ash |
| S5 | **The focus / fade moment** | inside S4: with the host's second Shock being paid, move the real pointer from a land to the act button across the stack column, then rest on the big card while the payment question arrives; then Counterspell's target question | `data-see-through` toggles and timings; `pointedOnStack` z-jumps; the arrows switching; the zoom between 1.5 and 3 |
| S6 | **Resolve and leave** | the S4 stack resolving down: a spell to the graveyard, an ability (nowhere), a trigger, a countered spell (ash), and in S2 a permanent to the battlefield; one fizzle (the target sacrificed first) | the order of glow, spark, leave and close-up; each destination |
| S7 | Blaze (X) | host: Blaze for X = 2 | the X window at the big card; the X medallion riding the hand-off |
| S8 | Abrade (modal) | host: Abrade, mode then target | no big card during the mode question (bug 0.4); the back on the other side |
| S9 | A land | host plays a Mountain | the one-element Glide, for comparison |
| S10 | Ten or more items | alternating Shocks at players, both seats, plus the Boggart trigger: 10+ entries | the "not shown" overflow at readable size; the caption |
| S11 | Face-down spell | a morph creature cast face down | the back / "Face-down" on both seats, never named on the other (HID-003, both seats) |

Expected time: dealt games avoid Gate 6's 25-minute games; about 2-3 hours with set-up and the
contact sheets. Each sequence's frames and logs then go into section A of this file (RUN rows
replacing the INFERENCE marks) before the canvas (Canvas 11) is drawn.

### H4. What was filmed (2026-12-10, stack B, port 8081, main at a1b288a2)

Stack B reported 1.95.0 with spec 0173, and test deals applied (`queueDeal` 204). Two dealt games,
host RudeLeft and guest Pat, 1920×1080, both pages recorded every frame (H2 layer 1) with JPEG
bursts (layer 2; some at 0.25 speed, named `-slow`). No stack A, no rebuild, one Playwright run at a
time; the temporary specs were removed from `frontend/e2e/` afterwards. Decks: `G7a Test Deck`
(Mountain, Island, Shock, Hill Giant, Bonesplitter, Blaze, Abrade, Counterspell, Raging Goblin, Mogg
Fanatic, Boggart Shenanigans) for run 1, and `G7a Stack Deck` (Shock, Lightning Bolt and Galvanic
Blast instead of the one-of-a-kind spells, so a deal never needs a fifth copy) for run 2.

| Seq | Folder(s) under `local/notes/phase-12/shots/g7a/` | Notes |
|---|---|---|
| S1 | `run1/S1-shock`, `S1-shock-rise`, `S1-shock-handoff`; `sheets/S1-host-handoff.jpg`, `S1-guest-handoff.jpg` | complete, both seats |
| S2 | `run1/S2-creature-rise`, `S2-creature-handoff`, `S2-creature-resolve-guest-1`; `sheets/S2-resolve-start.jpg` | complete |
| S3 | `run1/S3-bonesplitter-cast-*`, `S3-equip`, `S3-equip-click`, `S3-equip-handoff`, `S3-equip-resolve-host-1`; `sheets/S3-equip-host.jpg` | complete |
| S4 | `run2/S4-shock1-*`, `S4-fanatic`, `S4-shock2-rise`, `S4-shock2-handoff-slow`, `S4-counterspell-rise`, `S4-counterspell-handoff`, `S4-stack`, `S4-stills`, `S4-resolve-host-n05` … `-n01`; `sheets/S4-their-back-host.jpg`, `S4-shock2-slow-host.jpg`, `S4-resolve-host.jpg` | five items, both players (Shock, Mogg Fanatic's ability, Boggart trigger, Lightning Bolt, Counterspell); resolved down to empty |
| S5 | `run2/S5-pointer-cross`, `S5-pointer-rest`, `S5b-counter-hover`; `sheets/S5-fade-host.jpg` | complete |
| S6 | inside S4's resolve folders and `run1/S2-creature-resolve-guest-1` | spell, ability, trigger and countered spell; no fizzle filmed |
| S7 | `run1/S7-blaze`, `S7-blaze-rise`, `S7-blaze-handoff`, `S7-blaze-resolve-guest-1` | the hand-off fell outside its burst (paying a large X takes long) |
| S8 | `run1/S8-abrade`, `S8-abrade-rise`, `S8-abrade-handoff`, `S8-abrade-resolve-host-1` | complete; see A2 for what 0173 changed |
| S9 | `run1/S9-land` | complete |
| S10 | `run2/S10-shock-1` … `-4` (rise / handoff), `S10-stills` | reached five items, not ten: the 10+ overflow is still INFERENCE |
| S11 | not filmed | no morph card in either deck; the face-down rules stay SOURCE |
| their casts | `run1/S12-their-*`, `run2/R2-their-*` | the waiting player's view of each opponent spell or ability |

Some run 1 resolve folders carry the wrong name (for example `S12-their-goblin-resolve-host-1` shows
Bonesplitter resolving); the frames inside are right. `events.json` in each run folder lists every
sequence with its start time in the logs. `g7a-*` helper scripts (timeline, hand-off phases,
contact sheets) stayed in the session scratchpad.

**What spec 0173 changed from the Phase 1 prediction (RUN):** the target, pay and X windows now
sit left of the big casting card and point at it (A1 step 3); the ability's pay window points at its
source on the table (A2, S3); the modal "Choose one" window points at Abrade lifted from the hand
(0173's `liftHand`, the worker now names the card in `about.card`), not at the empty slot (A2, S8).
0173's far spot, the window's last resort when its card has no room (left of the stack column,
above the action button, with a gold ring and a dashed line to the card), sits beside the stack:
any option that moves the stack column or the big card (E1 B and C, E2 C, E3 B and C) must leave
that spot clear, or move it with them. The big card's own waiting place did not change: it still
stands over the stack column, so the covering findings (A2, A3 c) stand.

**New findings from the film (not in Phase 1):**

1. The blank is at the end of the flight, not at its start (A3 a 1, 34 of 34).
2. The big card waits 1.1-1.6 s after the last click with the spell already, invisibly, on the
   stack under it (A3 a 1).
3. The response countdown is almost half gone (2.2-2.3 s) when a spell's card first shows (C 7).
4. Abilities change look three times in under two seconds (A2, S3); permanents once more on resolve.
5. Target corners on a stack item frame its whole hidden card box, four strips deep, and the
   beam's end ring covers the front number badge (B1).
6. Five readable items reach y 908 and cover the viewer's bottom-right permanent; the top strip
   overlaps the top-right permanent row (B1).
7. The front card and the big card both step down about 41 px per item, so the waiting place moves
   as the stack grows (A0).
8. The caption never names what the next item aims at, though the act button does (B1).

**Best frames for the canvas (Canvas 11):**

1. `run2/S4-stills/n05-host.png` and `n05-guest.png`: five items, both seats, same moment.
2. `sheets/S1-host-handoff.jpg` (frames `run1/S1-shock-handoff/host-01430`, `-02303`, `-02424`,
   `-02537`, `-02769`): the snap from the caster's seat.
3. `sheets/S1-guest-handoff.jpg` (`guest-01122`, `-01335`, `-01654`): back, flip, flight.
4. `sheets/S5-fade-host.jpg` and `run2/S5-pointer-rest/still-host.png`: the fade.
5. `sheets/S4-their-back-host.jpg`: the opponent's back over your readable spell.
6. `sheets/S3-equip-host.jpg` (`run1/S3-equip-handoff/host-00992`, `-02147`, `-02377`): an
   ability's three looks.
7. `run1/S8-abrade/mode-host.png`: the modal question after 0173.
8. `sheets/S2-resolve-start.jpg` (`run1/S2-creature-resolve-guest-1/host-00156`): the face swap on
   resolve.

---

## Evidence notes

- **SOURCE** read at f6d1c573: `frontend/src/battlefield/CastingCard.tsx` (`CastingCard`,
  `CastingFlight`, `useSeeThrough`, `CHOOSABLE`, `SEE_THROUGH`, `FLY_MS`, `DECIDE_MS`, `FLIP_MS`,
  `HOLD_MS`, `SETTLE_MS`), `GameScreen.tsx` (`castOnItsWay`, `stackUnder`, `spellOf`,
  `lingering`, `setFlight` effect, `held`/`spotlight`, `THEIR_SPELL_HOLD_MS`, `RESPONSE_WINDOW_MS`,
  `counting`), `Board.tsx` (`stackFocus`, `stackCaption`, `stackScale`, `hiddenStack`,
  `justLanded`, `restRing`, `RESOLVE_MS`, `RISE_MS`, `STACK_IN_MS`, `LANDED_FADE_MS`,
  `SPELL_WAIT_MS`, `lifted`, `targeted`), `effects.ts` (`stackSpotBoxes`, `STACK_SCALE`,
  `STACK_READ_SCALE`, `STACK_PEEK`, `STACK_PEEK_MIN`, `stackCaptionBottom`), `stepAside.ts`
  (`castingStackBox`), `motion.ts` (`PACE`, `MOVE_MS`, `SETTLE_MS`, `SETTLE_EASING`, `hurry`),
  `manaBalls.tsx` (`BALL_MS`, `BALLS_LONGEST_MS`), `interaction.ts` (`questionOf` contexts),
  `battlefield.css` (`.bf-stack-slot`, `bf-stack-in`, `.bf-stack-caption`), `game.css` (`.gs-cast`,
  `gs-cast-sway`, `.gs-cast-see`), `forge-worker` `StackRests` (`REST_MS`, `REST_NEXT_MS`,
  `ARRIVE_SPELL_MS`, `ARRIVE_ABILITY_MS`), `ViewerSnapshot` (`casting`).
- **RUN** (earlier, not re-run): `local/notes/phase-12/shots/gate6/` (`pay-mana`, `target-shock`,
  `equip-bonesplitter`, `window--10`, `choose-one-abrade`, `target-abrade`, each with
  `-other-player`) and `shots/0172/` (`abrade-mode`, `counterspell`), stack B, 1.95.0 code
  (EVID-004: they set the expectation; the film re-confirms).
- **History** read, never edited: specs 0028, 0042, 0043, 0044, 0057, 0062, 0066, 0068, 0069, 0070,
  0072, 0074, 0079, 0081, 0082, 0086, 0091, 0100, 0101, 0103, 0105, 0106, 0109, 0110, 0113, 0124,
  0170; Phase 9 Amendments 7 (W-20) and 13; Phase 10 `PHASE_10_ANIMATION_LOCKED.md` (A-00, A-21,
  Amendment 3) and `PHASE_10_EXIT_GATE.md`; `docs/architecture/BATTLEFIELD_RENDERING.md` and
  `BATTLEFIELD_LAYOUT_CONTRACT.md` section 7e.
- **RUN** (the Phase 2 film, 2026-12-10, stack B at a1b288a2): `local/notes/phase-12/shots/g7a/`
  (section H4). Settled by it: the blank frame (corrected: at the end, A3 a 1), the sizes in pixels
  (A0), the overlap geometry (A2, A3 c), the ring's state on landing (C 7, worse than estimated), the
  two-step landing (C 11 ii, not seen), the stack zoom (A3 a 5, corrected: only with other items).
- **INFERENCE** still open after the film: the report-before-card order (C 10), the response
  question during the opponent's flip (C 9), the 10+ overflow (B1), the face-down spell (S11), the X
  medallion's ride (A2).
