# 0266 — The 13 taste notes: list rows, Choose X, target windows, the X coin, arriving edges, the Next label's verb, and seven more

**Status:** **Approved by the owner 2026-12-22 (Decision 134, by prompt on Canvas 65; v2 for Q9, v3 for Q10).**
Built, released in 1.121.0 (2026-12-23). Item 8 and item 10's verb line were settled by Decision 135 (Canvas 66): nothing more
is built for either (see As built).

The drawing is the target: `local/notes/canvases/canvas-65-taste-notes/index.html` (v3; v1 and v2 kept beside it, real
screenshots in `shots/`). The notes were found in deep dive 7: `local/notes/deep-dive-7/A-live.md` ("Taste / low notes",
T1-T10) and `B-sizes.md` (B-05 to B-07). Decision 131 Q7 chose to fix all 13 now. Item numbers below are Decision 134's
question numbers.

## Built after 0264 and 0265, and where they meet

Specs 0264 and 0265 are being built now on other branches; 0266 is built after both are merged, on top of them. These
places are touched by more than one of the three, and the builder of 0266 starts from what 0264 and 0265 left:

| Place (code) | 0264 / 0265 | 0266 |
|---|---|---|
| The Next label (`NextLabel.tsx`, `stackRead.ts`) | 0265 item 1: a modal spell's chosen modes in the label, a long mode ending in "…" with the whole words on pointing | Item 10: the verb line, targets named with whose and coloured, a copy named "a copy of …"; a modal spell keeps 0265's modes line. Item 7: when the label first shows |
| The card notes and their look (`ControlNote.tsx`, `windowParts.tsx` `cardNote`) | 0265 items 3-4: the popup look for every note about a card (List choices, the stack, …) | Item 9: no popup on a picture-less table card. Item 12: a small picture's name is written in full, so its note is unchanged |
| List choices (`QuestionWindows.tsx` `ListTray`, `game.css` `.gs-win-groups`) | 0264 5a (Esc), 5d (Tab names the card, the note clears the words); 0265 item 4 (the note's look) | Item 1: a permanent spell's words, the last row at the left |
| Pick counts (`choosing.ts` `countLine`, `pickCount`) | 0264 item 3: Brainstorm's "2 of 2 chosen" | Item 3: an "up to" target window's "None chosen yet" / "2 chosen" |
| The act button's line (`GameScreen.tsx` `yourMoveWords`, which takes the window's heading) | 0264 item 4 (mana symbols), 5b (specific words) | Items 3-4 change target headings, so the act button's line changes with them |
| The stack card's marks (`SpellMarks.tsx`, `battlefield.css`) | 0265 item 1 removes `ModeLines` from the same file; 0265 item 6 moves the copy mark | Item 5: the X coin's place |
| Copies on the stack (`Board.tsx` `CopyMark`, the target pointer) | 0264 5e (the pointer on a buried copy), 0265 item 6 (the copy mark) | Item 10: a copy named "a copy of your Grapeshot" in the label |
| The cast and arriving card (`CastingCard.tsx`) | 0264 5f (the cast card clears the stack's player pictures) | Item 6: the other player's arriving spell's edge |
| Window placement (`pointing.ts`, `CardTrays.tsx`) | 0264 item 2 (the search window 8 px clear of the stack) | Item 11: the gap measured from a leaning card's outline |
| The opening hand (`OpeningHand.tsx`) | 0264 5c (Tab), 0265 item 5c (its tags) | **Not touched.** Its cards are drawn by its own code, not the small window picture of item 12 nor the table face of item 9 |

## What a player sees change

### 1. List choices: a permanent spell says what it does; the last row starts at the left (Q1 A; T1)

**Game example:** you open List choices with a Bonesplitter on the battlefield and another in your hand. The one in
your hand reads "[1] · Cast Bonesplitter. Equipped creature gets +2/+0." and Pacifism "[1][W] · Cast Pacifism. Enchant
creature. Enchanted creature can't attack or block." (mana as symbols). The Bonesplitter on the battlefield still reads
"Equip". The last row lines up at the left with the rows above it.

**What changes:**
- The worker's option line (`MatchController.describe`) for casting a permanent spell: today Forge's line ("Bonesplitter -
  Artifact") is stripped to nothing, leaving only the cost. It becomes "Cast <name>." and the card's own rules words as
  the game holds them for that card (the words the close-up shows), mana as symbols. Never Scryfall's words (ARCH-006),
  never words the card does not print; a card with no rules words (Grizzly Bears) reads "Cast Grizzly Bears." alone.
  Instants and sorceries keep today's line.
- `.gs-win-groups` stops centring its rows (`game.css`, the `justify-content: center` rule that names it): every row,
  the last too, starts at the left in the same columns.

**Acceptance check (fails today):** a worker unit test on `describe` for Bonesplitter's and Pacifism's cast offers reads
"Cast Bonesplitter. Equipped creature gets +2/+0." and "Cast Pacifism. Enchant creature. Enchanted creature can't attack
or block." after the name and cost (today: the cost only). A vitest on `ListTray` with seven groups: the last group's
left edge equals the first group's left edge (today it is centred).

**Narrowest test:** those two; the one real game (below) opens List choices with Bonesplitter in hand and on the table
and reads the row.

### 2. "Choose X" opens at 0 (Q2 A; T2)

**Game example:** you cast Fireball with nine lands. The window opens at 0, its − greyed, the button "Cast Fireball with
X = 0", the cost line just [R]. "Most you can pay: 8" is one click away, as today.

**What changes:** `NumberWindow` (`QuestionWindows.tsx`) starts an X question (`announceRequirements`) at its lowest
value (0, or the least the game offers) instead of the most that can be paid, as the starting bid and the extra-cost
dial already do. Kicker counts are unchanged (they already open at none). Nothing is sent until the player presses the
button: the default is only where the dial starts.

**Acceptance check (fails today):** a vitest on `NumberWindow` with an X question whose payable values run 0-8: the
number shown is 0, the − button is greyed, the main button reads "Cast Fireball with X = 0", and "Most you can pay: 8"
is shown (today it opens at 8).

**Narrowest test:** that vitest; the real game casts Fireball and reads the opening number.

### 3. Target windows say what and how many (Q3; T3)

**Game example:** Fireball with X = 8 asks "Choose up to 8 targets", its count line "None chosen yet", and a plain
outlined "Cast with no target" button; after two clicks the count reads "2 chosen" and the gold Done button ("Done with
2 targets") appears. Reanimate asks "Choose a creature card", then once: "From any graveyard. It comes back under your
control." Hyena Umbra asks "Choose a creature to enchant".

**What changes:**
- **The heading** names what is chosen and how many, from the game's own counts and the card's own words: "Choose up to
  N targets" (the game allows 0 to N), "Choose N targets" (exactly N), "Choose a <noun>" (one, its noun read from the
  card's words as `targetWords` already does), "Choose a creature to enchant" for an Aura. Never a plain "Choose a
  target" when the words give the noun (`matchText.tsx` `targetTitle`, `targetWords`).
- **A line is said once:** a window never shows the same sentence twice (Reanimate's "Choose a target creature card."
  twice today); the line under the heading says only what the heading doesn't (where from, what happens).
- **The count** on an "up to" target window reads "None chosen yet", then "1 chosen", "2 chosen" (`choosing.ts`
  `countLine`, for target windows that allow fewer than the most). A window that needs an exact number keeps "1 of 2"
  (Standard 3 item 6; 0264's Brainstorm "2 of 2 chosen"). Open question 1.
- **"Cast with no target"** is the second (outlined) button while nothing is picked; the gold main button appears once
  something is. It is offered only where the game allows no target (today's "Done with no target", `doneWords`).

**Acceptance check (fails today):** vitests on the target window: Fireball (up to 8) shows the heading "Choose up to 8
targets", "None chosen yet" and an outlined "Cast with no target", and no gold button; after two picks "2 chosen" and a
gold "Done with 2 targets". Reanimate's window holds the sentence "Choose a target creature card." at most once and the
heading "Choose a creature card". Hyena Umbra's heading is "Choose a creature to enchant". (Today: "Choose a target",
"0 of 8", gold "Done with no target", the sentence twice.)

**Narrowest test:** those vitests; the real game reads Fireball's window before and after picks.

### 4. A modal spell's every target window uses its mode's words; "a instant" reads "an instant" (Q4; T4)

**Game example:** you escalate Collective Brutality with all three modes. The first target window is headed "Target
opponent reveals their hand" (as today); the second is headed "Target creature gets −2/−2 until end of turn" (today
"Choose a target"); the third "Target opponent loses 2 life and you gain 2 life". Wherever the first mode's words show
(the Next label of 0265 item 1, its whole-words note, the close-up), they read "You choose an instant or sorcery card
from it."

**What changes:**
- Each target window of a modal spell is headed by the words of the mode it is choosing for, as the first already is.
  Where the heading is lost today (the worker's prompt for the later modes, or the page's `targetTitle` path) is found
  in the build and fixed at that source; a long mode wraps like every long heading (Standard 3 item 6, Decision 98 S7 B).
- "a instant" is Forge's own card text: ten card scripts in the pinned Forge 2.0.16 write "a instant" (Collective
  Brutality, Blistercoil Weird, Charmbreaker Devils, Fluxcharger, Jace's Sanctum, Kiln Fiend, Mana Screw, Surrakar
  Spellblade, Umara Mystic and its rebalanced A- version), while their printed Oracle line says "an instant". The worker's
  one words cleaner (`PlainWords`) mends that article, "a instant" to "an instant", wherever it passes the game's
  words on; nothing else in the words is changed. Open question 2 (a Forge patch instead, which needs the owner under
  VEND-002).

**Acceptance check (fails today):** a vitest with Collective Brutality's second target question: the heading is
"Target creature gets −2/−2 until end of turn". A `PlainWordsTest` case: "You choose a instant or sorcery card from it."
becomes "You choose an instant or sorcery card from it." and "Whenever you cast a instant or sorcery spell" becomes "an
instant"; a word starting "a in…" that is not "instant" is untouched.

**Narrowest test:** those two; the real game escalates Collective Brutality and reads both later headings and the Next
label.

### 5. The X coin stays on the card, 8 px clear of the side column (Q5 yes; T5)

**Game example:** Pat casts Fireball with X = 4. On the stack the gold "X=4" coin sits on the card's top-right corner,
the same size, its right edge 8 px short of the side column; nothing hangs over the column.

**What changes:** the X medallion's place on a stack card (`SpellMarks.tsx` `XMedallion`, `.bf-xmed` in
`battlefield.css`): still over the card's top-right corner, moved in so its outer edge stops 8 px (in the game's 1080
units) from the side column's left edge. The casting card's coin is unchanged.

