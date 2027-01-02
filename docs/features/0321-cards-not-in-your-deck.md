# 0321 — Cards that are not in your deck

**Status:** **Approved by the owner 2027-01-01 (by prompt)**: Canvas 125. Built; released in 1.163.0.
**Owner decision:** Decision 208.

## What the player sees
- **A card in no deck** (Tome of Gadwick makes a Brainstorm) wears its real picture everywhere. So does a card of your deck that came
  without one. Where Arena has no picture, the finished plaque with the card's name and words.
- **A short list** (The Duke of Midrange): "Choose a Card to Cast", "You cast a copy of it for free.", and the cards side by side. 1 click.
- **Naming a card** (Pithing Needle): pointing at a name shows the whole card beside the window.
- **What was named:** pointing at the Needle shows the named card beside it, under "Named". A chosen type or color reads "Chosen: Angel".

## Rules
- The picture is the one the Deck Builder would choose for that card: the English plain printing.
- Hidden cards stay hidden: a picture is looked up only for a card the player may already see by name.
- A game looks each name up once, and never waits on or fails with the card list: the card is drawn without its picture.
- A card's other side never wears its front's picture.

## Tasks
| # | Task | Done when |
|---|---|---|
| 1 | The server finds a card's picture by its name | Server tests: both sides, a half, a token, a face-down card, a failing list |
| 2 | The worker sends the short list's cards, and a required single card is taken unasked | Worker tests |
| 3 | The short list, the naming list and the named card beside its card | Page tests; played in a game |
| 4 | The plaque where there is no picture | Page tests; photographed |
| 5 | The 3 small faults | Page tests; played in a game |
