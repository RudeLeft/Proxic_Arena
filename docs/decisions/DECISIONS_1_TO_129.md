# Phase 12 — decision record

**What this is:** decisions the owner gave on 2026-12-08, after reading the master prompt
(revision 4) and before Phase 12 begins. They add to `PHASE_12_MASTER_PROMPT.md` in this folder,
which is not edited. At Gate 1 each one is entered in the Phase 12 decision record and, where it
is a standing rule, in the approved standards.

Phase 12 has not started. Nothing here authorizes building anything.

*(2026-12-21, a documentation check: written before Phase 12 began. It began with Gate 1 on 2026-12-08; every later decision
below says what it approves, and specs build only what a decision approves. `PHASE_12_CONTEXT.md` has where the phase
stands.)*

---

## Decision 1 — Simple canvas numbering

**Owner:** "want you to simplify the canvas numbering."

- Canvases are numbered plainly: Canvas 1, Canvas 2, Canvas 3, in the order they are made.
- A revised canvas is "Canvas 14 v2".
- Options are A, B, C.
- Every question still names its canvas beside it ("Canvas 14, option B").
- Decisions and changes use plain numbers too ("Decision 14", "Change 14").

This replaces the "P12-C014 R1" form in the master prompt, section 11B. The exact form above was
proposed by the agent; the owner has not objected.

## Decision 2 — Sticker decks are included

**Owner:** "we will include this."

Unfinity stickers are in Phase 12 in full: the sticker windows, stickers shown on the card, and
letting sticker decks in. Deck acceptance is the one approved exception to the battlefield-only
scope (master prompt sections 1, 10 and 11). It still gets its own canvas and approval before it
is built.

## Decision 3 — Analysis is the agent's; changes come in batches

**Owner:** "you can analyize this on your own and record them in a list or however you think is
best and we can do batches if it make sense to do so."

The agent does the card and component analysis itself, records the findings in a list, and brings
changes for approval in batches where that makes sense. Every change in a batch is listed.

## Decision 4 — A plain bug has one answer

**Owner:** "If something is wrong there is only one awnser, and that is to fix it. i can approve
those when they come up."

Where something is simply wrong, the canvas shows today and the fix. Three invented options are
not needed. The owner approves each of these as it comes up. Real design choices still get at
least three drawn directions.

## Decision 5 — On the card: what matters to the decision at hand

**Owner:** "We need to determine what abilities are improtant for the user to see up front.
Example they are attacking they are going to want to know if a creature has death touch."

What shows on the card itself is what a player needs for the decision in front of them; the rest
lives in the close-up. Which abilities go where is decided on a canvas.

## Decision 6 — Forge patches are allowed, each approved and documented

**Owner:** "If we have to patch that is fine. we just need to make sure that patch goes in the
patch folder and the patch is well documented."

A Forge patch may be proposed when a status or fix needs one. Each patch still needs the owner's
separate approval (master prompt section 1A). An approved patch goes in the patch folder
(`forge_patches/`) and is well documented: what it changes, why, the Magic rule behind it, how it
was tested, and how to remove it.

## Decision 7 — Keep what passes

**Owner:** "That sounds good."

Existing battlefield work that meets the approved standard is kept. Only what fails is changed.
The agent lists every earlier owner decision the new standard would overturn, so nothing is
reversed silently.

## Decision 8 — The verify method (APPROVED)

**Owner:** "your verify method is approved."

### Three labels, never mixed

Every card gets one label per behaviour, and reports show the three counts separately.

1. **Accounted for.** The card is in the register with every behaviour it has, and each behaviour
   points to the screen piece that shows it. A program does this for the whole catalog by reading
   the card files, with no playing.
2. **Checked by machine.** An automated test ran the behaviour in the real game engine and
   confirmed the game sends the right information: the right status, the right question, the
   right legal choices.
3. **Seen on screen.** The agent played it in the real app, took a screenshot and looked at it.
   This is done once per distinct behaviour, not once per card.

### How cards share one on-screen check

Cards are grouped by what the screen has to do, not by keyword. Example: "choose one target
creature you control, then put counters on it" is one group. It is proven on screen with a few
cards picked to cover the differences that matter (one target or several, a fixed or a variable
number, yours or the opponent's). Every card in the group is listed against that proof. A card
that does anything extra also belongs to those other groups, and is not fully verified until each
of them is proven.

### What keeps it honest

- **Nothing drops off the list.** The total card count stays fixed. Cards the game doesn't
  support, or that the program couldn't classify, are listed as "unsupported" or "unknown" and
  never counted as passing.
- **Unknowns get looked at.** A card the program can't place goes on a list worked through by
  hand. Each one either joins a group or becomes a new group.
- **Spot checks.** From every group a few cards are played at random, on top of the ones picked.
  If one behaves differently, the group was wrong and gets split.
- **The limit, in writing.** Every card accounted for is not the same as every possible
  combination of cards tested. The second is never claimed. Risky combinations (crowded boards,
  long stacks, several windows at once) get their own on-screen tests.

### What "done" means

- Every card is accounted for.
- Every behaviour group is seen on screen and passes.
- The unknown list is empty.
- The unsupported list is in front of the owner for a decision.

This is the method for the master prompt's section 2A ("Verify coverage without an arbitrary
stopping point") and its closure rule.

## Decision 9 — The master prompt is the controlling document (APPROVED)

**Owner, by prompt, 2026-12-08:** "Yes, approved."

`PHASE_12_MASTER_PROMPT.md` (revision 4), together with the decisions in this file, is the
controlling document for Phase 12. Work starts on the owner's go (Wednesday 2026-12-09 or later)
with the first response the prompt's section 13 asks for: plan, records, Gate 1 questions. No game
code changes until Gate 1 is approved.

## Decision 10 — Jump checks are targeted only

**Owner, by prompt, 2026-12-08:** "Targeted only."

Targeted jump checks (specific game scenarios) for anything that moves cards or adds marks. The
full (about 5 hour) jump run happens only when the owner asks for one. All other tests stay. This
settles the regression conflict in the master prompt's section 11.

## Decision 11 — Download the Comprehensive Rules once

**Owner, by prompt, 2026-12-08:** "Yes, download it."

The agent may download the current Magic: The Gathering Comprehensive Rules once from Wizards of
the Coast's own site, keep it in the project's local notes (not on GitHub), and record its date in
the Phase 12 records.

## Decision 12 — Start now

**Owner, 2026-12-08:** "Why dont you just start now and we can continue when my usage resets on
wednesday."

Phase 12 started 2026-12-08 with the first response (master prompt section 13): records, read-only
discovery, plan and Gate 1 questions. No game code changes until Gate 1 is approved.

---

*Decisions 1-11 were first written before the start, in the owner's local notes;
this file is now the one record. New decisions are added below, numbered on, never rewritten.*

## Decision 13 — Order of work: bugs first, then standard by standard

**Owner, by prompt, 2026-12-08, Canvas 1 v1, option B:** "B: Bugs first, then standard by standard."

The known bugs on the Phase 12 list are fixed first. Then each standard (look, layers, words,
clicks, card information) is built and released once the owner approves it, so the owner plays
each one before the next is designed. Where a later standard touches something an earlier one
changed, the agent lists it. Every change still needs its own canvas and approval.

## Decision 14 — Records on GitHub, big files on the owner's PC

**Owner, by prompt, 2026-12-08, Canvas 2 v1, option A:** "A: Records on GitHub, big files on your PC."

On GitHub with the code: the master prompt (locked), context, decisions, discovery, approved
standards, canvas index, the scripts that build the card register, and the register's summary
counts. On the owner's PC (`local/notes/phase-12/`): canvases, the full card register file, the
rules file, screenshots, the visual guide.

## Decision 15 — Gate 1 approved

**Owner, by prompt, 2026-12-08:** "Approve Gate 1."

The plan (`PHASE_12_PLAN.md`) is approved. The Gate 2 inventory may start. Gate 2 is read-only:
real screenshots, the card register and the list of gaps. No game code changes.

## Decision 16 — Gate 2 approved

**Owner, by prompt, 2026-12-09:** "Approve Gate 2."

The inventory (`PHASE_12_GATE_2.md` and `inventory/`) is complete enough to move on. Discovery
continues. The approved bugs are fixed first (Decision 13); the layer standard (Gate 4) is
designed next.

## Decision 17 — Canvas 3: all seven bugs fixed now

**Owner, by prompt, 2026-12-09, Canvas 3 v1:** B1, B2, B3, B4, B5, B6 and B7, all chosen.

- B1 turn header: the approved words "Opponent's turn".
- B2 play log: the countered line survives an empty stack.
- B3 cast button: a spell shows its mana cost; the extra cost stays in the words (checked on a
  flashback and an escape card).
- B4 the result window closes any open report and sits above it.
- B5 equipping asks once; a bubble with nothing to offer is not drawn.
- B6 the mode bubble's passing hint only when passing is possible.
- B7 the Forge integrity check reads the pinned source tree and hashes committed bytes (tool).

Scope: exactly these seven, as drawn on Canvas 3; nothing else changes. Built as spec 0169.

## Decision 18 — Layers: direction A, one list, same tree

**Owner, by prompt, 2026-12-09, Canvas 4 v1, Question 1, Panel 3:** "A: One list, same tree."

Every layer number on the game screen becomes a name from one list (a module plus CSS custom
properties); the screen's structure stays as it is (no new stacking contexts on cards); the aiming
beam and the settled arrow become one drawing; the plate pop-outs render through a portal. A CI
check holds every game-screen z-index to the list. Exact scope: `standards/GATE_4_LAYERS_PROPOSAL.md`,
direction A. Built only after the remaining Canvas 4 questions are answered and a spec is written.

## Decision 19 — An arrow meeting a window: the window wins

**Owner, by prompt, 2026-12-09, Canvas 4 v1, Question 3, Panel 4:** "The window, arrow under it."

As today. Peek (hold Space) shows the arrow through the window.

## Decision 20 — The game chat stays on top

**Owner, by prompt, 2026-12-09, Canvas 4 v1, Question 4, Panels 2 and 5:** "As today, chat on
top. The chat windows kind of exists outside the game being played its a communication tool and is
part of the game ui. So it make sense for it to float above everything else. Players should know to
move it out of the way or close it."

The chat (docked or floating) stays above every game window, including decision windows; only the
close-ups and loading stay above it, as today. The proposal's recommendation (chat under decisions)
is rejected; the layer list's chat row is "keep".

## Decision 21 — The one arrow draws over every card (place 2)

**Owner, by prompt, 2026-12-09, Canvas 4 v1, Question 2, Panel 4:** "Place 2: over every card."

Arrows (settled and aiming, one drawing) are over the table's cards, the stack, the pile fans and
the hand, and under windows, prompts, the plate pop-outs and the casting card. A card never hides
an arrow. Spec 0066's routing round the stack stays; its "stack over the lines" and the rendering
note's "below the hand" are amended (Decision 7 list).

Before the answer the owner asked whether the standard covers the column with the player plates
and the numbers that pop up for damage and life. Answer given: the plate column is layer 2 (rail,
under arrows as today), its pop-outs layer 12 (moved above cards and arrows), damage numbers and
slashes on cards are layer 8 (over cards and arrows, as today), life changes roll inside the plate,
mana balls and crown flights are layer 11; the CI check fails a build on any piece carrying a
number not on the list.

## Decision 22 — One key, one owner: the Escape and Space order

**Owner, by prompt, 2026-12-09, Canvas 4 v1, Question 5, Panel 5:** "Approve the order."

Escape closes only the top-most thing: close-up, then the game menu, then a plate pop-out, then
the action pop-up, then cancelling a target or payment, then unselecting attackers. Space: typing
in chat first, then "resolve now", then Peek.

**Gate 4 is approved with Decisions 18-22.** The approved standard is written in
`PHASE_12_APPROVED_STANDARDS.md`; the build is spec 0170.

## Decision 23 — A choose-one bubble says what the card says, and no more

**Owner, by prompt, 2026-12-09, Canvas 5 v1, option C:** "I like C it follows what is on the card.
We should make that a rule. Keep in mind some choices may be confusing and we may want a sentence
or two to better explain the choices but i think for this it should be a simple choice."

The bubble's title is the card's own words ("Choose one", "Choose two", "Choose one or both"),
then the options; no sentence by default. Where the choices are confusing, a sentence or two may
explain them. This is a rule for every choose-one / choose-two card (about 1,100) and goes into
the words standard (Gate 5) as its first entry; it ships first in spec 0169 (Amendment 1) and
1.92.0 (owner: "Release 1.92.0 with the wording").

## Decision 24 — The look: one window family, today's green

**Owner, by prompt, 2026-12-10, Canvas 6 v1, Question 1:** "A: one family, today's green."

Every game window takes today's green question window: green surface, 12 px corners, thin gold
inner line. The close-up, game menu and fallback question move from slate to it; the report's
WHO line turns from blue to the same gold as the question's; CLOSE is the same outlined gold
button as every other second choice; titles in the card face everywhere. Kept: the medallion
faces, PEEK, the bubble pointer, the act pill. The colour meanings (Canvas 6 Question 2) were
asked back by the owner ("when do these colors get used? and on what?") and are pending.

## Decision 25 — The other player's aim is magenta

**Owner, by prompt, 2026-12-10, Canvas 7 v1:** "Magenta." Asked by the owner on Canvas 6
Question 2 ("can we pick a better color for the other player's aim"). Their beams and the TARGET
mark on the card they picked are magenta (`#ff4fb3`, light core `#ffe3f3`), replacing today's
periwinkle `#8f9cff`, which could be mistaken for the block blue.

## Decision 26 — One colour, one meaning

**Owner, by prompt, 2026-12-10, Canvas 6 v1 Question 2 (with Decision 25):** "Approve the list."
After two questions from the owner ("when do these colors get used? and on what?", "What would
white be used on specifically?"), answered in plain English before the prompt.

Gold = you can click or choose it; orange = attack and damage (the ATTACKING tag turns from gold to
orange); blue = block; magenta = the other player's aim; crimson = something you lose; green =
gains and growth; ice = protection; one white ring with a dark halo = keyboard (Tab) focus only.
Every game-screen colour comes from one named list, held by a CI check. Written as Standard 2.

## Decision 27 — Gate 3 approved

**Owner, by prompt, 2026-12-10:** "Approve Gate 3." Standard 2 (the look) as written, built as
spec 0171 on its own branch, with screenshots and speed numbers before the release question.
Icons wait for Gate 7; where windows point waits for Gate 6.

## Decision 28 — Paying signs in the colour list

**Owner, by prompt, 2026-12-10, Canvas 8 v1:** "Approve all three." After two questions
("explain the other cost", "where do these icons populate on the card?"), answered in plain
English with two stills from the spec 0070 recordings.

The corner sign on a card picked to pay a cost: sacrifice and discard are crimson (`loseText`,
`#e0566c`, the readable crimson), was orange and grey; return to hand is teal (`#4fc9c0`), was
the block blue. Tap, untap, exile, into a library, reveal and the grey "other" dot are unchanged.

## Decision 29 — The word list (Gate 5)

**Owner, by prompt, 2026-12-10, Canvas 9 v1, Question 3:** "Approve the list."

One word per idea, as in `standards/GATE_5_WORDS_PROPOSAL.md` section 3 (writing rules 3a,
terminology 3b, before/after 3c): "Choose" for every decision ("Click" only to take a pick back);
"battlefield" for the zone (not board, table, in play); the other player's name, "your opponent"
when unknown, never "Seat N"; Pass = priority only, Cancel {card} = back out, Don't {action} =
decline a may, Done = finish choosing, No only beside Yes; titles a command when you must and a
question when you may; the middle dot only in WHO · CARD; active voice in the log with exact rules
verbs; target vs choose, may vs must, exactly vs up to, cast vs put onto the battlefield kept exact.

## Decision 30 — Every report waits for CLOSE, in a column at the top left

**Owner, by prompt, 2026-12-10.** Canvas 9 v1 Question 1: "I like the idea of A but maybe we put
more thought into how its displayed." Canvas 9 v2 Question 1 v2: "I like A3. Can we expand on
that. If i click it or hover over the cards does it do anything?" Canvas 9 v3 Question 1 v3:
"Approve as drawn."

Every report kind keeps its window and waits for CLOSE (the proposal's direction B, "to the play
log", was not chosen; open conflict 2 is settled in favour of the 2026-11-12 rule). The reports
sit in one narrow column docked at the top left of the battlefield, beside the GAME CHAT tab:
WHO · CARD once, one sentence, small card pictures; the newest open, older ones folded to one line
(click to open), at most three, a fourth pushes the oldest to the play log with an "N earlier · in
the play log" link; × closes one, CLOSE closes all, PEEK fades it; the chat opens over it.
Pointing at a card picture shows the card big beside the column (new); clicking a picture lights
where the card is now and the medallion replays the move (both as today).

## Decision 31 — Card text in target windows: option B

**Owner, by prompt, 2026-12-10.** Canvas 9 v1 Question 2: "I like the idea of B but i need more
details on it". Canvas 9 v2 Question 2 v2 (nine cases): "I think B is good" (with the copies
question, Decision 32).

A target window drops the card's sentence when the card is big on screen (your spell being cast,
the chosen mode lit) and never repeats its own title; the sentence stays for triggers and
abilities of cards on the battlefield. Always: a "may" stays visible; "up to" and exact counts
stay; "target" stays "target"; "any target" includes battles; each of two differently-sized
targets names its own amount (Arc Trail, checked on screen before building); "Next, you'll pay
its cost" stays its own line; the small picture opens the close-up. Narrows spec 0055 (owner
2026-11-06) and widens spec 0109 item 5.

