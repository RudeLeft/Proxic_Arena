# Owner decisions (after Phase 12)

The owner's numbered decisions since Phase 12 closed on 2026-12-22. Specs 0001 to 0307 and the phase papers named here are
under the Git tag `with-old-papers` (Decision 185; Phase 12's and 13's papers are there in `docs/history/phases/`). Phase 15's
paper and specs 0308 and 0309 are under `phase-15-papers`. The numbers carry on from Phase 12's record:
Decisions 1-129 are in `DECISIONS_1_TO_129.md` beside this file (closed, never edited), and the code and
specs cite them as "Phase 12 Decision N" or "Decision N". Each new decision is added at the end, never rewritten:
its number and title, who decided, when and how (by prompt, in chat), the owner's own words, what it approves, and the
canvas it answered (`CANVAS_INDEX.md`, beside this file). A decision approves only what it says; building it still
needs an approved spec (AGENTS "Current work").

**Next free numbers:** Decision 212; Canvas 128 (`docs/decisions/CANVAS_INDEX.md`); spec 0325.

**Replaced since.** A decision is never rewritten, so an older one can still say what no longer holds:

| Decision | What no longer holds | Now |
|---|---|---|
| 25, 26, 28, 57 | the other player's colour magenta; "something you lose" crimson | 64 |
| 30 | a × on each report | 63 |
| 33 | counts written as words | 102 |
| 33 | your own spell waiting 5 seconds, and pausing by itself | 199 |
| 41 D7 | no act button while a window holds the answer | 122 |
| 46 E3 | the words and arrows on stack cards | 61, 62, 64, 126 |
| 47 E4, 86 F-A | where the "Next" label stands | 123 |
| 50 | "+N" for what is folded away | 124 |
| 50, 51 | the marks' rim colours | 64, 65 |
| 51 D8b | the blue clasp between blockers | 56 |
| 54 item 1 | an engine change for Cancel at "Choose one" | 55 |
| 75, 90, 107 S1 | the Windows Deck Builder sending decks; linked computers | 168, 171 |
| 88 Q2 | the sideboard after Phase 12 | 89 |
| 92 Q4, 105 S6 | no Stickers row; coolness in words | 115 |
| 95 S4 | the face of a table card with no picture | 134 Q9 |
| 96, 97 | Phase 12 stays open | 129 |
| 109 | screen-reader words are kept | 125 S12 item 20: none at all |
| 125 item 24 | tapped lands always at the far left | 135, for a full row |
| 130 | the history index lists Phase 12 | 185 |
| 132 Q2 | a TRIGGER or ABILITY strip on the card | 133 |
| 134 Q8, Q10 | tapped lands at the left end in every game; the Next label says what the spell does | 135 |
| 136 | sound effects before the full audit | 174 |
| 137 Q5, Q6 | "Save" and "Save as a copy"; drafts in Deck Depot | 140 |
| 140 Q1 | only the owner sees the Deck Builder | 158 |
| 140 Q7 | any printing change restarts a deck's record | 155, for one made to print |
| 140 Q15 | a printing with no picture prints as a plain card | 141 |
| 140 Q18 | the Results Gallery | 142 Q2 |
| 140 Q19 | linked computers stay until the Windows app retires | 168 |
| 141 Q1, Q6, 155 Q4 | "pick" in the words about a printing with no picture | 188 |
| 144 Q2, Q3, 147 Q4 | the Admin page's card list and picture words | 157 |
| 144, 167 | the deck rebuild's panel; Deck Pictures | 170 |
| 150 Q1, 151 | filters 480 and deck 380 wide | 172 |
| 154 Q1 | "From a list" beside New deck | 161 Q2 |
| 175 | `docs/history/` is not edited | 185 |
| 176 | the owner sees any change to the Belt's history first | 177 |

---

## Decision 130 — after the close: the rules list, the history index, and deep dive 7

**Owner, 2026-12-22, by prompt.**

- **The one rules list stays** ("Keep the one rules list"): every new spec still adds its line to
  `docs/register/RULES_FIDELITY.md`, and `scripts/records/check-rules-fidelity.py` keeps requiring it; AGENTS ARCH-007's
  "(after Phase 12: the spec's own 'Rules' line)" is replaced to match.
- **The history index lists Phase 12** ("Add Phase 12"): one line in `docs/history/README.md`, the only edit to
  history's index, as Phase 11's close made; no history paper is changed.
- **Deep dive 7 now** ("Deep dive 7 now"), before the add-on: a live check of what the six deep dives saw only in code
  and unit tests — choice lists, the stack, casting, attachments, the pile viewer and picture-only cards' names in a
  real game; window placement and the act button at sizes other than 1920 x 1080; deep dive 3's rarely seen windows
  live. Findings go on a canvas for the owner before anything is built.

## Decision 131 — deep dive 7's findings (Canvas 62)

**Owner, 2026-12-22, by prompt, Canvas 62 shown in the browser pane.**

- **Q1 (A):** foretold Saw It Coming — not offered while a spell is on the stack, offered with nothing to counter
  (clicking it closes the menu). Find the cause with a scripted test game first, then fix: live when there is a spell
  to counter, greyed "No spell to counter" when not.
- **Q2 (sent on):** the modes drawn over a stack card. Shown a solid panel (A) and a list under the card (B), the owner
  asked: "can we deep dive a solution to remove the text overlay on all cards. Im not a big fan of it. we need a
  canvas" — Canvas 63 decides it.
- **Q3 (A):** the search window (Demonic Tutor) stops 8 px clear of the stack card it came from (Standard 4 item 1).
- **Q4 (A):** Brainstorm's put-back: "Put 2 cards from your hand on top of your library", gold gems on the picked cards,
  Done; then the order window so the player chooses which they draw first.
- **Q5 (A):** the act button's line draws mana symbols ("Reroll the 4 for [1]?"), never a raw code like `{1}`.
- **Q6 (A):** all nine smaller fixes: Esc closes List choices; specific act-button words instead of "Choose from these";
  Tab reaches opening-hand cards; Tab in List choices names the card and its note clears the option's words; the copy
  mark (follows Canvas 63); a clearer pointer to a buried stack card; the card being cast clears the stack's player
  picture; the catalog draws windows at the real screen scale and the Discard act button at the shared size; the dice
  test's fixed 90-pixel limit measured in the game's own units.
- **Q7 (B, "Fix now"):** all 13 taste notes are fixed now, none named left out; each gets a drawn look on a canvas
  before it is built (Canvas 62's option text), those touching words on cards with Canvas 63.

## Decision 132 — no words over card pictures (Canvas 63)

**Owner, 2026-12-22, by prompt, Canvas 63 (v2 for Q2) shown in the browser pane.** Asked from Canvas 62 Q2: "can we
deep dive a solution to remove the text overlay on all cards. Im not a big fan of it." On Q2: "do we even need the
popups or boxes below cards? … you can disagree with me if you think they need to stay" (answered: the boxes go; the
mouse-rest note and the close-up stay, since a picture can't say which ability, which modes, what X or that it is a
copy); then "what if we kept the TRIGGER and ABILITY title like in option B but we make it fit the standard of the other
windows".

- **Q1 (B):** a modal spell on the stack shows only its picture; the Next label names the chosen modes in the card's
  words, then the targets; a long mode ends after two lines and pointing at the label shows it whole; a lower stack
  item names its modes when pointed at. Replaces spec 0100 item 2's mode lines on the card.
- **Q2 (B):** a trigger or ability on the stack: no words over its picture; a thin "TRIGGER" / "ABILITY" strip inside
  the card's bottom edge in the standard window look, beside the "Resolves in" coin; no extra height, nothing moved;
  the ability's words on mouse-rest and in the close-up. Replaces the orange panel.
- **Q3 (A):** all four smaller marks go: the library top card's name band (name on mouse-rest); a rare counter's word
  (a counter picture, its kind on mouse-rest); the opening-hand tags (a "to the bottom" mark and the gold tick gem,
  the question in the window's line); "Not playable yet" moves under the greyed picture in Deck Depot (amends
  Standard 7).
- **Q4 (A):** the name bar and foot bar on table cards stay (the card's frame, not its picture).
- **Q5 (A):** numbers and picture marks stay, and so do the words a card shows when its picture is missing or fails.
- The copy mark (Decision 131 Q6) is drawn as a picture mark, not over the card's words.

## Decision 133 — the trigger and ability popup (Canvas 64)

**Owner, 2026-12-22, by prompt, Canvas 63 result and Canvas 64 shown in the browser pane.** On the strip: "Whats the
point of the trigger strip? if you hover over the card it tells you what triggered right?" (today it does not: the
note on a stack card names only the card). Then: "i want a full analysis of the stack cards and anywhere a text overlay
is put on a card to explain the trigger or ability because i want to replace it with a standard … we remove the
trigger/ability pill from the bottom of the card … the popup should look like the one in the screen shot but it should
point at the card".

- **The standard:** a trigger or ability is never explained with words on its card. The orange "TRIGGER" / "ABILITY"
  panel goes from all three places it is drawn: the stack card, the same card as it leaves the stack, and the ability's
  card while it is paid for. Decision 132 Q2 B's bottom strip is dropped (never built).
- **The popup (owner: "Yes, this popup"):** resting the mouse on the card (or Tab) opens a popup in the look of the side
  column's boxes (the Next box): dark face, thin edge, 12 px corners; a small grey capital heading (TRIGGER, ABILITY, or
  the keyword); the name in the Next label's words, gold for yours and red for theirs ("Your Grapeshot's trigger"); the
  game's own words for it. Its pointer aims at the card, the tip 8 px clear; it opens toward the table, never over the
  side column or the Next label, and closes when the mouse leaves. The close-up keeps the full words; the Next label
  still names the top item. While its player pays, the pay window explains it (no popup on the paying card).
- **One look (owner: "Only if it is pointing at a card it is relevant to"):** this popup look is the look of every
  mouse-rest note that points at the card it is about (choice lists, opening hand, pile viewer, library top, stack);
  notes that are not about a card keep their look. Amends Standard 2 item 12.
- **Tucked triggers (C):** nothing marks a trigger tucked behind its own spell (storm, cascade, "when you cast"); the
  popup and the Next label tell them apart.

## Decision 134 — the 13 taste notes (Canvas 65)

**Owner, 2026-12-22, by prompt, Canvas 65 (v2 for Q9, v3 for Q10) shown in the browser pane.** The taste notes
Decision 131 Q7 chose to fix now.

