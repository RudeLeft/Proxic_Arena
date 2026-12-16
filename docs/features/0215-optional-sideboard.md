# 0215 — The optional sideboard

**Status:** **Approved by the owner 2026-12-16 (by prompt, Canvas 37: R1-R6, S1 A, S2 B, S3 A,
S4 B and "Leave them out"; Phase 12 Decision 90).** **Built (on main), not released.**
**Follows:** spec 0214 (Decision 88: a wish that finds nothing says so; the optional sideboard
put on the ROADMAP), Decision 89 (the sideboard brought into Phase 12, canvas first).
**Supersedes:** the owner's 2026-10-15 "Sideboards are not allowed": AGENTS FMT-002 and
`docs/architecture/OPEN_FORMAT.md` §4.2 are amended (§4.2a) with this spec, rule and gate
together.

## Why

About 62 cards reach "outside the game" for a card (Burning Wish, Cunning Wish, Research //
Development, Mountain Mover, Wizened Arbiter) and 10 are companions (Lurrus of the Dream-Den),
which start outside the game. With no sideboard they could only say they found nothing (spec
0214). The owner chose an optional sideboard with the official rules, and to keep it only when
the deck can use it.

## The rules (Decision 90)

- **R1** up to 15 sideboard cards. **R3** a companion is one of them.
- **R2** at most four copies of a card in the deck and sideboard together (basic lands
  unlimited, as always). The sideboard is not part of the 60-100.
- **R4** hidden from the other player: they see no sideboard and no count; only what a card
  reveals (Burning Wish's revealed card) is shown.
- **R5** nothing is swapped between games (a match is one game).
- **R6** a wish shows only the cards it can take.
- **S4 B + "Leave them out":** a sideboard is kept only when something uses it -- a card in the
  main deck that reaches outside the game or puts cards there, or a companion in the sideboard.
  Otherwise it is dropped at import with no pictures, and the sender is told **"Sideboard left
  out: nothing in this deck uses it."** Decision 88's "found nothing: this deck has no
  sideboard" still fires for a deck without one.

## What the player sees

**Sending a deck.** A decklist (or the Deck Builder) puts `// Sideboard` and then the sideboard's
card lines after the deck. Too many: "A sideboard can have at most 15 cards. This one has 16."
Too many copies: "... in the deck and sideboard together. This deck has 3 in the deck and 2 in
the sideboard." A sideboard nothing uses: the deck is kept without it and the answer says
"Sideboard left out: nothing in this deck uses it." The Deck Depot's deck page shows the
sideboard as its own last band, "Sideboard 4", with the line "Cards outside the game, for the
cards in this deck that use them. Not part of the deck's count."

**Before the opening hands (S2 B).** RudeLeft's deck holds Lurrus of the Dream-Den in its
sideboard and meets its condition. RudeLeft's window, from "Before the opening hands": **"Lurrus of
the Dream-Den can be your companion"** -- "Your deck meets Lurrus of the Dream-Den's condition.
It starts outside the game, shown to both players; once per game, pay ③ any time you could
cast a sorcery to put it into your hand." -- with Lurrus's picture and two buttons, **NOT THIS
GAME** and **USE LURRUS OF THE DREAM-DEN**. Pat waits and is not shown the window. Pat chose "Not
this game" for their own Lurrus: it stays in Pat's sideboard.

**The companion beside the plate.** RudeLeft used Lurrus: Pat's report window reads
**"RudeLeft's companion is Lurrus of the Dream-Den."** with the card face up. Lurrus waits as a
small face-up card on the board side of RudeLeft's plate, seen by both ("Companion" under it;
on RudeLeft's own screen "Companion / Pay ③"). When RudeLeft can pay {3} at sorcery speed it
glows gold like any card that can be played; a click pays {3} (the usual mana payment) and Lurrus
goes to RudeLeft's hand. A click when it can't be paid (or on the other player's screen) opens
its close-up.

**The Sideboard tile (S3 A).** RudeLeft's own plate has a short row under the zones: "3 Sideboard
· look at them". A click opens "Your sideboard -- Three cards, kept outside the game" with the
cards (and a tab beside the graveyards and exiles). Pat's plate for RudeLeft has no such tile;
Pat sees only their own.

**A wish (S1 A, R6).** RudeLeft casts Burning Wish. As it resolves, RudeLeft's choosing window
reads "BURNING WISH: ONLY YOU CAN SEE THESE / Choose a card from your sideboard" with the card's
own words and only the sorceries -- Flame Slash and Lava Axe, not Lightning Bolt -- and "DON'T
TAKE A CARD". Pat's waiting line reads "RudeLeft's move / Choosing a card from outside the
game" and names no sideboard card. RudeLeft takes Lava Axe: Pat's window shows "Revealed by
Burning Wish" with Lava Axe going to the hand (the card says reveal); RudeLeft's tile counts one
fewer.

**Wizened Arbiter and Research.** Wizened Arbiter exchanges a revealed white sideboard card with a
hand card (the hand card goes to the sideboard as a back to Pat); Research shuffles chosen
sideboard cards into the library (a back to Pat). Mountain Mover's lands come from the sideboard
onto the battlefield.

**A wish with nothing to take.** A deck with a sideboard but no card the wish may take: "Burning
Wish found nothing: your sideboard has no card it can take." (to its own player, spec 0214's
window). A deck with no sideboard: spec 0214's sentence, unchanged.

## Scope

In: the sideboard in the decklist, import, the deck page, `/api/deck-rules`, the game (Forge's
own Sideboard zone, companion question and special action, every wish), the other player's view,
and the Deck Builder brief. Out: sideboarding between games (R5; Forge's `sideboard` question
keeps answering none); the Deck Builder's own changes (its session's, from the brief, ISO-002);
Commander and other formats.

