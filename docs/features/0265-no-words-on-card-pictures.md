# 0265 — No words over card pictures, and the trigger popup

**Status:** **Approved by the owner 2026-12-22 (Decisions 132 and 133, by prompt on Canvases 63 and 64; the copy mark
from Decision 131 Q6).** Built on branch `p0265` (2026-12-22), not released. See the As-built note at the end.

The drawings are the target: `local/notes/canvases/canvas-63-no-words-on-cards/` (index.html, v2; Q1 and Q3-Q5),
`local/notes/canvases/canvas-63-result/` (the choices drawn into real screenshots) and
`local/notes/canvases/canvas-64-trigger-popup/` (index.html and `analysis.md`: every place words cover a card to
explain a trigger or ability, with the code that draws each). Decision 132 Q2 B's bottom strip is dropped by
Decision 133 and is not built.

## The standard

**No words are drawn over a card's picture.** What those words told a player is still on screen: in the Next label,
in a note beside the card when it is pointed at, as a mark, or under the card. A card's frame (its name bar and foot
bar on table cards), numbers and picture marks, and the words a card shows when it has no picture, stay
(Decision 132 Q4 A, Q5 A).

## What a player sees change

### 1. A modal spell on the stack shows only its picture; the Next label names the chosen modes (Decision 132 Q1 B)

**Game example:** Pat casts Cryptic Command choosing "Counter target spell" and "Draw a card", aimed at your
Lightning Bolt. The Cryptic Command card on the stack is its picture alone, no mode lines. The Next label reads
"NEXT / Pat's Cryptic Command", then "◆ Counter target spell." and "◆ Draw a card." in the card's own words, then
"→ Lightning Bolt", in Pat's red.

- The mode lines on the stack card go (`SpellMarks.tsx` `ModeLines` and its looks; replaces spec 0100 item 2).
- A long mode (Collective Brutality's first) ends after two lines with "…"; pointing at the Next label shows it whole,
  as it already does for a long target list (`NextLabel.tsx`, `fitOf`).
- A modal spell lower in the stack names its chosen modes in its note when pointed at (item 3's note look).
- The close-up still lists every mode.

**Acceptance check:** a Board test with Cryptic Command (two modes chosen) on the stack: the stack card shows no
mode words, the Next label shows both chosen modes' words and the target, in the caster's colour, from both seats;
a Collective Brutality mode longer than two lines ends in "…" and pointing at the label shows it whole. Fails today
(the modes are on the card). One real game: `match-stack-read` (or the e2e that casts Cryptic Command today) reads
the Next label's mode words instead of the card's.

### 2. The orange TRIGGER / ABILITY panel goes from all three places (Decision 133)

**Game example:** you cast Grapeshot as your third spell; its storm trigger goes on the stack wearing Grapeshot's
picture, whole and clean. You equip Bonesplitter: while you pay, the Bonesplitter card under the pay window is clean
too, and the pay window already says what you are paying for.

The panel (`.bf-stack-words`) goes from:
1. a trigger or ability **on the stack** (`Board.tsx`, the stack card);
2. the same card **as it leaves the stack** (`Board.tsx`, the leaving "ghost" drawing, which copies the stack card);
3. the **ability's card while it is paid for** (`AbilityPaying.tsx`), for the payer and for the other player.

The close-up keeps the full words ("Triggered ability, on the stack", "Does: …"); the Next label still names the
top item ("Your Grapeshot's trigger"). A stack card with no picture (a missing picture, or a trigger with no card
such as the Monarch's) keeps its plain card face with its name and "Trigger"/"Ability" in its bars: there is no
picture under those words (Decision 132 Q5 A).

**Acceptance check:** Board tests for each of the three places: the card shows no words over its picture (the
picture area holds no text; the name bar is the frame and stays). Fails today on all three. One real game with a
storm trigger and an equip: a screenshot of each place, looked at (TEST-011).

### 3. The popup: pointing at a trigger or ability explains it (Decision 133)

**Game example:** you rest the mouse on the storm trigger on the stack (or reach it with Tab). Beside it, toward the
table, a popup opens: a small grey capital heading "TRIGGER", then "Your Grapeshot's trigger" in gold, then the
game's own words: "Storm (When you cast this spell, copy it for each other spell that was cast before it this turn.
You may choose new targets for the copies.)". Its pointer aims at the card. Move the mouse away and it closes. Your
opponent's equip on the stack: heading "ABILITY", "Pat's Bonesplitter's ability" in red, "Attach to target creature
you control."

- **The look:** the side column's boxes (the Next box): dark face, thin edge, 12 px corners; a small grey capital
  heading; the name in the Next label's words, gold for yours and red for theirs; the game's words below with mana as
  symbols (Standard 3 item 1: the card's own words, never the engine's bracketed notes). Drawn at the Next box's
  on-screen size.
- **The heading:** TRIGGER, ABILITY, or the keyword the game names (for example FORETELL, as spec 0258 item 19 names it
  today).
- **The pointer:** the windows' notch on the popup's edge, aimed at the card, its tip 8 px clear of the card (the gap
  of Standard 4 item 1).
- **Where it opens:** beside the card toward the table (left of the stack), its middle level with the card's middle;
  never over the card, the side column or the Next label; if there is no room it moves along that side, never across
  them. It closes when the mouse leaves or the focus moves.
- **When:** on pointing and on the Tab key's focus, not on a click or a touch (Standard 2 item 12). It holds no
  buttons and never takes the pointer.
- **Not on the paying card:** while its player pays, the pay window explains it; the card being paid for has no popup
  (the pointer passes through it, spec 0262).
- **Tucked triggers (Decision 133 C):** nothing marks a trigger tucked behind its own spell; the popup and the Next
  label tell them apart.

**Acceptance check:** a Board test points at a trigger, an ability and (tucked) a trigger behind its spell, and at
each with Tab: the popup shows the heading, the name in the owner's colour (gold yours, red theirs, read from both
seats) and the words with mana symbols; its pointer's tip is 8 px (in the game's 1080 units) from the card; its box
overlaps neither the card, the side column nor the Next label; it is gone after the mouse leaves. Fails today (the
note names only the card). One real game at 1920 x 1080 and 2560 x 1440 points at the storm trigger with the real
mouse and reads the popup.

