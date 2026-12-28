# 0305 — Sign-ins and limits

**Status:** Built, released in 1.142.0 (2026-12-27). Phase 15, area 5; Decisions 177 and 178 (faults against what the app already promises are
fixed without a question each); Decision 181 for part 4 (Canvas 99).

**Rules:** Infrastructure only: no Magic rule is touched. No page, table or saved file changes. The new sentence a player
can meet is in part 2; part 4 changes the Account and Admin pages as the owner chose.

## 1. Sign-ins

- A password guess is counted before it is checked, so guesses sent together count like guesses sent in turn.
- The address a guess comes from is Cloudflare's `CF-Connecting-IP`, else the connection's own.
- Password checks wait their turn without holding up other requests, and fit in a quarter of the server's memory.
- A new password also ends an email change still waiting for its link, and a sign-in that was being checked against the old one.
- An open game connection asks every 30 seconds whether its sign-in still stands, as the lobby's does. Example: you sign out
  everywhere from your laptop, and the game left open on another computer closes there within half a minute.
- `/ws/system` refuses another site's page, as the other sockets do.

## 2. Limits for one account

| What | Limit |
|---|---|
| Reports | 20 in an hour; then "You have sent 20 reports in the last hour. Try again in 12 minutes." |
| Card checks (a deck sent, a printing changed) | 2 at once; the next waits its turn |
| Print PDFs kept | the last one, which is the only one its player can open |
| Refused answers written to a game's record | the first 500, each cut short |
| Requests for a whole board | one answered a second, as before; the rest are logged once |
| A request's own id (`X-Request-Id`) | letters, digits and dashes, at most 64; anything else gets a new id |

## 3. Pictures

Put in Deck Depot gives a line a printing's picture only when the printing is of that card. A line whose set and number belong
to another card is refused in the words a missing picture already has.

## 4. The owner's three choices (Decision 181)

- **Changing your email asks for your current password**, in a box beside the address. A wrong one says "That password is not
  correct." and counts with sign-in's guesses; nothing is told about the new address before it is right.
- **An administrator's waiting invitations end** when they are disabled or made a player. Example: Pat is an administrator no
  more, and the link Pat sent an hour ago says it no longer works. Everybody else's stay.
- **The saved email password is only for the server and username it was typed for.** Change either and the password box says
  "Type the password again: the server or username changed."

## Tests

`GuessingTest`, `PasswordHasherTest`, `OneJobTest`, `EmailChangeTest`, `LimitsTest`, `EarlyMatchSocketsTest`, `CheckTurnsTest`,
`WorkingDecksTest`, `ProxyPrintsTest`, `GameRecordTest`, `BoardDeltaTest`, `ReportsTest`, `ErrorRepliesTest`, `InviteApiTest`,
`MailSettingsTest`, `PasswordResetTest`, `accountForms`, `adminPage`: each new test
failed on the code before it.