## Decision 32 — Copies of one trigger: two buttons; no tick boxes in playing windows

**Owner, by prompt, 2026-12-10, Canvas 9 v3 Question 2 v3:** "I like c: two buttons, no tick. Do
you see this causing any issue or conflicts. I dont think we should use ticks/checkboxes. we need
buttons". Asked how far: "Anything that deals with playing the game on the battlefield. Leave the
bug reporter alone and the other pages. this is just for the message boxes that are part of
playing cards on the battlefield".

Copies of one trigger: one window for all ("Deal 1 damage, twice", "BOGGART SHENANIGANS · 2
TRIGGERS"); clicking a target aims every copy; "Choose each one" asks per copy; "Don't ..."
declines all. When a copy can't legally take the target, it is asked on its own. The yes/no form:
"Yes to both", "Choose each one", "No to both". Keeps the 2026-10-30 default (same target unless
you say otherwise). Rule: no tick boxes or checkboxes in the windows for playing cards on the
battlefield; buttons only. The Report dialog and other pages are not covered.

## Decision 33 — Earlier rules kept; the Game over words

**Owner, by prompt, 2026-12-10.** Canvas 9 v3 Question 4 v2: "Keep, with 3 and 7 changed. For 3 if
a card doesnt work in Forge it kills the game?" (answered: the effect is skipped, the game plays
on, nobody is given the win). Question 5: "I like option B. Makes sure that the logging on the
issue is good so that the admin can determine the problem later".

Kept: "Resolves in 5" (your own pass, stoppable); "Passing. Nothing to play"; no explaining window
for the one who did it (with its listed exceptions); reports wait for CLOSE; word tags until
Gate 7. Changed: progress as digits ("1 of 2"), counts as words, "both" for two (amends spec
0113); the Game over line for a failed game: "Something went wrong, so this game has no winner.
The admins have the details." The build must check that the failure record names the card, the
engine question, the turn, step and stack, and that the Admin page shows it.

## Decision 34 — Gate 5 approved

**Owner, by prompt, 2026-12-10:** "Approve Gate 5." Standard 3 (messages and words) as written,
built as spec 0172 on its own branch, with screenshots and checks before the release question.

## Decision 35 — Gate 6 Q1: a question window points at its card

**Owner, by prompt, 2026-12-10/11 (Canvas 10 Q1 "A", Canvas 10 v2 Q1, Canvas 10 v3 Q1 "a").** Asked
"Are we sure this will work… what if cards are in the way?", then "would it be possible for the
pointing notch on the window to point to the card instead of the gold line?", then: "I agree with
option A. Make sure the beside (left or right), above, bottom have the notch at the same distance to
the card its pointing at."
- Every pointing window (question, choice, number, name, choose-one, dice, sector, sprocket, crank,
  dungeon, trigger confirm, copy-target, action pop-up) points at the card the question is about: a
  hand card (lifted) before casting, the casting card while casting, the stack card while resolving,
  a trigger's source while choosing; no card at all = a fixed spot mid-table with no pointer.
