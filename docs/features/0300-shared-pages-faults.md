# 0300 — The shared pages: faults found by the full audit

**Status: APPROVED** (owner, 2026-12-27, by prompt, "Start, fewer questions"; Decision 177). Phase 15, Epic 6, area 1: the 129
page files directly in `frontend/src`.

**Rules:** Presentation only -- saving, words and state of the pages; no Magic rule changes.

This spec fixes clear faults, dead code, duplicates and false comments. Splitting the large files comes after it, on its
own. Where a finding had more than one answer, the rule already made
elsewhere is followed (section D); nothing here needed a new choice.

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
2. An older answer never replaces a newer state in Admin; counts and colors agree with what they count.
3. Notices know their kind; they do not guess it from their words. Target hints follow the card's own count.
4. The page never reloads for ever, and the Sounds switch works, when the browser keeps nothing.

## D. Settled by earlier choices

| What | Follows |
|---|---|
| Lobby and chat buttons are off while reconnecting; an edited message keeps its words | the act button (spec 0120) and the chat's Send |
| In Deck Depot, a deck that will not open leaves the open one on screen and says so | spec 0137's message for the same failure |
| A deck line's buttons show on keyboard focus too | TEST-014 |
| "Choose", not "Pick"; counts as digits in target hints | the word standard, spec 0232 |
| "Stopped by an administrator" for a stopped picture copy | said to every administrator, so never "You" |

## What proves it

Each fault has a test that failed before its fix. The page tests, type check, lint and the document checks pass; the browser
tests of the pages touched pass on a local stack.
