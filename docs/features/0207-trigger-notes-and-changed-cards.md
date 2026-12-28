# 0207 — Trigger notes gone, and a card that changed in place is reported

**Status:** **Approved by the owner 2026-12-15** (by prompt; Phase 12 Decisions 74, 75 (Arena
half) and 76, `docs/history/phases/phase-12/PHASE_12_DECISIONS.md`). **Built (on main), not released.** *(2026-12-17, a documentation check: released in 1.103.0.)*
**Follows:** Phase 12 Gate 9 item 2, researched in `local/notes/phase-12/gate-9/item2-research.md`;
Canvas 30 (`local/notes/phase-12/canvases/canvas-30-trigger-cause-words/`, option A) and Canvas 31
(`canvas-31-specialize-face/`: c31-pic A, c31-window A, c31-sigil B = no sigil).

## Why

**The note (Decision 74).** The engine adds a bracketed note to a trigger's words when it goes on
the stack (`WrappedAbility.getStackDescription`: the trigger's "important objects"). Raffine,
Scheming Seer's attack trigger read "Whenever you attack, target attacking creature connives X,
where X is the number of attacking creatures. [Number Attackers: [Raffine, Scheming Seer (2),
Grizzly Bears (1)]]". The page cut a trailing "[...]" with a pattern that stopped at the first "]",
so a note holding a list was left half on the screen ("Grizzly Bears (1)]]"). Other labels: "Zone
Changer", "Card", "Room", "Attackers", "Player".

**The report (Decision 76).** When Bob's Skanos, Dragon Vassal specialized, Alice saw the card on
the table change with no word of what happened. The engine reveals a card that changed state to
the other players ("Transformed cards in ...", never to its own controller); the worker told it
as a plain reveal with a "→ battlefield" tag, or not at all.

**The picture (Decision 75).** The specialized faces are their own cards with their own pictures.
Whether Arena would wear one a deck carries was unknown.

## What the player sees

- **Raffine.** The trigger on the stack, in the order question and in the target window reads
  "Whenever you attack, target attacking creature connives X, where X is the number of attacking
  creatures. (Draw X cards, ...)" with no note, on both screens.
- **Skanos.** When Bob specializes Skanos white, Alice gets the standard report window: Bob's
  medallion, "Skanos, Dragon Vassal specialized into Skanos, White Dragon Vassal.", the new card
  (its own picture if the deck carries it, else the name tile) and the white colour plate,
  "Chosen". No "battlefield" tag: nothing moved. Bob gets no window.
- **A flip card.** "Bushi Tenderfoot flipped into Kenzo the Hardhearted.", the new card, no plate.
- **A face-down card turned face up** (morph, manifest, disguise): "A face-down card was turned
  face up: Grizzly Bears." (UI-011, Standard 3: the card was hidden, so the sentence names it only
  after it is shown).
- **A tile with no picture** in the report column keeps its name and type line inside the tile
  (they spilled over the caption below).

## Scope

