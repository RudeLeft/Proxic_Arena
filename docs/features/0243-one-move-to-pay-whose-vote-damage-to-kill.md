# 0243 — One move to pay, whose vote, damage to kill

**Status:** **Approved by the owner 2026-12-18 (Phase 12 Decision 106: Canvas 44 v2, S3 C, S7 A,
S8 D).** **Built (on main), released in 1.111.0.**
**Follows:** specs 0236 (E6, E7, E9: every one of its fixes and tests stands), 0198-0208 (costs),
0201 and 0204 (numbers), 0077 and 0078 (a creature's numbers).
**No engine patch.**

## What the player sees

### A cost is one move (S3 C)

Polluted Delta took the life at its first window, so Cancel at the second lost it. Now everything is
asked first, and then every part is paid together. Cancel at any question has paid and changed
nothing (CR 601.2h, 602.2b).

| The cost has | What is asked |
|---|---|
| One part | Nothing changes. |
| Several parts, nothing to choose | One window names them in the card's order: "Pay 1 life and sacrifice Polluted Delta?", **Pay both** (two) or **Pay all** (three or more). |
| Parts and one choice | One question names the rest: "Pay 1 life and sacrifice which creature?", "Click the creature. That pays both." |
| Two choices or more | One question each. The earlier ones say "Nothing is paid until everything is chosen."; a later title names what was chosen ("Sacrifice Swamp and which Forest?"), and the last pays everything. |

- The mana is paid last, the way it was. Backing out there has paid nothing either.
- A card a later part needs isn't offered for an earlier one: Jarad's Swamp and Forest can't both be
  the Overgrown Tomb.
- An answer that stops working while the mana is paid (the creature went for mana) is asked again.
- A part left to chance or that takes everything ("discard a card at random", "sacrifice all
  permanents you control") is named with the rest.
- The other player is told nothing until the cost is paid.

### Whose vote it is (S7 A)

- "Your vote", or with Illusion of Choice "Pat's vote" and the gold line "You choose how Pat votes."
  Mindslaver's "Playing for Pat" is as it was.
- One extra vote: "Vote one more time?", "Ballot Broker lets you vote an additional time.", **No**
  and **Vote again**. Two or more: "How many extra votes?" and the counter, "Your two Ballot Brokers
  let you vote up to two additional times.", **Vote twice more**.
- Every vote goes the same way: 38 cards that vote (Plea for Power, Council's Judgment, Custodi
  Squire, the Paths, the secret councils), and Ballot Broker, Tivit, The Valeyard and Brago's
  Representative (whose extra vote isn't a choice, so it isn't asked).

### The damage that kills (S8 D)

While Zilortha, Strength Incarnate is out, a creature she covers whose power and toughness differ
shows its true size and the damage still needed: "7/3 7 to kill" in gold, "4 to kill" in orange after
3 damage. The card's details say "Dies at 7 damage (its power)". The damage windows already counted
by power, so they agree. Its spoken name is as it was (Decision 109): its size and its damage. Even
creatures, the other player's, and everything once she leaves look as they always did. A creature
that can't be destroyed has no number; toughness 0 and deathtouch kill as before.

### Words put right on the way

- Yawgmoth's target window was titled "Put a -1/-1 counter on up". It is "Put a -1/-1 counter" now:
  "on up to" ends the act, and "Tap up to two target creatures" is whole.
- "sacrifice an another creature" is "sacrifice another creature" (`PlainWords.counted`).
- "pay 1 life, Sacrifice another creature" has no stray capital (`PlainWords.costInSentence`).
- "a Island" is "an Island" wherever the engine's own words say it (`PlainWords.articles`, by the
  sound: "a Unicorn" and "a European" stay).

### Found on the way, and fixed

- After Cancel an ability whose one target was already marked couldn't be used again.
- A permanent whose cost taps it was offered for its own mana.
- Chthonian Nightmare, HELIOS One and Blighted Nightmare were never offered: their target depends on
  an X chosen as the cost is paid.
- Back from the Brink asked for no mana.
- Exile from the graveyard to pay (escape, craft, Lost in Thought) could be left half done; its
  Cancel now backs out of the whole cost.

## How

The engine decides and pays part by part, but first hands over the whole list (`orderCosts`).
`OneMove` asks everything there, through `MatchCostDecision`, then lets the engine pay: the mana
first, the last thing a player can back out of, then every other part with the answers checked once
more. `CostWords` writes the titles, in the
card's own order (`OneMove.printed`: the engine sorts a cost as it reads it). `decision.about.title`, `.line` and `.vote`, number counts
`votes`, and `card.dies` are new in the protocol.

## Differences from the canvas

- Number words ("your two Ballot Brokers", "up to two") are kept as the owner's picture has them,
  though Decision 102 writes most counts as digits.
- "Vote one more time?" has the small card picture every yes or no of a card has.
- A choice that is part of a cost comes before the mana window. It used to come after it.

## Proof

- `scripts/check-one-move.py` (CI's Lab list, `one-move-1` to `one-move-4`): 84 games of cost mixes,
  one or more real cards for each shape the card pool has (57 in printed costs, 4 in "unless you
  pay", 11 from keywords). Each is played from both seats, backed out of at every question, the mana
  included, with both tables compared whole, and then paid.
- `scripts/check-votes-and-kill.py` (`votes-and-kill`): 16 games.
- `e8_fetch_cancel` in `scripts/check-deep-dive-3.py`, which waited for this, passes.
- `OneMove0243Test` (worker), `oneMove0243.test.tsx` (page).
- `frontend/e2e/match-one-move.spec.ts`: two real games by real clicks.

## Rules

CR 118.3, 118.8, 118.12, 601.2b, 601.2f-h, 602.2b, 605.3, 701.38, 120.6, 704.5f-h, 724.3
(`docs/phase-12/register/RULES_FIDELITY.md`).

*(2026-12-22, a documentation check: the card's spoken name went with every other screen-reader piece in spec 0260 item 4 (Decision 125, AGENTS TEST-014); nothing on the screen changed.)*
