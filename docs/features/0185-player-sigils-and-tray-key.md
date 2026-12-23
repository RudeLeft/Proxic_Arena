# 0185 — Phase 12 Standard 6, step (d): player sigils and the tray key

**Status:** **Approved by the owner 2026-12-11 (by prompt)**, Phase 12 Gate 7, Canvas 12 v2 and v3
(the player sections, "D6 Player icons, explained") and the sigil sheet's "Player sigils"
(`local/notes/phase-12/canvases/sigil-catalog.html`), Decision 50 D6 (`docs/history/phases/phase-12/PHASE_12_DECISIONS.md`:
"pointing notes on every plate icon, and the tray list as the key (source and how long)"). The
approved standard is `docs/standards/PHASE_12_APPROVED_STANDARDS.md` Standard 6, items 7, 10 (life
can't change stays on the plate) and 11 (safety); the research is
`docs/history/phases/phase-12/standards/GATE_7_CARD_INFO_PROPOSAL.md` (finding G7-09, item 10 of its summary).
Step (d) of the table in `docs/features/0178-sigils-on-cards.md`.
**Built:** on branch `p12-players` (from main ac41e541); not pushed, not released. *(2026-12-17, a documentation check: released in 1.97.0.)*
*(2026-12-21, a documentation check: the worker's `player.states` (`PlayerStates.java`) stands as built. The page's half was redrawn: the round sigils became cut-corner tiles (spec 0193, Decision 65), then spec 0250 (Decision 115, 1.112.0) made every player mark a row on the plate with its note, and a click opens the player's list in the standard window; the row across the plate's top edge, the tray key and the crown and initiative on the picture are gone, and `PlayerSigils.tsx` and `StatusTray.tsx` with them (now `PlateRows.tsx` and `plateMarks.tsx`).)*
**Follows:** spec 0086 (the crown and the initiative on the face picture, the tray's list), 0125
(prevent on a player), 0170 (the pop-out layer), 0178 (sigils, their note).

## What the player sees (plain English)

- **Pat's Leyline of Sanctity puts an ice shield on Pat's plate.** Before, nothing showed it: you
  found out Pat had hexproof when your Lightning Bolt could not aim at Pat. Now a small round
  sigil, the shield from the sigil sheet, sits on the top edge of Pat's plate over the life shield.
- **A lock for "can't lose the game"** (Platinum Angel, Angel's Grace) and **an ice heart with a bar
  for "life can't change"** (Teferi's Protection) sit beside it. Teferi's Protection's heart stays
  on the plate until Pat's next turn, every board, and then goes; before, it was said once in the
  report window and then the plate showed nothing.
- **Point at any of them** (and at the crown or the initiative on the face picture) and a note
  opens beside it, in the card sigils' note style: the name, what it means for you, and where it
  came from and for how long, when the game says: "Can't be targeted. Spells and abilities you
  control can't target Pat. From Leyline of Sanctity, while it stays." The crown says "Pat draws a
  card at the end of their turn. Deal combat damage to them to take it." The browser's plain
  tooltip on the crown is gone.
- **Click any of them and the tray list opens: it is the key.** Under "On Pat" each sigil stands
  with its picture, its name, what it means, and where it came from and how long ("From Angel's
  Grace, until end of turn."; "From Teferi's Protection, until your next turn."). The monarch and
  the initiative are there too, "Until someone deals combat damage to Pat", and no longer twice.
- **Where the game links no card, none is named.** Teferi's Protection gives Pat "protection from
  everything" as a one-shot effect that the game ties to no card, so the shield says what it
  means but not where from. A card in a hand or a library is never named.

## Calls made in this step

- **The worker did not send these states, so it does now** (`player.states`, the protocol's
  README; `PlayerStates.java`). Each is read from the game's own state, never a card's name or
  text:
  - hexproof, shroud, protection: the keyword is on the player now (Forge's `Player#getKeywords`);
    its card is the continuous effect's source that adds it to this player (Forge's
    `StaticEffect`: source, affected players, AddKeyword). A one-shot pump on a player (Teferi's
    "protection from everything") has no card in Forge, so none is sent.
  - can't lose: the "can't happen" replacements on losing the game that apply to this player
    (the same list `Player#cantLoseCheck` asks).
  - life can't change: a `CantChangeLife` static that applies to this player.
  - The card is the static's or replacement's own; for an effect the game made (Angel's Grace,
    Teferi's Protection) it is the card that made it (`Card#getEffectSource`). It is named only
    face up in a public zone (battlefield, graveyard, exile, command, stack).
  - How long, from the game's own duration: "while" (a permanent's ability, while it stays),
    "eot" (the game's default for an effect), "nextTurn" with whose turn, "game"; anything else is
    left out.
- **Bytes, measured** (`PlayerStatesTest.theBytesMeasured`): Leyline of Sanctity's entry is 73
  bytes, Teferi's Protection's two 134. The list is absent when empty, so a player with none costs
  nothing; a player entry goes whole in a delta only when something on it changed (P11-D4), so it
  is sent on change.
- **Where the sigils stand.** Canvas 12 v2's plate is 360 wide; the real one is 216, and its head
  row has no room beside the life shield (the name, the this-turn counts, the poison drop at the
  shield's lower left, "prevent" at its lower right). So the plate's sigils stand in a row across
  the plate's top edge, right-aligned over the life shield, 22 rail units round (never under the
  sigils' 20 px floor), in a fixed order: can't be targeted, can't lose, life can't change. One
  shield stands for hexproof, shroud and protection (the sheet's "Can't be targeted"); the note
  and the key say which.
- **Speed and the city's blessing are not in this step.** Speed is not sent yet (it is in the
  sheet, with no card in the Lab); the city's blessing keeps its tray badge (spec 0086).
- **"Can't win"** (the other half of Platinum Angel and Angel's Grace) is not shown on the other
  player's plate: Standard 6 item 7 names "can't lose"; the lock's words say only that.

## Later (not in this step)

Speed (Start your engines), "can't gain life" and "can't lose life" alone, Silence's "can't cast",
skipped turns, hand size and extra land plays (G7-09's summary and inspect kinds) when the owner
asks for them. A touch screen has no pointing; the tray key carries the words there.

## How it is built

- **Worker** (`forge-worker/.../game/`): `PlayerStates.java` (new): `of` reads the states;
  `how`, `said`, `keywordKind`, `protectionWhat` and `json` are pure. `ViewerSnapshot` adds
  `states` to each player. `protocol/README.md`, `MATCH_PROTOCOL.md` and
  `MATCH_STATE_VISIBILITY.md` list it.
- **Page** (`frontend/src/`):
  - `match.ts`: `PlayerState`, `asPlayerStates` (only the known kinds; no "how long" without a
    card).
  - `battlefield/PlayerSigils.tsx` (new): the player sigils' pictures (the sheet's), rims and
    names; `plateSigils`, `meaning`, `howLong`, `sourceLine`, `plateNote`, `holderNote`; the
    plate's row (`PlateSigils`), the note (`PlateNote`, spec 0178's note in the pop-out layer)
    and the key (`SigilKey`).
  - `GameScreen.tsx`: the row on each plate, a click opening the tray list; the plate's words
    for a screen reader. `playerMarks.tsx`: the crown and the initiative point to their note.
    `StatusTray.tsx`: `openStatusList`; the key at the top of the list; the monarch and the
    initiative out of "Held".
  - `game.css`: `.gs-plate-sigils`, `.gs-psigil`, the key's rows.
- **Lab**: `scripts/check-player-sigils.py` (new, in CI's Lab list): leyline, grace, teferi.

## Checks

- **F-0185-A** (from what the game sent; nothing stale): each kind to its sigil in the plate's
  order; the parser keeps known kinds only and no "how long" without a card; from the other seat
  the shield on the right plate only, gone with the next board that does not send it; life can't
  change on every board it is sent, gone at the next turn. `fixes0185.test.tsx`;
  `PlayerStatesTest`; Lab `check-player-sigils.py` leyline, grace, teferi.
- **F-0185-B** (the look): ice and bone rims, never gold. `fixes0185.test.tsx`.
- **F-0185-C** (pointing notes): the shield's note with its meaning for this viewer, its card and
  how long, in the pop-out layer; none for a touch; the crown's note in place of its title; whose
  next turn from each seat and a spectator's; no source line without a card.
  `fixes0185.test.tsx`.
- **F-0185-F** (where a plate note stands): left of the whole plate, never over its name or
  life; level with its sigil when there is room, and never past the screen's top or bottom edge
  (the first real game's shot had the far plate's note cut off at the top). `fixes0185.test.tsx`.
- **F-0185-D** (the tray key): a click on a plate sigil opens the list; each sigil with its card
  and how long, the monarch once. `fixes0185.test.tsx`.
- **F-0185-E** (the worker): Forge's durations to "how long" and nothing else; a card named only
  face up in a public zone; the plate's keywords; the list in the plate's order, each once,
  absent when empty; no "how long" without a card; the bytes. `PlayerStatesTest`.
- **Mutation check** (each made by hand and put back, all caught): the plate's order swapped;
  "your next turn" never said; "how long" kept without a card (page parser); a touch opening the
  note; the key without its card and how long; the monarch in "Held" as well as the key; the
  lock's rim not bone; a plate click opening no key; every plate taken as the viewer's own; the
  note not kept on the screen; the note beside the sigil, over the plate (`fixes0185.test.tsx`). Worker (`PlayerStatesTest`): a card in a hand named; the game's default
  duration lost; "how long" without a card; duplicates kept; "until your next turn" sent as end
  of turn.
- **Worker and Lab**: the worker's 377 tests pass; every scenario in CI's Mechanics Lab list (84,
  with `player-sigils`) passed locally on this branch's worker and Forge 2.0.16's cards
  (2026-12-11), and over their traces check-snapshot-first, check-hidden-log, check-kinds,
  check-hidden-mulligans, check-hidden-information, check-hidden-tops, check-wording and
  check-deltas passed. check-hidden-hands reported two offers in `modes`' lat-nam game (a
  "Choose one" asked of the other seat listing the hand card's modes); that path is spec
  0180's mode question, untouched here, and is reported separately.
- **Real page** (stack B, 2026-12-11): `e2e/match-player-sigils.spec.ts`, a real-click game.
  Leyline of Sanctity: the shield on the caster's plate on both pages, its note with the meaning
  for each seat ("your opponents" / "you control ... RudeLeft"), the card and "while it stays".
  Angel's Grace: the lock, its note "until end of turn"; a click on the lock opens the tray list
  with both rows of the key; the lock gone at the next turn. Teferi's Protection: the heart, its
  note "until your next turn" for the caster and "until RudeLeft's next turn" for the other
  player; still there through the other player's turn; gone at the caster's next turn. Deltas:
  0 resyncs, 0 mismatches on both pages. Its first run passed, but the shots showed the far
  plate's note cut off at the screen's top and covering the plate's name. That was fixed
  (F-0185-F); the game was run again and passed, and the eight shots were looked at
  (`local/notes/phase-12/shots/0185/`).

*(2026-12-22, a documentation check: the marks' words for a screen reader went with every other screen-reader piece in spec 0260 item 4 (Decision 125, AGENTS TEST-014); nothing on the screen changed.)*
