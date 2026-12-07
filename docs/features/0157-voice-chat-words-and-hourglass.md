# 0157 — Voice Chat and Chat words, Open Hall of Champions, and a new hourglass

**Status:** **Approved by the owner 2026-12-06 (by prompt)**: canvas
`local/canvases/lobby-voice-chat-words-hourglass.html` (before and after on the real pieces of the
page; hourglass **B, "glass only"** chosen). Follows specs 0155 and 0156 (Discord voice).
*(2026-12-06, a documentation check: released in 1.88.0; tag v1.88.0, f312e50b.)*

**Owner decisions** (2026-12-06, by prompt):

1. **Lobby Voice Chat box** (`frontend/src/LobbyVoice.tsx`): the blue round headset badge, today
   inside the big button, moves in front of the "Voice Chat" title, replacing the small speaker. The
   big button loses its icon; its title becomes **JOIN LOBBY VOICE CHAT** (written "Join Lobby Voice
   Chat", shown in capitals as today) and its second line **"Opens in Discord"**. With nobody in
   Lobby voice: **"No players connected."** (the owner changed the canvas's "participants").
2. **Lobby Chat box** (`LobbyChat.tsx`, the page's look only; the game's own chat window is not
   changed): a gold speech bubble with text lines, in a round badge the size of the headset badge, in
   front of "Chat". An empty chat: **"No messages posted."**
3. **A room's voice button** (`JoinVoice` and `OwnRoomVoice`: Your room's title row, the Open Rooms
   cards, the Games Being Played rows): **JOIN ROOM VOICE CHAT** ("Join Room Voice Chat"). The game
   menu keeps "Join voice". Spec 0156's "In voice" and the line under Your room's title keep working.
4. **OPEN HALL OF CHAMPIONS** replaces "Open the Hall" in the Lobby's Around the Arena and on the
   Account page's Your Season panel, the name the top menu uses.
5. **Hourglass B, "glass only"** (gold caps, a bright glass outline with a shine, sand running down)
   replaces the lobby Start step's waiting box hourglass and the battlefield's time badge (a
   suspended card's, and a time counter's).
6. **Owner rule: every button label stays on ONE line.** JOIN ROOM VOICE CHAT, JOIN LOBBY VOICE CHAT
   and OPEN HALL OF CHAMPIONS never wrap: checked at 1920x1080 on Your room's row, the Open Rooms
   cards, the Games Being Played rows, Around the Arena and Account's Your Season, by an automated
   check with about 20% spare width (CI's Linux has no Segoe UI and draws text wider).

**Not changed:** the game menu's "Join voice"; what any button does; the server (no protocol or
Kotlin change).

**Checks:** vitest for the words, the badges, the game chat without a badge, and every hourglass
copy pointing at its own gradients; the browser specs that show the words
(`e2e/match-voice.spec.ts`, `e2e/pages0140.spec.ts`) measure each label on one line, then again 20%
wider; screenshots of each place and the hourglass at its real size.

## As built (2026-12-06) -- what was built, not a change to the spec

**Hourglass.** `frontend/src/Hourglass.tsx` `Hourglass`: the canvas's `#hgB` symbol drawn inline on
its 24x24 box, with its three gradients (gold, sand, glass) in its own `<defs>`, their ids made from
React's `useId` (letters and digits only, as `useId`'s other characters are not all safe inside
`url(#...)`). So every copy has its own gradients: with many time badges on the board, no badge's
fill points at another copy's gradient, which would go empty when that copy left the page. Drawn by
`LobbyPage.tsx` (the Start step's `pa-start-wait`, 17 px as the canvas), `battlefield/CardBadges.tsx`
`Glyph` (the `TIME` counter badge; the old `time` path removed) and `battlefield/FanCards.tsx` (the
suspended card's `bf-fan-time-g`; the old `HOURGLASS` removed). The badges keep spec 0076's teal
`TIME` colour around it: the canvas's mock-up badge is dark, but its "today" badge is dark too while
the real one is teal, so the canvas was read as changing the picture, not the badge's colour (a
decision the owner did not make, flagged). The waiting box's CSS no longer strokes its picture
(`.pa-start-wait svg` had `stroke: currentColor`, which would have outlined the sand). In both badges the
picture fills 80% of its circle (`battlefield.css`, `svg.pa-hourglass`), the canvas's 16 px in 20; the
old crossed lines used 66% and 72%.

**Lobby boxes.** `LobbyVoice.tsx`: `HeadsetIcon` is now the canvas's `#headset` (white) in
`.pa-title-badge.pa-title-badge-voice` (30 px, Discord blue, a soft ring), before "Voice Chat";
`SpeakerIcon` and `.pa-voice-join-icon` are gone; the big button is words and the arrow, its title
`white-space: nowrap`. `ChatBubbleIcon` (the canvas's `#bubble`, gold) in
`.pa-title-badge.pa-title-badge-chat` (30 px, `#2b3442`, a gold ring), only with `look="page"`.
Both titles are flex rows with a 10 px gap, as the canvas.

**Words.** `JoinVoice` and `OwnRoomVoice` say "Join Room Voice Chat" ("In voice" and "Joining…"
unchanged); their screen-reader names follow ("Join Room Voice Chat for {room}"). Two lines that
quote the button follow it (decisions the owner did not make, flagged): Your room's failed-move line
"Couldn't move you into voice. Click Join Room Voice Chat again to open Discord.", and Admin's
invite-link hint "Shown to players under the Join Lobby Voice Chat button". The Hall links get
`.pa-btn-hall`; it and `.pa-voice-btn` are `flex: none; white-space: nowrap`.

**One line, measured.** `frontend/e2e/oneLine.ts` `expectOneLine`: the label's text rectangles all
on one line, nothing cut off, still inside its panel; then its right padding grown by 20% of its
width and the same again, plus not pushed down a row. Used in `e2e/match-voice.spec.ts` (the Lobby
button's title, Your room's button beside its title, the Open Rooms card, and the game's Games Being
Played row, seen during the game by a third player from `match-accounts.json`, as your own game is
not listed for you) and `e2e/pages0140.spec.ts` (Around the Arena, Your Season). Only the words are
measured (the voice dot sits at its own height). `e2e/lobby.spec.ts` now clicks the top menu's
"Hall of Champions" with `exact: true`, as the new button's name contains it.

**Docs.** `DISCORD_SETUP.md`, `UNRAID_INSTALL.md` and `LOBBY_PROTOCOL.md` name the new buttons;
0133, 0140 and 0155 carry a one-line note that 0157 changed their words (their bodies unchanged).

**Checked (RUN, 2026-12-06, stack B, 1920x1080).** tsc, eslint, prettier; full vitest (184 files,
2403 tests) with the new `voiceWords0157.test.tsx` (4) *(2026-12-06, a documentation check: 5 tests
in 99e0cab8; the fifth, "every copy's fills point at its own gradients, never another copy's", is
the second hourglass test the mutation line below counts)* and `battlefield/hourglass0157.test.tsx` (1);
every CI checks-job script (check-questions-asked skipped as asked). Mutations: one shared gradient
id fails both hourglass tests; the badge on the game's chat fails its test. Browser:
`e2e/match-voice.spec.ts` (both tests) and `e2e/pages0140.spec.ts` pass, every label measured on one
line, then 20% wider; `e2e/lobby.spec.ts` passes after the `exact` fix. The measure itself was made to
fail twice on purpose (the Hall button allowed to wrap at 140 px; then held to its width): both
caught. On the board (`/dev/board?fans=6,6`) both suspended cards' badges draw hourglass B and no
hourglass on the page points at a missing gradient. Screenshots: `local/notes/p0157/`.
**Not seen by eye:** a time counter on a permanent (the dev board deals none); it is the same
`Hourglass` in `CardBadges.tsx` `Glyph`, covered by `hourglass0157.test.tsx`. Not run on CI's Linux
fonts: the 20% spare is the stand-in for that.

**Decisions the owner did not make, taken here (flagged in the handover):**
- The time badges keep spec 0076's teal circle; only the picture changed (the canvas's mock-up
  circle is dark).
- Lines quoting a renamed button follow it: Your room's failed-move line ("Click Join Room Voice
  Chat again to open Discord.") and Admin's invite-link hint ("under the Join Lobby Voice Chat
  button").
- The hourglass fills 80% of its circle on the board (the canvas's proportion), up from 66%/72%.
