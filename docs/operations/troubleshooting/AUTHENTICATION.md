# Troubleshooting — authentication

Each entry names what you see, what it means, and
what to do about it.

The `docker compose` commands here are for a server set up by hand, run in its
`src` folder. For one installed from `README.md`, see the top of `FOUNDATION.md`
beside this file. On Unraid or Portainer, open the Console of the container with
`arena-server` in its name and type only the part from `/app/bin/arena-admin`,
without `--password-stdin`: it asks for the password.

The mechanism is `docs/architecture/AUTHENTICATION.md`; who may do
what is `docs/architecture/AUTHORIZATION.md`.

No command in this document passes a password to `arena-admin` as an
argument (it refuses one). Typed at its prompt, the password lands
nowhere. The `printf ... | ... --password-stdin` form, for scripts,
keeps it out of the process table, but the `printf` line itself is in
your shell history: prefer the prompt at a terminal, or clear the
history line afterwards.

---

## Read this first: sign in through the tunnel, not the LAN address

**This section is about a server set up by hand** (`UNRAID_INSTALL.md`).
One installed from `README.md` lets people sign in at
`http://your-server:8765` until a web address is saved in Admin, **Server and
Checks**; from then on sign-in works only at that address. If that address is
lost, run `/app/bin/arena-admin forget-web-address` in the `arena-server`
container and restart it.

