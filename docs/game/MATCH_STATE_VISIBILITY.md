# Match state visibility

PHASE_06 §6.179. What each player is sent, and why. Written from
`forge-worker/.../game/view/ViewerSnapshot.java`, `MatchController.java`
and the checks that ran against real games. **Forge decides what a
player may see; nothing here substitutes a simplified rule** ("hand
hidden, battlefield visible" is the version §6.43 forbids).

---

## Where visibility is decided

In the **worker**, per viewer, from Forge's own view layer
(`CardView`/`PlayerView`, the layer Forge's own clients use). The server
never re-filters a player's snapshot (§6.42) -- it only adds picture
addresses for the cards sent; a card a viewer may not see is **never
sent**, not even blanked.

Two Forge checks are asked for every card, for every viewer, and a name
or picture is read only when both pass -- except a face-up card the
worker passes as shown to that viewer (a reveal tray, an action report;
below), which is named without them:

```text
canBeShownTo          zone-level -- true for everything on the battlefield
canFaceDownBeShownTo  identity-level -- the only thing that governs a
                      face-down permanent
```

Phase 0A measured each half alone: the zone check alone leaked five
face-down creatures' identities; trusting the name alone blanked a
face-down card for its own controller (§6.44). A card that fails is
sent as `known: false`, name "Face-down", kind "unknown" or the
rules-public face-down characteristics, and no `art`, `face`, `faces`
or `printing`.

## Hands

- **Your hand:** every card, with identity and picture.
- **Another player's hand:** a count only (`handCount`), **unless Forge
  lets you see it** -- you control that player (Mindslaver), or an effect
  plays with hands revealed. Those cards arrive in `otherHands` with the
  owner's seat, and only those.
- **A hand you were shown once** (Peek, Duress; spec 0070 Amendment 1, spec
  0245): its cards stay face up in `otherHands` (`seen: true`) while every
  card that left was one everybody saw leave. The first that leaves in a way
  the viewer can't be sure of (played face down, foretold, put back, a card
  played after an unseen draw) closes it: `otherHands` is empty of that look and
  `seenHands` carries the list as it was seen and, in `since`, what
  everybody at the table saw. Closing does not depend on which card it was.
  Never in the public view.
- **A card out of a hidden zone has a number of its own for each viewer**
  (spec 0245, worker `WireIds`): a card that leaves a hand or a library the
  viewer can't read is sent to that viewer under a made-up number, from then on
  and under every key. A face-down creature can't be matched by its id with a
  card shown in the hand before. The worker turns the number back when the
  page answers with it.

Proven by the two worlds test, `scripts/lab/check-seen-worlds.py`: the same game
with another hidden card, and everything sent to the player who looked, and to
the spectators, compared line by line (17 games).

Proven over the traces of every Mechanics Lab regression game, round by
round: 21,236 hand-card sightings, none sent to a seat Forge had not
shown it to, including Mindslaver's master and Karn's hand exile
(P6-G, `scripts/traces/check-hidden-hands.py`), and on the live site over 835
snapshots (P6-BK).

- A player's sideboard stays theirs while somebody else answers for them (Mindslaver, Opposition
  Agent). Its cards are never offered, named or shown to the player in control, although that
  player does see the hand.

## A card's id, once it is hidden (2026-11-08)

A card keeps its id for the whole match, across zones (Phase 0A), so an
id is a handle on the card wherever it goes. **No snapshot carries the id
of a card now in a zone hidden from its viewer** -- every library, every
hand and sideboard but the viewer's own, less what Forge shows in `otherHands` or
`libraryTop` -- under any key. The board's lists never did; the history sent with them did: the
round's `moves`, the last 24 `payments` (`for`, a mana's `from`), `rolls`,
`action`, `damage`, the play log. Found by CI on Krark, the Thumbless (a
lost flip returned Alice's Lightning Bolt from the stack to her hand; Bob
was still sent card:7 in a move, a payment and a log line), then over
every Lab game: 2,544 such sightings, most of them a payment pointing at
the card a player had started to cast and taken back into the hand.

The worker strips them per viewer as the round is sent (`HiddenIds`):
the name, the reason and the place stay -- they were public -- the id
goes (a move loses `why`, `into`, `spent` with it -- no move carries
`said` since spec 0097 item 9 -- its `last`
size stays, public from the board; a mana says from
"unseen"; a card Forge revealed to the viewer -- Goblin Ringleader's four --
stays in the `reveal` tray under a stand-in id, `reveal:KEY:I`, as `action`
cards already are). A card that no longer exists (a token gone from the
battlefield) is in no hidden zone and keeps its id. The page pairs a move
without a card with the card gone from the board it drew before, so a
Bolt bounced to the other player's hand still flies there as a back
(`fromSnapshot` `withLeavers`). `scripts/traces/check-hidden-hands.py` now looks
at every string that is a card id, under any key.

