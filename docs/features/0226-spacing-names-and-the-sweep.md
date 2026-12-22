# 0226 — Spacing and the rest of the look list named, and the sweep: dead code, doc drift, one `cardOf`, the replay guard

**Status:** **Approved by the owner 2026-12-17 (by prompt; Phase 12 Decision 98 S2 A, Canvas 41,
and Decision 99, the second deep dive's tidy-up).** **Built (on main), released in 1.110.0.**
**Follows:** spec 0223 (the look list, AGENTS UI-015); the second analysis
(`local/notes/phase-12/second-analysis/REPORT.md`, on the owner's PC: finding 5, L-15's paddings;
finding 7, the replay groups; its sweep and doc-drift lists) and the second deep dive
(`local/notes/phase-12/deep-dive-2/REPORT.md`); Decision 98 S3 A's live reshoot (f616f5ff), which
found the replay guard's gap.

## Why

Spec 0223 named every shadow, time and easing curve, but left the spacing (Gate 2 finding L-15's
other half) and every other hand-typed look value in the battlefield's two sheets. The owner chose
**S2 A** on Canvas 41: "every spacing value in the battlefield sheets gets one shared name, with
nothing visible changing and a gate". Decision 99 added the rest of the look list -- "names for
corner radii, opacity, font weights, line heights and border widths (with the spacing names)" --
and the sweep: "dead code, doc drift after 1.108.0, one `cardOf`".

## What the player sees

Nothing. `/dev/catalog?all=1` and 23 `/dev/board` pages are pixel-identical before and after,
and every element's computed spacing, radius, opacity, weight, line height and border is equal
(below).

## What changed behind the scenes

### 1. The look list, six more families (Decision 98 S2 A, Decision 99)

Every value is **named by its value** in `frontend/src/battlefield/look-tokens.css`, so one value
has one name by construction, and the name says what it holds:

| Family | Name | Names | Uses (sheets) | Examples |
|---|---|---|---|---|
| Spacing (padding, margin, gap, inset, top/right/bottom/left, ...) | `--space-<N>`, `--space-n<N>` (negative), a dash for a decimal point | 31 | 428 | `--space-8: 8px`, `--space-n12-5: -12.5px` |
| Corner radius | `--radius-<N>`, `--radius-round` (50%) | 6 | 183 | `--radius-4: 4px`, `--radius-999` |
| Opacity | `--o-<N>` (N hundredths; 0 and 1 stay as written) | 25 | 69 | `--o-60: 0.6` |
| Font weight | `--weight-<N>` | 5 | 128 (and 1 inline style) | `--weight-700: 700` |
| Line height | `--lh-<N>` (a plain number), `--lh-<N>px`, `--lh-<N>em` | 14 | 98 | `--lh-1-15: 1.15`, `--lh-14px` |
| Border width | `--border-<N>` | 7 | 160 | `--border-1: 1px` |
| **All six** | | **88** | **1066 in the sheets, 1 in code** | |

- A `font` shorthand's weight and its line height (after the top-level `/`) are named too.
- **Left as written, on purpose:** lengths that follow the card (`calc(var(--card-h) * 0.035)`),
  em and % spacing (they scale with their own element), a `var()` fallback
  (`var(--card-h, 120px)`), 0 and 1 opacity, the keywords (`auto`, `normal`, `bold` is not used),
  custom-property declarations, `stroke-opacity`, and SVG presentation attributes in TSX
  (`fontWeight={800}` on an arrow's label): those are part of the pictures, as spec 0223 left the
  painted tiles.
- One inline style named: `sigils.tsx`'s `fontWeight: 700` is `var(--weight-700)`.
- Duplicates are judged inside a family (an 8 px gap and an 8 px corner are two meanings), and
  spec 0223's five families stay one group.

### 2. The gate (AGENTS UI-015, amended)

`ci/check-look-tokens.mjs` now also fails, in `frontend/src/battlefield/*.css`, a px spacing,
radius or border width, a numeric opacity, font weight or line height written in a rule; a family
name whose value is not what its name says (`--space-8: 9px`); two names of one family with one
value; and, in the battlefield's `.tsx` files (tests, the `Dev*Page`s and `catalog/` aside), an
inline `style={{ ... }}` that types one of those values. Its self-test plants 49 faults (was 19;
the 0223 ones kept) and passes a clean sheet, list and TSX file. `lookTokens.ts`
`withLookTokens` puts every new family's values back, so the tests that read sheet text
(`typeScale.test.ts`, `companion0215`, `fixes0181`, `0181b`, `0191`, `0193`, `0212`, `0213`,
`catalogGaps`) read the numbers they always did.

### 3. The sweep (Decision 99)

Each removal proved unused first: an export by a comment-stripped search of `frontend/src` (its
own definition the only hit) and then `git grep -w` over the whole repository; a CSS class by a
search of every `.tsx`/`.ts` for the class name, whole or as a template prefix (two built as
`pa-hp-p${slot.place}` were kept); unused files by a search for each file's import (none found:
only `.d.ts` files, which are not imported). The tools are in
`local/notes/phase-12/shots/0226/tools/`.

- **Unused exports removed (14):** `admin.ts` `fetchServerState`; `CardBadges.tsx` `HEXAGON`;
  `CastingCard.tsx` `SEE_THROUGH`; `choosing.ts` `gemWords`; `marks.tsx` `noteParts`;
  `opening.ts` `DEAL_FROM_FAN`; `reports.ts` `GATHERED_W`, `ROW_H`; `RevealTray.tsx`
  `reportBottom`; `lobby.ts` `watchRoom` (its answer form `watchRoomAnswer` stays); `matchText.tsx`
  `plainTargets`, `TARGET_WORD` and `NameSearch` (used only by its own test since the naming window
  replaced it, spec 0222's "Not done"; its test went with it, W1-032's words still covered by the
  naming window's test).
- **CSS rules that match nothing removed (34 blocks):** `game.css` `.gs-coin-n`, `.gs-selected`,
  `.gs-viewer-list`, `.gs-viewer-types`, `.gs-chip-dot`, `.gs-win-check` (and its input),
  `.gs-reveal-top`, the old combat damage window (`.gs-win-damage`, `-one`, `-player`,
  `.gs-win-lethal`, `.gs-win-left`, `-done`); `app.css` `.pa-button-brass` (and hover);
  `base.css` `.pa-column`, `.pa-section-head` (and its h2), `.pa-row`, `.pa-row-key`,
  `.pa-row-value`, `.pa-tag-green`, `.pa-join-ok`; `styles.css` `.verdict`, `.card-grid`,
  `.card-placeholder`, `.error-text`, `.actions-list` (and its button), `.name-search` (label,
  input).
- **One `cardOf`:** `windowParts.tsx` `cardOf(board, id)` is the one card lookup; it searches the
  battlefield, hand, the other hand's shown cards, graveyard, exile, companions and sideboard, and
  takes any id (it no longer needs the `card:` prefix). `GameScreen.tsx` and `DiceWindows.tsx`
  dropped their own copies. The windows' copy and the dice windows' looked in four piles only
  (battlefield, hand, graveyard, exile), so a window naming a card shown from the other hand, a
  companion or a sideboard card said "a card"; the game screen's searched all seven. `otherHands` holds only the cards the game shows this
  player (`match.ts`), so nothing hidden is found.
- **Doc drift after 1.108.0:** specs 0220-0224 said "Built (on main), not released"; each now
  carries the dated note "released in 1.108.0" (the CHANGELOG's 1.108.0 lists them). AGENTS and
  ROADMAP already said so (1.109.0's commit). `CANVAS_INDEX.md`'s "next free number" said Canvas 41
  with Canvases 41-43 listed above it; now Canvas 44. `PHASE_12_APPROVED_STANDARDS.md` now carries
  Decisions 98 and 99 (S1 A's redraws, S2 A and Decision 99's look names, S3 A's reshoot, the
  sweep); the pile-fan marks, cut words, companion title and long questions were already in.
  `PHASE_12_CONTEXT.md`'s waiting list named questions Decision 98 has answered; it now says so.
- **The replay guard (the gap Decision 98 S3 A's reshoot found):** `scripts/phase12/evidence.py`
  allowed a replay shot by the group's family and the register's screen column, which CNT, ST, SA,
  DUR and GRANT groups never fill, so Battlegrowth's target passed as "no choice". It now also
  reads the group's own recipe (`recipe_choices`): a step of the group's own card that targets,
  answers a question or picks, activating one of its abilities (the cost paid by clicking), or a
  special cast (plot) is a choice; a plain cast's routine mana is not (Decision 67 as the reshoot
  read it), nor a helper card's target (Shock filling Tarmogoyf's graveyard). A replay shot for
  such a group fails, and so does a recipe marked `"screen": "replay"` for one.
  - **What it found at once:** three more groups seen by replay against Decision 67 --
    CNT-KEYWORD (BG-122, Boot Nipper asks which counter), ST-ATTR-SADDLED (BG-176, Gilded Ghoda's
    saddle taps a creature by clicking) and ST-ATTR-PLOTTED (BG-175, Tumbleweed Rising is plotted).
    They were reshot live like Decision 98's eleven (below). Seen on screen is now 356 live, 18
    replay.

## Rules and boundaries

- **Presentation only, and nothing drawn changes.** No choice, timing, cost, target, zone or
  hidden-information outcome; no server, worker or engine change; no new colour (UI-010), layer
  (UI-009), word (UI-011) or motion (UI-013).
- The sheets' meaning is unchanged: the round trip below expands every name and gets the old
  sheets back.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0226-A | the sheets use more than 200 of the new names and every one is in the list; each name says its value; with values put back `.gs-coin` is round and the report sentence weighs 400; no px padding, margin or gap, numeric font weight or opacity is left in a sheet | `frontend/src/battlefield/fixes0226.test.ts` |
| F-0226-B | `cardOf` finds a card in all seven piles and nothing for a missing id; `targetName` names a card shown from the other hand (Duress), a companion (Lurrus) and a sideboard card (Burning Wish); no other battlefield file defines a `cardOf` | the same; bite: with companions and sideboard taken out of `cardOf`, 2 of its tests fail |
| Gate | `node ci/check-look-tokens.mjs --self-test` (49 planted faults) and over the repository; over the sheets and TSX as they were at 5ec7ba0f it reports 1067 faults, one per named value (space 428, radius 183, border 160, weight 129, line height 98, opacity 69); a rule planted with six raw values reports all six | CI's checks job |
| Replay guard | `python -I -X utf8 scripts/phase12/evidence.py --self-test`: 26 bite cases (was 22), among them a replay for a group whose card targets (the record as it was before f616f5ff), pays by clicking, or is plotted, and a replay recipe for one; a helper card's target does not count | CI's checks job |
| Round trip | the new sheets with every name replaced by its value equal the old sheets, normalised: `battlefield.css` (243 uses expanded) and `game.css` (823) identical | `local/notes/phase-12/shots/0226/roundtrip.txt` |
| Pixels | `/dev/catalog?all=1` (10 families) and 23 `/dev/board` pages at 1920 x 1080, at rest and with every animation paused at 150 ms and 600 ms: 99 of 99 pictures identical before and after; every element's (and `::before`/`::after`'s) computed padding, margin, gap, inset, radius, opacity, font weight, line height, border widths, shadows and timings, read with animations paused at 600 ms, equal in all 24 style files | `local/notes/phase-12/shots/0226/` (`diff.txt`; the two "before" runs: `diff-before-twice.txt`) |
| Real game | the three reshot groups in live two-browser games on stack B built from this tree, by real clicks (TEST-012) | `local/notes/phase-12/shots/0226/game/` |

## As built (2026-12-18)

- `look-tokens.css` (88 names), `battlefield.css` and `game.css` (every value by its name),
  `sigils.tsx` (one inline weight), `lookTokens.ts` (the new families put back),
  `ci/check-look-tokens.mjs` (the families, the TSX scan, "the name says its value", per-family
  duplicates, 49-fault self-test); `fixes0223.test.ts` judges one value, one name per family.
- `windowParts.tsx` `cardOf` the one lookup; `GameScreen.tsx`, `DiceWindows.tsx` import it.
- The dead exports and rules above; `wording0113a.test.tsx` lost the `NameSearch` test.
- `scripts/phase12/evidence.py` (`recipe_choices`, `load_recipes`, the recipe checks, four bites);
  `scripts/phase12/recipes/groups-4.json` (CNT-KEYWORD, ST-ATTR-SADDLED, ST-ATTR-PLOTTED live,
  shot on the stack or in exile from both seats; Pat holds Shock and a Mountain so a spell waits
  for Pat's answer); `docs/phase-12/register/group-evidence/batch-4.json` and the generated
  `inventory/group-verification.md` (the three live shots with their sha256, the superseded replay
  shots named in the notes). Lab: the three recipes PASS with their witness
  (`check-groups.py 4`, `GROUPS_ONLY`).
- **Evidence method.** Stack B built from 5ec7ba0f, captured twice (identical: no noise), rebuilt
  from this tree and captured again; the served sheets checked to carry the names (on
  `/dev/catalog`, `var(--space-8)` 70 times, `--radius-round` 63, the removed `.gs-win-lethal`
  and `.gs-coin-n` gone).

## Not done

- **Close values are not merged** (nothing visible): the 31 spacing values and 25 opacities sit
  side by side in the list, for a canvas if the owner wants fewer.
- **em and % spacing, lengths that follow the card, SVG attributes and `stroke-opacity`** stay as
  written (above).
- **Code-written looks** (Web Animations' keyframe opacities and shadows in `Board.tsx`,
  `copies.ts`, `alive.ts`) are Decision 99's separate item "the code-written looks moved onto the
  shared names", not this spec.
- **The pages' sheets** (`shell/app.css`, `base.css`, `styles.css`, `report.css`) are outside the
  battlefield's list; the sweep removed their dead rules only.

*(2026-12-21, a documentation check: the code-written looks were moved onto the names by spec 0235
(`lookValues.ts`), and since spec 0234 `shell/base.css` imports the list so the pages' buttons read
the game's names.)*
- **Test-only exports kept:** a few exports are used only by tests (`window helpers` the catalog
  reads); they are the tests' seam, not dead code.
