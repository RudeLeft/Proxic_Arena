# 0143 — Admin's Last seen says when a player was really last here

**Status:** **Approved by the owner 2026-12-04 (by prompt, "Yes, as shown")**: before/after
pictures `local/canvases/admin-last-seen/{before,after}.png` (the real Admin page on stack B).
Bound by spec 0132's **Phase 11 limits** (no new request: the field rides on the accounts list
the page already reads). *(2026-12-22, a documentation check: released in 1.82.1.)*

**Owner report** (2026-12-04): "the last seen shows Signed in 450h ago for some users."

## Cause

Admin → Accounts' Last seen column showed the last time a player **typed their password**
(`sign_in_event` SIGNED_IN), not the last time they were on the site. Staying signed in lasts
up to 30 days (`Accounts.ABSOLUTE`) *(2026-12-06, a documentation check: the constant is `SessionPolicy.ABSOLUTE`, in `auth/accounts/Accounts.kt`; there is no `Accounts.ABSOLUTE`.)*, so someone who played last night could read "Signed in
450h ago". The time was also only ever written in hours (`idleText`), never days.

## What the admin sees

The owner opens Admin → Accounts. Pat, online, reads **Here now**; Ash, away, **Away for seven
minutes**; Bree, who played last night on a session from 19 days ago, **Last seen yesterday**;
a player gone for weeks, **Last seen 18 days ago**; an invited player who never came,
**Never signed in**. The words are the Lobby's own ("last seen yesterday").

## Scope

- Server: the accounts list carries `lastSeenAt` = the later of the account's latest session
  activity (`user_session.last_active_at`, as the Lobby's "last seen" uses) and its last
  sign-in. `lastSignInAt` stays as it was.
- Page: `lastSeenText` (admin.ts) — online/away as before; otherwise "Last seen " + the
  Lobby's `agoText`, falling back to the last sign-in, else "Never signed in".

## Checks

- `AdminApiTest` "last seen is the latest session activity, not the old sign-in": a sign-in 19
  days old with a session used five minutes ago gives `lastSeenAt` within the hour. *(2026-12-06, a documentation check: the test is in `AdminLastSeenTest`, not `AdminApiTest`.)*
- `admin.test.ts` "the Accounts list's Last seen (spec 0143)": 450 hours reads "Last seen 18
  days ago", 26 hours "yesterday", none "Never signed in", online/away unchanged.

## As built (2026-12-04)

Built as scoped. Gates: server ktlint, detekt and `AdminLastSeenTest` + `AdminApiTest` (16
tests, none skipped); tsc, eslint, prettier, vitest (`admin.test.ts` 13/13). Stack B rebuilt
from this change: Admin → Accounts reads "Here now", "Last seen ten hours ago", "Last seen
yesterday" (screenshot kept in `local/notes/p0143/`). *(2026-12-06, a documentation check: "Here now" is "Online" since spec 0144, 7f3bd40c, `admin.ts` `lastSeenText`.)* No browser test named the old wording.