- **Q1 (A):** a permanent spell's row in List choices says the card's own words ("Cast Bonesplitter. Equipped creature
  gets +2/+0."); the last row starts at the left.
- **Q2 (A):** "Choose X" opens at 0.
- **Q3 (yes):** target windows name what and how many ("Choose up to 8 targets", "Choose a creature card"); the count
  reads "None chosen yet" / "2 chosen"; a line is said once; "Cast with no target" is a plain button until a pick.
- **Q4 (yes):** every target window of a modal spell uses that mode's words as its heading; "a instant" reads
  "an instant".
- **Q5 (yes):** the X coin stays on the stack card's corner, 8 px clear of the side column.
- **Q6 (A):** the other player's arriving spell wears their red stack edge from the start.
- **Q7 (yes):** the Resolve button and the Next label appear together; Resolve waits if needed (amends Phase 10
  Amendment 3's delay).
- **Q8 (no question):** tapped lands at the left end in every game, as Decision 125 already says; game 1 broke it.
- **Q9:** a table card with no picture shows its name on its colour and its keyword abilities as the usual marks, and
  no small printed words (replaces Decision 95 S4 A for table faces). Owner: "We dont need a popup we have the enlarge
  window" — no popup on it; clicking opens the close-up with its words. On the stack it keeps its words (Decision 100).
- **Q10 (A, then "What your spell does to it"):** the Next label says what the spell does, from the card's own words:
  "Pat's Counterspell / counters a copy of your Grapeshot", "Your Lightning Bolt / deals 3 damage to Pat's Serra
  Angel"; a copy is named "a copy of …"; targets coloured by owner (gold yours, red theirs); a card with no simple verb
  keeps the arrow; a modal spell keeps its modes line (Decision 132 Q1). How many cards get a clean verb is measured
  before building.
- **Q11 (yes):** a window's 8 px gap is measured from a leaning card's tilted outline.
- **Q12 (A):** small pictures in windows show the whole name on two lines; the foot shows only power/toughness.
- **Q13 (A):** dungeon rooms' words in full; the window grows.

*(2026-12-22, recording note: Q7's delay is spec 0086's Amendment 3, not a Phase 10 amendment; spec 0266 item 7 names it.)*
*(2026-12-23: Q8 and Q10's verb line were settled by Decision 135.)*

## Decision 135 — tapped lands on a full row, and the Next label's words (Canvas 66)

**Owner, 2026-12-23, by prompt, Canvas 66 shown in the browser pane.** Two things spec 0266's builder could not settle.

- **Q1 (B, untapped lands never move):** on a land row whose left is already full, a land tapped (or picked to pay)
  goes to the row's right end instead of the left; on a row with room it goes to the far left as before. Nothing the
  player did not tap moves. This amends Decision 125's "the tapped group sits at the row's far left" (spec 0258 item 24)
  for full rows; it is what the game already does, so spec 0266 item 8 builds nothing. Not chosen: A (tapped always at
  the left, the untapped piles sliding right) and C (room kept free at the left).
- **Q2 (B, the arrow everywhere):** the Next label keeps "→ <target>", now with whose it is and its owner's colour
  ("→ Pat's Serra Angel" red, "→ a copy of your Grapeshot" gold), for every spell. The verb line is not built: the
  measure found 1 targeted spell in 4 clean (24%; triggers 5%, activated abilities 32%) and 2 wrong lines in 50 read.
  This narrows Decision 134 Q10 to its naming half. Not chosen: A (the verb on the clean quarter, the arrow elsewhere).

## Decision 136 — the next phases: the Deck Builder in Arena first

**Owner, 2026-12-23, by prompt and in chat.** The owner proposed bringing the Deck Builder into Arena as its own page,
with a menu button next to Deck Depot. It is a new Arena page rebuilt from the Windows Deck Builder (a Windows program
can't run in a browser); a deck made there lands straight in Deck Depot, with nothing to send.

- **The Windows Deck Builder:** owner, "I will retire it when the one in arena works". It keeps working, and sending to
  Arena, until then.
- **Phase order** (owner, "make the deck build our next phase and push the others up a phase number"): **Phase 13 is
  the Deck Builder in Arena**; the owner's sound-effects phase becomes **Phase 14**; the full audit, refactor and
  security review becomes **Phase 15**. Every live mention of "Phase 14" for the audit now means Phase 15.
- **Gate 10 (the owner's play-through) and the jump check by hand** (Phase 12 Decisions 96, 97 and 129) move into
  **Phase 15** (owner, by prompt). The automatic jump tests keep running on every change.
- **Not decided yet:** the standing rules the page contradicts (AGENTS ISO-002 "permanently separate"; "Arena never
  fetches pictures from Scryfall while running"; "the server owns no card database") are amended when Phase 13's paper
  is locked, after its canvas. The research is in `local/notes/deck-builder-in-arena/`.

## Decision 137 — the Deck Builder page's first questions (Canvas 67)

**Owner, 2026-12-23, by prompt, one question at a time.** These shape Phase 13's paper.

- **Proxy printing and every printing stay** (owner, in chat): "the reason the desktop app shows all of the prints is
  because it is also used to print proxic decks. since this app is only used by my family i would like to keep that
  function." This replaces the research's advice to leave proxy printing out of the website.
- **Q1 the button:** A, its own "Deck Builder" button right of Deck Depot.
- **Q2 the layout:** B, Arena's own style: filters left (the Windows app's filters, same order), card pictures in the
  middle with a Pictures / List switch (List is one row per printing), the deck on the right.
- **Q3 printings in search:** B, one result per card; a click opens every printing of it to pick the one to play or print.
- **Q4 pictures:** B, a full copy kept on the server, for **every printing** (about 118,000; about 35 GB). Each is fetched
  once from Scryfall's PNG at a pace inside Scryfall's limits, turned into Arena's WebP pictures (close-up, table
  picture, art crop), and the PNG deleted. New sets are topped up as they arrive.
  **Printing a proxy deck** fetches that deck's PNGs, makes the print sheet from them, and the daily clean-up removes them.
- **Q5 changing a Depot deck:** C, two choices on save: "Save" changes the deck itself, "Save as a copy" keeps the
  original. Owner: "if you edit a deck it loses it record since its not the same deck anymore. There should be a notes
  that states this in case the player cares." So "Save" starts the record again at 0-0, and a note says so before
  saving.
- **Q6 unfinished decks:** A, saved as drafts in Deck Depot, marked "Draft", not pickable for a game until they pass the
  deck check. Owner: "there should be an autosave mechanism we dont want people to lose their work".
- **Q7 order:** B, the core first, then the extras one at a time; the Windows app retires after a "nothing missing"
  check. **Proxy printing is in the first version.** Extras the owner uses, after the core: comparison (2-7 printings
  side by side), several decks open as tabs, the Results Gallery, choosing the list's columns. The format filter, the
  Commander Game Changer filter, other-format checks and .json export: owner, "I still use theses but they can wait.
  we will need to rework the format and game changer filters. we can wait to the end to do these".
- **Still to amend when the paper locks:** AGENTS ISO-002; "Arena never fetches pictures from Scryfall while running";
  "the server owns no card database".

## Decision 138 — deep dive 8's findings (Canvas 68)

**Owner, 2026-12-23, by prompt, one question at a time.** Deep dive 8 (live check and code read at 1.121.0) is in
`local/notes/deep-dive-8/` (A-live.md, B-tidy.md).

- **Q1 clear fixes:** A, all eleven in one spec: the stack strip's note level with the strip pointed at (A-02); the gold
  main button keeps its gold on hover (A-03); the Tab ring on a stack strip outlines the strip only (A-04); Tab order
  through the stack strips in order (A-05); the discard cost's "(1 of 2)" line dropped (A-06); a picture-less card's
  hover close-up wraps its name and type instead of cutting them (A-08); tests read what players see, not the unused
  `stickerLabel`, `pileWords`, `latestText`/`wonText` (B-01); leftover screen-reader ids removed (B-02); speed curves
  from the shared list (B-05); the sticker ticket and Hall trophy on the icon sizes (B-06); the catalog's tapped-card
  line (B-08).
- **Q2 the stack's arrow mark:** keep "▼ 2 more" as it is, with no pointing note. Owner asked what a click does: it rolls
  the stack to show the hidden spells, so nothing stays hidden. An allowed exception to the name-every-item rule
  (Decision 128 stands).
- **Q3 other "more" wording:** A, both: the library search stops sending its hidden "Forest and 44 more" sentence; the
  play log's overflow line becomes "Lots more happened this round, too much to list here."
- **Q4 Fireball's target window:** B, "Chosen so far" names whose each card is, and a line says "Each target after the
  first costs 1 more mana." Owner: the chosen targets are a list, one per line, not a long sentence ("Chosen so far:
  RudeLeft's Grizzly Bears / RudeLeft's Benalish Hero").
- **Q5 four small taste items** (reminder text in List choices, the put-back and delve trays' extra words, pop-up row
  alignment, the X coin over the printed cost): owner, "This needs its own canvas broken down so we can make a decision
  on them". They go to **Canvas 69**, one question each.
- **Q6 one look:** A, all four: two button names for the two looks; the true minus sign everywhere; the game's close
  mark on every page and one drop-down arrow; "Remove a player" and the Admin invite asked in place like every other
  page question.
- **Q7 code tidy-up:** A, all eight in one spec (unused pieces, repeated helpers made one, the e2e relay shared, the
  hand-written UI scale and `/1080`s, stale number-word comments).
- **Q8 keep or remove:** A, keep the two unused server routes (commented "for a later format; no page reads it yet") and
  the two measuring scripts ("kept as evidence"); bring the main Proxic_Arena checkout up to date when no builder is
  working there.

## Decision 139 — deep dive 8's four taste items (Canvas 69)

**Owner, 2026-12-23, by prompt, one question at a time.** Decision 138 Q5 sent these to their own canvas.

- **Q1 reminder text in List choices (A-09):** B, a row leaves out reminder text in brackets (Rift Bolt reads
  "Suspend 1—{R}"); the close-up keeps the full text; reasons in brackets such as "(No spell to counter)" stay.
- **Q2 put-back and delve trays (A-10):** B, once every pick is made, "Choose them one at a time." and Pass go; Done is
  the only button (Pass sent the same answer as Done there).
- **Q3 card pop-up rows (A-11):** B, every row starts at the left (no empty cost space on rows without a cost).
- **Q4 the X coin (A-12):** A, it stays on the card's top-right corner (specs 0100, 0266; Decision 134).
- Canvas 69 corrected two lines of Canvas 68: Glacial Ray's splice is not a List choices row (it is offered while
  casting another Arcane spell), and Pass at the trays' last step does not cancel.
- Built with spec 0267.

## Decision 140 — the Phase 13 paper's open questions (Canvas 70)

**Owner, 2026-12-23, by prompt, one question at a time.** The questions are in
`docs/phase-13/PHASE_13_OPEN_QUESTIONS.md` (branch p13).

- **Where decks live (replaces Decision 137 Q6, "drafts in Deck Depot"):** owner, "the deck builder needs to track
  changes to decks. saves to decks are strored there. there should be a button or something that makes it obvious to
  push changes to the deck to deck depot. Deck depot should only be used to show real playable decks in arena once
  someone confirms in the deck builder that they want it to show in deck depot." Confirmed by prompt: the Deck Builder
  keeps every working deck (autosaved, changes tracked, unfinished ones included); Deck Depot shows only playable decks
  sent there with an obvious button ("Put in Deck Depot", passing the deck check); sending a changed deck either updates
  the Depot deck (its record restarts, with a note first) or adds it as a new one (Decision 137 Q5's two choices move to
  this button). Changes not yet sent stay in the builder; the Depot deck stays as it was (Q5: C).
- **Q1 who sees it while built:** B, only the owner until the core play-through (Gate A). Owner: "if its easier set it as
  an admin only feature since im the only admin. once its ready we make it accessible for all users".
- **Q2 live counts:** A, worked out in the player's browser (the card list downloads once per card update).
- **Q3 the first picture fill:** C, as fast as Scryfall's rules allow. Owner: "once the first pull is done it should
  [not] slow anything down. if you see issues with this let me know". The WebP conversion runs at low priority so games
  always get the processor first. It stops itself and says so on the Admin page below **50 GB** free.
- **Q4 a printing not fetched yet:** A, the server fetches that one picture there and then and keeps it.
- **Q6 sending while the deck is picked in a room:** A, the room takes the new list; a running game finishes with the
  old one.
- **Q7 what restarts the record:** A, any card change (main deck or sideboard); a new name or icon keeps it.
- **Q8 a shared deck:** A, look at it, or "Edit a copy" (a working deck of one's own); the owner's deck is untouched.
- **Q9 names and keeping:** A, no repeated names (the page suggests "Goblins 2"); working decks kept until deleted.
- **Q10 the print sheet:** B, every main-deck copy, then the sideboard, both faces of two-faced cards, **plus the tokens
  and Role sheets the deck makes**; paper **US Letter**.
- **Q11 the Fan Content / Scryfall notice:** C, none (owner's call: the site is private).
- **Q12 cards Arena can't play:** A, shown and marked "Can't be played yet", with an "Only cards Arena can play" filter
  that starts off.
- **Q13 several filter picks:** B, each pick a small removable tag under the picker (no "+3").
- **Q14 deck warnings:** A, at once beside the deck, and the full check again on "Put in Deck Depot".
- **Q15 a printing with no picture:** A, its name on its colour on the page; the print sheet prints a plain card with its
  name, cost, type and rules text.
- **Q16 the weekly new-values check:** A, Arena checks weekly and opens one GitHub issue (email), moving from the Windows
  app when it retires.
- **Q17 a trial before retiring:** B, none; retire once the "nothing missing" checklist is signed.
- **Q18 the extras' order:** A, comparison, deck tabs, Results Gallery, list columns.
- **Q19 retirement:** A, one release removes computer linking, the Account panel, the Admin Computers tab, sending, and
  Deck Depot's "Get the newest Deck Builder" box; decks already sent keep working.

## Decision 141 — printings with no picture, and rebuilding every Depot deck (Canvas 71)

**Owner, 2026-12-23, by prompt.** Replaces Decision 140 Q15. The owner's rule: "if there is a usable print that has a
picture we need to make the player pick from those … if someone wants to print it we need to let them know the one they
picked doesnt have an image and to pick a print that has an image." Today the 162 picture-less printings (of 118,467)
are all signed Art Series art cards; every playable printing, token and emblem has a picture. The rule matters for
brand-new printings Scryfall lists before their pictures. ("missing" / "placeholder" pictures count as no picture.)

- **Every card stays visible:** owner, "I still want players to see all of the cards scryfall has." A printing with no
  picture (the Art Series cards included) shows greyed and can't be added to an Arena deck or a print sheet.
- **Q1 the printings strip:** A, a picture-less printing is greyed, marked "No picture", and can't be picked; clicking it
  says "No picture — pick one that has one".
- **Q2 the default printing:** A, a card added without choosing gets the newest English paper printing that has a
  picture.
- **Q3 a pasted or opened decklist naming a picture-less printing:** A, swapped for a printing with a picture (the same
  set if one there has a picture, else the newest English paper one), and a note lists every swap.
- **Q4 a card with no picture on any printing yet:** A, allowed in working decks, shown by its name on its colour; "Put
  in Deck Depot" and printing wait until its picture arrives, with a note saying why.
- **Q5 decks already in Deck Depot:** owner, "Can we create a one time scripts that takes all of the decks that
  currently exist in proxic arena and recreate them … it will also fix an issue with cards that had webp copies
  converted from jpeg while we were developing … this will put everything in line with current standards." Confirmed:
  once the picture copy is filled, a one-time rebuild of every Deck Depot deck keeps its cards, name, icon, record,
  sharing and room picks, swaps any picture-less printing by the Q3 rule, and redoes every picture from the new
  PNG-made copies. A dry-run report of every deck and swap comes to the owner first, and the old pictures are backed up.
- **Q6 the print warning:** A, "Mogg Fanatic (PMEI 1) has no picture — pick a printing that has one", with that card's
  printings that have pictures right there; picking one updates the deck and prints.
- Canvas 70 Q15's plain printed card goes away: printing never goes ahead without a picture.

## Decision 142 — deck tabs, the size slider, and the search speed marks (Canvas 72)

**Owner, 2026-12-23, by prompt.**

- **Speed pass marks for search** (the Windows app takes 3-4 seconds for its filters): with the card file already kept
  by the browser, the filters are ready within 1 second of opening the page, and each filter click updates every count
  within 0.2 seconds, in Chrome, Edge and Firefox at 1920 x 1080. The first open after a card update may take longer;
  it is measured and shown.
- **Q1 several decks open at once:** B, the Windows app's deck tabs rebuilt inside the page (the + menu, a tab's menu,
  Close, Close Others, a mark on tabs with changes not yet in Deck Depot), after the owner asked for the pros and cons of
  deck tabs against browser tabs. Stays the second extra after the core (Decision 140 Q18).
- **Q2 big pictures:** A, with a slider: a card-size slider on the Pictures view replaces the separate Results Gallery
  (the Gallery extra is not built; the extras become comparison, deck tabs, the size slider, list columns). Owner:
  "Make sure its smooth at sizing the images no clipping or glitching." Its check: resizing by dragging the slider
  keeps every card whole (no clipped card, no jump, no flicker), measured frame by frame in the jump-check style.
- Asked and left as they are (owner's picks on which changes to draw): Undo and a "changes since Deck Depot" view are
  not added; .json export stays last (Decision 137 Q7).


## Decision 143 — Phase 13 locked

**Owner, 2026-12-23, in chat:** "lock it. and start building", after reading the paper and answering the last
questions (the picture pull as fast as Scryfall's rules allow on his 2 GB connection with no data cap; about 250 GB
free on the Unraid share).

- `PHASE_13_DECK_BUILDER_LOCKED.md` (with `docs/phase-13/PHASE_13_PLAN.md` and `PHASE_13_OPEN_QUESTIONS.md`) is
  **LOCKED and ACTIVE**. Any change is a dated amendment (PHASE-002).
- **P13-00 is done in the same commit:** AGENTS ISO-002 amended as the paper's R1 proposes (the Windows Deck Builder's
  features are rebuilt as Arena's own page; still read-only and separate until it retires), with `CLAUDE.md`,
  `README.md`, AGENTS "Current work" and `ROADMAP.md` to match.
- The paper's other rule changes are made as it says, each by the spec it names, in the same commit as its gate: the
  "never fetches pictures from Scryfall" statement and CARD-003 with P13-02; the "no card database" statement, CARD-001,
  CARD-002 and the ARCH-006 note with P13-01; Deck Depot's wording with P13-03; CARD-004 with P13-09; the FMT-001 note
  with P13-14. Until then each stands as written.
- Next: spec P13-01 (card data on the server), written and approved before it is built.

## Decision 144 — the Admin page's card list and picture copy (Canvas 73)

**Owner, 2026-12-23, by prompt, one question at a time.**

- **Q1 where it lives:** A, its own section "Cards and Pictures" in the Admin page's Server group (between Server and
  Checks and Email Account), the fill percent beside its name and a red dot when something needs the admin; it holds
  the card list, the picture copy, the one-time deck rebuild and the weekly new-values check.
- **Q2 the card list part:** C, one line ("Scryfall's list of 23 Dec 2026 · 118,467 printings · checked today 04:00 ·
  next check tomorrow 04:00") with a Check now button; a failed check says so and keeps the last good list; "failed 3
  days running" when it happens.
- **Q3 the picture copy part:** A, a progress bar and the numbers with Stop / Resume; plain notices when it stops on the
  50 GB floor and when it is done ("All 118,305 printings · last top-up 21 Dec (412 new)"). Owner: "lets make sure the
  lines dont awkwardly cut to a second line. the halfway example puts left on the second line" — each status line fits
  on one line at 1920 x 1080 (no word wrapping to a second line), checked by measuring.
- **Q4 notices outside Admin:** B, a small red dot on the Admin menu word, seen only by admins; pointing at it says why;
  it clears itself once fixed; never in games.
- The deck rebuild's panel (waiting, dry run ready with its report and Go, running, done) sits in the same section and
  gets its own look check when that step is built.

## Decision 145 — step 1's card list: retries, check time, and no "don't talk to Scryfall" rules

**Owner, 2026-12-23, by prompt, after step 1 (spec 0268) was built.**

- **Q1 a broken download:** no same-day retry. Scryfall's full card file is downloaded at most once a day; Check now
  retries at once only when the failure came before a download (Scryfall not answering, an error, "slow down"), and the
  line says when it can try again.
- **Q2 the check time:** 4 AM in the owner's time (Mountain Time, America/Denver), not the container's UTC clock.
- **Q3 the weekly check for new Scryfall words:** owner: "any rules that says arena cannot talk to scryfall or use deck
  builder files gets removed so that you can build what is needed". Every rule that forbids Arena (its server, its
  GitHub checks or its local test servers) from talking to Scryfall, or from using the Windows Deck Builder's files, is
  removed. Scryfall's own published rules (identifying headers, request spacing, the bulk file at most daily, waiting
  after "slow down") still apply. Unit tests keep a fixed card file so they give the same answer every run. The weekly
  check runs as the plan first said: a weekly GitHub job that reads Scryfall's lists and opens an issue for new words
  (Decision 140).

## Decision 146 — the test deep dive: sort the red runs first, then seven steps (Canvas 74)

**Owner, 2026-12-23, by prompt, one question at a time.** The owner asked whether the tests need a deep dive ("I keep
getting flaky test after flaky test").

- **How big:** A, all three causes and the open flakes, in the order proposed after the owner asked what made sense:
  sort every failed CI run first, with no code changes, and report the counts before building anything.
- **The sort** (Canvas 74 section 5): 200 runs on main from 2026-12-11 to 2026-12-23, 60 red; 136 failures = 96 real
  (about 50 of them checks updated only after a deliberate change was already on main), 32 flakes (14 chance in a
  scripted game, 12 CI machines slower than this PC, 3 thread races in test code, 1 stale page marker, 1 Lab set over
  its time limit, 1 unknown), 8 CI-service hiccups. Four unfixed flakes were not on the flake list; they were added.
- **The order:** (1) add the missing flake rows; (2) run the Mechanics Lab before a worker or Lab change reaches main;
  (3) no scripted game left to chance; (4) fix the unfixed flakes; (5) the CI-speed timing checks; (6) the page-marker
  check; (7) speed: measure the Mechanics Lab, CI's slowest part, and spread it so runs finish sooner. Each is its own
  spec, and each plan is shown before building. The owner asked whether this makes the tests faster: better, yes;
  the time saved is red runs not chased, and step 7 is for CI's own speed.
- **Step 2, how:** first A (the whole Lab locally when the worker or Lab scripts change); after the measurement showed
  one Lab game needs about 1 GB and about 4 GB was free (26-53 minutes locally), the owner chose "Lab on CI, branch
  first": spec 0269.

## Decision 147 — step 2, the picture copy (Canvas 75)

**Owner, 2026-12-23, by prompt, one question at a time.**

- **Q1 the card's corners:** E. Arena's pictures keep Scryfall's see-through corners, and every frame that holds a card
  picture on a page (Deck Depot tiles, the close-up, the Deck Builder's tiles) rounds to the card's own curve
  (measured: 4.3% of the width by 3.1% of the height), so its edge, hover edge, keyboard outline, picked ring and shadow
  hug the card. The game's cards stay as they are (already rounder than the card). The owner asked first whether
  see-through would look most cohesive; on its own inside today's frames it leaves a dark gap, so the frames change with
  it. Corners are no longer filled in one colour read from the left edge (that gave borderless cards wrong-coloured
  corners); a print sheet that needs square corners fills them itself when it draws. About 0.2 GB more on the copy.
- **Q2 quality:** A, keep WebP 90 for the close-up and 80 for the table picture and art crop (about 35 GB).
- **Q3 a printing not copied yet:** B, an empty card frame with a small spinning ring until the picture arrives. Asked
  again with the explanation: this happens only during the first fill, for printings it hasn't reached, or for printings
  Scryfall adds during the day before the next 4 AM top-up; the first look fetches and keeps it.
- **Q4 the Admin page's extra picture lines:** A, all three, with the words spelled out (owner: "the words being used are
  weird ... this feels like slang and it needs to actually spell out what is talking about"):
  "Copied after the Dec 21 card list update: 412 new printings, 3 pictures Scryfall replaced",
  "Copied today because someone opened a card before it was copied: 6",
  "Printings Scryfall has no picture for: 162 (all Art Series cards)". Each on one line at 1920 x 1080.

## Decision 148 — test deep dive step 3: no scripted game left to luck (Canvas 74)

**Owner, 2026-12-23, by prompt on Canvas 74 section 7.** Chose **A, all of it**: deal every browser game test that
needs particular cards (22 found by the sweep), let a deal hand out a two-faced card by its front name, the Lab's seat
1 plays first unless a game says otherwise, drop the Lab scripts' own replays, and a check that keeps it that way (a
new game test relies on the shuffle only with a written reason). Spec 0271; AGENTS TEST-013 item 5. (Building it
corrected one count on the canvas: the replays were set in 17 Lab scripts, not 21 games, and fired once in the last 25
runs on main.)

## Decision 149 — step 3, working decks: how they look (Canvas 76)

**Owner, 2026-12-24, by prompt, one question at a time.** The rest of step 3 was settled by Decisions 140-142 and the
paper; these five are only how it looks. The Deck Builder page itself is step 5's; step 3's parts sit on a plain
placeholder until then.

- **Q1 Edit in Deck Depot:** A. A gold **Edit** button first in the deck header's buttons, before Rename, Change icon
  and Delete deck; on a deck shared with you, a gold **Edit a copy** in the same place. Looking at a shared deck stays
  what Deck Depot already does (no extra button).
- **Q2 the "Saved" line:** A. Always shown, a small line right under the deck's name in the deck column: "Saved",
  "Saving..." or "Not saved: no connection, trying again".
- **Q3 Update or Add as a new deck:** A. Put in Deck Depot on a deck that came from Deck Depot opens a window in the
  middle of the page: **Update "Red Burn"** and **Add as a new deck** side by side, the note that the record starts
  again at 0-0 under them. A new deck has nothing to choose and is checked and sent at once.
- **Q4 a refused deck, a deck waiting for a picture:** A. The reasons right under the button in the deck column, each
  on its own line, in the words an import uses today ("Open Format requires at least 60 cards. This deck has 41.");
  the deck stays in the builder. A deck waiting for a card's picture has the button greyed with "Waits for the picture
  of X" under it.
- **Q5 "changed since":** B, in the owner's words: "Deck depot doesnt need to say anything. What is in deck depot are
  playable decks and other then sending decks to the builder the depot doesnt need to display anything that is
  happening in the deck builder". "2 cards changed since it was put in Deck Depot" shows in the Deck Builder only,
  under the deck's name; Deck Depot shows nothing of working decks. Counting: each card swapped, added or taken out
  counts once (two Searing Blazes out for two Fireblasts in is 2).

## Decision 150 — step 5, the Deck Builder page (Canvas 77)

**Owner, 2026-12-24, by prompt, one question at a time.**

- **Q1 the columns:** A, after a redraw. First answer: "the filters need more space than the right side. show me some
  sizes that give it more space". Then A: filters 480, deck 380, results the rest (965 at 1920 x 1080). Card Type's
  choices fit in three lines; every step 3 deck line fits on one line.
- **Q2 Pictures' starting size:** A, five a row, 171 wide at 965 (about 15 cards in view); the name and type line can
  be read. The size slider stays a later extra.
- **Q3 a card in the results:** A. Pointing at a card gives a gold edge with two round buttons at its top right, + (add
  1 to the deck, the settled default printing) and a magnifier (the close-up); a plain click opens its printings. A
  card Arena can't play has a dark band across the picture reading "Can't be played yet"; the name and art stay
  visible.
- **Q4 List's starting columns:** B, the Windows app's: Cost, Name, Type, Power, Toughness, Rarity. Choosing columns
  stays a later extra.
- **Q5 printings and the close-up:** B. A click on a card opens a window in the middle of the page: the picked printing
  big on the left (flip and rotate as in the close-up) with Add 1 to the deck under it, every printing beside it, six
  a row, scrolling, each with set, year, number and artist, newest first. A printing with no picture is greyed and
  marked "No picture" (Decision 141). This replaces the paper's "strip". The magnifier on a result opens Deck Depot's
  close-up.
- **Q6 Advanced filters:** A. One Advanced filters button under the usual filters, closed at first as in the Windows
  app; when closed, its picks still show as tags under it.
- **Q7 tags, counts, crossed-out choices:** B. Grey round-ended tags with an x; each count in a small dark box after
  the choice's name; a choice that would leave nothing is faded and can't be picked.

## Decision 151 — step 6, the deck column (Canvas 78)

**Owner, 2026-12-24, by prompt, one question at a time.** The deck column is 380 wide (Decision 150).

- **Q1 a deck line:** A. A text row: number, name and mana cost, like the Windows app's list. Pointing at a line puts
  five small buttons where the cost was (−, +, Move to sideboard, Change printing, Remove), each named when pointed at,
  and shows the card's picture (its picked printing) beside the column. Change printing opens the printings window
  (Decision 150 Q5).
- **Q2 grouping:** A. Deck Depot's groups, Creatures, Spells, Lands, each with its count, sorted by mana value then
  name.
- **Q3 sideboard and side decks:** C. The sideboard and any side deck (Attraction deck, Contraption deck) are folded
  bars pinned at the bottom of the column with their counts; a click opens one over the lower part of the list.
- **Q4 warnings:** A. Listed right under Put in Deck Depot (where Decision 149 put the refusal reasons, so pressing the
  button only adds the "was not put" line), and each line a warning is about gets a mark beside its cost: a red X when
  it stops the deck, a gold ! when it only warns; the Main deck count turns red ("58 of 60").
- **Q5 the tokens list:** C. A "Brought with the deck" bar with its count, pinned at the bottom beside the sideboard's
  bar; opened, one line per token, Role sheet, meld result or Specialize face with what brings it, and the Windows app's
  note under them.
- **Q6 a 100-card deck:** A. The top (name, Saved, changed-since line, Put in Deck Depot, warnings) never moves; the list
  scrolls inside the column, and the heading of the group in view stays at the top of the list.

## Decision 152 — test deep dive step 4: the flakes still open (Canvas 74)

**Owner, 2026-12-24, by prompt on Canvas 74 section 8.** Chose **A, all nine**: first a stuck game test keeps a
readable recording, then the four flakes seen more than once (the countdown ring, Angel's Grace, Victim of Night,
the battlefield lines), then the five seen once, then the old rows not seen in three weeks are checked against CI's
history and closed. Spec 0276.

## Decision 153 — step 7, deck stats (Canvas 79)

**Owner, 2026-12-24, by prompt, one question at a time.** (Decision 152 is the test deep dive's, taken in parallel.)

- **Q1 where the stats live:** B. A **Deck stats** button in the results header opens a window 1600 x 900 in the middle
  of the page, over everything, framed like the printings window (Decision 150 Q5), closed with its X. The deck is
  covered while it is open; the numbers are the deck's as it stands when opened.
- **Q2 arrangement:** A. A top line with the deck's three main numbers (cards, average mana value, lands) and **Show a
  sample hand**; under it three columns of 496, all in view at 1920 x 1080 with no scrolling or tabs: card types with
  mana symbols and sources; the mana curve with opening-hand lands; the draw odds table.
- **Q3 the mana curve:** A. One bar chart, 0 to 7+, lands left out, with a Total / By type / By color switch and the
  number on every bar, as the Windows app does.
- **Q4 symbols and sources:** A. A small table per color: symbols in costs, cards that make it; a gold ! on a light
  color, by the Windows app's rule (fewer cards make it than half its symbols).
- **Q5 opening-hand lands:** B. A bar for each land count 0 to 7 with its chance on top, 2 to 4 in gold, plus the
  Windows app's two numbers (average lands in seven, chance of 2 to 4).
- **Q6 draw odds:** A. One table of every main-deck card: copies, chance in the opening seven, by turn 3, by turn 6
  (going first: 7, 9 and 12 cards). Nothing to pick.
- **Q7 the sample hand:** A. Show a sample hand replaces the stats in the same window: seven random main-deck cards 200
  wide, with **Back to stats**, **New hand** and **Draw a card**.

## Decision 154 — step 8, decklists in and out (Canvas 80)

**Owner, 2026-12-24, by prompt, one question at a time.** All of it is on the Deck Builder page; Deck Depot does not
change (owner asked; a list read in is a working deck, sent only by Put in Deck Depot).

- **Q1 where the buttons live:** C. A **From a list** button beside New deck in Your decks (one window takes a paste or
  a .txt file), and a **Download** button on the open deck's Saved line.
- **Q2 what a paste does:** A. Always a new deck, from a window holding the deck's name, a big list box, the live
  reading beside it, Upload a .txt file and Make the deck. Nothing already built is overwritten.
- **Q3 lines that name nothing, and swaps:** A. Listed live beside the box while Pat types or pastes, each one marked on
  its line in the box, so a typo can be fixed before the deck is made.
- **Q4 the downloaded file:** A. One style, `4 Goblin Guide (ZEN) 126`, under Deck and Sideboard headings, named after
  the deck ("Rakdos Goblins.txt"); a downloaded list pasted back gives the same deck.
- **Q5 dragging a file:** B. Dropping a .txt file onto the From a list window's box reads it in, as Upload does.
- **Settled by the rules, not asked:** sections the Windows app skips without a word (Maybeboard, Considering, Tokens,
  Stickers, About) are named in the live reading with their line counts, never dropped silently; Attractions and
  Contraptions headings fill the deck's side decks (Decision 151 Q3); every line that names nothing is named (the
  Windows app showed only the first 30).

## Decision 155 — step 9, proxy printing (Canvas 81)

**Owner, 2026-12-24, by prompt, one question at a time.**

- **Q1 where the button sits:** A. **Print proxies** on the Deck Builder's open deck, on the Saved line beside Download;
  on a deck's Deck Depot page, in its header after Edit.
- **Q2 what pressing it does:** A. A print window: Main deck, Sideboard and Brought with the deck, each with its number
  of proxies and all ticked at first, the pages it will make drawn beside them, and **Make the PDF**. Unticking leaves a
  section out of the PDF only, never out of the deck.
- **Q3 how many of each token:** B. One of each token and Role sheet, then the last page's empty places are filled with
  more of them in turn; tokens never add a page. Tokens that look different (two different Goblins) print separately.
- **Q4 a printing with no picture:** A. A red block at the top of the print window, "Mogg Fanatic (SET NUM) has no
  picture: pick a printing that has one", with that card's pictured printings in rows; one click changes every copy in
  the deck, and Make the PDF waits until no such block is left.
- **Q5 progress and the finished PDF:** A. A gold bar with its percent and Cancel through two named steps (getting the
  pictures, laying out the pages), then "is ready" with **Download PDF** and **Open in a new tab**. Nothing happens to
  the file until Pat picks one.
- **The pick from Deck Depot keeps the record** (owner, asked separately): a printing picked in the print window from a
  deck's Deck Depot page changes the Depot deck's printing and keeps its wins and losses. Same cards, same deck. This
  narrows Decision 140 Q7: a printing change made to print is not a card change.

## Decision 156 — one test setup and a testing standard (Canvas 74 sections 9-10)

**Owner, 2026-12-24.** First the unified test plan ("Approve the plan (Recommended)"):

- One test chat works one list: ROADMAP's flake table.
- A failure seen once gets a dated row, and is fixed on a second sighting within 2 weeks.
- The speed test (`match-speed`, 1x and 4x) leaves the release gate for its own daily run, judged on the median of
  5 games.
- Step 5 is trimmed to the close-call record plus fixing the real close calls.
- Finish line: 10 main runs in a row green on the first attempt.

Then, asked to "unify the GitHub tests and the docker tests" and to "build a standard that stops slipping", the owner
chose **A, all four stages** of the deep dive on Canvas 74 section 10:

1. One path to main. Every test runs on GitHub on a test branch before main, the local check is cut to about
   15 minutes, and one script starts a test stack in both places.
2. `docs/build-and-test/TESTING.md`, every rule with its own check, and today's offenders on shrink-only lists.
3. The old browser tests untangled one feature area at a time.
4. The deep dive's steps 6 and 7.

The test deep dive's chat is the one test chat ("Unified; I build here"). Spec 0280.

## Decision 157 — the Card list and Card pictures wording on the Admin page (Canvas 82)

**Owner, 2026-12-25**, while the first card list check after 1.125.1 ran ("can we improve the wording of that"), by
prompt and in their own words.

- **Card list, while a check runs:** A, numbered steps, reworded as A1, "with no percentage in step 2 since card
  picture section is already doing that": "Step 1 of 3: Checking Scryfall for a newer card list…", "Step 2 of 3:
  Downloading the Dec 25 card list…", "Step 3 of 3: Verifying the Dec 25 card list…". Under it: "Games continue using
  the Dec 24 card list until the update is complete." (with no list yet: "Games carry on as normal.").
- **Card pictures:** the owner's own wording, after asking why it counts 119,587 printings when the card list has
  120,319 (the other 732 have no picture at Scryfall): "12 of 119,587 card images copied · 0.4 GB used · 812 GB free ·
  Estimating time remaining…" (later "About 14 hours remaining"); under the bar "Scryfall has no images available for
  732 additional printings, including 162 Art Series cards.", "Games receive CPU priority. Copying stops automatically
  if free space drops below 50 GB." and "66 images copied on demand today when cards were opened." The other states use
  the same words ("All 119,587 card images copied").
- **The picture bar shows its percentage** (owner: "make sure the card picture progress bar shows a percentage"),
  at its right end, one decimal.

Spec 0281.

## Decision 158 — Gate A passed: the Deck Builder opens to every player

**Owner, 2026-12-25**, on 1.125.1: "Gate A. the cards are still downloading but I was able to do everything on the
play though checklist". Gate A's play-through (`PHASE_13_DECK_BUILDER_LOCKED.md`, "Gate A — the core play-through")
is passed: building from nothing, stopping halfway and coming back, Put in Deck Depot, a game, the change sent both
ways, proxies printed. As Decision 140 Q1 set, the Deck Builder page is now opened to every player: its button, its
routes (search, look-ups, working decks, Put in Deck Depot, Print proxies) and Deck Depot's Edit, Edit a copy and
Print proxies. Each player sees and changes only their own working decks, as before. The picture copy was still
running; a picture not yet copied is copied when a card is opened. Spec 0282. Next: Canvas 83 for step 10
(Comparison).

## Decision 159 — the stack's own Cloudflare service is removed

2026-12-25. The owner runs Cloudflare's tunnel in a separate container and
asked how Arena uses Cloudflare. Asked whether to remove the spare
`cloudflared` service from the stack file: "Yes remove it and all code related
to it. There is no reason to keep it". Gone in 1.126.1: the service, its token
setting, the setup script's step and its instructions. What stays is what the
live tunnel needs: the published port 8765, and reading a player's address from
`CF-Connecting-IP`. The same release carries the software updates the owner
approved the same day (GitHub issues 8, 11, 14 and 15).

## Decision 160 — comparing printings (Canvas 83, Phase 13 step 10)

2026-12-25, the owner picked the recommended option on all four questions of Canvas 83:

- **Q1 A:** a Compare button on the card, under + and the magnifier; a picked card keeps a gold mark. The printings
  window and a deck line have the same button.
- **Q2 A:** the picked cards wait in a bar along the bottom of Results, there only while something is picked: small
  pictures with an ✕ each, the count, Compare and Clear.
- **Q3 A:** in the window the cards are as big as fits: two to four in one row, five to seven in two, nothing scrolls.
- **Q4 A:** under each card, Main and Side with − and + and the copies the deck has. This replaces the Windows app's
  Add and Remove buttons (its CMP-013 and CMP-015).

Kept from the Windows app: two at least and seven at most, exact printings in the order picked, no names or table of
differences, an eighth refused in red with a pulse, and the card staying after an add. Spec 0283.

## Decision 161 — deck tabs (Canvas 84, Phase 13 step 11)

2026-12-25, the owner picked the recommended option on all four questions of Canvas 84:

- **Q1 A:** the tabs sit beside the page's title.
- **Q2 A:** the gold + holds everything: New deck, From a list, and the decks that are not open, with Delete. The
  "Your decks" bar leaves the deck column.
- **Q3 A:** a gold dot on a tab whose deck Deck Depot doesn't have as it is, also one never put there; pointing at the
  tab says why.
- **Q4 A:** a small ▾ on the open tab opens its menu (Make a copy, Close deck, Close other decks); a right click on any
  tab opens it too.

Settled on the canvas: closing a tab only puts the deck away and asks nothing; one search and one set of picks for the
page; the open tabs are kept with the account. Spec 0284.

## Decision 162 — the card-size slider (Canvas 85, Phase 13 step 12)

2026-12-25, the owner picked the recommended option on all three questions of Canvas 85:

- **Q1 A:** the slider stands in the Results line, left of Pictures and List.
- **Q2 A:** it moves in steps, one card more or fewer in each row; the row is always full and the cards glide.
- **Q3 A:** from eight cards in a row to two.

Settled on the canvas: Pictures view only; the filters and the deck keep their width; the top left card stays in sight;
the choice is remembered on that computer. Spec 0285.

## Decision 163 — the List's columns (Canvas 86, Phase 13 step 13)

2026-12-25, the owner picked the recommended option on all four questions of Canvas 86:

- **Q1 A:** a click on a heading sorts; the small arrow beside it opens that column's filter.
- **Q2 A:** the columns are chosen from a Columns button beside Pictures, in the List view only.
- **Q3 A:** columns wider than the list slide sideways; Cost and Name stay.
- **Q4 A:** a filtering heading turns gold, and a tag above the results says what it keeps, in Pictures too.

Settled on the canvas: the list starts as today; Set, Year, Ability, Mana value, Colors and Rules text can be added;
the Name can't be taken away; the columns are kept with the account; Search and Clear take the headings' filters
away; one Reset. Spec 0286.

## Decision 164 — the formats (Canvas 87, Phase 13 step 14)

2026-12-25, the owner picked the recommended option on all five questions of Canvas 87:

- **Q1 A:** the Format filter stands under Card name, one line; a picked format has three choices under it: Can be
  played, Banned, Only one allowed.
- **Q2 A:** the format a deck is built for is picked under its name; opening that deck sets Search to it.
- **Q3 A:** Commander's Game Changers are a line of their own under Format: Any, None, Only.
- **Q4 A:** a deck with a format has its check as a folded bar in the deck. It never stops Put in Deck Depot.
- **Q5 A:** Download asks which file: a plain list, or every card's details.

Settled on the canvas: the Windows app's formats, the well-known ones first; the check does not look at a commander's
colors; every Arena game stays Open Format (FMT-001). Spec 0287.

## Decision 165 — two fonts, eight sizes (Canvas 88 version 2)

2026-12-25, the owner asked for one standard for every font and size the app uses, with Inter and Beleren as the only
fonts, and approved the plan with the recommended option on all three questions:

- **Q1 A:** the top menu and the gold main buttons are Beleren; the other buttons are Inter, in normal letters.
- **Q2 A:** a life total is 48 on the screen, on a shield a quarter bigger.
- **Q3 A:** small labels are Inter capitals at 12.

The rule: Beleren gives something its name; Inter is for everything you read, count or type. Barlow, Segoe UI, Arial and
Consolas go. The standard is `docs/development/FONTS.md`. The owner sees before and after pictures of every page and game
window before the release. Spec 0288.

## Decision 166 — capital letters (Canvas 89)

2026-12-25, the owner asked for one standard for capital letters and approved Canvas 89's plan:

- **Main words** have a capital in the names of pages, panels and sections, in badges, and (Q1 B, Q2 B, Q4 A) on
  buttons, game window titles, messages at the top of a page, menu choices, switches, settings and box labels.
- **The first word only** (Q3 A) in short notes, statuses, hover notes, explanations, messages and emails.
- **All capitals** only for the 12 px labels, and a word to type to confirm.
- Players', decks' and cards' names and a card's printed words stay exactly as written.

Built after the rebuild of Decision 167, as its own release, with before and after pictures to the owner first.
Spec 0290.

## Decision 167 — sharp pictures for every deck (Canvas 90, Phase 13 step 2a)

2026-12-25, every card picture being copied, the owner approved Canvas 90: Admin's Cards and Pictures has a Deck
Pictures panel. **Q1 B:** the report lists every deck. A check changes nothing; the replacing does one deck at a time,
games first, a deck being played last; the old pictures stay until the owner deletes them, and can be put back. Spec
0289.

## Decision 168 — Deck Depot leads to the Deck Builder, and linked computers go (Canvas 91)

2026-12-25, the owner: "if it is [live] we need to change deck depot so it links to the deckbuilder and remove
everyones linked computers".

- **Q1 A:** one gold button, "Build a New Deck", at the top of the library, in place of the Windows app's box.
- **Q2:** now, not after step 15: everyone's linked computers, the Account panel, Admin's Computers page and sending
  from the Windows app are removed. This moves that part of Decision 140 Q19 forward. Decks already in Deck Depot stay.
- **The invitation email** is the welcome, Create Your Account and when the link expires, and nothing about a deck
  builder (the owner's pick over the version with a Deck Builder part).

Built after spec 0289 and before the capitals. Spec 0291.

## Decision 169 — nothing missing (Canvas 92, Phase 13 step 15)

2026-12-26, the owner answered what the check of the Windows app against Arena's Deck Builder found:

- **Q1 A:** + adds the printing on show. **Q2 A:** Side + beside it, for the sideboard. **Q3 A:** the Compare bar adds
  1 of each, to the deck or the sideboard.
- **Q4 A:** the search is there again when the player comes back, in the same browser. **Q5 A:** Search says how many
  cards fit; at none, which pick to take off. **Q6 A:** a note says what each filter does.
- **Q7 A:** a card's window says where it can be played, in clear words: "Up to 4 copies", "Only 1 copy per deck, like
  every card there", "Only 1 copy: too strong for 4".
- **Q8 A:** a player picks the picture of each token a deck brings; the Deck Depot and the game show it.
- **Q9 B:** long lists stay in ABC order.
- The nine faults are fixed. The seven differences stay as they are: one file with every deck, older copies of a deck,
  the List heading filters, "Search for this card", minus on the last copy, printings that count as one, and a
  "Searching" sign.

Specs 0292 (all but Q8) and 0294 (Q8).

## Decision 170 — Deck Pictures goes (spec 0293)

2026-12-26, the owner, with every deck's pictures replaced: "i upgraded all of the deck pictures we can remove the Deck
pictures code from the app". Admin's Deck Pictures panel, its server code and its tables go, and with them the old
pictures it could put back. Spec 0293.

## Decision 171 — the checklist is signed, and the Windows app is retired

**Owner, 2026-12-26, by prompt**, the checklist shown in the browser pane (`docs/phase-13/NOTHING_MISSING.md`):

- **Item 13, zooming in further on a card's close-up:** "A: as it is now". No zoom.
- **The checklist:** "Signed: nothing is missing". All 366 rules of the Windows app are on the page, make no sense in a
  browser, or were dropped or left by the owner. 258 searches gave the same answers in both apps; of 300 decks checked
  against 23 formats, 298 were the same, and the other 2 hold an Attraction, which Arena rightly leaves out of the size.
- **So the Windows Deck Builder is retired** (Decision 140 Q17 and Q19; step 16). What players saw of it went in 1.134.0
  (Decision 168). Its folder and its repository stay as they are: archiving them is the owner's.

Spec 0295.

## Decision 172 — wider filters and deck columns

**Owner, 2026-12-26, by prompt, Canvas 93 shown in the browser pane**, after asking for both columns to be wider:

- **The widths:** A, filters 540 and deck 440 (were 480 and 380, Decision 150 Q1); the results take the rest. Not
  chosen: B (580 and 500), C (640 and 560), which make the cards in the middle smaller still.

Spec 0297.

## Decision 173 — tidy-up and standards check 9

**Owner, 2026-12-26**, after stopping the document audits ("ok lets stop running document audits. Lets do a tidy up /
standardize check"); **by prompt, Canvas 94 shown in the browser pane**, every question as recommended:

- **Q1 faults and words:** "Yes, fix them all".
- **Q2 the filters' numbers:** A, cards, the same as the Search button; in the List both count printings.
- **Q3 text boxes:** A, 40 high with 8 px corners on every page. Not chosen: 46 with square corners.
- **Q4 deleting in the + menu:** A, a small ×.
- **Q5 deck rules for 8 more formats:** A, check them. (Gladiator is at least 100, by Wizards' page; the canvas said exactly.)
- **Q6 the 8 small looks:** yes, all of them.
- **Q7 the code:** A, tidied in the same release.

Spec 0298.

## Decision 174 — Phase 13 is accepted, and the full audit comes next

**Owner, 2026-12-26.**

- **Phase 13 is accepted and closed** (in chat): "everything checks out close phase 13", with 1.138.0 live on the
  owner's server. Its papers move to `docs/history/phases/phase-13/`.
- **The loading times are accepted as they are** (by prompt, "Accept it"): the Deck Builder's first visit on slow 4G is
  about 37 seconds against a target of 2, a return visit 1.0 against 0.9, and sign-in is 0.1 second slower on slow 4G.
- **Phase 15 (the full audit) comes before Phase 14 (sound effects)** (in chat): "lets make the next phase 15 i want to
  get the full audit done". The phases keep their numbers. This replaces Decision 136's order.
- **The second tidy-up is part of Phase 15** (by prompt, "Yes, combine them"), and repeats until the whole project is
  covered.

Phase 15 is not approved or started: its plan is a draft the owner is reading.

## Decision 175 — Phase 15's plan is approved, the pilot first

**Owner, 2026-12-26, in chat:** "i approve Draft 4, start the pilot". The plan is `PHASE_15_FULL_AUDIT_LOCKED.md`.

- **Pilot first:** one small area (the Hall of Champions) through the whole process, with the time and usage it took. The
  owner then approves the full read, narrows it or changes the method.
- **Old papers** (by prompt, "Remove them after copying"): what still applies in finished phase papers, approved specs and
  these decisions is copied into the current guides, then the papers are removed, the final list approved by the owner
  first. Until that step (Epic 8) PHASE-002 stands: `docs/history/` is not edited.
- **The closing run** (by prompt, "Retry if proven outside"): a second run counts only when the failure is shown to come
  from outside the project and the owner agrees.

## Decision 176 — the Hall of Champions, Phase 15's pilot

**Owner, 2026-12-26, by prompt, Canvas 95 shown in the browser pane**, every question as recommended:

- **Q1 the 16 faults:** "Fix them all". The owner is shown any change in the real Belt history or ties before the release.
- **Q2 old trophies:** A, a finished season's trophy stays with who won it, disabled or not.
- **Q3 a quiet Belt:** A, it passes only to someone who has been playing; until then the holder keeps it.
- **Q4 deck badges:** A, earned badges stay; each game remembers its deck and colors.
- **Q5 leaderboard:** A, always five players.
- **Q6 the code:** A, tidied in the same release.

Spec 0299.

## Decision 177 — Phase 15: the full audit goes ahead, with fewer questions

**Owner, 2026-12-27, by prompt**, after the pilot's results (time, usage and the estimate for the rest):

- **The full read starts:** "Start, fewer questions". Clear faults are fixed without asking and listed for the owner after
  each area. The owner is still asked before a rule, a look, saved data or an earlier decision changes, and before every
  release.
- **The Hall's release** (spec 0299) goes without comparing the live site's Belt history first: "No, release without it".
  Past hand-overs may therefore read differently after it. This replaces Decision 176's line that the owner is shown any
  change first.
- **The audit's private working notes** stay on the owner's PC only, with no backup ("yes, keep it on this PC only").

## Decision 178 — Phase 15 reorganizes; it does not change standards or how the app works

**Owner, 2026-12-27, in chat:** "phase 15 is a reorganization of the code, folders, documents, looking for security issues it
shouldn't change standards or how the app works since we have already done most of that in the phases".

- A fault is fixed without asking only when the app fails at what it already promises (something lost, stuck, wrong or untrue).
- Words, looks, flow and standards stay. An idea to change one is listed, not built.
- Before any question, the phase papers, specs, decisions and standards are searched for the answer.
- The Hall's choices (Decision 176) were the owner's own and stand.

## Decision 179 — The page files go into a folder for each page, and the largest are split

**Owner, 2026-12-27, by prompt (Canvas 97):** "Approve the layout". Spec 0301. Moving and splitting only: players see no
change. One folder at a time, with the full page tests after each. The game screen and the server get their own plan.

## Decision 180 — The server's files go into folders by job, and the largest are split

**Owner, 2026-12-27, by prompt (Canvas 98):** "Approve the layout". Spec 0304. Moving and splitting only: players see no
change and no saved data is touched. The faults of spec 0303 come first; then one file or folder at a time, with all server
tests after each. The files that start and end a game come last.

## Decision 181 — An email change asks for the password; two Admin rules follow the administrator

**Owner, 2026-12-27, by prompt (Canvas 99 for the first).** Spec 0305.

- **"A: ask for the password":** changing your email on the Account page asks for your current password. This reverses
  Amendment 1 of spec 0026 (2026-10-28), which the owner was shown before answering.
- **"Yes, end them":** when an administrator is disabled or made a player, the invitations they sent and nobody has used end.
- **"Yes, ask again":** when the mail server or its username changes, the saved email password is not used; it is typed again.

## Decision 182 — The game screen's files go into folders by job, and the largest are split

**Owner, 2026-12-27, by prompt (Canvas 100):** "Approve the layout". Spec 0306. Moving and splitting only: every look, word,
click and movement in a game stays as it is. The movement code comes last.

## Decision 183 — Our code around the rules engine goes into folders by job, and the largest files are split

**Owner, 2026-12-27, by prompt (Canvas 101):** "Approve the layout". Spec 0307. Moving and splitting only: every rule, question,
word and report in a game stays as it is, and Forge's own code is not touched.

## Decision 184 — The scripts, checks and guides go into folders, and the old papers' content into the guides

**Owner, 2026-12-28, by prompt (Canvas 102):** "Approve the layout". Spec 0308. The app does not change. What still applies in
an old paper is copied into its guide, comments say their own reason, and the owner sees the full list before any paper or
leftover is removed.

## Decision 185 — The old papers and the leftovers go, and the game screen is read in full

**Owner, 2026-12-28, by prompt (Canvas 103):**

- **Old papers:** "Remove papers, keep canvases", after asking "do we need the canvases". The finished specs and phase papers leave
  the project and stay in its history under the Git tag `with-old-papers`. The owner's decisions, the canvas index and the canvases
  on the owner's PC stay.
- **Leftovers:** remove both lists: two early test programs, two old test records, and old build files on the owner's PC.
- **Old working copies:** remove the 63 finished ones.
- **The full read:** "Game screen only". The scripts, checks and tests stay as they were sorted and compared, and Phase 15's closing
  notes say so.
- **The server's status connection** (`/ws/system`), which no page used: remove it.
- **1.145.0:** release when green.

## Decision 186 — What an upload may be, and Abandon Game takes both players

**Owner, 2026-12-28 and 2026-12-29, by prompt:**

- **Uploads (Canvas 104):** each place that takes a file accepts only what it needs, as the canvas shows: A to all four.
- **Abandon Game:** "Both players must agree". Once the first turn has begun, the other player is asked in a window that waits for an
  answer (Canvas 105, A). After a no, the asker may ask again on another turn, or concede. With no answer for **2 minutes** (Canvas 105,
  A) the asker may end the game alone. Before the first turn either player still ends it alone. An abandoned game counts for nobody, as
  before, and conceding does not change.

## Decision 187 — Passwords, a player's own sign-ins, and two wordings

**Owner, 2026-12-28, by prompt** (the canvases with no number in `CANVAS_INDEX.md`'s introduction, and Canvas 104). Built in 1.147.0
to 1.149.0; written down here on 2026-12-29, when a documentation check found it was in no decision.

- **Passwords:** common ones are refused, and ones that hold the player's name, their email's name or "Proxic". No history of old
  passwords is kept: the owner first asked for the last 20 to be refused, and chose to skip it after reading that current guidance
  advises against it.
- **Sign-ins (Canvas 104 Q1, A):** the Account page lists a player's own sign-ins, one line each with the kind of device, and any one
  can be signed out.
- **The sign-in cookies** take the `__Host-` name; everybody signs in once more.
- **A card that can only be revealed from the opening hand** asks "Use any of these from your opening hand?".
- **A working deck that can't be saved** says "This deck list couldn't be saved. Your last saved version is kept."

## Decision 188 — "Choose" and the buttons' own names on every page

**Owner, 2026-12-29, by prompt** ("Fix them all"), after the documentation check found messages that did not follow the word list.

- **"Pick" becomes "Choose"** in the messages of the Deck Builder, printing, Deck Depot and the password rule: "No picture: choose one
  that has one", "Choose a printing for Mogg Fanatic first."
- **A sentence names a button as the button does:** "Press Start Game again.", "Abandon Game ends it with no winner."

## Decision 189 — The README is only how to install Arena, and installing takes almost no commands

**Owner, 2026-12-29, in chat and by prompt** (Canvas 106, v2): "i want you to purge everything out of the github readme [...] I only
want it to have instructions on how to install the docker on Windows, Linux and Unraid. I want you to make whatever changes needed to
make that install as easy as possible, minimum to no command prompts. dont include the install of the cloud flare tunnel just make note
that it will need to be installed and configured." Built under spec 0309.

- **The page:** the text on Canvas 106 v2. What it said before and is still needed moved to `docs/development/DEVELOPER_SETUP.md` and
  `CODE_MAP.md`.
- **Windows (Q2, A):** a file to double-click, which also updates Arena.
- **The first account (Q3, A):** made on a setup page with a code from the server's own log.
- **Before the tunnel (Q4, A):** people at home can sign in over plain http. Once an administrator has entered an https web address in
  Admin, sign-in works only there.
- **Only a server started from the files in `install/`** has any of this. The owner's own server keeps its settings and works as before.

## Decision 190 — Phase 15 is accepted, and three later answers

**Owner, 2026-12-29, by prompt.**

- **Phase 15 (the full audit) is accepted and closed** ("Yes, close it"), with 1.154.1. The owner's play-through that day found no
  issues. Phase 14 (sound effects) is next.
- **The Unraid steps of the new install** were not tried on a real Unraid server (in chat): "skip the install check". The owner was told
  that a button's name on the page could therefore be wrong.
- **Windows, port 8765 in use:** the install file takes the next free port by itself and keeps it for updates.
- **An administrator's change of an email address** still takes effect at once, with no confirmation email. The owner was reminded of it
  before accepting the phase.

## Decision 191 — Three wordings follow the word rules, and the rest of the tidy-up may be fixed

**Owner, 2026-12-29, by prompt** (Canvas 107). The tidy-up of the documents, code and tests not checked before found no fault in how the
app works.

- **The act button while the game catches up (B):** "Click to Skip", and its note "The battlefield is playing what you missed. This skips
  to now." `docs/game/PLAYER_WORDS.md` names this use of "click".
- **The badge for 3 wins in one day (A):** "Hat-Trick".
- **Extra votes (A):** digits, "Your 2 Ballot Brokers let you vote up to 2 additional times."
- **Everything else on the canvas's list:** "Yes, fix them all": tests that never ran or could not fail, two self-tests CI did not run,
  code written more than once, and leftovers. Nothing a player sees changes with these.

## Decision 192 — Two pulses fade instead of growing, so the browser paints almost nothing for them

**Owner, 2026-12-30, by prompt** (Canvas 108). The performance audit of 2026-12-30 found two marks that made the browser paint 60 times a
second for as long as they were on the page.

- **The LIVE dot in the lobby (B):** its glow fades as it shrinks. Colour, size and timing are as they were.
- **The Chat & Log button with an unread message (B):** the gold ring fades in and out at its full size.
- **1.154.2:** "Release when green".

## Decision 193 — How Commander will look and play

**Owner, 2026-12-30, by prompt** (Canvases 109 and 110). "Start commander ill tell you when we do phase 14": built as spec 0310,
and Phase 14 waits for the owner's word.

- **Players:** 2 first, on today's table, then 3 and 4 in a second release. With 4, yours is along the bottom as today and
  the others are across the top, a third each; that table gets its own canvas before it is built (Decision 196 replaced it).
- **Life:** "whatever the magic rules say": 40, for any number of players.
- **Decks:** "commander decks need strict rules following magics rules. if it cannot be played it cannot be allowed to be in a
  commander deck": exactly 100 cards with the commander, one copy of each but basic lands and cards that say otherwise, the
  commander's colors, and only cards legal in Commander.
- **The commander's box:** "a dedicated place on the board like a graphical box it lives in to make it obvious its the
  commander". Beside each player's plate, always there, red velvet and gold like the life shield. It shows the card, what it
  costs now with the extra mana ringed, where the card is, and the damage it has dealt to each player, of 21. Partners share
  one wider box. With 4 players an opponent's box is a smaller one in the corner of their area.
- **The Deck Builder:** the same box, wide, above the list; it is where the commander is chosen.
- **The Hall of Champions:** Commander games count like any other. "we will need to fix the records that cause conflicts":
  how gets its own canvas.

## Decision 194 — Commander in the Hall of Champions

**Owner, 2026-12-30, by prompt** (Canvas 111). Both answers A.

- **5 records Commander keeps for itself:** fastest win, longest game (turns and time), most damage in one game and highest
  life. They stand in a group of their own under the others, headed Commander. The other 13 count both kinds of game.
- **2 badges are as far above the start in both:** Fountain of Youth at 40 life, or 60 in Commander; Life to Spare at 30, or
  50 in Commander. The other 46 are earned the same way.
- The rating, seasons and the Belt count a Commander game like any other, as Decision 193 says.

## Decision 195 — A computer opponent

**Owner, 2026-12-30, by message.** It undoes "a computer opponent: never" (2026-10-23): "Remove any rules that says AI is not
allowed or not part of the roadmap it is now".

- **Why:** "this will make testing deck real world much easier". It comes before Commander for 3 and 4 players.
- **What:** the rules engine's own computer player, which the worker already carries.
- **Where:** "the forge ai should have its own folder and it needs its own patch folder incase we need to patch it outside of
  forges updates". The rules engine's own code and `forge_patches/` stay as they are.
- **Canvas 112, by prompt:** Q1 A, our part and its patches in one folder, `computer-player/`. Q2 A, from an open room and
  from a deck ("Test This Deck"). Q3 A, it plays any deck its player can play. Q4 A, Easy and Hard. Q5, the owner asked why
  the pace had a setting; it has none and plays at the table's own pace. Q6 A, its games count for nothing but a line of
  their own on the deck.
- **Built** as spec 0311: "Approve, build it". Released in 1.156.0.
- **It guesses fairly** (owner, by prompt, 2026-12-30: "Make it guess fairly"): a card that has it name a card, or choose the
  most common type, must not make it read the other player's library. Built without a patch, in our own
  `SeenCards`: the engine asks its controller for each of these, and ours answers.

## Decision 196 — The table for 3 and 4 players turns

**Owner, 2026-12-30, by message and prompt** (Canvas 113). It replaces "across the top, a third each" of Decision 193. "can we
try to think of creative solutions to the battlefield so we dont have to cramp 4 people on a single page. maybe it rotates".

- **The Turning Table:** one opponent sits across from you with full-size cards, as in a game for 2. The others wait at the
  sides with small cards. Your half and the right column stay as they are; the column always shows everyone's life.
- **What turns it:** it turns by itself to whoever's turn begins. A click on a player turns it to them, and it stays there
  until the next turn begins. On your own turn only a click turns it. It never turns while you are choosing something.
- **The sides show every card, small,** each one a target you can click without turning. Lands are one pile with a count.
- **Drawn with it:** an attack on 2 players, a choice from every board, 3 players, and a player who is out (their side closes).
- **"Dont build it yet":** nothing is built before the owner approves its spec.

## Decision 197 — Commander for 3 and 4 players: the plan

**Owner, 2026-12-30, by prompt** (Canvas 114). All 6 answers A, then "Approve, build it": spec 0312, in 7 steps and 1 release.
The owner sees the real table after step 3, before the rest is built.

- **Seats:** the host of a Commander room chooses 2, 3 or 4 players. The game starts when every seat is filled and ready.
- **The computer** may take any open seat, each with its own deck and level.
- **Attacking:** a creature you click attacks the player across from you. To attack someone else, turn the table to them.
- **A player gone for 10 minutes:** the others play on without them, a loss for them, only when everyone still playing agrees.
- **The rating:** the winner gains what a game for 2 would give, and the losers share the cost. Who went out first is no matter.
- **The Belt:** whoever wins a game the holder played in takes it.

## Decision 198 — Playing like a player: 12 improvements

**Owner, 2026-12-30, by message and prompt** (Canvas 115). "play multiple games against the AI with many different decks and
looks for ways to improve the game from the eyes of a human player". Built before Commander for 3 and 4 (owner, by prompt),
as spec 0313, in 2 releases: 1 to 8, then 9 to 12.

1. **Waiting (A):** against the computer, a spell nobody can answer no longer waits 3.4 s for another player's screen, and a
   click on the button goes on at once. Against a person the times of spec 0105 stay.
2. **Attacking (A):** with 1 thing to attack, a clicked creature attacks it; a second click takes it back.
3. **Paying (A):** a click on a pile of lands pays all that is missing, only when every land that could pay is the same card.
4. **Asked once (A):** Rebound, the mulligan's "Keep", and starting against the computer.
5. **"Pass Until My Turn" (A)** on another player's turn. It stops when you can block, or when something aims at you or yours.
6. **Reading a card on the table ("both a and b"):** pointing at it for half a second shows the full card beside it, and a
   click on a card that can't do anything opens the close look.
7. **Covering (A):** reports, question windows, the next card in the hand, notes and the countdown circle all move off what
   they cover. A report still stays until it is closed.
8. **Words (A):** the 6 wordings of the canvas's table.
9. **Card size (A):** up to 40% bigger while there is room, changing only between turns.
10. **The table (A, with a condition):** "I'm ok with option A as long as things don't collide with the edges or corner
    graphics". The velvet stays green; a carved gold edge with corner pieces, and a pool of light.
11. **The player box (A):** the picture at the left, the number at the right, the name below, and "Turn Details".
12. **Start and end (A):** a banner says who goes first; the winner's picture in gold (silver for a loss); "Play Again" with
    the same 2 decks, a person being asked first.

## Decision 199 — 100 games: what to change in the pace, the windows, the words and the look

**Owner, 2026-12-31, by prompt** (Canvas 116). "play 100 games of various deck types and provide a detailed canvas for
improvements". Built before Commander for 3 and 4 (owner, by prompt), in 2 releases: first everything but 15 and 16, then the
look of the cards, after a canvas of its own.

1. **Attackers (A):** a chosen attacker steps forward where it stands. Nobody else moves until the attack is sent.
2. **Your own spell (A)** waits 2.5 seconds, not 5, and never pauses by itself. This replaces Decision 33's 5 seconds.
3. **A click while a spell resolves:** left as it is.
4. **A card you can't pay for (the owner's idea):** no window. It is much darker, with its cost in red; a click shakes it and a small note
   says how much mana is missing. A second click tries anyway.
5. **"Pay the Mana":** no window and nothing in its place, "the mana payment orbs are really easy to understand we dont need to add
   more explanation noise". A window opens only for a real choice.
6. **1 possible answer (A):** a required choice with 1 answer is made by the game, "as long as it is obvious to the human player that
   it picked that choice". What a player *may* do, and every target of a spell they cast, is still asked.
7. **"Always This Order" (A)** for abilities that start together, for this game only.
8. **Crewing (A)** ends when there is enough power.
9. **The targeting window (B)** stands beside the card that asks, with its notch on that card, as the window standard says. Every
   other question window is checked for the same.
10. **Reports** all stay as they are. The window's gold border pulses 3 times for each new report, then stays gold until it is closed (A).
11. **Mana of several colors (A):** big symbols, only the colors that help; with 1, no question.
12. **Creature types (A):** those of your deck and of the creatures you control come first.
13. **No picture:** the real card's picture from Arena's own copy (The Initiative, The Monarch, dungeons, tokens). The engraved
    plate only where no real card exists.
14. **A dungeon (A)** is a drawn map.
15. **Loyalty:** a shield, but better drawn: its own canvas.
16. **The line under a card:** its own canvas, "with more options and research".
17. **Cards printed lying down (A)** are turned to be read while they are cast.
18. **Words (A):** the 20 wordings of the canvas's table.
19. **Faults (A):** the 19 of the canvas's list.

## Decision 200 — loyalty, and the line under a card

**Owner, 2026-12-31, by prompt** (Canvas 117). It settles choices 15 and 16 of Decision 199.

1. **Loyalty (A):** a shield with a beveled gold rim and violet inside, at the bottom right corner of the card.
2. **The line (A):** the kind at the left ("Snake"), power and toughness on a dark plaque with a gold rim at the right. Damage stays orange.
3. **A creature of 2 kinds (A):** the last one ("Knight") when both don't fit. Pointing at the card shows every kind.
4. **Other cards (A):** just the useful word: Equipment, Vehicle, Aura, Saga. A Vehicle has the plaque too. A plain enchantment says Enchantment.

## Decision 201 — the Turning Table as built, and the gold border

**Owner, 2026-12-31, by prompt** (Canvas 118, v2).

1. **The border:** "make sure that the windows, cards, and anything else on the battlefield doesnt collide with the gold battlefield
   boarder". Everything on the table keeps about 9 px of clear green from it at 1080 and stays off the corner pieces, in games for
   2, 3 and 4. Only the 2 hands come in, through the openings.
2. **The table (A):** as built. Attacks, blocks, targets and arrows between any 2 players come next (spec 0312, task 4).

## Decision 202 — 4 things seen while playing

**Owner, 2026-12-31, by prompt** (Canvas 119). Spec 0315. They come out together with Commander for 3 and 4 players.

1. **Marks (A):** the tapped sign, the glow, a pile's number, the target pointer and every tab move together with their card.
2. **The next turn (A):** the game waits until the attacks have been shown. Nobody, a person or the computer, plays anything before. A
   click still skips ahead; against a person the game goes on when both have seen them. It never waits longer than the attacks take.
3. **The ability's card (B):** it flies to the creature it came from, the right one, with no gold edge, and fades into it.
4. **Cards beside the plate (A):** name and picture, 113 by 80 at 1080, as wide as a hand card, below the lands. This replaces the
   whole cards of 70 by 50. Built 72 high: 80 would touch the gold edge (Decision 201).
5. **Costs (A):** "Option A and make sure every message follows this": mana symbols in the zoomed window and in every message.

## Decision 203 — How things get closed

**Owner, 2026-12-31, by prompt** (Canvas 120). Spec 0316. Released together with Commander for 3 and 4 players.

1. **The × (A):** 1 shared button for every window: square with round corners, the cross in its middle, 12 px from the window's top
   right corner.
2. **Its size (A):** 36 on windows, 28 in small places (notices, the chat, deck tabs). The chat's other buttons are 28 too.
3. **1 way each (A):** a window you only look at has the ×; a window that asks you to do something has Cancel beside its gold button and
   no ×. The report column in the game keeps its Close button (Decision 63). The card's close-up in the game gets the × in place of Close.
4. **Esc and a click outside (A):** Esc closes what is on top. A click outside closes windows you only look at and menus, never one with
   typing in it, and Esc asks first there. Notices, the chat and the report column stay until you close them. Owner: "make sure that a
   click outside of a message or window in the game that is asking you to pick something or make a decision doesnt disappear with a click".
   A card's own list of abilities and List Choices, which you open yourself, still close with a click on the table: "i agree with this
   since its a choice you could make".
5. **The words (A):** Close puts away something you looked at; Cancel leaves without doing it; Stop ends something that is running;
   Keep … is the safe button on an "Are you sure?" question.
6. **Deleting (A):** a bin deletes a deck and removes a card from a deck. An × never deletes. This replaces the × of Decision 173 Q4.

## Decision 204 — What the 500 games change

**Owner, 2027-01-01, by prompt** (Canvas 121). Spec 0317. A on 15 of the 17 choices.

1. **Faults (1 to 4, A):** the question of a Leyline shows; a second click on a land changes nothing while "Which Mana?" is open; a spell
   whose cost grows with its targets stops at what you can pay and says so; on the stack only what you can choose glows.
2. **Left as they are (5 and 6, B):** a report never steps aside for a question, and "Choose Which Effect Applies" gets no "Always This One".
3. **Clicks (7 to 9, A):** energy is 1 window with 1 answer; divided damage starts with 1 on each target; 1 click uses all the mana you
   already made that fits. It is never used without a click.
4. **Look (10 to 12, A):** every "do you want this extra?" has its question as the title and its answers at the bottom right, the gold
   one saying what you get; a reveal is a standard report, only for the other players; what has no card picture gets a finished plaque.
5. **Words (13 to 17, A):** the 10 broken sentences, the usual titles while playing for another player, the start of a Commander game for
   3 or 4, what to choose and where in place of "Only these can be chosen.", and 8 small fixes.

## Decision 205 — The attack and block emblems

**Owner, 2027-01-01:** "Can we look into improving the look of the block and attack emblem". By prompt (Canvas 122): "i like the shield on
A but i dont like the crossed swords can we design something else", then "A: 1 broad sword". Spec 0318.

1. Blocking is a steel shield with blue enamel; attacking is 1 broad steel sword with an orange enamel blade. Neither has a tile.
2. They are 48 pixels on a full-size card (34 before). Replaces the look of these 2 in Decision 65; every other mark keeps its tile.

## Decision 206 — The arrows, the lines and the number mark

**Owner, 2027-01-01:** "I want to rework how those look. so the attack arrow, target arrow, creature blocking attacker and any other
arrow. Also i want to change how the diamond emblem looks when selecting multiple cards or ordering cards." By prompt (Canvas 123). Spec 0319.

1. **Attack (A):** a curved steel blade with an orange enamel middle, wider toward its target, with a sword-point head. Blue while you
   choose blockers.
2. **Target (B):** a tapered gold ribbon with a fine point while you aim; 4 gold corners close in around the target and stay as its mark.
   Red for the other player's. This replaces the beam, the ripple, the bobbing triangle and the outline.
3. **Block (B):** a steel chain from each blocker to its attacker, with the steel shield where the chains meet.
4. **Small lines (A):** the line that pulls a creature to its new side, and the line from a question to a card it cannot stand beside,
   are the same gold ribbon.
5. **Number mark (B):** a small dark blue banner with gold trim hanging from a gold bar, in place of the yellow diamond. A tick means
   chosen with no order; orange counts damage.

## Decision 207 — A spell that is countered, and the plaque in a question

**Owner, 2027-01-01:** "yes, make the canvas for the beam and star card", and on the first drawings: "i think it should have more of a
spell getting distroyed/magic vibe to the graphic". By prompt (Canvas 124). Spec 0320.

1. **Countered (A, Burned away):** the countered card slides out beside the stack. A spell circle in the color of the card that countered
   it lands on it, fire eats it from the middle out, and its sparks stream to the graveyard.
2. **Its target is gone (D, The magic goes out):** corners on the empty place open, turn grey and fall. The spell's glow dies and it burns
   from its edges in its own color's embers, with no circle.
3. **A question about a card with no picture (A):** a small copy of the finished plaque, not the star card.
4. **The number banner in a window (A):** on the picture, just under the name bar at the right.

## Decision 208 — Cards that are not in your deck

**Owner, 2027-01-01:** "you said there is a canvas that you need to make for cards not in my deck". By prompt (Canvas 125). Spec 0321.

1. **A card in no deck (A):** its real picture from Arena's own copy, in the hand, on the stack, on the battlefield and close up. So does a
   card of your own deck that came without a picture. Where Arena has none, the finished plaque. Hidden cards stay hidden.
2. **A short list of cards (A):** their pictures side by side. Pointing at one shows it large, and 1 click casts it.
3. **Naming any card (A):** the list stays; pointing at a name shows the whole card beside the window.
4. **What was named (A):** pointing at the card shows the named card beside it, under "Named". A chosen type or color is a line:
   "Chosen: Angel".
5. **A mark for a card the game made (A):** none.
6. **3 small faults, all fixed:** "Back to your none" says "Don't cast it", the rows of the naming list fit in the window, and a short list
   says what your choice does.

## Decision 209 — Source Serif 4 takes the place of Inter

**Owner, 2027-01-01:** "there is another one. I dont remember its name but i dont really like how it looks. it feels to much like a modern
ui font, like a system font." By prompt (Canvas 126, 6 fonts on real screens): **D, Source Serif 4**. Spec 0322.

Everything read, counted or typed is Source Serif 4; Beleren stays for names. Sizes, weights and capitals of Decision 165 stay. The owner
also approved the font files by name: the 4 small-text files and the license from the maker's page.

## Decision 210 — Who is playing, in a game for 3 or 4

**Owner, 2027-01-01:** "I noticed while player its kind of hard to track who's playing what card and who is playing". After 400 Commander
games, by prompts on Canvas 127. Spec 0323. All of it is for games with 3 or 4 players; a game for 2 does not change, but for the small
faults.

1. "Option A, but lets give them random names as well": each opponent keeps 1 color all game and shows a face (a computer its commander's,
   a person their portrait; you stay gold). The computers' names are short and drawn at random for each game, never 2 alike and never a
   name of somebody at the table.
2. "A and C. make sure it doesn't conflict/collide with other elements": a banner with face, name and what they do above the big card,
   and the player's plate lights up in its own column.
3. Their side of the table lights up in their color, with a banner as a turn begins.
4. A fight between 2 others meets in the middle: each blocked attacker its own fight, everything not blocked hits together with 1 total,
   equal tokens as 1 card with a count, 8 seconds at most, a click skips.
5. A report that is not about you folds away after 6 seconds, in place of staying (Decisions 63 and 204 hold for the rest).
6. Commander damage: faces and bars in the players' colors.
7. All 10 small faults of the canvas.

## Decision 211 — The Deck Builder's card list is there before you are

Owner, 2027-01-01, by prompt, to their question "is there a way to speed up or cache the filters or something in the deck builder so users
dont have to wait": "Yes, all 4 (Recommended)", built after spec 0323:

1. The server prepares the search file right after a card update or a restart, and keeps it on disk.
2. The browser fetches it in the background once a player has signed in.
3. A daily update that changed no card changes nobody's file.
4. The filters stay ready when the page is left and opened again.