- **Worker**:
  - `PlainWords.withoutNote` cuts trailing balanced "[Label: ...]" groups (a capital-letter label
    and a colon; a card's own "[+1]:" or "[-2]" brackets are no label). Called by
    `PlainWords.stackDescription` (every stack card's words) and by `MatchController.describe` and
    `withoutCause` (order questions, target windows).
  - `Causes.hiddenMove`: a trigger's cause ("why") never names a card moved where the other player
    cannot see it (into a hand or library from a hidden place, or face down). The research's open
    point; the note itself is now cut everywhere, and this guards the cause line too.
  - `MatchController.tellRevealed`: the engine's changed-state reveal to another seat becomes
    `changedInPlace`: `Causes.Told` with the sentence (`PlainWords.specializedInto`, `flippedInto`,
    `turnedFaceUp`), the card as it was as the source, the Specialize colour
    (`specializedColour`), and `inPlace`, so the card carries no `to`.
  - `Causes.revealFor`: `marks: [{kind: "color", color}]` for a Specialize colour.
  - `GameHost.watchCauses` (a refactor so a test can watch a game the host made).
- **Page**: `match.ts` `asReveal` reads `marks` (it dropped them); `triggers.ts` `withoutNote`, the
  same balanced cut, kept as a second guard in `copyWords` and `abilityWords`; `game.css`: the
  report column's no-picture tile clamps its words (`.gs-report-column .gs-win-bigcard-words`).
- **Checks**: `scripts/check-wording.py` rule `note` ("[Label: " in any player string of a Lab
  game), with self-test cases.
- **Pictures**: no Arena change (see As built). `DECK_PACKAGE_FORMAT.md` §5.0 names the files;
  the Deck Builder's half is a brief, `local/notes/phase-12/deck-builder-brief-0207.md`
  (ISO-002: this session never writes to Proxic Deck Builder).

## Rules and boundaries

- VEND-001: no engine patch. The note is cut where the worker makes the words.
- HID-001/HID-003: a hidden card is never named by a note or a cause; the face-up sentence names
  the card only once it is face up; both seats tested.
- UI-011, no "Forge" in player text: "specialized into", "flipped into", "turned face up".
- PROTO-006: the page shows `said` and `marks` as given.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0207-A | Raffine's real trigger on the stack has no note; "[Zone Changer: ...]", Extort's note and a Room's fold are cut; a card's own "[+1]:" stays | `Report0207Test.theEnginesNoteIsCutWhereTheWordsAreMade`, `aCardsOwnBracketsStay` |
| F-0207-B | A cause never names a card moved from a library into a hand, or face down; a move from the battlefield or graveyard is named | `Report0207Test.aHiddenMoveNamesNoCard` |
| F-0207-C | Bob's Skanos specializes white: Alice's `reveal` says "Skanos, Dragon Vassal specialized into Skanos, White Dragon Vassal.", by Bob, source the old name, the new card, the white plate, no `to`; Bob's `reveal` is empty | `Report0207Test.aSpecializedCardIsTheStandardReportForTheOtherPlayer` |
| F-0207-D | A flip and a face-up card are the same report; an ordinary library reveal is unchanged | `Report0207Test.aFlippedCardIsTheSameReport`, `aCardTurnedFaceUpIsTheSameReport`, `anOrdinaryRevealIsUnchanged` |
| F-0207-E | The page's cut: a note holding a list is cut whole | `frontend/src/battlefield/triggers.test.ts` (spec 0207 block) |
| F-0207-F | The real game screen: Alice's report (medallion, sentence, card, white plate, no tag), the flip report, the no-picture tile's words clamped | `frontend/src/battlefield/fixes0207screen.test.tsx` |
| F-0207-G | A Specialize face's picture is worn by the specialized card, never the front's; with none, the name tile | `server/.../match/board/MatchArtSpecialized0207Test.kt`; `DeckImportTest` "a Specialize card's faces are kept by their names" |
| F-0207-H | Lab: FACE-SPECIALIZE and FACE-FLIP's new `reported` step (seat 2's sentence and plate, no `to`, seat 1 none); MECH:Connive; `check-wording.py` (with `note`) over the traces | `scripts/check-groups.py 1`, `5` |
| F-0207-I | Real clicks on stack C: seat 2's report after Skanos specializes; Raffine's trigger on the stack | `frontend/e2e/match-groups.spec.ts`, shots below |

## Decisions for the owner

None open.

## As built (2026-12-14) -- what was built, not a change to the spec

- **Tests**: `Report0207Test` 7/7, `triggers.test.ts` 18/18, `fixes0207screen.test.tsx` 3/3,
  `MatchArtSpecialized0207Test` 3/3. Full worker suite 445/445, vitest 2856/2856.
- **Bites** (TEST-004), each caught and restored: note cut removed from `stackDescription` -> A
  fails (the note with the real attackers); `hiddenMove` always false -> B fails;
  `changedInPlace` call removed -> C, D fail; `inPlace` ignored -> C, D fail on the `to`; the page's
  `withoutNote` returning its input -> E fails (3 tests); the tile's `overflow: hidden` removed ->
  F fails; `asReveal` dropping `marks` -> F fails.
- **Lab** (F-0207-H): FACE-SPECIALIZE, FACE-FLIP and MECH:Connive PASS on this worker;
  `check-wording.py` 0 hits over the three traces. The note still appears in the traces' `GAME_LOG`
  frames (the engine's own log, admin only, never read by the wording check): expected.
- **Real clicks** (F-0207-I) on stack C, shots in `local/notes/phase-12/shots/0207/`:
  `FACE-SPECIALIZE--specialized--seat2.png` (Alice's report: sentence, card, white "Chosen" plate,
  no tag), `--seat1.png` (Bob: no window), plus the colour, close-up and cancelled shots of both
  seats; `MECH_Connive--question--seat1.png` (Raffine's trigger on the stack, no note) and
  `--after--seat1.png`. The deck used carried the five Skanos face pictures (colour blocks drawn by
  `make-ci-deck.mjs`, the owner's corpus has no Skanos faces): the specialized card wore its own
  face's picture on both tables and in the report, never the name tile.
- **Pictures (Decision 75)**: no Arena change. `DeckImporter.insertFaceArt` keeps any picture that
  no deck line names as `face:<lowercase name>`, and `MatchArt.card()` falls back to it after the
  printing (filed under the front's name, so never a specialized face) and the name. The
  `DeckImportTest` case uses the owner's real export and skips where that export or `dwebp` is
  missing (it skipped in this worktree); the server test and the real-click game prove the path.
- **Face-up wording**: "A face-down card was turned face up: X." (the decision named Standard 3,
  not the words).
- **Kept**: the page's own cut, as a second guard; the report caption under a picture still wraps.

## Follow-ups

- **Deck Builder sends the five faces** of each Specialize card (95 faces, 19 cards): the brief.
  Trigger: the owner opens the Deck Builder session. Decks sent before then show the name tile.
  *(2026-12-21, a documentation check: done in Proxic Deck Builder 1.5.0, "Send sideboards and
  Specialize faces to Proxic Arena (Arena specs 0215, 0207)", its rule ARN-019.)*

## Amendments

None.
