# 0303 — The server does what it already promises

**Status:** Built, released in 1.141.0 (2026-12-27). Approved by the owner 2026-12-27, by prompt ("Start, fewer questions"; Decisions 177 and 178). Phase 15, Epic 6, area 3:
the server and database.

**Rules:** Presentation only -- decks, rooms, accounts, reports, Discord and card pictures; no Magic rule changes.

Phase 15 reorganizes; words, looks and flow stay as they are. Each line below is a promise the server already makes and did not
always keep. How a game starts and ends is repaired apart from this, with its own tests.

## A. Decks

1. Cancelling a PDF that still waits its turn ends it, so the player can make another.
2. "Changed since it was put in Deck Depot" counts the cards that putting it in would keep, so a sideboard left out is no change.
3. A printing changed in Deck Depot is not put back by a Deck Builder tab that was already open.
4. A deck renamed while it is being put in Deck Depot keeps its new name; one deleted meanwhile is not added.
5. Changing a printing says "Saved" only when a card was changed.
6. A turned Role picture is written whole or not at all.
7. When the engine cannot give its card pool, the next checks are told so at once for a short time, not each after a long wait.
8. Two decks sharing new pictures, or two PDFs sharing a printing, can be made at the same time.
9. A card check keeps one time limit from start to answer.
10. One old deck without categories does not keep the ones after it from getting theirs.
11. A working deck deleted in another tab says so, and the page stops trying to save it.

## B. Rooms and the launch

1. After a deck check fails, both players' pages have the room as it now is, so the next choice is not refused.
2. The same when Ready is refused because a deck may no longer be used; and a deck changed during the check is not blamed.
3. A room somebody has just come back to, or asked to keep open, is not closed for being idle.
4. A launched game always starts, also when telling the Lobby fails.
5. A page that connects as another of the same player's closes gets its messages.
6. Watching a game that is just ending says that it ended; the last one leaving does not stop the board for one just arriving.

## C. Card list and pictures

1. A download that goes silent is given up and tried again.
2. A back asked of a printing with one face is not fetched again each time.
3. A picture copy stopped by a database failure says so on Admin and tries again.
4. Stop holds, also when pressed as a run begins.
5. A pasted list finds a two-faced card by its front with the index made for it.
6. Opening new pictures does not keep other pages waiting.
7. A picture somebody else has just opened is not fetched a second time.

## D. Accounts, Admin, reports and Discord

1. Confirming an email change, and joining by an invitation, happen whole or not at all.
2. A failed second password reset or email change leaves the first good link working.
3. An invitation is not sent again to somebody who has an account.
4. "Safe to update" counts as told once an email went out.
5. A report is kept whole or not at all; a damaged game record leaves out the record, not the report.
6. The count of new reports counts them all; a game's player names show right whatever letters they hold.
7. Discord's table channels keep up after a database failure, and none in use is removed.
8. Discord settings are read before the running connection is stopped, and a connection that never answers is given up.
9. The Lobby chat keeps a line whole or not at all.

## E. Written once, and what nothing uses

Rules and words written in several places get one home; code nothing calls goes; comments that are no longer true are corrected.
No table, column or index changes here.

## What proves it

- Each line of A to D has a test that failed before its fix.
- All server tests, ktlint, detekt and the document checks; the page tests for A 11; the browser tests on a local stack.
