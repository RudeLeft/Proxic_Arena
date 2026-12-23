# 0182 — Phase 12 Standard 6, step (b): given abilities, the size on the card, counters

**Status:** **Approved by the owner 2026-12-11 (by prompt)**, Phase 12 Gate 7, Decisions 49-52
(`docs/history/phases/phase-12/PHASE_12_DECISIONS.md`: "Approve Gate 7", build Standards 4-6 and ship them in one
release), Decision 50 D3 (given abilities) and D4 (power and toughness). The approved standard is
`docs/standards/PHASE_12_APPROVED_STANDARDS.md` Standard 6 (items 4, 5 and 10, and item 11's safety
rules); the research is `docs/history/phases/phase-12/standards/GATE_7_CARD_INFO_PROPOSAL.md` (D3, D4, E1-E3, F).
Where a Decision differs from the proposal, the Decision wins. This is step (b) of the split in
spec 0178.
**Built:** on branch `p12-given` (from main 959b85d2); not pushed, not released. *(2026-12-17, a documentation check: released in 1.97.0.)*
*(2026-12-21, a documentation check: the "+N" that a fourth counter kind and on folded into is now a "…" mark whose note, "Also on this card", names each (spec 0257, Decision 124, `CardBadges.tsx`; built after 1.116.0).)*
**Follows:** spec 0178 (sigils on cards), 0076 (counters as pictures; its fourth-counter rule is
kept as it is), 0078 (the number in the bottom bar: its green and red at rest are replaced here),
0085 (given-ability marks), PROTO-002 (new data only on change, measured).

## What the player sees (plain English)

- **A given ability wears a small plain "+" in its sigil's corner.** Rancor on Pat's Grizzly
  Bears: the Bears' trample sigil has a "+". A printed trample has none.
- **Point at it and its note says where it came from:** "Trample. From Rancor, while attached."
  On a Goblin beside Goblin King: "Mountainwalk. From Goblin King." When the game names no card
  (a Giant Growth that resolved, an effect with no card behind it): "Given by an effect." The
  page never guesses a source.
- **Pointing also lights the card that gives it**, with a bone ring (never gold: gold means "you
  can choose"): Rancor's tab on the Bears' edge lights; for Goblin King, which is not attached,
  Goblin King itself lights.
- **Point at a tab and everything it gives lights:** Rancor's tab lights the Bears' trample and
  their number; Bonesplitter's tab lights the number (it gives +2/+0, no ability).
- **The number on a card is only its size now** (Decision 50 D4). It is no longer green when
  bigger than printed or red when smaller. **Damage takes the toughness down, in orange:** Ajani's
  Pridemate at 7/7 with 2 damage reads "7/5", the 5 orange. Pointing at it says "7/7 with 2
  damage". At cleanup the damage goes and it reads 7/7 again, plain. Printed numbers and the
  breakdown belong to the close-up (step c).
- **A counter kind with no picture says its word:** a quest counter's badge reads "quest 4", not
  "QU 4". The kinds with pictures (+1/+1, -1/-1, charge, shield, stun, oil, lore, time) keep them.
- **A battle's defense is its bottom bar's number,** as a planeswalker's loyalty is, not a badge.
- **A keyword counter shows once:** a creature with a flying counter shows one flying sigil, with a
  small round in its corner (the counter) and the note "From a flying counter."; no flying-counter
  badge as well.

## Calls made in this step

- **Where the source comes from (the worker).** Forge records, for every keyword a static ability
  adds, the ability that added it (`KeywordInterface.getStatic`), and for every power and toughness
  boost, the ability's id (`Card.getPTBoostTable`, layer 7c). The worker reads both and sends, on
  each permanent on the battlefield, `givenBy`: one entry per other card that gives it something,
  with that card's id and name, `attached` when it is the Aura or Equipment on this card, the
  keywords it gives (Forge's titles, as `gained`) and the power and toughness it adds. A pump that
  resolved (static id 0) names no card; neither do the card's own abilities nor its keyword
  counters (its own static). Nothing is guessed (Standard 6 item 11).
- **A static ability's host can be a copy Forge kept from an earlier zone** (found in the Lab: Goblin
  King's static held a copy with no zone). The worker looks the card up again by its id, so the
  source is the card as it is now.
- **Hidden cards stay hidden** (E1-E3, HID rules): a source in a hand or a library is left out
  entirely (the page then says "Given by an effect."); a face-down source keeps its id (its back
  is on the board) but no name ("From a face-down card.").
- **Measured (PROTO-002, Phase 11):** about 60-75 bytes a source (compact JSON: Rancor's entry 74,
  Goblin King's 79). It is a card field, so the per-card update (P11-D4) sends it only when it
  changes: over the Lab's whole game (220 boards) it changed six times, 702 bytes in all, against
  about 3.7 KB for one whole board. The proposal's estimate was 50-70 bytes an entry.
- **The "+" corner is for `gained` keywords** (not printed); a keyword counter's keyword gets the
  counter's round instead, and its counter is not drawn as a badge too. A keyword counter whose
  keyword has no sigil of its own (decayed, exalted: "more abilities") keeps its badge.
- **Which keyword counters:** rule 122.1b's list as Forge has it (flying, first strike, double
  strike, deathtouch, decayed, exalted, haste, hexproof, indestructible, lifelink, menace, reach,
  shadow, trample, vigilance, and hexproof / trample "from" kinds).
- **Orange is the toughness damage took down** (`--c-attack`, the colour 0078 already used for it).
  Nothing else on the number is coloured at rest; a change still plays in its own colour (0078's
  pops, floats and glows are kept).
- **A rare kind's word** is the first word of its name as players say it ("quest", "experience",
  "+2/+2"), on a pill as wide as the word. Spec 0076's fourth-counter rule stays (a fourth kind
  and on fold into the "+N").
