# 0233 — Words when a picture fails, outside the game

**Status:** **Approved** 2026-12-18 (owner, by prompt: "Show words when a picture fails in Deck Depot
and the lobby, not just in the game"; under Phase 12 Decision 100). **Built (on main), released in 1.110.0.**
**Follows:** `docs/history/phases/phase-12/PHASE_12_DECISIONS.md` Decision 100 ("Words when a picture fails");
specs 0008 (the Deck Depot's close-up and Turn over), 0022 (a deck's tokens), 0220 (words on a card
with no picture), 0227 (cut words end in "…"), 0230 (words when a picture fails, in the game:
`artFailures.ts`); AGENTS ARCH-001, ARCH-006, HID-001, UI-011.
**Rules:** presentation only (`docs/register/RULES_FIDELITY.md` row 0233).

## Why

Spec 0230 made a card whose picture fails to load show its words in the game. Its "Not done" left the
pages outside the game as they were: a Deck Depot card whose picture failed showed the browser's
broken-picture mark and its name in small grey letters in an empty frame, and the close-up an empty
card. The owner asked for the words there too, and in the Lobby.

## Every card picture outside the game, and what it did when the picture failed

Found by reading every page's pictures, then checked on stack B with every card picture request
(`/api/pictures/...`) blocked in Playwright (`local/notes/phase-12/shots/0233/survey-before.json`
and `survey-after.json`).

| Place | Card picture? | Before | After |
|---|---|---|---|
| Deck Depot, deck list (Library rows) | No: the deck icon (a bundled picture) and colour symbols | — | Unchanged |
| Deck Depot, deck page header | No: the deck icon | — | Unchanged |
| Deck Depot, Cards grid (Lands, Creatures, Spells, "Not sorted yet") | Yes | Broken-picture mark and the card's name as grey alt text in an empty frame | The card's name, rules text (mana as symbols, cut with "…" where short) and type line, in the picture's place |
| Deck Depot, Sideboard band | Yes (the same grid) | As above | As above |
| Deck Depot, Tokens band | Yes | As above | The token's name and "Token" (Arena keeps no words for a deck's token pictures) |
| Deck Depot, close-up (click a card) | Yes (the table copy, then the sharp copy) | An empty card with the alt text in its corner | Every word of the card at reading size; a turned card whose back picture fails says the back's name (the back's words are not kept). The sharp copy failing alone changes nothing (as 0230) |
| Deck Depot, "Pick a deck" picture | No: a bundled picture | — | Unchanged |
| Lobby (deck choice, your room, seats, open rooms, games being played, Around the Arena) | No: deck icons and avatars are bundled pictures; the Lobby asks for no card picture | — | Unchanged; the e2e test checks it asks for none |
| Voice Chat box, Account's Discord box | No: Discord faces, with their own plain fallback (spec 0155) | — | Unchanged |
| Hall of Champions | No: trophies, belts and avatars, bundled | — | Unchanged |
| Account | No: avatars, bundled | — | Unchanged |
| Admin | No card picture (a report's screenshots are not cards) | — | Unchanged |

No deck icon or avatar is a card picture, so none needed a fallback.

## What the player sees

A Deck Depot card, token or close-up whose picture fails to load shows the card's words in the
picture's place, as a picture-less card does in the game: its name at the top, its rules text one
paragraph a line with every mana symbol drawn as its picture, and its type line at the foot. On a
card in the grid the words are sized off the card (as the game's are) and stop after the last whole
word that fits with " …" (spec 0227); the close-up shows every word. While a picture is still
loading it is the picture, never the words. A picture that fails once is words on every card
wearing it, for the page's life, on the pages and in the game alike. A card with no picture at all
keeps its "No art" tile.

The words are the printed card's: a split card's two halves; an adventure's, an omen's, a prepare
card's or a flip card's other half after its first, since both are printed on the same side; a
card with two sides (transform, modal, meld) its front's.

## How it is built

1. **Worker (`ForgeRuntime.Resolution`, `WorkerMain`).** `RESOLVE_CARDS`' reply carries, for each
   card Forge knows, `typeLine` (`CardRules#getType`, as the game's own card writes it) and
   `rulesText` (`CardRules#getOracleText`, the other same-side half joined for adventure, omen,
   vengeance, prepare and flip cards; Forge's `\n` escapes made line breaks, blank lines dropped).
   Nothing for a card Forge does not know, and no rules text for a card that has none.
2. **Server.**
   - `CardResolver` reads both (each kept to 4,000 characters).
   - `V050__deck_entry_words.sql` adds `deck_entry.type_line`, `deck_entry.rules_text` and
     `imported_deck.words_checked`.
   - `DeckImporter` stores them with each line and marks the deck asked.
   - `DeckCategoryFill` asks Forge once, in the background after a start, for every deck imported
     before V050, as it did for categories (V011) and faces (V020): one worker per deck, never two
     at once. A deck not yet asked sends no words, and its failed cards say their name.
   - `GET /api/decks/{id}` adds `typeLine` and `rulesText` to each entry. Nothing else in the reply
     changes.
3. **Page.**
   - One shared piece, `cardPicture.tsx`: `CardPicture` draws the `<img>`, and once that picture
     has failed, `CardWords` (name, the game's `RulesWords` with its "…" cut, type line).
   - The failure record is spec 0230's (`artFailures.ts`): the new `usePictureFailed(src)` asks it,
     and `notePictureError` (the image's own `onError`, beside the document's capture listener)
     tells it. The game and the pages read and write one record.
   - `DecksPage.tsx` uses `CardPicture` for the grid's cards (every band) and the tokens;
     `CardZoom.tsx` draws `CardWords` (every word) when its picture has failed.
   - `shell/app.css`: `.pa-card-words` and its parts, sized off the card's height as the board's
     card text is (`--card-h`, spec 0017), and the mana symbols' look (the game's sheet is not
     loaded on the pages).

## Hidden information

The words are only on `GET /api/decks/{id}`, which answers the deck's owner and a player it is
shared with and no one else (§4.41, §4.143; checked again by F-0233-S2 for a third player). Both may
already see every card of the deck, its names and pictures, and the words are each card's printed
text, so nothing is shown that they could not already read on the card. No game reply changes.

## Payload

The words ride on one deck page's reply, read when the deck is opened, never during a game. For the
halves deck (8 distinct cards) they add about 1.1 KB (measured on stack B: 879 characters of
words and their keys); a 100-card deck of distinct cards with long texts would add about 25 KB.

## Tests and evidence

| Id | What | Where |
|---|---|---|
| F-0233-W1 | A card's type line and its printed rules text | worker `Words0233ResolveTest` |
| F-0233-W2 | One paragraph a line, no escape left; a split card's two halves | worker `Words0233ResolveTest` |
| F-0233-W3 | A vanilla creature: a type line, no words; an unknown card neither | worker `Words0233ResolveTest` |
| F-0233-W4 | An adventure's and a flip card's other half follows; a two-sided card is its front's | worker `Words0233ResolveTest` |
| F-0233-S1 | A deck from before V050 is asked once by the fill and keeps Forge's words | server `Words0233Test` (stand-in checker `FakeChecker` `words`) |
| F-0233-S2 | The deck reply carries each card's words to the owner and a shared player; a third player gets nothing | server `Words0233Test` |
| F-0233-S3 | A deck not yet asked sends no words | server `Words0233Test` |
| F-0233-S4 | An import keeps Forge's words with each line, through the real worker | server `Words0233Test` |
| F-0233-A | The shared piece: the picture while loading; after its error the name, rules text (lines, mana symbols) and type line on every card wearing it; another picture, a sharp copy or a non-card picture failing changes nothing; a picture the game's listener saw fail is words at once; the name alone with no words | `pictureWords0233.test.tsx` |
| F-0233-B | The Deck Depot: a failed card's words, the others' pictures kept; a vanilla card, a line not yet asked and a token | `pictureWords0233.test.tsx` |
| F-0233-C | The close-up: every word, never cut; a turned card's failed back says its name | `pictureWords0233.test.tsx` |
| F-0233-E | On the running stack with the real import: pictures held back show pictures, no words; blocked, the grid's and close-up's words (Bonecrusher Giant, Fire // Ice, Hill Giant); the Lobby with the deck chosen asks for no card picture; let through, the pictures load and no words show | `frontend/e2e/picture-words.spec.ts` (deck `halves-deck.zip`, ci/decks.json) |

**Bite checks (TEST-004).** Each code change was reverted on its own, the tests were run, and the
code was restored. Every one was caught.

Worker (`Words0233ResolveTest`):
- with Forge's `\n` escapes kept, W2 fails;
- with the same-side half dropped, W4 fails;
- with no type line, W1, W2 and W3 fail;
- with empty words kept as "", W3 fails.

Server (`Words0233Test`):
- with the deck reply sending no `typeLine`, S2 fails;
- with the fill not asking decks for their words, S1 and S2 fail;
- with the fill keeping no rules text, S1 and S2 fail;
- with `CardResolver` dropping `typeLine`, S1, S2 and S4 fail;
- with the import storing no words, S4 fails;
- with the import leaving the deck unasked, S4 fails.

Page (`pictureWords0233.test.tsx`):
- with a failed picture never becoming words, 6 fail;
- with words drawn while the picture loads, 8 fail;
- with `usePictureFailed` ignoring the record, 8 fail;
- with no document listener (the image's own `onError` alone), 3 fail;
- with the close-up ignoring the failure, 3 fail;
- with a turned close-up showing the front's words, 1 fails;
- with the tokens as a plain picture, 1 fails;
- with the grid sent no rules text, 1 fails;
- with the close-up's words cut, 1 fails;
- with the grid's words never cut, 1 fails.

End to end: with the picture requests let through instead of blocked, F-0233-E fails (no words
appear).

**Gates run.** tsc (app and e2e), eslint, prettier, vitest (242 files, 3,093 tests),
every `ci/check-*.mjs` (with `--self-test` where it has one), `ci/browser-shard.mjs --check 11
--other 2`, `check-doc-refs`, `check-rules-fidelity`, `check-wording` (`--self-test`, `--source`),
`check-software-index`; the worker's `Words0233ResolveTest`, `CardPoolTest` and
`Sideboard0215PoolTest`; `./gradlew :server:test`, `:server:ktlintCheck` and `:server:detekt`;
`picture-words.spec.ts` and `decks.spec.ts` on stack B. On stack B the fill was also seen working:
the deck's words cleared and `words_checked` reset, the server restarted, "deck category fill: 1
deck(s) sorted", and 7 of its 8 lines had their words back (Hill Giant has none).

*(2026-12-21, a documentation check: the S4 row above was missing from this table though the bite
checks name it. F-0233-B later failed once on CI under load; fixed 2026-12-20 (e8f19687) in the page
itself: the picture's own `error` also redraws its card (`cardPicture.tsx` `CardPicture`), as the
ROADMAP Flakes table records.)*

**Shots** (looked at, each one) are in `local/notes/phase-12/shots/0233/`, every card picture
blocked:
- `deck-depot-before.png`, `deck-depot-after.png` (Large cards);
- `deck-depot-small-after.png` (Small cards: the "…" cut on Akki Lavarunner);
- `deck-zoom-before.png`, `deck-zoom-after.png` (the close-up);
- `lobby-before.png`, `lobby-after.png` (the Lobby with the deck chosen: no card picture, unchanged).

## Not done

- A two-sided card's back face has no words kept: a turned close-up whose back picture fails says
  the back's name.
- A deck's token pictures have no words kept: a failed token says its name and "Token".
