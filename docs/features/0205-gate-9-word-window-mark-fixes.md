# 0205 — Gate 9 word, window and mark fixes

**Status:** **Approved by the owner 2026-12-14** (by prompt: "Wrong words (4)" and "Windows & marks
(2)"; six plain fixes, no new look -- each makes the game do what is already approved).
**Built (on main), not released.** *(2026-12-17, a documentation check: released in 1.102.0.)*
**Follows:** Phase 12 Gate 9 defects **B4-D2**, **B5-D3**, **B5-D2**, **G9-B2-D04** and **B4-D1**
and the Petals of Insight observation (`local/notes/phase-12/gate-9/defects-batch4.md`,
`defects-batch5.md`), researched in `local/notes/phase-12/gate-9/fix-research-screen.md` items
3-7 and `fix-research-rules.md` #9 (Seek). No Forge patch (VEND-001).

## Why

Six things a player sees were wrong in 1.100.0:

1. **"Remove a counter fromBoot Nipper."** The engine's own stack words for removing counters glue
   the target's name to "from" and write "Remove 2  counters" with two spaces
   (`CountersRemoveEffect.getStackDescription`). Every "remove a counter from target ..." ability
   on the stack (Thrull Parasite, Vampire Hexmage, Power Conduit ...).
2. **A Room with both doors locked was called "Face-down".** The engine gives such a Room its
   EmptyRoom state, whose name is empty though the card is face up; the worker read an empty name
   as "face down" (the P6-I / §6.44 trap), so Ghostly Keybearer's trigger read "yours ->
   Face-down" and "Next: your trigger, at Face-down", and the worker's own sentences named it "".
3. **"CARDNAME" on screen.** Petals of Insight's "choose what it does" buttons read "... If you
   do, return CARDNAME to its owner's hand." (`MatchController.describe(List<SpellAbility>)` sent
   the engine's description unreplaced). Seven more places replaced CARDNAME but not NICKNAME.
4. **Seek New Knowledge's report said "on top" of a card put on the bottom.** The put-back report
   hardcoded "top": "Alice put a card from their hand on top of their library.", "-> top of
   library", for about 45 cards that put a card on the bottom (22) or shuffle it in (25).
5. **"Choose a type" ran off the screen at 1920x1080.** A tray lifted above the corner buttons kept
   its full height, so a long list (382 creature types) pushed its title above the table; the
   types were in the engine's order, not A to Z. Every lifted tray had the same fault.
6. **A dashed or blitzed creature had no hourglass** ("leaves at end of turn", approved in spec
   0186, Decisions 52 and 65). Hellspark Elemental had it; Mardu Scout cast for dash and Riveteers
   Requisitioner cast for blitz did not.

## What it does (plain English)

- Thrull Parasite's ability on the stack reads "Remove a counter from Boot Nipper."
- Bottomless Pool // Locker Room with both doors locked is "Bottomless Pool // Locker Room"
  everywhere: Ghostly Keybearer's trigger reads "yours -> Bottomless Pool // Locker Room". A real
  face-down card (a morph) is still "Face-down" to the other player and named to its owner.
- Petals of Insight's choice reads "... If you do, return Petals of Insight to its owner's hand."
  A legendary's short name (NICKNAME) is its short name, as the engine says it ("Raffine").
- Seek New Knowledge's report to the other player: "Alice put a card from their hand on the bottom
  of their library.", the card "-> bottom of library". A shuffle-in reads "Bob shuffled a card from
  your hand into your library." Brainstorm is unchanged ("on top of").
- "Choose a type" stays inside the table at 1920x1080, title and all, and lists the types A to Z
  (every type kept). Any tray lifted above the corner buttons is cut to the room left.
- Mardu Scout cast for dash wears the hourglass going to the hand; a blitzed creature the
  hourglass going to the graveyard, as Hellspark Elemental always did.

## Built

1. **Glued words** (`PlainWords.stackDescription` -> `PlainWords.tidyJoins`): "counter from" /
   "counters from" followed by a capital or a digit gets its space back; two or more spaces become
   one. The engine's generated stack text only, never a card's rules text (UI-011). The research's
   scan of every effect's stack words found no other glued join.
2. **Locked Room** (`ViewerSnapshot.cardName(Card)` and `cardName(CardView)`, new): a face-up card
   in the EmptyRoom state is named by its Original state ("Bottomless Pool // Locker Room"; for a
   view, its two door names). Used by:
   - `ViewerSnapshot.java`: the snapshot's `name` (only for a card that is not face down; the
     face-down branch, which decides what the other player may know, is unchanged) and `nameFor`
     for a face-up card;
   - `MatchController.java`: a reveal's names (`revealName`: a face-down card stays "Face-down
     card"; an empty name no longer means face down);
   - `Moves.java`'s moves: the name a move carries for a graveyard reason or a fizzle
     (`GameHost`, `Move.withWhy`). `Moves.java` itself has no empty-name shortcut: the research's
     line there is the zone rule `Moves.visible`, which decides by zone and the `faceDown` flag,
     never by the name; it is unchanged.
