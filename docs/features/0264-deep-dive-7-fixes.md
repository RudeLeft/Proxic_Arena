# 0264 — Deep dive 7 fixes: foretold counters, the search window, Brainstorm, mana on the act button, eight smaller fixes

**Status:** **Approved by the owner 2026-12-22 (Decision 131 Q1, Q3, Q4, Q5 and Q6, by prompt on Canvas 62).** Built,
released in 1.120.0 (2026-12-23); see the As-built note at the end.

The drawing is the target: `local/notes/canvases/canvas-62-deep-dive-7/` (index.html, `shots/`). The findings, with
steps, screenshots and the smallest fix: `local/notes/deep-dive-7/A-live.md` (A-01 to A-12) and `B-sizes.md`
(B-01 to B-04). Item letters below name those findings.

Not in this spec: the modes on a stack card (Decision 131 Q2, now Decision 132) and the copy mark (Q6 item 5) are in
spec 0265; the 13 taste notes (Q7) get their own spec once the owner has picked on Canvas 65 *(since picked: Decision 134, spec
0266)*.

## What a player sees change

### 1. A foretold counterspell is offered when it can counter, and greyed when it can't (Q1 A; A-01, A-05)

**Game example:** you foretold Saw It Coming on turn 1. On turn 3 the other player casts Counterspell at your
Grapeshot. You have the mana: the foretold Saw It Coming is now a live choice, both from the card in exile and in
List choices, and it can counter their Counterspell. Once the stack is empty it is still listed, but greyed, with
"No spell to counter" beside it, and clicking it does nothing. The same for Saw It Coming in your hand: its
"Counter target spell" choice is greyed with "No spell to counter" while nothing is on the stack (today it is live and
clicking it closes the window with nothing said).

**How it is built:**
1. **Reproduce first.** A scripted test game that sets the exact moment up: a test deal (spec 0098,
   `POST /api/matches/test-deal`) gives one seat Saw It Coming and Islands, the other a spell and Counterspell; the
   first seat foretells on its turn, a later turn comes, the other player casts a spell, and the first seat gets
   priority. A Mechanics Lab scenario is used instead where the worker's offered list must be read directly. The
   test records what the game offers at that moment (the offered list, as `chooseSpellAbilityToPlay` sends it) and
   what the screen shows. It must fail on today's build, showing the missing offer, before anything is changed
   (TEST-004).
2. **Find the cause**, in this order: the engine's own offer (does Forge list the foretold card as castable at that
   moment?), the worker (does it drop or merge the offer, for example by the face-down card's id or a hidden-id
   strip), the page (does the fan or List choices filter it). The cause and its evidence go in this spec's As-built
   note. If the engine itself is wrong, the difference is written in `docs/register/RULES_DISCREPANCIES.md` (ARCH-007)
   and fixed by a Forge patch under VEND-002, never worked around in the page or the worker (ARCH-002).
3. **The greyed choice comes from the game, not the page.** Whether "Counter target spell" has a spell to target is
   the engine's answer, passed on the way Cryptic Command's modes window already gets its greyed "Counter target spell
   / No spell to counter" (`match.ts`, the greyed-mode reason, `QuestionWindows.tsx`). The page draws the reason; it
   never decides that a spell can't be cast. A greyed choice keeps its place in the list with its reason (Standard 4 items 2 and
   9, Decision 125 S3).

**Acceptance check (what a player sees):** in a real game (TEST-012), with the other player's spell on the stack, the
foretold Saw It Coming is offered in List choices and from the exiled card, and choosing it counters that spell (the
spell lands in its owner's graveyard, Saw It Coming resolves). With an empty stack, List choices shows the foretold
Saw It Coming greyed with "No spell to counter", and the hand card's popup shows "Counter target spell" greyed with the
same words; clicking either leaves everything as it was. The test reads the words and the greyed look on screen, from
the other seat too (HID-003: the other player sees a face-down card in exile, never its name, until it is cast).

**Narrowest test:** the scripted reproduction from step 1, turned into the regression test (it fails before the fix),
plus one `match-*` e2e spec that plays it with real clicks.

### 2. The search window stops short of the stack (Q3 A; A-03)

**Game example:** Demonic Tutor resolves; the search window opens beside the stack with its right edge 8 px clear of
the Demonic Tutor card, its notch pointing at it. The card's name is read in full ("Demonic Tutor", not
"nic Tutor"). The window is about 80 px narrower; seven cards still fit in a row.

