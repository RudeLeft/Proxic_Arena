# 0324 — The Deck Builder's card list is there before you are

**Status:** **Approved by the owner 2027-01-01 (by prompt)**. Starts after spec 0323.
**Owner decision:** Decision 211.

## What the player sees
- The Deck Builder opens with its filters ready in nearly every case. The page's look and words stay as they are; "Loading the card list"
  shows only when the file has not arrived yet.

## How
| # | Task | Done when |
|---|---|---|
| 1 | The server makes the search file right after a card list switch and at start, and keeps it on disk | Server tests: it is there before anyone asks; a restart reads it back |
| 2 | The browser fetches it quietly after sign-in, never while a game is on the screen | A browser test: the file is asked for from the Lobby, and opening the Deck Builder asks for no second one |
| 3 | The file's address follows what is in it, not the day it was made | A server test: the same cards on another day give the same address |
| 4 | The filters stay built while the tab is open | A browser test: leaving and coming back shows no loading |

Measured before and after: the time from opening the page to filters that answer.

## Rules
- The file goes to signed-in players only, as today.
- The list's own date is still right on the page that shows it.
