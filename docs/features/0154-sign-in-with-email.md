# 0154 — Sign in with an email address; usernames removed

**Status:** **Approved by the owner 2026-12-05 (by prompt)**: canvases
`local/canvases/email-sign-in-pages.html` (the issues and decisions), `local/canvases/email-sign-in-v3.html`
(the approved pages and emails; v2 and v3 carry the owner's wording changes). Research notes: the
code map of 2026-12-05 summarised under "What the research found". *(2026-12-06, a documentation
check: released in 1.86.0 with spec 0153; tag v1.86.0, 7bbf098e.)*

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

## As built (2026-12-05)

**The switch, and why it cannot lock anybody out (decision 2).** Two migrations:

- `V044__email_sign_in_prepare.sql` always runs and can fail on no data: the username columns become
  optional (new accounts have none), the table `email_change` (decision 3), and the view
  `email_sign_in_blocker` (one row per account and reason: `NO_EMAIL`, `SHARED_EMAIL`, `SHARED_NAME`;
  emails and names compared trimmed and in lower case). It is the one definition both Admin and the
  switch read, so they cannot disagree. Disabled accounts count too: the switch's NOT NULL and
  unique indexes cover every row (decision 2 says "active"; a disabled account with no email would
  still block the index, so Admin lists it with a "Disabled" tag).
- `V045__email_sign_in_switch.sql` is the switch. Its first statement raises while the view has a
  row, naming the display names and reasons; PostgreSQL runs a migration in one transaction, so a
  refusal leaves the database exactly as it was and Flyway records nothing (`EmailSwitchTest`,
  four refusal cases). Otherwise: emails trimmed and lower-cased, `email` NOT NULL with a unique
  index, display names unique (`lower(trim(display_name))`), `sign_in_event` and the
  account-targeted `admin_action` rows rewritten from usernames to that account's email (decision
  4; rows naming no account, and room, "email", "belt" and "server" targets, keep their text), and
  `username` / `username_normalized` dropped.

**Design chosen: a start-up hold, plus the migration's own refusal.** A refusing Flyway migration
does not stop this server from starting (`Application.kt` logs "migration failed; continuing
degraded"), but it would log a failed migration at every start and hold every later migration
behind it without a word. *(2026-12-06, maintenance (owner, by prompt: "Stop with a clear
error"): a failed migration now stops the server with one line, "Database update failed: ...";
the hold below is unchanged, since a held V045 is not a failure.)* So `Database.migrate` asks first: when V045 is pending it applies
everything up to V044, reads `EmailSwitch.blockers`, and while the list has a row logs one line
("email sign-in is not switched on yet: six accounts to fix on the Admin page first: Ash (no
email); ...", display names only, never an email) and starts normally. While held, nobody is locked
out: `findForLogin` (`auth/accounts/Accounts.kt`) matches a typed email only when exactly one account has it,
and a name with no "@" as the username it was; `EmailSwitch.switched` asks the database on each
sign-in until it has seen the switch. Admin's Accounts tab shows the list ("Before Email Sign-In",
carried in `GET /api/admin/accounts` as `beforeEmailSignIn`, so the page reads nothing more). Each
fix on Admin (Change email, Change display name) and `arena-admin set-email` calls
`EmailSwitch.tryNow`, which runs V045 the moment the list is empty: **no restart, no second
release**. V045 still checks the same view itself, so a switch started any other way cannot lock
anybody out either. Migrations after V045 wait with it while it is held (a future spec's migration
on a held server would wait until the owner finishes the list).

**Release-plan proposal (the owner decides).** One release is safe: on update, the live server holds
the switch, keeps everyone signing in as today (with the Sign In box now labelled "Email": accounts
with no email type their old sign-in name into it), and Admin lists what to fix; the switch happens
when the last fix is saved. Before the update, the owner can read which accounts will be listed
with `arena-admin list` (it shows "(no email)") and decide whether to fix some first from today's
Admin. The alternative (the list in one release, V045 in the next) is not needed with the hold, and
would ship the same code twice.

**Owner, by prompt, 2026-12-05:** pages as built, "Approve the pages". Release plan: "Everyone on the
live server has an email address"; disabled accounts: "There are no disabled accounts on the live
server". So one release; the hold is a safety net only (it would still hold if two live accounts
share an email or a display name, case and spaces ignored).