- **Lighting is a `data-lit` mark** on the lit element, set while pointed at and cleared on leaving
  (and if the sigil goes while pointed at). A touch has no pointing, as in spec 0178.

## How it is built

- **Worker** (`forge-worker/.../game/`): `Marks.givenBy(card)` (with `Marks.shownAs`, the public-zone
  rule, and `Marks.givenJson`, both pure); `ViewerSnapshot` sends `givenBy` beside `gained` in the
  in-play branch. `protocol/README.md` and `docs/architecture/MATCH_PROTOCOL.md` list it.
- **Page** (`frontend/src/`):
  - `match.ts`: the `GivenBy` type and `asGivenBy` (card ids only); `fromSnapshot.ts` and `layout.ts`
    pass it on (and a pile compares it).
  - `battlefield/marks.tsx`: `givenLine`, `counterLine`, `keywordCounter`; each keyword sigil knows
    whether it is given and by which cards, or a keyword counter's.
  - `battlefield/SigilParts.tsx`: the "+" corner and the counter round (`data-given`,
    `data-given-by`, `data-kw-counter`), the note's where-from line, `lightSources` and
    `lightGiven`.
  - `battlefield/CardBadges.tsx`: a rare kind's word (`counterWord`), defense out of the badges, a
    keyword counter its sigil shows not drawn twice.
  - `battlefield/SizeFigure.tsx`: the owner's rule (current size, damage in orange, no "printed" in
    its note); `sizeTicks.ts`: a battle's defense is the bar's number.
  - `Board.tsx` (tight): `figure()` reads defense; the number gets the cards that add to it; a tab's
    pointing lights what it gives.
  - `battlefield.css`: the corner, the counter round, the bone ring, the word pill, the orange.
- **Lab:** `scripts/check-marks.py` scenario `given` (already in CI's Lab list as `marks`).

## Checks

- **F-0182-A** (where it came from): the note's line names the card the game named, "while
  attached" for an Aura or Equipment, "Given by an effect." when none. `fixes0182.test.tsx`.
- **F-0182-B** (the "+" corner): on given sigils only; a keyword counter's sigil wears the counter
  round instead. `fixes0182.test.tsx`.
- **F-0182-C** (pointing lights the source): Rancor's trample lights Rancor's tab, not a card;
  Goblin King's mountainwalk lights Goblin King; leaving puts it out; "given by an effect" lights
  nothing. `fixes0182.test.tsx`.
- **F-0182-D** (a tab lights what it gives): Rancor's tab lights the trample and the number;
  Bonesplitter's only the number. `fixes0182.test.tsx`.
- **F-0182-E** (the size): a 7/7 with 2 damage reads 7/5, the 5 orange, "7/7 with 2 damage"; with
  the damage gone, 7/7 and nothing coloured, bigger than printed not green. `fixes0182.test.tsx`;
  `fixes0078.test.tsx` updated (green and red at rest replaced by D4).
- **F-0182-F** (a rare kind's word): "quest", "experience", "+2/+2"; pictured kinds keep pictures.
  `fixes0182.test.tsx`; `fixes0076.test.tsx` F-0076-A updated (its word, not two letters).
- **F-0182-G** (a keyword counter once). `fixes0182.test.tsx`.
- **F-0182-H** (a battle's defense in its bar, not a badge). `fixes0182.test.tsx`.
- **F-0182-I** (`givenBy` as the page reads it: card ids only). `fixes0182.test.tsx`.
- **F-0182-W** (the worker): a source is named only from a public zone, a face-down one without a
  name, a hand or a library not at all; entries leave out empty parts, in order
  (`MarksTest.aGivingCardIsNamedOnlyFromAPublicZoneAndAFaceDownOneNever`,
  `MarksTest.givenEntriesLeaveOutEmptyPartsAndKeepTheirOrder`).
- **F-0182-L** (the Lab, real cards): `check-marks.py given` -- Grizzly Bears enchanted with Rancor
  and equipped with Bonesplitter, and Raging Goblin beside Goblin King: the Bears name Rancor
  (attached, trample, +2/+0) and Bonesplitter (attached, +2/+0), the Goblin names Goblin King
  (mountainwalk, +1/+1), on both seats' boards; Goblin King names no source on itself.
- **Mutation check** (each made by hand and put back, all caught): the tab skipped for the card
  (F-0182-C); "while attached" dropped (F-0182-A); damage not orange (F-0182-E); a keyword counter
  drawn as a badge too (F-0182-G); defense not in the bar (F-0182-H); the "+" on printed keywords
  (F-0182-B); a tab lighting nothing (F-0182-D); the worker naming a source in a hand (MarksTest).
- **Real page** (stack B, 2026-12-11, passed twice, 1.5 min each): `e2e/match-given.spec.ts` -- a real game on the real server, the board
  said to both pages with the guest's own cards on the table and `givenBy` in the shape the worker
  sent in the Lab: the "+" corner; real mouse moves light Rancor's tab from the Bears' trample, the
  Bears' number from Bonesplitter's tab, the trample and the number from Rancor's tab, and Goblin
  King itself from the Goblin's mountainwalk; the Pridemate's "7/5" with the 5 orange, then 7/7 at
  cleanup; "quest" on its badge; the battle's 5 in its bar; the flying counter once. Pictures:
  `local/notes/phase-12/shots/0182/`. The first run's pictures showed two things fixed before the
  second: the font's "+" was 4 px wide at play size (now two drawn bars), and a lit number's bone
  colour barely showed on the bar (it now wears the same ring as a lit sigil or tab).