Since P11-D3 (2026-11-22) the server sends `payments` and `rolls` to a
page once (protocol `kept`), but always as a run of the seat's own whole
list as the worker stripped it: an entry whose id was stripped after it
was sent no longer matches what the page holds, so the list is sent
again, stripped. Nothing is decided about visibility there.

Since P11-D4 (spec 0117, 2026-11-23) a page that asks is sent each board as
a `MATCH_DELTA`: what changed since the board THAT connection was last sent.
The delta is made from two boards only, the connection's own last board and
its new one, each the seat's own view as the worker stripped it (or, for a
spectator, the public view), so every id it names is in one of them (P11-R4:
"a delta may name a card id only if the seat's previous view or its new view
names it"); no other seat's board, and nothing of the game's, is an input.
"Card:7 is gone from the stack" is what the two whole boards say too.
Nothing is decided about visibility there either. The gate: in the Lab,
`scripts/traces/check-deltas.py` rebuilds every seat's and the public stream and
holds the id rule, then every hidden check reads the rebuilt boards and must
say what it said over the worker's; in every browser game, the test-only
`whole` beside each delta is compared with what the page rebuilt.

*Since 2026-11-16:* a stack entry's `source` no longer counts as the card
on view (Sensei's Divining Top, gone to the top of the library under two
of its own abilities, kept its id there), and a "(N)" id inside Forge's
own text (a stack entry's `description`) is cut out too, for a card that
is hidden (`HiddenIds.BOARD`, `HiddenIds.untext`).

Not covered: a card seen while public and seen again once public (cast
from the hand it was bounced to) has the same id both times, so a page
that remembers ids can tell it is the same card. That is the Phase 0A
identity decision (CR 400.7 not reflected in the id), not a leak of this
snapshot.

- A hidden card that leaves the other player's hand is always drawn leaving from the middle of
  their fan, worked out from the hand count alone. The page is never told, and never shows,
  which of the hidden cards it was.
- While a spell is still being cast it is face down to everyone but its caster, so each mana
  paid tells the others only its color and where it came from. The cost, what is still owed and
  the symbol each mana paid go to the payer alone.
- A pile card a viewer may not identify is marked usable for a public reason only (an effect
  lets a player play it, or it was foretold or plotted), even when it turns out to be a land
  that can't be cast. Leaving it out would tell the viewer what it is.
- The play log asks again at the end of each round about every card it named: a card the game
  has since turned face down (Hideaway) loses its name for a reader who may not identify it. A
  log line written at the moment of the move is not safe by itself.

## Libraries

**A snapshot's library is a count**, for every player including the
owner, plus `libraryTop` (spec 0088: the top card, only to a viewer
Forge's `CardView#canBeShownTo` lets see it, below) and `knownTop` (spec
0103: the cards the owner put on top in an order they chose, kept by the
worker from that player's own answers like `SeenHands`, sent to the owner
alone, cleared by a shuffle, below). A library card is named only where Forge shows it to one player:
the options of a search or a scry (sent only to the player asked), a
reveal tray (below), and an `action` report, which names a card going
to a library only to a reader who owns it or saw it revealed (Goblin
Ringleader's revealed cards going to the bottom, below). A searched card
is followed by id from the library to its destination (P6-H, P6-K).

The one exception Forge decides, since spec 0088 (Q4 C): a library's **top card** is
sent, in `libraryTop`, to a viewer Forge lets see it -- every player
under Courser of Kruphix or Future Sight, its owner alone under Bolas's
Citadel or Vizier of the Menagerie (Forge's `CardView#canBeShownTo`,
`LibraryTops`, `ViewerSnapshot.java`). Nobody else is sent it, and the
list is absent when there is none.

**The one place the worker, not Forge, decides a library card may be
shown** (spec 0103, item 4; the HID-002 exception the owner approved
2026-11-17): `knownTop`. Forge does not remember what a player knows of
its own library once a look ends (`CardView#canBeShownTo` hides a library
card from its owner after the prompt's temporary look,
`PlayerControllerHuman.endTempShowCards`), so the worker keeps it from
that player's own answers -- Brainstorm's put back, a scry or surveil kept
on top, a look-and-reorder (`Ordering.knownOnTop`, never when
another seat answers for the player, never for another player's cards)
-- in `KnownTops`, as `SeenHands` keeps what a seat was shown of a hand.
It is sent in the owner's own snapshot only (`SeenCards.addKnownTop`;
never the other seat's, never the public view's), each card under a
stand-in id ("known:SEAT:I"), and only while those cards are exactly the
library's top cards: a draw pops the first, any other card moved into or
within that library or a shuffle forgets it. Proven by `KnownTopsTest`,
`scripts/lab/check-known-top.py` and `check-hidden-tops.py` (F-0103-D2).

**A report card's link to the table** (spec 0103, items 1 and 2;
owner-approved 2026-11-18, option A of the CONFLICT raised while building
0103 -- requirement: pointing at a report row lights that card on the
table; observed: a report's cards carried only the report's stand-in ids
(`action:N:I`, Phase 9 Amendment 12), so the page could not tell which
card on the table a row meant; impact: items 1 and 2 could not be built
without matching by name, which PROTO-001 forbids; options: a link sent
only while the reader's board shows the card / light only pile tiles /
drop the items; decision: the link). Each report card the reader may
identify carries `table`, that card's own id, kept ONLY while the same
snapshot's board lists show that card (`HiddenIds.keepTableLinks`:
battlefield, hand, otherHands, casting, graveyard, exile, command,
libraryTop, and since spec 0215 the viewer's own sideboard and the
companions -- never the stack, never a hidden zone), then stripped again by
`HiddenIds.strip` like any id. The report's own ids stay stand-ins.
Checked by `TableLinksTest` and `check-hidden-tops.py` (whose
`--self-test` fails a link to a library card).

- Known limit: a new choice about the top of your library replaces what was remembered below it.
  A scry of 1 kept on top of a known pair remembers only that one card.

## Reveals and known hidden cards

When Forge reveals cards to a player ("look at the top card",
"reveal your hand", a tutor's reveal) the worker turns Forge's own
`reveal` call into a **`reveal` tray for that player only** (the cards
face up, never a grey notice since spec 0075; spec 0097, item 9: a reveal
with no tray, before a game has begun, is only logged), in Forge's
wording ("Looking at your library: ...", "Looking at RudeLeft's hand:
Plains"; `Reveals.java`, `tellRevealed`; *as of 2026-11-28, a
documentation check:* since spec 0113 the title is in our own words,
built from Forge's message, `EngineWords.revealTitle`: "<card> revealed
cards from your library", and "Looking at ..." only when Forge
sent none). Delver of Secrets' look reaches its controller before the
"Reveal?" question (P6-J). How a reveal is drawn is Phase 7's.

**Who did it (PHASE_09 Amendment 12).** When a spell or ability
searches a library, looks at or reveals its top cards, reorders it,
scries, surveils, puts cards from a hand on top, looks at a hand, makes
a player discard or mills, the snapshot of every seat but the one that
made the choices (below) carries an `action`: `by` (the seat that acted),
`source` (the card), `said` (the whole action in THAT reader's words:
"Pat searched their library, putting a card into their hand."; for Mind
Rot, the caster reads "Pat discarded Savannah Lions and Shock.") and
`cards`. A card is described face up only when the reader may
know it -- their own card, a card now in a public zone, or one Forge
revealed to them -- and otherwise `faceDown: true, known: false` with no
name; ids are `action:<n>:<i>`, never a card's own (`ActionReports`,
`scripts/lab/check-who-did-it.py`). `stamp` orders it against `reveal`: the
newer is shown. Amendment 13 (item 7): the seat that made the choices
(the actor; for a discard the target chooses, the target) is sent no
`action` for it, and Forge's reveal to it during that effect is not a
`reveal` (`WhoChooses.choosingNow`; no reveal is a notice since spec
0097, item 9): it saw the cards in its own question.

- A report is read from the game once for each reader, the first time it is told, and that text
  and those cards are kept while its window is open. Never read an open report again from the
  game: it would follow its cards into places the reader can't see (a card shuffled away and
  then drawn). Only the link to the card on the reader's own board, and the place of a fizzled
  spell still leaving the stack, are read afresh.

