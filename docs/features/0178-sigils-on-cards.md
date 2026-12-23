# 0178 — Phase 12 Standard 6, step 1: sigils on cards

**Status:** **Approved by the owner 2026-12-11 (by prompt)**, Phase 12 Gate 7, Canvas 12, 12 v2 and
12 v3 and the sigil sheet (`local/notes/phase-12/canvases/sigil-catalog.html`, style a), Decisions
49, 50, 51 and 52 (`docs/history/phases/phase-12/PHASE_12_DECISIONS.md`: "Approve Gate 7", build Standards 4-6 and
ship them in one release). The approved standard is `docs/standards/PHASE_12_APPROVED_STANDARDS.md`
Standard 6 (items 1, 2, 3 and 8, and item 11's safety rules); the research is
`docs/history/phases/phase-12/standards/GATE_7_CARD_INFO_PROPOSAL.md`. Where a Decision differs from the
proposal, the Decision wins.
**Built:** on branch `p12-sigils` (from main 43fd425b); not pushed, not released. *(2026-12-17, a documentation check: released in 1.97.0.)*
**Follows:** spec 0076 (counters as pictures), 0080 (phased, shields, indestructible), 0082
(prepared), 0085 (protection and given-ability marks, their rise and shrink), 0101 item 3 (printed
combat marks in combat), 0111 (the soulbond link), 0175 (the gold gem), 0170-0173 (Standards 1-4,
which still bind).

## What the player sees (plain English)

- **Every card wears small pictures, called sigils, for what it can do and what is happening to
  it**, low on its left side. Each is a dark rounded square with one light outline picture: wings
  for flying, a skull for deathtouch, a shield with a crossed circle for hexproof, a chain link for
  a soulbond pair, and so on, one picture family for all of them.
- **The rim tells the kind at a glance**, never gold (gold means "you can choose"): ice for "can't
  be harmed or targeted" (hexproof, protection, ward, indestructible, regeneration, prevention,
  phased out), orange for combat and evasion (flying, menace, landwalk, first strike, deathtouch,
  trample, lifelink...), crimson for "can't / must" and things lost (decayed, lost all abilities),
  bone for the rest (vigilance, reach, defender, haste, the Ring-bearer, a copy, a prepared spell,
  a sector, a sprocket, "more abilities").
- **Printed or given, it shows all the time.** Pat's Vampire Nighthawk shows its flying, deathtouch
  and lifelink while you choose attackers, not only in combat. A Serra Angel under Humility loses
  its sigils; Rancor's trample appears on the creature it enchants.
- **Always in the same order, bottom up:** counters, then can't be harmed or targeted, then can't /
  must, then combat (evasion first), then what it is, then "more abilities".
- **Abilities that matter at one moment** (prowess, exalted, bushido, echo and the rest of the 37)
  share one "more abilities" sigil with their number on it.
- **Haste shows only on the turn it matters,** where the zZz would be: a creature cast this turn
  with haste wears the bolt sigil there instead of the zZz. Next turn it is gone.