**Acceptance check (fails today):** a Board test with an X = 4 spell at the front of the stack: the coin's box is 8 px
(±0.5, in 1080 units) left of the side column's box and still overlaps the card's top-right corner; its size equals
today's. Today it overlaps the column by about half its width.

**Narrowest test:** that Board test, at 1920 x 1080 and 2560 x 1440.

### 6. The other player's arriving spell wears their red from the start (Q6 A; T6)

**Game example:** Pat casts Counterspell at your Cryptic Command. As Pat's card rises beside the stack and turns over
(Standard 5 item 8) it already has Pat's dark red stack edge, the one it keeps on the stack; at no moment is it gold.

**What changes:** the edge drawn on a card of theirs while it arrives (the rising, turning and settling drawing in
`CastingCard.tsx` and the stack slot it lands in, `Board.tsx`) is their colour (`--c-theirs`, `.bf-stack-theirs`) from
the first frame; gold (`--c-gold-edge`) only ever for your own.

**Acceptance check (fails today):** a Board test with the other player's spell arriving: its edge colour, read at the
arrival's first frame, its middle and after landing, is the theirs red every time (today the first frames are gold).
From the caster's seat the same spell is gold throughout (HID-003: both seats).

**Narrowest test:** that Board test; one look at the real game's arrival from the waiting seat.

