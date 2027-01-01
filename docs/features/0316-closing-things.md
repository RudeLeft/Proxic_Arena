# 0316 — Closing things

**Status:** **Approved by the owner 2026-12-31 (by prompt)**: Canvas 120. It is released together with `0312-commander-four-players.md`.
**Owner decision:** Decision 203.

## What the player sees
Every window you only look at has the same × in the same place, with its cross in the middle. A window that asks you to do something has
Cancel beside its gold button. You paste a deck list and click beside the window by accident: nothing happens, and your list is safe.

## Rules
- Measured before the change: 7 kinds of × button; the cross 5 px right of the middle on notices and 3 px in the graveyard's window.
- A question the game asks never goes away with a click outside. Esc there stays what it is today (decline, cancel or start over).
- A card's own list of abilities and List Choices still close with a click on the table.

## Tasks
| # | Task | Done when |
|---|---|---|
| 1 | 1 shared × button, 36 and 28, used everywhere something is put away | A browser check measures each: its size, its cross in the middle (within 0.5 px), 12 px from a window's corner |
| 2 | × to look, a word to answer | Close-ups, the graveyard, lists, deck stats, printings, compare and player lists: × only. Report, From a List, Print Proxies, Put in Deck Depot and Invite: words only |
| 3 | 1 rule for Esc and a click outside | Page tests go through every kind of window, with and without typing in it; a list with words in it is never lost |
| 4 | The 4 words | `docs/game/PLAYER_WORDS.md` names them; Dismiss, Done, OK and Keep Building are gone as closing words |
| 5 | A bin for deleting a deck and removing a card | Photographed in the + menu and in the deck's list |
| 6 | The standard is written down and checked | `docs/development/SCREEN_STANDARDS.md` and `FONTS.md` say it; a check in `frontend/src/testing` refuses a second × style |

## Decisions for the owner
None open.