## Face-down objects

A morph cast face down (Willbender), across 60 frames (P6-I,
`scripts/lab/check-face-down.py`, `frontend/e2e/match-face-down.spec.ts`):

- its **controller** sees the real name, marked face down;
- the **opponent** sees "Face-down", `known: false`, and only what the
  rules make public: a 2/2 creature with its damage, counters, combat
  state and tapped state -- the face-down characteristics, never the
  real card's;
- when it is turned up, both see the real card **under the same id**.

A face-down card in exile stays "Face-down" the same way.

- Whether a returned card was public is judged by the move as it happened, never by the card as
  it is now: back in a hand it is a new, face-up object, so asking the card names a card that
  was exiled face down (Bottled Cloister, Necropotence).
- Forge often exiles a card first and turns it face down afterwards, so a name noted during the
  move must be dropped again before the play log is sent.
- The line that says why an ability triggered leaves the cause out when it would name a hidden
  card: one that is face down, or one now in a hand or library that came from a zone the other
  player cannot see.
- A card the viewer may not identify carries only the states and keywords on the public list. A
  new card state counts as private, and the hidden-information check fails, until someone
  decides it is public and adds it to the list. Its keywords never include the one that turns it
  face up (Morph, Megamorph, Disguise).

## Private decisions

A `DECISION_REQUEST` goes only to the player Forge is waiting on; the
opponent is told nothing about what is being asked, not even on
reconnect (§6.111). Option labels may name cards from a hidden zone
(a library search, a scry) because they go to that player alone; P6-L's
check confirms every such card is either in that player's snapshot or
named by the option's own label.

