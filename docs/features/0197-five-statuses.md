# 0197 — Five more card statuses: Case solved, exhaust and power-up used, harnessed, a battle's protector

**Status:** **Approved by the owner 2026-12-13 (by prompt)**, Phase 12 Decision 69, Canvas 23
(`local/notes/phase-12/canvases/canvas-23-five-statuses.html`, link in `docs/decisions/CANVAS_INDEX.md`):
"All four as sigils" and, for a battle's protector, "A: a helm sigil". Binding with Phase 12 Standard 6
(`docs/standards/PHASE_12_APPROVED_STANDARDS.md`, items 3, 6, 8 and 11); the research is
`docs/history/phases/phase-12/standards/GATE_7_CARD_INFO_PROPOSAL.md` (B5, G7-10). Decision 69 resolves the Gate 7 /
Standard 6 item 8 disagreement for these five, found by spec 0196 and the Gate 9 audit (Decision 66).
**Built (on main), not released.** *(2026-12-17, a documentation check: released in 1.100.0.)*
**Follows:** spec 0186 (card states from the game), 0187 (the close-up), 0193 (the sigil tiles),
0196 (a chosen name; the close-up lists every state sigil), 0192 (their words' colour).

## What the player sees (plain English)

Each is a bone-rimmed sigil in the card's left column, in the 0193 tile style, with a note when you
point at it and a line under "Sigils on this card" in the close-up. The pictures are Canvas 23's.

- **Case solved** (a case-file folder with a tick). Your Case of the Locked Hothouse, solved: "Case
  solved. Its "Solved" ability works for the rest of the game." Pat sees the tick without opening it.
- **Exhaust used / Power-up used** (one empty battery, one per card). Pat's Greasewrench Goblin after
  its exhaust: "Exhaust used. {2}{R}: Discard up to two cards, then draw that many cards. Put a +1/+1
  counter on this creature. It can't be used again." A card with two such abilities and one spent says
  which is still ready ("The {4} one is not used yet."); with two spent the battery carries a "2" and
  the line names both. Aerial Doombot says "Power-up used". It stays for as long as the card stays on
  the battlefield (the game counts it for the game, not the turn); a card that leaves and comes back
  starts fresh.
- **Harnessed** (the ∞ sign with an over-under crossing). The Mind Stone, harnessed: "Harnessed. Its
  ∞ ability works for the rest of the game."
- **A battle's protector** (a knight's helm with a T-shaped slit). On your Invasion of Ravnica, which
  Pat protects: "Protected by Pat. Pat defends it.", with Pat's name in the other player's red words.
  Pat sees "Protected by you. You defend it."

## Calls I made

- **Read from the game, no Forge change (VEND-001):** `Card.isSolved()`, `Card.isHarnessed()`,
  `Card.getProtectingPlayer()` on a battle (as a seat), and each exhaust / power-up ability
  (`SpellAbility.isExhaust()` / `isPowerUp()`).
- **"Used" is Forge's own test, per game.** Forge refuses an exhaust or power-up ability again when
  `sa.getActivationsThisGame()` reaches `StaticAbilityAdditionalActivations.getLimit` (1 unless a
  static allows more) (`SpellAbilityRestriction`). The worker uses exactly that, so the earlier
  "this turn" record (`getAbilityActivatedThisTurn`) is not used: it resets each turn and would have
  lost the battery. The count lives on the card object, so it starts again when the card changes zone,
  as the rules say. While Elvish Refueler lets it be used again (your turn, no exhaust yet), it is not
  marked used.
- **The ability's words** are the game's description with its keyword ("Exhaust —", "Power-Up —") and
  the reminder in brackets left out, tidied as every player sentence (`PlainWords.tidy`).
- **One line for the note and the close-up.** Every sigil since spec 0178 has one line used in both
  places; Canvas 23 wrote two slightly different ones for each status (the note's shorter). The
  close-up's (the key's) is used for both, since it is the one that names the ability and the
  protector: e.g. the protector's "Pat defends it." rather than the note's longer "Pat defends it.
  Attack it to take its defense down; at 0 you cast its other side."
- **The protector's name in their colour** (`theirsText`, spec 0192), "you" in the note's own ink, as
  Canvas 23 draws them. A new `theirs` part of a sigil names the words to colour.
- **Hidden information (HID-003):** all five go only to a viewer who may identify the card
  (`States.of` with `known` true). A face-down permanent is a plain 2/2 with no Case, ∞, battle or
  exhaust ability of its own, so none is public on it; `UNKNOWN_STATES` in
  `scripts/check-hidden-information.py` is unchanged and its self-test gains four cases.
- **A wording fix found by the Lab:** a power-up option's label said Forge's "Power-Up —", which the
  card does not print ("Power-up —"), so the wording check flagged its dash. The worker's option label
  now says it the card's way.
- **Order:** after saddled in group 5 (what it is): Case solved, harnessed, used, protector. Canvas 23
  did not set an order inside the group.

## How it is built

- Worker: `States.java` (`solved`, `harnessed`, `protector`, `onceOnly` [{kind, text, used}], sent
  only once one is used); `MatchController.describe` (the power-up label). Test `States0197Test`
  (F-0197-A solved and harnessed, F-0197-B the protector, F-0197-C used with its words, still used after
  a new turn, not used while Elvish Refueler allows it again).
- Page: `cardStates.ts` (the shapes), `sigilEmblems.tsx` (Canvas 23's four emblems), `sigils.tsx` (the
  four sigils, bone, group 5), `states.ts` (their words), `marks.tsx` (`theirs`), `SigilParts.tsx`
  (`SaidWords` in the note), `CloseUpSections.tsx` (the same in the close-up). Tests
  `fixes0197.test.tsx` (F-0197-A to E).
- Lab: `scripts/check-states.py` scenarios `hothouse`, `mindstone`, `exhaust` (and still used two turns
  later), `powerup`, `invasion`, each a real game against the worker, both seats. In ci.yml's Lab list as
  `states`; `ci/lab-durations.json` 60 s.
- e2e: `frontend/e2e/match-states.spec.ts`: the four sigils on both pages, each note pointed at, the
  protector's name in their colour on the other page only, each close-up line (real right-clicks).
  Its time limit goes from 240 s to 420 s for the sixteen more points and close-ups (4.8 min on stack C).

## Checks

- tsc, eslint, prettier, full vitest, check-layers, check-colours, check-words, check-doc-refs,
  `check-hidden-information.py --self-test`, check-integrity.
- Worker: the image build's `mvn package` (as CI); `States0197Test` with `mvn -o test`.
- Mutation checks, each caught and restored: worker (each of the five not sent, the limit ignored,
  counted per turn, sent before used, the reminder kept, the kind lost); page (the parser dropping each
  shape or keeping a broken one, each sigil missing, unused counted as used, no number on two spent, the
  ready one not named, the protector's name not theirs, the colour dropped, the helm's emblem missing,
  harnessed in the wrong group).
- Lab `check-states.py` (ten scenarios) on stack C's worker, and over its traces check-hidden-information,
  check-snapshot-first, check-hidden-hands, check-hidden-log, check-kinds, check-wording, check-deltas.
- e2e on stack C. Shots in `local/notes/phase-12/shots/0197/`.

## Not built

- Canvas 23 also drew a "Battle" section in the close-up (its defense and who attacks it) under every
  option; Decision 69 chose the sigil, so the close-up's sigil line names the protector and the
  defense stays in the bottom bar (spec 0182).
