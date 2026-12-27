# 0300 — The shared pages: faults found by the full audit

**Status:** Built, released in 1.140.0 (2026-12-27). Approved by the owner 2026-12-27, by prompt ("Start, fewer questions"; Decision 177). Phase 15, Epic 6, area 1: the 129
page files directly in `frontend/src`.

**Rules:** Presentation only -- saving, words and state of the pages; no Magic rule changes.

Phase 15 reorganizes; it does not change standards or how the app works (Decision 178). So this spec only makes the pages do
what they already promise: nothing lost, stuck, wrong or untrue. Dead code, duplicates and false comments go with it.
Words, looks and flow stay as they are. Splitting the large files comes after it, on its own.

## A. Deck Builder and Deck Depot

1. Nothing added to a deck is lost: not while it is put in Deck Depot, not after a failed save, not between two saves.
   A deck is put only once its newest list is saved.
2. The Deck Depot window says truly whether the record stays.
3. A waiting card goes only to the deck it was added to.
4. Make the Deck uses the text on show.
5. A deck that did not answer is not "gone": it stays on screen, with Try Again. A deck that could not be made says so.
6. A second press makes no second copy. A number filter's Clear This empties its boxes.
7. Proxy printing: a job that is gone says so; closing during the start stops it; printings that did not load can be tried
   again.

## B. Lobby, rooms, chat, game page and account

1. Chat follows new lines however many it holds.
2. An older answer never replaces a newer room.
3. After a reconnect, an invitation or request that has ended is gone.
4. A failed read of the current game is tried again; it does not send a player to the Lobby.
5. Account: the new address shows after its link is used; an address link never changes another player's page; a form being
   sent cannot be sent twice. Signing out says so when it did not work. Every way of signing in starts the same way.

## C. Admin, notices and the rest

1. A typed confirmation counts only for what it was typed for. "Copied" is said only of the link in the clipboard.
2. An older answer never replaces a newer state in Admin; counts agree with what they count.
3. Notices know their kind; they do not guess it from their words. A target hint that is wrong today is right.
4. The page never reloads for ever, and the Sounds switch works, when the browser keeps nothing.

## D. Left as they are

Found, and not changed, since they would change how the app looks, reads or works: lobby buttons while reconnecting; an open
deck closing when another will not open; a deck line's buttons on keyboard focus; "Pick" and "Choose"; counts as words or
digits in target hints; "You stopped it" for a stopped picture copy; the engine state's two colors; phone styles.

## What proves it

Each fault has a test that failed before its fix. The page tests, type check, lint and the document checks pass; the browser
tests of the pages touched pass on a local stack.