- **One left column, never two** (the catalog's Akroma example). It fills up from the bottom bar to
  the name bar, stepping over the zZz (or haste), and over the middle strip only where the strip
  really reaches the column, as far as fits at the card's size. **Counters never fold:** they are
  not sigils, and always stand at the column's foot. **Too many sigils to fit fold into a "+N"** at
  the top of that same column: "more abilities" folds first, then what it is, then combat, then
  can't / must; can't be harmed or targeted folds last.
- **An attacking, tapped Vampire Nighthawk shows flying, deathtouch and lifelink** (Decision 49
  D1), on a Normal card and on a Compact one: the strip's two sigils move right just far enough to
  clear the column.
- **Point at any sigil** (or counter, or the "+N") and a small note opens beside it, in the game's
  window style: the picture, its name and one line ("Deathtouch. Any damage it deals to a creature
  destroys it."). The "+N" note lists what folded. The note never takes a click.
- **Sigils grow with the card** and are never smaller than 20 px: 23 px on a Normal card at
  1920x1080, 20 px on a Compact one.
- **No word is written across a card any more.** ATTACKING is an orange sword sigil, BLOCKING a blue
  shield, TAPPED a grey turned arrow (the card still leans and darkens), side by side in the
  middle of the card when two apply. TARGET (a spell's pick with no number) and a window's CHOSEN
  are the gold gem with a tick. A sector's word is a sigil with its Greek letter (α β γ), a
  sprocket's a gear with its number.

*(2026-12-21, a documentation check: three of these looks have changed since. The "something you
lose" rim is dark violet, not crimson (spec 0192); every sigil is a metal tile whose frame light
gives the group, with no ring (spec 0193); and the folded sigils are a "…" mark whose note, "Also on
this card", names each, not a "+N" (spec 0257). The groups, order and fold order stand.)*

## The whole Standard, split into steps

Standard 6 is built in five steps, each its own spec from 0178 up, all shipped in one release with
Standards 4 and 5 (Decision 52):

| Step | Spec | What |
|---|---|---|
| (a) | **0178 (this)** | Sigils on cards: the picture family, rims, sizes, left column and its order, "+N", pointing notes, the middle strip for attacking / blocking / tapped, no words across cards. Haste on the turn it matters (one new worker field). |
| (b) | 0182 | Given abilities: the plain "+" corner, pointing lights the attachment tab or the source card, a tab lights what it gives; power and toughness by the owner's rule (current size only, damage as the toughness taken down in orange, "7/5", reset at cleanup); counters' rare kinds as a word; a battle's defense in its bottom bar; one keyword counter shows once. Worker: the source of each given ability (never guessed). |
| (c) | 0187 | The close-up rework (Standard 6 item 6): "Power and toughness" with one line per source, printed and given abilities, counters with where they came from, attachments and the pairing each on its own line, the sigil key (D7), the owner, Turn over. |
| (d) | 0185 | Player sigils and the tray key (item 7): the ice shield, the lock, the crown; plate notes; the tray list with source and how long; "life can't change" stays on the plate. |
| (e) | 0186 | The states the game does not send yet (worker work, each sent only on change and measured, PROTO-002, HID rules): can't attack / can't block / must attack / must be blocked, goaded (naming the creature it must attack), detained, doesn't untap, exerted, borrowed (D8c, with its owner and how long), monstrous, renowned, suspected, saddled, Class level, a chosen colour / type, leaves at end of turn, a face-down ward; the blue block clasp (D8b, replacing the numbered shields). Their pictures are already in `sigils.tsx`. |

## Calls made in this step

- **Haste needs one worker field.** The game's "sick" is false for a hasty creature, so the page
  cannot tell "cast this turn with haste" from "here since last turn". The worker now sends
  `hasty: true` on a creature on the battlefield only on the turn haste matters (Forge's raw
  first-turn flag, `CardView.isFirstTurnControlled`, and not sick; never off the battlefield,
  where Forge's view still says "first turn"). It is public (haste and the turn it came in are
  both public). About 13 bytes on one card for one turn; a card field, so the per-card update
  (P11-D4) sends it only when it changes. Everything else in this step is read from data the
  worker already sends.
- **Flying is a sigil too** (the gate's own example: Vampire Nighthawk shows three), as well as the
  hover it already has.
- **Indestructible keeps its own field** (spec 0080), not its keyword, so it never shows twice.
- **An unknown landwalk** (nonbasic, snow swamp, desert) wears the land-with-arrow picture; its note
  names the land.
- **Prevention** keeps its ticking count inside the shield sigil (spec 0101 row 7); ward shows its
  mana cost as a small number on its sigil (any other ward cost is in its note).
- **The prepared spell** keeps its art in its sigil (spec 0082); with no art, an outline sprout.
- **Spec 0085's rise and shrink** stays: a sigil that arrives rises off the card and settles; one
  that ends shrinks away. Spec 0101's combat-only pop is gone (they show all the time).
- **The soulbond glow** on pointing is white, not gold.
- **How much one column holds** (sigils 0.17 of the card, counters 0.15, the 0.018 gap, between
  the bottom bar and the name bar): three sigils, or a counter, a sigil and the "+N" (a counter,
  two sigils and a "+N" miss by 0.004 of the card, so the second sigil folds; the counter never
  does). The middle strip takes no room from a sigil-wide piece when it clears the column
  (`stripPlace`): one strip sigil, centred, always does; two (attacking and tapped) are moved right
  just far enough, which fits on a Normal card (0.17) and a Compact one at 102 px (0.196); on a card
  under about 99 px (its 20 px sigils past 0.202 of it), the two no longer fit beside the column,
  and the column steps over the strip. A counter's badge is wider than a sigil and always steps over the
  strip. Beside the zZz (a creature that came in this turn) the column stops under it. A counter
  folds only when not even the counters and the "+N" fit (a pile under its x N); spec 0076's fourth
  kind of counter and on still go in the "+N". (Built first as two columns; the coordinator's review
  on 2026-12-11 held it to one column, counters never folding, the strip stepped over only where it
  overlaps.)
- **The zZz's box rose by 0.005 of the card** (top 0.145, was 0.15) so a Normal card's middle-strip
  sigils clear it.
- **UI-008 does not conflict:** its gate (`avatarSizes.test.ts`) covers player pictures and deck
  icons only; sigils follow the card's size with their own 20 px floor (F-0178-D). No rule changed.

## Later (not in this step)

Steps (b)-(e) above. Also: the pointing note on a touch screen (a touch has no pointing; the
close-up will carry the key in step c).

## How it is built

- **Worker** (`forge-worker/.../game/`): `Marks.hasteMatters(inPlay, firstTurnControlled, sick)`;
  `ViewerSnapshot` sends `hasty` in the creature block (face-up only; the face-down branch sends no
  keywords). `protocol/README.md` and `MATCH_PROTOCOL.md` list it.
- **Page** (`frontend/src/`):
  - `battlefield/sigils.tsx` (new): every sigil's picture (the sheet's, on a 24 box, in
    `currentColor`), group, rim, name and meaning; the column order; the 37 summary kinds; the rim
    colours.
  - `battlefield/marks.tsx`: which sigils a card wears (`cardMarks`: keyword sigils, lost, paired,
    given "can't be blocked", "more abilities"; `columnSigils`: those and the state-field sigils;
    `stripSigils`: the middle strip).
  - `battlefield/SigilParts.tsx` (new): the sigil square, its size (`sigilH`), the pointing note
    (a portal into the pop-out layer, Standard 1), the middle strip and the haste sigil.
  - `battlefield/CardBadges.tsx`: the left column in the fixed order, the fold (`FOLD_RANK`,
    `fitColumn`) and the "+N", pointing notes in place of the one tooltip.
  - `Board.tsx`: the card's drawn height in its key; the strip in place of the word tags; the gem
    with a tick in place of "Target"; haste in the zZz's place; the sector and sprocket words gone.
    `GameScreen.tsx`: a window's "Chosen" word is the gem with a tick. `PickGem.tsx`: the tick.
  - `colours.ts`: `bone`, `sigil`, `sigilInk`, `sigilMore`, `sigilMoreEdge`.
  - `match.ts`, `fromSnapshot.ts`, `layout.ts`: `hasty` (and in the pile compare list).
  - e2e: `match-sigils.spec.ts` (new); `battlefield.spec.ts`, `match-outcomes.spec.ts` (the
    Knight's first strike now stays after combat), `match-ring.spec.ts`, `match-soulbond.spec.ts`
    and `match-what-happened.spec.ts` read each sigil's note in place of the one tooltip.

## Checks

- **F-0178-A** (one picture family, rims by group, never gold): every sigil draws its picture on
  the 24 box in its ink; the rims are the four group colours plus the strip's blue and grey; no rim
  is a gold. `fixes0178.test.tsx`, `look.test.ts`.
- **F-0178-B** (from what the game sent): the 31 glance kinds map to their sigils, haste and the
  summary kinds do not; the summary kinds are one "more abilities" with its number; an unknown
  landwalk names its land; no keywords, no ability sigils. `fixes0178.test.tsx`,
  `fixes0085.test.tsx`, `fixes0101.test.tsx`.
- **F-0178-C** (the fixed order): groups bottom up, evasion first in combat, counters lowest.
  `fixes0178.test.tsx`.
- **F-0178-D** (size): 0.17 of the card, 23 px on Normal, never under 20 px; the CSS sizes the
  square by `--sigil-h`. `fixes0178.test.tsx`, `fixes0076.test.tsx`.
- **F-0178-E** (one column and the fold): one `.bf-badge-col` on every card; the counter at the
  foot and never folded; the fold order, the "+N" at the top, can't be harmed or targeted kept;
  the attacking, tapped Nighthawk at 137 px and 102 px shows its three sigils and no "+N", with the
  strip where `stripPlace` puts it.
  `fixes0178.test.tsx`, `fixes0085.test.tsx`, `fixes0076.test.tsx`.
- **F-0178-F** (the middle strip, no words): attacking and tapped side by side, blocking blue; no
  `.bf-state` or `.bf-zone` word on any card. `fixes0178.test.tsx`, `Board.test.tsx`,
  `wording0113b.test.tsx`.
- **F-0178-G** (haste): the haste sigil in the zZz's place only with `hasty`; the worker sends it
  only on the battlefield on the first turn and not when sick
  (`MarksTest.hasteMattersOnlyOnTheTurnItCameUnderControlOnTheBattlefield`). `fixes0178.test.tsx`.
- **F-0178-H** (pointing notes): the note in the pop-out layer with picture, name and line; on the
  sigil's right, or its left near the screen's right edge; none for a touch; "+N" lists what
  folded. `fixes0178.test.tsx`, `fixes0085.test.tsx`.
- **F-0178-I** (chosen with no number): the gem with a tick. `fixes0178.test.tsx`.
- **F-0178-J** (sector and sprocket): column sigils with the Greek letter and the number.
  `fixes0178.test.tsx`.
- **Mutation check** (each made by hand and put back, all caught): protection folding first
  (F-0178-E, F-0085-D); no 20 px floor (F-0178-D); tapped dropped beside attacking (F-0178-F,
  F-0076-D); haste ignoring the worker's flag (F-0178-G); the bone rim gold (F-0178-A); haste put
  in the column (F-0178-B, G); the worker's `hasteMatters` ignoring "on the battlefield"
  (`MarksTest`). After the one-column change: a second column allowed (`BADGE_COLUMNS = 2`, 6 tests
  fail: F-0178-E, F-0076-D, F-0080-F, F-0085-D x3); the column bound off by one (6 fail); counters
  drawn above the sigils (F-0178-C, F-0178-E). After the counters and strip rulings: counters
  folding before can't / must (3 fail); the strip stepped over everywhere (5 fail); the strip never
  moved (2 fail); a counter's badge taken as sigil-wide (1 fails, F-0076-D).
- **Worker and Lab**: the worker's 350 tests pass; every scenario in CI's Mechanics Lab list (82)
  passed locally on this branch's worker.
- **Real page** (stack B, 2026-12-11, passed; run again after each of the coordinator's rulings,
  last passed in 2.7 min): `e2e/match-sigils.spec.ts` -- a real game on the real server, the board
  said to both pages with the guest's own cards on the table (as spec 0175's check): no
  `.bf-state` / `.bf-zone` word or column tooltip on either page; one column on every card; nothing
  in a column under its strip, measured in the card's own frame; the attacking, tapped Vampire
  Nighthawk's flying, deathtouch and lifelink with no "+N", "attacking tapped" beside them; the
  Compact side's attacker (a 108 px card) holding the same three; the blocker's blue shield; a
  tapped card's arrow; haste in the zZz's place; the crowded card's +1/+1 counter at the foot,
  hexproof, "+9" at the top; real mouse moves open the "+N" note ("Nine more": red protection,
  ward, the combat sigils, two more abilities) and deathtouch's note; a Normal sigil 23.6 px on a
  137 px card, a Compact one 20.0 px on a 102 px card (the floor). Pictures:
  `local/notes/phase-12/shots/0178/`.
