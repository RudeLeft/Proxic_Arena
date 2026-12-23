# 0220 — Sigils that hold what they name, and words for a card with no picture

**Status:** **Approved by the owner 2026-12-17 (by prompt, Canvas 40; Phase 12 Decision 95 S1-S4).**
**Built (on main), not released.** *(2026-12-18, a documentation check: released in 1.108.0.)*
*(2026-12-21, a documentation check: two parts were changed by later specs. S3's map is a row on the
plate since spec 0250 (Decision 115; `plateMarks.tsx` `completedLine`, `PlateRows.tsx`), and
`PlayerSigils.tsx` with its `PLAYER_SIGILS`, `plateSigils` and `dungeonNote` is gone. S4's server
rule that drops `rulesText` from a pictured card (`MatchArt.wearing`) was replaced by spec 0230
(Decision 100, 1.109.0): the words are sent for every card the viewer may identify, so a picture
that fails to load shows them.)*
**Follows:** spec 0193 (protection from a colour holds its mana symbol, Decision 65); specs 0178 /
0187 (the regeneration shield sigil and its note); spec 0185 (the plate's player sigils); the
findings-closure re-check (`docs/history/phases/phase-12/register/FINDINGS_CLOSURE.md`: F-CARD-13, -15, -16, -23,
-24). Decision 95's S5-S9 are other specs (0221, 0222 and later).

## Why

Four Gate 2 findings were still open or partly fixed after Gate 9: different protections still
shared one picture (F-CARD-13), dungeons completed were sent but shown nowhere (F-CARD-15), the
regeneration shield count was only in the note (F-CARD-16), and a card with no picture showed no
words at all (F-CARD-24, asked on Canvas 12 and never answered). The owner answered all four on
Canvas 40, and kept the mulligan count as it is (F-CARD-23).

## What the player sees

- **S1 A -- a protection or hexproof sigil holds what it names.** Protection from a colour already
  held that colour's mana symbol (spec 0193). Now hexproof from a colour does too (Knight of Grace's
  hexproof from black: the black symbol inside the hexagon), and protection from creatures holds a
  claw, from artifacts a gear, from everything a star. Plain hexproof and protection from something
  else (a card type the sigil has no picture for) keep their usual picture; the note's words name
  it either way.
- **S2 A -- several regeneration shields are one sigil with the count**, drawn on it as prevent
  damage and a sprocket draw theirs ("2"); the note keeps "Two regeneration shields". One shield:
  no number, as before.
- **S3 A -- dungeons completed:** a map sigil on the player plate (bone rim, with the plate's other
  player sigils, first in their order) with the count in its corner; pointing at it says
  "Dungeons completed: two" and "You completed Tomb of Annihilation twice and Lost Mine of
  Phandelver." (the other player's name in place of "You" on the other page). The key lists it.
  Both seats see it (the field is public). **S3 A (mulligans):** the mulligan count is unchanged,
  shown before turn 1 only.
- **S4 A -- a card or token with no picture shows its words** in the picture's place: on the
  table (its rules text, mana symbols drawn), in the close-up (its name, type line and rules text
  instead of "No picture") and in the report windows' big card. A card with a picture is
  unchanged. A face-down card shows nothing new, to either seat.

## How it is built (no Forge patch)

