# Phase 12 — Gate 2 findings closure

Written 2026-12-14 for Gate 9 (master prompt §12, completion bullet 1: "every finding closed or
open"). One row per Gate 2 inventory finding, all 94, saying how it ended: fixed by a spec, kept by
an owner decision, deferred, or still open. Nothing here is a new decision; where no record closes a
finding, the row says **Open** and what is missing.

**Sources.** The findings: `docs/phase-12/inventory/card-and-player-state.json` (F-CARD, 24),
`layers-and-input.json` (F-LAY, 15), `look.json` (L, 17), `on-screen.json` (F-SCR, 11),
`windows-and-messages.json` (F-WIN, 27). The closures: the specs in `docs/features/` (0169-0206),
`docs/phase-12/PHASE_12_DECISIONS.md`, `PHASE_12_APPROVED_STANDARDS.md`, the proposals in
`docs/phase-12/standards/`, and `ROADMAP.md`. Most specs cite a standard, not a finding ID, so a row
is closed by tracing finding → proposal item → Decision → spec, and for the less certain ones by
reading today's code (named by file and symbol).

**Kinds.**
- **Fixed**: a released spec changed it (the spec named).
- **Partly fixed**: a spec fixed part; the rest is named and is open or deferred.
- **Kept**: an owner decision (Phase 12, or an earlier spec the owner approved) keeps it as it is.
- **Deferred**: a spec named it as later work. None of the three that were (F-WIN-03, -04 and -25,
  fixed by spec 0221 since) was an owner deferral, and none had a ROADMAP row: each was deferred by
  spec 0172's "Decided here" list to "the later words spec".
- **Open**: no spec, decision or deferral closes it.
- **Clean**: the finding was a check that found nothing wrong.

**Counts (94).** Updated 2026-12-17 by specs 0222 and 0220 (released in 1.108.0); spec 0220:
F-CARD-13, -15, -16 and -24 fixed, F-CARD-23 kept (Decision 95). Spec 0221: ten F-WIN findings fixed (below).
Spec 0223 (Decision 95 S8 B, released in 1.108.0): L-16 fixed, L-11 and L-14 kept, L-15's shadows
fixed (its paddings still open). Spec 0224 (the second analysis, Decision 95 S8): F-SCR-11 fixed
(spec 0183 fix b) and F-SCR-09 clean, as Decision 95 records; nothing is Open now. Spec 0226
(Decision 98 S2 A, released in 1.110.0): L-15's paddings fixed, so L-15 is Fixed and nothing is
Partly fixed. *(2026-12-18, a documentation check: specs 0220-0224 were released in 1.108.0.)*

| Kind | F-CARD | F-LAY | L | F-SCR | F-WIN | All |
|---|---|---|---|---|---|---|
| Fixed | 21 | 13 | 15 | 9 | 24 | **82** |
| Partly fixed | 0 | 0 | 0 | 0 | 0 | **0** |
| Kept | 3 | 2 | 2 | 1 | 2 | **10** |
| Deferred | 0 | 0 | 0 | 0 | 0 | **0** |
| Open | 0 | 0 | 0 | 0 | 0 | **0** |
| Clean | 0 | 0 | 0 | 1 | 1 | **2** |
| Total | 24 | 15 | 17 | 11 | 27 | **94** |

The 36 findings the Gate 9 audit found cited nowhere were checked first; 21 of them turned out to be
fixed or kept (19 fixed by a spec that cites the standard instead of the ID, such as L-01 to L-10,
L-12, L-13 and L-17 by spec 0171; F-CARD-08 and F-LAY-06 kept by a Decision); 5 were partly fixed
and 10 open then, all closed since (see Counts).

---

## Card and player state (F-CARD, Gate 7 / Standard 6)

| ID | What it was | Closure |
|---|---|---|
| F-CARD-01 | Printed deathtouch, first strike, trample and the like showed nothing while attackers were chosen | **Fixed** by spec 0178 (Decision 49 D1: every combat ability shows all the time, printed or given) |
| F-CARD-02 | The close-up did not say what was gained, from where, or until when | **Fixed** by specs 0182 (`givenBy`, the "+" corner, Decision 50 D3) and 0187 (given abilities with source and how long, Decision 50 D5) |
| F-CARD-03 | No mark key; one browser tooltip for the whole mark column | **Fixed** by specs 0178 (a note per sigil when pointed at) and 0187 ("Sigils on this card", Decision 49 D7) |
| F-CARD-04 | Eight states drawn on the card (can't be blocked, lost all abilities, a copy, phased out, shields, prevent-next, prepared, held in exile) were missing from the close-up | **Fixed** by spec 0187 (the close-up's sections) and spec 0196 (the close-up lists every state sigil) |
| F-CARD-05 | Marks that never fold ran out of room and were drawn on top of each other | **Fixed** by spec 0178 (one column, a fixed order, overflow into "+N"; Decision 50 D2; the "+N" is a "…" mark since spec 0257, Decision 124) |
| F-CARD-06 | On a busy card counters and gained marks collapsed into one "··· N" | **Fixed** by spec 0178 (counters never fold; the "+N" note lists what folded; since spec 0257 a "…" mark, its note "Also on this card") |
| F-CARD-07 | Only ten gained keywords had a mark (infect, wither, fear, shadow ... showed nothing) | **Fixed** by spec 0178 (a sigil per glance kind, the "more abilities" sigil for the 37 moment-only kinds) |
| F-CARD-08 | Playable, attacker-pickable and legal-target cards all breathe the same gold | **Kept** by Decision 26 (gold = "you can click or choose it", whatever the kind) and Decision 36 (one choosing look) |
| F-CARD-09 | Gold meant too many things; TARGET and ATTACKING were the same colour | **Fixed** by spec 0171 (Decision 26: ATTACKING orange) and specs 0178 / 0193 (sigil rims never gold) |
| F-CARD-10 | Several meanings rested on colour alone (P/T up or down, whose stack card, whose aim, three blues) | **Kept** by Decisions 26 and 50 D4 (the owner chose the colours; damage is the orange toughness). Spec 0171 made focus a white ring and block one blue; the close-up says each in words (spec 0187) |
| F-CARD-11 | One word slot: one state word hid another | **Fixed** by spec 0178 (Decision 51 D8a: attacking, blocking, tapped as state sigils side by side) |
| F-CARD-12 | A blocked attacker had no state of its own | **Fixed** by spec 0186 (the clasp, Decision 51 D8b), replaced by spec 0188 (the blue tether, Decision 56) |
| F-CARD-13 | Different protections shared one picture | **Fixed** by spec 0193 (protection from a colour holds that colour's mana symbol; Decision 65) and spec 0220 (Decision 95 S1 A: hexproof from a colour holds that colour's symbol; protection from creatures a claw, from artifacts a gear, from everything a star; `marks.tsx` `holdsOf`, `sigilEmblems.tsx` `holdsPicture`, gate `ci/check-sigils.mjs` `checkHolds`) |
| F-CARD-14 | The owner of a controlled card was never shown | **Fixed** by specs 0186 (the borrowed sigil names the owner and how long, Decision 51 D8c) and 0187 (the owner line) |
| F-CARD-15 | Dungeons completed were sent and shown nowhere | **Fixed** by spec 0220 (Decision 95 S3 A: a map sigil with the count on the player plate, its note naming the dungeons; `PlayerSigils.tsx` `plateSigils`, `dungeonNote`; since spec 0250 a dungeon row on the plate, `plateMarks.tsx`, and `PlayerSigils.tsx` is gone) |
| F-CARD-16 | The regeneration shield count was not drawn | **Fixed** by specs 0178 / 0187 (the count in the note and the close-up) and spec 0220 (Decision 95 S2 A: several shields are one sigil with the count drawn on it, as prevent damage and a sprocket; `marks.tsx` `columnSigils`) |
| F-CARD-17 | Counters without a picture read as two letters ("DE", "Fl") | **Fixed** by spec 0182 (rare kinds as a word, a battle's defense in its bottom bar, one keyword counter shown once; Decision 50 D4) |
| F-CARD-18 | Three icon families and three picture boxes for one job | **Fixed** for card sigils by specs 0178 and 0193 (one tile family, Decisions 50 D2 and 65). Player sigils keep their own look by Standard 6 item 3 (spec 0193 kept them); since spec 0250 the plate's rows wear the same tile (Decision 115) |
| F-CARD-19 | Game-screen colours were almost all raw values | **Fixed** by spec 0171 (one named colour list, `colours.ts` `COLOUR`; AGENTS UI-010 with `ci/check-colours.mjs`) |
| F-CARD-20 | "Inter" named for mark numbers but never shipped | **Fixed** by spec 0171 (Standard 2 item 6: "Inter" removed; F-0171-F) |
| F-CARD-21 | Mark and badge sizes had no named token and no minimum | **Fixed** by spec 0178 (sigils grow with the card, never under 20 px; F-0178-D). Not an AGENTS gate |
| F-CARD-22 | The other face of a two-faced card could not be inspected in a game | **Fixed** by spec 0187 (Turn over in the close-up; Decision 49 D8) |
| F-CARD-23 | The mulligan count disappeared after the opening hand | **Kept** by Decision 95 S3 A (owner: the mulligan count stays as it is, shown only before turn 1; `stops.ts`, `OpeningHand.tsx`) |
| F-CARD-24 | No rules text is sent; a card with no picture shows none | **Fixed** by spec 0220 (Decision 95 S4 A: the worker sends `rulesText`, the server drops it wherever it attaches a picture, so only a card or token with no picture carries it; its name, type and words with mana symbols stand in the picture's place on the table, in the close-up and in reports; worker `ViewerSnapshot.rulesText`, server `MatchArt.wearing`, page `RulesWords.tsx`); since spec 0227 (Decision 98 S5 A) words too long for the table's window end in "…" after the last whole word that fits (`RulesWords` `fit`), the close-up still whole |

## Layers and input (F-LAY, Gate 4 / Standard 1)

| ID | What it was | Closure |
|---|---|---|
| F-LAY-01 | No one list of layers: 81 style rules and 50 inline numbers | **Fixed** by spec 0170 (`layers.ts`, AGENTS UI-009 with `ci/check-layers.mjs`; Decision 18) |
| F-LAY-02 | Everything competed in one flat list; the arrows sat at one fixed place among card families | **Fixed** by spec 0170 (the arrows' place over every card, Decision 21) |
| F-LAY-03 | The aiming beam and the settled beam were drawn on two levels | **Fixed** by spec 0170 (one arrow drawing) |
| F-LAY-04 | Pop-outs from the player plates could not rise above cards, the stack or arrows | **Fixed** by spec 0170 (`PopOut.tsx`, a portal at the rail pop-outs layer) |
| F-LAY-05 | Pause, notices and game-end sat under the question windows | **Fixed** by spec 0170 (game-state windows above decisions), after spec 0169 B4 |
| F-LAY-06 | Some arrows were routed round the stack, others not | **Kept** by Decision 21 (spec 0066's routing round the stack stays; arrows are now over the stack, so none is hidden). Spec 0190 later removed the stack's own beams |
| F-LAY-07 | The "nothing to do" note (40) and the turn sweep (3) came out under most cards | **Fixed** by spec 0170 (both at the notices layer) |
| F-LAY-08 | Dead or misleading numbers (5004-5006, `.bf-peek`, `.gs-banner`, a 99 !important) | **Fixed** by spec 0170 ("Dead numbers" removed) |
| F-LAY-09 | The Report dialog opened inside the gear's box, under the chat | **Fixed** by spec 0170 (the dialog mounts at the close-ups) |
| F-LAY-10 | Ties settled by which piece was written later | **Fixed** by spec 0170 (no two families on one number), with one stated tie left for the owner (table light and raised cards at 4400, spec 0170 "Not done" item 1) |
| F-LAY-11 | What you see and what takes the click did not match (a peeked window, a stack card under its flight) | **Fixed** by spec 0170 (the input rule, Standard 1 item 6) |
| F-LAY-12 | No window traps focus; Escape had several independent listeners | **Fixed** by spec 0222 (released in 1.108.0): `focusHold.ts` holds Tab inside the newest window (a close-up or the away window first); Escape and Space kept by spec 0170's one key, one owner (Decision 22). The table is not made inert, so targets stay clickable |
| F-LAY-13 | The "attacker pointed at" state outlived a card that left under the pointer | **Fixed** by spec 0222 (released in 1.108.0): `Board.tsx` `liveAimed` counts the pointed attacker only while it is attacking, and clears it when it leaves |
| F-LAY-14 | Some overlay lifetimes ran on script timers beside animation clocks | **Fixed** by spec 0222 (released in 1.108.0): `goneAfter.ts` ends the sweep, the wash, the "nothing to do" note and a Curse's thread in their own time plus 250 ms, whether or not the animation ran |
| F-LAY-15 | The chat sat above every question window, never decided | **Kept** by Decision 20 (the chat stays on top) |

## The look (L, Gate 3 / Standard 2)

| ID | What it was | Closure |
|---|---|---|
| L-01 | Gold meant almost everything | **Fixed** by spec 0171 (Decision 26, one colour one meaning) |
| L-02 | Two window looks for one job (green and slate) | **Fixed** by spec 0171 (Decision 24, one green window family) |
| L-03 | ATTACKING and TARGET tags looked the same | **Fixed** by spec 0171 (ATTACKING orange); the tags became sigils and gems in spec 0178 |
| L-04 | The WHO line had two styles | **Fixed** by spec 0171 (one gold WHO line; F-0171-C) |
| L-05 | Window titles were sized and coloured five ways | **Fixed** by spec 0171 (titles in the card face at one size) |
| L-06 | Five gold main-button recipes | **Fixed** by spec 0171 (one button set; F-0171-D) |
| L-07 | Ten count bubbles | **Fixed** by spec 0171 (one light bubble; F-0171-F) |
| L-08 | Colour tokens existed but the game screen ignored them | **Fixed** by spec 0171 (`colours.ts` `COLOUR` and `ensureColourStyles`, `ci/check-colours.mjs`) *(2026-12-22, a documentation check: since spec 0260 part 2c the names are a style sheet, `colours.css`, written from colours.ts by `node ci/check-colours.mjs --write-css`; `ensureColourStyles` is gone)* |
| L-09 | Near-duplicate colours everywhere | **Fixed** by spec 0171 (near-duplicates merged under one name in the colour list) |
| L-10 | Keyboard focus looked seven ways, 11 controls by colour only | **Fixed** by spec 0171 (one white ring with a dark halo; F-0171-E) |
| L-11 | Mixed icon styles; close drawn five ways | **Kept** by Decision 95 S8 B (was Partly fixed): close drawn one way by spec 0171 (`CloseMark.tsx`), card sigils one family by specs 0178 / 0193; the painted zone tiles and the mana pictures stay as they are (the owner: "the painted tiles stay"); spec 0223 wrote each line icon drawn in several places once (`iconPaths.ts`: the eye, the poison drop), with nothing on screen changed |
| L-12 | Board text outside the type rules (11 px, "Inter") | **Fixed** by spec 0171 (`typeScale.test.ts` reads `battlefield.css` and `font:` shorthands; "Inter" removed) |
| L-13 | Pills: one shape, many corner recipes | **Fixed** by spec 0171 (corners from a short list, 14 px and up became pills; colours from the list) |
| L-14 | Mana colours drawn three ways | **Kept** by Decision 95 S8 B (Canvas 40 section 8; was Open): the printed symbols, the flying mana balls and the casting card's sparks each keep their own look, as spec 0171 named them in the colour list |
| L-15 | Shadows, corners and paddings were one-offs | **Fixed** by spec 0226 (Decision 98 S2 A, released in 1.110.0: every spacing, corner radius, opacity, font weight, line height and border width in the battlefield sheets named by its value in `look-tokens.css`, 88 names in 1066 uses, pixel-identical; the gate extended). Before it, **partly fixed** by spec 0171 (corners from the list; one window shadow) and spec 0223 (Decision 95 S8 B: every shadow in the battlefield sheets named once in `look-tokens.css`, 231 uses of 188 values: 193 uses now read 155 names, and 38 uses of 33 values that read the card's own size or colour stay in their rules; `ci/check-look-tokens.mjs`; nothing on screen changed, so values that differ, however close, stay separate). The paddings (96 values) were not in spec 0223; the second analysis put them to the owner (Decision 98 S2 A) |
| L-16 | Motion timings close but not shared | **Fixed** by spec 0223 (Decision 95 S8 B; was Open): every time and easing curve in the battlefield sheets is a name from `look-tokens.css` (150 uses of 49 values and 27 uses of 15 curves, one name per value; `0.15s` and `150ms` one name), held by `ci/check-look-tokens.mjs`; each computed duration and easing the same before and after. Close values (120, 140, 150 ms) stay separate names: merging them would change the motion |
| L-17 | Disabled looked five ways | **Fixed** by spec 0171 (one "unavailable" look without opacity; F-0171-D) |

## Seen on the real screen (F-SCR, Gate 2 real-screen check)

| ID | What it was | Closure |
|---|---|---|
| F-SCR-01 | An attack at a player draws no blade unless the attacker is pointed at | **Kept**: this is spec 0069's owner-approved design ("Attack A2": at a player only when pointed at), kept by Decision 7. The finding was the inventory's wording, not a fault |
| F-SCR-02 | A report left open was drawn over the "You won" banner | **Fixed** by spec 0169 B4 (Decision 17) |
| F-SCR-03 | The fight caption is a visible gold box on `/dev/board` though screen-reader only in a game | **Fixed** by spec 0222 (released in 1.108.0): `DevBoardPage` imports `shell/app.css`, so the caption is visually hidden as in a game *(2026-12-22, a documentation check: the fight caption went with spec 0247's unused screen-reader words, and visually hidden text with spec 0260, which also took the `shell/app.css` import out of `DevBoardPage`)* |
| F-SCR-04 | Equipping asked a second, empty question | **Fixed** by spec 0169 B5 |
| F-SCR-05 | The mode bubble's passing hint showed when passing was impossible | **Fixed** by spec 0169 B6 |
| F-SCR-06 | "YOUR OPPONENT'S TURN" clipped in the turn header | **Fixed** by spec 0169 B1 ("Opponent's turn") |
| F-SCR-07 | Floating mana with the stack non-empty showed as a ball row and no status chip | **Fixed** by spec 0222 (released in 1.108.0): the tray's floating mana is a button that opens the status list (since spec 0250 floating mana is its own line on the plate, `PlateRows.tsx` `ManaLine`) |
| F-SCR-08 | One trigger showed three different "no" words at once | **Fixed** by spec 0172 (Decision 29: one word per idea) and spec 0175 (the duplicate "no" removed; Decision 53) |
| F-SCR-09 | On `/dev/board?script=combat` every stack object wore seat 1's face | **Clean.** Decision 95 (Canvas 40 research): "F-SCR-09 does not reproduce" on today's `/dev/board?script=combat`; nothing to fix (updated 2026-12-17, spec 0224) |
| F-SCR-10 | "Your choice is above the board" was false for the bubbles beside the stack | **Fixed** by spec 0172 (the words retired, `ci/check-words.mjs`) and spec 0173 (Decision 41 D7) |
| F-SCR-11 | Act-button sub-lines cut with an ellipsis ("It goes back to your han...") | **Fixed by spec 0183 (fix b)**, as Decision 95 records ("F-SCR-11 is fixed (spec 0183 fix b)"): Cancel's sub-line wrapped up to five lines (`game.css` rule `.gs-act-cancel .gs-act-sub`, `-webkit-line-clamp: 5`, until spec 0255), proved by F-0183-E in `fixes0183screen.test.tsx` (updated 2026-12-17, spec 0224); since spec 0255 the sub-line is short ("Back to your hand (Esc)") and the hover note carries the whole sentence, which F-0183-E now checks |

## Windows and messages (F-WIN, Gate 5 / Standard 3)

| ID | What it was | Closure |
|---|---|---|
| F-WIN-01 | Things that ask or tell used at least nine frames | **Fixed** by spec 0171 (one window family, Decision 24) |
| F-WIN-02 | The "no" button had at least twelve words | **Fixed** by spec 0172 (Pass / Cancel {card} / Don't {action} / Done / No, Decision 29) and specs 0175-0176 (one decline, Cancel only where legal, Decision 37) |
| F-WIN-03 | Engine text still reached the player | **Fixed** by spec 0221 (Decision 95 S7 A, 2026-12-17; was Deferred): a yes-or-no is asked in our sentence for its kind (`YesNoWords.java`: a draw, scry, surveil, investigate, hand reveal, turn or combat end, mana, repeat, an optional trigger, a payment, a bid), the attack refusal and the play log in our words; a question with no pattern keeps the engine's sentence cleaned, with plain Yes and No, and is logged (proposal 3d rules 2, 4, 5) so it can join the list |
| F-WIN-04 | The page decided yes/no and built titles by reading English | **Fixed** by spec 0221 (Decision 95 S7 A; was Deferred): yes and no by role (spec 0172) and now the title too comes from the worker, as the question's prompt; `confirmTitle`, which rebuilt a title from the yes button's words, is gone. Kept as approved: an optional trigger's title and buttons named from its effect (spec 0172, spec 0176 Decision 53) |
| F-WIN-05 | The old question bar was still a live fallback with its own Pass and raw hint | **Fixed** by spec 0222 (released in 1.108.0): `QuestionBar` removed; a looking question is a tray (`LookingWindow`), naming without a layout the naming window, a refused answer a window; a quiet move has no window |
| F-WIN-06 | Many question kinds had no window of their own; titles like "Choose from these", "Confirm" | **Fixed** by spec 0221 (Decision 95 S6 and S7): those kinds take the game's own question as the title (`matchText.tsx` `askedTitle`; the few-cards tray, the list and the yes-or-no windows), said once; the bare labels stay only for a question that comes with no words. Since spec 0227 (Decision 98 S7 B) a question too long for a title gets a short one from its own words (`matchText.tsx` `shortQuestion`: "Choose a permanent card", the rest below), "Choose from these" only when none can be made |
| F-WIN-07 | Hints talked about the screen or filled space | **Fixed** by spec 0172 (proposal 3c rows 10-12; "the line above" retired by `ci/check-words.mjs`) |
| F-WIN-08 | Five verbs for selecting | **Fixed** by spec 0172 ("Choose"; pick / select / tick retired by the word check) |
| F-WIN-09 | Four words for the battlefield | **Fixed**: spec 0172 ("battlefield"; "in play" and "on the board" retired), and spec 0221 (Decision 95 S5): Peek "hold to see the battlefield", "The battlefield is up to date", "left the battlefield", "Look at the battlefield"; `ci/check-words.mjs` now fails on "your table" and "see/left/at the table" |
| F-WIN-10 | The other player had six names | **Fixed** by spec 0172 (their name or "your opponent"; "Seat " retired) |
| F-WIN-11 | The source line was not one pattern | **Fixed** by spec 0172 (WHO · CARD) |
| F-WIN-12 | Close and main buttons used four button families | **Fixed** by spec 0171 (one button set) |
| F-WIN-13 | Windows that only ask for an acknowledgement (pause OK, missed moves, reports) | **Kept** for reports by Decisions 30 and 33 (every report waits for CLOSE), and the pause window's OK. **Fixed** for missed moves by spec 0221 (Decision 95 S7, proposal W2): no window; the play log opens at the first missed move under "While you were away" |
| F-WIN-14 | The target window repeated the card's rules text | **Fixed** by spec 0172 (Decision 31) |
| F-WIN-15 | Word tags on cards (TARGET, ATTACKING, BLOCKING, TAPPED) | **Fixed** by spec 0178 (Decision 51 D8a: state sigils and gold gems; no word across a card) |
| F-WIN-16 | Small notices tied to card actions | **Fixed**: the block refusal in our words (spec 0172 row 15), a wrong click shakes and says why (spec 0176, Decision 40), the "nothing to do" words (spec 0189, Decision 59), and the attack refusal naming the card and the rule (spec 0221, Decision 95 S7: "Mogg Flunkies can't attack alone. Choose another attacker with it.") |
| F-WIN-17 | Titles mixed questions, commands and bare nouns | **Fixed** by spec 0221 (Decision 95 S6 A): "Keep this hand?", "Play first or draw first?", "Heads or tails?", "Top or bottom of your library?", "Scry: top or bottom?", "Divide it between them", "Choose what to blight" and the rest of Canvas 40's table |
| F-WIN-18 | The page passes priority for the player in two cases | **Kept** by Decision 33 ("Resolves in 5" and "Passing. Nothing to play" kept) |
| F-WIN-19 | "Your choice is above the board" was not where the window is | **Fixed** by spec 0172 (row 9) and spec 0173 (Decision 41 D7) |
| F-WIN-20 | Counts sometimes digits, sometimes words | **Fixed**: spec 0172 (Decision 33: counts in words, progress in digits, "both"), and spec 0221 ("You missed three moves"); since spec 0232 (Decision 102 S1 A) every count is digits: "You missed 3 moves" |
| F-WIN-21 | The middle dot used three ways | **Fixed** by spec 0172 (only in WHO · CARD; row 19) |
| F-WIN-22 | Fallback words that say nothing ("somewhere", "This choice", "a card") | **Fixed**: the equip case by spec 0169 B5; "somewhere" and "effect's value for" guarded in the worker (since spec 0113); "This choice" (spec 0221, Decision 95 S5) kept only as the last resort, written once (`noLabel.ts` `labelOf`, used by every window) and logged each time it is shown, so a missing label is found |
| F-WIN-23 | The same helper written more than once | **Fixed** by spec 0222 (released in 1.108.0): `targetName`, `Picture`, `BigCard`, `cardOf` and `NO_LABEL` live once in `windowParts.tsx`; the Peek hint once (`PeekHint` in `GameWindow.tsx`) |
| F-WIN-24 | Combat had two sets of words for one act | **Fixed**: spec 0172 (row 13, the act button), and spec 0221: the declare-attackers hint is the button's words, "Choose attackers, then what they attack." |
| F-WIN-25 | Passive wording in reports and the play log | **Fixed** by spec 0221 (Decision 95 S7 A; was Deferred): the play log names who did it when a spell or ability was resolving ("Alice exiled Grizzly Bears", "Alice countered Shock", "Alice destroyed Pacifism"), and a move with no actor says where it went ("Shock went to Bob's graveyard"); the passive stays only where no player did it |
| F-WIN-26 | The word "Forge" in player text: none found on the game screen | **Clean.** Held since by `ci/check-words.mjs` (spec 0172), which fails on "Forge" |
| F-WIN-27 | A failed game gave no reason the player could act on | **Fixed** by spec 0172 (Decision 33: "Something went wrong, so this game has no winner. The admins have the details." and the Admin page's failure record) |

---

*(2026-12-17, spec 0221, Decision 95 S5-S7:)* F-WIN-03, F-WIN-04 and F-WIN-25 (the three Deferred), F-WIN-06, F-WIN-17 (Open), F-WIN-09, F-WIN-16, F-WIN-20, F-WIN-22, F-WIN-24 (Partly fixed) and the missed-moves part of F-WIN-13 are now fixed; the leftover N-1 ("The line above says why", in `matchText.tsx` `hintFor`) is reworded and `ci/check-words.mjs` fails on "the line above". The counts above include them.

*(2026-12-17, spec 0227, Decision 98 S4 A, S5 A, S6 A, S7 B:)* F-CARD-24 and F-WIN-06 stay Fixed and gain the "…" on cut words and the short title; the pile fan's marks (the second analysis's finding 9, `/dev/catalog` `marks-pile-fan`) are on the mark tile, and the companion window's title is a question (finding 11). The counts are unchanged.

## What this table leaves for the owner

- **Deferred without the owner: none.** The "later words spec" named inside spec 0172 (engine-text
  mapping, the play log in active voice, the attack refusal's words, missed moves into the play log)
  was built as spec 0221 (Decision 95 S7 A: now, inside Phase 12).
- **Open (0):** the last two were closed by Decision 95's
  research (F-SCR-11 fixed by spec 0183 fix b, F-SCR-09 does not reproduce; spec 0224); the word leftovers F-WIN-09, F-WIN-20, F-WIN-24 were fixed by spec 0221). Spec 0222 (Decision 95 S9 A, released
  in 1.108.0) fixed seven: F-LAY-12, F-LAY-13, F-LAY-14, F-WIN-05, F-SCR-07, F-WIN-23 and
  F-SCR-03. Rules text for cards with no picture (F-CARD-24) and dungeons completed and the
  mulligan count on the plate (F-CARD-15, F-CARD-23) were answered by Decision 95 (S3 A, S4 A) and
  built or kept by spec 0220 (released in 1.108.0). Mana colours, shadows,
  timings and icons (L-11, L-14, L-15, L-16) were answered by Decision 95 S8 B and built by spec
  0223; L-15's paddings by Decision 98 S2 A and spec 0226 (released in 1.110.0).
