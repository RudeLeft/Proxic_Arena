# 0224 — Phase 12 second-analysis clean-up: the records brought up to date, "picked" gone, every window in the catalog

**Status:** **Under Phase 12 Decision 95 S8** (owner, by prompt, 2026-12-17: "B: tidy, nothing
visible", then a second analysis to make sure nothing was missed). This spec does the analysis's
items that need no owner choice; the ones that do are listed under "Not done". **Built (on main),
not released.** *(2026-12-18, a documentation check: released in 1.108.0.)*
**Follows:** the second analysis, `local/notes/phase-12/second-analysis/REPORT.md` (on the owner's
PC, git-ignored); `docs/history/phases/phase-12/PHASE_12_DECISIONS.md` (Decisions 66-95); AGENTS UI-011 (the word
list), EVID-006, PHASE-002.

## Why

The second analysis found the Phase 12 records behind the decisions: the approved standards stopped
at Decision 65, the context file at 2026-12-12, two findings still marked Open that Decision 95 had
closed, and README, CLAUDE.md, AGENTS and ROADMAP naming old releases. It also found one retired
word a player can still read ("picked"), a stray middle dot in sticker answers, and windows and
plate pieces with no entry on `/dev/catalog`.

## What the player sees

1. **"chose", never "picked".** A look at another player's library or hand says "Alice chose
   cards from Bob's library" (was "picked cards from"), and the engine's own "Alice picked Goblin"
   (a chosen creature type, colour or name) reaches the report as "Alice chose Goblin".
2. **Sticker answers read as a sentence.** In the sticker window's list of choices a sticker's answer
   ends ", from <its sheet's name>" (was " · <its sheet's name>", after the sticker, its kind and
   any ticket cost): the middle dot is kept only between who and what ("Name · words", spec 0113).

Nothing else a player sees changes.

## What changed behind the scenes

1. **Approved standards** (`docs/standards/PHASE_12_APPROVED_STANDARDS.md`): every decision after 65
   that changes a standard is written into its standard, in the decision's own words and naming it
   (Decisions 66, 69-74, 76-78, 81-88, 90-93, 95 S1-S9); Standard 4 item 2 now says a card tapped
   to pay mana (and a creature or artifact tapped for Convoke, Improvise or Waterbend) shows the
   tap sign and no numbered gem (Decision 84); the colour table gains the orange attack button,
   the blue block button and the light-violet nearly-empty library (Decision 91); a closing section
   lists how the standards are checked (Decisions 66-68, 80, 93).
2. **Context** (`docs/history/phases/phase-12/PHASE_12_CONTEXT.md`): Gate 9 at 374 verified and 15 owner-decided
   of 389, 0 open; the real Gate 9 counts in the coverage table; the two 1.99.0 waits marked
   settled (Decisions 66 and 86); next numbers spec 0225, Canvas 41, Decision 96; what remains is
   Gate 9's close and Gate 10.
3. **Findings closure** (`docs/history/phases/phase-12/register/FINDINGS_CLOSURE.md`): F-SCR-11 fixed by spec 0183
   fix b (the `game.css` rule `.gs-act-cancel .gs-act-sub`, five lines, test F-0183-E) and F-SCR-09
   clean, both as Decision 95 records; counts now Fixed 81, Partly fixed 1, Kept 10, Deferred 0,
   Open 0, Clean 2 (94). L-15 stays Partly fixed: its paddings are the owner's question.
4. **The word check reads every worker file** (`ci/check-words.mjs`, AGENTS UI-011 amended in the
   same edit): `workerFiles` walks the whole worker source by rule (all `.java` but the Lab's
   test-only `Lab*.java`) instead of a list of three; code words (lowercase keys, ALL_CAPS
   constants, `id:with:colons`), exception text and strings only measured (`.length()`) are skipped;
   a short allow list holds the "Name · words" option labels and the engine prompt `WhyNot` matches
   ("Select target", never shown). Its self-test gained five cases, one planting " picked cards from "
   and " · " in `Stickers.java`. Fixes: `PlainWords.revealTitle` and the new `PlainWords.chose`
   (used by `MatchController.toldValue`), `Stickers.label`; `Words0113Test` updated and
   `forgesPickedIsChose` added.
5. **Catalog** (`frontend/src/battlefield/catalog/entries.tsx`, `register/compliance-matrix.json`):
   six new entries drawn by the game's own components -- `marks-pile-fan` (the pile fan's cards and
   marks), `win-looking` (`LookingWindow`), `win-companion` (the companion window), `plate-sideboard`,
   `plate-companion` (the companion beside its plate) and `plate-mana-button` (floating mana in the
   status tray) -- each with its matrix row. `marks-pile-fan` is **not yet**: its gold-rimmed squares
   and teal suspend badge never moved to the sigil tile (Decision 65) and gold means "you can click"
   (Decision 26); which look they take is the owner's question (analysis finding 9), so the
   card-marks family reads 16 of 17. A new test (`catalog/catalogWindows.test.ts`, F-0224-C) fails
   any game window (an exported component in `battlefield/*.tsx` that draws a `<Tray` or a
   `<Bubble`) with no catalog entry; nine windows are listed as pending (below), and the list can
   only shrink.