- Placement order: 1 beside the card (left/right), 2 above or below it, 3 over cards it isn't asking
  about (your lands, then the other player's lands, then the rest), 4 the fixed spot above the action
  button. It never covers the card it's about, any card you can choose now, the stack and its
  caption, or choosable life totals. PEEK / Space fades it.
- The notch sits on whichever edge faces the card, slid along it to aim at the card; **the gap between
  the notch tip and the card is one fixed size on every side** (tested on every placement). Steps 1-3
  have no line; step 4 only adds the gold ring and a thin dashed gold line.
- The action pop-up follows the same rule and stays on the table (also answers Canvas 10 D8).

## Decision 36 — Gate 6 Q2: one choosing look, with a gold gem number

**Owner, by prompt (Canvas 10 Q2 "I really like option A but can we stylize the numbers", Canvas 10
v2 Q2 "a: gold gem").** Choosable = soft gold glow; chosen = gold edge + a faceted **gold gem** with
the number (card-title lettering), popping in with a small burst of golden light, and "1 of 2" in the
window; can't = no glow, pointing at it says why. Same on cards, life totals, stack cards and window
tiles; attack/block keep their colours. A second click on a chosen card takes it back, targets and
undoable mana lands included (mana that can't be undone says why).

## Decision 37 — Gate 6 Q3: one click when one pick is needed, Done when several

**Owner, by prompt (Canvas 10 Q3 "A: one click or Done").** One pick needed: the click is the answer.
Several or "up to": a gold Done with the count, never automatic at the count. One decline button,
named for the effect, only for a "may". Cancel {card} only where cancelling is legal, saying what
comes back; no Cancel on a trigger that must happen; a "may" is asked once. Never auto-choose
(the owner's countdown and auto-pass stay).

## Decision 38 — Gate 6 Q4: damage assigned by clicking, with orange damage gems

**Owner, by prompt (Canvas 10 Q4 "I like the idea behind option A but it feels clunky"; v2 asked
about C; then the owner's own design: "the message points to the card saying Assign 3 damage and you
have to click the target to assign the damage which adds a stylized number to the target you keep
clicking targets until all damage is assigned"; Canvas 10 v3 Q4 v4 "a: orange damage gem").**
Choices about cards on the table are made on the table (targets, sacrifices, attackers, blockers,
damage); hidden cards, ordering, modes, numbers, names, dice, piles, scry and yes/no stay windows.
Combat damage and divided damage: the usual window points at the attacker / casting card ("Assign 3
damage" / "Divide 3 damage", "N left"); each click on a blocker or target adds 1, shown as an
**orange damage gem** (the Q2 gem shape in the damage colour); pointing at a gem shows a − to take one
back; "Start over" clears; Done lights only when all is assigned; the game still checks the split
(lethal order, deathtouch, trample) and keeps the gems if it refuses.

## Decision 39 — Gate 6 Q5: what the waiting player sees

**Owner, by prompt (Canvas 10 Q5 "A: card ringed, right words").** The waiting player sees the card
being thought about ringed and a correct waiting line naming it ("Choosing a target for their Boggart
Shenanigans", the decision's subject, never the stack top). Unfinished picks stay private: attackers,
blockers, damage splits and targets are shown only once sent.

## Decision 40 — Gate 6 Q6: a wrong click shakes, then says why

**Owner, by prompt (Canvas 10 Q6: "I like B and A. When you click it you get a shake and then a
message explaining why.").** Clicking something that can't be chosen: the card gives a short shake,
then a short reason note at the card from the game ("Hexproof: your spells can't target it"), about
3 s. Picks so far are kept. Refusals after sending keep today's alert line and keep the picks. The
reason never names a hidden card.

## Decision 41 — Gate 6 Q7: the action button and the keyboard

**Owner, by prompt (Canvas 10 Q7: "I approve D7, I approve D9 but with some changes: lets do enter and
esc but leave out 1-9").** D7: while a window holds the answer, the action button shows only Cancel
(where legal) or nothing, never "Your choice is on the battlefield". D9: Enter = the window's gold
(main) button when lit; Esc = decline, cancel where legal, or Start over; **no 1-9 keys**. D8 (the
action pop-up) is settled by Decision 35 (Canvas 10 v4 explains it).

## Decision 42 — Gate 6 D10: ordering by clicking in turn

**Owner, by prompt (Canvas 10 v4 D10 "a: click in order", after asking "is this a window message?").**
Ordering (library put-backs such as Ponder, several triggers at once, damage order) is a question
window pointing at its place (the library, the stack). Click the small pictures in turn; each gets
the gold gem number (1 = top / first); clicking a numbered one takes back it and the ones after it;
Start over clears; Done lights only when all are numbered. No dragging.

## Decision 43 — Gate 6 D8: the action pop-up is a window like any other

**Owner, by prompt (Canvas 10 v4 D8 "A: like every window", after asking "What about D8?").** The
action pop-up (a card's list of abilities, e.g. Chandra, Torch of Defiance) opens beside its card with
the notch pointing at it, by Decision 35's placement order and gap, and always stays on the table.

## Decision 44 — Gate 6 approved

**Owner, by prompt, 2026-12-11:** "Approve Gate 6." Standard 4 (clicks and choices) as written, with
Decision 43. Built in steps, windows pointing at their card first; each release asked separately.

## Decision 45 — Side gate 7a: casting and the stack

**Owner, in chat, 2026-12-11:** "Can we add a side gate maybe 7a or something. I want a full research
task done on the card casting and stack. Overall i love the big card the mana pops into to cast it. I
mostly like the stack but i probably could use improvement. The casting and stack components do not
seem to mesh well. when casting a spell it floats which i like and once you pay for its mana cost it
awkwardly snaps into the stack. sometimes the stack focuses then defocuses the card with a weird fade
effect. The whole casting to stack flow feels disconnected. I want a full review of both playing a
card and how it integrates into the stack. When multiple cards start piling into the stack it can get
very confusing to know what is happening."
- Gate 7a is added between Gates 6 and 7: research (playing a card from hand to resolution, the stack
  and its many-items states, the hand-off between them, both players' views), then a canvas and
  questions, then a standard. Keep: the big casting card the mana pops into, and the floating while
  casting. Fix: the snap into the stack after paying, the focus/defocus fade, the disconnected flow,
  and confusion when several items pile up.

## Decision 46 — Gate 7a, Canvas 11: E2, E3, E5, E6 answered

**Owner, by prompt, 2026-12-11 (Canvas 11).**
- **E2 B, no fades:** nothing fades or jumps when the pointer passes over the stack. The big card
  steps aside only when a stack card must be chosen (Counterspell's target). The stack keeps one size.
- **E3 A, a readable cascade:** today's column, every strip saying whose it is and what it aims at
  ("Pat's trigger → you"), every item's arrow drawn (the front one bright, the rest faint), and many
  items folding into name bars with "+N". **Side question: magenta**: the other player's items on
  the stack get a magenta edge instead of red, matching their aim.
- **E5 A, the same card leaves:** a resolving spell's own card leaves for where it goes (Shock's spark
  hits, then it glides to the graveyard; Hill Giant keeps its face on the way to its row; a countered
  spell turns to ash), then the rest moves down.
- **E6 C, their back turns in place:** the other player's card back rises beside the stack (never over
  your spell), turns over where it is, and that same card settles into the stack.
- **Asked again on Canvas 11 v2:**
  - E1: the owner, "should it be a mix of A and B. I like the glide. I only say a mix of B because
    what if there are cards on the stack and you are playing a dispel/cancel type card one on the
    stack? Feel free to challenge this i just want to make sure we build a complete solution".
  - E4: "I like option A can we improve the presentation of the two lines below the stack".
  - E7: "It should stay like today but can we improve/align the mana payment method to closer match
    the big card payment style".
- **E0** (plain bugs) is fixed whatever is chosen.

## Decision 47 — Gate 7a, Canvas 11 v2: E1, E4, E7 answered

**Owner, by prompt, 2026-12-11 (Canvas 11 v2).**
- **E1 A+, the glide with the answer case:** after paying, the same big card calms and glides at full
  strength onto its exact stack spot; the countdown starts when it lands. When the spell answers a
  stack item (Counterspell at Pat's Shock), the big card floats beside the stack, never over it; a
  gold aim line runs to the target, which glows as choosable; the click gives it the gold gem and the
  arrow; after paying, the same card glides onto the top of the stack with its arrow on the target.
  (The A+B "lands as a big front card" mix was not chosen: it covers nothing A+ misses and undoes E3 A.)
- **E4 a, a framed plaque:** the two lines under the stack ("Next: Pat's Counterspell, at your
  Shock" / "Your turn to respond · 4") sit in the game's window style with a thin inner line, card
  names in their owner's colour (Pat's magenta, yours gold), a white countdown ring (not gold), and
  "Pat may respond" with no ring on their move.
- **E7 b, abilities paid like the big card at a slightly larger size:** an ability or trigger keeps a
  small card (no big card), but pays like a spell (mana balls, cost pips lighting one by one, sway
  and sparks, one face throughout) at about 1.5× today's size, then glides onto its stack spot with
  only a slight grow.

## Decision 48 — Gate 7a approved

**Owner, by prompt, 2026-12-11:** "Approve Gate 7a." Standard 5 (casting a card and the stack) as
written. Built in steps (the plain bugs first, then the glide and no fades, then the readable stack
and plaque, then leaving the stack and the other player's cast, abilities with them), each with
rules-timing checks; each release asked separately.

## Decision 49 — Gate 7, Canvas 12: first answers

**Owner, by prompt, 2026-12-11 (Canvas 12).**
- **D1 A + haste (ii):** every combat ability and every "can't / must" status shows on the card all
  the time, printed or given (Pat's Vampire Nighthawk shows deathtouch while you choose attackers);
  haste shows only on the turn it matters, where the zZz would be.
- **D7 Reading 1:** "I want 6 mark keys" meant item 6 of the 2026-11-13 list: the close-up lists each
  mark with its picture and one line of words, plus a one-line note when pointing at a mark. The owner
  asked "should they be called Marks?" and whether the "(printed)" lines show in game today (they
  don't; they're the proposed key): both go to Canvas 12 v2.
- **D8, settled parts:** drop the TARGET word where the gold gem or magenta mark already shows the
  pick; the owner and a Turn over button in the close-up.
- **To Canvas 12 v2 (owner's words):**
  - D2: "the canvas is not really clear on what it is im approving".
  - D3: "Im ok with Option B but we already have a attachment box that attaches to the side of a
    card for equipment artifacts i believe, how would those work together".
  - D4: "This needs to be reworked. The zoom can show the print the card just needs to show what
    Power/toughness the card has. when it takes damage it needs to show what it was taken down to.
    once clean up happens the card resets to its power/toughness. we need a canvas on this".
  - D5: "Option A Is really good but the Attached and paired needs to be reworked. I do not want
    distinct items listed on the same line as others. NOW needs to be renamed its to vague and the
    breakdown needs to be reworked".
  - D6: "I like option A but the icons need an explanation. rework this".
  - D8: "I want the attacking and tapped to be demonstrated via graphics or a mark. Same with a
    blocked attacker, the game already has a shield icon we need to rework that so it shows whos
    blocking and whos blocked. I want a rework of the owner of a stolen card".

## Decision 50 — Gate 7, Canvas 12 v2 answers

**Owner, by prompt, 2026-12-11 (Canvas 12 v2).**
- **D2, all six approved:** one picture style for every card picture; rims coloured by group (ice
  protection and survival, orange combat and evasion, crimson can't / must, bone the rest) instead of
  gold; the pictures grow with the card and are never under 20 px; still the left column; a fixed
  order in 6 groups; too many fold into a "+N" you can point at.
- **Evasion pictures, style a (outlines):** each evasion kind has its own picture (wings, two figures
  for menace, moon and gear for fear, two colours for intimidate, figure and shadow, horse head, land
  with a walking arrow, small against big for skulk, crossed-out shield), no letters as the meaning,
  each with its pointing line.
- **D3, plain "+":** a given ability's picture has a plain "+" corner; pointing at it lights the
  attachment tab that gives it ("Trample. From Rancor, while attached"); pointing at a tab lights
  everything it gives (pictures and power/toughness); a source with no tab (Goblin King) lights itself.
- **D4 A, the owner's rule:** the card shows only its current power and toughness; damage shows the
  toughness taken down, in orange ("7/5"); cleanup resets it; the printed numbers and the breakdown
  are in the close-up only. Counters as pictures (rare kinds as a word); a battle's defense in its
  bottom bar.
- **D5:** each attached card and the pairing on its own line with a small picture and what it gives;
  the breakdown one line per source with a total and damage on its own orange line; the section
  "Now" renamed **"Power and toughness"**.
- **D6:** pointing notes on every plate icon, and the tray list as the key (source and how long).
- **To Canvas 12 v3 (owner's words):**
  - D7 naming: "you said target marks are called marks. What are we calling the icons overall? what
    would mtg rules consider the them abilities? im looking for suggestions. should be give all of
    them an overall name? Should TARGET marks be called something different that "ATTACK" marks?"
  - D8: "for B blocking and attacking: isnt it setup right now that when something is blocked the
    block lines up unter that card? is there a way we can improve that? For C i need some more ideas.
    For A can we gather together all the cards that use text in the middle attacking, blocking,
    tapped, etc and figure out how we will display those?"

## Decision 51 — Gate 7, Canvas 12 v3 answers

**Owner, by prompt, 2026-12-11 (Canvas 12 v3).**
- **Naming, scheme A "Sigils":** the little pictures are sigils: ability sigils (flying, deathtouch),
  state sigils (attacking, tapped, goaded), player sigils (monarch, can't lose). Counters stay
  counters; the gold gem and magenta corners for picks are **aim marks**, not sigils; attachment tabs
  stay tabs. A target (a spell's choice) and attacking (a creature's combat state) have different
  names and looks.
- **D8a, one system for words on cards:** attacking (orange sword), blocking (blue shield) and tapped
  (grey turned arrow, plus today's lean and darkening) become state sigils where the word was, side by
  side when two apply; every other state (goaded, detained, exerted, doesn't untap, monstrous,
  renowned, suspected, saddled, sector, sprocket) is a sigil in the left column; phased out, face
  down, the zZz, ×N piles and land mana stay as they are; TARGET and CHOSEN become gold gems; no word
  is ever written across a card's picture again.
- **D8b A, a blue clasp:** blockers keep lining up with the attacker they block; a small blue clasp
  in the gap ties each pair, forked for two blockers on one attacker; damage splits use the orange
  damage gems. The numbered shields and the attacker's shield-and-swords sign go.
- **D8c, sigil only:** the owner asked "if you take control of something should the card move from
  their side to your and then back to their side when they get it back?" — it already does (it crosses
  to its controller's side and back, spec 0109). While borrowed it wears a crimson "borrowed" state
  sigil whose note says "Owned by Pat. Yours until end of turn (Act of Treason)"; the owner's row
  closes the gap as today (no ghost).

## Decision 52 — Gate 7 approved

**Owner, by prompt, 2026-12-11:** "Approve Gate 7". The owner first asked "so did we replace all words
in the middle of a card with a sigil?" — yes: ATTACKING, BLOCKING and TAPPED become state sigils;
TARGET and CHOSEN become gold gems; sector and sprocket words become left-column sigils; the zZz,
×N, land mana, phased out and face down keep their looks. Standard 6 is binding. The owner's
direction: build everything approved (Standards 4-6) and ship it in one release.

## Decision 53 — A "you may" trigger with a target: keep the rules' order

**Owner, by prompt, 2026-12-11 (Canvas 13):** "A: keep the rules' order". For a "you may" trigger that
needs a target, you pick the target when the trigger goes on the stack, with no "no" at that step
(603.3d); the one "no" is asked when it resolves, named for the effect ("Deal 1 damage" / "Don't
deal 1 damage", 603.5). This is today's flow; spec 0175 removed the duplicate "no" buttons. Canvas
10's "No thanks" at the target step is superseded.

## Decision 54 — The two blocked clicks items: plan both

**Owner, by prompt, 2026-12-11:** "Both, incl. engine change". Spec 0176 found two Standard 4 items
that need more than the page: (1) Cancel at a spell's mode step ("Choose one" for Abrade), where the
rules engine has already begun casting and has no clean way back; (2) taking back one land tapped for
mana mid-payment (Cancel already untaps everything). Both are planned: the one-land take-back as its
own spec in this release; the mode-step Cancel needs an engine change, researched first and shown to
the owner (exactly what it touches) for a separate OK before any Forge patch (AGENTS Forge
boundaries).

## Decision 55 — Cancel at a spell's mode step: no engine change

**Owner, by prompt, 2026-12-11:** "A: no engine change". Research (`local/notes/phase-12/mode-cancel-
research.md`) found Forge asks a spell's mode before the card moves or anything is paid. A Cancel at
the first "Choose one" of a spell cast from priority is built in the worker, which stops the cast
before Forge goes further and uses Forge's own clean-up; no Forge patch. Modal triggers, modes an
opponent chooses, spells cast by an effect, "choose up to" spells (Pass = zero modes) and later
picks of "one or more" stay as today. A Mechanics Lab scenario guards Forge's step order on every
Forge update.

## Decision 56 — Release review of 1.97.0: three looks kept, the block clasp reworked

**Owner, by prompt, 2026-12-11**, after 1.97.0 was released and the four looks were shown
(`local/notes/phase-12/release-review/`): "I approve of all of these except for 1 clasp i dont like
how it looks at all. we need to rework this". Kept as built: the close-up shows a given ability or a
pairing both in its own section and in "Sigils on this card" (spec 0187); the stack plaque's three
lines (spec 0181b); the close-up's "Damage (removed at cleanup)" line in orange (spec 0187). The blue
block clasp (Decision 51 D8b, spec 0186) is to be reworked: research and a canvas (Canvas 14) first,
then the owner's pick, then a spec. Blockers keep lining up with their attacker and their blue rims
until then.

**Owner, by prompt, 2026-12-11 (Canvas 14):** "A: blue tether". The clasp is replaced by a short blue
line from the foot of each blocker down to its attacker, the lines meeting at a small blue shield in
the gap just above the attacker. It works the same for one, two or three blockers; the blue and
orange rims, the centre sigils, the line-up and the point-to-brighten stay. Built as spec 0188.

**Owner, by prompt, 2026-12-11 (after the 0188 shots):** a wider gap during blocks -- while blocks
are set, each fight's blockers and its attacker glide apart to about a 28 px gap so the tether's curves
and shield show as on Canvas 14 A, and glide back after combat (spec 0188).

## Decision 57 — The ring while the other player chooses: magenta, none on their stack card

**Owner, by prompt, 2026-12-11 (Canvas 15, "A: magenta, none on stack")**, after a 1.98.0 screenshot
showed a gold ring just outside the magenta outline of RudeLeft's March from the Black Gate trigger
while RudeLeft chose. Decision 39's ring on the waiting player's screen is drawn in magenta (their
colour; gold means "you can click this"), and not at all when the card is their stack card, which
already wears its magenta outline. **Owner, 2026-12-11, second 1.98.0 screenshot:** their floating
casting card had a still frame behind it ("another card behind it that isnt floating"); that was the
same ring, drawn at the casting card's fixed spot. No ring on a card they are casting either. Built as
spec 0189.

## Decision 58 — No "yours trigger" / "RudeLeft's trigger" line on a stack card

**Owner, 2026-12-11, from a 1.98.0 screenshot of Shire Shirriff's trigger:** "Can we remove the yours
trigger and the magenta one for the other player". The line under a stack card's name that only says
whose it is and its kind ("yours trigger", "RudeLeft's trigger") is removed: the card's gold or
magenta outline and the plaque ("Next: your trigger") already say it. A line that says what the item
aims at ("→ Raging Goblin") stays, as Decision 46 E3 A. Built with spec 0189.

## Decision 59 — The words when a clicked card can't do anything

**Owner, by prompt, 2026-12-11 (Canvas 16, "A: say why on their move")**, after a 1.98.0 screenshot of
"Nothing to do with this card right now" by an Orc Army token clicked on the other player's turn ("it
doesnt sound right"). When the game gives no reason of its own: while the other player has the move,
the note reads "Wait for your turn to act"; on the viewer's own move, "This card can't do anything
right now". A reason the game gives (Decision 40) still shows instead. Built with spec 0189.

## Decision 60 — Attack the player: the life shield glows in its own shape and breathes

**Owner, by prompt, 2026-12-11 (Canvas 17, "lets do a mix of A and B. The pulse speed of a and the
breathing of b")**, after a 1.98.0 screenshot of the square gold box round the other player's life
shield while choosing what attackers attack. The square box goes. The choosable life shield gets a
gold glow that follows the shield's own outline, about twice as bright at its peak as today, at A's
pace (1.8 s a breath), and the shield swells about 8% and back with each breath (B). With reduced
motion: a still, bright glow. Cards that breathe gold are unchanged. Built with spec 0189.

## Decision 61 — No dotted thread from a stack card to its source; the source lights in its owner's colour

**Owner, 2026-12-11, from two 1.98.0 screenshots of Eastfarthing Farmer's trigger:** "get rid of the
gray dotted line that points the stack card to the one on the battlefield. Right now if you hover over
the stack card it highlights the card it came from which i think is enough ... have the opponents card
on that stack that's magenta highlight that card on the battlefield as magenta as well instead of
gold". Checked first: the thread is only ever drawn to a card on the battlefield (spec 0028/0066), and
pointing at the stack card already lights the exact source, so two copies of one card stay
distinguishable; no rule depends on it. The thread (specs 0028, 0066, 0181c) is removed. Pointing at a
stack card lights its source in the item's owner's colour: gold for yours, magenta for theirs. Aiming
arrows are unchanged. Built with spec 0189.

## Decision 62 — No beam from a stack card to its target; a pointer above the target instead

**Owner, 2026-12-11, from two 1.98.0 screenshots of Eastfarthing Farmer's trigger aimed at Meriadoc
Brandybuck:** "do the same thing for showing what the stack card is targeting. Remove the beam to the
target card ... the status text below already says what its targeting". **By prompt (Canvas 18): "D:
pointer above"** and **"Always, front card"**. The aiming beam from a stack card to its targets
(spec 0069's look) is removed. The target wears a small glowing arrow bobbing just above it, with a
thin outline round it, in the item's owner's colour (gold yours, magenta theirs); today's corners and
small ring go. The front stack card's targets always wear it; pointing at a lower stack card shows
that one's targets instead. A player target wears it above their life shield; a stack-card target
above that stack card. While choosing targets for your own spell, the cards you have chosen wear the
same pointer. With reduced motion the arrow does not bob. Built as spec 0190.

## Decision 63 — The report window: wider, reading-size words, cards centred, no corner picture, no ×

**Owner, 2026-12-11, from a 1.98.0 screenshot of the report column (Test Account's Many Partings);
by prompt (Canvas 19): "I agree with option B. Also can we get rid of the X's. the close button allows
you to close these we dont need two ways".** The report column (spec 0172, Decision 30) is 440 px wide
at 1920 x 1080 (was 340), scaling as before. Its sentences use the 16 px reading text in the windows'
text font, like the stack plaque and the other windows (were 14 px bold card font). The small card
picture at the right of a folded line goes. The cards in a report are centred in the window. Each
report's × goes; CLOSE closes the column, as today. Built as spec 0191. **Owner, by prompt, 2026-12-11,
after 0191's screenshot:** at 440 px the column covers the left half of the other player's first land at
1920 x 1080 (340 px covered nothing); "Keep 440 px".

## Decision 64 — The other player's colour is dark red; "something you lose" becomes dark violet

**Owner, 2026-12-11, Canvas 21 and v2:** "i really want the opponent color to be dark read. what color
can we make lose to avoid confusion", then **by prompt, v2: "I like option A. lets darken the purple a
little more".** Everything that is the other player's (their stack card's edge, their aim and target
pointer, the ring while they choose, their source lit on the table, their name in words) changes from
magenta to dark red, with a lighter red for words on dark windows so they stay readable. "Something
you lose" (Standard 2: a card picked to sacrifice or discard, the Discard button, an empty library, the
lose-group sigil rims) changes from crimson to a dark violet, a little darker than Canvas 21 v2's A.
Orange (attack, damage), blue (block), gold (can click), green (gains) and ice (protection) are
unchanged; the life shield keeps its own red picture. Built as spec 0192.

## Decision 65 — The sigils in the owner's tile style: no ring, group-colour rims, new hexproof and ward

**Owner, 2026-12-11:** "Can we improve the sigils with designs like these?" (nine reference tiles: a
cut-corner slate tile, a bevelled metal rim with a rim light, an ivory emblem). **By prompt, Canvas 20:**
"build these without the circle in the middle so the icon that matters is bigger"; frame **"Group
colours"**; hexproof and ward **"recreate it so its different"**. **By prompt, Canvas 20 v2:** "Pair 1"
and "Build it". Every sigil becomes a cut-corner tile with a silver metal frame whose rim light is its
group's colour (ice protection, orange attack and combat, Decision 64's violet for can't / must, bone the
rest; the blocking sigil stays blue), with a raised ivory emblem and no ring, on cards (simplified, no
texture) and in the close-up and key (full). A protection-from-a-colour sigil is the ivory shield with
that colour's mana symbol. Hexproof is a hexagon with a crossed-out aim mark (H1); ward is a dome
barrier with a coin (W1). Supersedes the sigil look of Decision 50 (the groups and meanings stay). Built
as spec 0193.

## Decision 66 — Gate 9 scope: all 389 behaviour groups checked, a catalog drawn by the game, the pointer overlap kept

**Owner, by prompt, 2026-12-12, after the Gate 9 audit:** "All 389 groups" (every behaviour group in
`register/behaviour-groups.json` is checked by machine and one card from each is seen on screen, with a
screenshot, before the Gate 10 play-through); "Build it from the game itself" (the component reference
is a dev page that draws every on-screen piece with the real code, its layout canvassed first as Canvas
22); and, for the stack-pile pointer that can sit on the strip text of the card behind (spec 0190, As
built / open), "Leave it".

## Decision 67 — How the 389 groups are checked: a test-only battlefield deal, replay shots for no-choice groups

**Owner, by prompt, 2026-12-13:** "Yes, test-only" -- test games may put chosen cards onto the
battlefield before turn 1, behind the same switch as today's test deals (`--lab-deal`,
`PROXIC_TEST_DEALS`); real games cannot use it and Forge's own files are not changed. "Yes, for no-choice
ones" -- a group with no question, target, cost or click may be seen on screen through a recorded Lab
board replayed into the real game page, labelled "replay"; every other group gets a live real-click
game. Plan: `local/notes/phase-12/gate-9/GROUP_VERIFICATION_PLAN.md`.

## Decision 68 — The component catalog: one long page, a standard box per entry, the matrix in a doc

**Owner, by prompt, 2026-12-13, Canvas 22:** "Yes, as recommended". The catalog is a dev page in the game
(`/dev/catalog`, beside `/dev/board` and `/dev/bench`) drawing every on-screen piece with the game's own
components: one long page with the ten families' index pinned on the left (A); a top bar switching size
(1920 / 2560 / 3840), seat (yours / theirs) and reduced motion; each entry shows the live piece, its
states, what governs it (standard, Decisions, spec) and the file that draws it, with a small "meets its
standard" box (C) read from the matrix, never typed into the page. The family-level compliance matrix
lives in a doc (`docs/phase-12/register/compliance-matrix.json`, CI-checked, with a generated `.md`).

## Decision 69 — Five more card statuses: four sigils and a helm for a battle's protector

**Owner, by prompt, 2026-12-13, Canvas 23:** "All four as sigils" -- Case solved (a case-file folder with
a tick), Exhaust used and Power-up used (one shared empty-battery sigil, one per card; the close-up and
note name which ability), and Harnessed (an infinity sign with an over-under crossing) are bone-rimmed
sigils in the card's left column in the 0193 tile style, with a line in the close-up; and for a battle's
protector **"A: a helm sigil"** (a knight's helm with a T-shaped slit, its note naming the protector).
Resolves the Gate 7 / Standard 6 item 8 contradiction for these five. Built as spec 0197.

## Decision 70 — "Is choosing" on the stack plaque while someone answers mid-spell

**Owner, by prompt, 2026-12-14, Canvas 24:** "A: \"is choosing\"". While a spell or ability is resolving
and a player is answering its question (scry, discard, search...), the stack plaque's second line reads
"You are choosing" / "<name> is choosing", the same words as the side panel, instead of naming whoever
passed priority last ("<name> may respond", Gate 9 defect G9-B3-D01).

## Decision 71 — Pain's Reward's starting bid can't be passed

**Owner, by prompt, 2026-12-14, Canvas 26:** "I'm fine with this release", asking whether it follows the
rules. It does: the card says "You start the bidding with a bid of any number", so the caster must open
(0 is allowed); only topping the bid is optional. The starting-bid question has no Pass while the spell
resolves, reads "Your starting bid", opens at 0 and confirms "Bid N life" (Canvas 26 section A). Fixes
Gate 9 defect G9-B2-D03 (passing ended the game). Released with specs 0199 and 0200.

## Decision 72 — Propaganda-style taxes name their source; the coins go with the creature

**Owner, by prompt, 2026-12-14, Canvas 25 v1 "I'm fine with option A" (asking where the pay box sits), then
Canvas 25 v2 "A: under the Bears".** An attack or block tax (Propaganda, Ghostly Prison, War Cadence) is no
longer drawn as the creature's own ability: no ABILITY stack card. The window comes from the tax's source,
with that permanent's small picture in its corner (the window standard, spec 0042) and the source lit in
its controller's colour (Decision 61). The window has the from-line PROPAGANDA, the title "Pay {2} for
Grizzly Bears to attack" ("to block" for a block tax), the line "Propaganda: pay it, or pass and Grizzly
Bears doesn't attack.", and the escape "Don't attack with Grizzly Bears / Nothing is spent." The "still to
pay" coins sit at the foot of the creature being paid for (spec 0066: coins go with their card). Fixes Gate 9
defect B4-D3.

## Decision 73 — Paying "unless", the extra-cost dial and clash say what they are

**Owner, by prompt, 2026-12-14, Canvases 27, 28 and 29, section A of each (v1): "Approve v1 A".** These
windows have no corner picture: the asking card is a spell on the stack or being cast, and the window points
at it (spec 0042).
- **Paying for an opponent's "unless you pay" (Canvas 27):** "Pay {2} for Giant Growth?", the asking spell's
  sentence, and "Don't pay / Giant Growth is countered." (G9-B2-D06).
- **An optional extra cost paid N times (Canvas 28):** "Pay the extra cost how many times?". The dial opens
  at 0 ("Cast Taste of Paradise" / "Pay it twice"). Real X spells keep "Choose X" (G9-B2-D01).
- **Clash (Canvas 29):** "Clash: top or bottom?" with "both players saw these cards" on both seats
  (G9-B2-D05).

## Decision 74 — Trigger text shows only the card's own words

**Owner, by prompt, 2026-12-15, Canvas 30 section A: "A: card's words only".** A trigger's text on the stack
and in its windows is the card's own words. The engine's bracketed note after it ("[Number Attackers:
[Raffine, Scheming Seer, Grizzly Bears]]", about 260 cards, mostly attack triggers) is never shown; the
page's own cut is replaced by the server sending the words without it, and the word check gains a rule for
a "[Label: value]" note so it can't come back. No keyword lines of our own (option B) and no "what set it
off" line (option C). Found while checking Extort (Gate 9).

## Decision 75 — A specialized card has its own picture

**Owner, by prompt, 2026-12-15, Canvas 31 section c31-pic, option A: "Deck Builder sends them".** The Deck
Builder sends the pictures of a Specialize card's five specialized faces with the deck (Skanos, Dragon
Vassal -> Skanos, White Dragon Vassal and the other four), so the new card shows its own picture. Needs a
Deck Builder release; decks sent before it are sent again. Never the old card's picture (option B).

## Decision 76 — The other player sees a standard report when a card specializes or flips

**Owner, by prompt, 2026-12-15, Canvas 31 section c31-window, option A: "standard report".** When a card
specializes, the other player gets the standard report window: "Skanos, Dragon Vassal specialized into
Skanos, White Dragon Vassal.", the new card and the chosen colour's plate, with no "-> battlefield" tag
(nothing moved). The same fix covers flip cards (Bushi Tenderfoot -> Kenzo the Hardhearted) and an effect
turning a face-down card face up, which showed the same "Revealed by ... -> battlefield" window. The player
who did it gets no window (owner rule 2026-11-15). The no-picture tile's words no longer spill over its
caption.

## Decision 77 — A specialized card wears no chosen-colour mark

**Owner, by prompt, 2026-12-15, Canvas 31 section c31-sigil, option B: "no mark".** The specialized card's
name, picture and cost already say its colour, and nothing in the game uses the choice later, so no
"Chosen: white" sigil is added. The engine clears the choice when the card specializes; nothing to show.

## Decision 78 — The take-backs stay, recorded as exceptions with the patches

**Owner, by prompt, 2026-12-15: "Keep both, make sure we file this under "patches" so if I ask in the
future what we have patches it will be included".** Cancel during a cast (including at "Choose one", spec
0180) and taking back a land just tapped for mana (spec 0183) are kept. They go beyond CR 734.1, which
undoes only illegal actions; both end exactly as a legal take-back would. Recorded as RD-003 (accepted) in
`docs/phase-12/register/RULES_DISCREPANCIES.md` and listed in `forge_patches/README.md` under "Proxic's rule
exceptions", so any answer about what we patch includes them.

## Decision 79 — The attack-tax refund: prove it, then decide

**Owner, by prompt, 2026-12-15: "Prove it, then decide".** RD-001 (the engine charges Propaganda-style taxes
one creature at a time and keeps what was paid if the attack starts over) was found by reading the code.
A Lab game reproduces the restart case first; if the tax really is kept, a Forge patch proposal goes to the
owner (VEND-002). No page or worker workaround.

## Decision 80 — AGENTS rules for Standards 5 and 6 and for rules fidelity

**Owner, by prompt, 2026-12-15: "Add all three".** AGENTS.md gains the drafted rules for Standard 5 (casting
and the stack), Standard 6 (card information: sigils) and Magic rules fidelity (the Comprehensive Rules are
the yardstick; each change names the rules it touches; any difference is recorded and brought to the
owner), each with its gate (draft in the Gate 9 notes: the existing spec tests plus `ci/check-sigils.mjs`, a
stack-fade scan and `scripts/check-rules-fidelity.py`).

## Decision 81 — The 17 costs the game couldn't pay are supported, with a safety net

**Owner, by prompt, 2026-12-15, Canvas 32 v2 section C: "make all 17 work + A".** The 17 cards whose cost
ended the game with no winner (Arc-Slogger and six more exiling from the top of a library, Night Soil,
Spinning Darkness, Fabrication Foundry, The Capitoline Triad, Baron Helmut Zemo, Eye of Ojer Taq,
Nethergoyf's escape, Transmutation Font, Sphinx of the Chimes, Jotun Grunt's upkeep) each get the question
the game already knows how to ask, with a Lab game per cost. Safety net A stays as the backstop: a player's
own spell or ability with a cost Proxic can't pay yet is taken back with the report "Proxic can't do this
yet: ... Nothing happened, and your {R} is back." instead of ending the game. A cost the game itself asks
for keeps failing loudly (not paying there has consequences).

## Decision 82 — Patch the engine so a declined attack or block tax refunds what was paid

**Owner, by prompt, 2026-12-15: "Patch the engine".** RD-001 is reproduced (spec 0208's Lab game: Propaganda,
two attackers, the first tax paid, the second declined, the declaration restarts and the {2} stays spent).
A Forge patch (the second, after 0001) is written under VEND-002: the patch file in `forge_patches/`, the
owner decision recorded there, the exact upstream commit, why it cannot be done outside Forge, and a Lab
regression test that fails without it. The block half (`payRequiredBlockCosts`) is covered the same way if it
reproduces. Proposal: `local/notes/phase-12/gate-9/rd-001-proposal.md`. Ships after 1.103.0.

## Decision 83 — The engine's mode-before-stack order is accepted by name

**Owner, by prompt, 2026-12-15: "Accept it, recorded".** RD-002 (Forge asks a modal spell's mode before moving
it to the stack; CR 601.2a-b moves it first) changes no result. Accepted with no change, and listed with the
patches in `forge_patches/README.md` under "Proxic's rule exceptions".

## Decision 84 — Creatures and artifacts tapped to help pay show no number

**Owner, by prompt, 2026-12-15, Canvas 33 option B: "tap sign, no number".** A creature or artifact tapped to
help pay a cost's mana (Convoke, Improvise, Waterbend) looks exactly like a land paying mana: the tap sign and
no numbered pick gem. The order of tapping means nothing and the cost still to pay shows progress. The Done
button stays. The numbered gem (Decision 36) stays only where order or count matters: targets, sacrifice and
discard picks, attackers and blockers being chosen, ordering windows, damage. In 1.103.0 with spec 0210.

## Decision 85 — One tap mark, top-left, never over another mark

**Owner, by prompt, 2026-12-15, Canvas 34 option A: "Option A works but let's make sure it doesn't cover other
sigils or icons."** Every tapped card wears one tap mark, the grey tapped-state sigil (Decision 51 D8a), in its
top-left corner, however it was tapped. The middle tap sign and the gold TAP pay badge (Decision 54) go. While
paying, the card's gold edge says it is in the payment, and clicking it takes it back as before. The numbered
pick gem stays only where order or count matters. The tap mark never covers another sigil, gem, counter, badge,
mana symbol or the name strip; where the corner is shared (a tapped card that is also picked) it sits beside
the gem, to its right. Spec 0211.

## Decision 86 — Layout fixes from the Gate 9 closure shots (Canvas 35)

**Owner, by prompt, 2026-12-15, Canvas 35.**
- **F-A, option A:** the stack's "Next: ... / ... may respond" plaque moves to the left of the stack's foot,
  level with the bottom stack card, so it never covers the player's own bottom-right permanent.
- **F-B, option A:** the target pointer sits inside its target, just under the name, within its outline, so it
  never covers the card in the row above.
- **F-C, kept as it is:** "It can stay the way it is. It should only be open long enough for the player to read
  it then close it." A report window may cover the other player's land row while it is open; Peek (or holding
  Space) shows the table under it, and Close or the next turn ends it.
- **F-D, option A:** windows, plaques, words and the corner buttons grow with the screen by screen height / 1080,
  as the board and side rail already do; 3840x2160 at 100% looks like 1920x1080 twice as big.

## Decision 87 — Six states get a mark (Canvas 36 Q4-Q5)

**Owner, by prompt, 2026-12-16: "All six, as drawn".** States that happen in real games but did not show:
- **Must block** (Hunt Down; BG-159): a "must block" state sigil on the creature (Standard 6 item 2).
- **Perpetual** (Davriel's Withering, 265 cards; BG-148): a "perpetual" sigil on a card changed for the rest of
  the game, the change named in its close-up.
- **Lasting text change** (Mind Bend; BG-278): a "Changed ... for the rest of the game" line in the close-up.
- **Speed** (BG-169): a gauge sigil on the player plate with the number.
- **Extra land plays and no maximum hand size** (BG-213): two plate sigils.
- **A skipped step** (Eon Hub; BG-242): the step struck through on the turn bar, marked "Skipped".
Spec 0213. Canvas 36 Q1-Q3 and Q6 went back to the owner with more information.

## Decision 88 — Cards Open Format can't reach (Canvas 36 Q1, Q2, Q6)

**Owner, by prompt, 2026-12-16**, after the counts were shown:
- **Wishes and companions (Q2, ~62 + 10 cards): "Sideboard later + report now".** Now: a card that reaches
  outside the game and finds nothing says so in the standard report window (e.g. "Burning Wish found nothing:
  this deck has no sideboard"). An optional sideboard goes on the ROADMAP as its own feature after Phase 12, with
  its own canvas. Groups BG-343, 355, 356, 357 are ruled by this.
- **Planes, schemes, ante, draft-only parts and Conspiracy (Q1 and the rest of Q2): "Record; Planechase on
  ROADMAP".** Recorded as can't happen in Open Format (173 planes/phenomena, 102 schemes, 9 ante cards, 63
  draft-only parts, 25 Conspiracy cards); Planechase goes on the ROADMAP as a possible later mode. Groups BG-206,
  281, 289, 308, 311, 312, 314, 367, 316, 344, 361, 299, 319, 341 are ruled by this; BG-179 (commander) waits for
  Commander on the ROADMAP.
- **Stickers (Q3):** unchanged; ROADMAP's Phase 12 sticker row and Decision 2 stand.
- **Q6: "B: own screenshot each".** Tokens (BG-018), printing variants (BG-029), before-the-game keywords
  (BG-264) and script plumbing (BG-184) each get a real-game screenshot of their own before Gate 9 closes.

## Decision 89 — The optional sideboard is built inside Phase 12

**Owner, by prompt, 2026-12-16: "Inside Phase 12".** The optional sideboard (Decision 88) moves from "after
Phase 12" into Phase 12, before Gate 10: a canvas first, the owner's pick, then the build in Arena, with a brief
for the Deck Builder session (Arena never writes to Proxic_Deck_Builder, ISO-002). It makes the ~62 cards that
reach outside the game and the 10 companions work. Planechase and Commander stay unscheduled on the ROADMAP
("Leave unscheduled").

## Decision 90 — The optional sideboard's rules and screens (Canvas 37)

**Owner, by prompt, 2026-12-16.**
- **Rules, "the official set":** R1 up to 15 cards; R2 at most four copies of a card across deck and sideboard
  together; R3 a companion counts as one of the 15; R4 the sideboard is hidden from the other player (only what a
  card reveals is shown); R5 no swapping between games (Arena plays single games); R6 a wish shows only the cards it
  can take.
- **S1 A:** a wish asks in today's choosing window (the library-search window), showing only the sideboard cards
  it can take.
- **S2 B:** a chosen companion waits as a small face-up card beside its player's plate, seen by both; clicking it
  pays {3} to put it into the hand. At game start: "Lurrus can be your companion" (Use Lurrus / Not this game);
  the other player gets a report.
- **S3 A:** a Sideboard count tile on the player's own plate only.
- **S4 B, and the owner's follow-up "Leave them out":** a sideboard is sent only when something in the deck can
  use it (a card that reaches outside the game, a companion, or a card that puts cards into the sideboard). When
  nothing can, it is not sent (no cards, no pictures) and the send says "Sideboard left out: nothing in this deck
  uses it." Decision 88's "found nothing" report still fires for decks without a sideboard.
- Supersedes the owner's 2026-10-15 "Sideboards are not allowed" (AGENTS FMT-002, OPEN_FORMAT.md 4.2), to be
  amended rule-and-gate with the build. The Deck Builder's half goes to its own session as a brief
  (`local/notes/phase-12/deck-builder-brief-sideboard.md`); Arena never writes there.

## Decision 91 — Four small looks (Canvas 38)

**Owner, by prompt, 2026-12-17, all four as recommended.**
- **Q1, the six pending fades (spec 0209's list):** no card goes see-through. F1 a stack card with nothing flying
  it in slides in solid; F2 a stack card under its own flying copy switches at once; F3 a casting card not cast from
  the hand rises solid from its graveyard or exile tile; F4 a card leaving the hand rises solid; F5 and F6 a spell
  that resolved before it was shown glides to its owner's graveyard. The PENDING list in `ci/check-stack-fades.mjs`
  empties.
- **Q2 A:** a nearly empty library (3 or fewer) gets a light violet edge and number, then today's full violet when
  empty; no gold (Decision 26: gold is "you can click this").
- **Q3 A:** the attack button is attack orange, the choose-blockers button block blue; no red (Decision 64: dark
  red is "the other player's").
- **Q4 A:** the "seen" eye sits on the cut-corner mark tile like every other card mark, no ring (Decision 65).
Spec 0216.

## Decision 92 — Unfinity's stickers (Canvas 39)

**Owner, by prompt, 2026-12-17.** Closes Decision 2's sticker windows (BG-309, BG-270).
- **Q1 A:** the sticker window shows your three sheets as on paper; usable stickers glow, used ones say "used", too
  dear or the wrong kind are dimmed with the reason when pointed at; "Don't put a sticker" only when the card says
  "may".
- **Q2 A:** where a name word goes (names with no blank only): the finished names as buttons.
- **Q3 A:** which card of a mutated pile keeps its stickers: today's choosing window.
- **Q4 C (not the recommended A):** the sheets show only inside the sticker window; no Stickers row on the plates.
  Tickets stay the plate's ticket badge (spec 0086).
- **Q5 A:** a stickered card shows the name word as a small sticker on its name bar and one sticker sigil with the
  count (Standard 6); the close-up gets a Stickers section, the printed name, and size and ability lines naming the
  sticker as their source.
- **Q6 A:** the other player gets a report for every sticker put on, art stickers included.
- **Q7 A:** the player selects nothing. A deck with a sticker card gets 10 of the set's 48 sheets from Arena at
  random, and the game deals 3 of them at random, as CR 123.2a does in paper (the owner asked whether this follows
  the rules and takes a choice away; answered: the random three is the rule, the only paper choice is which ten
  sheets to bring, and the owner chose Arena picking). Sheets are not cards: not in the deck, not in the sideboard.
  The deck check no longer refuses sticker cards; no Deck Builder work.
Spec 0218.

## Decision 93 — The cards Gate 9 did not check (test dice, ante)

**Owner, by prompt, 2026-12-17**, after asking "can we make any of the 18 cards work?".
- **Test dice (recommended):** the two open groups, BG-205 (Goblin Slingshot, Contraptions) and BG-291
  (Pick-a-Beeble, Claim the Prize), already play in real games; only the Lab cannot force the random Contraption
  or the die roll. Build a test-only way for the Lab to fix die rolls and random picks, so both get a real check.
  Games themselves do not change. Spec 0219.
- **Ante: on the ROADMAP**, not in Phase 12. The ante groups (BG-316, BG-344, BG-361, BG-299 Darkpact) stay
  excluded-unreachable until it is scoped.
- Unchanged: Planechase and Archenemy stay unscheduled (Decision 89); Aether Searcher's hand-to-hand needs a draft
  and the Commander pair needs Commander (both outside Open Format).
- BG-183 (dash and blitz hourglass) was fixed by spec 0205 in 1.102.0; its Gate 9 entry is re-verified.

## Decision 94 — Archenemy, Conspiracy and Draft noted

**Owner, by prompt, 2026-12-17:** "Make note of archenemy and draft/conspiracy. I don't know if we will ever
add them but if I ask which cards we don't cover I don't want you to forget. Put it in documentation."
- ROADMAP gets three rows marked **Noted (not planned)**: Archenemy (about 102 scheme cards), Conspiracy cards in
  a normal game (about 25), and a Draft mode (would wake about 63 "as you draft" bonuses on cards that otherwise play).
- `docs/architecture/RULES_COVERAGE.md` gains "Cards Arena does not cover": every uncovered card family with its
  count, reason and ROADMAP row, so the question has one written answer.
- Nothing is built; the Gate 9 groups for these stay excluded-unreachable.

## Decision 95 — The last Gate 2 findings (Canvas 40)

**Owner, by prompt, 2026-12-17.** The findings-closure re-check (`local/notes/phase-12/gate-9/findings-round-research.md`):
of the 28 rows still Open, Deferred or Partly fixed, F-SCR-11 is fixed (spec 0183 fix b) and F-SCR-09 does not
reproduce; one new leftover (N-1, "The line above says why") joins section 5.
- **S1 A:** a protection or hexproof sigil holds what it names (a colour's symbol inside; a claw for creatures, a
  gear for artifacts, a star for everything), extending the colour rule.
- **S2 A:** several regeneration shields show one sigil with the count, like prevent and sprocket.
- **S3:** dungeons completed get a map sigil with the count on the plate and a note naming them (A); mulligans stay
  shown before turn one only (A).
- **S4 A:** a card or token with no picture shows its name, type and rules text, with mana symbols, in the
  picture's place; cards with pictures do not change. (Closes Canvas 12 sub-question 5b.)
- **S5 A:** every word leftover in the canvas table is reworded, and "the line above" joins the word check.
- **S6 A:** label titles become a question or a command ("Heads or tails?", "Keep this hand?").
- **S7 A (not the recommended B):** the later words work is done **now, inside Phase 12**: Mogg Flunkies' refusal
  explained, the play log, a card's own yes/no sentences, missed moves into the play log.
- **S8 B, plus:** tidy the look behind the scenes with nothing visible changing (the three mana looks and the
  painted tiles stay), **then a second analysis to make sure nothing was missed** (owner: "then do another analysis
  to make sure we got everything").
- **S9 A:** the seven behind-the-scenes problems are fixed in one small spec.

## Decision 96 — Gate 10 is skipped for now

**Owner, in chat, 2026-12-17:** "Gate 10 we will skip for now. I have a phase that deals with that."

- Gate 10 (the owner's play-through and acceptance) is not done inside Phase 12. The owner's own later phase
  covers the play-through.
- Phase 12's remaining work is the Canvas 41 questions (the second analysis's owner choices), building what
  they choose, the 1.108.0 release, the jump-check row, and Gate 9's close.
- Whether Phase 12 is then accepted and moved to `docs/history/` stays the owner's call when Gate 9 closes.

## Decision 97 — Phase 12 stays open; the jump check moves to the later phase

**Owner, by prompt, 2026-12-17.**

- **Phase 12 stays open** after Gate 9 closes ("Keep it open"): it closes only when the owner's later phase has
  done the play-through (Gate 10, Decision 96). Its papers stay in `docs/phase-12/` until then.
- **The jump-check hand check moves to that later phase** ("Move it to the later phase"), beside the play-through.
  The automatic jump tests keep running on every change (Decision 10).

## Decision 98 — The second analysis's owner choices (Canvas 41)

**Owner, by prompt, 2026-12-17.** Canvas 41 (`local/notes/phase-12/canvases/canvas-41-second-analysis/`), from the second
analysis Decision 95 S8 asked for (`local/notes/phase-12/second-analysis/REPORT.md`).

- **S1 A:** the four small speed fixes (parts drawn for every card only when they show something, and no redraws that
  change nothing), bringing redraws per board change back to about the 1.92.0 level with nothing visible changing
  (`local/notes/phase-12/gate-9/speed/closure/SPEED_main_vs_1.92.0.md`).
- **S2 A:** every spacing value in the battlefield sheets gets one shared name, with nothing visible changing and a gate,
  as spec 0223 did for shadows (closes L-15).
- **S3 A (not the recommended B):** the nine Gate 9 groups seen by replay although they have a target or cost (BG-119,
  120, 121, 123, 180, 182, 214, 274, 279) are reshot in live games.
- **S4 A:** the foretold, plotted and usable-from-there marks in the pile fan move from spec 0087's gold-rimmed square
  to the sigil tile every other card mark uses.
- **S5 A:** rules text on a card with no picture keeps its table size and ends in an ellipsis when cut; the close-up
  shows it all. Owner: "I'm good with option A. But I need to know how many cards cannot show an art image. If we
  properly setup deck builder this should never happen" -- the count is owed to the owner; the failed-picture fix
  waits for that answer.
- **S6 A:** the companion window asks "Use Lurrus of the Dream-Den as your companion?"
- **S7 B:** a card's question too long for a title gets a short title made from it ("Choose a permanent card") with
  the rest below; "Choose from these" only when no short title can be made.

## Decision 99 — The second deep dive's tidy-up (behind the scenes) and Canvas 42's subjects

**Owner, by prompt, 2026-12-17.** The owner asked for "another deep dive to check for other things we can standardize or
tidy up"; its findings are in `local/notes/phase-12/deep-dive-2/REPORT.md`.

- **Built, with nothing visible changing (proved before and after):**
  - one window shell for the about 12 hand-built windows, with the catalog-completeness test seeing every window and a
    check that each keeps Tab inside and respects Peek;
  - the test and check-run tidy: one shared bounded game driver for the e2e specs (no 11-minute hangs), one deck list
    instead of 56 CI steps, and fresh shard timings;
  - the sweep: dead code, doc drift after 1.108.0, one `cardOf`, and names for corner radii, opacity, font weights, line
    heights and border widths (with the spacing names, Decision 98 S2);
  - the code-written looks moved onto the shared names (proved by recording every animation's keyframes and options
    before and after) and one server error-reply helper with consistent wording.
- **Canvas 42, for the owner's pick:** one button look across the pages and the game; one hover note in place of the
  browser's tooltip; words and dates ("A, B and C", number words, one date style, the 12- or 24-hour clock).

## Decision 100 — Pictures for card halves, flipped cards, failed pictures and Roles

**Owner, by prompt, 2026-12-17.** The count the owner asked for under Decision 98 S5
(`local/notes/phase-12/second-analysis/no-picture-count.md`): every card a deck can hold has a picture; the gaps are
tokens with no printed picture, cards made from outside the deck, a card half or flipped face looked up by the wrong
name, and a picture that fails to load. Confirmed in a real game: Stomp and Ice go blank on the stack (no picture,
no words); a flipped Tok-Tok shows only words.

- **Whole card's picture (recommended):** a card half on the stack (adventures, split cards' halves, prepare) wears
  the whole card's picture, and a flipped Kamigawa card shows its own card turned upside down, as in paper Magic.
- **Words when a picture fails (recommended):** the server always sends a card's rules text, and the page shows it
  only when the picture does not load.
- **Roles in Deck Builder (recommended):** a brief to the Deck Builder session to send Scryfall's Role sheets as
  tokens (about 40 cards make Roles).

## Decision 101 — Canvas 42: hover notes, lists, dates and the clock (buttons and numbers still open)

**Owner, by prompt, 2026-12-17.** Canvas 42 (`local/notes/phase-12/canvases/canvas-42-buttons-notes-words/`).

- **S2 A:** the game's own note on all 28 controls that show the browser's grey tooltip today, and one for the
  companion card on the plate.
- **S3a:** lists read "A, B and C" everywhere.
- **S3b, open:** the owner asked for a better standard for numbers ("if something is talking about 10 lands shouldnt
  it use the number. We need to work that out and set a standard for digits"). Canvas 43 section 1 proposes it.
- **S3c and S3d:** dates read "Dec 17" and times "4:07 PM" everywhere, written by the game so every viewer sees the
  same.
- **S1, open:** the owner asked whether one button look everywhere (A) would break anything on the other pages.
  Canvas 43 section 2 answers it, measured on the real pages.

## Decision 102 — Canvas 43: digits in our own words; the game's button look everywhere

**Owner, by prompt, 2026-12-17.** Canvas 43 (`local/notes/phase-12/canvases/canvas-43-digits-page-buttons/`); settles
Decision 101's two open items (Canvas 42 S1 and S3b).

- **Numbers, S1 A:** every number in our own words is a digit (windows, notes, the play log, pages, server messages):
  "Draw 2 cards?", "Bob drew 7 cards", "2 more lands each turn". A card's own printed text stays as printed
  ("Draw two cards"). "a"/"an" stays for one thing; "once" and "twice" stay, "3 times" from three; "first" to
  "tenth" stay words, standings stay "1st", "2nd"; zero stays "no cards". The yes/no buttons (spec 0221) say
  "Draw 2 cards". Replaces the words-one-to-ten rule in `PLAYER_WORDS.md`; a check catches slips.
- **Buttons, S2 A (Canvas 42 S1 A):** the game's button look (its gold, 8 px corners, the white focus ring with its
  dark halo, the outlined second button, its letter spacing) on every page and in the game chat, whose five old
  slate buttons join the game's set. The pages keep their own two button sizes (40 px and 32 px). Measured on 22
  page views and 142 buttons: nothing wraps, clips or overlaps, and all 78 page tests pass. Reaches past the
  battlefield (Decision 2) by the owner's choice.

## Decision 103 — Fix the issues found for Gate 9 before it closes

**Owner, in chat, 2026-12-18:** "Fix all of the issue found for gate 9 provide a canvas if needed".

Said after the owner asked to close Gate 9, the closing check found 24 cards still on the "unknown" list (Decision 8
says it must be empty), and the third deep dive (`local/notes/phase-12/deep-dive-3/`) found suspected game bugs.

- **In scope:** the 24 unknown cards and any defect they show; the suspected game bugs (E-worker.md E1-E12 and E16,
  C-server.md C1 and C2, D-tests-docs.md D-26), each reproduced first; the game screen's defects (B-game.md 1-7 and
  what the rest of that review adds); and tests that can pass without proof (D-tests-docs.md D-18 to D-23), with the
  group recipes audited for steps that matched nothing.
- **Where a fix has more than one visible answer, the owner picks on Canvas 44 first.** Plain fixes need no canvas.
- **Not in scope here:** the tidy-up findings, the pages outside the game, and the rest of the server findings. They go
  to the owner as one ranked list.
- Gate 9 closes when these are fixed and proven and the unknown list is empty.

## Decision 104 — Pause the third deep dive; fix what it has found

**Owner, in chat, 2026-12-18:** "you can pause on the tidy up deep dive for now. Lets work on fixing what we have
found so far".

- **Paused:** the rest of the deep dive. Not covered yet: the game screen seen live (nine pending windows, the largest
  screens, Firefox and WebKit), a few rare page states, and the tests read line by line.
- **To fix:** the faults already found, the pages (A-pages.md) and the server (C-server.md) as well as Decision 103's.
  A fault is proven before it is fixed.
- **Still the owner's pick first, on a canvas:** anything with more than one visible answer, and anything that deletes
  stored data or changes what is kept.
- Tidying that changes nothing for players (duplicates, splitting big files) comes after the faults.
- Specs: 0236-0239 (Decision 103), 0240 (pages), 0241 (server).

## Decision 105 — Canvas 44: six of the nine Gate 9 choices

**Owner, by prompt, 2026-12-18** (Canvas 44, `local/notes/phase-12/canvases/canvas-44-gate-9-choices/`):

- **S1 A:** the Champion's Belt shares a line with the hand count (a cards picture and a number); "Dropped" or "Away"
  takes the place of the this-turn counts while the game is paused; long names shrink to fit.
- **S2 A:** Concede and Abandon ask in the normal game window beside the gear: Esc, Enter and the gold button keep playing.
- **S4 A:** faint small words get the smallest lift that passes 4.5 to 1.
- **S5 B:** the pile tabs take the game's button look with the open tab softly tinted. List choices, Stop, Switch sides
  and the card pop-up's Look closer and Close take the look Decision 102 already chose.
- **S6 A:** Rainbow Dash's coolness shows as "60% cool" in the player's status row, for both players.
- **S9 B:** with Opposition Agent: "Controls you while you search your library.", then what was found and where it went,
  until closed. Owner: "Option B is a great example of how to explain whats happening".

**Questioned, so asked again on Canvas 44 v2:** S3 (owner: "shouldnt pay 1 life and sacrifice be the same move?"), S7
("does it make more sense to say Playing for Pat", and why option A has no number counter) and S8 ("if the card is really
a 7/7 ... wouldnt it make sense to show the card as a 7/7").

## Decision 106 — Canvas 44 v2: fetch lands, votes and Zilortha

**Owner, by prompt, 2026-12-18** (Canvas 44 v2, `local/notes/phase-12/canvases/canvas-44-gate-9-choices/v2/`); spec 0243:

- **S3 C:** a cost is one move. Several parts with nothing to choose: one window naming them all ("Pay 1 life and
  sacrifice Polluted Delta?", **Pay both**; three parts or more, **Pay all**). Parts and one choice: one question that
  names the rest ("Pay 1 life and sacrifice which creature?"), and the pick pays everything. Two choices: one question
  each, and the last pays everything. Cancel at any point has paid nothing (CR 602.2b, 601.2h).
- **S7 A:** a vote's window says whose it is: "Your vote", or "Pat's vote" with "You choose how Pat votes." One extra
  vote is a yes or no ("Vote one more time?"); two or more show the counter.
- **S8 D:** while Zilortha is out, a creature of yours whose power and toughness differ shows its true size and the
  damage it takes: "7/3 7 to kill", then "4 to kill" after 3 damage. The card's details say "Dies at 7 damage (its power)".

## Decision 107 — Canvas 45: pages and small game choices

**Owner, by prompt, 2026-12-18** (Canvas 45, `local/notes/phase-12/canvases/canvas-45-page-choices/`). Pages are spec
0244, the game is spec 0245:

- **S1 A:** six buttons ask first: Sign out everywhere, Remove a computer, Make admin, Disable account, Remove email
  settings, and Close room when somebody else is in it. "No" comes first and says what you keep; "yes" comes last and
  says what it does, red when risky, gold when not. The game's Concede window keeps its Canvas 44 look.
- **S2 A:** all nine emails in the one look, dark words on the gold button, a darker bottom line.
- **S3:** every page matches the others: the error page and all three sign-in titles get today's look, and tabs are named
  page first. The Server check page (`/status`) is deleted; Admin must keep working. Admin is no option for a player: one
  who types its address lands in the Lobby, with no notice.
- **S4 A:** "game", never "match", and the whole list of small words; this changes "End this match for both players?" and
  "End the match" of Decision 105.
- **S5 A:** one line stays while an email change waits. **S6 A:** the chosen one is a softly gold button, with one keyboard
  ring, one drop-down arrow, brighter faint words and one title lettering. **S7 A:** the room's orange line keeps the
  margin.
- **S8, B changed:** no "+N" button. The mouse wheel rolls the name strips; the front card, the next to happen, stays.
  The owner sees real pictures before it is released.
- **S9 B:** a seen hand stays as it was seen, with a "Since then" line of what everybody saw.
- **S10:** "Choosing who goes first", the pile window's right player, and the "A-" names. Not the spoken damage.
- **Screen readers were never an owner requirement.** No new work for them. What exists stays until the owner has read a
  full analysis of it and decided.

## Decision 108 — the server choices of deep dive 3

**Owner, by prompt, 2026-12-18**; spec 0246. The first three delete stored data for good, and the owner said yes to each:

- **Game logs** go after 30 days, with the game's record. Results, the Hall and decks are never touched.
- **Links** (password reset, email change, invitation, computer code) that are used, cancelled or expired go 30 days
  after they ended. Accounts, linked computers, working links and Admin's record of who did what stay.
- **Half-finished uploads** and half-written pictures are cleaned out by a daily check.
- **Email addresses in the server's log** are hidden everywhere ("p***@example.com"); Admin > Sign-ins shows them whole.
- **The old username sign-in** is removed: the owner looked, and no account on the live server still needs an email.
- **No licence** file, label or mention of one for this project; the owner means to make it private. Rule VEND-006 goes.
  Other people's own notices in files of theirs that we carry (the Barlow font's text, Gradle's script) stay.
- **Spectators** are sent only what changed on the live server too, replacing spec 0117's choice.

## Decision 109 — screen reader words: tidy up once, add no more

**Owner, by prompt, 2026-12-18**, option A of `local/notes/phase-12/screen-reader-analysis/` (926 pieces: 132 useful to
players or reports, 295 used only by tests, 483 by nobody, 16 unsure); spec 0247, after specs 0243 to 0246 are merged:

- Add no new screen reader words, marks or announcements. A button with only a picture keeps its name: reports use it.
- Take out the 53 unused spoken words and the four hidden sentences the game keeps writing: the fight words (spec 0107
  hid them when the owner had asked for them to go), each player's summary, the status summary and "this turn".
- Everything else stays. PLAYER_WORDS.md and spec 0113's F-0113-D change to say so. A whole test run before release.
- **Added by the owner the same day:** spec 0247 also adds a CI check that fails when new screen reader pieces are added;
  a name for a picture-only button stays allowed. Its limit only goes down. The unused notes left over go along the way,
  when their file is being changed anyway, and in Phase 14's code review. No phase of its own.
- **Real tests (owner, the same day: "I want real tests not ones that rely on hidden words or sentence"):** a new test
  checks what a player sees, never a hidden word or sentence; spec 0247 writes this into AGENTS's TEST rules. Phase 14
  also removes the hidden words that only repeat the screen and are kept for tests alone (such as "Costs one generic and
  2 red"), and moves their tests to the visible screen. Plain button names ("Close") stay.

## Decision 110 — the long stack: all three ways to roll; the card being cast clear of the mark

**Owner, by prompt, 2026-12-19**, on pictures from a real game (`local/notes/phase-12/shots/0245/`); spec 0245:

- The name strips roll by the mouse wheel, by dragging them and by a click on the "8 more" mark: all three stay.
- While the stack is longer than fits, the card being cast and its window stand further left, so the mark never lies
  over the card (option C). It may cover more of the table; with a stack that fits, nothing moves.

## Decision 111 — release 1.111.0, and three small answers

**Owner, by prompt, 2026-12-19:**

- **Release 1.111.0** (specs 0236 to 0247), told first that the daily clean-up of Decision 108 starts with it and that what
  it deletes can't be brought back.
- **Lab replays (spec 0237's open question), A:** a Lab game that never reached its moment gets one more game, listed in
  the job summary; a crash or a wrong answer never does. Written into AGENTS TEST-013 item 4. Still to bring into line:
  16 Lab scripts play such a game up to three times themselves.
- **Three scripts nothing runs are deleted:** `phase5-acceptance.mjs` (it would have deleted every deck of the account it
  signed in with), `trace-excerpt.py` and `layout-preview.ts`.
- **The report window's facts take commas**, not middle dots ("Turn 5, your turn, combat"). Spec 0238's other leftovers
  need no answer: its curly apostrophes and "pick from this game" are gone already (spec 0244), and the browser's own
  tooltip is what the pages use.
- "Which applies first?" is not asked in a real game: the engine asks it only about cost reductions, which are settled
  without a question. Its words stay as they are.

## Decision 112 — Gate 9 is closed

**Owner, in chat, 2026-12-19:** "go ahead and close gate 9", then "keep processing and close out gate 9".

- **The evidence:** 400 behaviour groups: 385 checked by the machine and by eye, 15 settled by an owner decision, none
  open (`scripts/phase12/evidence.py --check --shots`).
- **What it found** (Decision 103) is fixed in specs 0236 to 0247, released in 1.111.0 on 2026-12-19 after a full green run.
  A handful of small leftovers go into spec 0248.
- **Phase 12 stays open** (Decision 97) for Gate 10, the owner's play-through, and the jump check by hand.

## Decision 113 — three housekeeping answers

**Owner, by prompt, 2026-12-19:**

- **Browsers.** By prompt: "No, keep it as a note", for a failure in Firefox or Safari's engine. Then in chat, the same
  evening: "The main browser function and testing rule should be confirmation chrome, Firefox, edge. The others are best
  effort." The later answer holds: a failure in Firefox stops a release, as one in Chrome or Edge does; Safari and
  the rest are best effort (AGENTS UI-007). It changes Phase 11 decision 9, which named Safari too.
- **Leftovers: "Yes, make the list".** The small things Gates 4 to 7 left unsaid are in ROADMAP, "Left over from Phase 12".
  None is approved by being there.
- **AGENTS's line of every approved spec: "Yes, shorten it".** It points to ROADMAP. Each entry was compared with ROADMAP, its
  spec and the decisions first: nothing was written only there.

## Decision 114 — four fixes to how a cast moves

**Owner, by prompt, 2026-12-19:** "Yes, build them now", to four faults seen while playing. Built in spec 0249.

- No small copy of a card goes to the graveyard when it is cast.
- On a cancel only the big card goes back to the hand.
- The box to pay, to choose a target or to choose a mode comes when the card is at its place.
- The mana orb leaves the land that was clicked and lands on the circle it pays.

## Decision 115 — one system for the player plate (Canvas 47)

**Owner, by prompt, 2026-12-19.** Spec 0250. Asked for after Canvas 46: "a bunch of separate ideas merged together".
- **D, large rows with a window for the rest:** every mark is a row on the plate; past 6 (5 while mana floats) the least
  urgent go behind "See all". The owner's own idea was a window; not everything in it, so poison 7 is never behind a click.
- **Rows as boxes:** picture, name and number share one box, the number in a shaded end ("make it easier to see which
  numbers align to which emblem").
- **The turn steps are a bar.**
- **A Stickers row** for a player with sheets, opening them to both players. Replaces Decision 92 Q4 C.
- **Replaces** the places, not the facts, of: the crown and initiative on the picture (0086), the poison ring (0077), the
  prevention badge (0125), the top-edge signs (Decisions 50, 87, 95), the Curse tab (0100), coolness in words
  (Decision 105 S6 A), and the three-line piles.

## Decision 116 — message boxes (Canvas 48)

**Owner, by prompt, 2026-12-19.** Spec 0251. From the owner's own list: "the margin on the right should be the same as the
margin on the left. and the cards need to be centered"; "I dont think that box is even needed".
- **Margins: yes, all of them.** Every window even on both sides, its cards centered, Peek bottom left, buttons bottom right.
- **The search box goes from every window of card pictures** (Phase 9's W-09 had promised it). It stays for long lists of
  words and for naming a card.
- **The three messages outside the standard take the green note:** the refusal, "can't do anything right now", and the
  wrong-click reason. Decisions 40 and 59 keep their words, places and times.

## Decision 117 — the player plate, complete (Canvas 49)

**Owner, by prompt, 2026-12-19.** Asked for with: "i want to cover everything the plate currently does/shows and analyze what
the plate doesn't show but should".
- **Every remaining piece is drawn and approved** in the new style (section 2). Built in spec 0250.
- **The Hall ring and the Belt leave the plate.** Pointing at the player's picture tells them: "this should cut down on visual
  clutter". The lobby, the chat and the Hall keep theirs. Spec 0250.
- **The hand count goes, for spectators too:** "everyone should be able to count the cards in the hand fans". Replaces spec
  0047's count on the plate. Spec 0250.
- **A skipped step shows the card that skipped it,** with "This card skipped it:" above its name. Spec 0250.
- **Ten new rows** ("Can't gain life" first, by chat; then "I agree with all of them"), **a fuller "this turn" list** and
  **"Extra combat next"**, the owner's pick over "One more combat this turn". Spec 0252.
- **Four plate pieces checked against the standards** (v4): the cards known on top, the damage gem on a player and the target
  arrow's colours meet them. **A split spell's number** beside the arrow takes the one light number bubble (Standard 2 item 6),
  on players and on cards: "Yes, the light bubble". It can be counters as well as damage, so it is not orange. A long name in
  a spectator's "whose turn" shrinks and is never cut (Standard 2 item 14). Spec 0250.

## Decision 118 — the light of a Curse on the new plate

**Owner, by prompt, 2026-12-19** (picture `local/notes/phase-12/curse-light/curse-light.png`): "A: Bring it back". When a Curse
lands on a player, the gold light runs once from its card to its row. Spec 0250 had replaced the tab it ran to and lost it.
Spec 0252.

## Decision 119 — the play-through fixes (Canvas 50)

**Owner, by prompt, 2026-12-20.** Spec 0253. From ten notes made while playing 1.112.0.
- **The side button: B, the name on its own line.** "Cancel", then the card's name in plain letters, whole; one shape for every
  button in that place.
- **The shield is blue** wherever it is on a button, the sword orange ("aren't they supposed to be blue?").
- **The other fixes: "Yes, build them all".** A list closes by its cross or a click outside, which does nothing else; a creature
  that can't block says which rule stops it.
- The order of two attack triggers stays the player's choice (CR 603.3b).

## Decision 120 — the arrow, the tap sign and four more notes (Canvas 51)

**Owner, by prompt, 2026-12-20.** Spec 0254. Six notes made while playing 1.113.0.
- **The attack arrow: A, the fire arrow,** following the mouse while you choose, joining several attackers into one.
- **After choosing: B, it strikes, then fades.** "When you hover over the attacker it shows again. One thing i want checked is
  how it arcs and how the two attackers show the arch between each other. I dont want odd arches i want it to be smooth and
  curved."
- **Blocking: yes, in blue.**
- **The tapped sign: the owner's own Tapped.svg, D, inside the silver tile** (not the grey coin).
- **The waiting hourglass: B, the lobby's, bigger, in the circle.**
- **Paying for an ability: A, under its own card;** no "Still to pay" words; the mana symbol lands in its circle.
- **The gold outline when a counter lands: fix both** (the rising mark, the lifting card).
- **"This turn": A, a "This turn" button** that opens the list.

## Decision 121 — the owner's act button pictures (Canvas 52)

**Owner, by prompt, 2026-12-20.** Spec 0254 item 9. The owner's sheet of silver and gold pictures for the act button's coins.
- **D: a dark coin, its ring in the button's own colour** (gold; attack orange, block blue, discard violet, cancel and waiting
  grey). "Make sure the icons in the circle dont touch the edges of the circle": each picture is fitted inside its circle.
- **The waiting coin: the sheet's hourglass** (replacing item 5's lobby hourglass on the button).
- **Play:** the owner drew one the same day (local/notes/phase-12/owner-feedback-2026-12-20b/act-play.webp).

## Decision 122 — the act button: one place, one size, one shape, always there (Canvas 53)

**Owner, 2026-12-20,** after a deep dive the owner asked for: "make sure they always have the same position so if one
transitions to another act button type the button position doesnt jump... there should always be a button there"; "some are
more square others are rounded we need to get some standards in place here". Spec 0255. Canvas 53
(`local/notes/phase-12/canvases/canvas-53-act-standard/`).
- **Found:** most act buttons already stand at one place and size (216 x 58); three changed size (the waiting line and
  "Passing" grew down when their words wrapped, Cancel grew up 24 px to name its card), "Passing" was a pill, and there was no
  button while a window held the choice (Decision 41 D7, "Cancel or nothing") or while List choices was open.
- **Size (owner: "We need to rethink what goes in the button. We have the message windows which should explain what needs to
  happen... Its hard to set a fixed size for every scenario"):** today's 216 x 58, fixed. The button says what pressing it does
  (or whose move it is) and one short fact; no card names, no sentences. The details move to the button's hover note. The words
  are Canvas 53 section 5's table ("No, the table is fine").
- **While a window holds the choice: "Your move"** with what the window asks under it ("Your move / Keep your hand?", "Your move /
  Scry 1"), quiet like the other player's "RudeLeft's move". **This replaces Decision 41 D7's "or nothing".**
- **The hover note: kept as shown** (the game's note, left of the button), "make sure it matches the standard of the other message
  windows": its corners become the windows' 12 px (every hover note, so they stay one).
- **Kept:** "Attack with everything" and "Let it all resolve" above the button, never moving it.
- **Words the one-line rule changed (owner, by prompt, "Keep them"):** "Resolve when ready", "Game paused", "Stacking triggers",
  "Choose what to attack", "Or choose another", "Choosing their hand"; the other player's long actions read "Making a choice"
  with the full words in the note ("Yes"); "Attack with 2" in digits ("Digit"). With List choices open, the combat and Cancel
  buttons are held (greyed); Next and Pass stay live, since the list has no Pass on your move (found by CI, spec 0255).

## Decision 123 — the battlefield check (Canvases 54 and 55)

**Owner, by prompt, 2026-12-21,** after the third deep dive's remainder was resumed ("focus on the battlefield"). Spec 0256.
- **The "Next" label** ("Under the act button. Lets clean up how it looks"; Canvas 55 A, "Tidy box"): on the plate column under
  the act button, never over a card. **This replaces Decision 86 F-A's place** (left of the stack's foot). A small "Next", the
  spell or ability, then its targets. "Your turn to respond" and its countdown go: the act button says both.
- **No "N more" wording** ("i dont want us to use the N+ in these. Whenever we can avoid it we need to stay away from N+
  wording/options"): every target is named; the drawing's "+1 more" and "2 more after it" are not built.
- **Tapping lands never moves your other permanents** (Canvas 54 S2 A): the tapped lands overlap each other instead; the row
  tidies at your next untap.
- **The chat tab becomes a button beside List choices** (S3 A): "Chat & Log", in the small buttons' capitals (Canvas 55 S2 A,
  S3 A). Decision 20 stands: the chat still opens on top.
- **All four small changes** (S4): no zZz on an attacking creature; swords on the part of an attacker that shows; a token that
  enters attacking isn't asked about when only one defender is possible (an exception to spec 0104, for this question only);
  tapping one creature of a pile leaves the rest in place.
- **The plain faults: "Fix them all"** (S5).

## Decision 124 — no "+N more" (Canvas 56)

**Owner, by prompt, 2026-12-21,** after Decision 123's "Whenever we can avoid it we need to stay away from N+ wording/options".
Spec 0257. Every pick was the recommended A:
- **Plate marks:** the "See all" button names the marks behind it ("Ticket, Blessing, Speed"), no count.
- **A card's folded marks:** a "…" mark in the same place; its note, "Also on this card", names each.
- **The other-abilities mark:** its note is titled "Other abilities", no count.
- **The pile fan's last place:** an "Open pile" card; its note, "Also playable", names each card behind it.
- **Notices:** past the three shown, one small line names the waiting ones ("Waiting: Update coming · ...").
- **The lobby's Voice Chat box:** the faces strip ends "See all 11" (everyone, not "more").
- **The long stack's arrow marks keep "8 more"** (spec 0245's pick): naming the spells would cover the board.
Left as they are: instructions ("Choose 2 more") and the administrators' report email.

## Decision 125 — deep dive 5 (Canvas 57)

**Owner, by prompt, 2026-12-21,** on Canvas 57 (`local/notes/phase-12/canvases/canvas-57-deep-dive-5/`, `index.html` and
`item-22.html`; every answer in its `ANSWERS.md`), after deep dive 5's four reports (`local/notes/phase-12/deep-dive-5/`:
live games on big and scaled screens, every browser and the keyboard, the tests, the code). Specs 0258 (the game screen),
0259 (the pages and the Lobby) and 0260 (tests, code and the server), built side by side.

**The game screen (spec 0258):**
- **S1 Tab order (A):** Tab goes through the cards in screen order, row by row, top to bottom, left to right, the same way
  every game. This replaces spec 0256's order of arrival. The buttons on the right still come first.
- **S3 a choice that can't be picked (A):** Cryptic Command with nothing on the stack shows "Counter target spell" greyed
  in its place, with "No spell to counter"; the same for any card's choice that can't be picked right now.
- **S4 Space Beleren's sectors (A):** each sector's list groups repeats ("6 Warrior Tokens"), and each player puts all
  their creatures in sectors in one window, if the rules engine allows it. If it doesn't, B (grouped names, one window per
  creature) and the owner is told before release.
- **S5 the Next label (B, never disappears):** short of room, its words shrink and wrap but the names always stay;
  pointing at it shows every target in a note; no count, never gone. This replaces spec 0256's count and its "not drawn".
- **S6 "See all" (A):** stays as today: two lines of names, then "…"; the list it opens names every mark.
- **S7 what is on top (A):** a picked attacker stays above the steal tether (and the day/night wash, as today), one step
  above the raised cards (owner, after real screenshots).
- **S13 graveyard targets (C, "with the spell"):** while a spell aims at cards in a graveyard, the spell steps down to its
  1.5 size and its targets stand beside it at table-card size (1.0), labelled whose graveyard they're from. Three fit; four
  or more overlap with every name showing. This replaces the November pick of 0.8 and 1.116.0's 0.65 in the strip by the
  plate. The owner asked for options that meet the table-card size with nothing covered; C was picked from three.
- **S14 the act button's hover note (A):** no note when it only repeats the button ("To attacks", "To damage", "To your
  main phase", "Your turn next"); notes that say more stay.
- **S15 the attacker list (A):** "Choose attackers, then what they attack." is said once.
- **S16 paid circles (A):** paying for a spell, each paid circle shows the symbol of the land that paid it, as abilities
  have since 1.114.0.
- **S12, the game screen's fixes ("Build, but change some"):**
  1. **Choose X** (A, changed by the owner): the card's own words alone; "You have 7 mana" under the picker; the cost line
     is just "Cost:" and the symbols for the X picked ("Cost: 6 W"); the second button "Back to your hand", and Esc does the
     same.
  2. The name window (Pithing Needle) stays where it opened while you type.
  3. The damage window sits clear of the cards it deals with (it covered your own attacker at 125%).
  4. Pick and damage numbers move off the card's name bar, onto the picture.
  5. An attacker you can also click keeps its orange ring and the gold glow, both.
  6. The hand starts clear of Chat & Log (at 150%).
  7. Invasion of Zendikar's "which effect first" question is answered for the player (A): only this battle pair, where the
     order never matters.
  8. The act button's second line says what the window asks ("Split these into 2 piles", "Which resolves first?").
  9. Fact or Fiction says "Split these into two piles" and "Choose a pile", never "Chooser:".
  10. Foretell is called foretell: "Pay 2 to foretell Saw It Coming"; the big card says "Foretell"; the button "Not
      foretold (Esc)".
  11. **Morph** (changed by the owner): "Cast face down · 3 mana", with the hint "A hidden 2/2. Turn it face up later for
      its morph cost."
  12. Trigger order tiles show the cards' names.
  13. No lone "…" on a card: with room for one mark, the first mark shows.
  14. **The report window** (changed by the owner): shows the last 10 entries; older ones are named in its footer
      ("Earlier: Ponder and Opt — in the play log"). Owner: players dismiss these quickly.
- **Checked faults (deep dive 5's notes):** N8, the land row shifting when foretell tapped lands: a fault; the tapped
  group stays far left and closes up. N10, a hover note left behind when its card slides: a fault; it closes or moves with
  the card. N5, Gideon's -4 in dark red: by design. N9, the report window over the other player's first card at 3840:
  Decision 86 F-C stands.

**The pages and the Lobby (spec 0259):**
- **S2 badges (A):** one Tab stop for the whole badge wall; the arrow keys move inside it, each badge showing its note.
- **S9 the pages' look (A):** the pages take the game's look rules (corners of 2, 4, 8 or 12; the game's colour names)
  and the same checks; one page at a time; only corners change, a point or two rounder.
- **S12, the pages' fixes:** 15. during a game, Tab skips the hidden page header. 16. The header tabs get the white focus
  ring; **the Proxic logo is never a Tab stop** (still clickable to the Lobby) (changed by the owner). 17. Signed out
  elsewhere, Deck Depot says so and offers Sign In, which comes back to Deck Depot. 18. A bad watch link says "That game
  wasn't found" with Back to Lobby. 19. **A room name never wraps** (changed by the owner): the limit becomes as many
  characters as fit on one line in the Players box with the widest letters, measured (today 40). 21. The Account page says
  "Loading…" while it loads.
- **S12 item 22 and S17, the deck check (the owner's own design):** the Lobby's red "Your deck needs attention" card
  says "Some cards in this deck can't be played yet. They're marked in Deck Depot." with an OPEN DECK DEPOT button (S17
  part 1, A), and names no cards. Deck Depot marks each such card with a red "NOT PLAYABLE YET" tag and a red line under
  the deck's name naming every one: "Can't be played yet: Oracle of the Alpha and Faceless Agent" (S17 part 2, A). This
  replaces spec 0114's W2-107 sentence ("These cards are not supported yet: A, B, C and two more.").
- **Checked faults:** B-N2, Chrome putting "41" alone on a line at 150% ("on turn / 41"): a fault; "turn" and its number
  never part. B-N3, "The server could not be reached" left up after the connection is back: a fault; it clears on
  reconnect.

**Tests, code and the server (spec 0260):**
- **S8 Admin's "Board drawing" check (A, drop it, "and make sure the code is cleaned up"):** the row, its check and the
  unused drawing engine (PixiJS) go, with everything only they used. If the spare plan is ever needed, it comes back with it.
- **S10 test machines (A):** two short checks share one machine, so a run needs 20, GitHub's limit; nothing dropped.
- **S11 game records (A):** the server's setup passes the "days kept" setting on, as it does the idle-room times; unset
  stays 30.
- **S12 item 20, screen readers (changed by the owner):** **no screen-reader work at all.** No screen-reader code is
  added, and the existing screen-reader-only code is removed wherever no test or game function needs it. The keyboard
  items (Tab order, badges, focus ring) are separate and stay. The canvas's "Card 1 of 7" and "Your life, 20" are not built.
  Follow-up the same day, by prompt: hidden names that tests find buttons by go too ("If we remove all of them wouldnt
  it make tests better at finding issues?"); tests find controls by what a player sees.
- **S12, the tests and code:** 23. real tests that fail when hidden cards leak (a player sent the other's hand, the
  opponent's draws named in the log, watchers sent a hand). 24. Tests that check something the game never draws are
  rewritten to check the screen, or deleted. 25. Tests that hang on the clock or wait 5 minutes on a miss stop depending on
  the clock and fail at once with the reason. 26. The test helper that finds board cards counts only the battlefield. 27. A
  page left open across an update notices the newer server and asks for a reload, in the update notice players already
  see. 28. The Lobby gets the game's connection guards, so there is only ever one. 29. Leftovers tidied (unused looks and
  functions, one colour table, stray timers); nothing a player sees changes. Deck Depot's signed-out check goes with item 17
  (spec 0259).

All questions on Canvas 57 were answered on 2026-12-21.

## Decision 126 — the stack card's line of words goes (Canvas 58)

**Owner, 2026-12-22, by prompt, Canvas 58 shown in the browser pane.** On the strip "yours → 3 targets": "is
there anything else that show what the card on the stack effects i think this text line doesnt work we need to find a
better way. please canvas it". On a redrawn canvas: "What do you think of option D. I dont like the numbers but im open
for you to convince me" (D was a line from the spell to each target, Decision 62's removed beam). Then, on the corrected
canvas: **"A: Arrows only"**.

- **S1 (A):** the line of words on a stack card ("yours → Raging Goblin", "Pat's → 3 targets"; Standard 6 item 5, E3 A)
  is removed, for one target and for many; nothing replaces it. What a stack item aims at is shown by the target pointer
  and outline (Decision 62: always the front item's targets, a lower item's while it is pointed at) and named by the Next
  label (Decision 123). No line from a stack item to its targets, all the time or while pointed at (Decision 62 stands);
  no numbered pointers.
- **S2 (A):** two targets with the same name stay "2 Grizzly Bears" in the Next label (no change).

All questions on Canvas 58 were answered on 2026-12-22. Spec 0261.

## Decision 127 — a picture-only card names itself in a hover note (Canvas 59)

**Owner, 2026-12-22, by prompt, Canvas 59 shown in the browser pane: "A: Name in a hover note".** With the
screen-reader words gone (Decision 125, S12 item 20), some cards drawn only as a picture had no name left on the page: a
card in a choice list, a whole card on the stack, the card being cast, opening-hand cards and the pile viewer's cards.
A player reads the name printed on the picture; a test can't.

- **S1 (A):** each card drawn only as a picture carries the standard hover note (UI-017) with the card's name, shown
  while it is pointed at and never otherwise. Tests find such a card by that note, as a player would; never by the
  game's card numbers. Nothing else on screen changes.
- **As built:** the card being cast has no note: the pointer passes through it so you can click what is under it
  (spec 0068), so a note could never show. Tests use the card the player chose to cast. Under Mindslaver, tests read the
  gold chain on the controlled player's plate (spec 0102), which the screen already draws.

All questions on Canvas 59 were answered on 2026-12-22. Built in spec 0260 (part 2, item 4 follow-up).

## Decision 128 — deep dive 6: buttons, icon sizes, the close-up, "This turn", and the tidy-up (Canvas 60)

**Owner, 2026-12-22, by prompt, Canvas 60 shown in the browser pane; every section A.** Deep dive 6's findings are in
`local/notes/phase-12/deep-dive-6/` (A-keyboard-and-tests, B-standards, C-code, D-live).

- **S1 (A):** the six game buttons outside the one button set join it (Decisions 102, 105): the card and dice filter
  chips take the pile tabs' soft tint when on, never solid gold; the gear, the number dial's − and +, and the chat's head
  buttons take the outlined second-button look, still round where they were round; "Jump to latest" is a small outlined
  button; the opening-hand button moves onto the main button's rule.
- **S2 (A):** small icons outside UI-008 follow one scale, 16, 20, 24, 28 and 40 px; each moves to the nearest step, and
  a check keeps new ones on it.
- **S3 (A):** when a card's picture fails to load, the close-up shows the card's name and type on the block; with a
  picture, nothing changes.
- **S4 (A):** the "This turn" button appears when turn 1 begins, in its place, not while opening hands are chosen.
- **S5 (A):** a choice drawn only in mana symbols needs no note; the symbols are its words.
- **S6 (A):** every fix that changes nothing a player sees is built: keyboard reach (attachment tabs, "Change split",
  a picture-only card's note on Tab focus, Tab state read from the page's focus tracking); the notes and page titles
  UI-017 already requires ("Close" on the × buttons, the in-game report button's note, Deck Depot's close-up arrows and
  close, the phone menu, the Library fold); tests that read the shown note, arrow-key and Tab-order tests, check-notes'
  two holes closed; the colour list tidied (unused names removed, near twins merged, the pages' gold pointing at the
  main button's names, one reader for every check); dead code and duplicate test helpers removed; counts written in
  English; Admin's game length in the game's time words; the standards page brought up to date. The long stack keeps
  "8 more" (Canvas 56, 1.117.0).

All questions on Canvas 60 were answered on 2026-12-22. Spec 0262.

## Decision 129 — wrapping up Phase 12 (Canvas 61)

**Owner, 2026-12-22, by prompt, Canvas 61 shown in the browser pane.** The owner asked for every open question so the
work can be wrapped up before a large add-on is proposed ("ask me all the questions you need").

- **Q1 (A):** Phase 12 is accepted and closed once 1.119.0 is released; its papers move to `docs/history/`. Gate 10
  (the play-through) and the hand jump check become the first items of the owner's later phase. This replaces
  Decision 97's "stays open". The automatic jump tests keep running on every change.
- **Q2 (A):** spec 0262 and the documentation passes since 1.118.0 are released as 1.119.0 when CI is green.
- **Q3 (A):** the seven AGENTS rules marked _AUTO._ with no gate (EVID-005, ARCH-001, UI-003, TEST-003, TEST-005,
  TEST-007, TEST-012) are marked _REVIEW._
- **Q4 (A):** the pages get one short section in the standards, "Standard 7 — Pages", listing only page decisions
  already made (badges one Tab stop, the page corners, the "Not playable yet" mark, lists that name everything).
- **Q5 (B):** the Account page's avatar buttons stay without words or a hover note; they stay on check-notes' allowed
  list.
- **Q6 (A):** the Deal, Sector, Sprocket and Dungeon windows are added to the component catalog, so every game window
  is in it with no exception.
- **Q7 (A):** the 48 sticker sheets stay counted as "not deck cards" (excluded) in the card register.
- **Q8 (A):** after 1.119.0 the finished worktrees are removed, keeping those in use and p0206.
- **Q9 (B):** documentation passes continue until one finds nothing.

All questions on Canvas 61 were answered on 2026-12-22. Spec 0263.
