# 0284 — Deck tabs (Phase 13, P13-11)

**Status:** Built, released in 1.128.0 (2026-12-25). Approved (Decision 161, 2026-12-25), under the locked Phase 13 paper (Decision 143),
"Steps 10-13 — The extras". The canvas is `local/notes/canvases/canvas-84-deck-tabs/index.html`.

## What players see

Pat is building Rakdos Goblins and wants to look at Red Burn without losing the place.

- **The tabs** sit beside the page's title, one for each open deck, the open one with a gold edge. A click shows that
  deck; the other stays as it was, its last changes still being saved. The search, its results and the picks for
  Compare belong to the page, not to a deck; + on a card adds to the deck shown.
- **The gold dot**: Deck Depot doesn't have the deck as it is. Pointing at the tab says "3 changes not in Deck Depot
  yet", or "Not in Deck Depot yet" for one never put there. No dot: Deck Depot has it.
- **Closing** (the ✕, or a middle click) only puts the deck away, and nothing is asked. The tab to its right opens, or
  the one to its left. With no tab left, the deck column lists the player's decks.
- **The gold +**: New deck, From a list, then "Your other decks": the ones not open, each with its count and Delete.
  The "Your decks" bar is gone from the deck column.
- **A tab's menu**, under the ▾ on the open tab or by a right click on any: Make a copy, Close deck, Close other decks.
- **Too many tabs**: names get shorter first; then a ⋯ button lists every open deck.
- The open tabs are kept with the account: the same ones next time, on another computer too.

## How it works

- `V056__deck_tabs.sql` adds `working_deck.tab_position`, empty while a deck is put away.
- `WorkingDeckTabs.kt`: `PUT /api/working-decks/tabs` keeps the order; `POST /api/working-decks/{id}/copy` makes a
  copy under the next free name, from no Deck Depot deck. Only the player's own decks are ever touched. The list of
  working decks says each one's tab, whether Deck Depot has it, and how many cards changed since.
- `BuilderTabs.tsx` draws the tabs; `DeckBuilderPage.tsx` holds which are open. A deck looked at keeps its column,
  hidden, so switching back is at once. A closed deck's last changes are still saved, and tried again for about a
  minute without a connection; opening the deck again waits for that save, so it never shows the older list.

## Checks: the Windows app's rules (WSP-001 to WSP-015)

| Rule | Here | Shown by |
|---|---|---|
| 001, 013 one way to hold the open decks | the tab order on the server, one deck column each | `WorkingDecksTest`; `deck-builder-tabs.spec.ts` |
| 002, 004, 005, 006 where the Windows code keeps it | not carried over: that app's own files | -- |
| 003, 010, 011, 012, 014 workspace files, recovery copies, disk writes | not needed: every deck is in Arena's database and saves by itself | -- |
| 007 always one deck open | changed (Q2 A): with no tab the column lists the decks | "decks open in tabs" |
| 008 each deck keeps its own place | its column stays as it was behind its tab; a closed deck keeps its list, not its place | "decks open in tabs": a change, then another tab at once |
| 009 the decks, their order and the open one come back | the tabs in order, and the deck changed last | "decks open in tabs": leaving the page and coming back |
| 015 nothing saved before the decks are read | tabs are saved only after the list arrived | `DeckBuilderPage.tsx`; the same test |