**What changes:** the library-search tray (`CardTrays.tsx`) is placed like every other window (Standard 4 item 1:
never over its card or the stack, one fixed 8 px notch-to-card gap); its right edge is capped at the stack column's
left edge minus the gap.

**Acceptance check:** in a real game at 1920 x 1080, Demonic Tutor resolving: the search window and the Demonic Tutor
stack card do not overlap, the gap between them is 8 px in the game's 1080 units, and the stack card's name is not
cut. Also at 2560 x 1440 (UI-006).

**Narrowest test:** a placement unit test over the tray's box and the stack card's box (fails today: 70 px overlap),
and the gap read in the real game.

### 3. Brainstorm's put-back: clear words, picks, Done, then the order (Q4 A; A-04)

**Game example:** Brainstorm resolves; you drew three. The window says "Put 2 cards from your hand on top of your
library" and "Click two cards in your hand. You choose their order next." Each card you click gets a gold gem (1, 2)
and the window counts "2 of 2 chosen". A second click on a card takes it back. Nothing is sent until you press
"Done with 2 cards". Then the game's usual order window asks "Put cards back in order": you click the card you will
draw first, then the other, and press Done. The act button's line says "Put 2 cards back".

**What changes:** the heading no longer says "Choose up to 2 cards from your hand (2 more needed)": the count is
exact and it says where the cards go. The second pick no longer sends at once (Standard 4 item 3: several picks end
with Done and the count, never automatically). The order step is the order window the game already has for cards put
back in order. Where the heading's words come from (the game's question or the page's wording table) is found in the
build and fixed at that source; if the order is not asked because the engine orders the cards itself, that is
recorded as a discrepancy first (ARCH-007), since the rules give the player that choice.

**Acceptance check:** in a real game, Brainstorm resolving: the heading reads "Put 2 cards from your hand on top of
your library"; after one click one gem shows and nothing is sent; a click on the same card removes its gem; after two
clicks nothing is sent until Done; the order window then appears, and the card placed first is the one drawn by the
next draw (read from the hand after a draw, from the player's own seat). The other player never sees which cards went
back (HID-003, both seats).

**Narrowest test:** one `match-*` e2e spec with a dealt Brainstorm (spec 0098 deal) doing exactly the above.

### 4. The act button draws mana symbols (Q5 A; B-01)

**Game example:** Monitor Monitor's reroll: the die shows 4 and you may pay {1} to reroll. The act button's line reads
"Reroll the 4 for" followed by the drawn mana symbol for 1, the same as the window's title above it, never the raw
text `{1}`.

**What changes:** the act button's "Your move" line (`yourMoveWords` in `GameScreen.tsx`, which takes the window's
heading) draws mana codes with the game's mana symbols, as the window title does. Every heading that can carry a cost
is covered, not only the reroll (pay and cost titles included).

**Acceptance check:** the reroll question (as `match-dice` sends it) shows a mana symbol picture on the act button
and no "{" or "}" anywhere in the button's words; the same for one pay question with a cost in its heading.

**Narrowest test:** a unit test drawing the act button with a heading that carries `{1}` and `{U}{U}` (fails today on
the braces), plus the existing `match-dice` e2e reading the button.

### 5. Eight smaller fixes (Q6 A, all but the copy mark)

Each is narrow; each check is what a player sees.