### 7. Resolve and the Next label appear together (Q7 yes; T7)

**Game example:** Pat casts Fireball. On your screen the act button's RESOLVE and the Next label "Pat's Fireball / → you"
appear in the same moment; you are never offered Resolve without being told what resolves.

**What changes:** spec 0086 Amendment 3 ("the stack's line waits for its card", owner 2026-11-14; the Phase 10 delay
Decision 134 names) is kept: the label still names only a card that has landed. What changes is that the Resolve
button now waits with it: while the front stack item has not landed, the act button does not offer Resolve for it, and
both appear on the same board. A click on the stack still hurries the card's arrival (and so both). The wait is the
arrival the label already waits for; nothing is added on top, and the time the player has to answer, and the stack's
"Resolves in" countdown, are not shortened by it (Standard 5 item 11): the countdown counts from when Resolve shows.

**Acceptance check (fails today):** a Board/act-button test with the waiting player's priority while the other
player's spell is still arriving: no Resolve and no label; when it lands, both are present in the same render (today
Resolve shows 1-3 seconds before the label). `fixes0086.test.tsx` still passes (the label waits for its card).

**Narrowest test:** that test; the real game reads, from the waiting seat, that the label is present whenever Resolve is.

### 8. Tapped lands at the left end in every game (fault of Decision 125; T8)