3. **CARDNAME / NICKNAME** (`PlainWords.named(text, name)`, one helper): CARDNAME is the card's
   name, NICKNAME its short name by the engine's own `Lang.getNickName` (as the engine's
   `SpellAbilityEffect` does). Used by `MatchController.describe(List)` (Petals of Insight), the
   opening-hand labels, `costOf`'s cost text, the alternative-cost parts, `choiceWords`,
   `triggerEffect` and the ability prompt, `SpellChoices.modes`, `States.onceText` and
   `PlainWords.effectWords` (which put the full name for NICKNAME). **The scan:**
   `scripts/check-wording.py` gains two rules, `placeholder` (CARDNAME or NICKNAME) and `glued`
   (`\bfrom[A-Z]`), read in **every** string of every frame sent to a seat (names and printed
   text too -- a mode's printed `text` was skipped by the other rules), never the admin's
   GAME_LOG. It already runs over every Mechanics Lab game in CI (and again over the boards as the
   server sends them), so it is Lab-wide with no new wiring; its `--self-test` (CI's checks job)
   carries four new cases.
4. **Put-back place** (`ActionReports.putBackPlace`, `putBackWords`): the place comes from the
   ability's own script -- `Shuffle$ True` or a shuffle right after it -> "shuffled";
   `LibraryPosition$ -1` -> "bottom"; else "top" -- for the sentence and each card's `to`. The
   report window's existing arrow words show "-> bottom of library" (no page change). The witness
   reader (`check-group-witness.py`) counts the shuffled sentence as PUT_BACK too.
5. **Lifted trays** (`GameWindow.tsx`: `trayLift`, `liftedStyle`, `TRAY_EDGE`): a lifted tray's
   `max-height` is `calc(100% - (lift + 12)px)`, so its top stays 12 px inside the table.
   **A to Z** (`QuestionWindows.tsx` `sortedChoices`): a `chooseSomeType` question's options sorted
   by their words (case-insensitive); every option kept with its own answer (UI-002); every other
   question keeps the game's order.
6. **Dash and blitz** (`States.castFor`, `States.read`).
   - **The cause, confirmed by a RUN** (the Gate 9 repro `b4-repro/b4-dash.py`, dash and blitz,
     with the catch in `States.of` logging and the SVar printed): the catch **never fired**, so
     the suspected cause (one failing read dropping every state) was not it. The engine's
     `PermanentEffect.resolve` first registers dash's delayed "return it" trigger, and
     `SpellAbilityEffect.registerDelayedTrigger` marks the card `EndOfTurnLeavePlay = "AtEOT"` at
     one timestamp; only then does it mark `"Dash"` (or `"Blitz"`, `"Warp"`) at a later one.
     `Card.getSVar` answers the **earliest** mark, so the worker read "AtEOT" (printed 24 times
     for each card, "Mardu Scout (1) EndOfTurnLeavePlay=AtEOT") and drew nothing.
   - **The fix:** the way the card was cast is the engine's own fact (`Card.getCastSA()`
     `isDash()` / `isBlitz()` / `isWarp()`, as the engine's "dashed" and "blitzed" card
     properties read it); the SVar stays the fallback.
   - **One read can't drop the others:** `States.of` now reads each state on its own
     (`States.read`): a read the engine can't answer loses only its own sigil and is said on the
     worker's log once per state and error (STUB-002: loud, never silent), counted in
     `States.FAILED`. Before, one try/catch around all of them returned no states at all.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0205-A | "Remove a counter fromBoot Nipper." and "Remove 2  counters fromBoot Nipper" mended; correct words unchanged | `WordFixes0205Test.removeACounterFromIsSpaced` |
| F-0205-B | A locked Room (EmptyRoom, empty engine name) is named "Bottomless Pool // Locker Room" in both seats' snapshots, `nameFor`, a view and a reveal; a morph stays "Face-down" to Bob and "Willbender" to Alice (HID-003) | `WordFixes0205Test.aLockedRoomIsNamedToBothSeats`, `aFaceDownCardIsStillHidden` |
| F-0205-C | Petals of Insight's two choices name it; `named` gives the nickname | `WordFixes0205Test.petalsOfInsightsChoicesSayItsName`, `theNamedHelper` |
| F-0205-D | Seek New Knowledge "bottom", Perish the Thought "shuffled", Brainstorm "top", with their sentences | `WordFixes0205Test.putBackSaysWhereTheCardsWent` |
| F-0205-E | A real dash and blitz cast through the engine's stack and resolve: `states.leaves.to` "hand" / "sacrifice"; cast normally, none; one failed read keeps the others | `WordFixes0205Test.aDashedCreatureLeavesToTheHand`, `aBlitzedCreatureIsSacrificed`, `castNormallyItStays`, `oneFailedReadKeepsTheOthers` |
| F-0205-F | Every lifted tray's top stays inside the table at 1920x1080 for every lift and height; the old style ran off; only Tray lifts | `frontend/src/battlefield/tray0205.test.tsx` |
| F-0205-G | The real Tray rendered under the corner buttons measures its lift and takes the cut height | `tray0205.test.tsx` |
| F-0205-H | "Choose a type" A to Z, every option kept; other questions keep the order; the window uses it | `tray0205.test.tsx` |
| F-0205-I | In real Lab games: dash -> hand, blitz -> sacrifice on both seats; Thrull Parasite's stack card; Seek's report "on the bottom of" / `to: bottom`; the locked Room named on both seats, no face-up "Face-down"; Petals' labels | `scripts/check-fixes-0205.py` (CI's Lab list, `fixes-0205`; its `--self-test` in CI's checks job) |
| F-0205-J | No CARDNAME, NICKNAME or glued "from" in any player text of any Lab game | `scripts/check-wording.py` rules `placeholder`, `glued` (CI's Lab job, every game) |
| F-0205-K | The same by real clicks on stack C, shot from both seats where it differs | `frontend/e2e/match-groups.spec.ts` (below) |

## As built (2026-12-14)

- **Unit tests.** `WordFixes0205Test` (10 tests) and `tray0205.test.tsx` (8) pass; the full
  worker suite (428, 0 failures) and vitest (219 files, 2835 tests) pass.
- **Bite (TEST-004).** Each fix undone in turn fails its test: no `tidyJoins` (F-0205-A); the
  snapshot name or `nameFor` without `cardName` (F-0205-B); `describe` without `named`
  (F-0205-C); `putBackPlace` always "top" (F-0205-D); the leaves read from the SVar only (two
  failures, F-0205-E); the tray without its `max-height` (F-0205-F, G); no sort (F-0205-H).
  Two mutants survive as equivalent: `cardName` in the snapshot's face-down branch (a hidden
  viewer returns earlier) and `revealName`'s face-down branch (a face-down view's name is empty,
  which the fallback already calls "Face-down card"). On the 1.100.0 worker,
  `check-fixes-0205.py` fails counter, seek, room and petals and cannot see dash or blitz
  (exit 1); `check-wording.py` finds 5 hits in those games (4 glued, 1 placeholder); on this
  worker, 0 hits in 1313 strings and every case PASS.
