# 0187 — Phase 12 Standard 6, step (c): the close-up, reworked

**Status:** **Approved by the owner 2026-12-11 (by prompt)**, Phase 12 Gate 7, Decisions 49-52
(`docs/history/phases/phase-12/PHASE_12_DECISIONS.md`: "Approve Gate 7", build Standards 4-6 and ship them in one
release), Decision 50 D5 (the close-up, one item per line) and Decision 49 D7 (the mark key in the
close-up) and D8 (the owner and Turn over in the close-up). The approved standard is
`docs/standards/PHASE_12_APPROVED_STANDARDS.md` Standard 6 (item 6, item 10's close-up fixes and
item 11's safety rules); the research is `docs/history/phases/phase-12/standards/GATE_7_CARD_INFO_PROPOSAL.md`
(D3, D5, E1-E3, P-04, P-05, P-07). Where a Decision differs from the proposal, the Decision wins.
This is step (c) of the split in spec 0178.
**Built:** on branch `p12-closeup` (from main c5bff19e); not pushed, not released. *(2026-12-17, a documentation check: released in 1.97.0.)*
**Follows:** spec 0182 (`givenBy`, the size on the card), 0045 (where counters came from), 0058
(the mutated creature's cards, the cost now), 0111 (the soulbond pair), Phase 9 W-19 (the first
close-up facts), PROTO-002 (new data only on change, measured).

## What the player sees (plain English)

Right-click a card (or Look closer) and the close-up shows the card large and, beside it, one page
of fixed sections, **one item per line**, each section only when it has something to say:

- **Power and toughness** (it was "Now", Decision 50 D5): a small table. Pat's Grizzly Bears with
  Bonesplitter and Rancor, paired with Wolfir Silverheart: "Printed 2/2", "Bonesplitter +2/+0",
  "Rancor +2/+0", "Paired with Wolfir Silverheart +4/+4", "Total 10/6". Ajani's Pridemate with two
  +1/+1 counters, Giant Growth and 2 damage from Shock: "Printed 2/2", "Two +1/+1 counters +2/+2",
  "Giant Growth, until end of turn +3/+3", "Total 7/7", then **"Damage (removed at cleanup) −2" in
  orange** on its own line and "Toughness left 5". Under Humility a Serra Angel reads "Set by
  Humility 1/1" in place of Printed. A part the game names no source for is "Other effects", so the
  table always adds up and nothing is guessed.
- **Printed abilities**: the keywords it has that were not given, one per line ("It has lost all
  its abilities" under Humility).
- **Given abilities**, with the source and how long: "Trample from Rancor, while attached";
  "Protection from creatures from Seasoned Dungeoneer's trigger, until end of turn"; "Flying from
  a flying counter"; "from an effect" when the game names nothing.
- **Counters**, one per line, with where the last came from in a sentence (item 10, P-04): "Two
  +1/+1 counters, the last from Ajani's Pridemate's trigger, when Pat gained 1 life (Soul
  Warden)"; "a +1/+1 counter, the last from Agitator Ant's trigger, at Pat's end step". A
  planeswalker's own loyalty says no source; a counter from its own ability says "its own ability".
- **Attached**: each Aura and Equipment on its own line with a small picture and what it gives
  ("Rancor +2/+0 and trample", "Bonesplitter +2/+0"); on the Aura's own close-up, "Attached to
  Grizzly Bears".
- **Paired**: the partner on its own line with its picture and what it gives ("Paired with Wolfir
  Silverheart +4/+4 while paired").
- **Sigils on this card** (Decision 49 D7, the mark key): every sigil the board draws on it, in the
  column's order, then haste and attacking / blocking / tapped, each with its picture and one line
  of words (and, for a given one, where it came from).
- **Owner** (D8): "Yours", "Pat's", or "Owned by Pat, controlled by you".
- **Turn over** (D8): a two-faced card has a Turn over button at the foot; it shows the other
  face's picture and its name in the title (only when the deck brought that face's picture). The sections still describe the face that is up: the game sends nothing about the other face.
- **Protection from a card type reads in the plural** (item 10, P-05): "Protection from creatures",
  not "Protection from creature".

The separate struck-through "printed" number, the comma line of keywords, the "Whose / Attached / On /
Paired with" rows and the Tapped / Attacking / Blocking / Ring-bearer / Sector / Sprocket chips are
gone: each is now a section line or a sigil line. "New this turn: can't attack yet" and "Token"
stay as chips; "Exiled by" and "You may play it from exile" stay as rows.

## Calls made in this step

1. **The breakdown is Forge's own numbers, sent by the worker** (`pt` on each battlefield creature,
   `Marks.pt`): what its counters add (`Card#getPowerBonusFromCounters`), what its own static
   abilities add, a value an effect set (layer 7a/7b tables, Forge's order, the latest wins) and who
   set it, switched, and each resolved change (static id 0) with who made it and how long. Boosts
   from other cards are spec 0182's `givenBy`. The page adds nothing it was not sent; the
   remainder line "Other effects" is the total minus the named lines (a lord in a hand, which
   `givenBy` may not name, lands there).
2. **Who made a resolved change is recorded as it happens, never inferred** (`Causes.noteMade`):
   Forge fires `GameEventCardStatsChanged` as PumpEffect, ProtectEffect, AnimateEffect and the rest
   apply; a change first seen while a spell or ability resolves is that ability's ("Giant Growth",
   "Seasoned Dungeoneer's trigger", "Mutavault's ability", "a copy of Giant Growth"); one seen outside
   a resolution, or stamped before the last board was read (`boardRead` raises a floor), is unknown
   and stays unknown. A face-down maker is not named. Records of changes Forge has ended are dropped
   at each board.
3. **How long a resolved change lasts is that ability's own `Duration`** (Forge's
   `addUntilCommand`): none is "until end of turn"; "until end of combat", "until Pat's next turn",
   "until the end of Pat's next turn", "for as long as Mirror Entity stays on the battlefield". When
   a spell's parts that make such changes have different durations (which part made which change is
   not recorded by Forge), nothing is said. Other kinds (Permanent, Perpetual, an upkeep, a step)
   are left out (`Marks.untilWords`).