6. **Stale lines**: README's version and release list (to 1.107.0), CLAUDE.md's and AGENTS'
   latest-release sentences, ROADMAP's intro, its "Three notes from 1.99.0" row (all three settled),
   its jump-check row (waiting on the owner's hand check; Decision 10) and row 0217 ("the third
   approved Forge patch"; 0002 was dropped at Forge 2.0.16); each Phase 12 spec header that said
   "not released" gains a dated documentation-check note naming its release (specs 0169-0219,
   PHASE-002). `docs/history/` and the owner's own words in the decisions are not edited.

## Tests and evidence

| Item | Check | Result |
|---|---|---|
| Words | `node ci/check-words.mjs`; `--self-test` | clean; 43 cases pass |
| Words bite | revert the `PlainWords` and `Stickers` fixes | 2 faults reported, exit 1; restored |
| Worker | `Words0113Test` (incl. `forgesPickedIsChose`), `mvn -o test` | pass |
| Catalog gate | `catalogWindows.test.ts` | pass; with every `<LookingWindow` in `entries.tsx` swapped out it fails (2 tests); restored |
| Matrix | `scripts/phase12/matrix.py --check` | current: 214 entries, 213 yes, 1 not yet |
| Shots | stack D, `/dev/catalog` at 1920, 1920 (their seat), 2560 and 3840; `local/notes/phase-12/shots/0224/` | all 214 entries draw, none failed; the six new ones looked at |

## Not done

- **Code-written looks (analysis item 12): none moved.** Measured: 45 easing curves written in
  TypeScript (15 distinct; all Web Animations `easing` options, which cannot read a CSS name; 6
  curves, about 27 uses, equal an existing name, 9 curves, about 18 uses, have none, and a name no
  sheet uses fails UI-015's gate), 91 shadows in 21-23 files (mostly per-frame keyframes, at least
  25 computed from card height, glow, depth or colour), and 22-26 inline font sizes, all computed
  from the card or the screen. Moving them would need a rule-and-gate change and per-frame
  evidence, not a provably identical tidy; it is left whole rather than half-done.
- **Nine windows with no catalog entry** (pending in `catalogWindows.test.ts`): `OrderCardsTray`,
  `RowsTray`, `SplitTray`, `PilesTray`, `DealWindow`, `SectorWindow`, `SprocketWindow`,
  `CrankWindow`, `DungeonWindow`.
- **The owner's questions from the analysis** (findings 1, 5, 7, 9, 10 and 11): the speed
  comparison since 1.102.0, L-15's paddings, replay groups with a target or cost, the pile fan's
  marks, card words on picture-less cards, the companion window's statement title.
- `TidyTest` still feeds the engine's "Alice picked cards from ..." text (it tests the plural
  tidy, which never changes verbs); the player sees the reworded `revealTitle`.

*(2026-12-21, a documentation check: what became of the items left. The code-written looks were moved
by spec 0235. Spec 0251 gave five of the nine windows their catalog entries; `DealWindow`,
`SectorWindow`, `SprocketWindow` and `DungeonWindow` are still pending in `catalogWindows.test.ts`.
The owner's questions were answered on Canvas 41 (Decision 98): L-15's paddings by spec 0226, the
pile fan's marks, card words and the companion's title by spec 0227. The `plate-mana-button`
entry went with the status tray in spec 0250.)*