**Who stopped receiving a username (and never receives an email)** (HID-001):
`lobby/LobbyHub.kt` `PresenceEntry` (no username field); `lobby/LobbyMessages.kt` `PRESENCE`,
`PRESENCE_JOINED` / `PRESENCE_LEFT`, `INVITED.from`, `CHAT.from`; `lobby/DirectoryMessages.kt`
`PLAYERS`; `lobby/AccountNames.kt`; `lobby/InvitationDesk.kt` (invitation and ask-to-join senders);
`room/Rooms.kt` `RoomMember`, `room/RoomView.kt` `RoomMemberView`, `room/RoomStore.kt`;
`deck/depot/DeckSharing.kt` `ShareCandidate` (now `userId` + `displayName`) and `ShareRecipient`,
`deck/depot/DeckRoutes.kt` `ShareRecipientView` / `ShareRequest` (sharing by `userId`); and the account's
own `HELLO` frame (`auth/signin/UserSocket.kt`). Admin sees emails where it saw usernames
(`AdminAccountView`, `AdminComputerView`, `SignInView.email`, reports' `email`); its sentences use
display names. The Deck Builder's device-link reply (`auth/DeviceRoutes.kt` `DeviceUserView`) keeps a
`username` field carrying the display name: **Deck Builder 1.4.8 reads it** (read-only check of
`Proxic_Deck_Builder/mtgdb/arena/connection.py` `link_device`: `user["username"]` is required, a
missing one is "Proxic Arena sent an answer this version cannot read"; `ui/arena_connection.py`
shows it when there is no display name). Dropping it is the Deck Builder chat's half (ISO-002).

**Files.** Server: `auth/accounts/Accounts.kt` (`User.email`, `SignInNames`, `DisplayNames.taken` and
`TAKEN`, `AccountRefused`, `createUser(email, password, role, displayName)`, `findByEmail`,
`passwordMatches`, `findForLogin`), `auth/EmailSwitch.kt`, `auth/links/EmailChanges.kt`,
`auth/accounts/EmailAddresses.kt` (`set` refuses a used address, `taken`, `usedByAnother`),
`auth/signin/AuthRoutes.kt` (`LoginRequest.email`, the new error), `auth/signin/LoginThrottle.kt`,
`auth/signin/SignInLog.kt`, `auth/links/Invites.kt` / `InviteRoutes.kt` (join without a username;
`Invites.hasAccount`), `auth/links/PasswordResets.kt` (`ResetDesk.requestEmailChange`, `emailChanged`,
`confirmLinkFor`; reset peek returns the email), `auth/links/ResetRoutes.kt`, `auth/accounts/AccountRoutes.kt`
(`POST /api/auth/email` sends a link, `POST /api/auth/email/confirm`), `auth/signin/SignedInGate.kt`,
`auth/mail/AccountEmails.kt` (approved wording; `confirmEmail`), `auth/accounts/Renames.kt`, `auth/accounts/AdminTool.kt`
(`create <email> --name`, `set-email`), `auth/signin/AuthEvents.kt` (`account=`, `EMAIL_CHANGED`),
`auth/mail/Mailer.kt` (`TestMailer`, `mailerFor`), `Database.kt`, `ServerConfig.kt` (`testMailDir`),
`admin/AdminEmailSwitch.kt`, `admin/AdminAccounts.kt`, `AdminRoutes.kt`, `AdminResetRoutes.kt`,
`AdminRenameRoutes.kt`, `AdminComputers.kt`, `AdminInviteRoutes.kt`, `AdminPurge*.kt`,
`report/*`, `match/launch/TestDeals.kt` (by email). Pages: `LoginPage.tsx`, `JoinPage.tsx`,
`ResetPage.tsx`, `ConfirmEmailPage.tsx` (new, `/confirm-email`), `AccountPage.tsx`,
`AccountEmail.tsx`, `AdminPage.tsx` (`BeforeEmailSignIn`), `AdminInvites.tsx`, `AdminReports.tsx`,
`AdminRecords.tsx`, `DecksPage.tsx`, `fieldChecks.tsx`, `auth.ts`, `admin.ts`, `lobby.ts`,
`decks.ts`, `shell/base.css`. Bootstrap: `ci/local-stack.sh`, `.github/workflows/ci.yml`,
`frontend/e2e/match-accounts.json` (name, email, password), `frontend/e2e/helpers.ts` (`emailOf`,
`signInAs` by email), `.env.example`, `scripts/phase5-acceptance.mjs`.
*(2026-12-22, a documentation check: spec 0246 (Decision 108) removed `auth/EmailSwitch.kt`,
`admin/AdminEmailSwitch.kt`, the start-up hold, the `beforeEmailSignIn` answer and Admin's "Before
Email Sign-In" box; an account still without an email is given an unusable address before V045 by
`auth/accounts/NoEmailYet.kt`. `scripts/phase5-acceptance.mjs` was deleted 2026-12-19 by the owner's
Decision 111 list, in 1.111.0.)*

**A TEST ONLY switch, added for the real-click run:** `PROXIC_TEST_MAIL_DIR` (in
`docker-compose.local.yml` only, empty unless the shell names a folder; `scripts/check-test-switch.py`
keeps it out of production): once an email account is set up, every email is written to that folder
instead of being sent, so a run can follow a confirmation link.

**Results (2026-12-05).**
- Server (the preflight's three parts): 1,089 tests, 0 failed, 40 skipped (the skips CI makes too), with the new
  `auth/mail/EmailSwitchTest.kt` (4 refusal cases leaving the database unchanged, the hold through
  `Database.migrate` with the log line and Admin's list, sign-in while held, the live switch on the
  last fix; a clean database switching, rewriting the old rows and dropping the usernames),
  `auth/links/EmailChangeTest.kt` (link to the new address, nothing changes until clicked, one use, one
  hour, replaced by a newer one, ended by an administrator's change, refused when in use, the old
  address told, limits), `admin/AdminEmailSignInTest.kt` (the hold and the switch through the real
  server, an administrator's change at once, names and emails unique on Admin), and
  `lobby/LobbySocketTest` "no lobby, room, invitation or chat payload carries anyone's email or a
  username" (host, guest and a bystander). **Bites (TEST-004):** the hold test failed while
  `Database.migrate` compared Flyway's version "045" with "45" as text (the hold never held; fixed to
  compare versions); the hidden-information test failed, alone, with an email put into
  `INVITED.from`.
- Pages: vitest 178 files, 2344 tests green, with `email0154pages.test.tsx` (the three pages, the
  Account page, the confirmation page, Admin's list and invitation hint); tsc, eslint, prettier;
  `check-wording.py --source` 0 hits.
- Real-click run on stack D (`PROXIC_TEST_MAIL_DIR`, Edge, 1920x1080): invitation emailed → Create
  Your Account (Email filled in and not editable, Confirm password) → signed in → signed out → a
  wrong password ("The email or password you entered is incorrect.") → signed in with the email typed
  in capitals → Admin's reset (the email names no username) → Choose a New Password (the email above
  the boxes) → the Account page's Change (a link to the new address; the email unchanged) → the link
  → "Your Proxic Arena email is now ..." → the old address told → the new email signs in, the old one
  is refused. Screenshots in the owner's `local/notes/p0154/` (1 to 6, and the Admin invitation
  hint). Found and fixed on the way: an address typed into the Account page's box before the page had
  read the current one was overwritten by it.
- Stack data: stacks B, C and D (23, 7 and 11 accounts) each started held ("six accounts to fix":
  the test accounts had no email; every account other runs had made by invitation already had its
  own email and name); `ci/local-stack.sh`'s `set-email` gave the six theirs with the server
  running, and the last one switched each stack (schema 045), as designed. No volume was removed.
- Preflight (`node ci/preflight.mjs --stacks b,c,d --base origin/main`): run 1 stopped at the gate on
  a timeout in an untouched vitest file (`battlefield/motion.test.ts` F-0106-A, 5,015 ms with the
  machine busy; passes alone 3 of 3; recorded in ROADMAP's flake list). Run 2: the gate passed, and
  the browser specs 184 passed, 1 failed, 7 skipped (none CI would not make), speed specs 16 of 16;
  the failure was this spec's own new check in `admin.spec.ts` (the owner's invitation sentence
  shows only with an email account, and the test stacks have none), fixed and re-run with
  `auth.spec.ts`: 29 of 29. Run 3 (with that fix): the gate passed; browser 179 passed, 5 failed on
  three stacks within a few minutes of each other (blank pages, an asset never answered; recorded in
  ROADMAP's flake list), speed 16 of 16; the five files then passed alone, 33 of 33. Run 4: the gate
  passed; browser 182 passed, 3 failed (blank pages again; the trace shows the server answering
  sign-in in 4.2 s and "who am I" in 11.2 s, and 25 page files never answered), speed 16 of 16; the
  two files passed alone (10 of 10). Run 5 stopped at the gate on this file's own line numbers in
  the new flake row (EVID-006; pinned). **Run 6, on a754d3f3 with a clean tree: PASSED** *(2026-12-06, a documentation check: a754d3f3 is on no branch; rebased onto spec 0153's commits, the same change is 1a5eb598 on main)* in 54 min:
  the whole gate (server tests in three parts, worker tests both orders, tsc, eslint, prettier,
  vitest, vite build, every script check), browser 185 passed, 0 failed, 7 skipped (all CI's own),
  speed specs 16 of 16.
