# 0227 — Four of the second analysis's owner choices: the pile fan's marks, cut card words, the companion's question, short titles for long questions

**Status:** **Approved** 2026-12-17 (owner, by prompt, Canvas 41: S4 A, S5 A, S6 A, S7 B; Phase 12
Decision 98). **Built (on main), released in 1.109.0.**
**Follows:** `docs/phase-12/PHASE_12_DECISIONS.md` Decision 98; Canvas 41
(`local/notes/phase-12/canvases/canvas-41-second-analysis/`, crops `c41-s4.png` to `c41-s7.png`);
specs 0087 (the pile fan), 0215 (the companion window), 0220 (words on a card with no picture),
0221 (the game's own question as a title); AGENTS UI-011, UI-014.
**Rules:** presentation only (`docs/phase-12/register/RULES_FIDELITY.md` row 0227).

## Why

The second analysis (Decision 95 S8) left four looks and words for the owner, drawn on Canvas 41:
the pile fan still wore spec 0087's gold-rimmed squares though gold means "you can click or choose
it" (Decision 26) and every other card mark is the sigil tile (Decision 65); a long rules text on a
card with no picture was cut off with no sign; the companion window was the one title left that
states a fact; and a card's question of 90 characters or more fell back to "Choose from these".

## What the player sees

1. **S4 A — the pile fan's marks on the mark tile.** A foretold card (an eye), a plotted card (a
   clock) and a card with an ability usable from its pile (a bolt) wear their mark on the cut-corner
   mark tile with the bone rim, the size of the "seen" eye, where the gold-rimmed square stood. A
   suspended card keeps its round teal count.
2. **S5 A — cut words end in "…".** A card with no picture keeps its words at the table's size; when
   the window can't hold them all they stop after the last whole word that fits and end in " …", no
   line cut part way down. A short text (Llanowar Elves) is unchanged. The close-up shows every word.
3. **S6 A — the companion asks.** "Use Lurrus of the Dream-Den as your companion?" (built from the
   card's name), with "Use Lurrus of the Dream-Den" and "Not this game" as before.
4. **S7 B — a short title for a long question.** A card's question too long for a title (90
   characters or more, `matchText.tsx` `ASKED_MOST`) gets a short title from its own words and the
   rest below: Elspeth Resplendent's "You may choose a permanent card with mana value 3 or less to
   put on the battlefield (up to one, or pass)" is titled "Choose a permanent card", with "You may
   choose one with mana value 3 or less to put on the battlefield (up to one, or pass)." under it.
   "Choose from these" stays only when no short title can be made.

## How it is built

1. **S4.** `sigils.tsx` gains three bone state sigils, `foretold`, `plotted` and `usable` (group
   none, like the seen eye), with ivory emblems in `sigilEmblems.tsx` (the seen eye; Canvas 41's
   clock and bolt). `SigilParts.tsx` `FanMark` draws one at `sigilH` of the fan card (the seen eye's
   size); `FanCards.tsx` draws it in place of the gold `SQUARE` pictures, and `battlefield.css`
   `.bf-fan-mark` places it where `.bf-fan-square` stood (left 0.04, bottom 0.2 of the card), with
   no rim of its own. The gate: `ci/check-sigils.mjs` `checkFanMarks` (AGENTS UI-014 amended) fails
   a gold or theirs colour or `bf-fan-square` in `FanCards.tsx`, a missing `<FanMark`, a
   `.bf-fan-square` rule, or a `.bf-fan-mark` rim; `.bf-fan-mark` is a sigil rule, so the sheet
   check also holds it never gold and never under 20 px; `STATE_RIMS` holds the three to bone. The
   catalog's `marks-pile-fan` now meets its standard, with `sigil-foretold`, `sigil-plotted` and
   `sigil-usable` beside the other sigils (`docs/phase-12/register/compliance-matrix.json`).
