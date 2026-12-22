# 0236 — Game bugs found at Gate 9

**Status:** **Approved by the owner 2026-12-18 (Phase 12 Decision 103: fix everything found while
closing Gate 9).** **Built (on main), released in 1.111.0.**
**Follows:** the third deep dive's worker list (`local/notes/phase-12/deep-dive-3/E-worker.md`, on
the owner's PC), each item first made to happen in a real game
(`local/notes/phase-12/deep-dive-3/F-repro.md`); the five card defects of the last 24 unknown cards
(Decision 8, `scripts/check-worked-cards.py`); specs 0208 (costs), 0214 (found nothing), 0215
(sideboards), 0126 and 0134 (sockets that stop reading).
**No engine patch.**

## Why

The code was read for things that could go wrong; each was then played. Most were real: some could
hang or stop a game, some let a player skip a cost the card says must be paid, and one told a player
which hidden card was which. The last 24 cards nobody had classified brought five more, one of them
(abilities on an opponent's permanent are never offered) touching 52 cards.

## What the player sees

- **An open window no longer follows the card** (E11). A report or a reveal left open was redrawn
  from where its cards are now. After a spell lost its target, the opponent could tutor that card and
  the open window named it in their hand. A window now says what it said when it opened.
- **Conceding always ends the game** (E3), also with an attack or a block chosen that isn't legal
  yet. It could hang before.
- **Cancel at "which spell do you exile?"** (E4: Nivmagus Elemental, Dragon's Approach, Sphinx's
  Approach, Synthesis Pod) takes the cost back. It ended the game before.
- **"You must" is a must** (E6). Standstill, Plague Boiler, Dark Depths and 12 more sacrifice
  themselves; nobody is asked whether to.
- **Cancel is Cancel, Done is Done** (E7): crew, "tap any number" and collect evidence no longer pay
  when Cancel is pressed, nor by themselves when the last card is picked.
- **More ways to pay** (E9): Elvish and Simian Spirit Guide from the hand, Channel, and K'rrik's
  2 life for {B}, which also lights the card.
- **You choose the order** (E10) when your whole hand or a random pick is discarded to pay and your
  deck cares about the graveyard's order.
- **"Yes to both" answers both, and nothing else** (D-26): a card with two triggers (Dire
  Undercurrents) has its other one asked about on its own.
- **An opponent's permanent can offer you something** (IGNORE): click Leonin Arbiter, Damping
  Engine, Oona's Prowler, Clergy of the Holy Nimbus, Oft-Nabbed Goat..., or Lightning Storm on the
  stack. 52 cards.
- **Your sideboard stays yours** (AGENT-SIDEBOARD): a player searching for you (Opposition Agent) or
  playing your turn (Mindslaver) is not shown it, nor offered a card from it.
- **Opposition Agent no longer says "Bob is playing your turn"** (AGENT-WORDS). What it says instead
  waits for Canvas 44.
- **"Your sideboard has no card it can take"** (FOUND-NOTHING) is said only when that is so, not when
  the player chose to stop.
- **Rainbow Dash starting over asks nothing** (COOLNESS): her badges are a score, not cards to
  order. Showing the score waits for Canvas 44.
- **E11, a second way** (found by the final check): a target shuffled away and drawn again before the
  spell did nothing was named "in Bob's hand" from the first telling. A hand is now said only when the
  card was seen to go there (`ActionReports.drawnUnseen`); `e11_fizzled_target_drawn` forces it.
- **An opponent choosing between the cards you revealed from outside the game or your library**
  (Extrapolate the Impossible, Turtles Forever) sees them as cards, not only as names: no board shows them, so the question carries them.
- **Channel's ability** was a choice about an engine piece no board shows, and it was named "0". It is
  now worded as any other, "Channel · Pay 1 life: Add {C}." (a button while paying; in List choices
  otherwise). The "0" came from `PlainWords.tidy`, which lost a name with brackets or a dash in it
  when the words began or ended with it ("Hazmat Suit (Used)").
- **A card returned face down** (Missy): its report card is a plain back, as every hidden card of a
  report is. It carried the 2/2's numbers and types too (public, but `check-hidden-tops.py` allows no
  more than a back, so CI failed on main).
