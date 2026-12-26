# 0272 — Working decks, autosave and Put in Deck Depot (Phase 13, P13-03)

**Status:** Built and released in 1.124.0 (2026-12-24; migration V054). Departures and choices, each
with its reason:

*(2026-12-26, a documentation check: Gate A passed. Since spec 0282, 1.126.0, every player has the Deck Builder and Edit, so check 8 no longer holds.)*

- Built decks have no package checksum (`package_sha256` made nullable, source "Deck Builder") rather than a content
  hash: the once-per-package rule is about packages, and a hash of the list would refuse Add as a new deck of an
  unchanged list.
- After a new deck is put in, its working deck is linked to the new Depot deck (so later changes show "changed since"
  and offer Update); Add as a new deck relinks it to the new deck and takes that deck's name. Otherwise the next Put
  would add the same deck again.
- Update keeps the Depot deck's icon (icons are changed in Deck Depot) and its token pictures; it applies the working
  deck's name. Renaming the Depot deck renames its working deck, so an Update never puts an old name back.
- The Update window's name box for Add as a new deck suggests "Red Burn 2"; when taken the server's next free name is
  put in the box. A refusal from the window closes it and shows the reasons under the button.
- The printing refusal reads "Mogg Fanatic (PMEI 1) has no picture: pick a printing that has one" -- a colon where
  Decision 141 drew a dash, because the wording gate (`check-wording.py`, no dash in a sentence of our own) refuses it.
- A stale save (another tab saved later) is refused and the page reloads the newer list, as the spec says; no merge.
- Spec 0274 replaced the placeholder page: the "Add a card by its exact name" box is gone (search adds cards), the
  deck column moved to `BuilderDeck.tsx` in the page's right column, unchanged; this spec's browser test adds its
  Mountain by searching. Its check 6 ("no picture on any printing") holds only on a stack without the full card
  list, as CI's is: on one with it, the real Plains have pictures.
- Browser checks: `frontend/e2e/deck-builder-0272.spec.ts` covers 1, 2, 3, 4 (window, Update, 0-0, same name and
  icon, the friend's new list, rename keeps the record, Add as a new deck), 6, 7 and 8. Not run in the browser: check 4's
  "a room that had it picked shows the new list" and check 5 (a running game keeps its list); both follow from the
  list being read when a game starts (unchanged code), and no game was started for them.

Was: Approved to build (owner, 2026-12-24: "Keep going unless there is a question to ask me"), under the locked
Phase 13 paper (Decision 143). This spec is the paper's Step 3 (`PHASE_13_DECK_BUILDER_LOCKED.md`, "Step 3 — Working
decks, autosave, and Put in Deck Depot") with **Decision 149** (the owner's picks on Canvas 76) for how it looks.
Decisions 140 (Q5-Q9, Q14), 141 (pictures) and 142 (no Undo, no changes view) settle the rest. Rule change: R7
(`DECK_DEPOT.md`, decks that change).

## What players see

The Deck Builder page is **admin only** until Gate A (Decision 140 Q1). Its real layout is step 5's. Until then this
step puts its parts on a **plain placeholder page**, `/deck-builder` (Canvas 76's placeholder: plain boxes, Arena's
colours and fonts). The placeholder holds only what step 3 needs and what its tests need to change a deck:

- a list of the player's working decks (open one, **New deck**, delete one, with the usual Ask);
- the open deck's column: its name (click to rename), the **"Saved" line** right under the name (Decision 149 Q2),
  the **"changed since"** line under that when it came from Deck Depot (Q5), the deck's lines (main deck and
  sideboard, each with quantity, name and set) with **+** and **−** per line, a plain box "Add a card by its exact
  name" (adds the card's default printing to the main deck), and the **Put in Deck Depot** button with its reasons
  under it (Q4).

The "add by exact name" box and the +/− buttons are placeholders: step 4 brings search and step 6 the real deck
column; both replace them. They are admin only, so no player meets them.

**The "Saved" line** (always shown): "Saved", "Saving..." while a save is in flight, "Not saved: no connection, trying
again" when a save fails, retried until it works. Saved about 2 s after the last change, and on leaving the page
(`pagehide`, `keepalive`). Autosave never runs the engine.

**"Changed since"**: on a working deck that came from a Depot deck, "2 cards changed since it was put in Deck Depot".
Counted per card (name + set + number, main deck and sideboard apart): "cards out" is the copies taken away, "cards
in" the copies added, and the count is the larger of the two, so each card swapped, added or taken out counts once
(two Searing Blazes out and two Fireblasts in is 2; one card added is 1; three taken out is 3). "1 card changed". No line when nothing differs. Deck Depot shows nothing about working decks
(Decision 149 Q5).

**Put in Deck Depot.**

- A **new deck** (not from Deck Depot): pressing it checks and sends straight away: "Checking..." on the button
  (the engine check takes about 3 s), then "In Deck Depot" under it with a link that opens the deck in Deck Depot.
- A **deck from Deck Depot**: a window in the middle of the page (Decision 149 Q3) with two choices side by side,
  **Update "Red Burn"** and **Add as a new deck**, and under them the settled note: "Updating Red Burn changes the
  deck itself. Its record (12-4) starts again at 0-0, because it is not the same deck any more. To keep the record,
  add it as a new deck." When only the name or icon changed (no card change), the note says the record stays, and
  Update keeps it. Cancel closes the window.
