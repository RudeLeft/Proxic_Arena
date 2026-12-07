# 0158 — The chat is kept; edit and delete your own messages; compact rows

**Status:** **Approved by the owner 2026-12-06 (by prompt)**: canvas
`local/canvases/chat-history-edit-compact.html` (look A chosen). Built 2026-12-06 (not released). *(2026-12-06, a documentation
check: released in 1.88.0, the next commit after this spec's 4860ab60; tag v1.88.0, f312e50b.)*
Changes what specs 0007 and 0013 said about storage: the lobby chat and the game chat were live only
(Phase 5 Amendment 3, 0013's G2); now both are kept, for the times below.

**Owner request** (2026-12-06): a page refresh loses the chat. Keep it, let players fix or remove
their own messages, and make the messages take less room.

## What the player sees

You and Pat are arranging a game in the lobby. You refresh the page: the conversation is still
there, and none of it is marked "New". You typed "two minutes" but meant five: you point at your
line, a small toolbar appears at its top right (😊 ✎ 🗑), you click ✎, change the words in place
and press Enter; Pat sees the new words with a small *(edited)*. You click 🗑 on another line,
"Delete this message? Delete / Cancel" asks once, and everybody sees your name with a grey
italic "Message deleted". In a game, the chat you open on the table works the same way, and a
refresh in the middle of the game brings the whole conversation back.

## Decisions (owner, by prompt, 2026-12-06)

1. **Kept.** The lobby keeps its **last 100 messages**; when a new one arrives the oldest is
   deleted. A game's chat is kept **as long as the game exists**: while it is played and through
   the 30-minute end screen (`END_SCREEN_MINUTES`), then deleted for good (the room sweep).
   Reactions are kept with their message. In the database (migration V048), so the chat survives
   a refresh and a server restart or update. On connect the page receives the kept history: the
   lobby's last 100, and that player's current game's lines, only to its seated players, never
   anybody else. History is not "new" after a refresh. The 500-character limit and the rate limit
   stay.
2. **Edit and delete your own.** Hover (or tap) shows a toolbar at the message's top right:
   😊 react, ✎ edit, 🗑 delete; edit and delete only on your own. Editing is inline (Enter saves,
   Esc cancels); everybody then sees the new words with *(edited)*. Delete asks once inline.
3. **Deleted = A.** Everybody sees the sender's name with a grey italic "Message deleted". The
   words are removed from the database, not hidden; its reactions go too.
4. **Administrators can delete any message** (the lobby's, and the game chats they can see: only
   games they are seated in, unchanged); nobody edits somebody else's words. An administrator's
   delete is recorded in `admin_action` like other admin actions.
5. **Look A, compact rows** (the lobby chat and the game's chat window): no bubbles; 28 px
   pictures; name, belt mark and time on one line with the words right under; a run of messages
   from one person shares one header; your own messages get a thin gold left edge with a faint
   gold tint. Reactions, the "New" divider and the emoji button stay. Everything fits at
   1920×1080; no button label wraps.

**Coordination:** spec 0157 (built at the same time) changes the chat's title row and its empty
line; this spec leaves both alone.

## Rules and boundaries

- **Hidden information / privacy (HID-001):** a game's lines, edits, deletes and reactions go only
  to the players seated in that game while its chat lives; its history is sent only to them. To
  anybody else (an administrator not seated in it included) a game line's id is answered exactly
  as an id that does not exist ("That message is gone."), so nobody learns a game's line exists.
- **The server decides:** every client message is checked: the words (1-500 characters), the rate
  limit (edits, deletes and reactions spend it too), only the author edits, the author or an
  administrator deletes (the administrator role re-read from the database at the delete), game
  lines only by seated players. The page's toolbar is a courtesy.
- **No other player's words in logs:** the admin record of a delete names who deleted whose
  line, which chat, the line's id and when it was sent, never its words (they were deleted on
  purpose; copying them into the log would keep exactly what the delete removed). An
  administrator deleting their own line is not an admin action and is not recorded.
- **Migrations:** V048 is new; no applied migration is edited.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0158-A | Kept history on connect, none of it new; a reconnect's missed line is new; the game's history only to its players | `ChatKept0158Test` (server, real socket and database, a second server on the same database), `chatKept0158.test.tsx`, `fixes0064.test.tsx` (the game chat's unread), `e2e/chat-kept.spec.ts`, `e2e/match-chat-kept.spec.ts` |
| F-0158-B | The lobby keeps 100; a game's chat is deleted after the end screen | `ChatKept0158Test` |
| F-0158-C | Edit: author only (an admin's refused); delete: author or admin; deleted words and reactions gone from the database; the admin's delete recorded without the words | `ChatKept0158Test`, `e2e/chat-kept.spec.ts` |
| F-0158-D | The toolbar, inline edit (Enter/Esc), delete asked once, "(edited)", "Message deleted", look A | `chatKept0158.test.tsx`, the e2e specs, screenshots |

## As built (2026-12-06) -- what was built, not a change to the spec

**Server.** `V048__chat_messages.sql`: `chat_message` (`match_id` null for the lobby, else the game,
`ON DELETE CASCADE` with the game's record; `text` null exactly when `deleted_at` is set, a CHECK)
and `chat_reaction` (one row per person per emoji). `lobby/ChatStore.kt`: `ChatStore`,
`DatabaseChat` (trims the lobby to 100 after each insert; `sweep` deletes the lines of games that
are not starting or running and ended more than `END_SCREEN_MINUTES` ago) and `MemoryChat` (no
database, some tests). `lobby/ChatDesk.kt` answers `CHAT`, `REACT`, `CHAT_EDIT`, `CHAT_DELETE` and
builds the history (`ChatDesk.history`); `LobbyService` hands those types over, sends the history to
the connecting page alone (another tab of the same player keeps what it has seen) and sweeps on the
room sweep's tick (`LobbyService.sweep`, called by `startRoomMaintenance`). `lobby/GameChat.kt`:
`GameTables` (`tableOf`, a player's game and its players; `seatsOf`, a game's players while its
chat lives). `lobby/ChatMessages.kt`: `CHAT_HISTORY`, `CHAT_EDITED`, `CHAT_DELETED`.
`admin/ChatDeletions.kt` records `CHAT_MESSAGE_DELETED`. The Admin fresh start (spec 0048) now also
deletes the kept lobby chat; a game's goes with its game.

**Page.** `lobby.ts`: `CHAT_HISTORY` replaces the lobby's or the game's lines; a page that had none
marks every kept line `old` (never new, never unread); a reconnecting page keeps each line's mark
and a kept line later than its last one is new. `CHAT_EDITED` / `CHAT_DELETED` change the line on
the list the server names. `chatModerator` (from `CHAT_HISTORY`'s `moderator`) shows Delete on
everybody's lines for an administrator. `LobbyChat.tsx`: one row per line (`.pa-chat-msg`), the
run's first row with the picture (`CHAT_FACE`, 28) and the name line; the toolbar
(`.pa-chat-tools`); the editor and the delete question in place, the log scrolling the line into
view when they make it taller. The tab-title count, the "New" divider and the game chat's unread
count skip `old` and deleted lines.

**Decisions made in the build that the owner did not cover** (each easy to change):
- The page keeps the lobby's last **100** lines too (it kept 200), so a long-open page and a
  refreshed one show the same chat. A game's chat in the page and its history on connect stay at
  the last **200** lines (the page's limit since spec 0013); the server keeps every line of a
  game until it is swept.
- An edit's empty words cancel the edit (Delete is the way to remove a line, and it asks).
- A reaction on a line that is gone, deleted or not yours to see does nothing, with no message
  (as spec 0007 did for an unknown line); a game reaction from somebody not seated is no longer
  answered `NOT_IN_GAME` but ignored the same way.
- Displayed names in the history are the account's current display name (a renamed player's old
  lines show the new name).
- The Admin fresh start deletes the kept lobby chat (it "clears everything else" but accounts).
- A database failure while chatting answers `CHAT_UNAVAILABLE` ("The chat isn't working right
  now. Try again in a moment.") instead of dropping the connection.

**Checks (2026-12-06, RUN):** listed in the build's commit message.

## Amendments

None.