4. **A static's duration is said only where it is always true:** "while attached" (an Aura or
   Equipment's static) and "while paired" (soulbond). A lord's ("while Goblin King stays") is not
   said: its static can carry other conditions Forge does not expose plainly.
5. **Turn over needs the other face's picture**: the server adds `backArt` to a known card with
   exactly two faces (not a Room) when its owner's deck brought that face's picture -- a back by its
   face name, a front as any card -- and authorises it for that viewer only (`MatchArt.backOf`). No
   picture, no button: the page never shows the front for the back.
6. **The section names follow Decision 51**: "Sigils on this card" (sigils are the square pictures),
   counters stay "Counters".

## What the game does not know, so the close-up does not say

- **The source of damage.** Forge's card keeps the damage total, not who dealt it; the line reads
  "Damage (removed at cleanup)", not the canvas's "Damage from Shock".
- **The control change's source and duration** (canvas v3's "From Act of Treason, until end of
  turn"): the snapshot carries owner and controller only; the owner line says those two. The
  borrowed-card state sigil is a separate step of Standard 6.
- **Which part of a multi-part spell made which change**, when the parts' durations differ (call 3).
- **A change made outside a resolution** (a mana ability, a cost, a replacement): "An effect".

## Data (PROTO-002: only on change, measured)

`pt` is a card field, so the per-card update (P11-D4) sends it only when it changes, and only on a
creature that has a part beyond its printed size. Measured from the Lab's real game: Giant Growth's
`"pt":{"pumps":[{"power":3,"toughness":3,"from":"Giant Growth","until":"until end of turn"}]}` is 93
bytes; Humility's set line 57; two +1/+1 counters 24. `backArt` is 77 bytes on a two-faced card
whose deck brought the other face's picture. No new message, no new frame.

## Tests

| ID | What | Where |
|---|---|---|
| F-0187-A | Power and toughness: printed, one line per source, a total; damage orange with the toughness left | `frontend/src/battlefield/fixes0187.test.tsx`, `frontend/e2e/match-closeup.spec.ts` |
| F-0187-B | "Other effects" makes the table add up; Set by replaces Printed; its own ability; switched | `fixes0187.test.tsx` |
| F-0187-C | Given abilities with source and how long; a keyword counter's; "from an effect" | `fixes0187.test.tsx`, e2e |
| F-0187-D | Counter-source sentences (P-04) | `fixes0187.test.tsx`, `SeeingWhatHappened.test.ts`, e2e |
| F-0187-E | Each attached card and the pair on its own line, with picture and what it gives | `fixes0187.test.tsx`, e2e |
| F-0187-F | The mark key and the owner | `fixes0187.test.tsx`, e2e |
| F-0187-G | Protection from a card type in the plural (P-05) | `fixes0187.test.tsx` |
| F-0187-H | The drawn close-up: sections in order, Turn over only with the other face's picture, nothing for a hidden card | `fixes0187.test.tsx`, e2e |
| F-0187-I | `pt` parsed as sent | `fixes0187.test.tsx` |
| F-0187-J | The worker's `pt` on real cards: Giant Growth +3/+3 "from Giant Growth", "until end of turn", gone after the turn, both seats; Humility's set 1/1 "from Humility" | `scripts/check-marks.py` scenarios `closeup` and `humility` |
| F-0187-K | Durations in words; left out when not plain | `forge-worker/.../MarksTest.java` |
| F-0187-L | The server's `backArt`: either way up, authorised for its viewer only, none without the face's picture, none for one face or a Room | `server/src/test/kotlin/net/barnflix/proxic/match/board/MatchArtBackTest.kt` |

Mutations (each caught by `fixes0187.test.tsx`): the "Other effects" line removed; the damage lines
never drawn; "while attached" dropped; the "at ... end step" sentence; Turn over shown without
`backArt`; Printed shown under a set value.
