# 0196 — A chosen card name stays on the card

**Status:** Approved as part of Phase 12 Standard 6 (`docs/standards/PHASE_12_APPROVED_STANDARDS.md`,
items 3, 6 and 8; Decisions 49-52 and 65 in `docs/history/phases/phase-12/PHASE_12_DECISIONS.md`): the approved sigil
sheet (`local/notes/phase-12/canvases/sigil-catalog.html`, approved with spec 0178) has one sigil,
"Chosen colour, type or name", and the Gate 7 proposal (`docs/history/phases/phase-12/standards/GATE_7_CARD_INFO_PROPOSAL.md`,
B5 and D2 group 5) lists "chosen colour/type/name" together. Spec 0186 built the colour and the type;
this spec adds the name. Found open by the Gate 9 audit (Decision 66, all behaviour groups checked).
**Built (on main), not released.** *(2026-12-17, a documentation check: released in 1.100.0.)*
**Follows:** spec 0186 (card states from the game: the chosen sigil), 0187 (the close-up and its
"Sigils on this card"), 0193 (the sigil tiles).

## What the player sees (plain English)

- **A card that named a card keeps showing the name.** Pat's Pithing Needle named Grim Lavamancer:
  the Needle wears the bone "chosen" sigil (the price-tag tile, the same as a chosen colour or
  creature type), and pointing at it says "Chosen: Grim Lavamancer. The choice made for it." on
  both players' screens. A Meddling Mage that named Counterspell says "Chosen: Counterspell".
- **One sigil for every choice.** A card with a chosen colour and a name says them together on the
  one sigil ("Chosen: red and Lightning Bolt"). The name is written as the game spelled it.
- **The close-up lists it.** Right-click the card: under "Sigils on this card" the chosen tile and
  its line. Since this spec the close-up also lists every other state sigil spec 0186 put on the card
  (goaded, borrowed, can't attack, Class level...), in the card's own words for that player
  ("Goaded by you"); before, the close-up's key left them out.
- **Face down, it stays secret.** A face-down card's choice is never told to the other player; its
  controller still sees it.

## Calls I made

- **Read from the game's own record**: the worker sends Forge's `Card.getNamedCards()` (each name
  once, in order) as `states.chosenNames`; no Forge change (VEND-001). A name is chosen in the open as
  the card enters, so it is public on a face-up permanent.
- **Hidden information (HID-003):** like the chosen colour and type, only a viewer who may identify
  the card gets it (`States.of` with `known` true). `scripts/check-hidden-information.py`'s
  `UNKNOWN_STATES` is unchanged (a chosen name is not public on a face-down card); its self-test gains
  two cases (seat view and public view).
- **The close-up's key now passes the card's states** (`closeUpLines.ts` `cardSigils`, with the
  viewer as "you"). This was a gap between 0186 and 0187 built side by side; fixed here because the
  chosen name needs the close-up line.

## How it is built

- Worker: `States.java` adds `chosenNames` inside the known-cards branch. Test
  `States0196Test` (F-0196-A the name, twice named once each, none for an unknown viewer; F-0196-B a
  face-down Meddling Mage's name only to its controller, from both seats).
- Page: `cardStates.ts` (the parser keeps non-empty strings), `battlefield/states.ts` (the name on the
  chosen sigil's words), `battlefield/closeUpLines.ts` and `CloseUpSections.tsx` (the states in the
  close-up's key). Tests `fixes0196.test.tsx` (F-0196-A to D).
- Lab: `scripts/check-states.py` scenario `needle` (Alice's Pithing Needle names Grim Lavamancer
  through the name search; `chosenNames` on both seats' boards). `scripts/lab.py`'s `Game.run` gains
  an optional `on_options` hook so a scenario can answer a searched question. Already in ci.yml's Lab
  list as `states`; `ci/lab-durations.json` raised to 37 s for the extra game.
- e2e: `frontend/e2e/match-states.spec.ts` gains a named-card artifact: its bone chosen sigil, the
  note pointed at on both pages (real mouse moves), and each page's close-up line (a real
  right-click).

## Checks

- tsc, eslint, prettier, full vitest (2792 tests), check-layers, check-colours, check-words,
  check-doc-refs, `check-hidden-information.py --self-test`.
- Worker: the image build's `mvn package` (as CI); `States0196Test` and `States0186Test` with
  `mvn -o test`.
- Mutation checks: worker (the name sent outside the known branch, no once-each, not sent) and page
  (parser drops the names or keeps empty ones, sigil without the name, close-up without states,
  close-up's viewer lost, the sections not passing the viewer) -- each caught, each restored.
- Lab `check-states.py` (all five scenarios) on the stack image's worker, and over its traces
  check-hidden-information, check-snapshot-first, check-hidden-hands, check-wording, check-deltas.
- e2e `match-states.spec.ts` on stack C; `match-closeup` and `match-sigil-tiles` re-run for the
  close-up change. Shots in `local/notes/phase-12/shots/0196/`.

## The five other statuses

Case solved, exhaust used, power-up used, harnessed and a battle's protector had no approved look
(the Gate 7 proposal's buckets and Standard 6 item 8 disagreed, and no picture existed). They went to
the owner on Canvas 23 and were decided by Decision 69; they are built as spec 0197. The Forge
readers found for them: `Card.isSolved()`, `isHarnessed()`, `getProtectingPlayer()`, and
`SpellAbility.isExhaust()` / `isPowerUp()` with the card's activation record; the record named
`getAbilityActivatedThisTurn` was to be checked for how it counts exhaust across turns (0197 does).

## Not built

- A name chosen by a spell (Cabal Therapy) is not on any permanent, so it has no sigil.
