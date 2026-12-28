# The WebP pictures test deck

Fifty-six Forests and four Llanowar Elves, each with a picture and an art
crop: enough for a game to show a hand, a spell on the stack, an
art window and a close-up, every one of which Arena serves as a WebP.

```text
WebP Test Deck.txt   56 Forest, 4 Llanowar Elves
real_cards/          each card's picture (a solid colour, as every CI deck's)
art_crops/           its art crop: the small yellow-and-blue checker (a WebP)
```

The folder holds only the deck list; the pictures are made when the
package is built (`scripts/decks/make-ci-deck.mjs --crops`). Every
CI deck's pictures and crops are WebP (lossless, written by the
script itself), the only kind Arena takes: Arena keeps each as it came, its own
close-up, and makes the table's copy at quality 80 when that is lighter (for
these solid colours it is not, so the table shows the original).

Used by `frontend/e2e/match-webp-pictures.spec.ts`, in Chromium, Firefox
and WebKit. CI builds it; locally:

```text
node scripts/decks/make-ci-deck.mjs "Test Deck/webp-deck.zip" protocol/fixtures/webp-deck --crops
```