### 4. One note look for notes about a card (Decision 133, amends Standard 2 item 12)

**Game example:** pointing at a card in List choices, an opening-hand card, a card in the pile viewer or the
library's top card shows its note in the popup's look, with the pointer aimed at that card; pointing at the gear,
a plate's name or the act button keeps today's note look.

- Every mouse-rest note that points at the card it is about uses item 3's look: choice lists, the opening hand, the
  pile viewer, the library top card and every stack card (a spell's note names it; a modal spell's adds its chosen
  modes). Notes that are not about a card keep their look.
- Built once, in the one note drawer (`ControlNote.tsx`, `ControlNotes`), as a second look chosen by whether the note
  is about a card; no second note system.
- **The standards edit:** Standard 2 item 12 ("One note") gains: "A note about the card it points at (choice lists,
  the opening hand, the pile viewer, the library top, the stack) is drawn in the trigger popup's look, the side
  column's box with a heading, the name in its owner's colour and a pointer 8 px clear of the card (Decision 133,
  spec 0265); other notes keep the sigils' note." AGENTS UI-017 is unchanged (the one note, `noteAttrs`).

**Acceptance check:** a Board or window test per family (choice list, opening hand, pile viewer, library top, stack):
the note shown on pointing and on Tab has the popup's look and a pointer aimed at its card; the gear's note keeps the
plain look. Fails today (no pointer on any card note).

### 5. Four smaller word marks go (Decision 132 Q3 A; amends Standard 7 item 4)

| # | Today | After | Acceptance check |
|---|---|---|---|
| 5a | The library top card's name on a dark band across its small picture (Courser of Kruphix, Future Sight; `LibraryTop.tsx`) | The picture is clean; its name is in its note on pointing ("Grapeshot / Top of your library"), in item 4's look | Board test: the top card's picture holds no words; pointing shows the name note. Fails today |
| 5b | A rare counter's word on its badge ("quest 3", "ice 1"; `CardBadges.tsx` `counterWord`) | The badge keeps its number with a plain counter picture instead of the word; its kind is named on pointing ("3 quest counters", already true) and in the close-up | Board test: a quest counter's badge shows "3" and a picture, no word; pointing names the kind. Fails today |
| 5c | Opening-hand tags at a card's foot: "Goes back", "✓ Starts on the battlefield", "Start on the battlefield?" (Leyline; `OpeningHand.tsx`) | A card going to the bottom keeps dropping and darkening, plus a small "to the bottom" mark; a card picked to start on the battlefield gets the gold tick gem used for every other pick; the question ("Which cards start on the battlefield?") moves to the window's line above the hand | Window test: no words on any opening-hand card; the bottom mark and the gold gem show on the picked cards; the window's line asks the question. Fails today |
| 5d | "Not playable yet" on a card's picture in Deck Depot (`DecksPage.tsx`) | The words move under the picture, into its name line, in red, and the picture is greyed a little | Page test: the picture holds no words; the name line ends in red "Not playable yet"; the picture is greyed. Fails today |

