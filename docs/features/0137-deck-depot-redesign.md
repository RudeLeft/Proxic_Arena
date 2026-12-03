# 0137 — The Deck Depot: one click opens a deck, Delete moves away, a deck header with its record

**Status:** **Approved by the owner 2026-12-03 (by prompt)**: canvas
`local/canvases/redesign-1203-3-depot.html`. Built on spec 0132's style, and bound by its
**Phase 11 limits** section. It includes review #11, picked 2026-12-03.

**Owner decisions** (2026-12-03, by prompt):

1. The brief, verbatim: "Generally i like the layout but it can be improved/look more organized or
   premium. lets make sure we are using the MTG font like all the other pages."
2. **"Deck record"** is kept (question F).
3. **"Yes, as shown"** for the layout.

## What the player sees

Pat clicks anywhere on "green-deck" in his library and its cards appear on the right. There are no
View and Delete buttons in the list. The open deck has a big header:

- a large icon;
- the name in the card-title font, its colours as mana symbols, "Mono-green · Open Format";
- Rename and Change icon, then **Delete deck** in red, set apart at the end;
- a stats bar: Cards 60 · Different 10 · a strip of Lands 24 / Creatures 24 / Spells 12 · Record 7–2;
- sharing on one line underneath.

## Scope

In:

1. **Title row**: "Deck Depot" and counts ("3 decks of yours · 1 shared with you").
2. **Library**:
   - titled groups, "My decks N" and "Shared with me N";
   - the whole row is the click target (a real button or link, so the keyboard works);
   - each row shows the icon, the name in the card-title font, the colour symbols and one line
     ("60 cards · shared with Ash", "from Ash · 60 cards");
   - the selected row has a gold edge;
   - a "Find a deck" box once there are more than 8 decks;
   - "Add a deck" becomes one line at the bottom ("New decks come from the Proxic Deck Builder…",
     with How). With no decks at all, the full explanation shows as the empty state, with
     **Link a computer**.
3. **The open deck's header**:
   - Delete moves here, with today's confirmation;
   - the stats bar, the type strip from the sections already drawn, and the **record** (wins–losses
     with this deck, from the games already saved, concessions included as games);
   - sharing on one line.
4. **Cards**: section titles in the card-title font with counts, and copy counts on a gold-ringed coin.
5. Before any deck is clicked: "Pick a deck from your library" (canvas, lower left).

Out: nothing else changes in how decks arrive, are shared or are played.

## Phase 11 limits (from 0132), and what this spec adds

- **The Depot never opens a deck by itself**: card pictures load only after a click, as today.
- **The record comes with the deck list** (`/api/decks`), worked out on the server from the Hall's
  already-kept game list (`HallCache`). No new read, no query per deck. `/api/decks` grows by two
  numbers per deck.
- The colours are already in the deck list (`colors`, spec 0012). Mana symbols are the ones the
  board already uses, five small files, loaded only when a deck row with that colour is drawn.
  Their bytes are counted in the loading compare.
- Kept data (P11-E8): the library still draws at once on a revisit.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0137-A | A click (and Enter) anywhere on a row opens that deck. Arriving opens none, and no card picture is requested | browser and network log |
| F-0137-B | Delete is only in the open deck's header, apart from the other buttons, and still asks first | browser |
| F-0137-C | The record matches the games saved for that deck (server unit test). `/api/decks` is read once | unit and network log |
| F-0137-D | The empty library shows the full explanation and Link a computer | browser |
| F-0137-E | Loading compare against the baseline (Deck Depot cold and first-visit bytes) | `ci/measure.mjs compare` |
| F-0137-F | Screenshots beside canvas 3 | owner |

## Amendments

None.
