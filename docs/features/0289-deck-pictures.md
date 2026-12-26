# 0289 — Sharp pictures for every deck (Phase 13, P13-02a)

**Status:** Built, released in 1.133.0 (2026-12-25); removed by spec 0293 once every deck was done. Approved (Decision 167, 2026-12-25), under the locked Phase 13 paper (Decision 143), "Step 2a". The
canvas is `local/notes/canvases/canvas-90-depot-rebuild/index.html`.

## What the administrator sees

Decks sent from the Windows app wear pictures made from JPEG files. Arena has a sharp copy of every card picture now.
On Admin, Cards and Pictures, the Deck Pictures panel gives every deck in Deck Depot the sharp ones, once.

- **Check the Decks** changes nothing. It lists every deck with its player, how many of its pictures would be new, and
  what to know: "Mogg Fanatic (PMEI 1) has no picture. It becomes Mogg Fanatic (DDN 44), the newest English printing
  that has one."
- **Replace the Pictures** does one deck at a time. Pat's Goblins are in a game: the panel says "Goblins waits for its
  game to end." Stop stops after the deck in hand; Carry On goes on.
- **Put the Old Pictures Back** gives every deck the pictures and printings it had. **Delete the Old Pictures** lets
  them go. Both ask once more.
- A deck's cards, name, icon, wins and losses, version, shares and room picks stay as they are.

## How it works

- `V059__deck_pictures.sql`: the job, what was found or done for each deck, and the backup (`deck_picture_old`).
- `DeckPicturePlan.kt` reads a deck and finds the copy's picture for each line, back face, art crop, meld result,
  Specialize face and token. A line that names no printing, or one Scryfall's list lacks, keeps its picture and is named.
- A printing without a picture is swapped as a pasted decklist's is (`CardLookup.withPicture`) and written as a
  printing picked in the print window is (`DeckReprint`): the version stays, so the record stays.
- `DeckPictures.kt`: one thread at the lowest priority; each deck is one database change; after a restart it carries on.
  A deck that fails is left as it was and named.
- The weekly clean-up keeps a picture the backup names; once it is deleted, the files go with the other unused ones.
- `AdminDeckPictureRoutes.kt` and `frontend/src/AdminDeckPictures.tsx`: the panel, administrators only.

## Checks

- `DeckPicturesTest`: a check changes nothing; the replacing changes pictures only; the old ones come back exactly; the
  swap, by name; a deck being played; a stop; a restart.
- `deckPictures0289.test.tsx`: the panel's words and presses. `admin-cards.spec.ts`: each line on one line at 1920.
