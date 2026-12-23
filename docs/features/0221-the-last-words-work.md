# 0221 — The last words work: leftovers, question titles, our sentence for every yes-or-no

**Status:** **Approved by the owner 2026-12-17 (by prompt, Canvas 40: S5 A, S6 A, S7 A "do it now,
inside Phase 12", not the recommended B; Phase 12 Decision 95).** **Built (on main), not released.** *(2026-12-18, a documentation check: released in 1.108.0.)*
*(2026-12-21, a documentation check: since spec 0232 (Decision 102 S1 A, 1.110.0) the counts here are
digits: "Draw 2 cards?" with "Draw 2 cards" / "Don't draw" (`YesNoWords`), and "You missed 3 moves."
(`GameChat.tsx`). "Counts in words" below is the rule as it stood then.)*
**Follows:** Canvas 40 sections 5-7 (`local/notes/phase-12/canvases/canvas-40-findings/`), the
findings re-check `local/notes/phase-12/gate-9/findings-round-research.md`, Standard 3 (words,
`docs/standards/PHASE_12_APPROVED_STANDARDS.md`), spec 0172's "Decided here" list (the "later words
spec" it named), and the Gate 5 words proposal (`docs/history/phases/phase-12/standards/GATE_5_WORDS_PROPOSAL.md`:
3a, 3c rows 14, 18 and 21, 3d rules 1-5, W2).

## Why

Spec 0172 put the battlefield's words into one standard and left one job "for a later spec": the
game's own wording, still reaching players in a few places. The Gate 9 findings re-check found what
was left: a handful of words the standard retired ("the line above", "the table"), window titles
that were labels rather than questions or commands ("Call it", "Keep or mulligan"), the attack
refusal that could not say which card broke which rule, a play log that said "was put into",
yes-or-no windows whose words were the card's own sentence, lightly cleaned, and missed moves in a
window of their own. Behind it, the page still built a yes-or-no title by reading the yes button's
words.

## What the player sees

**S5 — the leftovers.** Peek says "Hold to see the battlefield (or hold Space)". The "this turn"
list says "A permanent of yours left the battlefield". After a concession, "Look at the
battlefield". A hint never points at the screen ("The line above says why" is gone: "Only these can
be chosen."). The declare-attackers hint is the act button's own words: "Choose attackers, then
what they attack." An option the game sent with no words still reads "This choice", the last resort,
and each time it is shown the page's log records which question and option it was.

**S6 — titles as a question or a command** (Canvas 40's table): "Heads or tails?", "Odd or even?",
"Top or bottom of your library?", "Play first or draw first?", "Keep this hand?", "Divide it between
them", "Scry: top or bottom?", "Surveil: top or graveyard?", "Choose what to blight", "Choose how to
forage", "Choose cards to collect as evidence" (and "Power or toughness?", "Raise or lower the
roll?" in the same family).

**S7 — the later words work.**
- Pat attacks with Mogg Flunkies alone: "Mogg Flunkies can't attack alone. Choose another attacker
  with it." Silent Arbiter on the other side and two attackers: "Only one creature can attack this
  combat. Change your attackers." (Every restriction the engine has has its sentence, naming the
  card.)
- The play log names who did it: "Alice exiled Grizzly Bears", "Alice countered Shock", "Alice
  destroyed Pacifism", "Alice put Forest onto the battlefield from their library"; a card that just
  went somewhere: "Shock went to Bob's graveyard." The passive stays only where no player did it
  ("Grizzly Bears was exiled").
- A yes-or-no asks our sentence for its kind, and the buttons say what happens: Divination's "you
  may draw" is "Draw two cards?" with "Draw two cards" / "Don't draw"; "Scry 2?" "Scry 2" / "Don't
  scry"; an optional trigger "Use this triggered ability?" "Use it" / "Don't use it" (its title is
  still the trigger's own action when it has one, as spec 0172 decided); a payment "Pay" / "Don't
  pay"; a bid "Top the bid?" over "Bob's bid is 5 life.", "Top the bid" / "Don't top it".
- The vague titles get the game's own question: a "Choose one" or "Choose from these" window is
  titled with what it asks ("Choose a creature to sacrifice"), a "Confirm" with its question; the
  rest of the sentence is the line under it, never repeated.
- Missed moves: no window to close. The play log opens at the first move you missed, under "While
  you were away — You missed three moves. The battlefield is up to date."

## Scope

In: the page's words and titles (`matchText.tsx`, the windows), the catch-up into the play log, the
worker's attack refusal (`CombatChoices`), play log (`PlayLog`) and yes-or-no words (`YesNoWords`,
`MatchController#askYesNo`), the word gate (`ci/check-words.mjs`).
Out: S8 and S9 (spec 0222, and the look tidy); new looks (the away mark uses the play log's own
colours and type); the engine's own rules messages.

## Rules and boundaries

- UI-011 / Standard 3: "Choose", "battlefield", counts in words, "Don't …" declines, titles a
  command or a question, active voice with the actor, nothing about the screen. The new gate rules
  ("the line above", "your table", "see/left/at the table") are in the same edit as the words.
- Spec 0172: the page tells yes from no by the worker's role, never the words; now the title comes
  from the worker too (the prompt). `confirmTitle` is removed.
- UI-001 / proposal 3d: nothing is inferred from card text on the page; a question with no pattern
  keeps the engine's sentence, cleaned (no ids, no engine name), with "Yes" / "No", and is logged in
  the worker (`engineWords`) so it can be given words. Restrictions with no sentence are logged too.