**The standards edits:** Standard 7 item 4 says the mark sits under the greyed picture in the card's name line
(Decision 132 Q3 A, spec 0265), replacing "a red 'NOT PLAYABLE YET' tag"; the Lobby's card and the red line under the
deck's name are unchanged. Standard 6 item 5's "Counters as pictures (rare kinds as a word)" becomes "Counters as
pictures (rare kinds as a plain counter picture, named on pointing)".

### 6. The copy mark becomes a gold-rimmed picture mark (Decision 131 Q6 item 5, Decision 132; A-10)

**Game example:** Grapeshot's storm copies sit on the stack as "×5". The copy mark (two overlapping cards) sits in
the gold-rimmed square spec 0079 describes (0076's "something the card is" badge), up on the picture, so it reads as
a badge and hides no printed word ("Storm" is no longer covered by a black block).

- `Board.tsx` `CopyMark` (`.bf-copy-on-stack`) gets its gold-rimmed square backing and moves off the card's printed
  text box onto the picture. The split second and can't-be-countered marks keep their place above a copy's mark
  (spec 0083). The casting card's copy mark (`CastingCard.tsx`) gets the same look.
- On an art-crop card, where it already looks right, it stays where it is.

**Acceptance check:** Board test with a copy on the stack: the mark has its gold rim and its box lies within the
picture, not over the card's lower third where the printed text is. Fails today. A screenshot of a full-picture and
an art-crop copy, looked at.

### 7. What stays (Decision 132 Q4 A and Q5 A)

The name bar and foot bar on table cards; numbers and picture marks (counter numbers, X=6, ×3, the stack's order
numbers, a suspended card's time, the copies coin, mana symbols, split second and can't-be-countered marks); the
words a card shows when its picture is missing or fails to load. Also unchanged, from Canvas 63's list: a changed
cost in mana symbols over a pointed hand card's cost, "Open pile" on the fan's card back, "Paused" under the
"Resolves in" coin. No test changes for these beyond keeping today's.

## Rules (ARCH-007)

**Presentation only.** No choice, timing, legality or zone changes: modes are still chosen by the caster as the spell
is cast (700.2a, 601.2b) and are only moved from the card to the Next label; an ability on the stack still has the
text of the ability that created it (602.2a, 405.1), now read in the popup and the close-up instead of on the card.
Numbers read from the Comprehensive Rules of 2026-11-06 on disk. RULES_FIDELITY row: 0265, Faithful.

## Hidden information (HID-001, HID-005)

The popup and the Next label draw only what that seat's board already holds; nothing new is sent.

- **On the stack** the stack is a public zone (400.2): both players already receive a trigger's or ability's words and
  a spell's chosen modes (today's orange panel and mode lines show them to both). The popup and the Next label show
  the same words to both seats. Where a seat's stack item carries no words (the worker sends none), its popup shows
  the heading and the name only, never a guess.
- **While an ability is paid for**, the other player today gets the card's name and never the ability's words
  (`leaving.ts`, `does: null`), shown in the orange panel as "ABILITY / Bonesplitter". With the panel gone and no
  popup on the paying card, the other player sees the clean card and nothing names it until it is on the stack, a
  moment later, where the Next label and the popup name it. Less is shown, nothing more: no leak. (Open question 2.)
- **The opening hand, the pile viewer and the library top:** a note names a card only on the screen of a player
  allowed to see it, as today's notes do; the look changes, not who sees it. Checked from both seats (HID-003).

## Checks