- The waiting line and its ring may name only what everyone can see: the resolving stack entry,
  a face-up card on the battlefield, or the spell being cast. The worker never sets the public
  subject (`about.seen`) for a card in a hand or a face-down card, and the server passes on only
  those shapes.
- Attackers and blockers being picked are private until they are sent. Forge already records
  them while the player is still choosing, so the worker takes them out of every other viewer's
  board (the card's attacking or blocking flag and the combat entry) until the declaration is
  done; the declaring player's own board shows them (owner's choice).
- When another player chooses a spell's modes (Library of Lat-Nam), the option ids name the card
  only if that player controls it or it is face up on the battlefield, in a graveyard, in exile
  or in the command zone; otherwise the id is just `mode:N`. Forge asks for modes while the card
  is still in the caster's hand, so naming it would give away a hidden card.

## Current characteristics

Everything describing a card is Forge's **current** state, after every
continuous effect: name and face, types, power/toughness, keywords,
counters, attachments, controller. Under Humility a Serra Angel is a
1/1 with no keywords; under March of the Machines a Mind Stone is a 2/2
artifact creature; Mind Bend turns forestwalk into islandwalk (P6-AL,
`scripts/lab/check-characteristics.py`, `check-text-effects.py`). Nothing is
derived from printed text.

A card with several faces carries `face` (Forge's state name) and
`faces`; a Room is named for its unlocked door(s); a mutated creature
is one object (P6-AJ, P6-BF).

## Player and global state

Public, to everyone (P6-AO): life, hand/library/graveyard counts; every
counter Forge keeps on a player (poison, energy, experience, rad...);
designations (monarch, initiative, the city's blessing); the command
zone (emblems, the Ring, a dungeon **with the room its marker is in**);
how many times the Ring has tempted a player; completed dungeons;
day/night (Forge's own `isDay`). The Ring-bearer is marked on its card
for both players. Forge's internal effect pieces are not shown as
command-zone cards. Also public: "prevent the next N" waiting on a player
(`preventNext`, spec 0101), who controls a player under Mindslaver
(`controlledBy`, and `controlledFrom` -- the card's id, stripped like any
id once that card is hidden; spec 0102), how cool a player is (`coolness`,
Rainbow Dash's score; spec 0242), and what each player did this
turn (`thisTurn`: spells cast, life gained, a permanent left the
battlefield; spec 0103; and since spec 0252 how many cards were drawn, never
which, land played, life lost, attacked, crime committed), and how many combat
phases still wait this turn (`extraCombats`).
Spec 0185: a player's `states` (can't be targeted, can't lose, life can't
change, and spec 0252's rules on a player) are public; each names its card only when that card is face up in a
public zone (battlefield, graveyard, exile, command, stack), never a card in
a hand or library, and never a card the game does not link to the state. A
card's own words (`says`) go only with its name.

## Match assets

A picture's address follows visibility exactly: a snapshot names a
picture (`art`, `crop`, its content hash) only for a card that viewer
may identify, so a hidden card has no reference and there is nothing
to ask for (`MATCH_ASSET_AUTHORIZATION.md`). Since spec 0052 (owner D1)
the pages load it from `/api/pictures/{sha}`, which any signed-in
player may load and which keeps working after the match. The server
does not check who was shown an address; what protects a hidden card
is that its address (a content hash, which cannot be guessed) is never
sent to a player who may not see it.

## Notices

Forge's messages to a player -- reveals, coin flips ("You win the flip" /
"Alice wins the flip"), a game restart, chosen values -- are per seat,
in Forge's wording (`MessageUtil`), and checked never to name a card
only in an opponent's hand (P6-G).

*As of 2026-11-18 (a documentation check): coin flips and chosen values
have been report windows since spec 0075 and a game restart a RESTART
report since spec 0097 (item 4). Since spec 0124 (owner 2026-11-27) no
notice is sent at all: the last one, the ante cards taken out, is an ANTE
report made for that deck's owner alone (`TurnReports#releaseAnte`,
`ReportBook` onlyFor), from the game's first turn; the board's `notices`
list stays on the wire, always empty.*

**Naming a card (PHASE_09 Amendment 16).** The name-a-card question lists
the cards its player may click to name (`arrange.name.objects`): only
cards that player can already see -- on the battlefield, in a graveyard,
face up in exile -- whose names the effect allows. A face-down card, a
hand or a library is never listed, so the list says nothing the board
does not. The names and type lines a search returns are Forge's card
data for every card in Magic, not game state.

## The game's numbers

- The numbers saved for badges and records are counted from one seat's boards only (the lowest
  seat a player holds), so each change counts once. The public view can't be used, because it is
  built only while somebody watches.
- The count reads only what both players can see: never a hand, a library, exile or a face-down
  card's identity, and it keeps no card id. A new number must obey the same limit.

## Kept boards and catch-up (P11-D6, spec 0119)

A page that comes back after a stall is sent the boards it missed from the
server's kept boards (`SeatReplay.kt`). They are that seat's OWN boards as the
server already sent them (after the worker's `HiddenIds` and the pictures),
never rebuilt from the whole game or another seat's view; a resume reads only
the seat's own list (the seat is the session's, never the page's word), and a
spectator's only the public view's. They go through the new connection's own
stream, so every delta is made from two of the seat's own boards. The page
learns exactly what it would have if the line had never stalled, only later.
After a longer drop the play log opens at the first missed line, under "While
you were away", and holds only the seat's own lines, up to the board on the
table (HID-005). The gate: `check-deltas.py`'s resume
pass, then the hidden checks over its rebuilt traces.

## The play log (spec 0064)

The game chat's Play Log tab is written **per seat by the worker**
(`PlayLog`), from Forge's events as they happen -- never from Forge's own
game log (`GAME_LOG`, which can name hidden cards and goes to the admin
game record only). Each card in a line is named for a seat only when
Forge says that seat may identify it at that moment (both questions, as
for the board), or when it was public in the zone it just left (a
creature bounced to a hand). Otherwise the line says "a card", "a
face-down creature" ("Bob drew a card"; "Alice cast a face-down spell").
A card Forge revealed to one seat is named in that seat's line alone.

Lines wait in the worker until the next snapshot round and travel in that
round's snapshots (`playLog`), each with its revision; the page shows a
line only once the board on the table is that revision or later, so the
log is never ahead of the table, even while a board is held on screen
(HID-005). The server keeps each seat's lines for the match (the last
2,000) and sends them only to that seat's user, whole, on (re)connect.

**Spectators' log (spec 0067).** The worker writes one more log, for the
public seat (seat 0): each card in a line is named only when Forge says
EVERY player may identify it (both questions, per player, as the public
view's board), or when it was public in the zone it just left; nothing
Forge showed one seat alone (a reveal, a look) is in it, and no line is
`private`. A draw is "Bob drew a card"; a morph is "Alice cast a
face-down spell". While nobody watches, the worker keeps those lines
(the last 2,000) instead of building the public view, and hands them to
the first public view built; ids go through `keepShownIds` and
`HiddenIds` with that view, like any snapshot's. The server keeps them
(seat 0's own log, never mixed with a player's) and sends them, whole,
to a spectator on connect. Proven by `PlayLogTest` (the public seat's
lines name no drawn card, no reveal reaches it) and Lab
`scripts/lab/check-spectator.py` (every public line over a real game with
face-down creatures: no hand card's id, no face-down name, no name the
public table never showed face up, draws as "a card", the log from line
1; a mutation that named every card for the public seat was caught).

Proven over Mechanics Lab traces by `scripts/traces/check-hidden-log.py` (every
card a line names is one that seat's own snapshots named; no line points
at a card in another seat's hand; every line arrives in its own
revision's snapshot), and from both seats by `scripts/lab/check-play-log.py`
(draws, a face-down cast, a Bolt, combat), both in CI (the second as a
Lab game in CI's Mechanics Lab list).
