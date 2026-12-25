# 0291 — Deck Depot leads to the Deck Builder (Phase 13)

**Status:** Built, released in 1.134.0 (2026-12-25). Approved (Decision 168, 2026-12-25), under the locked Phase 13 paper (Decision 143); it moves the
removals of Step 16 forward. The canvas is `local/notes/canvases/canvas-91-depot-builder/index.html`.

## What players see

- **Deck Depot:** a gold **Build a New Deck** button, first in the library, in place of the Windows app's download and
  steps. Pat presses it: the Deck Builder opens with a new, empty deck. To change a deck Pat has, Edit stays as it was.
- **No decks yet:** "Your Library Is Empty", "Build your first deck and put it in Deck Depot." and the same button.
- **Account** has no Deck Builder Computers. A new password, signing out everywhere and a reset link say only that every
  device is signed out.
- **Admin** has no Computers page, no Computers column and no Linked computers in the Manage menu.
- **The invitation email** is the welcome, Create your account, and when the link expires.
- **Sending from the Windows app stops.** Every deck already in Deck Depot stays, with its pictures, record and shares.
  A deck only in the Windows app comes over as a list, pasted into the Deck Builder.

## How it works

- `V060__no_linked_computers.sql` drops `device_code` and `device_link`: every link ends with the update.
- Gone from the server: `/api/auth/device-codes`, `/devices`, `/device-link`, `/api/admin/computers`,
  `/api/deck-builder/...` and `/api/deck-rules`. The gate has no way in for a device token. The deck rules document
  itself stays: the Deck Builder page's search and deck check read it.
- `POST /api/decks/import` stays, for Arena's own tests; no page uses it.
- Admin's record keeps its old "computer removed" lines (`COMPUTER_REMOVED`).

## Checks

| Id | What | Where |
|---|---|---|
| F-0291-A | Build a New Deck is first in the library and opens the Deck Builder with a new deck; a failure says so | `depot0137.test.tsx`, `decks.spec.ts` |
| F-0291-B | An empty library: the button, and nothing about the Windows app | `depot0137.test.tsx`, `decks.spec.ts` |
| F-0291-C | The invitation says nothing about the Windows app | `MailConfigTest` |
| F-0291-D | The removed addresses answer as any unknown one | `DecodedPathTest` |
| F-0291-E | The tables are gone; the clean-up of old links covers the other three | `DatabaseTest`, `OldLinksTest` |