2. **S5.** `RulesWords.tsx` takes `fit` (the table card's window, `Board.tsx` `CardFace`): after
   layout it halves the number of words kept until the most that fit (the words' box's scroll
   height within its height) is found, all before the paint, and `cutLines` ends the last kept line
   in `CUT_MARK` (" …"); a cut between two lines marks the line before. It measures again when the
   window changes size (a ResizeObserver on the window) or the font arrives, and afresh for a new
   text. The close-up and reports draw `RulesWords` without `fit`.
3. **S6.** `CardTrays.tsx` `HiddenZoneTray`: the lone companion's title is
   `` `Use ${name} as your companion?` ``.
4. **S7.** `matchText.tsx` `shortQuestion`, used by `askedTitle` when `splitQuestion` finds the
   first sentence too long: the title is the question's own command verb (choose, search, exile,
   return, put, reveal, sacrifice, discard, cast -- a "you may" one first, then choose, then the
   first) and the card it asks for ("a" or "an" something ending on card, permanent or creature,
   inside the same clause, never inside brackets), capitalised; the line is the question with that
   card said as "one", a full stop if it had none, and any later sentences. Nothing else is added.
   Null (the kind's label) when no such verb and card are found, or the title would still be 90 or
   more.

## Designed from real questions (S7)

The Mechanics Lab's traces on this PC (40,376 trace files from earlier Lab and Gate 9 runs, read by
a scratch script over each `DECISION_REQUEST` of the `ASKED_KINDS`, the prompt cut as the page cuts
it, `cardPlans.ts` `plainPrompt`) hold 1,172 distinct asked prompts; 18 distinct questions are too
long for a title once the trace-format variants are merged. **13 of the 18 get a short title**; 5
keep their label: three Mutate reminder texts (bracketed), Graf Rats' meld ("exile them": no card
asked for) and a damage redirect ("a source of your choice"). The traces are earlier runs' (no Lab run was made
for this spec); some carry older engine wording ("Select ...", "up to 1"), which the worker now
rewords before the page sees it. The fifteen before and after:

| # | The question | Title | The line under it |
|---|---|---|---|
| 1 | You may choose a permanent card with mana value 3 or less to put on the battlefield (up to one, or pass) | Choose a permanent card | You may choose one with mana value 3 or less to put on the battlefield (up to one, or pass). |
| 2 | Imprint — When Chrome Mox enters, you may exile a nonartifact, nonland card from your hand. | Exile a nonartifact, nonland card | Imprint — When Chrome Mox enters, you may exile one from your hand. |
| 3 | Search your library for a basic land card, put it onto the battlefield tapped, then shuffle. | Search your library for a basic land card | Search your library for one, put it onto the battlefield tapped, then shuffle. |
| 4 | Search your library for a Plains or Island card, put it onto the battlefield, then shuffle. | Search your library for a Plains or Island card | Search your library for one, put it onto the battlefield, then shuffle. |
| 5 | You may search your library for a Goblin card, reveal that card, put it into your hand, then shuffle. | Search your library for a Goblin card | You may search your library for one, reveal that card, put it into your hand, then shuffle. |
| 6 | Search your library for an instant or sorcery card, reveal it, then shuffle and put that card on top. | Search your library for an instant or sorcery card | Search your library for one, reveal it, then shuffle and put that card on top. |
| 7 | Search your library for an Island or Swamp card, put it onto the battlefield, then shuffle. | Search your library for an Island or Swamp card | Search your library for one, put it onto the battlefield, then shuffle. |
| 8 | Search your library for a basic land card, put that card onto the battlefield tapped, then shuffle. | Search your library for a basic land card | Search your library for one, put that card onto the battlefield tapped, then shuffle. |
| 9 | You may search your library for a basic land card, put that card onto the battlefield tapped, then shuffle. | Search your library for a basic land card | You may search your library for one, put that card onto the battlefield tapped, then shuffle. |
| 10 | Search your library for a Forest or Plains card, put it onto the battlefield, then shuffle. | Search your library for a Forest or Plains card | Search your library for one, put it onto the battlefield, then shuffle. |
| 11 | Mill four cards, then return a creature card and a land card from your graveyard to your hand. | Return a creature card | Mill four cards, then return one and a land card from your graveyard to your hand. |
| 12 | You gain 3 life and draw a card, then you may put a land card from your hand onto the battlefield. | Put a land card | You gain 3 life and draw a card, then you may put one from your hand onto the battlefield. |
| 13 | Mutate {3}{G} (If you cast this spell for its mutate cost, put it over or under target non-Human creature you own. They mutate into the creature on top plus all abilities from under it.) | Choose from these (none made) | the question whole |
| 14 | If you both own and control Graf Rats and a creature named Midnight Scavengers, exile them, then meld them into Chittering Host. | Choose from these (none made) | the question whole |
| 15 | The next 2 damage that a source of your choice would deal to you and/or permanents you control this turn is dealt to any target instead. | Choose from these (none made) | the question whole |