**Logging in at `http://<unraid-ip>:8765` will not work, and that is
by design** (owner's choice).

In production signing in needs https. The server refuses it from an
`http://` page (403 `BAD_ORIGIN`), and a browser would not keep the
`Secure` session cookie over plain HTTP either. Nothing is broken.

```text
sign in here       https://proxic.barnflix.net
the tunnel's port  http://<unraid-ip>:8765
```

The LAN port is there for the tunnel. Without a session it answers the
sign-in page, `/api/auth/me` (204), the open account POSTs (sign in, sign
out, join, reset, confirming a new email); `/api/health/*`
is 404 from outside the container, and every other `/api` address is 401. The health checks are
read from inside the container:

```bash
docker compose exec arena-server wget -qO- http://127.0.0.1:8080/api/health/ready
```

To prove that is the cause, sign in through the tunnel: the same
browser reaches `/decks`.

---

## Cannot create the first administrator

**Installed from `README.md`:** every page leads to the setup page, which asks for the code in the log of the container with `setup` in its
name. "That setup code isn't right." means it is not that code; after several wrong ones the page asks you to wait. If the log says "Proxic
Arena is already set up." and nobody has an account, make one with `arena-admin`, as below.

**Set up by hand:** there is no self-registration, so the first account is made with
`arena-admin` inside the container.

```bash
printf '%s' 'the-password' | docker compose exec -T arena-server /app/bin/arena-admin create you@example.com --name RudeLeft --admin --password-stdin
```

When it fails, it is almost always one of these:

| What you see | What it means |
|---|---|
| `The database could not be reached. Check that it is running.`, after about 10 seconds | Postgres is not reachable, or `POSTGRES_PASSWORD` is wrong. See *Database unavailable* below. The tool's log line names the error's kind, the database's SQL state and the class of the error underneath, as the server's own log line does, printed just above it on the same terminal (`arena-admin` logs to its own console, not to the server's log), e.g. `arena-admin: database unreachable: SQLTransientConnectionException (SQL state 08001; caused by ConnectException)` (`Database.describeFailure`). Never the driver's message, which can carry the address or the password. |
| `The two passwords don't match.` | The password and its repeat differed. Nothing was created or changed; run it again. |
| `Give a display name with --name <display name>.`, or `Choose a display name: it is what other players see.` or `A display name can be at most 12 characters.` | `create` needs `--name`, and keeps sign-up's 1-12 character name (`AdminTool`, `DisplayNames.rejectionReason`). |
| `No database configured. Set PROXIC_DATABASE_URL.` | The container has no database setting at all. |
| `A password must be at least 12 characters long.` | Exactly that. No composition rules otherwise; a password may not be only spaces, nor over 1024 characters, nor too common, nor hold "Proxic", your display name or your email's name; each has its own sentence. |
| `An account with the email "..." already exists.`, or `Someone already uses that name. Try another.` | Emails and display names are each one account's, compared ignoring capitals — `Pat@Example.com` and `pat@example.com` are one account. `list` will show it. |
| `No account with the email "...".` | The other commands name the account by its email, as `list` shows it. |
| the usage text (`arena-admin <command>` and the command list) | The command was not recognised. The argument order is `create <email> --name <display name> [--admin] --password-stdin`. |
| nothing happens, no output | `docker compose exec` without `-T` gives the tool no stdin to read. |

On Git Bash for Windows, prefix the command with `MSYS_NO_PATHCONV=1`
or `/app/bin/arena-admin` is rewritten into a Windows path before
Docker ever sees it.

To confirm the account exists:

```bash
docker compose exec arena-server /app/bin/arena-admin list
```

```text
email                            name          role    status    sessions
you@example.com                  RudeLeft      ADMIN   ACTIVE    0
```

The session count is useful on its own: a user who "cannot stay
signed in" while that number climbs is making sessions successfully
and losing the cookie: see *The session expires immediately* and *The
cookie is not being sent* below.

---

## Login fails

The page says the same thing for every failure:

> The email or password you entered is incorrect.

That wording is deliberate. An unknown user, a wrong
password and a disabled account are **indistinguishable from the
outside**, because telling them apart tells an attacker which
emails are accounts here. (You sign in with your email; for an
account that has none, see *An account without an email* below.)

Work through it in this order:

1. `arena-admin list` — does the account exist, and is it `ACTIVE`?
2. On a server set up by hand: are you on the tunnel hostname rather than
   the LAN port? (See the first section.)
3. Reset the password (below) and try the new one immediately.
4. Only then look at the server log. A failed sign-in logs the
   email tried, hidden (`LOGIN_FAILURE ... account=p***@example.com`),
   not why it failed; the password is never logged. Admin's Sign-Ins tab
   shows the player's name, or the whole email typed when no account has it.

---

## An account without an email

Only with a database from before email sign-in, such as an old backup. The server log says `N accounts had no email and cannot sign in
until given one` (`err=ACCOUNT_WITHOUT_EMAIL`); everyone else signs in as
always. Admin, Accounts and `arena-admin list` show such an account with
an address like `no-email-<id>@proxic.invalid`. Give it a real one
(Manage, Change Email Address), or from the host:

```bash
docker compose exec arena-server /app/bin/arena-admin set-email no-email-<id>@proxic.invalid <new email>
```

If the server doesn't start and the log names
`V045__email_sign_in_switch.sql`, two accounts in that old database share
an email or a display name. Start version 1.110.0 on it once, fix the
accounts its Admin page lists, then update.

---

## Account disabled

`arena-admin list` shows `DISABLED`.

```bash
docker compose exec arena-server /app/bin/arena-admin enable you@example.com
```

Disabling takes effect everywhere at once: new logins fail, existing
sessions stop working on their next request, and an open `/ws/user`
connection closes within 30 seconds. Re-enabling does **not** restore
revoked sessions — the user signs in again.

If `disable` refuses with `Refusing: <display name> is the only active
administrator.`, that is the rule working. Create or promote another
administrator first.

---

## Database unavailable

Authentication is the first thing to break when Postgres is not
there, because every login and every session check is a query.

```text
login page loads, sign in answers 500 or hangs
/api/health/ready answers 503; the server log says "database health check failed"
```

```bash
docker compose ps
docker compose logs --tail 50 postgres
docker compose exec arena-server wget -qO- http://127.0.0.1:8080/api/health/ready
```

The server does **not** fail-fast at boot when the database is slow
(`initializationFailTimeout = -1`), so a server that is up with an
unavailable database is the expected picture during a restart, not a
contradiction. It recovers on its own once Postgres is healthy.

If Postgres itself is restart-looping, see
`docs/operations/troubleshooting/FOUNDATION.md` — on this host it was `initdb`
refusing a data directory that already held files.

---

## The session expires immediately

You sign in, and the very next page is anonymous again.

Almost always the cookie, not the session:

1. **A different hostname than you signed in on.** The cookie belongs
   to the host that set it; `proxic.barnflix.net` and the LAN IP do
   not share one.
2. **The clock.** A session's expiry is written from the server's
   clock and checked against Postgres's (`now()`), so a badly wrong
   clock on either can expire a session as it is created.
   `docker compose exec arena-server date`.
3. **Someone changed the password** — that revokes every session,
   including the one you just made, if the two raced.

A session that works and then stops after a week is not a fault:
idle lifetime is 7 days, absolute lifetime is 30.

---

## The cookie is not being sent

Check in the browser devtools, Application → Cookies:

```text
proxicarena_session   present, HttpOnly ticked
proxicarena_csrf      present, HttpOnly NOT ticked
```

On the live site both names begin with `__Host-`.

- **Neither is there** after a successful login: the browser rejected
  them, or something between it and the server took them out.
- **`proxicarena_session` is missing but the CSRF cookie is there**:
  something is stripping the cookie in transit — check the Cloudflare
  tunnel configuration before suspecting the server.
- **Both are there and requests are still anonymous**: the request is
  going somewhere else. Confirm the requests in the Network tab point
  at the same origin as the page.

`proxicarena_session` being unreadable from JavaScript is correct —
`document.cookie` must not show it. The CSRF cookie **must** be
readable; that asymmetry is the mechanism, not a bug.

---

## `CSRF_FAILED` — 403 on something that should have worked

The request did not echo the CSRF cookie in the `X-CSRF-Token`
header. The player reads "That request could not be verified. Reload
the page and try again." — the same words as `BAD_ORIGIN` below.
Tell the two apart by `errorCode`, and find the request in the
log by the reply's `requestId` (`req=`).

In the browser this means the call bypassed `apiFetch` in
`frontend/src/account/auth.ts` — every mutating call must go through it.

Outside the browser (curl, a script, a test), send both:

```bash
curl -X POST https://proxic.barnflix.net/api/decks/... \
  -H "Cookie: __Host-proxicarena_session=...; __Host-proxicarena_csrf=TOKEN" \
  -H "X-CSRF-Token: TOKEN"
```

The token goes in the header only. A CSRF token accepted from a query
string would end up in logs, referrers and browser history.

---

## `BAD_ORIGIN` — 403 from the right page

The `Origin` of a mutating request matched neither the configured
origin nor the request's own `Host` over https.

- Signing in at the LAN address over http, on a server set up by hand: use
  the tunnel (the first section of this document).
- From the app itself: the proxy is rewriting `Host` or `Origin`.
  Compare the two headers in the Network tab; they should name the
  hostname you typed.
- From a tool: send an `Origin` header matching the site, or make the
  request without one.

The check accepts the request's own Host over https because the application answers to
several names; with only the configured one it would refuse its **own**
requests.

---

## Rate limit triggered

After 10 failed attempts for one email from one source within 15
minutes, further attempts are refused for the rest of the window.
The same goes for one source after 50 failed attempts over any emails,
or 300 sign-ins of any kind.

Wait it out, or restart the server — the counter is in memory, not in
the database, so a restart clears it.

A **successful** login clears that email's count from that source at
once; the two counts for the whole source go on. The throttle
is keyed on source *and* email, so nobody can lock you out by
failing logins against your name from somewhere else. There is no
account lockout; nothing needs to be unlocked.

---

## The authenticated WebSocket is rejected

`/ws/user` closes immediately with `VIOLATED_POLICY`.

Every refusal looks the same — no cookie, an unknown token, a revoked
session and a disabled account are deliberately indistinguishable.
Work through it as a cookie problem first (above), because the socket
authenticates with the same cookie as everything else: if `/api/decks`
works in that browser, the socket will too.

The one refusal that is not about the cookie: the upgrade's `Origin` must pass the same check as a mutating
request (`BAD_ORIGIN` above), and a foreign one closes with
`VIOLATED_POLICY` and the reason `unexpected origin` rather than
`authentication required`. The game socket (`/ws/matches/...`) checks
the same way.

A connection that opens and then **closes within 30 seconds** is a
different thing, and usually correct: the revalidation loop found the
session revoked, disabled or expired. Something ended that session —
a sign-out elsewhere, a password change, or `arena-admin disable`.

To test the server without signing in, check its health from inside the
container (`docker compose exec arena-server wget -qO-
http://127.0.0.1:8080/api/health/ready`; a 503 means a check failed --
`FOUNDATION.md` says how to see which).

---

## Password reset

The everyday way: on the Admin page, open the player's
**Manage** menu and choose **Send Password Reset**. Arena emails them a
link that works once, for an hour, and they choose their own password.
It needs an email account set up on the Admin page's Email Account tab.
If the page says why it can't send, that is what to fix.

For an account with no working email (an administrator who has lost
theirs, say), whoever runs the server can still set a password:

```bash
printf '%s' 'the-new-password' | docker compose exec -T arena-server /app/bin/arena-admin set-password you@example.com --password-stdin
```

Without `--password-stdin` it prompts for the password instead, which
is the better choice at a terminal. A password passed as an argument
is **refused outright**, not warned about.

Setting a new password **revokes every session for that user**. They sign in
again. To end their sessions without changing the password:

```bash
docker compose exec arena-server /app/bin/arena-admin revoke-sessions you@example.com
```

If every administrator password is lost, `arena-admin set-password
<email>` inside the container sets a new one (above) — container
access, which is the boundary the design intends.

---

## "Sign Out Everywhere"

Changing a password at `/account` revokes **every** session for that
user, including the browser doing it. The page says so and signs you
out a moment later; that is the rule working, not a crash.

There is also a **Sign Out Everywhere** button on `/account`, which
ends every session without changing the password. It reports how many
it ended; if it says it could not, sessions elsewhere are still live
and it is worth retrying rather than assuming.

An administrator can do the same from the host:

```bash
docker compose exec arena-server /app/bin/arena-admin revoke-sessions you@example.com
```
