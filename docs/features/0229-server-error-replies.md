# 0229 — One server error reply: one helper, one sentence per situation, a code on every warning

**Status:** **Under Phase 12 Decision 99** (owner, by prompt, 2026-12-17: "Code-written looks +
server errors"; the server half, "one server error-reply helper with consistent wording"). Server
only, plus two server tests that compared whole refusal bodies. **Built (on main), not released.**
**Follows:** the second deep dive, `local/notes/phase-12/deep-dive-2/REPORT.md` finding 12 (on the
owner's PC, git-ignored); `docs/phase-12/PHASE_12_DECISIONS.md` Decision 99; §1.41-§1.44 (log
fields, request id, one error shape); `docs/architecture/PLAYER_WORDS.md`; AGENTS PROTO-006.

## Why

The deep dive found the server's error replies built by hand in 35 files: the same situation said
two ways ("No such deck." and "That deck doesn't exist.", "No such page." and "That page doesn't
exist."), the request id on 23 of 148 replies, sentences a page shows that read like developer text
("Say when the day began, as an instant.", "Expected a display name."), and 94 of the 95 warning and
error log lines with no error code.

## What changed

1. **One helper** (`server/.../proxic/ErrorReplies.kt`). Every error reply is
   `call.respondError(status, code, words)` (or `errorReply(code, words)` where the answer is
   written by hand, the 413 of `BodySizeLimit`), with a kept `Refusal(code, words)` for a route's
   reused answer, and `respondError(status) { id -> ... }` for the two replies with more fields (a
   deck import's `problems`, a game setup's `seats`). The JSON is §1.44's `ErrorResponse`
   unchanged (`errorCode`, `detail`, `requestId`); `requestId` is now on **every** reply (it was
   on 23 of 148; the import and setup refusals gained it as an added field). No code was added,
   removed or renamed: the same 54 codes. A page still branches on `errorCode` only (PROTO-006).
2. **One sentence per situation.** The sentences more than one route says live in `ErrorWords`
   (`NO_DECK`, `NO_PAGE`, `NO_ROOM`, `NO_GAME`, `NO_PLAYER`, `NO_ACCOUNT`, `NO_PICTURE`,
   `SIGN_IN`, `NOT_VERIFIED`, `NOT_AN_EMAIL`, `DECK_OWNER_ONLY`, `INVITATION_ENDED`,
   `NOT_ON_THIS_SERVER`, `ON_OR_OFF`, `TOO_MUCH`, `tooManyAttempts(seconds)`). A code says one
   sentence wherever it is answered, except the codes listed in `ErrorWords.MANY` with the reason
   their words differ by design (`INVALID_REQUEST` names what was missing; `NOT_FOUND` names the
   thing; a password or display-name rule's own reason; an administrator's and a player's version
   of the same email refusal). The changed sentences are in the table below.
3. **A code on every warning and error line.** `Logger.warnCoded(code, message, args...)` and
   `errorCoded(...)` (`LogContext.kt`) put the code in the line's `err=` field and, given
   `match = <id>`, the game in `match=` (a game's background lines had it only in the message);
   the request, connection, session and player fields come from the MDC as on every line. All 95
   warning and error lines now carry a code (26 codes, for example `EMAIL_NOT_SENT`,
   `SWEEP_FAILED`, `WORKER_STOPPED`, `TEST_SWITCH_ON`); 33 name their game. The messages are
   unchanged. `scripts/check-wording.py --source` reads the two as log calls (self-test case added).

## The changed sentences

"Shown" is the page that shows the reply's words. A 404 never reaches a page in its own words: the
server answers every 404 as `NOT_FOUND` "That page doesn't exist." (carry-forward C2, a missing
thing and one you may not see are the same answer), so rows marked "(404)" change only the log and
the consistency.

| # | Code (replies) | Old | New | Shown | Who sees it |
|---|---|---|---|---|---|
| 1 | `DECK_NOT_FOUND` (10) | No such deck. | That deck doesn't exist. | Deck Depot: a deck, rename, icon, share, delete (404) | players |
| 2 | `NOT_FOUND` (3, the signed-in gate) | No such page. | That page doesn't exist. | any address: a hidden file, the health checks from outside, a built file when signed out | anyone |
| 3 | `NOT_FOUND` (2), `PICTURE_NOT_FOUND` (1) | No such picture. | That picture is no longer available. | a Discord face, a linked avatar, a deck picture (404) | players |
| 4 | `ACCOUNT_NOT_FOUND` (4) | No such account. | That account doesn't exist. | Admin, Accounts (404) | admin |
| 5 | `ROOM_NOT_FOUND` (2 admin, and `RoomError.NotFound`) | No such room. | That room doesn't exist. | Admin, rooms (404); the Lobby when a room has gone (the lobby socket's refusal) | admin, players |
| 6 | `MATCH_NOT_FOUND` (2) | No such match. | That game doesn't exist. | the game page: open or leave a game (404) | players |
| 7 | `INVALID_MATCH_ID` (admin) | That is not a match id. | That game doesn't exist. | Admin, Matches, a record download | admin |
| 8 | `INVITE_NOT_FOUND` (resend) | No such invitation. | That invitation has already ended. | Admin, Invites (404) | admin |
| 9 | `NO_REPORT` | There is no such report. | That report doesn't exist. | Admin, Reports (404) | admin |
| 10 | `NO_SUCH_PLAYER` | No such player. | That player doesn't exist. | the test-only deal route | tests only |
| 11 | `BAD_ORIGIN` (4) | That request came from an unexpected origin. | That request could not be verified. Reload the page and try again. | sign-in, join, linking a computer, any change | anyone |
| 12 | `CSRF_FAILED` | That request could not be verified. | That request could not be verified. Reload the page and try again. | any change | anyone |
| 13 | `DECK_OWNER_REQUIRED` (4) | Only the owner can change this deck's icon. / ... delete this deck. / ... rename this deck. / ... see who this deck is shared with. | Only the deck's owner can do that. | Deck Depot, a deck shared with you | players |
| 14 | `NO_DATABASE` (3) | Renaming isn't available on this server. / Password resets aren't ... / Email addresses aren't ... | That isn't available on this server. | Admin, on a server with no database (never the live one) | admin |
| 15 | `EMAIL_TAKEN` (admin invite) | There is already an account with that email. | Another account already uses that email. | Admin, Invites (the words the Account page already said) | admin |
| 16 | `MATCH_NOT_RUNNING` | That match is already over. | That game is already over. | the game page, leaving a game that has ended | players |
| 17 | `INVALID_ICON` | That is not one of the deck icons. | Choose one of the deck icons. | Deck Depot, the icon picker | players |
| 18 | `INVALID_SINCE` | Say when the day began, as an instant. | That start time could not be read. Reload the page. | Admin, Overview | admin |
| 19 | `TOO_MANY_ATTEMPTS` (joining by invitation, linking a computer) | Too many tries. Try again in about 15 minutes. | Too many sign-in attempts. Try again in about 15 minutes. | Join; linking a computer from the Deck Builder (signing in and the Account page's password already said it: the owner's approved words, spec 0114 W2-114, kept) | players |
| 20 | `INVALID_REQUEST` | Expected a current and new password. | Enter your current password and a new one. | Account, change password | players |
| 21 | `INVALID_REQUEST` | Expected a deck name. | Enter a deck name. | Deck Depot, rename | players |
| 22 | `INVALID_REQUEST` | Expected a display name and password. | Enter a display name and a password. | Join (an invitation) | new players |
| 23 | `INVALID_REQUEST` (2) | Expected a display name. | Enter a display name. | Account; Admin, rename | players, admin |
| 24 | `INVALID_REQUEST` | Expected a new password. | Enter a new password. | Reset password | players |
| 25 | `INVALID_REQUEST` | Expected a player. | Choose a player. | Deck Depot, share | players |
| 26 | `INVALID_REQUEST` | Expected a status or a note. | Choose a status or write a note. | Admin, Reports | admin |
| 27 | `INVALID_REQUEST` | Expected an email address. | Enter an email address. | Account, email | players |
| 28 | `INVALID_REQUEST` | Expected an email and password. | Enter your email and password. | Sign-in | players |
| 29 | `INVALID_REQUEST` | Expected an email, display name, password and role. | Enter an email, a display name and a password, and choose a role. | Admin, new account | admin |
| 30 | `INVALID_REQUEST` | Expected the Discord settings. | The Discord settings could not be read. Reload the page. | Admin, Discord | admin |
| 31 | `INVALID_REQUEST` | Expected the email account's settings. | The email account's settings could not be read. Reload the page. | Admin, Email | admin |
| 32 | `INVALID_REQUEST` | Expected two players' deals. | Send a deal for both players. | the test-only deal route | tests only |

Rows 20-32 are answered only when a request's body cannot be read at all, which the pages never
send; they read as page words now in case they are ever shown. Kept as they were: the owner's
"The email or password you entered is incorrect." (spec 0154), the owner's throttle words "Too many
sign-in attempts. Try again in ..." (spec 0114, W2-114; now said by every throttle), "That password is not correct."
(the Account page), and every other sentence. Admin wording was changed only where one code said two
things (rows 7, 8, 14, 15) or the words were not page words (rows 4, 9, 18, 26, 29-31).

## Proof

- **`ErrorRepliesTest`** (server, reads `src/main/kotlin`; the test task now declares that folder
  as an input, so a changed sentence always runs it again):
  - *every error reply is built by the helper*: no `ErrorResponse(` outside `ErrorReplies.kt` and
    `Protocol.kt`, and no `respond(HttpStatusCode.<4xx or 5xx>` anywhere else. Its first run found
    the eight import and setup refusals built another way; they now use the helper.
  - *one code says one sentence*: every code written beside its words (helper calls, kept
    refusals, the domain refusals the routes pass on, `RoomError`/`LaunchError`), an `ErrorWords`
    constant read as its words, at least 100 pairs read; a code outside `ErrorWords.MANY` with two
    sentences fails.
  - *no reply sentence reads like developer text*: no string starting "No such " or "Expected ".
  - *every warning and error log line carries an error code*: no bare `.warn(` or `.error(`
    outside `LogContext.kt`.
  - *a reply carries the request id it was asked with* (`X-Request-Id: req-0229` comes back).
- **Bite checks** (each made, seen red, put back): an `ErrorResponse(` in `DeckIconRoutes.kt`
  (helper test red), `DECK_NOT_FOUND` saying "That deck is gone." (one-sentence test red, naming
  both sentences and lines), "No such deck." (developer-text test red), a bare `log.warn(` in
  `AdminActions.kt` (log test red); `check-wording.py`'s self-test red without the two log names.
- `AuthApiTest` and `DeviceLinkApiTest` compared two refusals' whole bodies ("a wrong password and an
  unknown user give the same answer"); they now compare them without the request id, which differs
  per request by design.

## Not done

- The WebSocket refusals (the lobby's `errorMessage`, a game's `DECISION_REFUSED`) are frames, not
  HTTP replies; they keep their own shape. Two codes there say two things by design
  (`INVITATION_GONE`, `ONE_INVITATION_AT_A_TIME`); left for a later tidy.
- A 404's own code is still thrown away at the wire (C2) and not logged; the request id finds the
  request line, which names the path.
