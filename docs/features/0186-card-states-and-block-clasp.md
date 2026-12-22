# 0186 — Card states from the game, and the blue block clasp

**Status:** **Approved by the owner 2026-12-11 (by prompt)**, Phase 12 Gate 7, Decisions 49-52
(Standard 6 step (e) of spec 0178). **Built (on main), not released.** *(2026-12-17, a documentation check: released in 1.97.0.)*
*(2026-12-21, a documentation check: the "crimson" sigils below are dark violet since spec 0192 (Decision 64: crimson became the lose violet, rim class `.bf-rim-violet`), and every sigil is a cut-corner tile since spec 0193 (Decision 65).)*
**Follows:** spec 0178 (sigils on cards: the pictures, the column, the notes), spec 0109 (a
borrowed card crosses to its controller's side), spec 0069 (the shield-and-steel block marks it
replaces), Phase 10 A-12 (a blocker stands in line with its attacker).

## What the player sees (plain English)

- **Can't and must.** A creature under Pacifism wears the crimson "can't attack or block" sigil;
  one under a Defender-like effect that only stops attacking wears "can't attack". Akoum Firebird
  wears "must attack"; a creature with Lure wears "must be blocked", and its note says how ("All
  creatures able to block it do so."). These come from the game's own rules state, not the card's
  words, so a card that gained them shows them and a card that lost them does not.
- **Goaded.** "Goaded by Pat" (or "by you"), with what that means: it attacks each combat if able,
  and a player other than Pat if able. If the goaded player leaves it at home, the refusal names it:
  "Grizzly Bears is goaded: it must attack this combat. Change your attackers." (and "... must
  attack this combat." for a must-attack creature).
- **Detained, exerted, doesn't untap.** Each its own sigil. "Doesn't untap" shows while the card
  is tapped and says whether it is only the next untap step (Mana Vault's kind) or always.
- **Borrowed (D8c, sigil only).** The card already crosses to its controller's side (spec 0109).
  It now also wears the crimson borrowed sigil, its note naming the owner and how long, in the
  game's own words: "Owned by Pat. Yours until end of turn (Act of Treason)." The owner reads
  "Owned by you. Alice controls it until end of turn (Act of Treason)." Under Control Magic: "Yours
  while Control Magic gives it." When the game did not say how long (the effect was not seen
  resolving), the note says only whose it is -- nothing is guessed. No ghost card.
- **What it is.** Monstrous, renowned, suspected, saddled, a Class's level (its number on the
  sigil), a chosen colour or creature type ("Chosen: red and Elf"), and "leaves at end of turn"
  (Ball Lightning, unearth, Dash, Blitz, Warp: "At the beginning of the next end step, it's
  sacrificed / exiled / returned to its owner's hand"). Bone rims, in the column's fixed order.
- **A face-down card's Ward.** A disguised or cloaked card has Ward {2} by the rules; both players
  now see the ward sigil on it, and nothing else of its face.
- **The blue clasp (D8b).** Each blocker already stands in line with its attacker (A-12). A blue
  clasp in the gap between them ties the pair: a bar under the blocker, a stem, a bar at the
  attacker. Two or more blockers on one attacker fork into one stem. It is still (no motion),
  never over a card, brightens when either card is pointed at (the others dim), and fades when
  combat ends. It replaces the shield-and-swords marks and their number. (Replaced by spec 0188's blue
  tether, Decision 56.) A blocker not in line
  with its attacker (one blocking several) keeps its block line.
- **Spoken label.** The states are said in the card's label too ("goaded by you").

## Calls I made

- **The states are read from the game's rules, never from card text.** Can't attack: a static
  that stops it attacking every defender it could have (so "can't attack you" from Propaganda-like
  costs is not "can't attack"); Defender and Decayed keep their own keyword sigils and are not
  repeated. Can't block: likewise, Decayed excluded.
- **Borrowed duration only from what was seen.** The worker watches spells and abilities resolve;
  a Gain Control part records its targets, its own LoseControl words (until end of turn, end of
  combat, until your next turn ends, while it stays, while you control it, until it untaps, while
  attached) and its card's name if face up. A record counts only while its taker still controls
  the card; it is forgotten when the card changes zone and when the game restarts. A lasting
  effect (Control Magic) is read from the game's static effects. Anything else: owner only.
- **"Leaves at end of turn"** is read from the card's own state: unearthed; Dash, Blitz, Warp; or
  its own end-step trigger that only sacrifices or exiles it with no condition or choice. A
  one-off delayed trigger set up by another card (Sneak Attack, Kiki-Jiki's copy) lives in a
  private part of the game that can only be read by reflection; that needs the owner's approval
  (VEND-004), so it is not read (see "Not built").
- **Doesn't untap** shows only while the card is tapped (an untapped card's "next untap" means
  nothing yet).
- **Hidden information (HID-003).** A face-down card the viewer may not identify sends only the
  public states (can't attack, goaded, borrowed, its ward ...); Class level and chosen
  colour / type only go to a viewer who may identify the card. A borrowed source that is face down
  is not named.
- **Bytes.** `states` is a card field, so the per-card update sends it only when it changes.
  Measured: Pacifism 36 bytes, a goad 16, a borrow with its words 54 (plus about 9 for the key).

## How it is built

- Worker: `forge-worker/.../game/States.java` (new) reads each state from the card and the game;
  its `Listener` records control effects as they resolve. `ViewerSnapshot` adds `states` for every
  card in play (face-down: the public ones) and a face-down creature's unhidden keywords.
  `GameHost` subscribes the listener. `CombatChoices` names the goaded / must-attack creature in
  the attack refusal.
- Page: `src/cardStates.ts` (the wire shape and its strict parser), `match.ts` (parses it),
  `battlefield/fromSnapshot.ts` (who is who: viewer, owner, controller, names), `layout.ts` (the
  pile compare includes the states), `battlefield/states.ts` (the states as sigil marks with their
  notes), `marks.tsx` (into the left column's fixed order), `Board.tsx` (the spoken label; the
  clasp in place of the swords), `Arrows.tsx` and `battlefield.css` (the swords removed, the clasp's
  look).
- No Forge patch, no reflection.

## Checks

- Worker: `States0186Test` (13 tests) with 2.0.16's cards; the full `mvn -o test`.
- Page: `fixes0186.test.tsx` (F-0186-A to E), the clasp in `Board.test.tsx` (F-0186-G),
  `fixes0066.test.tsx`, `fixes0069.test.tsx`; tsc, eslint, prettier, full vitest, check-layers,
  check-colours, check-words, check-doc-refs.
- Mutation checks on each guard (worker and page), each caught and restored.
- Lab scenario `scripts/check-states.py`, in CI's Lab list.
- A real-click game on stack B, shots in `local/notes/phase-12/shots/0186/`.
- **Added at Gate 9 (2026-12-12):** the trace-wide `scripts/check-hidden-information.py` did not
  know this spec's `states` and `keywords` on a face-down card, so it would have flagged the worker's
  correct board and its face-down path had never fired in CI (HID-004: no Lab trace has a face-down
  permanent with a state or a keyword). It now lets through only the public states (`UNKNOWN_STATES`:
  never a chosen colour or type, never a Class level, no unknown state) and only a face-down
  creature's keyword titles, never one naming how it turns face up (Morph, Megamorph, Disguise).
  Its `--self-test` plants each fault (12 new cases); a two-board trace fixture with a face-down
  card's `chosenColors` exits 1, and the same with public states exits 0 (main's check exited 1 on
  it). Still owed: a Lab scenario that puts a disguised or goaded face-down card on the table, so
  the check reads it in a real game.

## Not built

- One-off delayed "at end of turn" triggers from another card (Sneak Attack, Kiki-Jiki, Mimic
  Vat): needs a reflective read of the game's delayed triggers and the owner's approval
  (VEND-004).
- A chosen colour kept by the game after an activated ability's choice may linger past its use
  (the game keeps it on the card).

*(2026-12-22, a documentation check: the states said in the card's spoken label went with every other screen-reader piece in spec 0260 item 4 (Decision 125, AGENTS TEST-014); nothing on the screen changed.)*