- Rules: no rule changes. The refusal reads the engine's own `AttackConstraints` (the same ones
  `CombatUtil.validateAttackers` refused by); the actor is the activating player of the spell or
  ability resolving on top of the stack, and nobody otherwise.
- No "Forge" in player text; hidden information unchanged (the log's names follow the existing
  per-seat rules).

## Checks

| ID | Check | Evidence |
|---|---|---|
| F-0221-A | The leftovers reworded; "This choice" once, logged once per option | Vitest `words0221.test.tsx`, `catchUpScreen.test.tsx`, `fixes0103screen.test.tsx`; `ci/check-words.mjs --self-test` |
| F-0221-B | Canvas 40's titles | Vitest `words0221.test.tsx`, `DiceWindows.test.tsx`, `wording0113a.test.tsx`, `extra0204screen.test.tsx` |
| F-0221-C | The vague titles take the game's question, said once | Vitest `words0221.test.tsx` (the list, the few-cards tray) |
| F-0221-D | A yes-or-no: title from the prompt, buttons from the labels, answered by role | Vitest `words0221.test.tsx`, `triggers.test.ts` |
| F-0221-E | Missed moves in the play log, counted in words | Vitest `words0221.test.tsx`, `catchUpScreen.test.tsx`; e2e `match-catchup.spec.ts` |
| F-0221-F | The attack refusal names the card and the rule (Mogg Flunkies, Silent Arbiter, every restriction type) | Worker `Words0221Test` |
| F-0221-G | The play log in the active voice (Swords to Plowshares, Cancel on Shock, Pacifism to the graveyard) | Worker `Words0221Test` in a real Forge game |
| F-0221-H | Our sentence per kind; the question published with it (Divination's draw through the controller) | Worker `Words0221Test`, `StartingBid0201Test` |
| F-0221-I | What a player sees, real clicks in a real game: Mogg Flunkies alone refused in words naming it; Consecrated Sphinx asks "Draw two cards?" with "Draw two cards" / "Don't draw" | e2e `match-words-0221.spec.ts` (deck `protocol/fixtures/words-0221-deck`, dealt) |

## As built (2026-12-17) -- what was built, not a change to the spec

- **Page.** `matchText.tsx`: the hints and titles above; `askedTitle` / `splitQuestion` take the
  prompt's first sentence as the title for `chooseSingleEntityForEffect`, `chooseEntitiesForEffect`
  and the confirm kinds (90 characters at most; else the kind's label stays), `promptOf` gives the
  rest. `noLabel.ts` `labelOf` is the one way an option's words are shown (DiceWindows, GameScreen,
  QuestionWindows, TriggerWindows), using spec 0222's `NO_LABEL`. `TriggerWindows` `ConfirmWindow`:
  title = the trigger's action, else the prompt's first sentence; buttons = the labels; the rest of
  the prompt as its line. `triggers.ts` `confirmTitle` removed. `MissedWindow.tsx` removed;
  `catchUp.ts` hands the missed lines to `GameScreen`, which opens the log (`GameChat` `away`, the
  `.gs-log-away` mark).
- **Worker.** `YesNoWords.java` (Draw, Scry, Surveil, Investigate, RevealHand, EndTurn,
  EndCombatPhase, Mana, Repeat by the ability's ApiType, only for the plain confirmation, count from
  the ability's own parameter; triggers, payments, the bid); `askYesNo` sends the title as the
  prompt. `CombatChoices` `refusalWords` / `restrictionBroken` / `restrictionWords` / `tooMany`.
  `PlayLog` `actor()` and `leadFrom`, "went to" for the plain moves. `chooseStartingPlayer`'s prompt
  is the reason only (the title asks).
- **Two sigil notes left by spec 0220** (S5's wording rules, coordinator 2026-12-17): a protection
  from a card type is titled in the plural ("Protection from creatures", `marks.tsx` `abilityWords`,
  moved there from `closeUpLines.ts`), and "hexproof from black" says what it stops ("Your opponents
  can't target it with black spells or with abilities from black sources.", `hexproofFrom`, CR
  702.11d) instead of plain hexproof's meaning.
- **The away mark in view.** The log scrolls to the mark once it is drawn (its lines can arrive
  after the jump) and stays there while the game goes on, with "Jump to latest" shown, until the
  player scrolls the log or jumps; `match-catchup.spec.ts` checks the mark is in view (a first
  build followed the latest line and the mark scrolled away: found by that check).
- **Seen in a real game** (`match-words-0221.spec.ts`, stack E, 2026-12-17): the refusal sentence
  beside the act button, and the Sphinx's yes-or-no titled "Draw two cards?" with its two buttons;
  shots in `local/notes/phase-12/shots/0221/`.
- **Gate.** `ci/check-words.mjs`: "the line above/below", "your table/board", "see/left/at the
  table".
- **Scripts and e2e** read the yes and no by role and the new titles (`check-always-choose.py`,
  `check-multiface.py`, `check-you-choose.py`, `steps_batch2.py`, the `match-*` specs).
- **Bite checks:** 12 page changes reverted one at a time, each failing a test (the away hand-off,
  the attack hint, the asked title, the confirm title and buttons, the log-once, the away words, the
  tray title, the mulligan title, the coin title); the gate rule (self-test fails); 8 worker changes
  (the actor, a restriction's words, the refusal wiring, the draw words, "went to", the confirm
  wiring, the prompt sent).
- **Left:** a yes-or-no kind without a pattern (a search's "cast it?", a reveal "to other
  players?") keeps the engine's sentence, cleaned, with "Yes" / "No", and is logged for later words;
  an optional trigger's title and buttons stay named from its effect text (spec 0172, Decision 53).

## Amendments

None.
