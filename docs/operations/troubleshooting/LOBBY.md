# Lobby troubleshooting

**Required by PHASE_05 §5.227.** What each symptom actually means,
and what to do about it.

Most entries end with "this is the rule working". That is not a
dismissal — it is the most useful thing to know first, because the
alternative is looking for a bug that is not there.

---

## "Open a Room" is refused

> **ALREADY_IN_A_ROOM** — Leave your current room first.

§5.5: one room at a time. You are still in one, probably in another
tab, or you closed the tab without leaving — **closing a tab does not
leave a room** (§5.61), and it should not: a dropped connection would
otherwise throw you out of a lobby every time the wifi hiccuped.

Reload `/play`. The page asks `GET /api/rooms/current` on load and
will put you back in the room you are actually in (§5.119). Leave it
from there.

If the room is one you no longer want and cannot see, it closes on its
own: 30 minutes with nothing happening while you are alone in it, 2 hours
with two players (spec 0054; server settings).

> **UPDATE_WAITING** — An update is coming. New games start again in a few minutes.

Spec 0146 "Update coming": a newer release is published, an
administrator switched on **Hold New Games**, or the server is waiting
for games to end before it stops. No room opens and no game starts
until the update is done; games being played carry on. A room with no
game closes 10 minutes after the hold began ("The room closed for an
update. New games start again in a few minutes."). This is the rule
working: `docs/operations/UPDATING.md`.

---

## There is nowhere to type a code

Correct. PHASE 5 AMENDMENT 1 removed join codes entirely, and
AMENDMENT 2 replaced them with presence and invitations.

The host clicks **Invite** beside your name in **Players** and you get
a prompt. Or
find the room in the room list and click **Ask to Join** (spec 0016):
it shows on a room with an open seat while you are in no room, and the
host accepts or declines. There is no code and no link, by design
(§5.13).

If the host cannot see your name, see the next entry.

---

## Somebody is signed in but shows as offline in "Players"

**Players** lists every active account (a disabled one is not listed),
in two titled groups that are always open, **Online** and **Offline**,
each with its count (spec 0133; `lobby/PlayersPanel.tsx`). Online is **connection state** (§5.120), not account
state: a player is online while they have an open `/ws/user` socket.

Check, in order:

1. Are they signed in in a page of the app? The socket is opened by
   every signed-in page, not only the lobby, and closed at sign-out.
2. Does their page show **Reconnecting…** ("The connection dropped.
   This page catches up by itself as soon as it's back.")? Then their
   socket dropped; it reconnects on its own.
3. Did they sign in since you loaded the page? They should appear
   automatically; if not, your own socket has quietly died — reload.

A user in two tabs appears **once** (§5.6). That is deliberate.

---

## The Invite button is greyed out, or not there

**Invite** shows beside every online player who is not in your room.
With no room yet, clicking it offers **Open a Room**, and the
invitation is for that one. Once sent, it reads **Invited**, and
**Withdraw** under the pointer. Otherwise there is no faded button
(spec 0133; `InviteControl` in `lobbyView.ts`). A player in a room or a
game shows the word **In a room** or **In a game** instead, with
"<name> is already in a room" as its tooltip. A reason of your own
shows nothing on the row; the row's tooltip says it:

- "Only the room's host can invite players" (§5.17),
- "Your room has no free seat" — or it is starting a match (§5.22),
- "You can send one invitation at a time" — withdraw the one you sent first.

An offline player has no Invite button: invitations go to online
players only.

---

## An invitation never arrived

Invitations go to **online users only** (owner D2) and have no timer.
They end, and both sides are told why, when:

- it is accepted, declined or withdrawn,
- the seat fills or the room closes,
- either of the two has been offline 60 seconds (a reload does not
  end it).

A user holds at most one invitation at a time.

If the invitee was already in a room, the prompt is **suppressed on
purpose**: §5.5 means they would have to leave to accept, and a
dialog you cannot say yes to is one that should not appear. Ask them
to leave their room first.

---

## Accepting an invitation fails

> **INVITATION_GONE** — That invitation is no longer open.

There is no open invitation from that room to you. The likely causes:

- the invitation ended (it was withdrawn, or one of you was offline
  60 seconds),
- the host closed the room or left it,
- the invitation was already used — it admits you **once**.

If the invitation was still open but the room refused the seat, you get
the room's own answer instead (`ROOM_FULL`, `ROOM_NOT_OPEN`,
`ALREADY_IN_A_ROOM`…), and the invitation is put back for you if it
can be.

Ask for another one. A room id alone admits nobody: every room is
listed, so the id is public, and the invitation is the key
(AMENDMENT 1).

---

## "That room is full"

> **ROOM_FULL**

Open Format is two players (FMT-001) and the server never silently
creates a seat (§5.22). If a seat looks free on your screen, your
view is stale — reload.

---

## The page says Reconnecting…

Your socket closed. The room is **still on the server**, and the page
says so rather than looking live while nothing is reaching it.
It reconnects on its own and catches up; a reload does the
same. Your membership, seat and deck selection are all persisted
(§5.118); only presence was lost.

If it keeps happening: check that the reverse proxy allows WebSocket
upgrades on `/ws/user`, and look for `authenticated ws close` in the
server log.

---

## The room is not updating

Symptoms: somebody joined and your seat list did not change.

1. **Check for Reconnecting….** No socket, no updates.
2. **Reload.** The page re-fetches the room and reconnects.
3. If a reload fixes it every time, look in the server log for
   `authenticated ws close` right after `authenticated ws open` —
   that pattern is a proxy closing idle upgrades.

The page never computes a room locally (§5.73), so a stale view is
always a delivery problem, never a divergence.

---

## A deck is missing from the room's deck list

The room's deck picker lists **decks you own plus decks shared with
you** (§5.41). (On `/decks`, "My Decks" is your own only; shared decks
are listed apart, under "Shared with Me".)

- Imported it just now? Reload — the library is fetched on page load.
- Expecting a shared one? Ask the owner to confirm the share is still
  there; a revoked share disappears immediately (§5.51).
- Shared decks say **"shared by <name>"**. If yours does not, it is
  one of your own.

No decks at all: press **Build a New Deck** on `/decks`, and
**Put in Deck Depot** in the Deck Builder when it is ready (spec 0291).

---

## My deck vanished from my seat, and my ready tick with it

Somebody changed deck access underneath the room (§5.50, §5.51):

| What happened | Why your seat cleared |
| --- | --- |
| the owner revoked the share | you may no longer use it |
| the owner deleted the deck | it does not exist any more |
| you changed your own deck | §5.59 — readiness follows the deck |

This is the rule working, and it is better than the alternative: a
match that cannot start, discovered at the moment the host presses
Start Game.

Choose another deck.

---

## "You can't use that deck"

> **DECK_NOT_USABLE** — 422

`canUseDeck` said no (§5.42). It is the same answer for a deck that
does not exist, deliberately, so nobody can probe which deck ids are
real (§5.43).

You get this when the deck is not yours and was not shared with you,
when the share has been revoked, or when the id is simply wrong.

---

## A player cannot mark themselves ready

The Ready button stays unusable until a deck is chosen (§5.56), and
the server refuses anyway:

> **DECK_REQUIRED** — Choose a deck before readying up.

There is also a database CHECK behind it, so "ready with no deck" is
not merely unlikely but unrepresentable.

You can only ready **yourself** (§5.57). There is no control for
readying somebody else and no endpoint that would accept one.

---

## Everybody readied, then a tick cleared itself

Readiness is reset by anything that changes what people agreed to:

- the player count changing (§5.60),
- your deck changing (§5.59),
- losing access to your deck (§5.51; everyone's tick, if the game was
  prepared),
- your deck failing the preflight (§5.98),
- the host cancelling a preparation (§5.117),
- after the game was prepared, the other player leaving or being
  removed, or anyone unticking ready (everyone's tick clears, and the
  game has to be prepared again; owner 2026-11-04),
- a guest being taken out for being offline 10 minutes (everyone's
  tick clears; spec 0054),
- a game ending or failing to start (everyone's tick clears),
- **a server restart** (§5.198).

The last one surprises people. "Ready" is a claim about somebody who
is watching, and after a restart nobody is — every socket died with
the old process.

---

## There is no "Start Game" button

The host's **Start Game** needs **every** seat filled, decked and
ready (§5.92); until then the box says what it waits for ("Waiting for
a second player", "Waiting for you to be ready", "Waiting for <name> to
be ready"). Your seat shows "No deck chosen yet" or "Not ready".

An empty seat counts: a one-player Open Format match is not a match.

---

## Preparation was refused

> **SETUP_NOT_READY** — A seat needs attention before the game can start.

The host sees **which** seats need attention. Each affected player
sees **why**, on their own screen, under "Your Deck Needs Attention".

That split is deliberate (§5.101): the reason is about a deck that
was shared with that player, not with the table. If you are the host
and need to know, ask them — the server will not tell you.

Per-player reasons:

| Code | Meaning |
| --- | --- |
| `DECK_REQUIRED` | they have not chosen |
| `NOT_READY` | they have not ticked |
| `NOT_CONNECTED` | their socket is gone — they should reload |
| `ACCESS_REVOKED` | their deck is no longer theirs to use |
| `INVALID_FOR_PRESET` | Open Format: 60–100 cards, max 4 copies, at most 15 in the sideboard |
| `NOT_PLAYABLE_YET` | some of the deck's cards can't be built by the rules engine; they are marked in Deck Depot (spec 0259) |
| `FORGE_RESOLUTION_ERROR` | the deck could not be checked right now |

---

## Forge preflight failure

> **NOT_PLAYABLE_YET** — Some cards in this deck can't be played yet. They're marked in Deck Depot.
>
> or **FORGE_RESOLUTION_ERROR** — The deck could not be checked right now. Try again in a moment.

Preparation asks Forge to build each deck (§5.96). It does **not**
start a game; it proves the cards still resolve.

Causes, most likely first:

1. **The Forge worker is not configured or not running.** Check
   readiness from inside the container (`docker compose exec arena-server
   wget -qO- http://127.0.0.1:8080/api/health/ready`) — it prints the
   JSON when all is well, and only a `503` when a check fails. A worker
   that is not configured is not a failure for readiness: it answers
   `200` with `"forgeWorker":"unconfigured"`. `missing` or `unreachable`
   give the `503`, and Server and Checks in Admin then names
   the state. If its Rules engine says "Not configured", "Missing" or
   "Unreachable", the preflight
   deliberately **fails closed**: a server that cannot check decks
   must not launch matches with unchecked ones.
2. **A card no longer resolves** after a Forge pin change
   (`NOT_PLAYABLE_YET`). Since spec 0259 the message names no card: the
   red card's Open Deck Depot opens the deck (`/decks?deck=<id>`), where
   each such card's picture is greyed and the name under it is followed by
   a red "Not playable yet" (spec 0265; was a red tag on the picture), and
   a red line under
   the deck's name names every one (`deck_entry.not_playable`, V051).
3. The worker ran out of memory. One JVM per deck, ~611 MB each
   (Phase 0A).

Server log: `forge worker probe:` at startup. Since spec 0126 a check
that got no answer is asked once more by itself before the player sees
"could not be checked" (a deck import too, when the checker died without
an answer: spec 0248), and the log says why it was silent:

```text
card checker gave no answer: request=BUILD_DECK step=reply after=6120ms checker exited with code 1; stderr tail: ...
deck check gave no answer: deck=<id>; asking once more
deck check retry: deck=<id> answered            (or: no answer again)
```

`step` is the step that got nothing (`WORKER_READY`, `reply` or
`unreadable reply`); "still running after 120s (timed out)" in place of
"exited with code N" means the checker never answered; the stderr tail
is the checker's last few KB of output (an out-of-memory error shows
here). Code 137 is a kill (often the out-of-memory killer).

---

## "The room changed while you were deciding"

> **ROOM_REVISION_STALE** — 409

Two people acted at once and your click was based on a view that had
already moved (§5.135–§5.137). Nothing was overwritten, which is the
whole point.

The page refreshes itself; act again.

If it happens constantly with nobody else in the room, something is
sending `expectedRoomRevision` from a cached snapshot — look for a
page that is not applying `ROOM` messages.

---

## "This room closed after … with nothing happening"

Spec 0054: a room in the lobby closes after 30 minutes with nothing
happening while the host is alone, 2 hours with two players, or when the
host has been offline 10 minutes; a guest offline 10 minutes is taken
out. The room says so 5 minutes before an idle close, with **Keep It
Open**. Activity is joining, leaving, configuring, selecting a deck,
readying, a host action (§5.124), pressing **Keep It Open**, a game
starting or ending, and -- at most once a minute -- sending an
invitation, or a lobby chat line from one of the room's members (a
reaction does not count).

**Holding a socket open is not activity.** A room with a game in it is
never closed this way. The limits are server settings
(`PROXIC_ROOM_ALONE_MINUTES`, `PROXIC_ROOM_TOGETHER_MINUTES`,
`PROXIC_AWAY_MINUTES`, `PROXIC_ROOM_WARNING_MINUTES`; see the Unraid
install guide). Host a new one; nothing is lost but the room.

---

## A chat message cannot be edited or deleted

> **MESSAGE_GONE** — That message is gone.
>
> **NOT_YOURS** — You can only edit your own messages. (or: You can only delete your own messages.)
>
> **CHAT_UNAVAILABLE** — The chat isn't working right now. Try again in a moment.

Spec 0158 (`lobby/ChatDesk.kt`). Only the author edits a line; the
author or an administrator deletes it. A line that was already deleted,
has been trimmed (the lobby keeps its last 100), or belongs to a game's
chat the player is not seated in is "gone": a game's chat is kept only
while its game exists (through the 30-minute end screen), then the room
sweep deletes it. These are the rule working.

`CHAT_UNAVAILABLE` means the database did not answer: the chat is kept
in PostgreSQL since spec 0158 (`chat_message`, V048), so check the
database as in `FOUNDATION.md`.

---

## A prepared match disappeared after a restart

Expected (§5.122, §5.213). An unconsumed setup is **invalidated** on
startup and the room returns to `OPEN`, never "probably still fine".

It froze a room whose players had all gone. Ready up and prepare
again.

The room, its members, their seats and their deck selections all
survive (§5.119, §5.120). Only readiness and the setup are reset.

---

## A deck cannot be deleted

Fixed in `V009` and `V008`. If you meet it on an older build:

- **"violates foreign key constraint `match_setup_player_deck_id_fkey`"**
  — an invalidated setup was holding the deck. `V008` releases those.
- **"violates check constraint `room_member_ready_needs_deck`"** — a
  player was ready with it, and nulling the selection produced a row
  the CHECK rejected. `V009` adds a trigger that clears readiness
  first.

Both are database-level. Upgrading the server runs them.

---

## See also

- `docs/architecture/LOBBY_ARCHITECTURE.md` — the model
- `docs/architecture/LOBBY_PROTOCOL.md` — routes, events, error codes
- `docs/architecture/MATCH_SETUP_CONTRACT.md` — the Phase 6 handoff
- `docs/operations/troubleshooting/DECK_DEPOT.md` — sharing and import problems
- `docs/operations/troubleshooting/AUTHENTICATION.md` — sessions and sign-in