- **Refused**: each reason on its own line right under the button, in the words the import uses today
  (`OpenFormat.kt` and the importer's own messages), e.g. "Open Format requires at least 60 cards. This deck has
  41." The deck stays in the builder, saved.
- **Waiting for a picture** (Decision 141 Q4): when a card has no printing with a picture yet, the button is greyed and
  under it: "Waits for the picture of Ember Courier" (one line per card). A printing with no picture when another
  printing of the card has one is refused by name, as the paper says.
- **Name taken**: no two of a player's decks, working or in Deck Depot, share a name; a new deck or a rename to a taken
  name gets the next free "Goblins 2" offered (Decision 140 Q9). Update keeps the Depot deck's name check against the
  player's other decks only.

**Deck Depot** (Decision 149 Q1): a gold **Edit** button first in a deck you own's header, before Rename, Change icon
and Delete deck. It opens the deck's working deck in the Deck Builder (made the first time, reopened after). On a deck
shared with you, a gold **Edit a copy** in the same place: a working deck of your own (named "Red Burn", or the next
free name), not linked for Update (it can only be added as a new deck); the owner's deck is untouched. Both buttons
show only to administrators until Gate A, like the page. Nothing else in Deck Depot changes.

## What the server does

- **Working decks** are kept on the server per player: name, icon, lines (card name, set, number, quantity, main or
  sideboard), the Depot deck it came from (or none), and the Depot deck's version it was made from. Never listed by
  Deck Depot, never pickable in a room, never shareable, never in the Hall. Kept until the player deletes them.
  Deleting the Depot deck leaves the working deck (now with no origin; Put in Deck Depot adds a new deck).
- **Autosave** is one route that replaces the working deck's whole list (small; a 100-card deck is a few KB). Saves
  carry the version the page last saw; an older save never overwrites a newer one (two tabs: the later write wins and
  the other tab reloads the list).
- **Put in Deck Depot** builds the deck from the card list and the picture copy (step 2; the pictures and art crops
  come from `card_picture`, no package upload), then runs **the same checks as an import**: Open Format size and
  copies, the sideboard rule, the engine's resolve, the unique name. One check at a time per player; the engine check
  goes through the existing checker process. Refusals come back as the import's own player words.
- **Update** replaces the Depot deck's cards and pictures in place: same id, name, icon, shares; a room that has it
  picked shows the new list; a game already running keeps its frozen match setup. Any card change (main deck or
  sideboard) raises the deck's **version** by 1; a name or icon change does not.
- **The record restart**: each Hall game stores the deck version each seat played (a new column, older games read as
  version 1 and every deck starts at version 1). `DeckRecords` counts only games whose version is the deck's current
  one. The Hall's own history is not edited.
- **Edit** makes the working deck from the Depot deck's lines, which already carry Scryfall set and number, so decks
  sent from the Windows app open with their printings.
- One new migration (the next free V number). Existing decks get version 1. The import's `package_sha256` uniqueness
  must not refuse a builder-made deck (give built decks their own content hash of the list, or relax the constraint
  for them; the builder picks and says why).
- `DECK_DEPOT.md` gains R7's paragraph; `DECK_IMPORT_PIPELINE.md` notes the second way in. A RULES_FIDELITY row: CR
  100.2a, 100.4a, Open Format unchanged.

## Checks

Server (unit and route tests):

- each refusal, with the exact player words the import uses today (size, copies, sideboard, engine resolve, name taken);
- the waiting-for-a-picture refusal and the printing-without-picture refusal, by name;
- Update: same id, name, icon, shares; version +1 on a card change, unchanged on a rename or icon change; the record
  reads 0-0 after a card change and keeps its numbers after a rename;
- Add as a new deck: two decks, the original's version and record unchanged;
- working decks never appear in the Depot lists, the room pick list, sharing, or the Hall;
- an older save never overwrites a newer one; another player cannot read, save or delete your working deck;
- "Goblins 2" offered for a taken name; Edit a copy of a shared deck leaves the owner's deck untouched.

Browser (real clicks, on a local stack, the admin account; screenshots to `local/notes/p0272-shots/`):

1. Build 41 cards on a new deck, close the tab, open the page again: all 41 there, "Saved". Deck Depot does not show
   it; no room offers it.
2. Cut the network (Playwright offline) mid-change: "Not saved: no connection, trying again"; network back: "Saved"
   and the change is on the server.
3. Open "Red Burn" from Deck Depot with Edit, swap two cards, close the tab: Deck Depot still shows the old list and
   its record; the builder shows "2 cards changed since it was put in Deck Depot".
4. Put in Deck Depot → the window with both choices and the note with the record in it; Update: Deck Depot shows 0-0,
   the same name, icon; the friend it is shared with sees the new list; a room that had it picked shows the new list.
   Rename only and Update: the record stays. Add as a new deck: two decks, the original's record unchanged.
5. A game started before an Update keeps the old list to its end.
6. The 41-card deck refused, the reason under the button; a deck with a card with no picture: greyed, "Waits for the
   picture of ...".
7. Edit a copy of a deck another player shared: a working deck of the admin's own; the owner's deck unchanged.
8. A non-admin player sees no Edit button in Deck Depot and cannot open `/deck-builder`.

Screenshots at 1920 x 1080 of: the placeholder page with the Saved line and the changed line; the Update window; the
refusal lines; the waiting line; Deck Depot's header with Edit and with Edit a copy.

## Not in this spec

Search (step 4), the page's real layout (step 5), the real deck column, warnings and tokens (step 6), deck tabs and
their changed marks (a later extra, Decision 142 Q1), Undo (Decision 142), the one-time Depot rebuild (step 2a).
