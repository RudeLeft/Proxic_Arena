# 0136 — Each game's numbers (life, damage, spells, tokens), and the 10 badges and 7 records that use them

**Status:** **Approved by the owner 2026-12-03 (by prompt)**: canvas
`local/canvases/redesign-1203-2-hall.html` (the rows marked "New recording" in its two lists,
and the "What new recording means" note). Built after 0135. Bound by 0132's **Phase 11 limits**
section.

**Owner decision** (2026-12-03, by prompt): **"All of them"**. The badges and records that need
life and damage numbers are built. They count games played after this ships; earlier games have
no numbers, so these start empty.

## What the player sees

RudeLeft hits Ash for 17 in one turn and wins with Ash at −12. On the Hall:

- RudeLeft earns **Haymaker** (15+ damage in one turn) and **Overkill** (opponent finished at −10
  or lower).
- **Most damage in one turn: 17** appears with his name and the date.
- If that game's total damage to Ash is the most anyone has dealt, **Most damage in one game** is
  his too.

## Scope

In:

1. **Counting while the game runs.** The server already receives every board the worker sends
   (`MATCH_SNAPSHOT`, through `MatchDecisions`), each with the life changes since the last one
   (`LifeChanges.java`: damage, loss, gain, poison, with the source and whether it was combat), each
   player's life, mulligans and this turn's spells, and the zone moves. A small per-game tally
   (`match/GameNumbers.kt`) counts, **once per change**, for each player:
   - damage dealt to the opponent, by a source that player controlled;
   - the most damage in one turn;
   - highest life and lowest life;
   - life lost and life gained;
   - poison counters given;
   - spells cast, and the most in one turn;
   - tokens created;
   - mulligans;
   - the opponent's life at the end.

   It reads **one** stream, so a change seen on both seats' boards is never counted twice. The
   builder picks the stream (the public view, or seat 0's) and writes which in As built.
2. **How a game ended.** `GameOutcome.lossReason` (life, poison, library, an alternate win)
   arrives in GAME_ENDED but `summaryOf` drops it today. It is now saved.
3. **Saved once, at the end.** One row per player in a new table (`match_player_numbers`, a new
   Flyway migration; no applied migration is edited), written with the game's result in
   `MatchEndings` / `MatchRecords`. A game with no result saves none.
4. **10 badges**:

   | Badge | Earned by | Tier |
   |---|---|---|
   | Haymaker | 15+ damage to the opponent in one turn | Epic |
   | Overkill | opponent finished at −10 or lower | Rare |
   | Flawless | winning without losing any life | Legendary |
   | Back from the Brink | winning after falling to 3 or less | Epic |
   | Fountain of Youth | reaching 40 life | Rare |
   | Venomous | winning by poison | Rare |
   | Library Burner | winning by an empty library | Rare |
   | Swarm | 10+ tokens in a game | Rare |
   | Spellslinger | 5+ spells in one turn | Epic |
   | Against the Odds | winning after two or more mulligans (down to five) | Epic |

5. **7 records**:
   - Most damage in one game
   - Most damage in one turn
   - Highest life total
   - Closest call (the lowest life a winner finished on)
   - Most life gained in a game
   - Most spells in one turn
   - Biggest army (tokens in one game)

   Records and badges skip concession games (spec 0134).

Out (and why):
- **Counting past games** from the 30-day game record files: the owner chose "start empty". Those
  files also hold hidden information and are deleted after 30 days.
- Commander damage (Open Format only; FMT-005).

## Rules and boundaries

- **Hidden information (AGENTS HID rules):** only what both players can see is counted: life,
  poison, damage, spells cast, tokens created, the mulligan count. No hand, library or face-down
  card is read or stored.
- **Forge as upstream:** no worker or Forge change. The worker already sends all of this.
- **Protocol:** no new message, and nothing new sent to a browser during the game.

## Phase 11 limits (from 0132), and what this spec adds

- **Server time per board** (P11-D0, D1): the tally adds a few counter updates per board. It is
  measured with Phase 11's per-board server timing on the Lab's token-heavy and combat scenarios,
  and must stay inside today's spread. Nothing is parsed twice: the tally reads the board the
  server has already parsed.
- **Deltas and bursts** (P11-D4, D5): untouched. The tally sits beside them, and what is sent
  doesn't change.
- **One write per game end.** No write during a game.
- Hall: the new badges and records join 0135's single pass, reading the new rows in the same query
  as the games (one join, not a query per game).

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0136-A | The tally from recorded boards: a Lab game with known damage, life gain, poison, tokens, spells and mulligans gives the expected numbers, each counted once | unit, from a Lab trace |
| F-0136-B | A real game played to the end writes one row per player, with the end reason | real game, database |
| F-0136-C | Each of the 10 badges and 7 records: earned and just missed | unit |
| F-0136-D | Nothing hidden is read: the tally's inputs are only the public fields (a test feeds a board with hand and library ids and checks none is kept) | unit |
| F-0136-E | Server time per board inside today's spread on the Lab's token and combat scenarios | measure |
| F-0136-F | No new socket message (protocol tests unchanged) | unit |

## Amendments

None.
