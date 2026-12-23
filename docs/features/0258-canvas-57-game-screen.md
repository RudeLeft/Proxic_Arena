# 0258 — Canvas 57, the game screen: Tab order, windows that say what they ask, graveyard targets with the spell, and the faults found live

**Status:** **Approved by the owner 2026-12-21 (Decision 125, by prompt on Canvas 57).** Built (branch p0258), released in 1.118.0 (2026-12-22).

The drawings are the target: `local/notes/phase-12/canvases/canvas-57-deep-dive-5/` (`index.html`, `section-*.png`, `shots/`;
the owner's answers in `ANSWERS.md`, which win wherever they differ from the drawing). The evidence for each item is in
`local/notes/phase-12/deep-dive-5/A-live/A-live.md` (games, shots, the code named) and `B-browsers/B-browsers.md` (C1, Tab).

Built beside specs 0259 (pages and Lobby) and 0260 (tests, code, server). **This spec owns** `frontend/src/battlefield/**`
(GameScreen, Board, CardBadges, NextLabel, the window files, `layers.ts`, `game.css`, `battlefield.css`), the worker's
question and word code for items 4, 12.7, 12.9-12.11, `docs/architecture/RULES_COVERAGE.md` and
`docs/standards/PHASE_12_APPROVED_STANDARDS.md`. It does not edit `frontend/e2e/match-helpers.ts`, `groups-driver.ts`, or
existing tests spec 0260 rewrites (new tests go in new files); spec 0260's screen-reader sweep and tidy-up in these files
come after this spec is merged.

Every gate is a test of what a player sees (words, numbers, pictures, places), never a hidden word or attribute
(TEST-014), and fails on 1.117.0's code (TEST-004). Tight code: only what an item says.

## Items

1. **Tab order on the board** (S1 A). *Today:* cards are reached in the order they arrived (`Board.tsx` `cameInOrder`),
   so Tab jumps between rows and changes from game to game. *After:* screen order, row by row, top to bottom, left to
   right; the plate column and act button still come first. *Gate:* a real board in a browser at 1920 x 1080: Tab through
   the cards; each focused card's place is right of, or below, the one before.
2. **A choice that can't be picked** (S3 A). *Today:* Cryptic Command with nothing on the stack lists three choices;
   "Counter target spell" is missing without a word. *After:* it stands in its place greyed, can't be clicked, with "No
   spell to counter" (any modal card: the reason the mode can't be chosen). *Gate:* a worker game, Cryptic Command with an
   empty stack: four rows, the counter row's words and reason shown, a click on it changes nothing; with a spell on the
   stack it is pickable.
3. **Space Beleren's sectors** (S4 A). *Today:* names repeat ("their Warrior Token, their Warrior Token") and each
   creature is asked in its own window (12 in a row). *After:* repeats grouped ("6 Warrior Tokens"); one window per player
   puts all their creatures in sectors, its answers handed to the engine one at a time. **First** check that the engine
   allows it; if not, build only the grouping and tell the owner before release (Decision 125). *Gate:* a worker game with
   Space Beleren and 12 creatures: one window per player (or, under B, grouped lists), every creature ends in the sector
   chosen.
4. **The Next label never disappears** (S5 B). *Today:* short of room it shrinks, then says "→ 3 targets", then is not
   drawn (`NextLabel.tsx` `FITS`). *After:* it shrinks and wraps, names always shown; at the smallest words it shows the
   first line of names; pointing at it shows every target in a note. Never a count, never gone. *Gate:* a plate tall
   enough to leave the least room: the label is drawn, its words contain the first target's name and no digit count, and
   its note names every target.
5. **The picked attacker over the steal tether** (S7 A). *Today:* the tether (`LAYER.light`) cuts across the picked
   attacker. *After:* a picked attacker stands one step above the raised cards (`LAYER.raised + 1`), over the tether and
   the wash. *Gate:* a board mid-tether with the attacker picked: the element at the attacker's name and power is the
   attacker, not the tether.
6. **Graveyard targets with the spell** (S13 C). *Today:* targets stand at 0.65 in the strip by the plate. *After:* while
   the spell waits, it steps down to its 1.5 size and its targets stand beside it at table-card size, labelled whose
   graveyard; three fit inside the big spell's space, four or more overlap with each name bar showing; no row moves and
   nothing new is covered. When a question lets you pick a card under the spell, the targets go back to the strip for that
   moment. *Gate:* at 1920 x 1080 and 2560 x 1440, two, three and five targets: each target's size equals a table card's,
   every name bar shows, no target overlaps a table card or a plate.
7. **No hover note that repeats the button** (S14 A). *Today:* "Next / To attacks" has the note "Next / To attacks" (also
   To damage, To your main phase, Your turn next). *After:* no note when it only repeats; notes that add something stay.
   *Gate:* pointing at the button in each of those moments shows no note; at "Nothing can attack, so this goes on to Main
   2." it shows.
8. **The attacker list says it once** (S15 A). *Today:* "Choose attackers, then what they attack." twice. *After:* once.
   *Gate:* the window's visible text holds the line once.
9. **Paid circles show the land** (S16 A). *Today:* a spell's paid plain circle is a pale dot with a glow. *After:* the
   paying land's symbol, as abilities (`AbilityPaying.tsx`). *Gate:* Hill Giant paid with a Mountain and a Forest: the two
   paid circles show the red and the green symbol pictures.

**Section 12, the game screen's fixes:**

10. **Choose X** (12.1, owner's version). *Today:* "Fireball deals X damage… You can make one mana.", "Costs R", PASS
    takes the card back, Esc does nothing (`GameScreen.tsx` `passWordFor`, `CANCEL_KINDS`). *After:* the card's words
    alone; "You have 7 mana" under the picker; "Cost:" and the symbols for the X picked ("Cost: 6 W"), changing with X;
    the second button "Back to your hand", and Esc does the same. *Gate:* Secure the Wastes with 7 mana: X = 6 shows
    "Cost:" with the 6 and W symbols; Esc returns the card to the hand.
11. **The name window stays put** (12.2). *Today:* it jumps 422 px left and 689 down on the first letter (`GameWindow.tsx`
    re-places on each height). *After:* it keeps its place while you type. *Gate:* type into Pithing Needle's window: its
    top-left corner does not move.
12. **The damage window clear of its cards** (12.3). *Today:* at 125% it covers your own attacking Serra Angel. *After:*
    clear of every card it deals with. *Gate:* 1536 x 864 at 1.25, Yargle blocked: no card of the fight under the window.
13. **Numbers off the name bar** (12.4). *Today:* pick and damage gems cover names ("izzly Bears"). *After:* on the
    picture. *Gate:* each gem's box does not overlap its card's name bar; the full name reads.
14. **Both rings on an attacker you can click** (12.5). *Today:* Kenrith loses the orange ring on its own page. *After:*
    orange ring and gold glow both. *Gate:* the attacker's drawn ring has the orange and the gold colours.
15. **The hand clear of Chat & Log** (12.6). *Today:* 6 px overlap at 1280 x 720 at 1.5. *After:* the hand starts clear.
    *Gate:* at that size, the button's and the first hand card's boxes do not meet.
16. **Invasion of Zendikar answered for you** (12.7 A). *Today:* "Choose which effect applies" with two rules texts.
    *After:* no window; the battle enters with its defense counters and the protector chosen, as the rules make both
    happen. Only this battle pair; other "which first" questions still ask. Written in `RULES_COVERAGE.md` as an answer
    given without asking. *Gate:* a worker game: casting Invasion of Zendikar asks no replacement question, the battle has
    3 defense counters and its protector.
17. **The act button names the window's question** (12.8). *Today:* "Choose from these", "Make a choice" (`CardTrays.tsx`,
    `GameScreen.tsx` `yourMoveWords`). *After:* "Split these into 2 piles", "Search your library", "Assign 9 damage",
    "Which resolves first?". *Gate:* each of those windows: the act button's second line is the window's question.
18. **Fact or Fiction's words** (12.9). *Today:* "Chooser:". *After:* "Split these into two piles" and "Choose a pile".
    *Gate:* both seats read those titles.
19. **Foretell** (12.10). *Today:* "Pay 2 for Saw It Coming's ability", "Ability", "Ability not used (Esc)". *After:* "Pay 2
    to foretell Saw It Coming", the big card "Foretell", the button "Not foretold (Esc)". *Gate:* those three words on
    screen.
20. **Morph** (12.11, owner's version). *Today:* the reminder text in parentheses. *After:* "Cast face down · 3 mana" with
    the hint "A hidden 2/2. Turn it face up later for its morph cost." *Gate:* Exalted Angel's choices show those words.
21. **Trigger tiles named** (12.12). *Today:* only 1 and 2 (`TriggerWindows.tsx` `OrderTray`). *After:* each tile's card
    name under it. *Gate:* Soul Warden and Nadaar's tiles show their names.
22. **No lone "…"** (12.13). *Today:* Nadaar shows only "…" (`CardBadges.tsx`). *After:* with room for one mark, the first
    mark shows. *Gate:* Nadaar, just arrived: its Vigilance picture shows.
23. **The report window: last 10, the rest named** (12.14, owner's version). *Today:* "1 earlier · in the play log".
    *After:* the last 10 entries; the older ones named in the footer: "Earlier: Ponder and Opt — in the play log". *Gate:*
    12 entries: 10 rows shown, the footer names the 2 older cards.

**Checked faults:**

24. **Land row on a tap** (N8). *Today:* foretell's tap moved untapped piles and threw the tapped group from the left edge
    to the right. *After:* the tapped group stays far left and closes up; untapped piles keep their places (Decision 123).
    *Gate:* tap two of four lands: untapped piles' places unchanged, tapped ones at the row's left.
25. **A hover note follows its card** (N10). *Today:* "Also on this card" stayed while Nadaar slid. *After:* it closes, or
    moves with the card. *Gate:* point at a mark, make the card slide: no note left where the card was.

**Recorded, not built:** S6 (See all, as today); N5 (Gideon's -4 colour, by design); N9 (Decision 86 F-C). Notes N4 and
N13 (screen-reader words) fall under Decision 125's "no screen-reader work".

## Proof

Each gate above, as a vitest render of the real game screen or a browser game; items 2, 3, 16 also as worker games (a
Lab scenario where one fits). One real-click game at 1920 x 1080 and one at 125% covering items 6, 10-15, 24, looked at by
eye (TEST-011, TEST-012).

## AGENTS rules to change, in the same change as the code

- **UI-009:** the list gains the picked attacker one step above the raised cards (item 5), approved here.
- **UI-017:** add "a note that only repeats the control's own words is not drawn" (item 7).
- **UI-014:** none expected; item 22 keeps the one sigil language.
- `PHASE_12_APPROVED_STANDARDS.md`: the Next label (item 4, replacing "then says its targets as a count… then is not
  drawn"), graveyard targets (item 6) and the Tab order (item 1), each marked Decision 125, as built.

## As-built note

Built on branch `p0258`, item by item; each item's test fails with its fault put back (TEST-004).

- **Item 3 (Space Beleren):** grouping only. The engine asks each creature's sector one at a time (Forge's 704.5u
  handling calls `chooseSector` per creature, and the server takes one answer per question), so one question for all
  is not possible without changing the engine. The window now names the creatures grouped ("their 6 Warrior Tokens,
  your 2 Grizzly Bears, your Savannah Lions").
- **Item 13:** the pick and damage gems moved onto the picture's right middle and shrank to 0.19 of the card's height
  (was 0.34) so they meet neither the name bar nor the target pointer.
- **Item 18:** "Split these into 2 piles": Decision 102 writes numbers as digits ("one" aside).
- **Item 22:** with room for one mark, the first shows; its hover note ends "Also on this card: …", naming the marks
  that did not fit.
- **Item 23:** the footer reads "Earlier: Ponder and Opt, in the play log" (a comma: the wording check keeps dashes
  out of our sentences).
- **Item 24:** beside other permanents, a tapped group that would have carried on right of the spot now overlaps
  itself at the row's far left (down to 0.05 of a card), the last untapped land keeping half of it showing; the
  layout tests that held "carries on right" and "a sliver of every tapped card" now hold this.
- **Item 6:** the front spell or ability's graveyard targets stand with it (`effects.ts` `withSpellBoxes`); exile
  targets, and any target while a card under the column may be chosen, stay in the strip.
- **Item 15:** below 1080 tall the corner buttons keep 1080's size, so the room kept for them does too; where that
  leaves too little room to keep the hand centred, it is centred right of them.
- **Item 12:** the damage window keeps every attacking and blocking creature, and every damage target, clear.
