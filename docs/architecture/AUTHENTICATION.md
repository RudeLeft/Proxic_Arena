# Authentication

How Proxic Arena decides who someone is, and what each decision is defended against.

What an identity may then do is `AUTHORIZATION.md`. When something does not work, go to
`docs/operations/troubleshooting/AUTHENTICATION.md`.

No password, token or secret value appears in this document, in the logs, or in any API response. Two exceptions: an invitation's link is in the answer to the administrator who made it, that once; and a new install's setup code is shown in its setup container's log, and is worth nothing once the first account is made.

---

## Identity

An account is a row in `app_user`:

```text
user_id              uuid, primary key
email                what the account signs in with; NOT NULL, stored trimmed and in
                     lower case, unique (app_user_email_key)
display_name         required, 1-12 characters, changeable by its owner and by an
                     administrator; unique, capitals and the spaces round it ignored
                     (app_user_display_name_key)
password_hash        PHC-encoded Argon2id (never the password)
role                 PLAYER | ADMIN      (CHECK constraint)
status               ACTIVE | DISABLED   (CHECK constraint)
```

There are **no usernames** (owner's choice). Other players only ever see an account's user id and display name. Its email goes only to the account
itself (`UserView.email`: "who am I", signing in, joining, a reset link's answers, a new install's setup, its own display-name change) and to administrators (the Admin
page's accounts list, `AdminAccountView`).

There is **no self-registration** (owner's choice). A new install's first account is made on its setup page ("A new install", below). After that an administrator creates an account, or **invites** a person: the Admin page emails a one-time
link, and shows it to the administrator once, to copy when it was not emailed (`AdminInviteRoutes`). The link lives 48 hours, only its SHA-256 is
stored, and it is dead once used, cancelled or replaced. It opens `/join`, where the person chooses a display name and password and signs in with the
invited address (`Invites.join`). An invitation to an address that is already an account's is refused (`Invites.hasAccount`).

### Email normalization

`SignInNames.normalize` (`auth/accounts/AccountRules.kt`) trims and lowercases with `Locale.ROOT` what is typed at sign-in; `Emails.normalize`
(`auth/links/Invites.kt`) does the same and checks the address's shape. The stored, normalized email carries the UNIQUE index, so
`Pat@Example.com` and `pat@example.com` are one account, and the database, not application code, guarantees it. `EmailAddresses.taken` and
`DisplayNames.taken` check first so a refusal has words ("Another account already uses that email.", "Someone already uses that name. Try
another."); the indexes make it true under a race.

`Locale.ROOT` is deliberate: under a Turkish locale `"I".lowercase()` is `"ı"`, so the server's locale would otherwise decide whether two addresses
collide.

### An account without an email

Every account has an email. This is a fail-safe for a very old database (an old backup, say), from before the migration that made emails compulsory
(`V045__email_sign_in_switch.sql`), which refuses to run while an account has none.

`Database.migrate` stops at V044, gives each account without an email a stand-in, `no-email-<user id>@proxic.invalid`
(`auth/accounts/NoEmailYet.kt`), warns in the log how many (`err=ACCOUNT_WITHOUT_EMAIL`), and goes on. Nobody else is affected and the server
starts. That person cannot sign in: they read the same "The email or password you entered is incorrect." as anybody, until an administrator gives the
account an address (Admin, Manage, Change Email Address) or the host does (`arena-admin set-email <the stand-in> <email>`; `list` shows it). Nothing
is ever emailed to a stand-in.

Two old accounts that share an email or a display name still stop V045, and the server does not start: which of the two keeps it is for a person to
say. That takes running version 1.110.0 once, whose Admin page lists them.

### Changing an email

**By the player**, on the Account page (`POST /api/auth/email`). It asks for the current password, checked and counted as the password change's is
(`PasswordCheck.proves`), and changes nothing yet: `ResetDesk.requestEmailChange` emails a link to the NEW address (`EmailChanges`, table `email_change`).

- The link is good once and for one hour; only the code's SHA-256 is kept; a newer request, any other change of the address, a password change or disabling the account ends it. At most one a
  minute and five a day.
- It opens `/confirm-email#<code>`, which posts it to `POST /api/auth/email/confirm` (open to a stranger, origin-checked and throttled like the reset
  page). Only then does the address change, and the old address is told what it became.

**By an administrator** (`PUT /api/admin/accounts/{id}/email`). It takes effect at once and ends any waiting link; the old address is told too.

An address another account uses is refused either way. With no email account set up, a player's change is refused in words and an administrator makes
it instead.

---

## Passwords

### Hashing

Argon2id via BouncyCastle (`PasswordHasher.kt`), a pure-JVM implementation, so there is no native library to ship or to break on a different base
image.

```text
memory       65536 KiB (64 MB)
iterations   3
parallelism  1
salt         16 bytes, fresh per hash, from SecureRandom
output       32 bytes
version      1.3 (0x13)
```

These are above OWASP's minimum Argon2id settings (its Password Storage Cheat Sheet lists equal-strength minimums such as 19 MiB with 2 passes, or
12 MiB with 3 passes, parallelism 1). Measured on the development machine: **median 99 ms** per hash. That is the intended cost: fast enough for a
person signing in, slow enough that an offline attacker pays for every guess. The Unraid host is slower, which is the safe direction.

A hash is stored in the standard **PHC string format**, which carries its own parameters:

```text
$argon2id$v=19$m=65536,t=3,p=1$<salt>$<hash>
```

So the cost can be raised later: an old hash still verifies under its own recorded parameters, and `needsRehash()` reports a hash weaker than
today's settings, which is then upgraded on the next successful login.

Passwords are worked out a few at a time (one per core, at least 2 and at most 8, 64 MB each), with no database connection held, and never take more
than a quarter of the server's memory, whatever the number of cores.

### Password rules

Minimum **12 characters**; maximum 1024; not only whitespace. Nothing else: no required symbol, no forced digit, no expiry. Composition rules push
people toward `Password1!` and away from length, which is the only property that reliably helps.

A new password is also refused when it is one too many people use (`CommonPasswords.kt`: fingerprints of the longer ones among the million most used,
whatever their capitals), or when it holds the person's own display name, their email's name, or "Proxic" (`PasswordHasher.rejectionReason`; a name of one or two letters counts for nothing). There is no
password history and no forced change, as NIST 800-63B and OWASP advise (owner's choice). A password chosen before these rules still signs in.

The maximum exists because Argon2 cost grows with input: without a bound, a multi-megabyte "password" is a free denial of service.

### Verification

Constant-time comparison (`MessageDigest.isEqual`).

A login for an unknown user still performs a **dummy hash**, so a missing account and a wrong password take the same time. Without that, response
timing alone tells which emails are accounts.

---

## Sessions

### Tokens

```text
generated   32 bytes (256 bits) from SecureRandom, base64url
stored      SHA-256 of the token, in user_session.token_sha256
sent        only in the session cookie, only to the browser
```

The database holds **only the hash**: a database dump, a backup on a NAS or a stray `pg_dump` does not hand anyone live sessions.

SHA-256 rather than Argon2 here is deliberate and is not a weaker choice: the token is a 256-bit random value with nothing to guess, and a session is
looked up on **every request**. A 100 ms hash per request would be a self-inflicted denial of service.

### Lifetime

```text
idle       7 days  — last_active_at must be within the window
absolute  30 days  — expires_at, regardless of activity
```

Both are enforced in the `authenticate` query itself, together with `revoked_at IS NULL` and `u.status = 'ACTIVE'`. One SQL statement decides it, so
there is no path that checks three of the four conditions and forgets the fourth.

A successful authentication updates `last_active_at`, which is what makes the idle window a sliding one.

### Which device

Signing in, joining, a password reset and a new install's setup each note what the browser says it is (`Device.kt`): a kind of device ("WINDOWS") and the browser's name. The
browser's own words are not kept, and no network address is. The Account page lists a player's own sign-ins with these ("Where You're Signed In") and
ends any one of them; an open game or lobby of it closes within 30 seconds. An account has at most 50; past that the one unused longest is signed out.

### Revocation

Sessions are **revoked, not deleted, while they matter**: `revoked_at` is set to a timestamp, and the cleanup sweep (below) deletes a row only 30
days after it expired. A deleted row answers no questions afterwards; a revoked one still shows that a session existed, when it started and when it
ended.

A session ends when: the user signs out (here, everywhere, or that one device on the Account page); the same browser signs in again; it is the one unused
longest and a 51st begins; the password changes (on the Account page, by a reset link or by `arena-admin
set-password`: every session, see below); an administrator disables the account or signs it out (Admin page or `arena-admin revoke-sessions`); a new
install's web address is saved (every session on the server); or either lifetime runs out.

---

## Cookies

```text
proxicarena_session   HttpOnly, SameSite=Lax, Path=/, Max-Age=30d
proxicarena_csrf      readable by JS, SameSite=Lax, Path=/, Max-Age=30d
```

`Secure` is set from `PROXIC_SECURE_COOKIES`, default **true**. The setting is false only in `docker-compose.local.yml` and
`docker-compose.ci.yml` (both plain HTTP on the machine itself). A new install does not read it: its cookies are not `Secure` until its web address is
saved ("A new install", below). Both are because a browser will not keep a `Secure` cookie delivered over plain HTTP: a local stack would otherwise
appear to sign you in and then immediately not know you. In production, Cloudflare terminates TLS and the flag stays on.

With `Secure` on, both names begin with `__Host-` (`__Host-proxicarena_session`). A browser keeps such a cookie only when it is `Secure`, for this host
alone and for `Path=/`, so no other address under the same domain can plant one. The server then reads only those names (`AuthCookies.kt`).

The session cookie is `HttpOnly` so that script cannot read it. The CSRF cookie is deliberately **not**, because the page must read it to echo it
back. That asymmetry is the whole mechanism, not an oversight.

The page also reads the CSRF cookie's presence as a **session hint** (`frontend/src/early/early.ts`): with it, a signed-in page's code, data and lobby
connection start beside `/api/auth/me` instead of after it. It is a hint, never an authorisation: the page still draws nothing until `/api/auth/me`
answers, and the server still refuses each of those requests without a session (a 404 for a signed-in file, a 401 for the data, the socket closed with
`VIOLATED_POLICY`). A visitor who never signed in has no CSRF cookie and asks for nothing more than the sign-in files and `/api/auth/me`.

Cookies are written with Ktor's default encoding rather than RAW. Ktor appends an `$x-enc=` marker either way (the live header reads `...;
SameSite=Lax; $x-enc=URI_ENCODING`); it is harmless, an attribute every browser ignores, and the value is untouched (`AuthRoutes.kt`).

---

## CSRF protection

Two independent gates on every mutating request (POST/PUT/PATCH/DELETE) made with a session:

1. **Double submit.** The CSRF token is in a readable cookie and must be echoed in the `X-CSRF-Token` **header**. A cross-site attacker can cause the
   cookie to be sent but cannot read it to set the header.
2. **Origin check.** The `Origin` header, when there is one, must be the configured origin **or the request's own Host over https** (over http too only where
   cookies are not `Secure`: `PROXIC_SECURE_COOKIES` is false, as on a PC, or a new install has no web address yet). On a new install the configured
   origin is the saved web address, or before that the address used at home. `Referer` is not read, and a
   request with no `Origin` passes this gate (the double submit still holds it).

The open POSTs (sign-in, joining by invitation, a password reset and confirming a new email) have no session and so no CSRF cookie yet; they get the
origin check and a throttle only. A new install has two more: `/api/setup` gets the origin check, and only its wrong codes are throttled;
`/api/setup/address-check`, which the server asks itself, has neither and takes a short question only. Signing out (`/api/auth/logout`) is behind both gates when it carries a session, or a page elsewhere could sign a
player out; without one it is a quiet success.

The header, never a query parameter: a token in a URL ends up in logs, referrers and browser history.

"Or its own Host" is needed because the app can be reached by several names and only one of them is configured. Without it
the application's **own** requests are refused with `BAD_ORIGIN`.

Failures answer `403` with `BAD_ORIGIN` or `CSRF_FAILED`.

- The server's test engine sends no `Origin` header, and a request without one passes the origin check, so an ordinary server test cannot see a fault
  there. After a change to the check, test it with the header set by hand and sign in once through a real browser.

## Browser protections

- Every response carries a Content-Security-Policy that lets the page load scripts, styles, fonts and connections from Arena itself only, and lets no
  other site put Arena in a frame. Never add `unsafe-eval`, inline scripts or another site's address to make a library work: pick a library, or a
  build of it, that runs without them. `unsafe-inline` is allowed for styles alone, because React writes style attributes.

## Login rate protection

In-process, keyed on `source + normalized email` (`LoginThrottle`):

```text
10 failed attempts per 15 minutes, for one email from one source
50 failed attempts per 15 minutes from one source, over every email
300 sign-ins of any kind per 15 minutes from one source
```

- A guess is counted before it is checked (`LoginThrottle.begin`), so guesses sent together count like guesses sent in turn. A success clears the
  counter, and a guess that could not be checked is given back.
- The source is `CF-Connecting-IP` (not on a new install until its web address is saved), else the TCP peer's address as written (`clientSource` in `AuthRoutes.kt`). Never the peer's name: a reverse DNS
  lookup of Docker's bridge address makes every local sign-in take about 1.1 s.
- The Account page's "current password" counts under the same key. The invitation, reset, email-confirmation and setup routes use the same throttle under
  keys of their own (a fixed name in place of the email).
- Keyed on the pair, not on the email alone, so that one attacker cannot lock a legitimate user out by failing logins against their name from
  elsewhere.
- An IPv6 source is its first half (/64): one home has all of them.
- The first refusal by each limit is written to the log and the Admin page's sign-ins, not every one after it.
- Expired entries are evicted rather than accumulating.
- An account is signed in on at most 50 devices; past that the one unused longest is signed out (`SessionPolicy.MOST`).
- A new email address ends the reset links sent to the old one (`EmailAddresses.set`).

In-process is honest about what it is: this is one server, and the limit is a brake on guessing, not a distributed defence.

---

## The endpoints

```text
POST /api/auth/login          email + password -> session
POST /api/auth/logout         ends this session (CSRF); quiet success if none
POST /api/auth/logout-all     ends EVERY session this user holds
GET  /api/auth/sessions       your own sign-ins: device, browser, last used, which is this one
DELETE /api/auth/sessions/{id} ends one of them (CSRF)
GET  /api/auth/me             who am I (204, empty, if nobody)
POST /api/auth/password       change password; revokes EVERY session
POST /api/auth/display-name   change display name
POST /api/auth/avatar         change avatar
GET  /api/auth/email          your email address
POST /api/auth/email          change it, with the current password: a link to the new address first
POST /api/auth/email/confirm  open: that link -> the new address; the old one is told
POST /api/auth/join/peek      open: is this invitation still live
POST /api/auth/join           open: an invitation -> an account and a session
POST /api/auth/reset/peek     open: is this reset link still live, and whose email
POST /api/auth/reset          open: a reset link -> a new password and a session
POST /api/setup               open, only on a new install: the setup code -> the first account and a session
POST /api/setup/address-check open, only on such a server: its answer to the address check
```

`/api/auth/me` answers an anonymous caller with 204 and nothing else, rather than 401: "nobody is signed in" is a normal answer to that question, the
page needs it on every load, and an empty answer tells a stranger nothing. Signed in, it (and signing in) names your avatar too (`UserView.avatar`),
so your own face is right before the lobby connection's list arrives.

**Why you were signed out.** The page knows a session ended from elsewhere by the CSRF cookie: signing out, signing out everywhere and changing your
password clear it, and a session revoked by another device leaves it. So a 204 with that cookie still there means "ended", and Sign In says "Your
session ended. Please sign in again." Any API's 401 makes the page ask `/api/auth/me` once more before it believes it: a wrong current password
answers 401 too, and that session lives.

**A password change revokes every session, including the one making the request.** A password is changed because it may be compromised, and leaving
other sessions alive would defeat the change. The account page says so before it happens, so being signed out does not look like a bug.

The change asks for the **current password** even though the caller is signed in, so a borrowed session is not enough to take the account. It is
checked without opening a session, and it is a password guess like any other: a wrong one counts against the same (address, email) throttle as
signing in, and past the limit the route gives sign-in's `429 TOO_MANY_ATTEMPTS` with `Retry-After` and logs `LOGIN_THROTTLED` (detail
`route=password`).

`/api/auth/logout-all` is what someone reaches for after using a shared computer. It needs a session, because "revoke everything" must name *whose*
everything, and the only trustworthy answer is the caller's own session, never an account named in the body. It reports how many sessions it ended, so
the page can say something true.

The login response never contains the token: it is set as a cookie and nowhere else, which a test asserts directly.

### Fetching ahead

- Page code is fetched ahead with `modulepreload` links, never `fetch()` (Safari's engine downloads it twice) and never `preload as=script` (Chrome's
  engine remembers a refusal, so the page would not load after signing in). Styles are fetched ahead only once the server has confirmed the session,
  because Safari's engine remembers a refused style.
- The game's code is fetched ahead while the player sits in a room, and nothing more is fetched ahead once Start Game is pressed. If the match does
  not start, fetching goes on.

## Administration

`arena-admin`, run inside the container:

```text
create <email> --name <display name> [--admin]
list
disable <email>
enable  <email>
set-password <email>
set-email <email> <new email>
revoke-sessions <email>
forget-web-address
```

Each command that needs a password prompts for it, twice; two that differ are refused as "The two passwords don't match." `--password-stdin` reads it
from stdin instead, which is the automation path: the first line, less its line break (`\n` or `\r\n`) and nothing else, so a passphrase's own spaces
are kept as signing in keeps them (`AdminTool.firstLine`).

- A password **given as an argument is refused**, not used with a warning: a warned-about password is still in shell history and in process listings,
  and the account would exist with a compromised password. The guard matches `--password` and `--password=<value>` only, so it must not refuse
  `--password-stdin`.
- `set-password` and `revoke-sessions` both end every session for that user. `set-password` is the break-glass for whoever runs the server, for an
  account with no working email; the everyday reset is the emailed link (below).
- `set-email` changes an account's email (nobody is emailed), and gives a real one to an account that has only a stand-in ("An account without an
  email", above).
- The **last active administrator cannot be disabled**. Locking everyone out of account management would otherwise require a database session to undo.
- The tool returns a result value rather than calling `exitProcess`, so its behaviour is testable in-process.

- `forget-web-address` is for a new install whose saved address no longer works ("A new install", below).

On a server set up by hand the first administrator is created this way (Step 5 of `docs/operations/UNRAID_INSTALL.md`).

### A new install

A server started from the files in `install/` (`README.md`) has `PROXIC_HOME_INSTALL=true`. No other server has any of this: without the setting the
routes are not mounted, and the address and the cookies are what the settings say. The code is `server/.../setup` and `start/SetupWiring.kt`.

- **Secrets.** `install/first-start.sh` runs once at each start, with no network, and makes what is missing: the database's password, the session
  secret and the setup code. Each is in a folder that only the program needing it can read, and reaches it as a file (`POSTGRES_PASSWORD_FILE`,
  `PROXIC_SESSION_SECRET_FILE`, `PROXIC_SETUP_CODE_FILE`), never as a setting `docker inspect` would show.
- **The first account.** While there is no account, every page leads to `/setup`. `POST /api/setup` makes an administrator, given the code (12 random
  letters and numbers, shown only in the setup container's log; the Windows file reads it there and opens `/setup#<code>`, so the page has it filled in). Wrong codes are slowed as wrong passwords are; the right one never is, so
  nobody's guesses keep the owner out. The account table is locked while it
  is made, so two people pressing at once make one account. Then the code's file is deleted and the page is closed for good.
- **At home, before a web address.** Sign-in works over plain http, with cookies that are not `Secure` (a browser would drop them), and links name the
  address an administrator last used, never `localhost` (which only the machine itself can open) once another is known, and never one a stranger's request named. Anybody on that network could read the traffic (owner's choice, Decision 189).
  `CF-Connecting-IP` is not believed until then either: with no tunnel, anybody could send it to get around the limits on guessing.
- **The web address.** `PUT /api/admin/web-address` takes an https name. The server first asks that address a question over https that only it can
  answer (`AddressCheck`), so a mistyped address, another server or a tunnel that changes the name is refused. Saving ends every sign-in, since each
  had crossed the network unencrypted. From then on cookies are `Secure` and `__Host-`, requests from a page read over plain http are refused, and pages opened
  at the old address lead to the new one.
- **If the address is lost** (the tunnel is gone), `arena-admin forget-web-address` and a restart let people sign in at home again.

---

## Expired-session cleanup

A background sweep every 6 hours (`SessionMaintenance`) deletes `user_session` rows **30 days past expiry** and evicts stale throttle entries. It also
deletes old sign-in records, and reset, email-change and invitation links 30 days after they ended. The first run is 5 minutes after boot, because
startup is the busiest moment the server has.

It is housekeeping, not security: `authenticate` already refuses expired, revoked and disabled sessions, so if the sweep stopped running the only
consequence would be a larger table. Rows are kept long past expiry on purpose: the row is the record that the session existed.

The sweep catches its own exceptions, because `scheduleWithFixedDelay` silently stops rescheduling a task that throws: one transient database error
would otherwise end cleanup for the lifetime of the process.

- "Last seen" is one database expression, used by the Lobby and Admin alike: the latest of the player's session activity, their last sign-in and the
  time kept with the account. Anything that deletes sessions or sign-in rows first saves that time to the account, in the same transaction
  (`LastSeen.keepSessions`, `keepSignIns`), so it is never lost (owner's choice).
- No timed clean-up deletes game results, the Hall's history, imported decks, accounts or Admin's record of who did what. Only a person removes those:
  a player deletes their own deck, and Admin's purge removes games or starts fresh. Admin's record is never deleted (owner's choice).

## The authenticated WebSocket

`/ws/user`:

- The **session cookie authenticates the upgrade**. No cookie, an unknown token and a revoked token are all closed identically with
  `VIOLATED_POLICY`. Before the cookie, the upgrade's `Origin` must pass the same check as a mutating request; a foreign one is closed with
  `VIOLATED_POLICY` too (`socketPrincipal`, `auth/signin/AuthGates.kt`, which the game socket uses as well).
- The `HELLO` frame carries `connectionId`, `userId` and `displayName`: identity only, never an email. Never the token, and never a statement of what
  the user may do: authorization is decided server-side per action, never read back from a client.
- **Authorised at connect is not authorised now.** The receive loop's 30-second timeout doubles as a revalidation clock: the token is re-resolved from
  the database and the session id compared, so a revoked session ends a connection that is already open. Revocation that only refused *new* connections
  would leave the live one, the dangerous one, untouched.
- Logs carry connection id, session id and user id. Never the token: logs are copied, shipped and kept.

`/api/version` and `/api/system/status` need a session (`auth/signin/SignedInGate.kt`).

### Slow work stays off the request threads

- **Every session check**, the sockets' included, runs on the IO threads (`auth/signin/AuthGates.kt`, `authenticateOffLoop`; `SessionsOffLoopTest`). A
  socket's handler runs on its connection's event loop, shared with live games' sockets, and a check is a query plus a commit of `last_active_at`: on a
  slow disk the lobby sockets' 30-second re-checks would hold both seats' game sockets silent for seconds.
- **So does every `/api` route**: the whole handler runs on the IO threads (`SlowWork.kt`, `onSlowThreads`, mounted once on `/api`; `SlowWorkTest`), and
  the lobby socket hands its queries over the same way (`slowWork`).

### A change of several saves is one job

A new password, the reset links it cancels and the sessions it ends are saved together or not at all, as are disabling an account and spending a reset
link (`Transactions.kt`, `inTransaction`, the server's only transaction; `OneJobTest`, `TransactionsTest`).

---

## Password reset by email

An administrator presses **Send Password Reset** on the Admin page; Arena emails the account's address a link (`/reset#<code>`) and the player chooses
their own password. The Admin page has no way to set a password, and never shows the link (owner's choice).

- The code is a 32-byte random token; only its SHA-256 is stored (`password_reset`), and it rides after `#`, out of every log.
- One use, one hour. A newer reset, any password change, a change of email or disabling the account ends it.
- At most one reset email per account per 5 minutes, and 5 a day. A link whose email failed is deleted, so it neither works nor counts.
- If a second reset or email-change message cannot be sent, the link before it works again.
- `POST /api/auth/reset/peek` and `POST /api/auth/reset` are open to a stranger (the gate lets them through) with the join page's origin check and
  throttle; every bad link gets the same `410 RESET_INVALID`.
- The reset page shows the account's email above the boxes (`POST /api/auth/reset/peek` answers `{"email": …}`); the reset email itself does not name
  the account. The emails are `AccountEmails` (`auth/mail/AccountEmails.kt`).
- A new password ends every session, signs the player in, ends a waiting email change, and emails "Your password was changed". A change on the Account
  page sends that notice too, and so does `arena-admin set-password` when an email account is set up; a notice that cannot be sent never undoes the
  change.
- When an administrator is made a player or disabled, the invitations they sent and nobody has used end with it (owner's choice).
- TEST ONLY: with `PROXIC_TEST_MAIL_DIR` set (only `docker-compose.local.yml` and `docker-compose.ci.yml` name it, empty unless the shell sets it;
  `scripts/records/check-test-switch.py` keeps it out of production), every email is written to that folder as a text file instead of being sent
  (`TestMailer`, `auth/mail/TestMailer.kt`), once an email account is set up, so a real-click run can follow a confirmation or reset link.

---

## What is deliberately not here

- No open self-registration (only by invitation, or a new install's setup code for its first account), no password reset a player can start (the sign-in page says to ask the person who runs the Arena; an administrator sends the link), no "remember me", no signing in through
  OAuth (Discord's OAuth only links a Discord account to a signed-in player), no second factor.
- No device tokens.
- No account lockout: a throttle, not a lock, so a user cannot be locked out by someone else failing logins at their name.
- No HSTS from this server: Cloudflare owns it (see `SecurityHeaders.kt`).

---

## What gets logged

Fourteen event types, all written through one function (`authEvent`, `AuthEvents.kt`), so there is a single place to get this wrong:

```text
LOGIN_SUCCESS     LOGIN_FAILURE     LOGIN_THROTTLED
LOGOUT            LOGOUT_EVERYWHERE
PASSWORD_CHANGED  DISPLAY_NAME_CHANGED (detail by=self, or
                   by=<admin email> from the Admin page)
SESSION_REVOKED   (an administrator ends someone's sessions: the
                   Admin page's sign-out, arena-admin revoke-sessions; or a
                   player ends one of their own on the Account page,
                   detail from=account-page)
USER_CREATED      USER_DISABLED     USER_ENABLED
ROLE_CHANGED      (the Admin page; detail role=ADMIN or PLAYER)
ADMIN_PASSWORD_RESET (arena-admin set-password; PASSWORD_CHANGED too)
EMAIL_CHANGED     (a confirmed link, detail by=self; the Admin
                   page or arena-admin, detail by=<who>)
```

A session that expires has no event: it is simply not found, and telling it apart from a bad token would take a second query on every request.

One line, fixed shape, so it greps:

```text
auth event=LOGIN_FAILURE result=FAILURE account=p***@example.com
```

The request id, connection id, session id and user id ride in the MDC rather than the message, so they appear on every line in a request's scope
without each call site passing them.

**Never written:** the password (not even its length), the raw session token, the CSRF token, the password hash. The session **id** is fine and is
logged; the **token** is not.

The attempted name on a failure is recorded, because a brute-force attempt is illegible without it. In the log it is hidden like every address (below):
its first letter and where it is from, or the first letter alone when what was typed is not an address. Admin's Sign-Ins page shows the player's name, or the whole
address typed when no account has it; anything typed that is not an address (it may be a password) is kept nowhere and shown as "(not an email)".

**No whole email address is in the log** (owner's choice). `LogAddresses.kt` writes every one as `p***@example.com`, on every line the server puts out:
its own, an exception's message and stack trace (the database and the mail library name addresses in theirs), an error nothing caught, and the lines a
player's report carries (`report/RecentLogLines.kt`). It is done where lines leave (`AddressHidingEncoder` in `logback.xml`), so a new log line cannot
forget it. `LogAddressesTest` runs every flow that handles an address and reads what came out.

The account-changing events are emitted where the change is made (created and password changed by `Accounts`, disabled and enabled by
`AdminAccounts.setStatus`), not by the routes, so the admin CLI and the pages cannot forget them: one `PASSWORD_CHANGED` per change, wherever it was made. The Admin page's enable, disable, role change and sign-out
write their own rows (`AdminAccounts`) and record their events there, beside the `admin_action` row that says who did it (`AuthEventsTest`).
