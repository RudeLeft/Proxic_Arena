# Match action model

How a player acts, and what a client may and may not assume. The code is `MatchController.java` (the worker's Forge controller, with
the files beside it in `game/ask`), and on the page `frontend/src/battlefield/board/interaction.ts`.

---

## Forge is the only authority

Every action a player can take, and every answer to every question, comes from Forge as an option with an id. The client never
constructs an action, never parses a label to decide what something does, and never infers legality. An id that was not offered is
refused before Forge sees it.

- What Forge says cannot be used now, because of a restriction, its timing or nothing to target, is left out before it is offered
  (owner's choice).
- A spell the player cannot pay for **is** still offered, dimmed; Forge undoes it if the payment fails. The client must not "fix" that
  by hiding options on its own judgement.
- One option is the worker's own, not Forge's: "Change split" for a blocked trampler (`DamageSplits.SPLIT`). Nothing goes to Forge.

## One click, followed through

A player clicks Raging Goblin in their hand and pays for it. Read this first when you look for where something happens.

| Step | Where | What it does |
|---|---|---|
| 1. The click | page: `battlefield/board/interaction.ts` (`clickOn`), `pickCard.ts` | Finds the option Forge offered for that card and answers with its id |
| 2. Sent | page: `match/connection.ts` (`answer`) | `DECISION_RESPONSE` with the question's id and the option's id |
| 3. Received | server: `match/socket/GameConnection.kt` | Reads the message; who is answering comes from the sign-in, never from the message |
| 4. Checked | server: `match/live/MatchRuntime.kt`, `LiveMatch.kt` (`answer`) | The right player, this question, an option it offered, and only once |
| 5. Passed on | server: `match/worker/WorkerCommands.kt` | To this match's own worker process |
| 6. Checked again | worker: `WorkerMain.java`, `game/run/DecisionGate.java` (`submit`) | The same checks beside the waiting game, then the answer goes in |
| 7. Forge goes on | worker: `game/ask/Playing.java`, then `game/pay/ManaPayment.java` | Forge casts the spell. Each mana to pay is another question, so steps 1 to 6 run again for each land |
| 8. What each player may see | worker: `game/run/BoardSender.java`, `game/view/ViewerSnapshot.java` | One board for each player, with what Forge lets that player see |
| 9. Sent back | server: `match/live/MatchDecisions.kt`, `match/socket/MatchHub.kt`, `match/board/BoardStream.kt` | Each board to its own player, whole or only what changed |
| 10. Drawn | page: `match/connection.ts`, `state.ts`, `readBoard.ts`, `readDecision.ts` | The new board and the next question |

Its proof, step by step: `interaction.test.ts` (1), `LiveMatchTest.kt` (4), `DecisionGateTest.java` (6),
`scripts/lab/check-mana-balls.py` (7), `scripts/traces/check-hidden-information.py` (8), `MatchDecisionsTest.kt` (9), and the whole way
in a real game, `frontend/e2e/match-mana-take-back.spec.ts`.

## Selection is not action

Selecting or focusing an object and performing a game action are different things. What a click on a card does (`clickOn` in
`interaction.ts`):

- **nothing to do**: the card is only selected;
- **exactly one option**: the click IS that choice, unless the option throws the card away (cycling, landcycling, channel) or some of
  the card's abilities cannot be used now. Then its menu opens;
- **several options**: its menu opens, and nothing happens until a pick;
- **a declared attacker or blocker**: the click takes it back, even when it could also block another (owner's choice).

**Prohibited as a general rule:**

```text
Creature click = Attack
```

Attacking is a **combat-context** decision Forge asks for in the declare attackers step ("Choose attackers, then what they attack."; with one thing to attack, "Choose a creature and it attacks." and the click does both),
offering exactly the creatures that may attack, one at a time, plus "All attack" when two or more can, and a take-back for each one
already declared (`Attacks.java`). Blocking works the same way, one creature at a time. A creature on the battlefield outside that
context offers only what Forge says it can do there, often nothing. Agent of Kotis on the battlefield offers nothing; in the graveyard
it offers Renew.

## Object id vs action id

```text
card:57              an object -- what it IS
action:3:card:57     one thing it can DO: Forge's own id for the ability
```

The number is the ability's id in Forge (`SpellAbility.getId()`), so an action keeps its id from one question to the next and two
never share one. An ability id offered twice gets a suffix, `action:3-4:card:57`. One question numbers by position instead: "which
ability?" for one card (`action:<n>:card:<id>`, `Playing.java`), where every option is the same card's and the list is asked once.

One object may have:

- **zero** actions: a land already tapped, a creature outside combat;
- **one**: a land's "Play land";
- **many**: Hellspark Elemental offers cast and unearth; Sensei's Divining Top two abilities; a split card each half plus fuse; a Room
  each door; an adventure creature its adventure.

Each is its own option, labelled `<face name> · <its own cost> · <description>` with the face's own name and cost (a Fire // Ice half
is "Fire · {1}{R}", never the whole card's cost). The game's own words use no long dashes (owner's choice).

## Zone-dependent actions

Actions come from Forge's enumeration of every card's playable abilities in every zone (`getAllPossibleAbilities`), not from a list of
zones the client expects: Renew and unearth from the graveyard, an adventure creature cast from exile, Memory (aftermath) from the
graveyard, a suspended spell, a Leyline from the opening hand.

- The other player's permanent can offer you an action: an ability anybody may activate, or Forge's "ignore this effect" (Leonin
  Arbiter, Damping Engine, Oona's Prowler). It is offered whenever you are asked. On its own it is a reason to stop only in your own
  main phases with nothing on the stack, or while that permanent is attacking or blocking; otherwise such a card would stop the game at
  every step.

## The question loop

A turn is a series of `DECISION_REQUEST`s. `chooseSpellAbilityToPlay` ("Your move") lists everything this player may do now plus Pass.
Casting then asks, one question at a time and in Forge's order, the targets, modes, X, optional and additional costs, and mana, each
with its own id. Passing a payment question, or a target question with too few targets chosen, cancels the cast, as in Forge.
With enough chosen, a pass goes on with them, and `target:cancel` backs out.

- An action that was chosen and left the game unchanged is not offered again until the game changes; without this Forge offers it for
  ever. A choice the player backed out of (a pass, or Cancel while choosing targets) is not such an action and must stay on offer, so
  any new "back out" answer that is not a pass must call `DecisionGate.notePlayerBackedOut`. Arena never works out what a player can
  afford to screen an action: that would be a second rules engine.
- When cards are picked one at a time, the picks are only marks until the picking is over; Forge gets the whole list then, so taking
  one back undoes nothing in the game. There is no take-back when at most one card can be picked, when a player is among the choices,
  or in the window that splits cards into two piles.
- Every card the table draws as clickable must be in the game screen's `visible` list (hand, battlefield, stack, pile fans, library
  top, companions). A card left out opens the "Your move" window and a click on it does nothing. A card that is not drawn stays out of
  the list on purpose, so its option is still offered in the window.
- On the page, anything that belongs to one question (a selection, an open list, offers) is kept with that question's `decisionId`
  through `useQuestionState`. Never clear it in an effect: the next question would be drawn once with the last one's state.
- A question the page answers for the player ("Yes to all") counts as answered until the game takes the answer, so no window is drawn
  for it.
- A cost the rules make compulsory ("When you cast a spell, sacrifice Standstill") is not asked as a yes or no and has no Cancel; only
  which card pays it is asked. Forge's `Cost.isMandatory` decides.
- One window may collect answers the game asks for one at a time (an order, scry's two rows, piles). The page then sends each answer
  only when the next question is of the expected kind and offers exactly that option; at the first that does not fit, the rest is
  dropped and the player is asked. Nothing is guessed.
- While a creature is selected but not yet pointed at what it attacks or blocks, the act button is locked: point it or unselect it (Esc)
  first (owner's choice).
- Mana tapped for a cost can be taken back only while Forge can undo the ability, the ability did nothing else (a pain land's damage)
  and none of its mana has been used. Otherwise the land says why it can't.

## Nested interaction contexts

A question may open inside another: a spell cast while a library search is on the stack (Panglacial Wurm), with its own mana payment,
after which the search resumes. Each is a separate question with its own id. Nothing is flattened into one combined list, and the stack
in the snapshot shows what is pending.

## Non-object choices

Some answers are values, not objects: a colour, a creature or land type, a number, a card name, heads or tails, a mode, a dungeon room,
a text-change word. The values are **Forge's** list (every creature type for Adaptive Automaton; some 34,000 card names, searched rather
than sent), never a list the client maintains.

## Questions Forge may ask

`MatchController` answers a question for the player only when there is exactly one answer (as Forge's own client does), or for one of the
exceptions listed in `docs/game/RULES_COVERAGE.md`; otherwise it asks. Every question a game can reach is built; the record is `forge-worker/src/test/resources/forge-questions.tsv`. One that Forge adds
later **fails the match loudly**, naming the method, until it is built: never a silent default (AGENTS STUB-001, STUB-002).

- A question kind added to `forge-questions.tsv` as asked also needs its own window title on the page: `everyQuestion.test.ts` reads
  that record and fails for a kind that gets the fallback title or filler help line.
- Fallback words are always recorded so they can be replaced: a yes-or-no question with no sentence of ours keeps the engine's cleaned
  sentence and is written to the worker's log, and an option with no label shows the last-resort words and is written to the page's log.
  A new fallback must record itself too.

## What the page must always do

- Keep every option reachable. A shortcut may shorten a path, but never hide a legal action.
- Draw an unknown question kind with a generic, usable fallback from the protocol data: a list of labelled options, plus Pass where
  allowed.
- Offer **inspect** for any visible object, without it being an action.
- Say why, at the card, when something is refused or can't be done.
