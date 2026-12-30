# Match setup contract

The handoff from the lobby to the match runtime:

```text
lobby and rooms  →  match setup  →  match runtime
```

The lobby produces a **match setup**: a frozen, validated statement of who is playing what, in which seat. The match runtime turns one into
a running match (`MATCH_RUNTIME.md`). Nothing else crosses this line.

---

## What a setup is

A snapshot of a room at the moment every player was ready. It is a separate record from the room on purpose: the room keeps changing, and a
match must not be launched from a moving target.

Preparation validates and freezes; it **never starts a game**. The deck check below does start a Forge worker for `BUILD_DECK`, which builds
the deck and plays nothing (`MatchPreflight.validate`, `CardResolver.buildDeck`).

---

## The record

`match_setup`, one row per preparation:

| Field | Meaning |
|---|---|
| `setup_id` | immutable identity |
| `room_id` | the room it was taken from |
| `source_room_revision` | the room revision it was taken AT |
| `preset_id` | `OPEN_FORMAT_1V1`, the only one (AGENTS FMT-001) |
| `status` | `READY` / `INVALIDATED` / `CONSUMED` |
| `created_at` | when it was frozen |

`match_setup_player`, one row per seat, kept only while the setup is live:

| Field | Meaning |
|---|---|
| `user_id` | the permanent identity |
| `display_name` | **a snapshot**, not a join |
| `seat_number` | 1-based position, not an identity |
| `deck_id` | a reference, never a card list |
| `team_id` | null: Open Format has no teams |

### Two fields that are easy to get wrong

**`display_name` is captured, not joined.** A setup keeps the name it was prepared with even after the player renames their account. A join
to `app_user` would silently give the new one.

**`source_room_revision` is not checked at launch.** It serves only to recognise a Start sent again (below). What keeps a setup from
launching for a room that moved on is that each move is refused, ends the setup, or is caught at launch:

- ordinary configuration is refused while the room is `READY_FOR_MATCH`;
- a player leaving, being removed, being taken out for being away or unticking ready invalidates the setup and reopens the room (owner's choice);
- a chosen deck that is deleted, has its cards changed or is no longer shared with its player does the same (`RoomDeckWatch`), and the
  launcher's own `canUseDeck` check still refuses a deck whose access was lost.

**Preparing twice** makes one setup. The first preparation moves the room's revision on. The same Start sent again (with the
`expectedRoomRevision` the setup was taken at, or with none, since the field is optional) gets the existing setup back; any other old
revision is refused `ROOM_REVISION_STALE`. A Start sent while a check of that room still
runs joins that check (`SharedRuns`): one a room, whatever changed meanwhile.

---

## What is NOT in it

This list is a prohibition, not a summary:

```text
hands          battlefield    life totals
priority       turn number    the stack
```

Those are Forge's, from the first untap step onward. A setup says who sits where with which deck, and stops.

Also absent: anything a browser sent. Every field is read from server-authoritative rows inside the transaction that writes the snapshot. A
client that could supply a `deck_id` here would be choosing what to launch.

---

## Validation that has already happened

By the time a setup exists, all of this was checked during preparation:

```text
the requester was the host
the room was OPEN
the preset was still supported
every seat was filled
every member was connected
every member had selected a deck
canUseDeck was true for every selected deck
every member was ready
Open Format legality passed for every deck
Forge built every deck without unresolved cards
```

The last two are checked in step 2 of preparation and the rest in step 1 (see "Concurrency"). The transaction that writes the setup checks
only that the room's revision has not moved. Presence does not move the revision, so "connected" is as of step 1.

The launch still re-checks what matters. `canUseDeck` can become false between preparation and launch: a share revoked in that window is
revoked.

### Where the two halves of deck validation live

```text
Open Format bounds   →  PROXIC          60-100, max 4, sideboard 0-15
deck construction    →  FORGE           BUILD_DECK, no game started
everything in play   →  FORGE           exclusively
```

Forge's `DeckFormat.Constructed` has no maximum deck size and permits a sideboard, so Open Format's bounds cannot be delegated to it. The
Open Format check is Proxic's own (`OpenFormat`), run with Forge's reading of which cards are Contraptions or Attractions. See
`docs/game/OPEN_FORMAT.md` and AGENTS FMT-001.

The worker answers `BUILD_DECK` without starting a game. The cost is a JVM per distinct deck, paid once per preparation and outside every
database lock, and not at all for a deck Proxic's own check already refuses (`OpenFormat.certainViolations`, before Forge is asked).

---

## Lifecycle

```text
                prepare-match
   OPEN ──────────────────────────► READY_FOR_MATCH
      ◄──────────────────────────
             cancel-preparation
```

A setup is `READY` until something ends it:

| Event | Setup becomes | Room becomes |
|---|---|---|
| the host cancels | `INVALIDATED` | `OPEN`, readiness reset |
| a guest leaves, is removed, or is taken out for being away, or a member unticks ready (owner's choice) | `INVALIDATED` | `OPEN`, readiness reset |
| a chosen deck is deleted, has its cards changed, or is no longer shared with the player who chose it (`RoomDeckWatch`) | `INVALIDATED` | `OPEN`, readiness reset |
| the host closes the room, or leaves it | `INVALIDATED` | `CLOSED` |
| the room closes idle or with its host away | `INVALIDATED` | `CLOSED` |
| an administrator closes the room (Admin page) | `INVALIDATED` | `CLOSED` |
| an update is coming and the room's 10 minutes are up | `INVALIDATED` | `CLOSED` |
| the server restarts (`RoomRecovery`) | `INVALIDATED` | `OPEN`, readiness reset |
| **the match launches** | `CONSUMED` | `IN_MATCH` |

`CONSUMED` is written by `MatchLauncher` only, and nothing in the lobby ever rewrites a `CONSUMED` row: that is a match that happened. A
finished room is removed seven days after it closes, and its setups (consumed ones too) with it. The history is the `match` row, which
keeps the setup and room ids (not as database references) and its participants.

While a room is `READY_FOR_MATCH`, ordinary configuration is blocked. Cancelling is the way back; so is every other row above that
leaves the room `OPEN`.

### At most one live setup per room

```sql
CREATE UNIQUE INDEX match_setup_one_ready_per_room
    ON match_setup (room_id) WHERE status = 'READY';
```

**A setup is claimed atomically**: a conditional update from `READY` to `CONSUMED`, and a launch only if it changed a row. Reading the status
and then updating is the race this index cannot save you from.

---

## Endpoints

| Method | Path | Who |
|---|---|---|
| `POST` | `/api/rooms/{roomId}/prepare-match` | host |
| `POST` | `/api/rooms/{roomId}/cancel-preparation` | host |
| `GET` | `/api/rooms/{roomId}/match-setup` | members |
| `GET` | `/api/match-presets` | any signed-in user |

`prepare-match` answers one of four things:

- **200** with the setup and the room: frozen.
- **409 `SETUP_NOT_READY`** with a per-seat `needsAttention` flag.
- **422 `INVALID_ROOM_CONFIGURATION`**: the room has the wrong number of players, or its preset is no longer offered.
- **403 / 404 / 409** for a host, room or revision problem.

### The privacy split in that 409

```text
to the HOST      which seats need attention        (HTTP response)
to the PLAYER    what is wrong with THEIR deck     (their socket)
```

The host never learns why another player's deck failed. That detail is about a deck shared with that player, not with the table, and the
sharing rules do not stop applying because a match is being set up. Every member appears in the seat list, so the answer does not reveal the
roster by omission either.

Codes a player may receive about their own deck:

```text
DECK_REQUIRED            choose one
NOT_READY                mark yourself ready
NOT_CONNECTED            reload the lobby
ACCESS_REVOKED           the deck is no longer yours to use
INVALID_FOR_PRESET       Open Format: which rule, in the detail
NOT_PLAYABLE_YET         cards the engine can't build: marked in Deck Depot,
                         named in no detail
FORGE_RESOLUTION_ERROR   the deck could not be checked right now (no answer,
                         even asked again)
```

These are application-level messages. No stack traces, no filesystem paths and no raw Forge diagnostics reach a browser.

---

## Concurrency, and why preparation is three steps

The Forge check is slow: a JVM per deck. Holding a row lock across it would freeze the lobby for seconds because somebody pressed Start
game. So:

```text
1. locked    every cheap check; capture the revision
2. unlocked  the deck checks
3. locked    the revision must be UNCHANGED, then write
```

Step 3 is what makes step 2 safe. If anything moved the room while Forge was thinking (somebody left, swapped a deck, was removed), the
preparation is refused as `ROOM_REVISION_STALE` rather than written from facts that have since expired.

In step 2:

- each DISTINCT deck is checked once: two seats playing one shared deck get the same verdict, as the same deck in the same Forge always
  would. Different decks are checked at the same time, at most two JVMs at once (`checkDecks` in `MatchSetupService.kt`,
  `DeckChecksTest`). Each seat still gets its own problem, and a check that throws fails preparation;
- a check that gets no answer at all (the checker died, stayed silent or threw) is asked once more by itself. A real answer, refusal or
  not, is never asked again. Both tries are logged (`MatchPreflight.buildWithOneRetry`; why the checker was silent,
  `deck/check/CheckerProcess.kt`).

---

## What the match runtime must keep doing

1. **Claim atomically.** `UPDATE ... SET status = 'CONSUMED' WHERE setup_id = ? AND status = 'READY'`, and launch only on a row count of 1.
2. **Re-check `canUseDeck`** for every seat, and that every account is still active. Access can have changed.
3. **Fetch decks server-side** by `deck_id`. Never from the browser.
4. **Keep the seat numbers.** They are what the players agreed to in the room.
5. **Use typed object ids** in its own protocol (`card:51`, `stack:3`). A bare integer is ambiguous between card and stack ids.

How it does so is `MATCH_RUNTIME.md` and `MATCH_PROTOCOL.md`.

---

## See also

- `PHASE_00_ACCEPTED_DECISIONS.md`: the Forge boundary and process model
- `docs/game/OPEN_FORMAT.md`: the only play mode