**No question:** Decision 125 (spec 0258 item 24) already says the tapped group sits at the row's far left and closes
up. Game 2 of deep dive 7 did this; game 1 drew the tapped lands right of the untapped ones (`A-live.md` T8, shots
`g1-16`, `g2-01`). This is a fault to fix, not a choice.

**How it is built:**
1. **Reproduce first:** a layout test (`layout.ts`, `planLandLine` and its callers) built from game 1's row as the
   screenshot shows it (its seat, its side of the table, how many lands, whether other permanents share the row, which
   were tapped and in what order) that fails on today's code, showing the tapped group at the right. If the screenshot
   is not enough to rebuild it, a scripted test deal (spec 0098) plays lands and taps them in game 1's order from both
   seats until it fails.
2. **Find the cause** and fix it in the layout, not by special-casing the reproduced row.

**Acceptance check (fails today):** the reproduction from step 1: the tapped lands sit left of every untapped land and
the untapped piles keep their places; the same for the other seat and the other side of the table. Spec 0258 item 24's
gate (tap two of four lands) still passes.

**Narrowest test:** that layout test; the real game taps lands from both seats and the screenshot is looked at.

### 9. A table card with no picture: its name on its colour, its keyword marks, no small words (Q9; T9)

**Game example:** Grizzly Bears has no picture. On the table its face shows "Grizzly Bears" across a green face (its
colour), its name bar and its 2/2 foot bar as on every table card; no mountain mark. Pat's Serra Angel with no picture
shows "Serra Angel" across a white face and wears the flying and vigilance marks every table card wears; no "Flying,
vigilance" printed small on it. Clicking either opens the close-up with its name, type and full words. On the stack the
same card still shows its words where its picture would be.

**What changes:**
- **Table faces only** (`Board.tsx` `CardFace` where it draws a permanent on the battlefield): with no picture, the
  window area draws the card's name in the card-title letters on a face of its colour (the card's look colour; several
  colours or none as the game's looks already draw them), replacing both the small rules words (`RulesWords`
  `bf-window-words`) and the mountain mark (`Glyph`). Its keyword abilities show as the usual ability marks (Standard
  6 items 2-3), as on any table card. A face-down card stays its back (HID-001).
