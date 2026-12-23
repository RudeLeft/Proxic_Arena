# 0180 — Cancel at a spell's mode step

**Status:** **Approved by the owner 2026-12-11 (by prompt, "A: no engine change")**, Phase 12
Decisions 54 and 55 (`docs/history/phases/phase-12/PHASE_12_DECISIONS.md`). The research is
`local/notes/phase-12/mode-cancel-research.md`. It finishes the part of spec 0176 that 0176 could
not build ("Not built", item 1).
**Built:** on branch `p12-modecancel` (from main 5faac9ca); not pushed, not released. *(2026-12-17, a documentation check: released in 1.97.0.)*
*(2026-12-21, a documentation check: since spec 0255 (Decision 122, 1.115.0) the act button reads "Cancel" over "Back to your hand (Esc)" (`matchText.tsx` `cancelWords`); the whole sentence with the card's name is its hover note.)*
**Follows:** spec 0176 (Cancel says what comes back), spec 0175 (Decision 37: one "no", and Cancel
only where legal).

## What the player sees (plain English)

- **Cancel at "Choose one".** You click Abrade and its "Choose one" window opens. The action button
  now reads "Cancel Abrade — It goes back to your hand. Nothing is spent." Esc does the same. Abrade
  goes back to your hand, no land is tapped, nothing watching for spells reacts (no prowess, no
  storm count), and you can cast it again at once. It is the same Cancel as at the target and
  payment steps.
- **Only where it is your own spell, at its first pick.** These stay exactly as before:
  - a creature's or other permanent's triggered "choose one" (Charming Prince entering, Gandalf
    the Grey when you cast a spell): it must happen, so there is no Cancel;
  - modes your opponent chooses for your spell (Library of Lat-Nam);
  - a spell cast for you by an effect (cascade, "cast it without paying");
  - escalate's and "one or more"'s later picks: after the first mode, Pass still means "no more
    modes";
  - "choose up to" spells (Season of Weaving): Pass at the first pick still means no mode at all;
  - entwine asks no mode question.
- No engine change (Decision 55).

## Calls I made

- The words are spec 0176's for a spell: "Cancel Abrade" on the button, "It goes back to your
  hand. Nothing is spent." as its line and tooltip. A spell cast from the graveyard says
  "graveyard". A modal activated ability says "The ability is not used. Nothing is spent."
- "Nothing is spent" always at this step: nothing can have been paid yet. The game used to keep
  the mana abilities of a payment backed out of earlier on the ability until the next payment,
  so the worker drops those facts at this step.
- A face-down card being cast (Forge turns it face up before the modes) gets no Cancel at the
  mode step: only Forge's own exit turns it back face down.
- The modes window for several modes (escalate, Cryptic Command) gets the same act-button Cancel;
  its ticks and Done are unchanged.
- The Lab harness: a scenario's plain "no" (None) at such a question still picks the first mode,
  as before the Cancel existed; a scenario cancels on purpose with `CANCEL`.

## How it is built

- **Worker** (`forge-worker/.../game/`):
  - `MatchController.playChosenSpellAbility` notes the card being cast from priority
    (`castingAtPriority`, not for a face-down card) and catches `ModeCancelled`: it calls Forge's
    own `Game.clearTopLibsCast` (what Forge's own exit at the mode step does) and returns false.
    Forge has asked the mode before the card moved, before any payment and before the stack froze
    (`PlaySpellAbility.playAbility`), so nothing else needs undoing.
  - `MatchController.cancelsAtModes`: the guard. It allows Cancel only when all of these hold:
    - the card is being cast from priority (that card's id);
    - it is the first pick (`round == 0`) and `min >= 1`;
    - the ability is not a trigger and not a copy;
    - the player asked is the caster.
  - `MatchController.chooseModeForAbility` asks that pick as not mandatory, marks the question
    (`GameHost.subjectBacksOutOfCast`) and throws `ModeCancelled` on the player's "no".
  - `GameHost.backsOutOfCast` sets the question's `about`: `cancel` "cast" and `from`, the zone
    the card still lies in. It drops `untap` and `kept`.
- **Page** (`frontend/src/`):
  - `match.ts`: `about.cancel` may be "cast".
  - `battlefield/choosing.ts`: `cancelsCast` and `mustChoose` (no Pass and no "you may pass" hint
    on such a question).
  - `GameScreen.tsx`: `cancelKind` (the act button's Cancel and Esc for it).
  - `QuestionWindows.tsx`: its hints use `mustChoose`.
- **Lab** (`scripts/lab.py`): `CANCEL` and `cancels_cast`; the default answer at such a question
  is the first mode.
- **Documented:** the dependency on Forge's order is in
  `docs/architecture/PHASE_00_ACCEPTED_DECISIONS.md`.

## Checks

- **F-0180-A** (who may cancel): `Choosing0180Test.theCastersFirstPickCancels`,
  `nothingElseCancels` and `aModalTriggerNeverCancels`. These cover: not cast from priority,
  another card, a later pick, "up to", another player asked, a copy, and a trigger.
- **F-0180-B** (the question and its words): `Choosing0180Test.theQuestionSaysWhatComesBack`
  (`cancel` "cast", from the hand or graveyard, nothing spent). `fixes0180screen.test.tsx` checks
  the act button's "Cancel Abrade", that Esc and the click answer no, that there is no Pass and no
  "you may pass", and that a mode is still one click.
- **F-0180-C** (everything else as before): `fixes0180screen.test.tsx` checks a required "Choose
  one" (no Cancel, and Esc does nothing) and a later pick (no Cancel).
- **F-0180-D** (the open check from the research: a modal card cast from its other half):
  `Choosing0180Test.noModalSpellOnACardsOtherHalf`. Forge 2.0.16 has no modal spell on an
  adventure, omen, split half or modal double-faced back; every one of its 500+ modal spells is a
  main face. A Forge update that adds one fails this test.
- **Real game** (Mechanics Lab, `scripts/check-modes.py`, in CI's Lab list as `modes`):
  - `cancel-abrade`: with Monastery Swiftspear watching. After the Cancel, the card is back in
    hand (the same card), the lands are untapped, the stack is empty, no spell is counted, prowess
    has not triggered, and the card is still offered. Cast again, it kills the Bears.
  - `cancel-charm`: Izzet Charm, then cast again to draw two.
  - `cancel-escalate`: Collective Brutality. Cancel at the first pick; then one mode and Pass: no
    Cancel at the later pick, no escalate discard.
  - `cancel-spree`: Three Steps Ahead; no mode cost is charged by the Cancel.
  - `trigger-prince`: Charming Prince's enter trigger is required and has no Cancel.
  - `trigger-gandalf`: Gandalf the Grey's cast trigger, asked while a spell is cast, is required
    and has no Cancel.
  - `trigger-depth-defiler`: Depth Defiler's own "when you cast this spell" trigger (the same
    card as the cast) is required and has no Cancel.
  - `chooser-lat-nam`: Library of Lat-Nam. The opponent's pick is required and has no Cancel.
  - `upto`: Season of Weaving. Pass at the first pick casts it with no mode.

  These scenarios also guard Forge's order on every Forge update.
- **Mutation check** (2026-12-11, each mutant built and run, then the code restored):
  - each guard of `cancelsAtModes` removed in turn (trigger, first pick, `min >= 1`, the player
    asked, the card, a copy): `Choosing0180Test` fails every one;
  - first pick removed: the Lab's `cancel-escalate` fails; `min >= 1` removed: `upto` fails;
  - the "no" not stopping the cast: `cancel-abrade` and `cancel-charm` fail;
  - `untap` kept, or `from` not set: `theQuestionSaysWhatComesBack` fails;
  - on the page, `cancelKind`, `mustChoose` and `cancelsCast` each weakened:
    `fixes0180screen.test.tsx` fails.
  - The trigger guard is caught by the unit test only: in Forge 2.0.16 every modal trigger,
    Depth Defiler's own cast trigger included, is asked after the cast has returned, so the
    "card being cast" guard already stops it in a real game. The trigger guard stays for a
    Forge update that changes that.
- **Real page** (`frontend/e2e/match-mode-cancel.spec.ts`, the spec 0174 deck): Abrade's
  "Choose one" shows "Cancel Abrade" and no Pass. A real click on it puts Abrade back in the hand,
  lit, with no Mountain tapped, nothing on the stack and the Goblin untouched. Cast again, it
  kills the Goblin. Pictures are in `local/notes/phase-12/shots/0180/`.

## 0180b: an opponent's mode question named a card in a hand (fix, 2026-12-11)

**Found** by check-hidden-hands over the Lab's `chooser-lat-nam` game, the first game 0180 added
in which another player picks the mode: Library of Lat-Nam ("An opponent chooses one") asks its
caster's opponent while the card is still in the caster's hand (Forge asks the modes before it
moves the card). That question named the card's id twice: in every option (`mode:N:card:ID`),
and in what the question is about (`about.card`, with what was paid). check-hidden-hands saw the
first; the second was found by reading the frame.

**Cause** older than 0180: the option id dates from 2a8b1a25 (Phase 8, "Choose one"), and the
question's subject was always taken as the asker's own card. 0180's own facts (`cancel`, `from`)
reach only the caster (`cancelsAtModes` asks that the player asked is the one casting). The same
game on the worker at 0180's parent (007195de^) gives the same leaks.

**Fix** (worker, `MatchController`, no Forge patch): a mode option's id names the card only when
the chooser controls it, or it is face up on the battlefield, in a graveyard, in exile or in the
command zone (`modeId`, `namesInZone`); otherwise it is `mode:N` (nothing reads the card part:
the page sends the id back). The question's subject is named as the chooser may know it
(`offerSubject` with the chooser as viewer unless `choosesOwn`): never a card id from a hand,
and nothing about what the caster paid. check-hidden-hands now reads the question's `about` as
well as its options.

**Checks**
- `ModeLeak0180bTest` (worker): the opponent's pick of a card in a hand, a library or the stack
  zone while it is being cast: `mode:N`; the chooser's own card and a face-up permanent keep
  `mode:N:card:ID`; a face-down one does not.
- **Mutation check** (each made by hand and put back): the id always kept; every card taken as
  the chooser's own; the stack zone counted as public; the hand counted as public; a face-down
  card named. The test fails on every one. The subject's half: check-hidden-hands, widened,
  reports it on the trace from 0180's parent ("is about card:42") and not after the fix.
- **Lab**: `chooser-lat-nam` passes and check-hidden-hands is clean on it (on 0180's parent:
  three leaks). On this branch (rebased on 76260541), every scenario in CI's Lab list (84, all
  14 of `modes` included) exits 0 on Forge 2.0.16's cards, and over their traces
  check-snapshot-first, check-hidden-hands (widened), check-hidden-log, check-kinds,
  check-hidden-tops, check-hidden-mulligans, check-hidden-information, check-wording and
  check-deltas pass, each saying the same over the boards as the page rebuilds them. The
  worker's 382 tests pass.
