# 0154 — Sign in with an email address; usernames removed

**Status:** **Approved by the owner 2026-12-05 (by prompt)**: canvases
`local/canvases/email-sign-in-pages.html` (the issues and decisions), `local/canvases/email-sign-in-v3.html`
(the approved pages and emails; v2 and v3 carry the owner's wording changes). Research notes: the
code map of 2026-12-05 summarised under "What the research found".

**Owner request** (2026-12-05): "Why don't we remove the username requirement and use the email
address to replace the username and keep the display name. When we send the invite email they are
asked to provide a display name and set their password … I want us to purge all existing players
users names and make the email address replace it. If this causes any issues i want you to tell me.
I need to approve all changes on this one."

**Owner's wording notes** (by prompt): the email is just the "Email", never called a username, and the
pages and emails do not keep explaining that you sign in with it. A wrong sign-in says "The email or
password you entered is incorrect." Wherever a password is typed a second time, the label is
"Confirm password". Display name stays mandatory (it already is: `DisplayNames.rejectionReason`).

## What the research found

- `app_user` has `username` / `username_normalized` (unique) and `display_name` (not unique, at most
  12). `email` (V026) is nullable, not unique, unindexed. Accounts made with `arena-admin create`
  (the owner's, the test accounts) and some older ones have no email.
- **Hidden information (AGENTS HID-001/005):** the username reaches other players today in the
  lobby's player list, presence, invitations, room members and the deck-sharing candidates and
  recipients, and the sharing list shows it on screen. If the email took its place, every player's
  email would reach every other player. Every one of these must stop carrying it: other players see
  display names only.
- Sessions and linked Deck Builder computers are keyed by user id, so they survive. Games, the Hall,
  records and badges use display names only.
- Login, its throttle and sign-in events are keyed on the username. Deck sharing is "by username".
  The reset, password-changed and email-changed emails name the username.

## Decisions (by prompt)

1. **"A: Names unique"**: no two accounts share a display name, compared without regard to capitals
   (and trimmed). The join page and the Account page say "Someone already uses that name. Try
   another." If two accounts already share one, the switch stops and names them (decision 2's list),
   so the owner renames one first.
2. **"A: Fill them in first"**: Admin lists every active account with no email, an email another
   account shares, or a display name another account shares, and the owner fixes them there. The
   switch (the migration that makes email the sign-in) refuses to run while any remain, and the
   server says which. The owner is never locked out by it.
3. **"A: As today + confirm"**: the player (Account page) or an administrator (Admin) can change an
   email. A player's change takes effect only when they click a link sent to the new address (one
   use, one hour); until then nothing changes. An administrator's change takes effect at once. The
   old address is told either way. An email already used by another account is refused.
4. **"B: Rewrite to emails"**: Admin's sign-in activity and action history rows that name a username
   are rewritten to that account's email when the switch runs (rows naming no existing account keep
   their text).
5. **Pages** (v3, approved):
   - Create your account: **Email** (filled from the invitation, not editable), **Display name**,
     **Password**, **Confirm password**, CREATE ACCOUNT. No Username box.
   - Sign In: **Email**, **Password**; a wrong one says **"The email or password you entered is
     incorrect."**
   - Choose a New Password: the account's email above the boxes; **New password**, **Confirm
     password**.
   - Account page: "Username: … (doesn't change)" becomes **Email: …** with its change (decision 3);
     "New password again" becomes **Confirm password**.
   - The button's reminder says "confirm password" where it said "the password again".
   - Admin: the invitation hint becomes "They choose a display name and password."; account lists
     and records show the email where they showed the username.
   - Deck sharing picks a player from the list by display name (now unique); no username shown.
6. **Emails** (approved): the invitation is unchanged; the reset email drops "Your username is …";
   the password-changed email drops the username; the email-changed email (to the old address) says
   the email was changed to the new address; a new **Confirm your new email** message goes to a
   player's new address (decision 3).

## How it is built (for the builder; nothing here changes the decisions)

- A new migration (V003, V004, V013, V026 are applied and never edited): stop if any active account
  lacks an email or shares an email or a lowercased display name (naming them); otherwise set email
  NOT NULL with a unique index on its lowercased value, a unique index on lowercased trimmed display
  name, rewrite `sign_in_event` / `admin_action` usernames to emails (decision 4), and drop
  `username` / `username_normalized`. A refusal must leave the database as it was and the server
  must say why, in the log and on Admin.
- Decision 2's list on Admin must exist and be usable **before** the release that switches, so the
  owner can fix accounts on the live server: the switch ships in a later release than the list, or
  the server runs the list check at start-up and holds the switch until it passes. The builder
  proposes which; the owner decides before release.
- Login, its throttle and sign-in events use the normalised email (trimmed, lowercased:
  `Emails.normalize`).
- `arena-admin create` takes an email; the CI and e2e accounts get emails (`ci/local-stack.sh`,
  `frontend/e2e/match-accounts.json`, `helpers.ts signInAs`).
- No payload to a player other than the account itself carries an email or a username; the share
  and invite payloads name players by user id and display name.
- The Deck Builder receives `username` in the device-link reply today: drop it or replace it with
  the display name only after checking (read-only) whether `../Proxic_Deck_Builder` reads it; if it
  does, that half goes to the Deck Builder chat (ISO-002).

## Checks

- Migration tests: refuses with a missing, shared or case-different duplicate email, and with a
  duplicate display name, leaving the database unchanged; on a clean database it switches, rewrites
  the old rows and drops the username.
- Server tests: sign-in by email (any capitals, spaces trimmed), the new error, throttle keyed on the
  email; join without a username; display-name uniqueness on join and rename; email change by a
  player (link, one use, one hour) and by an admin; refusal of a used email; invitation refused for an
  email that already has an account.
- Hidden information: a test that reads every lobby, room, invitation and sharing payload sent to
  another player and finds no email and no username (HID-001/005).
- Pages: unit tests for the three pages, the Account page and Admin wording; the player-words check.
- Browser: every spec signs in by email; sharing by display name; a real-click run of invitation →
  create account → sign in → reset → change email with its confirmation, with screenshots.
- `node ci/preflight.mjs` before every push.