- **No popup** on it (owner: "We dont need a popup we have the enlarge window"): clicking opens the close-up, which
  already shows the name, type and full words (`GameScreen.tsx` close-up, Decision 95 S4 A's words there are kept).
- **Unchanged:** the stack keeps its words (Decision 100, Decision 132 Q5 A); small pictures in windows (`windowParts.tsx`
  `Picture`) keep today's no-picture face (open question 4); the hand and the opening hand keep theirs.
- **Replaces Decision 95 S4 A for table faces** (Standard 6 item 10; Decision 98 S5 A's cut words no longer apply on the
  table, since no words are printed there).

**Acceptance check (fails today):** a Board test with Grizzly Bears (no picture, no words) and Serra Angel (no picture,
"Flying, vigilance") on the battlefield: each face's window holds the card's name and no other words, no mountain mark;
Serra Angel wears the flying and vigilance marks; the same Serra Angel on the stack shows "Flying, vigilance"; a click
opens the close-up with the full words. Today Grizzly Bears shows the mountain mark and Serra Angel the small words.
Read from both seats.

**Narrowest test:** that Board test; one screenshot of each card at 1920 x 1080, looked at.

### 10. The Next label says what the spell does to its target (Q10 A, then "What your spell does to it"; T10)

**Game example:** your Grapeshot made five copies; Pat's Counterspell aims at one. Your Next label reads "NEXT / Pat's
Counterspell" (red) then "counters a copy of your Grapeshot" ("your Grapeshot" gold). Your Lightning Bolt at Pat's
Serra Angel: "Your Lightning Bolt / deals 3 damage to Pat's Serra Angel" (Serra Angel's name red). Disenchant: "destroys
Pat's Bonesplitter". Cryptic Command keeps 0265's modes line, then "→ Pat's Grapeshot". Hyena Umbra, an Aura with no
single verb, keeps the arrow: "→ your Grizzly Bears".

**Step 1, measure first (before the label change is built).** A script run over the card pool the game plays (the
pinned Forge's card scripts, less the cards listed in `docs/architecture/RULES_COVERAGE.md` "Cards Arena does not
cover"), counting, among spells whose words have a target, how many give a clean verb line by the rule below; triggered
and activated abilities with targets are counted separately. The report gives the totals, the share, the 20 commonest
reasons a card fails, and 50 clean lines picked at random, read by eye for a wrong or odd line. **It goes to the owner,
by prompt, before the label change ships**, with a recommendation against this threshold: build the verb if at least
half of targeted spells get a clean line and none of the 50 read is wrong; below that, or with any wrong line, the
owner chooses between the verb for the clean ones and the arrow for the rest (Decision 134's rule), or Q10's first
answer A alone ("→ a copy of your Grapeshot").

**The clean-verb rule (never wording beyond the card's own words):** the words are the game's own for that stack item
(the words the worker already sends both seats for it and the close-up shows), never Scryfall's. A line is clean only
if the targeted part is one sentence that is either "<this card> <verb> … target <noun>[ <rest>]" or "<Verb> target
<noun>[ <rest>]", with one target phrase, one verb from a fixed list (counter, destroy, exile, return, deal N damage
to, tap, untap, sacrifice and the like, the list kept with the test), and no second effect in that sentence ("and",
"then", "if", "unless", "for each"). The only changes allowed: the verb put in its "-s" form ("Destroy" to "destroys"),
the card's own name or "this spell" dropped (the label already names it), and "target <noun>" / "any target" replaced
by the target's name. Anything else keeps the arrow. A modal spell keeps its modes line (Decision 132 Q1, 0265 item 1);
an Aura, split damage and several targets keep the arrow; a seat whose stack item carries no words (a face-down spell)
keeps the arrow.

**Naming targets (built whatever the measure says):**
- A target is named with whose it is and drawn in its owner's colour: "your Grizzly Bears" (gold), "Pat's Serra Angel"
  (red), "you" / "Pat" for players (`stackRead.ts` `targetSaid`, `NextSaid.targets` carrying each target's tone; today
  plain white and without whose on the table).
- A copy on the stack is named "a copy of your Grapeshot" (the stack entry's `copy`, sent to both seats), never as the
  card itself.
- The label grows downward by a line when the words need it, nothing else moves (Standard 5 item 6); when room is short
  it keeps Decision 125's fits (smaller words, then the first names, the whole on pointing).

**Acceptance check (fails today):** a unit test on the label's words: Counterspell at a copy of the viewer's Grapeshot
gives "counters a copy of your Grapeshot" with the Grapeshot part in the viewer's gold; from the other seat "counters a
copy of Pat's Grapeshot" in red. Lightning Bolt at the other player's Serra Angel gives "deals 3 damage to Pat's Serra
Angel"; Disenchant "destroys Pat's Bonesplitter"; Hyena Umbra "→ your Grizzly Bears"; Cryptic Command its modes line and
"→ Pat's Grapeshot". Today every one reads "→ <name>" in white. Plus the measuring script's self-test on ten known cards
(five clean, five not).

**Narrowest test:** those; the real game casts Grapeshot (storm), Counterspell at a copy, and Lightning Bolt, and reads
the label from both seats.

### 11. A window's 8 px gap is measured from a leaning card's outline (Q11 yes; B-05)

**Game example:** Centaur Courser attacks, leaning, and is blocked; the Assign damage window below it stands about 5 px
lower than today, its pointer 8 px from the card's tilted corner (today about 4).

**What changes:** window placement (`pointing.ts`, `placeWindow` and the card box it is given, `tipGap`) uses the card's
outline as drawn, rotated, for a leaning (attacking) card, instead of its upright box; every other card is unchanged.

**Acceptance check (fails today):** a placement unit test with an attacking card at the game's lean angle and a window
below it: the shortest distance from the notch's tip to the rotated outline is 8 (±0.5) in the game's 1080 units
(today 3.9, B-05). At 2560 x 1440 too (UI-006).

**Narrowest test:** that unit test; the real game's Assign damage window, looked at.

### 12. Small pictures in windows show the whole name (Q12 A; B-06)

**Game example:** Ebony Fly rolls a 4 and Monitor Monitor lets you reroll; the small picture in the window reads "Monitor
Monitor" on two lines, at its usual size, the name bar growing down over the picture; its foot reads "1/1". The same for
"Goblin Arsonist", "Lightning Bolt" and "Space Beleren" in other windows.

**What changes:** the small picture inside windows (`windowParts.tsx` `Picture`, which draws `CardFace`): a name that
does not fit wraps to a second line at its usual letter size instead of ending in "…"; its foot bar shows only power and
toughness, never the type line. Table cards keep their bars as today (Decision 132 Q4 A).

**Acceptance check (fails today):** a window test with Monitor Monitor in the reroll window: the name bar's words are
"Monitor Monitor" whole (none cut: the words' width fits the bar), on two lines at the usual size; the foot reads "1/1"
and holds no type. The catalog's copy-target and confirm entries the same for "Goblin Arsonist" and "Space Beleren".

**Narrowest test:** that test; the catalog at 1920 x 1080, looked at.

### 13. Dungeon rooms in full words; the window grows (Q13 A; B-07)

**Game example:** Nadaar ventures; Tomb of Annihilation's last room reads in full "Cradle of the Death God (create The
Atropal, a legendary 4/4 black God Horror creature token with deathtouch)"; the window is a line taller.

**What changes:** the dungeon window (`DiceWindows.tsx`, its room lines and their CSS) wraps a room's words instead of
cutting them with "…"; the window grows to fit and is placed like every window (it still never covers its card or the
stack).

**Acceptance check (fails today):** the catalog's dungeon entry at 1920 x 1080: every room line's words equal the game's
room words whole (none cut), and the window lies on the screen; also at 2560 x 1440.

**Narrowest test:** the catalog check; one screenshot, looked at.


## As built (2026-12-23)

Built on branch `p0266` from 1.120.0. Each item's test failed first on 1.120.0 (TEST-004); the tests are
`frontend/src/battlefield/fixes0266screen.test.tsx`, `fixes0266board.test.tsx`, `fixes0266pointing.test.ts`,
`fixes0266windows.test.tsx` and the worker's `Taste0266Test` and `PlainWordsTest`; the game page is read by
`frontend/e2e/match-taste-0266.spec.ts` (boards and questions in the worker's shape, said again to the guest's page).
Earlier e2e read to the new looks: `match-quiet-windows` (Victim of Night's heading), `match-next-label` (whose
each target is), `match-numbers` ("2 chosen" on a divided spell), `match-card-words` and `match-halves` (the name on a
picture-less or failed face).

- **Item 1:** the worker's offer line for a permanent spell is "Cast <name>." and the card's own words, reminder text
  left out (`MatchController.castLine`): "Cast Bonesplitter. Equipped creature gets +2/+0. Equip {1}", "Cast Grizzly
  Bears.". The groups' centring rule no longer applies to List choices (`game.css` `.gs-win-groups`).
- **Item 2:** as written; the existing Choose X tests now open at 0 and use "Most you can pay".
- **Item 3:** the worker sends each target window's least and most (`arrange.targets.least`, `.most`; protocol
  README); an Aura spell's target window says "<name>: Enchant <what>" from its Enchant keyword
  (`MatchController.enchantWords`). The heading falls back to "Choose a <noun>" only when the window has no action
  title of its own. Reanimate's line under the heading is the card's own sentence (not the canvas's paraphrase "From
  any graveyard. It comes back under your control."): the build never writes words the card doesn't say.
- **Item 4:** a mode's heading is its whole sentence (the cut drain mode was a title over 40 letters, so the window fell
  back to "Choose a target"). The minus in "-2/-2" is the game's hyphen, as the card's words send it.
- **Item 5:** the coin's right edge is placed from the side column (`SpellMarks.xmedRight`).
- **Item 6:** the cast card's edge and glow take their colour from whose it is (`gs-cast-mine`, `gs-cast-theirs`).
- **Item 7:** as written.
- **Item 8: nothing built; Decision 135 Q1 (B) keeps today's behaviour** (no untapped land moves; on a full row the
  tapped group goes to the right end). Before the owner chose: The reproduction is game 1's row (22 lands in five piles, Cryptic
  Command paid with three Islands and a Swamp): with the left stretch full, Amendment 1's spill to the right of the spot
  takes the places at the end of the row, and the tapped group is always at the end. Keeping the tapped group at the far
  left without moving an untapped land needs room kept free at the row's left before anything is tapped; that moves one
  untapped pile right of the spot on every full row and breaks four layout gates (spec 0150's measured rows, two combat
  "no land moves" checks, a crowded front line). The reproduction and the tried change are kept in
  `local/notes/p0266-item8-repro.test.ts` and `p0266-item8-reservation-attempt.diff`.
- **Item 9:** a table face with no picture, or whose picture fails, draws its name on its colour; the colour is read
  from its printed cost (one colour: its face; several or none: the look's face). Spec 0220's and 0230's table tests now
  read the name.
- **Item 10, naming targets:** built. Two of one name read "2 of Pat's Grizzly Bears" (the same name once, whose
  kept). **The verb line is not built:** the measure (`scripts/measure-next-verbs.py`, self-test on ten cards) found
  1,502 of 6,269 targeted spells clean (24.0%; 30.0% leaving Auras out), and 2 of 50 random clean lines wrong (Consign
  to Dream, Summary Judgment: a later "instead" sentence changes the effect). Both fail the threshold
  (`local/notes/p0266-item10-measure.md`); Decision 135 Q2 (B) keeps the arrow for every spell, with the naming above.
- **Item 11:** the notch's tip is placed 8 px from the turned outline (`pointing.ts` `leanRoom`); the window beside a
  leaning card was 2.8 px from its corner before.
- **Item 12:** the name bar of a window's small picture wraps and grows over the picture; its foot shows only power and
  toughness.
- **Item 13:** a room's words are whole (no 70-letter cut, no first-sentence cut).
- **"a instant":** mended in the worker's words cleaner (`PlainWords`), no Forge patch (open question 2's default).

## Rules (ARCH-007)

Read from the Comprehensive Rules of 2026-11-06 on disk (`local/notes/phase-12/rules/MagicCompRules-20261106.txt`, the
copy `docs/register/CR_RULE_NUMBERS.txt` names).

- **Item 2 touches what a player is told, not a rule.** 107.3a and 601.2b: the controller chooses and announces X as
  the spell is cast. The window opening at 0 chooses nothing for the player (nothing is sent until they press the button;
  Standard 4 item 3, never auto-choose); only where the dial starts changes.
- **Item 10 touches what a player is told, not a rule.** 115.1 and 601.2c: targets are chosen as the spell is cast and
  are what it will affect; 707.10: a copy copies the spell's choices, targets included, and is a separate object, so it
  is named as a copy, not as the card; 400.2: the stack is public, so both seats are told the same words. 608.2b: a
  target may be illegal when the spell resolves; the label says what the spell will do to its target, as the arrow
  always did, not that it has happened. The words are the game's own for the item; no rule's meaning is changed.
- **Items 1, 3-9 and 11-13 are presentation only:** words, a default position, colours, places, a fault in the land
  row's layout, faces and window sizes; no choice, timing, legality, zone or hidden-information outcome changes. Item
  7's wait is inside the arrival the label already waits for and shortens no player's time.

RULES_FIDELITY row: 0266, Faithful.

## Hidden information (HID-001, HID-005)

- **The Next label (items 7 and 10)** draws only what that seat's board already holds: the stack is public (400.2);
  targets, copies and the item's words are already sent to both seats. A face-down spell keeps "face-down card" and the
  arrow; nothing new is sent.
- **The List choices words (item 1)** are the card's words on its owner's own offers, shown only on that player's
  screen, as today's lines.
- **A picture-less card (item 9)** shows its name only where its face is shown today; a face-down card is its back.
- Checked from both seats (HID-003) in the one real game.

## Checks

Per the lean testing brief (2026-11-15): each item's narrowest test above, failing first on today's code (TEST-004);
one real-click game (TEST-012) covering items 1, 2, 3, 4, 7 and 10 (Bonesplitter in hand and on the table, Fireball,
Collective Brutality escalated, Grapeshot with storm, Counterspell at a copy, Lightning Bolt), read from both seats;
vitest, tsc, lint, `ci/check-notes.mjs`, `ci/check-words.mjs` and the other `ci/check-*.mjs` checks; the worker's
tests (`PlainWordsTest`, the `describe` test). Before and after screenshots at 1920 x 1080 of every item, looked at
before the owner is told (TEST-011). Tests read what a player sees (TEST-014); no screen-reader words (Decision 125).
Item 10's measure is reported to the owner before its verb line is built.

**The standards edits, made with the build** (each a dated note in `docs/standards/PHASE_12_APPROVED_STANDARDS.md`
marked Decision 134 and this spec):
- Standard 3 item 4 (target windows): the heading names what and how many; "None chosen yet" / "N chosen" on an "up to"
  window; "Cast with no target" as the second button until a pick; a modal spell's every target window headed by its
  mode's words (items 3-4).
- Standard 4 item 1 (windows point at their card): the gap is measured from a leaning card's rotated outline (item 11).
- Standard 4 item 3 (confirming): "Choose X" opens at 0, beside the starting bid (item 2).
- Standard 5 item 5 (a readable pile): the X coin stays on the card, 8 px clear of the side column (item 5).
- Standard 5 item 6 (the Next label): the verb line, targets with whose in their owner's colour, "a copy of …", and
  Resolve shown only with the label (items 7 and 10).
- Standard 5 item 8 (the other player's cast): their red edge from the first frame (item 6).
- Standard 6 item 10 (a card with no picture): on the table its name on its colour and its keyword marks, no printed
  words, no popup; the stack and the close-up keep the words (item 9; replaces Decision 95 S4 A and Decision 98 S5 A
  for table faces).

Items 1, 8, 12 and 13 need no standards edit (item 8 is what Decision 125 already says).

## Open questions for the owner

1. **The count on an exact-number target window.** Decision 134 Q3 gives "None chosen yet" / "2 chosen". The build's
   default: those words on a window that allows fewer than the most ("up to", "any number"); a window that needs
   exactly two targets keeps "1 of 2" (Standard 3 item 6; 0264's Brainstorm "2 of 2 chosen").
2. **"a instant" mended in the worker or in Forge.** Ten Forge card scripts carry the typo. The build's default: the
   worker's words cleaner mends that article only (no Forge patch, so no VEND-002 question); the owner may prefer a
   Forge patch of the ten scripts instead.
3. **Bonesplitter's row.** Canvas 65 drew "Cast Bonesplitter. Equipped creature gets +2/+0." without "Equip [1]", which
   the card also prints. The build's default: the card's whole words, so the row reads "… gets +2/+0. Equip [1]".
4. **A picture-less card in a window's small picture.** Decision 134 Q9 is for table faces; small pictures in windows
   keep their small printed words today. The build's default: unchanged, with item 12's whole name.