| # | Fix (finding) | What the player sees | Acceptance check and narrowest test |
|---|---|---|---|
| 5a | **Esc closes List choices** (A-06) | Esc closes the List choices window, exactly as it closes the pile viewer. Nothing else on the window changes. | Open List choices, press Esc: the window is gone and the act button is back. Vitest on the window with a real key event (fails today), and one real press in an e2e. |
| 5b | **The act button says what the window asks** (A-07) | "Choose a card to discard" for Collective Brutality's and Thoughtseize's hand choice, "Put 2 cards back" for Brainstorm, instead of "Choose from these". Demonic Tutor keeps "Search your library". | The act button's words in those three moments (`matchText.tsx`, `CardTrays.tsx`). Vitest per window kind (fails today with "Choose from these"); the Brainstorm e2e of item 3 reads it. |
| 5c | **Tab reaches the opening-hand cards** (A-08) | Tab stops on each card of the opening hand (white focus ring) and shows the same name note as pointing does. | Vitest: Tab from Peek moves to the first card and its name note is shown (fails today: the cards are disabled buttons, `OpeningHand.tsx`). The cards stay unclickable while they can't be chosen, but can take focus. |
| 5d | **List choices: Tab names the card, and the note clears the words** (A-09) | Pointing at a choice or reaching it with Tab shows the card's name note above the row, never on top of the choice's words. | Vitest: Tab to a choice shows its name note, and the note's box does not overlap the choice's words box (fails today on both). |
| 5e | **A clearer pointer to a buried stack card** (A-11) | When a spell aims at a stack card hidden under another (Counterspell at Grapeshot's copies), the outline goes on the strip of the target you can still see, and the arrow has a dark rim so it shows on a red card. | Board test: a target under another stack card wears its outline on its visible part (the outline's box lies inside what is not covered), and the arrow carries the rim. Fails today (the outline is under the front card). |
| 5f | **The card being cast clears the stack's player pictures** (A-12) | The big card being cast waits just left of the stack's player pictures and order numbers, so the top stack item's picture and "1" stay in sight. | Board test with two stack items and a card being cast: the cast card's box does not overlap any stack player picture or number (fails today). Seen once in the real game. |
| 5g | **The catalog draws windows at the real screen scale, and Discard at the shared size** (B-02, B-03) | Owner and builders only: at 2560 and 3840 wide, `/dev/catalog` draws every window at the same scale as the real game (760 px wide at 3840 x 2160 for a 380 px window), and its Discard act button at the same size as the other act buttons (259 x 70 at 1920). | The catalog e2e measures a window's width at 1920 and 3840 (doubles) and the Discard entry against the other act entries (equal). Fails today (380 at both; 216 x 58). |
| 5h | **The dice test measures in the game's units** (B-04) | Nothing a player sees. `match-dice.spec.ts` "beside the card on the stack" checks the die's distance in the game's 1080-tall units, not 90 screen pixels, so it passes on bigger screens where the game is right. | Run at 1920 x 1080 and 3840 x 2160: passes at both (fails at 3840 today, 174 screen px). |

## Rules (ARCH-007)

Read from the Comprehensive Rules of 2026-11-06 on disk (`local/notes/phase-12/rules/MagicCompRules-20261106.txt`;
the numbers checked against `docs/register/CR_RULE_NUMBERS.txt`).

