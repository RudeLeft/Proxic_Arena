# Authentication

PHASE_03 §3.152. How Proxic Arena decides who someone is, and what
each decision is defended against.

Authorization — what an identity may then do — is
`AUTHORIZATION.md`. When something does not work, go to
`docs/operations/troubleshooting/AUTHENTICATION.md`.

No password, token or secret value appears in this document, in the
logs, or in any API response.

---

## Identity

An account is a row in `app_user` (migration `V003__accounts.sql`;
`email` added by spec 0026's `V026__password_reset.sql`; changed by spec 0154's `V044__email_sign_in_prepare.sql` and
`V045__email_sign_in_switch.sql`):

```text
user_id              uuid, primary key
email                what the account signs in with (spec 0154); NOT NULL,
                     stored trimmed and in lower case, unique (app_user_email_key)
display_name         required, 1-12 characters (spec 0041), changeable by its owner
                     and by an administrator (spec 0041 Amendment 3);
                     unique, capitals and the spaces round it ignored
                     (app_user_display_name_key, spec 0154 decision 1)
password_hash        PHC-encoded Argon2id (never the password)
role                 PLAYER | ADMIN      (CHECK constraint)
status               ACTIVE | DISABLED   (CHECK constraint)
```

There are **no usernames** since spec 0154 (owner, 2026-12-05): V045
drops `username` and `username_normalized`. Other players only ever see
an account's user id and display name; its email goes only to the
account itself (`UserView.email`: "who am I", signing in, joining, a
reset link's answers, its own display-name change) and to
administrators (the Admin page's accounts list, `AdminAccountView`).

There is **no self-registration**. Accounts exist because an
administrator created them (§3.106) or, since spec 0014 (owner,
2026-10-25), **invited** them: the Admin page emails a one-time link (and shows it to the
administrator once, to copy when it was not emailed; `AdminInviteRoutes`) (48
hours, only its SHA-256 stored, dead once used, cancelled or replaced)
that opens /join, where the person chooses a display name and password
and signs in with the invited address (`Invites.join`). An invitation to
an address that is already an account's is refused (`Invites.hasAccount`).
§3.112 still holds: joining needs a live invitation.

### Email normalization

`SignInNames.normalize` (`auth/Accounts.kt`) trims and lowercases with
`Locale.ROOT` what is typed at sign-in; `Emails.normalize`
(`auth/Invites.kt`) does the same and checks the address's shape. The
stored, normalized email carries the UNIQUE index, so
`Pat@Example.com` and `pat@example.com` are one account, and the
database — not application code — is what guarantees it.
`EmailAddresses.taken` and `DisplayNames.taken` check first so a
refusal has words ("Another account already uses that email.",
"Someone already uses that name. Try another."); the indexes make it
true under a race.

`Locale.ROOT` is deliberate: under a Turkish locale `"I".lowercase()`
is `"ı"`, so the server's locale would otherwise decide whether two
addresses collide.

### An account without an email (spec 0246)

Every account has had an email since V045 (spec 0154), which refuses to
run while one has none. The server once held V045 back for such a
database and let people sign in with their old names meanwhile; the
owner's server has long been past it, and spec 0246 removed that.

What is left is a fail-safe, for a database from before V045 (an old
backup, say). `Database.migrate` stops at V044, gives each account
without an email a stand-in, `no-email-<user id>@proxic.invalid`
(`auth/NoEmailYet.kt`), warns in the log how many
(`err=ACCOUNT_WITHOUT_EMAIL`), and goes on. Nobody else is affected and
the server starts. That person cannot sign in: they read the same "The
email or password you entered is incorrect." as anybody, until an
administrator gives the account an address (Admin, Manage, Change email
address) or the host does (`arena-admin set-email <the stand-in>
<email>`; `list` shows it). Nothing is ever emailed to a stand-in.

Two old accounts that share an email or a display name still stop V045,
and the server does not start: which of the two keeps it is for a person
to say. That takes version 1.110.0 once, whose Admin page lists them.

### Changing an email (spec 0154 decision 3)

A player's change on the Account page (`POST /api/auth/email`) changes
nothing yet: `ResetDesk.requestEmailChange` emails a link to the NEW
address (`EmailChanges`, table `email_change`: one use, one hour, only
the code's SHA-256 kept, a newer request or any other change of the
address ends it; at most one a minute, five a day). The link opens
`/confirm-email#<code>`, which posts it to `POST /api/auth/email/confirm`
(open to a stranger, origin-checked and throttled like the reset page);
only then does the address change, and the old address is told what it
became. An administrator's change (`PUT /api/admin/accounts/{id}/email`)
takes effect at once and ends any waiting link; the old address is told
too. An address another account uses is refused either way. With no
email account set up, a player's change is refused in words and an
administrator makes it instead.

---

## Passwords

### Hashing

Argon2id via BouncyCastle (`PasswordHasher.kt`) — a pure-JVM
implementation, so there is no native library to ship or to break on
a different base image.

```text
memory       65536 KiB (64 MB)
iterations   3
parallelism  1
salt         16 bytes, fresh per hash, from SecureRandom
output       32 bytes
version      1.3 (0x13)
```

These are above OWASP's minimum Argon2id settings (its Password
Storage Cheat Sheet lists equal-strength minimums such as 19 MiB with
2 passes, or 12 MiB with 3 passes, parallelism 1; checked 2026-12-07 --
until then this line called them "the OWASP-recommended" settings).
Measured
2026-10-16 on the development machine (`PasswordHasher`'s benchmark
note): **median 99 ms** per hash (89/91/99/100/103 ms), which is the
intended cost — fast enough for a human signing in, slow enough that an
offline attacker pays for every guess. The Unraid host is slower, which
is the safe direction (corrected 2026-11-18: the sentence had two
"which is" clauses run together).

A hash is stored in the standard **PHC string format**, which carries
its own parameters:

```text
$argon2id$v=19$m=65536,t=3,p=1$<salt>$<hash>
```

That matters for raising the cost later: an old hash still verifies
under its own recorded parameters. `needsRehash()` reports a hash
weaker than today's settings (§3.105), so one can be upgraded on the
next successful login rather than invalidating everyone's password.

### Password rules

Minimum **12 characters**; maximum 1024; not only whitespace. Nothing
else — no required symbol, no forced digit, no expiry. Composition rules push people
toward `Password1!` and away from length, which is the only property
that reliably helps.

The maximum exists because Argon2 cost grows with input: without a
bound, a multi-megabyte "password" is a free denial of service.

### Verification

Constant-time comparison (`MessageDigest.isEqual`).

A login for an unknown user still performs a **dummy hash**, so a
missing account and a wrong password take the same time. Without
that, response timing alone enumerates valid emails.

---

## Sessions

### Tokens

```text
generated   32 bytes (256 bits) from SecureRandom, base64url
stored      SHA-256 of the token, in user_session.token_sha256
sent        only in the session cookie, only to the browser
```

The database holds **only the hash** (§3.21): a database dump, a
backup on a NAS or a stray `pg_dump` does not hand anyone live
sessions.

SHA-256 rather than Argon2 here is deliberate and is not a weaker
choice: the token is a 256-bit random value with nothing to guess,
and a session is looked up on **every request**. A 100 ms KDF per
request would be a self-inflicted denial of service.

### Lifetime

```text
idle       7 days  — last_active_at must be within the window
absolute  30 days  — expires_at, regardless of activity
```

Both are enforced in the `authenticate` query itself, together with
`revoked_at IS NULL` and `u.status = 'ACTIVE'`. One SQL statement
decides it, so there is no path that checks three of the four
conditions and forgets the fourth.

A successful authentication updates `last_active_at`, which is what
makes the idle window a sliding one.

### Revocation

Sessions are **revoked, not deleted, while they matter** — `revoked_at`
is set to a timestamp; the cleanup sweep (below) deletes a row only 30
days after it expired. A deleted row answers no questions afterwards; a revoked
one still shows that a session existed, when it started and when it
ended.

A session ends when: the user signs out (here, or everywhere), the
password changes (on the Account page, by a reset link or by
`arena-admin set-password`: every session, see below), an administrator
disables the account or signs it out (Admin page or `arena-admin
revoke-sessions`), or either lifetime runs out.

---

## Device tokens (spec 0021)

A second kind of credential, for the Proxic Deck Builder on a player's
computer. The Deck Builder is not a browser: it cannot hold the session
cookie or answer the CSRF check, and it must never be given the
player's password.

- **Linking.** Signed in, the Account page makes a one-time code
  (`POST /api/auth/device-codes`): 8 characters from an alphabet without
  look-alikes, shown as `K7QX-M4PD`, good for 10 minutes and one use. A
  new code replaces the player's last unused one. The Deck Builder sends
  it to `POST /api/auth/device-link`, open to a caller with no session
  (as signing in, an invitation's sign-up page, a reset link's page and
  a new email's confirmation link are), throttled like signing in,
  and every wrong, used or expired code gets the same 410. The answer is
  a 256-bit token, given once, with who it was linked as
  (`DeviceUserView`, `auth/DeviceRoutes.kt`). Spec 0154: that still has
  a `username` field, because the Deck Builder (1.4.8) refuses an answer
  without one; it carries the display name, and nothing in the answer is
  an email. Dropping it is the Deck Builder's half.
- **Kept as hashes.** Codes and tokens are stored only as SHA-256s, as
  session tokens are; a copy of `device_code` and `device_link` opens
  nothing.
- **Its routes.** A token is sent as `Authorization: Bearer` and is read
  by `GET /api/deck-rules` and, since spec 0022, the Deck Builder's own
  routes under `/api/deck-builder/`: its deck names, which pictures its
  decks already hold, and sending a deck (the browser import's pipeline,
  owned by the token's account). Every other route ignores the header,
  so a token cannot play, join a room, share or delete a deck, or change
  the account. The `/api/deck-builder/` routes take a token only, never a
  session, and need no CSRF header: nothing there reads a cookie.
- **Ending one.** Remove on the Account page ends it at once, and so
  does Remove on the Admin page's Computers tab (spec 0027), which lists
  every live link with its player, when it was last used and the address
  it last connected from (`last_used_from`, written on each use). Signing
  out everywhere, an administrator's sign-out, a disabled account and a
  new password all end every token the account holds, in the same call
  that ends its sessions (`Sessions.revokeAllForUser`). Tokens are
  revoked, never deleted, like sessions.

---

## Cookies

```text
proxicarena_session   HttpOnly, SameSite=Lax, Path=/, Max-Age=30d
proxicarena_csrf      readable by JS, SameSite=Lax, Path=/, Max-Age=30d
```

`Secure` is set from `PROXIC_SECURE_COOKIES`, default **true**. It is
switched off only in `docker-compose.local.yml` and `docker-compose.ci.yml`
(both plain HTTP on the machine itself), because a browser
will not keep a `Secure` cookie delivered over plain HTTP — a local
stack would otherwise appear to sign you in and then immediately not
know you. In production, Cloudflare terminates TLS and the flag stays
on.

The session cookie is `HttpOnly` so that script cannot read it; the
CSRF cookie is deliberately **not**, because the page must read it to
echo it back. That asymmetry is the whole mechanism, not an
oversight.

The page also reads the CSRF cookie's presence as a **session hint**
(P11-E5, `frontend/src/early.ts`): with it, a signed-in page's code, data
and lobby connection start beside `/api/auth/me` instead of after it. It
is a hint, never an authorisation: the page still draws nothing until
`/api/auth/me` answers, and the server still refuses each of those
requests without a session (a 404 for a signed-in file, a 401 for the
data, the socket closed with `VIOLATED_POLICY`). A visitor who never
signed in has no CSRF cookie and asks for nothing more than the sign-in
files and `/api/auth/me`.

Cookies are written with Ktor's default encoding rather than RAW. Ktor
appends an `$x-enc=` marker either way (the live header reads
`...; SameSite=Lax; $x-enc=URI_ENCODING`); it is harmless, an attribute
every browser ignores, and the value is untouched (`AuthRoutes.kt`).

---

## CSRF protection

Two independent gates on every mutating request (POST/PUT/PATCH/
DELETE) made with a session. The open POSTs -- sign-in, joining by
invitation, a password reset, confirming a new email (spec 0154) and
linking a computer -- have no session
and so no CSRF cookie yet; they get the origin check (and a throttle)
only. Signing out (`/api/auth/logout`) is behind both gates when it
carries a session (it had neither until 2026-11-04, owner; a page
elsewhere could sign a player out), and a quiet success without one:

1. **Double submit.** The CSRF token is in a readable cookie and must
   be echoed in the `X-CSRF-Token` **header**. A cross-site attacker
   can cause the cookie to be sent but cannot read it to set the
   header.
2. **Origin check.** The `Origin` header, when there is one, must be
   the configured origin **or the request's own Host**. `Referer` is not
   read, and a request with no `Origin` passes this gate (the double
   submit still holds it).

The header, never a query parameter: a token in a URL ends up in
logs, referrers and browser history.

The "or its own Host" clause was added after the first browser test:
the check was refusing the application's **own** requests with
`BAD_ORIGIN`, because the app is reached by several names (LAN
address, tunnel hostname) and only one of them was configured.

Failures answer `403` with `BAD_ORIGIN` or `CSRF_FAILED`.

---

## Login rate protection

In-process, keyed on `source + normalized email` (the username until
spec 0154; `LoginThrottle`):

```text
10 failed attempts per 15 minutes
```

The source is `CF-Connecting-IP`, else the first `X-Forwarded-For`
address, else the TCP peer's address as written (`clientSource` in
`AuthRoutes.kt`). Never the peer's name: a reverse DNS lookup of
Docker's bridge address made every local sign-in take about 1.1 s
until 2026-11-22 (Phase 11, P11-E9).

A success clears the counter. Expired entries are evicted rather than
accumulating. The Account page's "current password" on a password
change counts under the same key (since 2026-11-18; below). The device
link, invitation, reset and email-confirmation routes use the same
throttle under keys of
their own (a fixed name in place of the email).

Keyed on the pair, not on the email alone, so that one attacker
cannot lock a legitimate user out by failing logins against their
name from elsewhere.

In-process is honest about what it is: this is one server, and the
limit is a brake on guessing, not a distributed defence.

---

## The endpoints

```text
POST /api/auth/login          email + password -> session (spec 0154)
POST /api/auth/logout         ends this session (CSRF); quiet success if none
POST /api/auth/logout-all     ends EVERY session this user holds
GET  /api/auth/me             who am I (204, empty, if nobody)
POST /api/auth/password       change password; revokes EVERY session
POST /api/auth/display-name   change display name
POST /api/auth/avatar         change avatar (spec 0006)
GET  /api/auth/email          your email address (spec 0026)
POST /api/auth/email          change it: a link to the new address first (spec 0154)
POST /api/auth/email/confirm  open: that link -> the new address; the old one is told
POST /api/auth/join/peek      open: is this invitation still live (spec 0014)
POST /api/auth/join           open: an invitation -> an account and a session
POST /api/auth/reset/peek     open: is this reset link still live, and whose email (specs 0026, 0154)
POST /api/auth/reset          open: a reset link -> a new password and a session
POST /api/auth/device-codes   a one-time code to link a computer (spec 0021)
GET  /api/auth/devices        your linked computers
DELETE /api/auth/devices/{id} unlink one
GET  /api/admin/computers                 administrators: every linked computer (spec 0027)
POST /api/admin/computers/{id}/remove     administrators: unlink one
POST /api/auth/device-link    open: a code -> a device token, once

GET  /api/deck-builder/deck-names       device token: your decks' names (spec 0022)
POST /api/deck-builder/pictures/known   device token: which picture hashes your decks hold
POST /api/deck-builder/decks            device token: send a deck package
```

`/api/auth/me` answers an anonymous caller with 204 and nothing else,
rather than 401: "nobody is signed in" is a normal answer to that
question, the page needs it on every load, and an empty answer tells a
stranger nothing (200 with a null user until 2026-10-24). Signed in, it
(and signing in) names your avatar too (`UserView.avatar`, P11-E2), so
your own face is right before the lobby connection's list arrives.

**Why you were signed out** (spec 0240). The page knows a session ended
from elsewhere by the CSRF cookie: signing out, signing out everywhere and
changing your password clear it, a session revoked by another device
leaves it. So a 204 with that cookie still there means "ended", and Sign In
says "Your session ended. Please sign in again." Any API's 401 makes the
page ask `/api/auth/me` once more before it believes it: a wrong current
password answers 401 too, and that session lives.

A **password change revokes every session, including the one making
the request** (§3.36). That is the point: a password is changed
because it may be compromised, and leaving other sessions alive would
defeat the change. The account page says so before it happens, so
being signed out does not look like a bug.

The change asks for the **current password** even though the caller is
signed in, so a borrowed session is not enough to take the account. It
is checked without opening a session, and it is a password guess like
any other: a wrong one counts against the same (address, email)
throttle as signing in, and past the limit the route gives sign-in's
`429 TOO_MANY_ATTEMPTS` with `Retry-After` and logs `LOGIN_THROTTLED`
(detail `route=password`). Until 2026-11-18 it went through the sign-in
code, which counted nothing and opened a throwaway session.

`/api/auth/logout-all` is what someone reaches for after using a
shared computer. It needs a session, because "revoke everything" must
name *whose* everything and the only trustworthy answer is the
caller's own session — never an account named in the body. It reports how
many sessions it ended, so the page can say something true rather
than a reassuring guess.

The login response never contains the token — it is set as a cookie
and nowhere else, which a test asserts directly.

---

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
```

Each command that needs a password prompts for it, twice; two that
differ are refused as "The two passwords don't match." `--password-stdin`
reads it from stdin instead, which is the automation path: the first
line, less its line break (`\n` or `\r\n`) and nothing else, so a
passphrase's own spaces are kept as signing in keeps them (owner
2026-11-29; it was trimmed, `AdminTool.firstLine`).

- A password **given as an argument is refused**, not used with a
  warning (§3.58): a warned-about password is still in shell history
  and in process listings, and the account would exist with a
  compromised password. The guard matches `--password` and
  `--password=<value>` only, after
  the first version of it refused `--password-stdin` — the very
  automation path it was meant to leave open.
- `set-password` and `revoke-sessions` both end every session for
  that user. `set-password` is the break-glass for whoever runs the
  server, for an account with no working email; the everyday reset is
  spec 0026's emailed link (below).
- Spec 0154: an account is named by its email. `set-email` changes it
  (nobody is emailed), and gives a real one to an account that has only a
  stand-in ("An account without an email", above).
- The **last active administrator cannot be disabled** (§3.110).
  Locking everyone out of account management would otherwise require
  a database session to undo.
- The tool returns a result value rather than calling `exitProcess`,
  so its behaviour is testable in-process.

The first administrator is created this way; see Step 5 of
`docs/operations/UNRAID_INSTALL.md`.

---

## Expired-session cleanup

A background sweep every 6 hours deletes `user_session` rows **30
days past expiry** and evicts stale throttle entries. The first run
is 5 minutes after boot, because startup is the busiest moment the
server has.

It is housekeeping, not security: `authenticate` already refuses
expired, revoked and disabled sessions, so if the sweep stopped
running the only consequence would be a larger table. Rows are kept
long past expiry on purpose — the row is the record that the session
existed.

The sweep catches its own exceptions, because
`scheduleWithFixedDelay` silently stops rescheduling a task that
throws: one transient database error would otherwise end cleanup for
the lifetime of the process.

> Found during the Phase 3 gate audit: the purge and the throttle
> eviction were both implemented, both tested, and neither was ever
> called. A cleanup function nothing runs is not cleanup.

---

## The authenticated WebSocket

`/ws/user` (§3.77–§3.82):

- The **session cookie authenticates the upgrade**. No cookie, an
  unknown token and a revoked token are all closed identically with
  `VIOLATED_POLICY`. Before the cookie, the upgrade's `Origin` must
  pass the same check as a mutating request (since a 2026-10-22
  review); a foreign one is closed with `VIOLATED_POLICY` too
  (`socketPrincipal`, `auth/AuthGates.kt`, which the game socket
  uses as well).
- The `HELLO` frame carries `connectionId`, `userId` and
  `displayName` — identity only (no username since spec 0154, and never
  an email). Never the token, and never a statement of what the
  user may do: authorization is decided server-side per action, never
  read back from a client.
- **Authorised at connect is not authorised now.** The receive loop's
  30-second timeout doubles as a revalidation clock: the token is
  re-resolved from the database and the session id compared, so a
  revoked session ends a connection that is already open. Revocation
  that only refused *new* connections would leave the live one — the
  dangerous one — untouched.
- **Off the event loop** (2026-11-26): every session check, the
  sockets' included, runs on the IO threads (`auth/AuthGates.kt`
  `authenticateOffLoop`; `SessionsOffLoopTest`). A socket's handler runs
  on its connection's event loop, shared with live games' sockets, and a
  check is a query plus a commit of `last_active_at`: on a slow disk the
  lobby sockets' 30-second re-checks once held both seats' game sockets
  silent for 10 s.
- **So does every `/api` route** (spec 0241): the whole handler runs on
  the IO threads (`SlowWork.kt` `onSlowThreads`, mounted once on `/api`;
  `SlowWorkTest`), and the lobby socket hands its queries over the same
  way (`slowWork`). Passwords are worked out a few at a time
  (`PasswordHasher`: one per core, at least 2 and at most 8, 64 MB each) and with no
  database connection held.
- **A change of several saves is one job** (spec 0241): a new password,
  the reset links it cancels, the computers and the sessions it ends are
  saved together or not at all, as are disabling an account and spending
  a reset link (`Transactions.kt` `inTransaction`, the server's only
  transaction; `OneJobTest`, `TransactionsTest`).
- Logs carry connection id, session id and user id. Never the token:
  logs are copied, shipped and kept.

`/ws/system` was anonymous (§3.83) until 2026-10-24, when the owner
decided a visitor who is not signed in sees the sign-in screen and
nothing else: it now needs a session, like `/api/version` and
`/api/system/status` (`auth/SignedInGate.kt`).

---

## Password reset by email (spec 0026)

An administrator clicks **Send password reset** on the Admin page; Arena
emails the account's address a link (`/reset#<code>`) and the player
chooses their own password. The Admin page has no way to set a password
(owner 2026-10-28), and never shows the link.

- The code is a 32-byte random token; only its SHA-256 is stored
  (`password_reset`), and it rides after `#`, out of every log.
- One use, one hour. A newer reset, or any password change, ends it.
- At most one reset email per account per 5 minutes, and 5 a day. A
  link whose email failed is deleted, so it neither works nor counts.
- `POST /api/auth/reset/peek` and `POST /api/auth/reset` are open to a
  stranger (the gate lets them through) with the join page's origin
  check and throttle; every bad link gets the same `410 RESET_INVALID`.
- A new password ends every session and unlinks every Deck Builder
  computer (§3.36), signs the player in, and emails "Your password was
  changed". A change on the Account page sends that notice too, and so
  does `arena-admin set-password` (since 2026-11-04) when an email
  account is set up; a notice that cannot be sent never undoes the change.
- The address (`app_user.email`) comes from the invitation when the
  account was made from one (V026 fills it in for older accounts too).
  Since spec 0154 it is also what the account signs in with; changing it
  is "Changing an email" above. The reset page shows it above the boxes
  (`POST /api/auth/reset/peek` answers `{"email": …}`), and the reset
  email no longer names the account. The emails themselves are
  `AccountEmails` (`auth/AccountEmails.kt`).
- TEST ONLY: with `PROXIC_TEST_MAIL_DIR` set (only
  `docker-compose.local.yml` names it, empty unless the shell sets it;
  `scripts/check-test-switch.py` keeps it out of production), every email
  is written to that folder as a text file instead of being sent
  (`TestMailer`, `auth/Mailer.kt`), once an email account is set up, so a
  real-click run can follow a confirmation or reset link.

---

## What is deliberately not here

- No open self-registration (only by invitation, spec 0014), no
  "Forgot your password?" (an administrator starts a reset, spec 0026),
  no "remember me", no signing in through OAuth (Discord's OAuth only
  links a Discord account to a signed-in player, spec 0156), no second
  factor.
- No device token that does more than download the deck rules and send
  decks (specs 0021, 0022).
- No account lockout — a throttle, not a lock, so a user cannot be
  locked out by someone else failing logins at their name.
- No HSTS from this server: Cloudflare owns it (see
  `SecurityHeaders.kt`).

---

## What gets logged

§3.94–§3.97. Fourteen event types (EMAIL_CHANGED since spec 0154), all written through one function so
there is a single place to get this wrong, and every one is written:

```text
LOGIN_SUCCESS     LOGIN_FAILURE     LOGIN_THROTTLED
LOGOUT            LOGOUT_EVERYWHERE
PASSWORD_CHANGED  DISPLAY_NAME_CHANGED (detail by=self, or
                   by=<admin email> from the Admin page, spec 0041)
SESSION_REVOKED   (an administrator ends someone's sessions: the
                   Admin page's sign-out, arena-admin revoke-sessions)
USER_CREATED      USER_DISABLED     USER_ENABLED
ROLE_CHANGED      (the Admin page; detail role=ADMIN or PLAYER)
ADMIN_PASSWORD_RESET (arena-admin set-password; PASSWORD_CHANGED too)
EMAIL_CHANGED     (spec 0154: a confirmed link, detail by=self; the Admin
                   page or arena-admin, detail by=<who>)
```

2026-11-04: `ROLE_CHANGED` was added, and `SESSION_EXPIRED_IN_FLIGHT`
removed — a session that expires is simply not found, so no place could
tell it apart from a bad token without a second query on every request.

One line, fixed shape, so it greps:

```text
auth event=LOGIN_FAILURE result=FAILURE account=p***@example.com
```

The request id, connection id, session id and user id ride in the
MDC rather than the message, so they appear on every line in a
request's scope without each call site passing them.

**Never written, by §3.95:** the password (not even its length), the
raw session token, the CSRF token, the password hash. The session
**id** is fine and is logged; the **token** is not.

§3.96 permits recording the attempted name on a failure, and it is
recorded — a brute-force attempt is illegible without it. In the log it
is hidden like every address (below): its first letter and where it is
from, or the first letter alone when what was typed is not an address.
Admin's Sign-ins page shows the whole of what was typed.

**No whole email address is in the log (spec 0246, owner 2026-12-18).**
`LogAddresses.kt` writes every one as `p***@example.com`, on every line
the server puts out: its own, an exception's message and stack trace (the
database and the mail library name addresses in theirs), an error nothing
caught, and the lines a player's report carries
(`report/RecentLogLines.kt`). It is done where lines leave
(`AddressHidingEncoder` in `logback.xml`), so a new log line cannot forget
it. `LogAddressesTest` runs every flow that handles an address and reads
what came out. Lines written before the update are as they were.

The account-changing events (created, disabled, enabled, password
changed) are emitted by `Accounts`, not by the routes, so the admin CLI
and the account page cannot forget them: one `PASSWORD_CHANGED` per
change, wherever it was made. The Admin page's enable, disable, role
change and sign-out write their own rows (`AdminAccounts`) and record
their events there, beside the `admin_action` row that says who did it
(since 2026-11-04: until then they recorded none, and the Account page
recorded `PASSWORD_CHANGED` twice; `AuthEventsTest`).