- **S1.** `marks.tsx` `holdsOf` reads what a protection or hexproof title names from the keyword
  title Forge sends ("Protection from creature", "Protection from artifact", "Protection from
  everything": Forge's own singular titles, `RulesText0220Test` F-0220-W5); `protectionColours`
  also reads "Hexproof from black". `sigils.tsx` `sigilBody` draws the hexagon frame with the
  colour's symbol (`protectionMana`), or the shield or hexagon with `sigilEmblems.tsx`
  `holdsPicture` (claw, gear, star). The full tile (close-up, note) draws hexproof's symbol over
  the emboss as protection's already was (`SigilTile.tsx`).
- **S2.** `marks.tsx` `columnSigils`: the regeneration state carries `n` when there are two or
  more shields; the tile's corner draws it (`SigilParts.tsx`, unchanged).
- **S3.** `PlayerSigils.tsx`: the "dungeons" player sigil (`PLAYER_SIGILS`, `plateSigils`,
  `dungeonNote`, the key row), from `player.dungeonsCompleted`, which the worker already sent.
- **S4, the lean send.** The worker sends `rulesText` (Forge's `CardStateView.getRulesText()` and
  `getAbilityText()`, the card's name in place of CARDNAME) on every card the viewer may identify,
  face up (`ViewerSnapshot.rulesText`; never a face-down card, HID-003). The server drops it from
  every card it gives a picture (`MatchArt.wearing`), so a browser receives it only for a card or
  token with no picture, and the per-item deltas carry it only when it changes. Measured on the
  mono-green CI deck: the cards' printed text averages about 31 bytes, so the worker-to-server
  board grows by a few dozen bytes per identified card; what the browser receives does not grow at
  all for a deck with every picture. Documented in `protocol/README.md` (`card.rulesText`). The
  page: `match.ts` reads it for a known card only; `fromSnapshot.ts` carries it; `Board.tsx`
  `CardFace` draws `RulesWords.tsx` (each line through `ManaText`) where a card has no picture;
  `GameScreen.tsx` `Inspect` and `QuestionWindows.tsx` `BigCard` the same.
- **Test deck tool.** `scripts/make-ci-deck.mjs --no-picture=<Name>` leaves that card's picture out
  of the package (a Deck Builder export that could not fetch one).

## Scope

In: the four sections above, the catalog's entries (`/dev/catalog`: hexproof from black, the three
protection pictures and two shields as sigil states, dungeons on the plate, a card with no picture
on the table and in the close-up), the compliance matrix rows, the sigils gate. Out: the words of
the sigil notes ("Protection from creature" is Forge's title; hexproof from black's note keeps
hexproof's general meaning) -- words are spec 0221's (Decision 95 S5-S7); a picture for protection
from a card type other than creature or artifact; any engine change.

## Rules (ARCH-007)

CR 702.11d (hexproof from a quality), 702.16a and 702.16j (protection from a quality; from
everything), 701.19a (each regeneration is a shield of its own), 309.7 (completing a dungeon).
Presentation of what the engine already says (RULES_FIDELITY row 0220).

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0220-W1 | Llanowar Elves carries "{T}: Add {G}." to the other seat; Fire Imp's words name it, never CARDNAME; Grizzly Bears has no field | `RulesText0220Test` |
| F-0220-W2 | A Food token carries its words | `RulesText0220Test` |
| F-0220-W3 | Rancor's Trample is in the enchanted creature's words | `RulesText0220Test` |
| F-0220-W4 | A face-down card's words go to nobody, from both seats (HID-003) | `RulesText0220Test` |
| F-0220-W5 | The keyword titles the page reads (hexproof from black; protection from creature, artifact, everything) are Forge's | `RulesText0220Test` |
| F-0220-S1, S2 | The server drops `rulesText` from a pictured card and a pictured token, and keeps it for a card or token with none | `MatchArtRulesText0220Test` |
| F-0220-A | S1: hexproof from black holds the black symbol (card and full tile); protection from creatures, artifacts, everything a claw, gear, star; plain hexproof and protection from a colour unchanged | `fixes0220.test.tsx` |
| F-0220-B | S2: two shields one sigil with "2"; one shield no number | `fixes0220.test.tsx` |
| F-0220-C | S3: the map sigil with its count on the plate (bone rim), counting up; the note naming the dungeons; none on a plate without one | `fixes0220.test.tsx` |
| F-0220-D | S4: a picture-less table card, token, close-up and report show the words with mana symbols; a pictured card none | `fixes0220.test.tsx` |
| F-0220-G | The sigils gate holds S1 and S2 in the code | `ci/check-sigils.mjs` `checkHolds` and its `--self-test` |
| F-0220-E | A real game on stack D, both seats (`match-card-words.spec.ts`, deck `card-words-deck`, the six creatures dealt by spec 0195's test deal): the boards as sent carry `rulesText` only on the Elves (no picture); the hexproof black symbol, claw, gear and star; the Elves' words on the table; real right-clicks open the Elves' close-up (its words in the picture's place) and the Knight's (hexproof holding black); the Chaplain's note; two shields and a dungeon completed said as the worker says them (routeWebSocket), on both pages | `local/notes/phase-12/shots/0220/` |

Bite checks (TEST-004), 2026-12-17. Worker: the words planted from the card's real face before the
"may this viewer see it" return fails F-0220-W4 and W1 (caught); the face-down guard alone and the
CARDNAME replacement alone are not caught -- both are belt and braces (a face-down card's current
face has no words; Forge already names the card), kept on purpose. Server: not dropping the words
from a pictured card fails both server tests. Page (13 mutations, a scratch runner): hexproof's
colours, `holdsOf`, `sigilBody`'s hexproof and protection branches, the full tile's `holds`, the
shield count, the plate's dungeons and its corner count, the table card's words, `fromSnapshot`,
`match.ts`'s parse, the close-up and the report each caught; "a pictured card keeps its picture"
is an equivalent mutant (the picture is drawn before the words are looked at). Gate: six planted
faults caught by `check-sigils.mjs --self-test`.
