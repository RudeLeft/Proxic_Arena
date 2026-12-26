# 0294 — A token's picture (Phase 13, Step 15)

**Status:** Built, released in 1.136.0 (2026-12-26). Approved (Decision 169 Q8 A, 2026-12-26), under the locked Phase 13 paper (Decision
143). The canvas is `local/notes/canvases/canvas-92-nothing-missing/index.html`.

## What players see

- In the Deck Builder, **Brought with the Deck** has **Change Picture** beside each token. It opens the printings window
  on that token's own pictures; **Use This Picture** picks one.
- Pat's Krenko deck brings Goblins. Pat picks the Goblin from Magic 2013. Put in Deck Depot, the deck has that Goblin,
  and in a game Pat's Goblins wear it. Changing only a token's picture keeps the deck's record.
- Edit, Edit a Copy and Make a Copy keep the pictures. A token nobody picked for has the picture Arena picks, as before.
- Two different tokens with one name (a 1/1 Goblin and a 2/1 Goblin) wear one picture, as they do in a game today.
  Print Proxies still prints each token as its own card makes it.

## How it works

- `V062__token_pictures.sql`: `working_deck_token`, one printing for each token's name in a working deck.
- `TokenPictures.kt` keeps a pick (`PUT /api/working-decks/{id}/token`), and reads a Depot deck's tokens for Edit.
- `BroughtCards` puts the pick in place of Arena's own choice, for the deck's check and for Put in Deck Depot. Update
  replaces the deck's token of that name when it was picked; its other tokens stay.
- `GET /api/cards/printings?tokens=true` lists a token's printings only: some tokens are named like a card.

## Checks

| Id | What | Where |
|---|---|---|
| F-0294-A | The pick in the check, in Deck Depot, after Update with the version kept, and in a copy; another player can't set it | `WorkingDeckCheckTest` |
| F-0294-B | Change Picture on the page: kept, and put back with words when it can't be | `deckBuilder0272.test.tsx` |