(The 13th of the 13 is Elspeth's older "(up to 1, or pass)" wording, the same as row 1. The library
searches (rows 3-10) show their tray's "Search your library" title in a whole-library search;
the short title is what a window asking the same question with a few cards shows.)

## Tests and evidence

| What | How | Result |
|---|---|---|
| Unit | `frontend/src/battlefield/fixes0227.test.tsx` (16 tests: F-0227-A fan marks, B cut words, C companion title, D short titles incl. the real survey questions); `sideboard0215.test.tsx` | pass |
| Bites | each mutation put in, the tests run, the code restored: the gold square back; the table card not fitted; no cut mark; no search; the old companion title; no short title; the first verb before the "you may" one; brackets not blanked | each caught (1-3 tests fail) |
| Gate | `ci/check-sigils.mjs` (`checkFanMarks`; self-test: a clean fan 0, the old gold square 3, a gold rule 1, a gold rim on `.bf-fan-mark` 1, a rim of its own 1, foretold on violet 1); run against the pre-0227 `FanCards.tsx` and `battlefield.css` | clean on the tree; 9 + 1 faults on the old files |
| Dealt game, S5 | `frontend/e2e/match-card-words.spec.ts` section 3 (Mountain Mover, no picture, in the card-words deck; `--no-picture=Mountain Mover` in `ci.yml`), stack E | pass: Mover's words cut (`data-cut`), whole lines, fit, the shown words the card's own first ones; Llanowar Elves no "…"; the guest's close-up has "Crew 3" |
| Dealt game, S4 | the same spec, section 4: the host foretells Doomskar (Foretell from the card's menu, two lands paid) | pass: the fan mark `foretold` on both pages, a bone rim (`--rim` is `--c-bone`, not gold), the guest sees a face-down back |
| Dealt game, S6 | `frontend/e2e/match-sideboard.spec.ts` | pass: "Use Lurrus of the Dream-Den as your companion?" for its player only |
| Dealt game, S7 | `frontend/e2e/match-loyalty.spec.ts` (Elspeth Resplendent's -7) | pass: title "Choose a permanent card", the line "You may choose one with mana value 3 or less to put on the battlefield (up to one, or pass)." |
| Frontend | `tsc -b`, `tsc -p tsconfig.e2e.json`, eslint, prettier, full vitest (238 files, 3,055 tests), `playwright test --list` | pass |
| Gates | colours, layers, words, sigils, stack-fades, look-tokens (with self-tests); touch and ci-decks self-tests | pass |
| Records | `check-doc-refs`, `check-rules-fidelity`, `check-wording --source`, `scripts/phase12/matrix.py --check` (217 entries, 217 yes) | pass |
| Shots | `local/notes/phase-12/shots/0227/`: `card-words/8-words-mover-*`, `8-words-elves-*`, `9-closeup-mover-guest`, `10-foretold-fan-*`, `10a-foretold-mark-*`; `sideboard/01-companion-window-*`; `0227-elspeth-title.png` | looked at, each as described |

## Not done

- **The failed-picture fix (Canvas 41 S5, "whatever you choose")** -- the server sending the words
  for every card so a picture that fails to load still shows them -- waits on the owner's answer:
  the owner asked how many cards cannot show a picture first ("If we properly setup deck builder
  this should never happen"). Trigger (PHASE-004): the owner's answer to that count.
  *(2026-12-21, a documentation check: answered by Decision 100 and built by spec 0230, released with
  this spec in 1.109.0: the server sends the words for every card the viewer may identify, and a
  picture that fails to load shows them.)*
- `MatchController.java`'s comment still quotes the old companion words; the worker is untouched
  (no worker change in this spec).