- **Wording** (E16): "on an 8-sided die"; "your Island", never "your an Island"; a discarded card
  exiled instead is still the card chosen; a surveil or scry is told of whoever did it; Time Stop
  "exiled" a spell, it didn't counter it; every graveyard emptied is "both graveyards"; a face-down
  creature is "the face-down creature", never a blank; a planeswalker used twice and a second or
  third land say so; a mark for a borrowed creature or one that must block names the card doing it
  now; named options and the two piles read in our own words.

## What changed behind the scenes

- **E11**: `ActionReports.AsTold` and `Causes.Reveal.faces`: each reader's entries and sentence are
  made once and kept; a card hidden since loses its id, not its words.
- **E1**: a spectator coming or going is published on the game's own thread
  (`DecisionGate.interject`), as a concession is. **E2**: a message that can't be read is answered
  `MALFORMED_MESSAGE` and the worker goes on. **E5**: questions cut short by a concession leave no
  second error. **E12**: a crashed game's stack trace is in the worker's log.
- **One test for each cause**: `MatchCostDecision.mandatory()` for every cost question,
  `pickUntilDone` for the costs with their own Done, `DecisionGate.index` for every "which one"
  answer.
- **C1**: a message from the worker that can't be read was ignored without a word. It is now logged
  (`WORKER_MESSAGE_UNREADABLE`), and one the game can't go on without (`NEEDED` in `WorkerReading.kt`, read by `MatchWorker.kt`:
  the start, a question, the end) ends the match with a reason instead of leaving it waiting. **C2**: every lobby connection has its own queue
  (`SendQueue`); one that stops reading is closed (4002) and holds nobody up.
- **Abilities others may use**: `MatchController.forOthers` adds a card on another player's side of
  the battlefield, or on the stack, only when its own ability names other players (Forge's
  `Activator$`) or it is an "ignore this" action; Forge's own `canPlay` still decides. A face-down
  card and an ordinary ability are never asked about, so nothing is revealed.
- **Pace**: such an ability is a reason to stop only in the player's own main phases with nothing on
  the stack, or while that permanent is attacking or blocking (`PriorityStops.theirsMattersNow`).
  Anyone who wants to use one at another moment sets a stop, as always.

## Not built

- **E8** (life paid first is lost on Cancel: Polluted Delta): two right answers, Canvas 44.
- **A seen hand, then a face-down card** (found here): after Peek the opponent's hand is listed; when
  one of those cards is cast face down, the list drops it and so names it. Two right answers; the
  owner's.
- The score of coolness and Opposition Agent's new sentence: Canvas 44.
- Disproved: restricted floating mana offered for nothing, "the first guide is missed" (E9), a card
  searched for and seen later (E11), the "must" of energy and exile costs (right already).

*(2026-12-21, a documentation check: all four were built after this spec, each released in 1.111.0:
E8 by spec 0243 (one window asks for the whole cost first); the coolness score and Opposition
Agent's sentence by spec 0242 (Canvas 44 S6 A and S9 B); the seen hand by spec 0245 (card backs
again once a card leaves it in a way the viewer can't be sure of). BG-398 was verified in spec
0242.)*

## Proof

- `scripts/check-deep-dive-3.py` (CI's Lab list, `deep-dive-3`): a real game for each item, each
  stating the right behaviour; every one marked confirmed failed on the jar before this spec.
- `scripts/check-worked-cards.py`: the five card defects' games, their `defect=` marks gone.
- `StuckLobby0236Test`, `LostWorkerFrames0236Test` (server); `Words0236Test` (worker);
  `triggers.test.ts` (the stack and questions of the real Dire Undercurrents game).
- Gate 9's groups BG-394, BG-395, BG-397 and BG-400 played by real clicks from both seats and
  verified; BG-398 stays a defect until the score is shown.
- E1 could not be made to fail (8,219 spectators on and off, no error). Its cause is certain from the
  code, and it is fixed.

## Rules

CR 104.3a, 109.5, 116.2d, 118.12, 400.11a, 404.3, 508.1d, 509.1c, 601.2h, 602.2, 605.3a, 608.2b,
701.23, 702.122a, 708.5, 724.2, 724.4 (`docs/phase-12/register/RULES_FIDELITY.md`).