## How it is built (no Forge patch)

- **Decklist and rules** (server `deck/`): `DeckListParser` reads `// Sideboard`
  (`SIDEBOARD_MARKER`; it and `// Tokens` end each other's section); `DeckEntry.sideboard`,
  `ParsedDeck.sideboard`. `OpenFormat`: `MAX_SIDEBOARD` 15 (`SIDEBOARD_TOO_LARGE`), copies counted
  over deck and sideboard (`copyViolations`), deck size the main deck alone. Migration
  `V049__deck_entry_sideboard.sql`: `deck_entry.section` MAIN | SIDEBOARD (old rows MAIN).
- **Kept only when used**: the worker marks each card (`ForgeRuntime.Resolution.sideboardUse`:
  "USES" for a card any of whose faces' abilities, triggers, statics, replacements or SVars
  name the Sideboard zone after a `$` -- `Origin$`, `ChoiceZone$`, `Destination$`, a search's
  zones -- or Learn (a Lesson from outside the game); "COMPANION" for the keyword). `DeckImporter`
  keeps the sideboard only when a main card is USES or a sideboard card COMPANION
  (`sideboardUnused`); otherwise no sideboard lines and no pictures (`leftOutPictures`), and the
  answer's `notes` carry `SIDEBOARD_LEFT_OUT`. The pool (`CardPool`) carries the same word, so
  the Deck Builder can know before sending (pool revision 4).
- **The game** (worker): `buildDeckObject` puts sideboard lines in Forge's `DeckSection.Sideboard`;
  Forge deals them to the Sideboard zone (`Match#prepareAllZones`), asks the companion
  (`Player#assignCompanion`, `ApiType.CompanionChoose`, sent with `arrange.companion`), moves the
  chosen one to the command zone with its {3} ability, and resolves every wish itself.
  `ViewerSnapshot` sends the viewer's own sideboard (`canBeShownTo`) and every companion
  (`isCompanion`); `HiddenIds` treats the sideboard like a hand; `Moves` names the zone;
  `ActionReports` kind `COMPANION` tells the other player. `MatchController.hiddenZone` names
  a sideboard choice only for its owner.
- **The server's game side**: `MatchRecords` / `MatchPreflight` read `section`, `WorkerFrames`
  sends `section: "SIDEBOARD"`, `MatchArt` serves the pictures of `sideboard` and `companions`,
  `AskingWords` says "Choosing a card from outside the game".
- **The page**: `match.ts` reads `sideboard`, `companions`, `arrange.companion`; `GameScreen`'s
  Sideboard tile, `CompanionCard` (a board card for the question: no "Your move" window), the
  zone viewer's sideboard; `CardTrays`' companion and wish windows; `DecksPage`' Sideboard band.
  Before the first turn a library is not yet dealt, so no "Empty" warning shows then.

## Proof

- Worker: `Sideboard0215PoolTest` (F-0215-A..C: what uses a sideboard; the pool's word; the deck
  object), `Sideboard0215Test` (F-0215-D..G: the found-nothing words with a sideboard; seat 2 is
  sent no sideboard id; the companion report face up to the other player only; no "no sideboard"
  report when a companion stayed in the sideboard), `FoundNothing0214Test`, `MovesTest`; the full
  suite (474 tests).
- Server: `Sideboard0215Test` (F-0215-H..L: parse, 15, four in all, deck size, deck rules),
  `Sideboard0215ImportTest` (F-0215-M..Q: kept, left out with the note and no pictures, the
  migration's column, the deck detail), `AskingWordsTest` F-0215-R, `DeckRulesTest`.
- Page: `sideboard0215.test.tsx` (F-0215-S..U: the snapshot's lists, the two windows' words, the
  deck page band).
- Mechanics Lab: `scripts/check-sideboard.py` (wish, companion, arbiter: who is told what, no
  sideboard id or name reaches seat 2), `check-hidden-information` (a sideboard only to its
  owner), the groups-5 recipes ZM:Sideboard>Hand / >Library / >Exile and ZM:Hand>Sideboard (move
  witnesses), `check-found-nothing`.
- Bite checks (TEST-004): sending every sideboard to every viewer made `check-sideboard` and
  `check-hidden-information` fail; dropping the companion report's face-up case failed
  `Sideboard0215Test`.
- Real game: `frontend/e2e/match-sideboard.spec.ts` (TEST-012), both seats shot at every screen.
- Gate 9: BG-343, BG-355, BG-356 and BG-357 re-verified with the real move (Decision 90 in
  `docs/phase-12/register/group-evidence/batch-5.json`; live shots from both seats in
  `local/notes/phase-12/shots/gate-9-groups/0215/`). The engine reveals a card it brings in from
  outside the game, so the other player sees Research's and Mountain Mover's card named in a
  "Revealed by" window, as for Burning Wish and Wizened Arbiter.
- `DatabaseUpdateStopTest` replays the newest migration; V049 adds a column, so the replay
  fails with "column already exists" (42701) rather than "table already exists" (42P07). The
  test accepts either.
