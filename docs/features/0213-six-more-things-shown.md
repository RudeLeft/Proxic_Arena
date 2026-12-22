# 0213 — Six more things shown: must block, perpetual, a changed text, speed, land plays and hand size, a skipped step

**Status:** **Approved by the owner 2026-12-16 (by prompt, Canvas 36 Q4 and Q5: "All six, as
drawn"; Phase 12 Decision 87).** **Built (on main), not released.** *(2026-12-17, a documentation check: released in 1.105.0.)*
*(2026-12-21, a documentation check: spec 0250 (Decision 115, 1.112.0) redrew the player plate: speed,
the extra land plays and no maximum hand size (items 4 and 5) are rows on the plate, each with its
number in the row's shaded end, and a click opens the player's list in place of the tray key
(`plateMarks.tsx`, `PlateRows.tsx`); a skipped step (item 6) is hatched on the turn bar and its note
shows the card's picture (0250 items 9 and 13). The card sigils (items 1-3) are unchanged.)*
**Follows:** the Gate 9 open-groups round (`local/notes/phase-12/gate-9/open-groups-round.md`),
asked on Canvas 36 (`local/notes/phase-12/canvases/canvas-36-open-groups/`); Standard 6 and its
sigils (specs 0178, 0186, 0193; Decisions 49-52 and 65), the six statuses (specs 0196 and 0197,
Decisions 68 and 69), the plate's player sigils (spec 0185, Decision 50 D6), the one tap mark
(spec 0211, Decision 85), the layout fixes (spec 0212, Decision 86).

## Why

Six things happen in real games and the game knows them, but nothing on the screen said so
(Gate 9 groups left open): a creature that must block, a card changed for good, a card whose
words were changed, a player's speed, a player who may play more lands or keep any number of
cards, and a step the turn skipped.

## What the player sees

1. **Must block.** RudeLeft casts Hunt Down. The creature that has to block wears a **violet
   "must block" sigil** (a shield with "!") in its left column, in the can't / must group beside
   "must attack" and "must be blocked". Pointing at it: "Must block Wind Drake this turn if able.
   From Hunt Down." The attacker is named as the viewer sees it (a face-down one is "a
   face-down creature"). It goes at the end of the turn, when the game drops it. A creature that
   blocks each combat if able (Spirespine) says so: "It blocks each combat if able."
2. **Perpetual.** Davriel's Withering makes Pat's Hill Giant 2/1. Hill Giant wears a **bone
   "perpetual" sigil** (a card inside a circling arrow): "Perpetually -1/-2. From Davriel's
   Withering. It stays with the card wherever it goes." Each kind of perpetual change has its
   words (gains / loses abilities, base power and toughness, colour, types, cost). The close-up
   lists it under "Sigils on this card", beside the existing power-and-toughness rows.
3. **Mind Bend.** No new sigil. Black Knight's close-up gains a **"Changed"** section:
   "Protection from blue (was white). From Mind Bend, for the rest of the game." It names the
   ability that now says the new word; a word that is in no ability reads "Island (was Swamp) in
   its text." A card whose text has no such word (Mind Bend on Wind Drake) shows nothing, because
   nothing a player reads changed.
4. **Speed.** Streaking Oilgorger attacks and Pat loses life on RudeLeft's turn. RudeLeft's plate
   wears a **gauge sigil** on its top edge with the number in its corner ("2"), only once a player
   has speed. Pointing: "Speed 2 / Goes up once each of your turns when an opponent loses life.
   Max speed is 4." (at 4: "You are at max speed...").
5. **Land plays and hand size.** With Dryad of the Ilysian Grove and Reliquary Tower out, the
   plate wears **two bone sigils**: a mountain with "+1" in its corner ("One more land each turn
   / You may play an extra land on each of your turns. / From Dryad of the Ilysian Grove, while
   it stays.") and a hand of cards ("No maximum hand size / You have no maximum hand size. / From
   Reliquary Tower, while it stays."). Several extra lands read "Two more lands each turn" with
   "+2"; any number reads "Any number of lands each turn" with "∞". These three new plate sigils
   stand left of the shield, lock and heart (spec 0185), all in one row.
6. **A skipped step.** With Eon Hub out, the turn bar's **Upkeep is greyed and struck through
   with a "Skipped" tag** in its row, each turn it is skipped. Pointing at it: "Upkeep skipped /
   From Eon Hub: players skip their upkeep steps." beside the turn bar.

Every note is the standard sigil note; the tray key (spec 0185) lists the new plate sigils with
their card and how long.

## Scope

Worker: what the game holds, read from Forge's own state, never guessed, no Forge patch.
Page: two card sigils, one close-up section, three plate sigils, the turn bar's skipped step,
their catalog entries. No server change (the snapshot keys pass through).

## Rules and boundaries

- **Read from the game**: `Card#getMustBlockCards` and the MustBlock static (must block);
  `Card#getPerpetual` (perpetual, every kind Forge records); the text-change word maps
  (`getChangedTextColorWords` / `TypeWords`), only words the card's text says; `Player#getSpeed`,
  `getMaxLandPlays` / `getMaxLandPlaysInfinite`, `isUnlimitedHandSize` and the static effects that
  set them; the BeginPhase replacement the game chooses (a skipped step), taken back if that step
  begins after all. The card that did it is named only when an effect with that kind of change
  was seen resolving (or the static's card is face up in a public zone) -- never guessed.
- **Hidden information**: must block is public (sent for a face-down creature too); perpetual
  and a changed text only for a card the viewer may identify (`check-hidden-information.py`
  holds both); the attackers are ids of battlefield cards.
- **Standard 6**: sigils at least 20 px, rims by group (violet for can't / must, bone for what
  a card or player is), never gold or theirs (`ci/check-sigils.mjs`, AGENTS UI-014); no word
  across a card; the tap mark of spec 0211 is never covered (the new card sigils stand in the
  left column with the rest); the plate's corner number stays inside the row's gap and above the
  plate's edge, never on the life shield.
- **Perpetual on cards off the battlefield** (hand, graveyard) is sent with the card but not
  marked there: those cards have no sigil column (STUB-005's limit, unchanged).
- **Hunt Down's two targets**: Forge asks first for "target creature to attack" and then for
  "target creature to block", so the second target picked is the one that must block. The mark
  follows the game's own record of the choice.
- **Register mapping**: Decision 87 labels Must block BG-148 and Perpetual BG-159; the register
  has them the other way (BG-148 = EF-PERPETUAL, BG-159 = EF-MUST-BLOCK). The evidence records
  use the register's codes.

## Acceptance tests

- `forge-worker/.../Lasting0213Test.java` (real Forge games): must block from a real Hunt Down
  resolve, public on a face-down card, cleared at cleanup, its source never guessed, Spirespine's
  "each combat"; perpetual from a real Davriel's Withering, known cards only; Mind Bend's words
  with card and how long, never guessed, none for a word the card does not say; speed; extra land
  and no maximum hand size with their cards; a skipped step recorded and taken back; the bytes.
- `frontend/src/battlefield/fixes0213.test.tsx` F-0213-A..G: the wire kept to its shapes; each
  mark's group, rim, emblem and words; the close-up's Changed line; the plate order, notes and
  corner numbers; the struck step and its note; no mark over another.
- `scripts/check-hidden-information.py --self-test`: must block public, perpetual and changed
  known-only.
- Lab: `scripts/phase12/recipes/groups-3.json` EF-SPEED (CI's groups-3), witness `state:speed`.
- Real games (local, stack E): `scripts/phase12/recipes/groups-0213.json` with
  `frontend/e2e/groups-steps-0213.ts` (point at each mark, open the close-up), deck
  `protocol/fixtures/groups-0213`; shots in `local/notes/phase-12/shots/0213/` and, for the
  evidence records, `local/notes/phase-12/shots/gate-9-groups/0213/`.