Per the lean testing brief (2026-11-15): each item's narrowest test, failing first on today's code (TEST-004); one
real-click game for the popup and the Next label's modes (TEST-012); vitest, tsc, lint, `ci/check-notes.mjs` and the
other `ci/check-*.mjs` checks; the e2e specs that read the stack card's words, the mode lines, the opening-hand tags
or Deck Depot's mark move to what a player now sees (the Next label, the popup, the marks). Before and after
screenshots at 1920 x 1080 of each item, looked at before the owner is told (TEST-011). Tests read what a player
sees (TEST-014); no screen-reader words (Decision 125). The standards edits in items 4 and 5, and Standard 5 items 5,
6 and 9 (no words on a stack card or a paying card; the Next label names a modal spell's chosen modes), go in with the
build, marked Decisions 132-133 and this spec.

## Open questions for the owner

1. **A spell's popup heading.** Decision 133 gives TRIGGER, ABILITY or the keyword. A spell's note on the stack also
   takes the popup look (item 4); its heading is not decided. The build's default: no heading, the spell's name (and a
   modal spell's chosen modes), unless the owner picks one (for example SPELL).
2. **The other player while an ability is paid.** Today they read "ABILITY / Bonesplitter" on the card; after this
   spec the card is clean and nothing names it until it rises onto the stack. The build's default: as Decision 133
   says, nothing (Canvas 64 analysis, doubt 3).

## As-built note (branch p0265)

Both open questions took their written defaults: a spell's popup has no heading (its name, and a modal spell's chosen
modes); the other player sees the clean card while an ability is paid, nothing names it until it is on the stack.

- **1, modes:** `ModeLines` and its looks are gone (`SpellMarks.tsx` keeps `chosenModes`/`modeLines`). `nextSaid`
  carries the chosen modes; `NextLabel.tsx` draws each after a gold "◆" (`.gs-next-mode`), cut after two lines by the
  browser (`line-clamp`); a cut mode makes the label's note name it whole (the note's words keep their line breaks). The
  note's "only repeats" rule no longer counts words cut off from sight (`ControlNote.tsx` `textOf`). A lower modal
  spell's popup lists its chosen modes. F-0265-1; `match-modes-doing.spec.ts` reads the Next label.
- **2, the panel:** gone from the stack card, the leaving drawing (its `kind`/`does` fields dropped) and
  `AbilityPaying.tsx` (its `does` field dropped, and `leaving.ts` no longer carries it); `.bf-stack-words` and its
  shadow token removed. F-0265-2. The e2e that read the panel (`match-ability-pips`, `match-what-happened`,
  `match-small-fixes`) read the popup now, or no longer measure against it.
- **3 and 4, the popup and one note look:** `cardNoteAttrs` (a heading, the name, whose card, the words) marks a note
  as about a card; the one `ControlNotes` (given the viewer's seat) draws it as `CardNote`: the Next box's look at the
  side column's scale (250 px wide before scaling, 300 at 1080), the windows' notch on the edge facing the card, placed
  by `cardNotePlace` (beside the card toward the table, its middle level with the card's, slid up or down to stay on
  the screen, the other side if its own has no room; never over the card, `.bf-rail` or `.gs-next`; for a card on a
  plate it stands off the plate, level with the card). Used by the stack (every card: the Next label's words in the
  owner's colour), choice lists (`cardNote`, `BigCard`), the opening hand, the pile viewer and the library top.
  F-0265-3 (both seats, Tab, the tucked trigger, no words sent, the placement at 1920 x 1080 and 2560 x 1440) and
  F-0265-4 (each family, and the report coin keeping the plain note). `noteOf` in `match-helpers.ts` reads either look.
- **5a:** the top card's name band is drawn only when it has no picture; its note says "Grapeshot / Top of your
  library" ("Top of Pat's library" for theirs). F-0265-5a.
- **5b-5d:** built as the table says (`CardBadges.tsx` plain counter picture, `OpeningHand.tsx` bottom mark and gold
  gem with the question in the window's line, `DecksPage.tsx` red "Not playable yet" in the name line under a greyed
  picture); `fixes0265marks.test.tsx`, `fixes0265decks.test.tsx`. **Found:** the 5b row quoted the pointing note as
  "Quest counters / 3 on Young Wolf"; the note the game draws (the counter's own note, unchanged) says "3 quest
  counters", as Canvas 63's result draws it (the row now says so).
- **6, the copy mark:** a gold-rimmed square (`--c-gold-line` edge on `--c-sigil`), the two-card picture inside at 72%;
  on a whole card it sits up on the picture (`.bf-copy-on-picture`, 0.13 of the card's height down), on an art-crop
  card it stays low; the casting card's mark has the same look (`.gs-cast-copy-on-picture`). F-0265-6.
- **The real game:** `match-no-words-0265.spec.ts` (a real game page on stack C, the guest's board said again with the
  stack entries in the worker's shape, the real mouse): the storm trigger's and the other player's equip's popups at
  1920 x 1080 and 2560 x 1440 (tip 8 px clear, over neither the card, the side column nor the Next label, gone on
  leaving), Cryptic Command's modes in the Next label, the copy mark, the library top's note, the quest badge, and the
  opening hand's bottom mark and tick gem on clean cards; `pages-0259.spec.ts` item 9 photographs Deck Depot's "Not
  playable yet".
  Screenshots in `local/notes/p0265-shots/` (the CI deck's pictures are plain colour cards).