- **Lab.** Gate 9 batches 2, 4 and 5 in full on this worker: 59, 65 and 91 recipes, all PASS
  with their witness; over their 215 games check-wording (20270 strings, 0 hits),
  check-snapshot-first, check-hidden-hands, -log, -tops, -mulligans, -information and
  check-kinds all OK. The only "fromBoot" left is the admin's GAME_LOG (the engine's own log).
- **Real clicks, stack C (F-0205-K),** `match-groups.spec.ts`, shots in
  `local/notes/phase-12/shots/gate-9-groups/` (recorded with sha256 in
  `docs/phase-12/register/group-evidence/batch-1,2,4,5.json`):
  CNT-ANY (stack card "Remove a counter from Boot Nipper."); MECH:Seek, both seats (seat 2's
  report "Put a card from their hand on the bottom of their library.", a face-down card
  "-> bottom of library"); MECH:UnlockDoor, both seats ("yours -> Bottomless Poo..." and "at
  Bottomless Pool // Locker Room", seat 2 "RudeLeft's -> ..."); ZM:Stack>Hand (Petals of
  Insight's choice names it); CH-TYPE (the window's title inside the screen, types A to Z:
  Advisor, Aenar, Aetherborn ...); KW-ALT-CAST, both seats (the dashed Mardu Scout with haste and
  the hourglass). The seat 2 shots of MECH:UnlockDoor and KW-ALT-CAST were taken with a run-only
  `witness.hidden` (the driver shoots both pages only for a hidden witness); the recipes are
  unchanged. MECH:UnlockDoor's first run (third game of a long run) stalled before its door
  question and the game ran on to turn 165; it passed twice on its own.
- **Evidence.** B4-D2, B5-D2, B5-D3 and G9-B2-D04 resolved (CNT-ANY, MECH:Seek,
  MECH:UnlockDoor, CH-TYPE verified). ST-LEAVES-EOT keeps defect B4-D1 for the part still
  open -- another card's delayed "exile it at the next end step" is not marked (proposed
  partial-backlog, for the owner) -- with the dash and blitz part noted as resolved.
  *(2026-12-21, a documentation check: BG-183 / ST-LEAVES-EOT was re-run and verified on
  2026-12-17 by Phase 12 Decision 93 (spec 0219); the other card's delayed "exile it at the next
  end step" stays unmarked as a known limit, STUB-005 (`States.leaves`), per
  `docs/phase-12/register/group-evidence/batch-4.json`.)*

**Follow-up seen, not fixed here:** Extort's stack words show the engine's raw object text
("[Card: Battlegrowth, Activator: Alice, SpellAbility: ...]") in a Lab game (batch 4); the
scan's rules do not cover it. *(2026-12-21, a documentation check: fixed by spec 0207, released in
1.103.0 -- the engine's bracketed note is cut where the worker makes the words, Extort's included,
and `check-wording.py` gained the `note` rule.)*

## Amendments

None.