- **Item 1 touches the rules.** 702.143a: a foretold card may be cast after the turn it was foretold, for its foretell
  cost, and its owner may look at it in exile; 702.143b: foretelling is a special action; 406.3: a card exiled face
  down can't be examined by other players. 117.1a: an instant may be cast any time its player has priority. 601.2c:
  targets are chosen as the spell is cast; 115.1a: "Counter target spell" is a targeted spell; 115.5: a spell can't
  target itself; 601.2e: a spell that can't legally be cast returns the game to before it was proposed. So: Saw It
  Coming with a spell on the stack is a legal play the player was denied (today's fault), and with no spell on the
  stack it can't be cast (offered live today). The fix makes the offer match the rules, from the engine's answer.
- **Item 3 touches the rules.** Brainstorm's put-back is the player's choice of order: 401.4 (cards put in a library
  position at the same time are arranged by their owner, who doesn't reveal the order); 608.2c (the spell's
  instructions in order). Picks taken back before Done change no game action (nothing is sent until Done).
- **Items 2, 4 and 5 are presentation only:** placement, words, the keyboard, pointers and tests; no choice, timing,
  legality, zone or hidden-information outcome changes.

RULES_FIDELITY row: 0264, "Fixed toward the rules" (item 1; item 3 if the order step was missing in the engine's
question), the rest Faithful.

## Hidden information

The foretold card stays face down for the other player in exile and in every window until it is cast (406.3,
702.143a): its greyed or live choice is shown only on its owner's screen. The Brainstorm put-back's cards and order
are shown only to their owner. Both checked from both seats (HID-003); the dealt games' records pass the hidden checks
(as spec 0098's F-0098-D).

## Checks

Per the lean testing brief (2026-11-15): each item's narrowest test, failing first on today's code (TEST-004); one
real-click game for items 1 and 3 (TEST-012); vitest, tsc, lint; the `ci/check-*.mjs` checks; the e2e specs whose code
or helpers this touches. Before and after screenshots at 1920 x 1080 of items 1, 2, 3 and 4, looked at before the
owner is told it is done (TEST-011). Tests read what a player sees (TEST-014): words, greyed looks, boxes, notes; no
screen-reader words added (Decision 125).

## As-built note (branch p0264)

- **Item 1, the cause (worker, not Forge).** The worker's own offer filter (`MatchController.chooseSpellAbilityToPlay`)
  asked whether the foretold card could be cast now *of the face-down card in exile*. A face-down card has no types,
  so Saw It Coming was not an instant to that check and fell back to sorcery timing: offered only in its owner's main
  phase with an empty stack, never in answer to a spell. Forge itself casts it face up (`Spell.getAlternateHost`) and
  was right. Separately, Forge's `TargetRestrictions.hasCandidates` answers yes for any stack target, so with nothing
  to counter it was offered live (Forge then rolls the cast back). Fix: `allowedNow` asks of the card as it is cast;
  `WhyNot.targetless` counts real stack candidates (`getNumCandidates`, as Forge's CharmEffect does); a spell in hand
  or foretold that has nothing to target gets a greyed row with why ("No spell to counter"). No Forge patch. Tests:
  `Foretold0264Test` (F-0264-A offered with a spell on the stack, on either player's turn; F-0264-B not offered live
  with none), both failing on the old filter. The List choices window now draws a card's greyed rows under its live
  ones (dashed, not a button), so every greyed row the worker sends shows there too (the battlefield's "not now" rows
  as well), not only Saw It Coming's.
- **Item 2.** The library search tray stands left of the stack card it is about *and* of the stack's caster pictures
  and order numbers (Standard 4 item 1), its notch on its right edge aimed at the card's middle, the notch's tip 8 px
  from the stack's leftmost piece. So it is narrower than the spec's "about 80 px" guess when badges stand left of the
  card. `trayBeside` / `trayNotch` (GameWindow.tsx), F-0264-J.
- **Item 3.** The put-back is said as it is: "Put 2 cards from your hand on top of your library. Choose 2 cards in your
  hand. You choose their order next." (no "2 more needed"; "Choose", not "Click", per check-words). Picks are held with
  gems, can be taken back, and end with Done (`CostPicks.takesBack` no longer leaves out "to the top"); the page no
  longer numbers them in the hand or answers the order itself, so the order window asks. Its title stays the existing
  "Put them back in order" (the spec said "Put cards back in order"). `Brainstorm0264Test`, `CostPicksTest`,
  F-0264-D. `match-card-trays` and `match-reports-comfort` follow the new steps.
- **Item 4.** The act button's line and its hover note draw `{1}`, `{U}{U}` as mana symbols (ManaText). F-0264-E.
- **5a** Escape closes any tray that has a close (List choices), at the action pop-up's place in the Escape order.
  F-0264-F. **5b** `shortAsk` (matchText.tsx): "Put 2 cards back"; another player's hand for a discard says "Choose
  one to discard": the spec's "Choose a card to discard" is 157 px, wider than the act line's 149 (actFit), so the
  short form is used. Demonic Tutor keeps "Search your library". F-0264-G. **5c** an opening-hand card that can't be
  chosen is a focusable button that does nothing on a click (`gs-opening-still`), so Tab shows its name note.
  F-0264-H. **5d** a List choices choice carries its card's name note (Tab shows it), and a note for a piece of a
  List choices row stands beside the whole row, as a plate's piece does. F-0264-I. **5e** a buried stack target's
  outline goes round its strip in sight (`--tp-shown`), and the arrow has a dark rim. F-0264-K. **5f** over a stack,
  the card being cast waits left of the stack's caster pictures and numbers (F-0264-L; F-0110-A updated: its place
  across no longer equals the empty stack's). **5g** every catalog stage is laid out at 1080 tall and drawn at the
  game's zoom (`uiScaleFor`), and the Discard entry at the rail's scale; catalog.spec measures both. **5h**
  match-dice divides the die's distance by the screen's zoom.
- **Removed** with item 3: the hand numbers (`.gs-hand-num`, its layer `handNumbers`, the `--lh-30px` token).
- **Fixture:** `protocol/fixtures/deep-dive-7-deck` (ci/decks.json), played by `frontend/e2e/match-deep-dive-7.spec.ts`.
- **Real-click game** (`match-deep-dive-7`, stack B, 1920): Saw It Coming greyed with "No spell to counter" in its
  hand pop-up and in List choices; foretold twice, then cast from exile on the guest's turn against Lightning Bolt
  (the host's life stays 20, and the guest's page never names the face-down card before the cast); Brainstorm's
  put-back line and act button, gems in the hand, Done, then the order window, Thoughtseize drawn first; Demonic
  Tutor's tray clear of the stack card; Thoughtseize's act line "Choose one to discard"; Escape closes List choices.
  `catalog`, `match-opening-hand`, `match-dice` (at 1920 and at 3840 x 2160), `match-card-trays` and
  `match-reports-comfort` pass on stack B.
- **Left as it was:** once both put-back picks are held, the window shows Pass beside "Done with 2 cards" (the pick
  windows' existing footer).
